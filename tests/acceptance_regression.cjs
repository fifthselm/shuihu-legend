const http = require("http");
const net = require("net");
const { spawn } = require("child_process");
const { existsSync, writeFileSync } = require("fs");
const { join } = require("path");
const { generateKeyPairSync } = require("crypto");

const ROOT = process.cwd();
const RESULT_PATH = join(ROOT, "tests", "acceptance_regression_result.txt");

const logLines = [];
let passed = 0;
let failed = 0;

function log(line = "") {
  logLines.push(line);
  process.stdout.write(`${line}\n`);
}

function pass(name, detail = "") {
  passed += 1;
  log(`[PASS] ${name}${detail ? ` - ${detail}` : ""}`);
}

function fail(name, detail) {
  failed += 1;
  log(`[FAIL] ${name} - ${detail}`);
}

function assert(condition, name, detail) {
  if (!condition) {
    throw new Error(`${name}: ${detail}`);
  }
}

function responseSummary(response) {
  return `status=${response?.status}, body=${JSON.stringify(response?.json ?? response?.text ?? null)}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requestJson(method, port, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method,
        headers: {
          ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (_error) {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : null;
      server.close((error) => {
        if (error) reject(error);
        else resolve(port);
      });
    });
    server.on("error", reject);
  });
}

async function waitForServer(port, timeoutMs = 15000) {
  const startedAt = Date.now();
  let lastError = "timeout";
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await requestJson("GET", port, "/api/health");
      if (response.status === 200) {
        return response;
      }
      lastError = `unexpected status ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`server did not become ready: ${lastError}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch (_error) {
        // Ignore forced shutdown failures.
      }
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill();
    } catch (_error) {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function stopHttpServer(server) {
  if (!server || !server.listening) return;
  await new Promise((resolve) => server.close(() => resolve()));
}

async function startServer(port, serverLogs, extraEnv = {}) {
  const child = spawn("node", ["server/index.cjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", (chunk) => serverLogs.push(chunk.toString("utf8")));
  child.stderr.on("data", (chunk) => serverLogs.push(chunk.toString("utf8")));

  await waitForServer(port);
  return child;
}

async function startMockPaymentGateway(port) {
  const wechatStatuses = new Map();
  const alipayStatuses = new Map();

  const server = http.createServer((req, res) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      if (req.method === "POST" && url.pathname === "/wechat/v3/pay/transactions/h5") {
        const payload = raw ? JSON.parse(raw) : {};
        const orderId = String(payload.out_trade_no || "").trim();
        if (orderId && !wechatStatuses.has(orderId)) {
          wechatStatuses.set(orderId, "USERPAYING");
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          h5_url: `https://mock-pay.local/wechat/${orderId}`,
        }));
        return;
      }
      if (req.method === "GET" && url.pathname.startsWith("/wechat/v3/pay/transactions/out-trade-no/")) {
        const orderId = decodeURIComponent(url.pathname.split("/").pop() || "");
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          out_trade_no: orderId,
          transaction_id: `wx-${orderId}`,
          trade_state: wechatStatuses.get(orderId) || "USERPAYING",
        }));
        return;
      }
      if (req.method === "POST" && url.pathname === "/alipay/gateway") {
        const params = new URLSearchParams(raw);
        const method = params.get("method") || "";
        if (method === "alipay.trade.query") {
          const bizContent = JSON.parse(params.get("biz_content") || "{}");
          const orderId = String(bizContent.out_trade_no || "").trim();
          if (orderId && !alipayStatuses.has(orderId)) {
            alipayStatuses.set(orderId, "WAIT_BUYER_PAY");
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({
            alipay_trade_query_response: {
              code: "10000",
              msg: "Success",
              out_trade_no: orderId,
              trade_no: `ali-${orderId}`,
              trade_status: alipayStatuses.get(orderId) || "WAIT_BUYER_PAY",
            },
          }));
          return;
        }
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ code: 404, message: "not found" }));
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  return {
    server,
    setStatus(provider, orderId, status) {
      if (provider === "wechat") wechatStatuses.set(orderId, status);
      if (provider === "alipay") alipayStatuses.set(orderId, status);
    },
  };
}

async function main() {
  const port = await reservePort();
  const paymentPort = await reservePort();
  const serverLogs = [];
  const adminToken = process.env.ADMIN_TOKEN || `qa-admin-token-${Date.now()}`;
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const serverEnv = {
    ADMIN_TOKEN: adminToken,
    PUBLIC_ORIGIN: `http://127.0.0.1:${port}`,
    PAY_WECHAT_MCH_ID: "qa-wechat-mch",
    PAY_WECHAT_APP_ID: "qa-wechat-app",
    PAY_WECHAT_SERIAL_NO: "qa-wechat-serial",
    PAY_WECHAT_PRIVATE_KEY: privateKey,
    PAY_WECHAT_GATEWAY: `http://127.0.0.1:${paymentPort}/wechat`,
    PAY_ALIPAY_APP_ID: "qa-alipay-app",
    PAY_ALIPAY_PRIVATE_KEY: privateKey,
    PAY_ALIPAY_GATEWAY: `http://127.0.0.1:${paymentPort}/alipay/gateway`,
  };
  let child = null;
  let mockPaymentGateway = null;
  const commercialProbe = {
    reconcileEntitlementCount: 0,
    reconcileOrderId: "",
  };
  const auxiliaryProbe = {
    friendDeviceId: "",
    worldBossDamage: 0,
  };

  try {
    log("=== Shuihu acceptance regression ===");
    log(`PORT=${port}`);
    log(`PAYMENT_PORT=${paymentPort}`);

    mockPaymentGateway = await startMockPaymentGateway(paymentPort);
    child = await startServer(port, serverLogs, serverEnv);

    const health = await requestJson("GET", port, "/api/health");
    assert(health.json?.code === 0, "health", "code should be 0");
    assert(health.json?.data?.service === "shuihu-mvp-api", "health", "service should match");
    pass("server startup", `health ready on :${port}`);

    const legacyHealth = await requestJson("GET", port, "/health");
    assert(legacyHealth.status === 200, "legacy health", "status should be 200");
    assert(legacyHealth.json?.code === 0, "legacy health", "code should be 0");
    pass("health check", "api/health + /health both returned code=0");

    const manifestResponse = await requestJson("GET", port, "/api/config/manifest");
    assert(manifestResponse.status === 200, "manifest", "status should be 200");
    assert(Array.isArray(manifestResponse.json?.data?.files), "manifest", "files should be an array");
    assert(manifestResponse.json.data.files.length > 0, "manifest", "files should not be empty");

    for (const file of manifestResponse.json.data.files) {
      assert(typeof file.url === "string", "manifest file", `missing url for ${file.name}`);
      const assetResponse = await requestJson("GET", port, file.url);
      assert(assetResponse.status === 200, "manifest asset", `${file.url} should be reachable`);
      const filePath = join(ROOT, file.url.replace(/^\/+/, "").replaceAll("/", "\\"));
      assert(existsSync(filePath), "manifest disk file", `${filePath} should exist`);
    }
    pass("config manifest", `${manifestResponse.json.data.files.length} config assets reachable and present on disk`);

    const minClientVersion = manifestResponse.json?.data?.minClientVersion;
    const minConfigVersion = manifestResponse.json?.data?.minConfigVersion;
    const validVersionHeaders = {
      "x-client-version": manifestResponse.json?.data?.clientVersion,
      "x-config-version": manifestResponse.json?.data?.configVersion,
    };
    const adminHeaders = {
      ...validVersionHeaders,
      "x-admin-token": adminToken,
    };

    const blockedOldClient = await requestJson(
      "POST",
      port,
      "/api/auth/guest",
      { deviceId: `qa-old-client-${Date.now()}` },
      { "x-client-version": "0.0.1", "x-config-version": minConfigVersion },
    );
    assert(blockedOldClient.status === 426, "version gate client", responseSummary(blockedOldClient));
    assert(blockedOldClient.json?.code === 42601, "version gate client", responseSummary(blockedOldClient));

    const blockedOldConfig = await requestJson(
      "POST",
      port,
      "/api/auth/guest",
      { deviceId: `qa-old-config-${Date.now()}` },
      { "x-client-version": minClientVersion, "x-config-version": "v0.0.1" },
    );
    assert(blockedOldConfig.status === 426, "version gate config", responseSummary(blockedOldConfig));
    assert(blockedOldConfig.json?.code === 42602, "version gate config", responseSummary(blockedOldConfig));
    pass("version gate", `rejected client<${minClientVersion} and config<${minConfigVersion}`);

    const blockedAdmin = await requestJson("GET", port, "/api/admin/players?limit=1", null, validVersionHeaders);
    assert(blockedAdmin.status === 401, "admin auth missing token", responseSummary(blockedAdmin));
    assert(blockedAdmin.json?.code === 40199, "admin auth missing token", responseSummary(blockedAdmin));

      const wrongAdmin = await requestJson("GET", port, "/api/admin/players?limit=1", null, {
        ...validVersionHeaders,
        "x-admin-token": "wrong-token",
      });
      assert(wrongAdmin.status === 401, "admin auth wrong token", responseSummary(wrongAdmin));
      assert(wrongAdmin.json?.code === 40199, "admin auth wrong token", responseSummary(wrongAdmin));
      const blockedAdminReconcile = await requestJson("POST", port, "/api/admin/order/reconcile", {
        orderId: "order_missing",
        actorId: "qa_non_admin",
      }, validVersionHeaders);
      assert(blockedAdminReconcile.status === 401, "admin reconcile auth missing token", responseSummary(blockedAdminReconcile));
      assert(blockedAdminReconcile.json?.code === 40199, "admin reconcile auth missing token", responseSummary(blockedAdminReconcile));
      pass("admin auth", "admin routes rejected missing/wrong token before allowing admin access");

    const deviceId = `qa-device-${Date.now()}`;
    const guestAuth = await requestJson("POST", port, "/api/auth/guest", { deviceId }, validVersionHeaders);
    assert(guestAuth.status === 200, "guest auth", "status should be 200");
    assert(guestAuth.json?.data?.token, "guest auth", "token missing");
    assert(guestAuth.json?.data?.deviceId === deviceId, "guest auth", responseSummary(guestAuth));
    const token = guestAuth.json.data.token;
    const playerId = guestAuth.json.data.playerId;
    pass("guest auth", `playerId=${playerId}`);

    const guestAuthRepeat = await requestJson("POST", port, "/api/auth/guest", { deviceId }, validVersionHeaders);
    assert(guestAuthRepeat.status === 200, "guest auth reuse", "status should be 200");
    assert(
      guestAuthRepeat.json?.data?.playerId === playerId,
      "guest auth reuse",
      "same device should reuse player identity",
    );
    pass("guest auth reuse", "same device returned the same guest session");

    const autoGuestRequestId = `guest-auto-${Date.now()}`;
    const autoGuestAuth = await requestJson("POST", port, "/api/auth/guest", { requestId: autoGuestRequestId }, validVersionHeaders);
    assert(autoGuestAuth.status === 200, "guest auth auto", responseSummary(autoGuestAuth));
    assert(autoGuestAuth.json?.data?.playerId, "guest auth auto", responseSummary(autoGuestAuth));
    assert(autoGuestAuth.json?.data?.deviceId, "guest auth auto", responseSummary(autoGuestAuth));
    assert(autoGuestAuth.json?.data?.deduplicated === false, "guest auth auto", responseSummary(autoGuestAuth));

    const autoGuestReplay = await requestJson("POST", port, "/api/auth/guest", { requestId: autoGuestRequestId }, validVersionHeaders);
    assert(autoGuestReplay.status === 200, "guest auth auto replay", responseSummary(autoGuestReplay));
    assert(autoGuestReplay.json?.data?.deduplicated === true, "guest auth auto replay", responseSummary(autoGuestReplay));
    assert(
      autoGuestReplay.json?.data?.playerId === autoGuestAuth.json?.data?.playerId,
      "guest auth auto replay",
      responseSummary(autoGuestReplay),
    );
    assert(
      autoGuestReplay.json?.data?.deviceId === autoGuestAuth.json?.data?.deviceId,
      "guest auth auto replay",
      responseSummary(autoGuestReplay),
    );
    pass("guest auth auto idempotency", "requestId replay with auto-generated deviceId returned the same guest identity");

    const leaderboardId = `qa-board-${Date.now()}`;
    const leaderboardExpectedTop = {
      playerId,
      score: 8888888,
    };

    try {
      const latestBeforeSave = await requestJson("GET", port, "/api/save/latest", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(latestBeforeSave.status === 200, "latest save before sync", responseSummary(latestBeforeSave));
      assert(latestBeforeSave.json?.data?.serverSaveVersion === 0, "latest save before sync", responseSummary(latestBeforeSave));

      const saveSyncPayload = {
        opId: `op-${Date.now()}`,
        saveVersion: 1,
        clientSaveTime: Date.now(),
        integrityHash: "qa_hash_001",
        snapshot: {
          operationSummary: {
            level: 3,
            latestStageId: "stage_003",
            power: 456,
          },
          playerSnapshot: {
            profile: {
              level: 3,
              stageId: "stage_003",
              power: 456,
            },
          },
        },
        queue: [{ op: "autosave" }],
      };
      const saveSync = await requestJson("POST", port, "/api/save/sync", saveSyncPayload, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(saveSync.status === 200, "save sync", responseSummary(saveSync));
      assert(saveSync.json?.data?.accepted === true, "save sync", responseSummary(saveSync));
      assert(saveSync.json?.data?.serverSaveVersion === 1, "save sync", responseSummary(saveSync));

      const invalidSync = await requestJson("POST", port, "/api/save/sync", {
        opId: `invalid-${Date.now()}`,
        saveVersion: 1,
        clientSaveTime: Date.now(),
        integrityHash: "bad_hash",
        snapshot: [],
        queue: [],
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(invalidSync.status === 400, "invalid save sync", responseSummary(invalidSync));
      assert(invalidSync.json?.code === 40001, "invalid save sync", responseSummary(invalidSync));

      const mismatchedDevice = await requestJson("GET", port, "/api/save/latest", null, {
        authorization: `Bearer ${token}`,
        "x-device-id": "qa-wrong-device",
        ...validVersionHeaders,
      });
      assert(mismatchedDevice.status === 403, "device mismatch", responseSummary(mismatchedDevice));
      assert(mismatchedDevice.json?.code === 40301, "device mismatch", responseSummary(mismatchedDevice));

      const latestAfterSave = await requestJson("GET", port, "/api/save/latest", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(latestAfterSave.status === 200, "latest save after sync", responseSummary(latestAfterSave));
      assert(latestAfterSave.json?.data?.historyCount === 1, "latest save after sync", responseSummary(latestAfterSave));
      assert(latestAfterSave.json?.data?.latest?.summary?.stageId === "stage_003", "latest save after sync", responseSummary(latestAfterSave));

      const newerSaveSync = await requestJson("POST", port, "/api/save/sync", {
        opId: `newer-${Date.now()}`,
        saveVersion: 250,
        clientSaveTime: Date.now(),
        integrityHash: "qa_new_hash",
        snapshot: {
          operationSummary: {
            level: 20,
            latestStageId: "stage_010",
            power: 1200,
          },
        },
        queue: [],
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(newerSaveSync.status === 200, "newer save sync", responseSummary(newerSaveSync));
      assert(newerSaveSync.json?.data?.accepted === true, "newer save sync", responseSummary(newerSaveSync));

      const staleSaveSync = await requestJson("POST", port, "/api/save/sync", {
        opId: `stale-${Date.now()}`,
        saveVersion: 1,
        clientSaveTime: Date.now(),
        integrityHash: "qa_old_hash",
        snapshot: {
          operationSummary: {
            level: 1,
            latestStageId: "stage_001",
            power: 10,
          },
        },
        queue: [],
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(staleSaveSync.status === 409, "stale save conflict", responseSummary(staleSaveSync));
      assert(staleSaveSync.json?.code === 40901, "stale save conflict", responseSummary(staleSaveSync));
      assert(staleSaveSync.json?.data?.conflict?.reason === "client_save_too_old", "stale save conflict", responseSummary(staleSaveSync));

      const saveAuditLogs = await requestJson(
        "GET",
        port,
        `/api/admin/audit-logs?limit=20&search=${encodeURIComponent("save.sync.accepted")}`,
        null,
        adminHeaders,
      );
      assert(saveAuditLogs.status === 200, "save sync audit logs", responseSummary(saveAuditLogs));
      assert(
        (saveAuditLogs.json?.data?.items || []).some((item) => item.action === "save.sync.accepted" && item.data?.playerId === playerId),
        "save sync audit logs",
        responseSummary(saveAuditLogs),
      );
      pass("cloud save chain", "auth -> save/sync -> save/latest returned expected snapshot summary");
    } catch (error) {
      fail("cloud save chain", error.message);
    }

    try {
      const leaderboardSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-${Date.now()}`,
        leaderboardId,
        stageId: "stage_010",
        teamHash: "team_qa_hash",
        battleSeed: "seed_123",
        score: 9876,
        proof: { turns: 12 },
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(leaderboardSubmit.status === 200, "leaderboard submit", responseSummary(leaderboardSubmit));
      assert(leaderboardSubmit.json?.data?.accepted === true, "leaderboard submit", responseSummary(leaderboardSubmit));

      const leaderboardBeforeRestart = await requestJson(
        "GET",
        port,
        `/api/leaderboard?leaderboardId=${encodeURIComponent(leaderboardId)}`,
        null,
        validVersionHeaders,
      );
      assert(leaderboardBeforeRestart.status === 200, "leaderboard fetch before restart", responseSummary(leaderboardBeforeRestart));
      assert(leaderboardBeforeRestart.json?.data?.rankings?.[0]?.score === 9876, "leaderboard fetch before restart", responseSummary(leaderboardBeforeRestart));

      const suspiciousSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-risk-${Date.now()}`,
        leaderboardId,
        stageId: "stage_999",
        teamHash: "team_qa_hash_bad",
        battleSeed: "seed_risk",
        score: 9999999,
        proof: { score: 50 },
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(suspiciousSubmit.status === 400, "leaderboard suspicious submit", responseSummary(suspiciousSubmit));
      assert(suspiciousSubmit.json?.code === 47001, "leaderboard suspicious submit", responseSummary(suspiciousSubmit));
      assert(suspiciousSubmit.json?.data?.review === true, "leaderboard suspicious submit", responseSummary(suspiciousSubmit));
      assert(suspiciousSubmit.json?.data?.riskState === "suspicious", "leaderboard suspicious submit", responseSummary(suspiciousSubmit));

      const secondRiskSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-risk-restricted-${Date.now()}`,
        leaderboardId,
        stageId: "stage_998",
        teamHash: "team_qa_hash_bad_2",
        battleSeed: "seed_restricted",
        score: 8888888,
        proof: { score: 100 },
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(secondRiskSubmit.status === 400, "leaderboard restricted transition", responseSummary(secondRiskSubmit));
      assert(secondRiskSubmit.json?.code === 47001, "leaderboard restricted transition", responseSummary(secondRiskSubmit));
      assert(secondRiskSubmit.json?.data?.riskState === "restricted", "leaderboard restricted transition", responseSummary(secondRiskSubmit));

      const blockedRestrictedSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-blocked-${Date.now()}`,
        leaderboardId,
        stageId: "stage_010",
        teamHash: "team_qa_hash_retry",
        battleSeed: "seed_retry",
        score: 7777,
        proof: { score: 7777 },
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(blockedRestrictedSubmit.status === 400, "leaderboard restricted submit blocked", responseSummary(blockedRestrictedSubmit));
      assert(blockedRestrictedSubmit.json?.code === 47003, "leaderboard restricted submit blocked", responseSummary(blockedRestrictedSubmit));
      assert(blockedRestrictedSubmit.json?.data?.riskState === "restricted", "leaderboard restricted submit blocked", responseSummary(blockedRestrictedSubmit));
      assert(blockedRestrictedSubmit.json?.data?.accepted === false, "leaderboard restricted submit blocked", responseSummary(blockedRestrictedSubmit));

      const adminPlayers = await requestJson("GET", port, "/api/admin/players?limit=5", null, adminHeaders);
      assert(adminPlayers.status === 200, "admin players", responseSummary(adminPlayers));
      const riskyPlayer = (adminPlayers.json?.data?.items || []).find((item) => item.playerId === playerId);
      assert(riskyPlayer?.riskState === "restricted", "admin players", responseSummary(adminPlayers));
      assert((riskyPlayer?.riskCount || 0) >= 3, "admin players", responseSummary(adminPlayers));

      const leaderboardAnomalies = await requestJson("GET", port, "/api/admin/leaderboard-anomalies?limit=20", null, adminHeaders);
      assert(leaderboardAnomalies.status === 200, "leaderboard anomalies", responseSummary(leaderboardAnomalies));
      assert(
        (leaderboardAnomalies.json?.data?.items || []).some((item) => item.playerId === playerId && item.leaderboardId === leaderboardId),
        "leaderboard anomalies",
        responseSummary(leaderboardAnomalies),
      );
      const restrictedAnomalies = await requestJson(
        "GET",
        port,
        `/api/admin/leaderboard-anomalies?limit=20&riskState=restricted&leaderboardId=${encodeURIComponent(leaderboardId)}&action=${encodeURIComponent("leaderboard.restricted")}`,
        null,
        adminHeaders,
      );
      assert(restrictedAnomalies.status === 200, "leaderboard anomalies filters", responseSummary(restrictedAnomalies));
      assert(
        (restrictedAnomalies.json?.data?.items || []).some((item) => item.playerId === playerId),
        "leaderboard anomalies filters",
        responseSummary(restrictedAnomalies),
      );

      const leaderboardReview = await requestJson("POST", port, "/api/admin/leaderboard/review", {
        playerId,
        leaderboardId,
        decision: "approve",
        reason: "qa leaderboard review approve",
        actorId: "qa_admin",
        requestId: `leaderboard-review-${Date.now()}`,
      }, adminHeaders);
      assert(leaderboardReview.status === 200, "leaderboard review approve", responseSummary(leaderboardReview));
      assert(leaderboardReview.json?.data?.approved === true, "leaderboard review approve", responseSummary(leaderboardReview));
      assert(leaderboardReview.json?.data?.riskState === "normal", "leaderboard review approve", responseSummary(leaderboardReview));
      assert((leaderboardReview.json?.data?.score || 0) === 8888888, "leaderboard review approve", responseSummary(leaderboardReview));

      const playerAfterReview = await requestJson("GET", port, `/api/admin/player/${encodeURIComponent(playerId)}`, null, adminHeaders);
      assert(playerAfterReview.status === 200, "player after leaderboard review", responseSummary(playerAfterReview));
      assert(playerAfterReview.json?.data?.player?.riskState === "normal", "player after leaderboard review", responseSummary(playerAfterReview));

      const leaderboardAfterReview = await requestJson(
        "GET",
        port,
        `/api/leaderboard?leaderboardId=${encodeURIComponent(leaderboardId)}`,
        null,
        validVersionHeaders,
      );
      assert(leaderboardAfterReview.status === 200, "leaderboard after review", responseSummary(leaderboardAfterReview));
      assert(leaderboardAfterReview.json?.data?.rankings?.[0]?.playerId === playerId, "leaderboard after review", responseSummary(leaderboardAfterReview));
      assert(leaderboardAfterReview.json?.data?.rankings?.[0]?.score === 8888888, "leaderboard after review", responseSummary(leaderboardAfterReview));

      const spikeDeviceId = `qa-spike-device-${Date.now()}`;
      const spikeGuestAuth = await requestJson("POST", port, "/api/auth/guest", { deviceId: spikeDeviceId }, validVersionHeaders);
      assert(spikeGuestAuth.status === 200, "leaderboard spike guest auth", responseSummary(spikeGuestAuth));
      const spikeToken = spikeGuestAuth.json?.data?.token;
      const spikePlayerId = spikeGuestAuth.json?.data?.playerId;
      assert(spikeToken && spikePlayerId, "leaderboard spike guest auth", responseSummary(spikeGuestAuth));

      const spikeSaveBase = await requestJson("POST", port, "/api/save/sync", {
        opId: `spike-save-base-${Date.now()}`,
        saveVersion: 1,
        clientSaveTime: Date.now(),
        integrityHash: "qa_spike_hash_base",
        snapshot: {
          operationSummary: {
            level: 5,
            latestStageId: "stage_005",
            power: 300,
            silver: 1000,
          },
          playerSnapshot: {
            profile: {
              level: 5,
              stageId: "stage_005",
              power: 300,
            },
            resources: {
              silver: 1000,
            },
          },
        },
        queue: [],
      }, {
        authorization: `Bearer ${spikeToken}`,
        ...validVersionHeaders,
      });
      assert(spikeSaveBase.status === 200, "leaderboard spike base save", responseSummary(spikeSaveBase));

      const spikeSaveRisk = await requestJson("POST", port, "/api/save/sync", {
        opId: `spike-save-risk-${Date.now()}`,
        saveVersion: 2,
        clientSaveTime: Date.now() + 60 * 1000,
        integrityHash: "qa_spike_hash_risk",
        snapshot: {
          operationSummary: {
            level: 5,
            latestStageId: "stage_005",
            power: 6000,
            silver: 900000,
          },
          playerSnapshot: {
            profile: {
              level: 5,
              stageId: "stage_005",
              power: 6000,
            },
            resources: {
              silver: 900000,
            },
          },
        },
        queue: [],
      }, {
        authorization: `Bearer ${spikeToken}`,
        ...validVersionHeaders,
      });
      assert(spikeSaveRisk.status === 200, "leaderboard spike risk save", responseSummary(spikeSaveRisk));

      const spikePlayerDetail = await requestJson("GET", port, `/api/admin/player/${encodeURIComponent(spikePlayerId)}`, null, adminHeaders);
      assert(spikePlayerDetail.status === 200, "leaderboard spike player detail", responseSummary(spikePlayerDetail));
      assert(spikePlayerDetail.json?.data?.player?.riskState === "suspicious", "leaderboard spike player detail", responseSummary(spikePlayerDetail));
      assert(
        (spikePlayerDetail.json?.data?.player?.riskFlags || []).some((item) => item.flag === "save_power_spike"),
        "leaderboard spike player detail",
        responseSummary(spikePlayerDetail),
      );

      const spikeLeaderboardSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-spike-${Date.now()}`,
        leaderboardId,
        stageId: "stage_005",
        teamHash: "team_qa_hash_spike",
        battleSeed: "seed_spike",
        score: 1200,
        proof: { score: 1200 },
      }, {
        authorization: `Bearer ${spikeToken}`,
        ...validVersionHeaders,
      });
      assert(spikeLeaderboardSubmit.status === 400, "leaderboard spike submit blocked", responseSummary(spikeLeaderboardSubmit));
      assert(spikeLeaderboardSubmit.json?.code === 47001, "leaderboard spike submit blocked", responseSummary(spikeLeaderboardSubmit));
      assert(spikeLeaderboardSubmit.json?.data?.reason === "recent_save_risk", "leaderboard spike submit blocked", responseSummary(spikeLeaderboardSubmit));

      const spikeAuditLogs = await requestJson(
        "GET",
        port,
        `/api/admin/audit-logs?limit=20&search=${encodeURIComponent("save.suspicious_growth")}`,
        null,
        adminHeaders,
      );
      assert(spikeAuditLogs.status === 200, "leaderboard spike audit logs", responseSummary(spikeAuditLogs));
      assert(
        (spikeAuditLogs.json?.data?.items || []).some((item) => item.actorId === spikePlayerId && item.data?.reason === "save_power_spike"),
        "leaderboard spike audit logs",
        responseSummary(spikeAuditLogs),
      );

      const batchDeviceId = `qa-batch-device-${Date.now()}`;
      const batchGuestAuth = await requestJson("POST", port, "/api/auth/guest", { deviceId: batchDeviceId }, validVersionHeaders);
      assert(batchGuestAuth.status === 200, "leaderboard batch guest auth", responseSummary(batchGuestAuth));
      const batchToken = batchGuestAuth.json?.data?.token;
      const batchPlayerId = batchGuestAuth.json?.data?.playerId;
      assert(batchToken && batchPlayerId, "leaderboard batch guest auth", responseSummary(batchGuestAuth));

      const batchSaveSync = await requestJson("POST", port, "/api/save/sync", {
        opId: `batch-save-sync-${Date.now()}`,
        saveVersion: 1,
        clientSaveTime: Date.now(),
        integrityHash: "qa_batch_hash_001",
        snapshot: {
          operationSummary: {
            level: 4,
            latestStageId: "stage_004",
            power: 512,
          },
          playerSnapshot: {
            profile: {
              level: 4,
              stageId: "stage_004",
              power: 512,
            },
          },
        },
        queue: [{ op: "batch-autosave" }],
      }, {
        authorization: `Bearer ${batchToken}`,
        ...validVersionHeaders,
      });
      assert(batchSaveSync.status === 200, "leaderboard batch save sync", responseSummary(batchSaveSync));
      assert(batchSaveSync.json?.data?.accepted === true, "leaderboard batch save sync", responseSummary(batchSaveSync));

      const batchSuspiciousSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-batch-risk-suspicious-${Date.now()}`,
        leaderboardId,
        stageId: "stage_997",
        teamHash: "team_qa_hash_batch_1",
        battleSeed: "seed_batch_suspicious",
        score: 66,
        proof: { score: 66 },
      }, {
        authorization: `Bearer ${batchToken}`,
        ...validVersionHeaders,
      });
      assert(batchSuspiciousSubmit.status === 400, "leaderboard batch suspicious submit", responseSummary(batchSuspiciousSubmit));
      assert(batchSuspiciousSubmit.json?.code === 47001, "leaderboard batch suspicious submit", responseSummary(batchSuspiciousSubmit));
      assert(batchSuspiciousSubmit.json?.data?.riskState === "suspicious", "leaderboard batch suspicious submit", responseSummary(batchSuspiciousSubmit));

      const batchReviewCandidateSubmit = await requestJson("POST", port, "/api/leaderboard/submit", {
        opId: `lb-batch-risk-restricted-${Date.now()}`,
        leaderboardId,
        stageId: "stage_996",
        teamHash: "team_qa_hash_batch_2",
        battleSeed: "seed_batch_restricted",
        score: 9999999,
        proof: { score: 120 },
      }, {
        authorization: `Bearer ${batchToken}`,
        ...validVersionHeaders,
      });
      assert(batchReviewCandidateSubmit.status === 400, "leaderboard batch review candidate", responseSummary(batchReviewCandidateSubmit));
      assert(batchReviewCandidateSubmit.json?.code === 47001, "leaderboard batch review candidate", responseSummary(batchReviewCandidateSubmit));
      assert(batchReviewCandidateSubmit.json?.data?.riskState === "suspicious", "leaderboard batch review candidate", responseSummary(batchReviewCandidateSubmit));
      assert(batchReviewCandidateSubmit.json?.data?.reason === "stage_mismatch", "leaderboard batch review candidate", responseSummary(batchReviewCandidateSubmit));

      const batchReview = await requestJson("POST", port, "/api/admin/leaderboard/review/batch", {
        items: [{ playerId: batchPlayerId, leaderboardId }],
        reason: "qa leaderboard batch review approve",
        actorId: "qa_admin",
        requestId: `leaderboard-review-batch-${Date.now()}`,
      }, adminHeaders);
      assert(batchReview.status === 200, "leaderboard batch review approve", responseSummary(batchReview));
      assert(batchReview.json?.data?.approvedCount === 1, "leaderboard batch review approve", responseSummary(batchReview));
      assert(batchReview.json?.data?.failedCount === 0, "leaderboard batch review approve", responseSummary(batchReview));
      assert(batchReview.json?.data?.results?.[0]?.playerId === batchPlayerId, "leaderboard batch review approve", responseSummary(batchReview));
      assert(batchReview.json?.data?.results?.[0]?.riskState === "normal", "leaderboard batch review approve", responseSummary(batchReview));
      assert(batchReview.json?.data?.results?.[0]?.score === 9999999, "leaderboard batch review approve", responseSummary(batchReview));

      const batchRiskRestrict = await requestJson("POST", port, "/api/admin/player/risk-state/batch", {
        playerIds: [playerId, batchPlayerId],
        riskState: "restricted",
        reason: "qa batch restrict",
        actorId: "qa_admin",
        requestId: `risk-batch-restrict-${Date.now()}`,
      }, adminHeaders);
      assert(batchRiskRestrict.status === 200, "player risk-state batch restrict", responseSummary(batchRiskRestrict));
      assert(batchRiskRestrict.json?.data?.updatedCount === 2, "player risk-state batch restrict", responseSummary(batchRiskRestrict));
      assert(batchRiskRestrict.json?.data?.failedCount === 0, "player risk-state batch restrict", responseSummary(batchRiskRestrict));
      assert(
        (batchRiskRestrict.json?.data?.results || []).every((item) => item.riskState === "restricted"),
        "player risk-state batch restrict",
        responseSummary(batchRiskRestrict),
      );

      const batchRiskClear = await requestJson("POST", port, "/api/admin/player/risk-state/batch", {
        playerIds: [playerId, batchPlayerId],
        riskState: "normal",
        reason: "qa batch clear",
        actorId: "qa_admin",
        requestId: `risk-batch-clear-${Date.now()}`,
      }, adminHeaders);
      assert(batchRiskClear.status === 200, "player risk-state batch clear", responseSummary(batchRiskClear));
      assert(batchRiskClear.json?.data?.updatedCount === 2, "player risk-state batch clear", responseSummary(batchRiskClear));
      assert(batchRiskClear.json?.data?.failedCount === 0, "player risk-state batch clear", responseSummary(batchRiskClear));
      assert(
        (batchRiskClear.json?.data?.results || []).every((item) => item.riskState === "normal"),
        "player risk-state batch clear",
        responseSummary(batchRiskClear),
      );

      const batchPlayerAfterClear = await requestJson("GET", port, `/api/admin/player/${encodeURIComponent(batchPlayerId)}`, null, adminHeaders);
      assert(batchPlayerAfterClear.status === 200, "batch player after clear", responseSummary(batchPlayerAfterClear));
      assert(batchPlayerAfterClear.json?.data?.player?.riskState === "normal", "batch player after clear", responseSummary(batchPlayerAfterClear));

      const leaderboardAfterBatchReview = await requestJson(
        "GET",
        port,
        `/api/leaderboard?leaderboardId=${encodeURIComponent(leaderboardId)}`,
        null,
        validVersionHeaders,
      );
      assert(leaderboardAfterBatchReview.status === 200, "leaderboard after batch review", responseSummary(leaderboardAfterBatchReview));
      assert(leaderboardAfterBatchReview.json?.data?.rankings?.[0]?.playerId === batchPlayerId, "leaderboard after batch review", responseSummary(leaderboardAfterBatchReview));
      assert(leaderboardAfterBatchReview.json?.data?.rankings?.[0]?.score === 9999999, "leaderboard after batch review", responseSummary(leaderboardAfterBatchReview));

      leaderboardExpectedTop.playerId = batchPlayerId;
      leaderboardExpectedTop.score = 9999999;
      pass("leaderboard chain", "submit -> anomaly filters -> single review -> batch review -> batch clear risk all behaved");
    } catch (error) {
      fail("leaderboard chain", error.message);
    }

    try {
      const localSavePayload = {
        deviceId,
        playerName: "QA Acceptance",
        version: 7,
        saveSize: 128,
        state: {
          stageId: 3,
          silver: 999,
        },
        timestamp: Date.now(),
        requestId: `local-save-${Date.now()}`,
      };
      const localSave = await requestJson("POST", port, "/api/save", localSavePayload, validVersionHeaders);
      assert(localSave.status === 200, "local save", responseSummary(localSave));
      assert(localSave.json?.data?.playerName === "QA Acceptance", "local save", responseSummary(localSave));
      assert(localSave.json?.data?.deduplicated === false, "local save", responseSummary(localSave));
      const firstLocalSaveServerTime = localSave.json?.data?.serverTime;
      assert(firstLocalSaveServerTime, "local save", responseSummary(localSave));

      const localSaveReplay = await requestJson("POST", port, "/api/save", localSavePayload, validVersionHeaders);
      assert(localSaveReplay.status === 200, "local save replay", responseSummary(localSaveReplay));
      assert(localSaveReplay.json?.data?.deduplicated === true, "local save replay", responseSummary(localSaveReplay));
      assert(localSaveReplay.json?.data?.serverTime === firstLocalSaveServerTime, "local save replay", responseSummary(localSaveReplay));

      const localLoad = await requestJson("GET", port, `/api/save?deviceId=${encodeURIComponent(deviceId)}`, null, validVersionHeaders);
      assert(localLoad.status === 200, "local load", responseSummary(localLoad));
      assert(localLoad.json?.data?.state?.silver === 999, "local load", responseSummary(localLoad));

      const saveHistory = await requestJson("GET", port, `/api/save/history?deviceId=${encodeURIComponent(deviceId)}`, null, validVersionHeaders);
      assert(saveHistory.status === 200, "save history", responseSummary(saveHistory));
      assert(Array.isArray(saveHistory.json?.data?.history), "save history", responseSummary(saveHistory));
      assert(saveHistory.json.data.history.length === 1, "save history", responseSummary(saveHistory));

      const adminSaveSummary = await requestJson("GET", port, `/api/admin/save-summary?playerId=${encodeURIComponent(playerId)}`, null, adminHeaders);
      assert(adminSaveSummary.status === 200, "admin save summary", responseSummary(adminSaveSummary));
      assert(adminSaveSummary.json?.data?.playerId === playerId, "admin save summary", responseSummary(adminSaveSummary));
      assert((adminSaveSummary.json?.data?.recentSnapshots || []).length >= 1, "admin save summary", responseSummary(adminSaveSummary));
      pass("local save chain", "save replay returned cached result and did not duplicate local history");
    } catch (error) {
      fail("local save chain", error.message);
    }

    try {
      const overviewBeforeAnalytics = await requestJson("GET", port, "/api/admin/overview", null, adminHeaders);
      assert(overviewBeforeAnalytics.status === 200, "analytics overview baseline", responseSummary(overviewBeforeAnalytics));
      const analyticsBaseline = overviewBeforeAnalytics.json?.data?.analyticsEventCount || 0;

      const analyticsRequestId = `analytics-${Date.now()}`;
      const analyticsPayload = {
        requestId: analyticsRequestId,
        events: [
          { event: "qa_acceptance_open", data: { deviceId, step: "baseline" }, ts: Date.now(), sessionId: "qa_session_a" },
          { event: "qa_acceptance_save", data: { deviceId, step: "post_local_save" }, ts: Date.now(), sessionId: "qa_session_a" },
        ],
      };
      const analyticsReport = await requestJson("POST", port, "/api/analytics", analyticsPayload, validVersionHeaders);
      assert(analyticsReport.status === 200, "analytics report", responseSummary(analyticsReport));
      assert(analyticsReport.json?.data?.deduplicated === false, "analytics report", responseSummary(analyticsReport));
      assert(analyticsReport.json?.data?.received === 2, "analytics report", responseSummary(analyticsReport));

      const overviewAfterAnalytics = await requestJson("GET", port, "/api/admin/overview", null, adminHeaders);
      assert(overviewAfterAnalytics.status === 200, "analytics overview after report", responseSummary(overviewAfterAnalytics));
      assert(
        (overviewAfterAnalytics.json?.data?.analyticsEventCount || 0) === analyticsBaseline + 2,
        "analytics overview after report",
        responseSummary(overviewAfterAnalytics),
      );

      const analyticsReplay = await requestJson("POST", port, "/api/analytics", analyticsPayload, validVersionHeaders);
      assert(analyticsReplay.status === 200, "analytics replay", responseSummary(analyticsReplay));
      assert(analyticsReplay.json?.data?.deduplicated === true, "analytics replay", responseSummary(analyticsReplay));
      assert(analyticsReplay.json?.data?.received === 2, "analytics replay", responseSummary(analyticsReplay));

      const overviewAfterReplay = await requestJson("GET", port, "/api/admin/overview", null, adminHeaders);
      assert(overviewAfterReplay.status === 200, "analytics overview after replay", responseSummary(overviewAfterReplay));
      assert(
        (overviewAfterReplay.json?.data?.analyticsEventCount || 0) === analyticsBaseline + 2,
        "analytics overview after replay",
        responseSummary(overviewAfterReplay),
      );

      const adminAuditLogs = await requestJson("GET", port, "/api/admin/audit-logs?limit=20", null, adminHeaders);
      assert(adminAuditLogs.status === 200, "admin audit logs", responseSummary(adminAuditLogs));
      assert(Array.isArray(adminAuditLogs.json?.data?.items), "admin audit logs", responseSummary(adminAuditLogs));
      assert((adminAuditLogs.json?.data?.items || []).length >= 1, "admin audit logs", responseSummary(adminAuditLogs));
      pass("analytics chain", "analytics batches now persist once and requestId replay does not duplicate writes");
    } catch (error) {
      fail("analytics chain", error.message);
    }

    try {
      const worldBossRequestId = `worldboss-${Date.now()}`;
      const worldBossAttack = await requestJson("POST", port, "/api/worldboss/attack", {
        deviceId,
        damage: 7,
        requestId: worldBossRequestId,
      }, validVersionHeaders);
      assert(worldBossAttack.status === 200, "world boss attack", responseSummary(worldBossAttack));
      assert(worldBossAttack.json?.data?.deduplicated === false, "world boss attack", responseSummary(worldBossAttack));
      assert((worldBossAttack.json?.data?.totalDamage || 0) >= 7, "world boss attack", responseSummary(worldBossAttack));
      auxiliaryProbe.worldBossDamage = worldBossAttack.json?.data?.totalDamage || 0;

      const worldBossReplay = await requestJson("POST", port, "/api/worldboss/attack", {
        deviceId,
        damage: 7,
        requestId: worldBossRequestId,
      }, validVersionHeaders);
      assert(worldBossReplay.status === 200, "world boss replay", responseSummary(worldBossReplay));
      assert(worldBossReplay.json?.data?.deduplicated === true, "world boss replay", responseSummary(worldBossReplay));
      assert(
        worldBossReplay.json?.data?.totalDamage === auxiliaryProbe.worldBossDamage,
        "world boss replay",
        responseSummary(worldBossReplay),
      );

      const worldBossAuditLogs = await requestJson(
        "GET",
        port,
        `/api/admin/audit-logs?limit=20&search=${encodeURIComponent("worldboss.attack")}`,
        null,
        adminHeaders,
      );
      assert(worldBossAuditLogs.status === 200, "world boss audit logs", responseSummary(worldBossAuditLogs));
      assert(
        (worldBossAuditLogs.json?.data?.items || []).some((item) => item.action === "worldboss.attack" && item.data?.deviceId === deviceId),
        "world boss audit logs",
        responseSummary(worldBossAuditLogs),
      );

      // chat 发送幂等 + 限流验证（chat.world scope, limit=5）
      const chatRequestId = `chat-world-${Date.now()}`;
      const chatSend = await requestJson("POST", port, "/api/chat/world", {
        deviceId,
        playerName: "QA Acceptance",
        msg: "hello liangshan",
        requestId: chatRequestId,
      }, validVersionHeaders);
      assert(chatSend.status === 200, "chat world send", responseSummary(chatSend));
      assert(chatSend.json?.data?.deduplicated === false, "chat world send", responseSummary(chatSend));

      const chatReplay = await requestJson("POST", port, "/api/chat/world", {
        deviceId,
        playerName: "QA Acceptance",
        msg: "hello liangshan",
        requestId: chatRequestId,
      }, validVersionHeaders);
      assert(chatReplay.status === 200, "chat world replay", responseSummary(chatReplay));
      assert(chatReplay.json?.data?.deduplicated === true, "chat world replay", responseSummary(chatReplay));

      // 连发超过 limit=5 触发 429（已发 2 条带不同 requestId，再补 4 条，第 6 条触发）
      let chatThrottleResponse = null;
      for (let index = 0; index < 6; index += 1) {
        chatThrottleResponse = await requestJson("POST", port, "/api/chat/world", {
          deviceId,
          playerName: "QA Acceptance",
          msg: `spam ${index}`,
          requestId: `chat-spam-${Date.now()}-${index}`,
        }, validVersionHeaders);
      }
      assert(chatThrottleResponse?.status === 429, "chat world rate limit", responseSummary(chatThrottleResponse));
      assert(chatThrottleResponse?.json?.code === 42902, "chat world rate limit", responseSummary(chatThrottleResponse));
      await new Promise((resolve) => setTimeout(resolve, 1100));
      // 窗口恢复后幂等回放仍返回 200
      const chatRecover = await requestJson("POST", port, "/api/chat/world", {
        deviceId,
        playerName: "QA Acceptance",
        msg: "hello liangshan",
        requestId: chatRequestId,
      }, validVersionHeaders);
      assert(chatRecover.status === 200, "chat world recover", responseSummary(chatRecover));
      assert(chatRecover.json?.data?.deduplicated === true, "chat world recover", responseSummary(chatRecover));

      const friendDeviceId = `qa-friend-${Date.now()}`;
      auxiliaryProbe.friendDeviceId = friendDeviceId;
      const defenseRequestId = `pvp-defense-${Date.now()}`;
      const pvpDefense = await requestJson("POST", port, "/api/pvp/defense", {
        deviceId: friendDeviceId,
        heroes: [
          { id: "hero_guard", name: "Guard", hp: 300, atk: 50, def: 20, speed: 10 },
        ],
        requestId: defenseRequestId,
      }, validVersionHeaders);
      assert(pvpDefense.status === 200, "friend defense bootstrap", responseSummary(pvpDefense));
      assert(pvpDefense.json?.data?.deduplicated === false, "friend defense bootstrap", responseSummary(pvpDefense));
      const defenseUpdatedAt = pvpDefense.json?.data?.updatedAt;
      assert(defenseUpdatedAt, "friend defense bootstrap", responseSummary(pvpDefense));

      const pvpDefenseReplay = await requestJson("POST", port, "/api/pvp/defense", {
        deviceId: friendDeviceId,
        heroes: [
          { id: "hero_guard", name: "Guard", hp: 300, atk: 50, def: 20, speed: 10 },
        ],
        requestId: defenseRequestId,
      }, validVersionHeaders);
      assert(pvpDefenseReplay.status === 200, "friend defense replay", responseSummary(pvpDefenseReplay));
      assert(pvpDefenseReplay.json?.data?.deduplicated === true, "friend defense replay", responseSummary(pvpDefenseReplay));
      assert(pvpDefenseReplay.json?.data?.updatedAt === defenseUpdatedAt, "friend defense replay", responseSummary(pvpDefenseReplay));

      const battleRequestId = `pvp-battle-${Date.now()}`;
      const pvpBattle = await requestJson("POST", port, "/api/pvp/battle", {
        attacker: {
          deviceId,
          heroes: [
            { id: "qa_attacker", name: "Striker", hp: 420, atk: 120, def: 30, speed: 15, level: 20 },
          ],
        },
        defenderId: friendDeviceId,
        requestId: battleRequestId,
      }, validVersionHeaders);
      assert(pvpBattle.status === 200, "pvp battle", responseSummary(pvpBattle));
      assert(pvpBattle.json?.data?.deduplicated === false, "pvp battle", responseSummary(pvpBattle));
      const battleId = pvpBattle.json?.data?.battleId;
      assert(battleId, "pvp battle", responseSummary(pvpBattle));

      const pvpBattleReplay = await requestJson("POST", port, "/api/pvp/battle", {
        attacker: {
          deviceId,
          heroes: [
            { id: "qa_attacker", name: "Striker", hp: 420, atk: 120, def: 30, speed: 15, level: 20 },
          ],
        },
        defenderId: friendDeviceId,
        requestId: battleRequestId,
      }, validVersionHeaders);
      assert(pvpBattleReplay.status === 200, "pvp battle replay", responseSummary(pvpBattleReplay));
      assert(pvpBattleReplay.json?.data?.deduplicated === true, "pvp battle replay", responseSummary(pvpBattleReplay));
      assert(pvpBattleReplay.json?.data?.battleId === battleId, "pvp battle replay", responseSummary(pvpBattleReplay));

      const pvpHistory = await requestJson(
        "GET",
        port,
        `/api/pvp/history?deviceId=${encodeURIComponent(deviceId)}`,
        null,
        validVersionHeaders,
      );
      assert(pvpHistory.status === 200, "pvp history", responseSummary(pvpHistory));
      assert(
        (pvpHistory.json?.data?.history || []).filter((item) => item.battleId === battleId).length === 1,
        "pvp history",
        responseSummary(pvpHistory),
      );

      const friendAddRequestId = `friends-add-${Date.now()}`;
      const friendAdd = await requestJson("POST", port, "/api/friends/add", {
        deviceId,
        playerName: "QA Acceptance",
        level: 20,
        power: 1200,
        friendId: friendDeviceId,
        requestId: friendAddRequestId,
      }, validVersionHeaders);
      assert(friendAdd.status === 200, "friend add", responseSummary(friendAdd));
      assert(friendAdd.json?.data?.gifted === true, "friend add", responseSummary(friendAdd));
      assert(friendAdd.json?.data?.deduplicated === false, "friend add", responseSummary(friendAdd));

      const friendAddReplay = await requestJson("POST", port, "/api/friends/add", {
        deviceId,
        playerName: "QA Acceptance",
        level: 20,
        power: 1200,
        friendId: friendDeviceId,
        requestId: friendAddRequestId,
      }, validVersionHeaders);
      assert(friendAddReplay.status === 200, "friend add replay", responseSummary(friendAddReplay));
      assert(friendAddReplay.json?.data?.deduplicated === true, "friend add replay", responseSummary(friendAddReplay));
      assert(friendAddReplay.json?.data?.gifted === true, "friend add replay", responseSummary(friendAddReplay));

      const friendMailList = await requestJson(
        "GET",
        port,
        `/api/mail/list?deviceId=${encodeURIComponent(friendDeviceId)}`,
        null,
        validVersionHeaders,
      );
      assert(friendMailList.status === 200, "friend mail list", responseSummary(friendMailList));
      assert(
        (friendMailList.json?.data?.mails || []).filter((item) => {
          const attachments = item.attachments || [];
          return item.type === "reward"
            && attachments.some((attachment) => attachment.type === "stamina" && attachment.amount === 5);
        }).length === 1,
        "friend mail list",
        responseSummary(friendMailList),
      );

      const claimAllRequestId = `mail-claim-all-${Date.now()}`;
      const claimAll = await requestJson("POST", port, "/api/mail/claim-all", {
        deviceId: friendDeviceId,
        requestId: claimAllRequestId,
      }, validVersionHeaders);
      assert(claimAll.status === 200, "mail claim all", responseSummary(claimAll));
      assert(claimAll.json?.data?.deduplicated === false, "mail claim all", responseSummary(claimAll));
      assert(claimAll.json?.data?.claimedCount === 1, "mail claim all", responseSummary(claimAll));
      assert(
        (claimAll.json?.data?.attachments || []).some((item) => item.type === "stamina" && item.amount === 5),
        "mail claim all",
        responseSummary(claimAll),
      );

      const claimAllReplay = await requestJson("POST", port, "/api/mail/claim-all", {
        deviceId: friendDeviceId,
        requestId: claimAllRequestId,
      }, validVersionHeaders);
      assert(claimAllReplay.status === 200, "mail claim all replay", responseSummary(claimAllReplay));
      assert(claimAllReplay.json?.data?.deduplicated === true, "mail claim all replay", responseSummary(claimAllReplay));
      assert(claimAllReplay.json?.data?.claimedCount === 1, "mail claim all replay", responseSummary(claimAllReplay));
      assert(
        (claimAllReplay.json?.data?.attachments || []).some((item) => item.type === "stamina" && item.amount === 5),
        "mail claim all replay",
        responseSummary(claimAllReplay),
      );

      const friendSearch = await requestJson(
        "GET",
        port,
        `/api/friends/search?deviceId=${encodeURIComponent(deviceId)}&q=${encodeURIComponent(friendDeviceId)}`,
        null,
        validVersionHeaders,
      );
      assert(friendSearch.status === 200, "friend search", responseSummary(friendSearch));
      assert(
        (friendSearch.json?.data?.players || []).some((item) => item.deviceId === friendDeviceId),
        "friend search",
        responseSummary(friendSearch),
      );

      const auxiliaryAuditLogs = await requestJson(
        "GET",
        port,
        `/api/admin/audit-logs?limit=50&search=${encodeURIComponent(friendDeviceId)}`,
        null,
        adminHeaders,
      );
      assert(auxiliaryAuditLogs.status === 200, "auxiliary audit logs", responseSummary(auxiliaryAuditLogs));
      assert(
        (auxiliaryAuditLogs.json?.data?.items || []).some((item) => item.action === "friends.add"),
        "auxiliary audit logs",
        responseSummary(auxiliaryAuditLogs),
      );
      assert(
        (auxiliaryAuditLogs.json?.data?.items || []).some((item) => item.action === "mail.claim_all"),
        "auxiliary audit logs",
        responseSummary(auxiliaryAuditLogs),
      );
      pass("auxiliary runtime chain", "world boss, pvp, friend gift, mail claim requestId replay, and chat send/idempotency/rate-limit all behaved without duplicate side effects");
    } catch (error) {
      fail("auxiliary runtime chain", error.message);
    }

    try {
      const requestId = `admin-mail-${Date.now()}`;
      const firstMailSend = await requestJson("POST", port, "/api/admin/mail/send", {
        playerId,
        actorId: "qa_admin",
        title: "QA Admin Mail",
        content: "idempotent admin mail check",
        attachments: [{ type: "silver", amount: 50 }],
        requestId,
      }, adminHeaders);
      assert(firstMailSend.status === 200, "admin mail send", responseSummary(firstMailSend));
      assert(firstMailSend.json?.data?.deduplicated === false, "admin mail send", responseSummary(firstMailSend));
      const mailId = firstMailSend.json?.data?.mail?.id;
      assert(mailId, "admin mail send", responseSummary(firstMailSend));

      const replayMailSend = await requestJson("POST", port, "/api/admin/mail/send", {
        playerId,
        actorId: "qa_admin",
        title: "QA Admin Mail",
        content: "idempotent admin mail check",
        attachments: [{ type: "silver", amount: 50 }],
        requestId,
      }, adminHeaders);
      assert(replayMailSend.status === 200, "admin mail send replay", responseSummary(replayMailSend));
      assert(replayMailSend.json?.data?.deduplicated === true, "admin mail send replay", responseSummary(replayMailSend));
      assert(replayMailSend.json?.data?.mail?.id === mailId, "admin mail send replay", responseSummary(replayMailSend));

      const adminMailList = await requestJson(
        "GET",
        port,
        `/api/admin/mail?limit=20&search=${encodeURIComponent(playerId)}`,
        null,
        adminHeaders,
      );
      assert(adminMailList.status === 200, "admin mail list", responseSummary(adminMailList));
      const adminMailItem = (adminMailList.json?.data?.items || []).find((item) => item.mailId === mailId);
      assert(adminMailItem?.playerId === playerId, "admin mail list", responseSummary(adminMailList));
      assert(adminMailItem?.source === "admin.mail_send", "admin mail list", responseSummary(adminMailList));
      assert(adminMailItem?.sentBy === "qa_admin", "admin mail list", responseSummary(adminMailList));
      assert((adminMailItem?.attachmentSummary || []).some((item) => item.type === "silver" && item.amount === 50), "admin mail list", responseSummary(adminMailList));

      const adminConfig = await requestJson("GET", port, "/api/admin/config", null, adminHeaders);
      assert(adminConfig.status === 200, "admin config", responseSummary(adminConfig));
      assert(adminConfig.json?.data?.manifest?.runtime?.database?.dialect === "sqlite", "admin config", responseSummary(adminConfig));
      assert(
        (adminConfig.json?.data?.manifest?.history || []).some(
          (item) => item.configVersion === manifestResponse.json?.data?.configVersion && item.status === "active",
        ),
        "admin config",
        responseSummary(adminConfig),
      );
      assert(Array.isArray(adminConfig.json?.data?.manifest?.configFiles), "admin config", responseSummary(adminConfig));
      assert((adminConfig.json?.data?.manifest?.configFiles || []).length > 0, "admin config", responseSummary(adminConfig));

      const mailAuditLogs = await requestJson(
        "GET",
        port,
        `/api/admin/audit-logs?limit=50&search=${encodeURIComponent("admin.mail_send")}`,
        null,
        adminHeaders,
      );
      assert(mailAuditLogs.status === 200, "admin mail audit logs", responseSummary(mailAuditLogs));
      assert(
        (mailAuditLogs.json?.data?.items || []).some((item) => item.action === "admin.mail_send" && item.data?.mailId === mailId),
        "admin mail audit logs",
        responseSummary(mailAuditLogs),
      );
      pass("admin idempotency", "admin mail send requestId replay returned cached result without duplicate side effects");
    } catch (error) {
      fail("admin idempotency", error.message);
    }

    try {
      const throttledRequestId = `admin-mail-throttle-${Date.now()}`;
      let throttleResponse = null;
      for (let index = 0; index < 21; index += 1) {
        throttleResponse = await requestJson("POST", port, "/api/admin/mail/send", {
          playerId,
          actorId: "qa_admin",
          title: "QA Admin Throttle",
          content: "rate limit check",
          attachments: [],
          requestId: throttledRequestId,
        }, adminHeaders);
      }
      assert(throttleResponse?.status === 429, "write rate limit", responseSummary(throttleResponse));
      assert(throttleResponse?.json?.code === 42902, "write rate limit", responseSummary(throttleResponse));
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const throttleRecovered = await requestJson("POST", port, "/api/admin/mail/send", {
        playerId,
        actorId: "qa_admin",
        title: "QA Admin Throttle",
        content: "rate limit check",
        attachments: [],
        requestId: throttledRequestId,
      }, adminHeaders);
      assert(throttleRecovered.status === 200, "write rate limit recovery", responseSummary(throttleRecovered));
      pass("write rate limit", "core admin write endpoint returns 429 when burst exceeds scoped bucket and recovers after window");
    } catch (error) {
      fail("write rate limit", error.message);
    }

    try {
      // 配置版本与灰度链路验证
      const manifestRes = await requestJson("GET", port, "/api/config/manifest", null, validVersionHeaders);
      assert(manifestRes.status === 200, "config manifest public", responseSummary(manifestRes));
      assert(manifestRes.json?.data?.configVersion === "v1.7.0", "config manifest public", responseSummary(manifestRes));
      assert(Array.isArray(manifestRes.json?.data?.files), "config manifest public", responseSummary(manifestRes));
      assert((manifestRes.json?.data?.files || []).length === 7, "config manifest public", responseSummary(manifestRes));

      // 验证每个配置文件 url 与 name 一致性
      const manifestFiles = manifestRes.json.data.files || [];
      for (const file of manifestFiles) {
        assert(
          file.url && file.name && file.hash && typeof file.size === "number",
          `config manifest file ${file.name}`,
          JSON.stringify(file),
        );
      }

      // 验证 products.json 已升级到 v2
      const productsEntry = manifestFiles.find((f) => f.name === "products.json");
      assert(productsEntry, "products.json in manifest", "must be present");
      assert(productsEntry.hash === "commerce-products-v2", "products.json hash", `expected commerce-products-v2, got ${productsEntry.hash}`);

      // 管理后台配置区版本校验
      const adminConfigV2 = await requestJson("GET", port, "/api/admin/config", null, adminHeaders);
      assert(adminConfigV2.status === 200, "admin config v2", responseSummary(adminConfigV2));
      assert(adminConfigV2.json?.data?.productsVersion === "commerce.v1", "admin config products version", responseSummary(adminConfigV2));
      assert(adminConfigV2.json?.data?.versions?.configVersion === "v1.7.0", "admin config version", responseSummary(adminConfigV2));

      pass("config version chain", "manifest 7 files validated, products upgraded to v2, admin config versions verified");
    } catch (error) {
      fail("config version chain", error.message);
    }

    try {
      const productsResponse = await requestJson("GET", port, "/api/shop/products", null, validVersionHeaders);
      assert(productsResponse.status === 200, "shop products", responseSummary(productsResponse));
      assert(Array.isArray(productsResponse.json?.data?.products), "shop products", responseSummary(productsResponse));
      const product = productsResponse.json.data.products.find((item) => item.productId === "jade_60")
        || productsResponse.json.data.products[0];
      assert(product?.productId, "shop products", responseSummary(productsResponse));

      const normalizeRiskBeforePayment = await requestJson("POST", port, "/api/admin/player/risk-state", {
        playerId,
        actorId: "qa_admin",
        riskState: "normal",
        reason: "prepare payment chain",
      }, adminHeaders);
      assert(normalizeRiskBeforePayment.status === 200, "payment chain risk reset", responseSummary(normalizeRiskBeforePayment));
      assert(normalizeRiskBeforePayment.json?.data?.riskState === "normal", "payment chain risk reset", responseSummary(normalizeRiskBeforePayment));

      const entitlementBaseline = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(entitlementBaseline.status === 200, "player entitlements baseline", responseSummary(entitlementBaseline));
      const baselineEntitlementCount = entitlementBaseline.json?.data?.entitlements?.length || 0;

      const wechatOrderKey = `pay-wx-${Date.now()}`;
      const orderCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: wechatOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(orderCreate.status === 201, "order create", responseSummary(orderCreate));
      assert(orderCreate.json?.data?.order?.status === "CREATED", "order create", responseSummary(orderCreate));
      assert(/mock-pay\.local\/wechat/.test(orderCreate.json?.data?.order?.payUrl || ""), "order create", responseSummary(orderCreate));
      const orderId = orderCreate.json.data.order.orderId;

      const orderReplay = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: wechatOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(orderReplay.status === 200, "order create idempotency", responseSummary(orderReplay));
      assert(orderReplay.json?.data?.created === false, "order create idempotency", responseSummary(orderReplay));
      assert(orderReplay.json?.data?.order?.orderId === orderId, "order create idempotency", responseSummary(orderReplay));
      assert(orderReplay.json?.data?.order?.payUrl === orderCreate.json?.data?.order?.payUrl, "order create idempotency", responseSummary(orderReplay));

      const notify = await requestJson("POST", port, "/api/pay/wechat/notify", {
        orderId,
        transactionId: `wx-${orderId}`,
        status: "SUCCESS",
        amountCents: product.priceCents,
      }, validVersionHeaders);
      assert(notify.status === 200, "wechat notify", responseSummary(notify));
      assert(notify.json?.data?.delivered === true, "wechat notify", responseSummary(notify));
      assert(notify.json?.data?.shipment?.status === "DELIVERED", "wechat notify", responseSummary(notify));
      const entitlementCount = notify.json?.data?.entitlements?.length || 0;
      assert(entitlementCount > 0, "wechat notify", responseSummary(notify));

      const replayNotify = await requestJson("POST", port, "/api/pay/wechat/notify", {
        orderId,
        transactionId: `wx-${orderId}`,
        status: "SUCCESS",
        amountCents: product.priceCents,
      }, validVersionHeaders);
      assert(replayNotify.status === 200, "wechat notify replay", responseSummary(replayNotify));
      assert(replayNotify.json?.data?.duplicate === true, "wechat notify replay", responseSummary(replayNotify));
      assert(replayNotify.json?.data?.delivered === false, "wechat notify replay", responseSummary(replayNotify));
      assert((replayNotify.json?.data?.entitlements?.length || 0) === entitlementCount, "wechat notify replay", responseSummary(replayNotify));

      const entitlements = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(entitlements.status === 200, "player entitlements", responseSummary(entitlements));
      const afterWechatEntitlementCount = entitlements.json?.data?.entitlements?.length || 0;
      assert(afterWechatEntitlementCount === entitlementCount, "player entitlements", responseSummary(entitlements));
      assert(afterWechatEntitlementCount > baselineEntitlementCount, "player entitlements", responseSummary(entitlements));
      assert(
        (entitlements.json?.data?.orders || []).some((item) => item.orderId === orderId),
        "player entitlements",
        responseSummary(entitlements),
      );

      const orderDetail = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(orderId)}`, null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(orderDetail.status === 200, "order detail", responseSummary(orderDetail));
      assert(orderDetail.json?.data?.order?.status === "DELIVERED", "order detail", responseSummary(orderDetail));
      assert(orderDetail.json?.data?.shipments?.length === 1, "order detail", responseSummary(orderDetail));
      assert(
        (orderDetail.json?.data?.events || []).some((item) => item.type === "paid")
          && (orderDetail.json?.data?.events || []).some((item) => item.type === "delivering")
          && (orderDetail.json?.data?.events || []).some((item) => item.type === "delivered"),
        "order detail",
        responseSummary(orderDetail),
      );

      const wrongDeviceOrderDetail = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(orderId)}`, null, {
        authorization: `Bearer ${token}`,
        "x-device-id": "qa-wrong-payment-device",
        ...validVersionHeaders,
      });
      assert(wrongDeviceOrderDetail.status === 403, "order detail device mismatch", responseSummary(wrongDeviceOrderDetail));
      assert(wrongDeviceOrderDetail.json?.code === 40301, "order detail device mismatch", responseSummary(wrongDeviceOrderDetail));

      const alipayOrderKey = `pay-ali-${Date.now()}`;
      const alipayCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "alipay",
        idempotencyKey: alipayOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(alipayCreate.status === 201, "alipay order create", responseSummary(alipayCreate));
      assert(alipayCreate.json?.data?.order?.status === "CREATED", "alipay order create", responseSummary(alipayCreate));
      assert(/alipay\/gateway\?/.test(alipayCreate.json?.data?.order?.payUrl || ""), "alipay order create", responseSummary(alipayCreate));
      const alipayOrderId = alipayCreate.json?.data?.order?.orderId;
      assert(alipayOrderId, "alipay order create", responseSummary(alipayCreate));

      const alipayNotify = await requestJson("POST", port, "/api/pay/alipay/notify", {
        orderId: alipayOrderId,
        tradeNo: `ali-${alipayOrderId}`,
        status: "SUCCESS",
        amountCents: product.priceCents,
      }, validVersionHeaders);
      assert(alipayNotify.status === 200, "alipay notify", responseSummary(alipayNotify));
      assert(alipayNotify.json?.data?.delivered === true, "alipay notify", responseSummary(alipayNotify));
      assert(alipayNotify.json?.data?.duplicate === false, "alipay notify", responseSummary(alipayNotify));
      assert(alipayNotify.json?.data?.shipment?.status === "DELIVERED", "alipay notify", responseSummary(alipayNotify));
      const alipayEntitlementCount = alipayNotify.json?.data?.entitlements?.length || 0;
      assert(alipayEntitlementCount >= afterWechatEntitlementCount, "alipay notify", responseSummary(alipayNotify));

      const alipayReplay = await requestJson("POST", port, "/api/pay/alipay/notify", {
        orderId: alipayOrderId,
        tradeNo: `ali-${alipayOrderId}`,
        status: "SUCCESS",
        amountCents: product.priceCents,
      }, validVersionHeaders);
      assert(alipayReplay.status === 200, "alipay notify replay", responseSummary(alipayReplay));
      assert(alipayReplay.json?.data?.duplicate === true, "alipay notify replay", responseSummary(alipayReplay));
      assert(alipayReplay.json?.data?.delivered === false, "alipay notify replay", responseSummary(alipayReplay));
      assert((alipayReplay.json?.data?.entitlements?.length || 0) === alipayEntitlementCount, "alipay notify replay", responseSummary(alipayReplay));

      const alipayOrderDetail = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(alipayOrderId)}`, null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(alipayOrderDetail.status === 200, "alipay order detail", responseSummary(alipayOrderDetail));
      assert(alipayOrderDetail.json?.data?.order?.provider === "alipay_h5", "alipay order detail", responseSummary(alipayOrderDetail));
      assert(alipayOrderDetail.json?.data?.shipments?.length === 1, "alipay order detail", responseSummary(alipayOrderDetail));

      const failedOrderKey = `pay-failed-${Date.now()}`;
      const failedCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: failedOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(failedCreate.status === 201, "failed order create", responseSummary(failedCreate));
      const failedOrderId = failedCreate.json?.data?.order?.orderId;
      assert(failedOrderId, "failed order create", responseSummary(failedCreate));

      const failedNotify = await requestJson("POST", port, "/api/pay/wechat/notify", {
        orderId: failedOrderId,
        transactionId: `wx-failed-${failedOrderId}`,
        status: "CLOSED",
        amountCents: product.priceCents,
      }, validVersionHeaders);
      assert(failedNotify.status === 200, "failed notify", responseSummary(failedNotify));
      assert(failedNotify.json?.data?.order?.status === "CLOSED", "failed notify", responseSummary(failedNotify));
      assert(failedNotify.json?.data?.order?.errorCode === "payment_cancelled", "failed notify", responseSummary(failedNotify));
      assert(failedNotify.json?.data?.order?.providerStatus === "CLOSED", "failed notify", responseSummary(failedNotify));
      assert((failedNotify.json?.data?.shipments || []).length === 0 || !failedNotify.json?.data?.shipment, "failed notify", responseSummary(failedNotify));
      assert(
        (failedNotify.json?.data?.events || []).some((item) => item.type === "closed"),
        "failed notify",
        responseSummary(failedNotify),
      );

      const failedOrderDetail = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(failedOrderId)}`, null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(failedOrderDetail.status === 200, "failed order detail", responseSummary(failedOrderDetail));
      assert(failedOrderDetail.json?.data?.order?.status === "CLOSED", "failed order detail", responseSummary(failedOrderDetail));
      assert(failedOrderDetail.json?.data?.order?.errorMessage === "payment cancelled before completion", "failed order detail", responseSummary(failedOrderDetail));
      assert(
        (failedOrderDetail.json?.data?.events || []).some((item) => item.type === "closed" && item.data?.reason === "payment_cancelled"),
        "failed order detail",
        responseSummary(failedOrderDetail),
      );

      const failedOrderQuery = await requestJson(
        "GET",
        port,
        `/api/pay/order/query?orderId=${encodeURIComponent(failedOrderId)}`,
        null,
        {
          authorization: `Bearer ${token}`,
          ...validVersionHeaders,
        },
      );
      assert(failedOrderQuery.status === 200, "failed order query", responseSummary(failedOrderQuery));
      assert(failedOrderQuery.json?.data?.order?.status === "CLOSED", "failed order query", responseSummary(failedOrderQuery));
      assert(failedOrderQuery.json?.data?.order?.errorCode === "payment_cancelled", "failed order query", responseSummary(failedOrderQuery));

      const providerQueryOrderKey = `pay-query-${Date.now()}`;
      const providerQueryCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: providerQueryOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(providerQueryCreate.status === 201, "provider query order create", responseSummary(providerQueryCreate));
      const providerQueryOrderId = providerQueryCreate.json?.data?.order?.orderId;
      assert(providerQueryOrderId, "provider query order create", responseSummary(providerQueryCreate));
      mockPaymentGateway.setStatus("wechat", providerQueryOrderId, "SUCCESS");

      const providerQuery = await requestJson(
        "GET",
        port,
        `/api/pay/order/query?orderId=${encodeURIComponent(providerQueryOrderId)}`,
        null,
        {
          authorization: `Bearer ${token}`,
          ...validVersionHeaders,
        },
      );
      assert(providerQuery.status === 200, "provider query sync", responseSummary(providerQuery));
      assert(providerQuery.json?.data?.order?.status === "DELIVERED", "provider query sync", responseSummary(providerQuery));
      assert(providerQuery.json?.data?.shipments?.length === 1, "provider query sync", responseSummary(providerQuery));

      const autoRecoverOrderKey = `pay-auto-recover-${Date.now()}`;
      const autoRecoverCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: autoRecoverOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(autoRecoverCreate.status === 201, "auto recover order create", responseSummary(autoRecoverCreate));
      const autoRecoverOrderId = autoRecoverCreate.json?.data?.order?.orderId;
      assert(autoRecoverOrderId, "auto recover order create", responseSummary(autoRecoverCreate));
      mockPaymentGateway.setStatus("wechat", autoRecoverOrderId, "SUCCESS");

      const entitlementsAutoRecover = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(entitlementsAutoRecover.status === 200, "player entitlements auto recover", responseSummary(entitlementsAutoRecover));
      assert(entitlementsAutoRecover.json?.data?.autoRecovered === true, "player entitlements auto recover", responseSummary(entitlementsAutoRecover));
      assert(
        (entitlementsAutoRecover.json?.data?.recoveries || []).some((item) => item.order?.orderId === autoRecoverOrderId && item.reconciled === true),
        "player entitlements auto recover",
        responseSummary(entitlementsAutoRecover),
      );
      assert(
        (entitlementsAutoRecover.json?.data?.orders || []).some((item) => item.orderId === autoRecoverOrderId && item.status === "DELIVERED"),
        "player entitlements auto recover",
        responseSummary(entitlementsAutoRecover),
      );

      const recoverOrderKey = `pay-recover-endpoint-${Date.now()}`;
      const recoverCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: recoverOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(recoverCreate.status === 201, "recover endpoint order create", responseSummary(recoverCreate));
      const recoverOrderId = recoverCreate.json?.data?.order?.orderId;
      assert(recoverOrderId, "recover endpoint order create", responseSummary(recoverCreate));
      mockPaymentGateway.setStatus("wechat", recoverOrderId, "SUCCESS");

      const recoverRequestId = `pay-orders-recover-${Date.now()}`;
      const recoverOrders = await requestJson("POST", port, "/api/pay/orders/recover", {
        requestId: recoverRequestId,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(recoverOrders.status === 200, "orders recover", responseSummary(recoverOrders));
      assert(recoverOrders.json?.data?.deduplicated === false, "orders recover", responseSummary(recoverOrders));
      assert((recoverOrders.json?.data?.recoveredCount || 0) >= 1, "orders recover", responseSummary(recoverOrders));
      assert(
        (recoverOrders.json?.data?.recoveries || []).some((item) => item.order?.orderId === recoverOrderId && item.reconciled === true),
        "orders recover",
        responseSummary(recoverOrders),
      );

      const recoverOrdersReplay = await requestJson("POST", port, "/api/pay/orders/recover", {
        requestId: recoverRequestId,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(recoverOrdersReplay.status === 200, "orders recover replay", responseSummary(recoverOrdersReplay));
      assert(recoverOrdersReplay.json?.data?.deduplicated === true, "orders recover replay", responseSummary(recoverOrdersReplay));
      assert(
        (recoverOrdersReplay.json?.data?.recoveries || []).some((item) => item.order?.orderId === recoverOrderId && item.reconciled === true),
        "orders recover replay",
        responseSummary(recoverOrdersReplay),
      );

      const entitlementsAfterAlipay = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(entitlementsAfterAlipay.status === 200, "player entitlements after alipay", responseSummary(entitlementsAfterAlipay));
      assert(
        (entitlementsAfterAlipay.json?.data?.orders || []).some((item) => item.orderId === alipayOrderId),
        "player entitlements after alipay",
        responseSummary(entitlementsAfterAlipay),
      );
      assert(
        (entitlementsAfterAlipay.json?.data?.orders || []).some((item) => item.orderId === autoRecoverOrderId && item.status === "DELIVERED"),
        "player entitlements after alipay",
        responseSummary(entitlementsAfterAlipay),
      );
      assert(
        (entitlementsAfterAlipay.json?.data?.orders || []).some((item) => item.orderId === recoverOrderId && item.status === "DELIVERED"),
        "player entitlements after alipay",
        responseSummary(entitlementsAfterAlipay),
      );
      assert(
        (entitlementsAfterAlipay.json?.data?.entitlements?.length || 0) >= alipayEntitlementCount,
        "player entitlements after alipay",
        responseSummary(entitlementsAfterAlipay),
      );

      const reconcileOrderKey = `pay-reconcile-${Date.now()}`;
      const reconcileCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: reconcileOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(reconcileCreate.status === 201, "reconcile order create", responseSummary(reconcileCreate));
      const reconcileOrderId = reconcileCreate.json?.data?.order?.orderId;
      assert(reconcileOrderId, "reconcile order create", responseSummary(reconcileCreate));
      mockPaymentGateway.setStatus("wechat", reconcileOrderId, "SUCCESS");

      const wrongDeviceReconcile = await requestJson("POST", port, "/api/pay/order/reconcile", {
        orderId: reconcileOrderId,
      }, {
        authorization: `Bearer ${token}`,
        "x-device-id": "qa-wrong-payment-device",
        ...validVersionHeaders,
      });
      assert(wrongDeviceReconcile.status === 403, "order reconcile device mismatch", responseSummary(wrongDeviceReconcile));
      assert(wrongDeviceReconcile.json?.code === 40301, "order reconcile device mismatch", responseSummary(wrongDeviceReconcile));

      const reconcile = await requestJson("POST", port, "/api/pay/order/reconcile", {
        orderId: reconcileOrderId,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(reconcile.status === 200, "order reconcile", responseSummary(reconcile));
      assert(reconcile.json?.data?.reconciled === true, "order reconcile", responseSummary(reconcile));
      assert(reconcile.json?.data?.order?.status === "DELIVERED", "order reconcile", responseSummary(reconcile));
      assert(reconcile.json?.data?.shipment?.status === "DELIVERED", "order reconcile", responseSummary(reconcile));
      const reconcileEntitlementCount = reconcile.json?.data?.entitlements?.length || 0;
      assert(reconcileEntitlementCount >= alipayEntitlementCount, "order reconcile", responseSummary(reconcile));

      const reconcileReplay = await requestJson("POST", port, "/api/pay/order/reconcile", {
        orderId: reconcileOrderId,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(reconcileReplay.status === 200, "order reconcile replay", responseSummary(reconcileReplay));
      assert(reconcileReplay.json?.data?.reconciled === false, "order reconcile replay", responseSummary(reconcileReplay));
      assert(reconcileReplay.json?.data?.shipment?.status === "DELIVERED", "order reconcile replay", responseSummary(reconcileReplay));
      assert((reconcileReplay.json?.data?.entitlements?.length || 0) === reconcileEntitlementCount, "order reconcile replay", responseSummary(reconcileReplay));

      const reconcileOrderDetail = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(reconcileOrderId)}`, null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(reconcileOrderDetail.status === 200, "reconcile order detail", responseSummary(reconcileOrderDetail));
      assert(reconcileOrderDetail.json?.data?.order?.status === "DELIVERED", "reconcile order detail", responseSummary(reconcileOrderDetail));
      assert(reconcileOrderDetail.json?.data?.shipments?.length === 1, "reconcile order detail", responseSummary(reconcileOrderDetail));

      const entitlementsAfterReconcile = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(entitlementsAfterReconcile.status === 200, "player entitlements after reconcile", responseSummary(entitlementsAfterReconcile));
      assert(
        (entitlementsAfterReconcile.json?.data?.orders || []).some((item) => item.orderId === reconcileOrderId),
        "player entitlements after reconcile",
        responseSummary(entitlementsAfterReconcile),
      );
      assert(
        (entitlementsAfterReconcile.json?.data?.entitlements?.length || 0) === reconcileEntitlementCount,
        "player entitlements after reconcile",
        responseSummary(entitlementsAfterReconcile),
      );

      await sleep(1100);
      const restrictedRecoverOrderKey = `pay-restricted-${Date.now()}`;
      const restrictedRecoverCreate = await requestJson("POST", port, "/api/pay/order/create", {
        productId: product.productId,
        provider: "wechat",
        idempotencyKey: restrictedRecoverOrderKey,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(restrictedRecoverCreate.status === 201, "restricted recover order create", responseSummary(restrictedRecoverCreate));
      const restrictedRecoverOrderId = restrictedRecoverCreate.json?.data?.order?.orderId;
      assert(restrictedRecoverOrderId, "restricted recover order create", responseSummary(restrictedRecoverCreate));

      const restrictPlayer = await requestJson("POST", port, "/api/admin/player/risk-state", {
        playerId,
        actorId: "qa_admin",
        riskState: "restricted",
        reason: "commercial recovery lock",
      }, adminHeaders);
      assert(restrictPlayer.status === 200, "restrict player for payment recovery", responseSummary(restrictPlayer));
      assert(restrictPlayer.json?.data?.riskState === "restricted", "restrict player for payment recovery", responseSummary(restrictPlayer));

      const restrictedOrderRecover = await requestJson("POST", port, "/api/pay/orders/recover", {
        requestId: `restricted-recover-${Date.now()}`,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(restrictedOrderRecover.status === 403, "restricted order recover blocked", responseSummary(restrictedOrderRecover));
      assert(restrictedOrderRecover.json?.code === 47005, "restricted order recover blocked", responseSummary(restrictedOrderRecover));
      assert(restrictedOrderRecover.json?.data?.riskState === "restricted", "restricted order recover blocked", responseSummary(restrictedOrderRecover));

      const restrictedReconcile = await requestJson("POST", port, "/api/pay/order/reconcile", {
        orderId: restrictedRecoverOrderId,
      }, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(restrictedReconcile.status === 403, "restricted order reconcile blocked", responseSummary(restrictedReconcile));
      assert(restrictedReconcile.json?.code === 47005, "restricted order reconcile blocked", responseSummary(restrictedReconcile));
      assert(restrictedReconcile.json?.data?.riskState === "restricted", "restricted order reconcile blocked", responseSummary(restrictedReconcile));

      const restrictedEntitlements = await requestJson("GET", port, "/api/player/entitlements", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(restrictedEntitlements.status === 200, "restricted entitlements recovery skipped", responseSummary(restrictedEntitlements));
      assert(restrictedEntitlements.json?.data?.autoRecovered === false, "restricted entitlements recovery skipped", responseSummary(restrictedEntitlements));
      assert(
        (restrictedEntitlements.json?.data?.recoveryFailures || []).some((item) => item.code === 47005),
        "restricted entitlements recovery skipped",
        responseSummary(restrictedEntitlements),
      );

      mockPaymentGateway.setStatus("wechat", restrictedRecoverOrderId, "SUCCESS");
      const adminReconcileRestricted = await requestJson("POST", port, "/api/admin/order/reconcile", {
        orderId: restrictedRecoverOrderId,
        actorId: "qa_admin",
        requestId: `admin-reconcile-restricted-${Date.now()}`,
      }, adminHeaders);
      assert(adminReconcileRestricted.status === 200, "admin reconcile restricted player order", responseSummary(adminReconcileRestricted));
      assert(adminReconcileRestricted.json?.data?.reconciled === true, "admin reconcile restricted player order", responseSummary(adminReconcileRestricted));
      assert(adminReconcileRestricted.json?.data?.order?.status === "DELIVERED", "admin reconcile restricted player order", responseSummary(adminReconcileRestricted));

      commercialProbe.reconcileOrderId = reconcileOrderId;
      commercialProbe.reconcileEntitlementCount = reconcileEntitlementCount;
      pass("payment delivery chain", "wechat notify, alipay notify replay, restricted recovery guard, and reconcile fallback all behaved");
    } catch (error) {
      fail("payment delivery chain", error.message);
    }

    try {
      await stopServer(child);
      child = null;

      child = await startServer(port, serverLogs, serverEnv);

      const guestAuthAfterRestart = await requestJson("POST", port, "/api/auth/guest", { deviceId }, validVersionHeaders);
      assert(guestAuthAfterRestart.status === 200, "player persistence after restart", responseSummary(guestAuthAfterRestart));
      assert(guestAuthAfterRestart.json?.data?.playerId === playerId, "player persistence after restart", responseSummary(guestAuthAfterRestart));
      assert(guestAuthAfterRestart.json?.data?.token === token, "player persistence after restart", responseSummary(guestAuthAfterRestart));

      const latestAfterRestart = await requestJson("GET", port, "/api/save/latest", null, {
        authorization: `Bearer ${token}`,
        ...validVersionHeaders,
      });
      assert(latestAfterRestart.status === 200, "cloud save persistence after restart", responseSummary(latestAfterRestart));
      assert(latestAfterRestart.json?.data?.latest?.summary?.stageId === "stage_010", "cloud save persistence after restart", responseSummary(latestAfterRestart));

      const localLoadAfterRestart = await requestJson("GET", port, `/api/save?deviceId=${encodeURIComponent(deviceId)}`, null, validVersionHeaders);
      assert(localLoadAfterRestart.status === 200, "local save persistence after restart", responseSummary(localLoadAfterRestart));
      assert(localLoadAfterRestart.json?.data?.state?.silver === 999, "local save persistence after restart", responseSummary(localLoadAfterRestart));

      const saveHistoryAfterRestart = await requestJson("GET", port, `/api/save/history?deviceId=${encodeURIComponent(deviceId)}`, null, validVersionHeaders);
      assert(saveHistoryAfterRestart.status === 200, "local save history persistence after restart", responseSummary(saveHistoryAfterRestart));
      assert((saveHistoryAfterRestart.json?.data?.history?.length || 0) >= 1, "local save history persistence after restart", responseSummary(saveHistoryAfterRestart));

      const leaderboardAfterRestart = await requestJson(
        "GET",
        port,
        `/api/leaderboard?leaderboardId=${encodeURIComponent(leaderboardId)}`,
        null,
        validVersionHeaders,
      );
      assert(leaderboardAfterRestart.status === 200, "leaderboard persistence after restart", responseSummary(leaderboardAfterRestart));
      assert(
        leaderboardAfterRestart.json?.data?.rankings?.[0]?.playerId === leaderboardExpectedTop.playerId,
        "leaderboard persistence after restart",
        responseSummary(leaderboardAfterRestart),
      );
      assert(
        leaderboardAfterRestart.json?.data?.rankings?.[0]?.score === leaderboardExpectedTop.score,
        "leaderboard persistence after restart",
        responseSummary(leaderboardAfterRestart),
      );
      if (auxiliaryProbe.worldBossDamage > 0) {
        const worldBossAfterRestart = await requestJson("GET", port, "/api/worldboss", null, validVersionHeaders);
        assert(worldBossAfterRestart.status === 200, "world boss persistence after restart", responseSummary(worldBossAfterRestart));
        assert(
          (worldBossAfterRestart.json?.data?.damage?.[deviceId] || 0) >= auxiliaryProbe.worldBossDamage,
          "world boss persistence after restart",
          responseSummary(worldBossAfterRestart),
        );
      }
      if (auxiliaryProbe.friendDeviceId) {
        const friendSearchAfterRestart = await requestJson(
          "GET",
          port,
          `/api/friends/search?deviceId=${encodeURIComponent(deviceId)}&q=${encodeURIComponent(auxiliaryProbe.friendDeviceId)}`,
          null,
          validVersionHeaders,
        );
        assert(friendSearchAfterRestart.status === 200, "friend profile persistence after restart", responseSummary(friendSearchAfterRestart));
        assert(
          (friendSearchAfterRestart.json?.data?.players || []).some((item) => item.deviceId === auxiliaryProbe.friendDeviceId),
          "friend profile persistence after restart",
          responseSummary(friendSearchAfterRestart),
        );
      }
      if (commercialProbe.reconcileOrderId) {
        const orderAfterRestart = await requestJson("GET", port, `/api/pay/order/${encodeURIComponent(commercialProbe.reconcileOrderId)}`, null, {
          authorization: `Bearer ${token}`,
          ...validVersionHeaders,
        });
        assert(orderAfterRestart.status === 200, "commercial order persistence after restart", responseSummary(orderAfterRestart));
        assert(orderAfterRestart.json?.data?.order?.status === "DELIVERED", "commercial order persistence after restart", responseSummary(orderAfterRestart));
        assert(orderAfterRestart.json?.data?.shipments?.length === 1, "commercial order persistence after restart", responseSummary(orderAfterRestart));

        const entitlementsAfterRestart = await requestJson("GET", port, "/api/player/entitlements", null, {
          authorization: `Bearer ${token}`,
          ...validVersionHeaders,
        });
        assert(entitlementsAfterRestart.status === 200, "commercial entitlements persistence after restart", responseSummary(entitlementsAfterRestart));
        assert(
          (entitlementsAfterRestart.json?.data?.entitlements?.length || 0) === commercialProbe.reconcileEntitlementCount,
          "commercial entitlements persistence after restart",
          responseSummary(entitlementsAfterRestart),
        );
      }
      pass("restart persistence", "player session, local/cloud save, leaderboard, world boss, friend profile, order, and entitlements survived restart");
    } catch (error) {
      fail("restart persistence", error.message);
    }
  } catch (error) {
    fail("acceptance regression bootstrap", error.message);
    if (serverLogs.length) {
      log("");
      log("=== server logs ===");
      serverLogs.join("").trimEnd().split(/\r?\n/).forEach((line) => log(line));
    }
  } finally {
    await stopServer(child);
    await stopHttpServer(mockPaymentGateway?.server);
    if (failed > 0 && serverLogs.length) {
      log("");
      log("=== server logs ===");
      serverLogs.join("").trimEnd().split(/\r?\n/).forEach((line) => log(line));
    }
    log("");
    log(`Summary: passed=${passed}, failed=${failed}`);
    writeFileSync(RESULT_PATH, `${logLines.join("\n")}\n`, "utf8");
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  fail("fatal", error.message);
  log(`Summary: passed=${passed}, failed=${failed}`);
  writeFileSync(RESULT_PATH, `${logLines.join("\n")}\n`, "utf8");
  process.exit(1);
});
