const express = require("express");
const cors = require("cors");
const { readFileSync } = require("fs");
const { join } = require("path");
const { createProviderManager } = require("./paymentProviders.cjs");
const { createServerRepositories } = require("./repositories/index.cjs");
const { resolveRuntimeConfig, summarizeRuntimeConfig } = require("./runtimeConfig.cjs");

const DATA_DIR = join(__dirname, "data");
const ROOT_DIR = join(__dirname, "..");
const runtimeConfig = resolveRuntimeConfig({ dataDir: DATA_DIR, env: process.env, port: process.env.PORT });
if (!runtimeConfig.ready) {
  const startupSummary = summarizeRuntimeConfig(runtimeConfig);
  process.stderr.write(`[startup] invalid runtime configuration: ${startupSummary.errors.join(" | ")}\n`);
  process.exit(1);
}
const PORT = runtimeConfig.port;
const ROOT_MANIFEST_PATH = join(ROOT_DIR, "configs", "manifest.json");
const manifest = (() => {
  try {
    return JSON.parse(readFileSync(ROOT_MANIFEST_PATH, "utf8"));
  } catch (_e) {
    return JSON.parse(readFileSync(join(__dirname, "manifest.json"), "utf8"));
  }
})();
const MIN_CLIENT_VERSION = manifest.minClientVersion || manifest.clientVersion || "";
const MIN_CONFIG_VERSION = manifest.minConfigVersion || manifest.currentConfigVersion || manifest.configVersion || "";
const MAX_DEVICE_ID_LENGTH = 128;
const MAX_PLAYER_NAME_LENGTH = 32;
const MAX_ID_LENGTH = 64;
const MAX_STAGE_ID_LENGTH = 64;
const MAX_HASH_LENGTH = 128;
const MAX_SAVE_STATE_BYTES = 512 * 1024;
const MAX_SAVE_SNAPSHOT_BYTES = 768 * 1024;
const MAX_QUEUE_BYTES = 128 * 1024;
const MAX_PROOF_BYTES = 8 * 1024;
const MAX_SAVE_HISTORY_ITEMS = 20;
const MAX_LEADERBOARD_SCORE = 100000000;
const LEADERBOARD_COOLDOWN_MS = 60000;
const MAX_PROVIDER_LENGTH = 32;
const MAX_ANALYTICS_BATCH_BYTES = 128 * 1024;
const MAX_ANALYTICS_BATCH_ITEMS = 100;
const ADMIN_TOKEN = runtimeConfig.adminToken;
const repositories = createServerRepositories({
  dataDir: DATA_DIR,
  rootDir: ROOT_DIR,
  env: runtimeConfig.env,
  databaseConfig: runtimeConfig.databaseConfig,
});
const commercialStore = repositories.commercialStore;
const gameDataRepository = repositories.gameDataRepository;
const databaseConfig = runtimeConfig.databaseConfig;
const commercialRepositoryMode = repositories.commercialRepositoryMode;
const gameDataRepositoryMode = repositories.gameDataRepositoryMode;
const paymentProviderManager = createProviderManager({
  env: runtimeConfig.env,
  publicOrigin: runtimeConfig.publicOrigin,
});
const RATE_LIMIT_WINDOW_MS = 1000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const rateLimitTrack = new Map();
const writeRateLimitTrack = new Map();

const app = express();
const captureRawBody = (req, _res, buffer) => {
  if (buffer && buffer.length > 0) {
    req.rawBody = Buffer.from(buffer);
  }
};

// --- 涓棿浠?---
app.use(cors());
app.use(express.json({ limit: "1mb", verify: captureRawBody }));
app.use(express.urlencoded({ extended: false, limit: "1mb", verify: captureRawBody }));
app.use((req, res, next) => {
  if (req.path === "/" || req.path === "/health" || req.path === "/api/health") {
    return next();
  }
  const key = req.ip || req.socket?.remoteAddress || "unknown";
  const currentNow = Date.now();
  const entry = rateLimitTrack.get(key);
  if (!entry || currentNow - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitTrack.set(key, { windowStart: currentNow, count: 1 });
    return next();
  }
  entry.count += 1;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    return res.status(429).json({ code: 42901, msg: "too many requests", data: null });
  }
  return next();
});
app.get("/", (_req, res) => res.sendFile(join(ROOT_DIR, "index.html")));
app.get("/admin", (_req, res) => res.sendFile(join(__dirname, "public", "admin.html")));
app.get("/styles.css", (_req, res) => res.sendFile(join(ROOT_DIR, "styles.css")));
app.use("/src", express.static(join(ROOT_DIR, "src"), { fallthrough: false }));
app.use("/configs", express.static(join(ROOT_DIR, "configs"), { fallthrough: false }));

// --- 鎸佷箙鍖栧伐鍏?---
function persistPlayers() {
  return gameDataRepository.savePlayers(players);
}

function persistLeaderboards() {
  return gameDataRepository.saveLeaderboards(leaderboards);
}

function persistSaves() {
  gameDataRepository.saveSaves(saves);
  gameDataRepository.saveSaveHistory(saveHistory);
}

function persistAuxiliaryState() {
  return gameDataRepository.saveAuxiliaryState({
    worldBossState,
    playerProfiles,
    friendGifts,
    guildWarData,
    guildWarSeasons,
  });
}

// --- 鏁版嵁瀛樺偍锛堝唴瀛?+ 鏂囦欢鎸佷箙鍖栵級 ---
const persistedState = gameDataRepository.loadState();
const players = persistedState.players;       // playerId 鈫?player
const idempotency = new Map();   // playerId:opId 鈫?cached result
const leaderboards = persistedState.leaderboards;  // leaderboardId 鈫?entry[]
let saves = persistedState.saves;           // deviceId 鈫?save data
let worldMessages = persistedState.worldMessages;          // 鑱婂ぉ涓栫晫娑堟伅
let guildMessages = persistedState.guildMessages;   // guildName 鈫?msg[]
let worldBossState = persistedState.worldBossState;
let guilds = persistedState.guilds;         // guildName 鈫?guild data
let friendsMap = persistedState.friendsMap;      // deviceId 鈫?friend list
let playerProfiles = persistedState.playerProfiles;  // deviceId 鈫?profile
let friendGifts = persistedState.friendGifts;     // 璧犻€佽褰?
let mailStore = persistedState.mailStore;       // deviceId 鈫?mail[]
const saveHistory = persistedState.saveHistory;   // deviceId 鈫?save history

function persistAll() {
  gameDataRepository.saveAll({
    players,
    leaderboards,
    saves,
    worldMessages,
    guildMessages,
    worldBossState,
    guilds,
    friendsMap,
    playerProfiles,
    friendGifts,
    mailStore,
    saveHistory,
    guildWarData,
    guildWarSeasons,
  });
}

// 瀹氭湡娓呯悊锛歩dempotency entries锛堣秴杩?灏忔椂锛夛紝inactive players锛堣秴杩?4灏忔椂锛?
setInterval(() => {
  const cutoff1h = now() - 60 * 60 * 1000;
  for (const [key, val] of idempotency) {
    if (val && val.timestamp && val.timestamp < cutoff1h) idempotency.delete(key);
  }

  const cutoff24h = now() - 24 * 60 * 60 * 1000;
  for (const [id, p] of players) {
    if (p.lastSeen && p.lastSeen < cutoff24h) players.delete(id);
  }
}, 30 * 60 * 1000); // 姣?0鍒嗛挓娓呯悊涓€娆?

// 姣?鍒嗛挓鑷姩淇濆瓨
setInterval(() => { persistAll(); console.log("[persist] Auto-saved"); }, 5 * 60 * 1000);

// 杩涚▼閫€鍑烘椂淇濆瓨
process.on("SIGINT", () => { persistAll(); process.exit(0); });
process.on("SIGTERM", () => { persistAll(); process.exit(0); });

console.log("[persist] Data loaded from", DATA_DIR, gameDataRepository.overview({
  players,
  saves,
  leaderboards,
  guilds,
  friendsMap,
  playerProfiles,
  friendGifts,
  mailStore,
  worldMessages,
  guildMessages,
  saveHistory,
  guildWarSeasons: persistedState.guildWarSeasons,
}));
commercialStore.init();
commercialStore.upsertConfigVersion({
  configVersion: manifest.currentConfigVersion || manifest.configVersion || "",
  manifest,
  rolloutPercent: Number(manifest.gray?.rolloutPercent) || 0,
  status: "active",
  createdAt: Number(manifest.generatedAt) || now(),
});
console.log("[storage] Database runtime", {
  dialect: databaseConfig.dialect,
  ready: databaseConfig.ready,
  databasePath: databaseConfig.databasePath || "",
  gameDataRepositoryMode,
  commercialRepositoryMode,
  reason: databaseConfig.reason || "",
});
console.log("[config] Runtime", summarizeRuntimeConfig(runtimeConfig));

// --- 宸ュ叿鍑芥暟 ---

function now() {
  return Date.now();
}

function createId(prefix) {
  return `${prefix}_${now()}_${Math.random().toString(16).slice(2)}`;
}

function cloneJson(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function getToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function getPlayer(req) {
  const token = getToken(req);
  for (const player of players.values()) {
    if (player.token === token) {
      player.lastSeen = now();
      return player;
    }
  }
  return null;
}

function findPlayerByDeviceId(deviceId) {
  if (!deviceId) return null;
  for (const player of players.values()) {
    if (player.deviceId === deviceId) {
      player.lastSeen = now();
      return player;
    }
  }
  return null;
}

function ensurePlayerDeviceMatch(req, player) {
  const headerDeviceId = getSingleHeaderValue(req.headers["x-device-id"]);
  if (headerDeviceId && player?.deviceId && headerDeviceId !== player.deviceId) {
    return makeValidationError("forbidden", "deviceId does not match authenticated player", 403, 40301);
  }
  return null;
}

function requireAuthenticatedPlayer(req, res) {
  const player = getPlayer(req);
  if (!player) {
    respond(res, 401, 40101, "unauthorized");
    return null;
  }
  const deviceMismatch = ensurePlayerDeviceMatch(req, player);
  if (deviceMismatch) {
    respondError(res, deviceMismatch);
    return null;
  }
  return player;
}

function getOpCache(playerId, opId) {
  return getScopedOpCache(`player:${playerId}`, opId);
}

function getScopedOpCache(scopeId, opId) {
  if (!scopeId || !opId) return null;
  return idempotency.get(`${scopeId}:${opId}`) || null;
}

function extractRequestId(req, body = {}) {
  const raw = body.requestId
    || body.opId
    || body.idempotencyKey
    || getSingleHeaderValue(req.headers["x-request-id"])
    || getSingleHeaderValue(req.headers["idempotency-key"])
    || "";
  return String(raw || "").trim().slice(0, MAX_ID_LENGTH);
}

function replayCachedOperation(res, cached, requestId) {
  if (!cached) return false;
  respond(res, cached.status || 200, 0, "ok", {
    ...(cloneJson(cached.data) || {}),
    requestId,
    deduplicated: true,
  });
  return true;
}

function storeScopedOpCache(scopeId, opId, value) {
  if (!opId) return null;
  idempotency.set(`${scopeId}:${opId}`, cloneJson({ ...value, timestamp: now() }));
  return value;
}

function storeOpCache(playerId, opId, value) {
  storeScopedOpCache(`player:${playerId}`, opId, value);
}

function getScopedRequestState(req, res, scopeId, body = {}) {
  const requestId = extractRequestId(req, body);
  if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
    return { requestId, replayed: true };
  }
  return { requestId, replayed: false };
}

function respondScopedWriteSuccess(res, scopeId, requestId, data = {}, status = 200) {
  const responseData = {
    ...(cloneJson(data) || {}),
    requestId,
    deduplicated: false,
  };
  storeScopedOpCache(scopeId, requestId, { status, data: responseData });
  respond(res, status, 0, "ok", responseData);
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function makeValidationError(message, detail, status = 400, code = 40001) {
  return {
    status,
    code,
    message,
    data: detail ? { detail } : {},
  };
}

function getSingleHeaderValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function getWriteRateIdentity(req, explicitIdentity = "") {
  if (explicitIdentity) return String(explicitIdentity);
  const headerDeviceId = getSingleHeaderValue(req.headers["x-device-id"]);
  const token = readAdminToken(req);
  return String(
    explicitIdentity
    || token
    || req.body?.playerId
    || req.body?.deviceId
    || req.query?.playerId
    || req.query?.deviceId
    || headerDeviceId
    || req.ip
    || req.socket?.remoteAddress
    || "anonymous",
  );
}

function enforceWriteRateLimit(req, res, {
  scope,
  identity = "",
  limit = 20,
  windowMs = 1000,
} = {}) {
  const key = `${scope}:${getWriteRateIdentity(req, identity)}`;
  const currentNow = Date.now();
  const entry = writeRateLimitTrack.get(key);
  if (!entry || currentNow - entry.windowStart >= windowMs) {
    writeRateLimitTrack.set(key, { windowStart: currentNow, count: 1 });
    return true;
  }
  entry.count += 1;
  if (entry.count > limit) {
    const retryAfterMs = Math.max(0, windowMs - (currentNow - entry.windowStart));
    respond(res, 429, 42902, "too many write requests", {
      scope,
      retryAfterMs,
    });
    return false;
  }
  return true;
}

function readAdminToken(req) {
  const headerToken = getSingleHeaderValue(req.headers["x-admin-token"]);
  if (typeof headerToken === "string" && headerToken.trim()) return headerToken.trim();
  if (typeof req.query?.adminToken === "string" && req.query.adminToken.trim()) return req.query.adminToken.trim();
  if (typeof req.body?.adminToken === "string" && req.body.adminToken.trim()) return req.body.adminToken.trim();
  return "";
}

function requireAdmin(req) {
  if (!ADMIN_TOKEN) return null;
  const token = readAdminToken(req);
  if (!token || token !== ADMIN_TOKEN) {
    return makeValidationError("unauthorized", "admin token required", 401, 40199);
  }
  return null;
}

function parseVersionParts(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const matches = trimmed.match(/\d+/g);
  if (!matches || matches.length === 0) return null;
  return matches.map((part) => Number(part));
}

function compareVersionParts(left, right) {
  const maxLength = Math.max(left.length, right.length);
  for (let index = 0; index < maxLength; index += 1) {
    const leftPart = left[index] ?? 0;
    const rightPart = right[index] ?? 0;
    if (leftPart > rightPart) return 1;
    if (leftPart < rightPart) return -1;
  }
  return 0;
}

function validateMinHeaderVersion(rawValue, minimumValue, { headerName, code } = {}) {
  if (!minimumValue) return null;
  if (rawValue == null || rawValue === "") return null;

  const actualValue = getSingleHeaderValue(rawValue);
  const actual = parseVersionParts(actualValue);
  if (!actual) {
    return {
      status: 400,
      code: 40001,
      message: "invalid request header",
      data: { detail: `${headerName} must contain a version string` },
    };
  }

  const minimum = parseVersionParts(minimumValue);
  if (!minimum) return null;

  if (compareVersionParts(actual, minimum) < 0) {
    return {
      status: 426,
      code,
      message: "upgrade required",
      data: {
        detail: `${headerName} is below the minimum supported version`,
        header: headerName,
        currentVersion: actualValue,
        minVersion: minimumValue,
      },
    };
  }

  return null;
}

function sanitizeString(value, { field, maxLength, fallback = "", required = false } = {}) {
  if (value == null || value === "") {
    if (required) return { error: makeValidationError("invalid request payload", `${field} is required`) };
    return { value: fallback };
  }

  if (typeof value !== "string") {
    return { error: makeValidationError("invalid request payload", `${field} must be a string`) };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    if (required) return { error: makeValidationError("invalid request payload", `${field} is required`) };
    return { value: fallback };
  }

  if (trimmed.length > maxLength) {
    return { error: makeValidationError("payload too large", `${field} exceeds ${maxLength} characters`, 413, 41301) };
  }

  return { value: trimmed };
}

function sanitizeInteger(value, { field, fallback = 0, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value == null || value === "") {
    return { value: fallback };
  }

  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
    return { error: makeValidationError("invalid request payload", `${field} must be an integer`) };
  }

  if (value < min || value > max) {
    return { error: makeValidationError("invalid request payload", `${field} is out of range`) };
  }

  return { value };
}

function sanitizeJsonBlob(value, { field, maxBytes, fallback, requiredType } = {}) {
  if (value == null) {
    return { value: fallback };
  }

  if (requiredType === "object" && !isPlainObject(value)) {
    return { error: makeValidationError("invalid request payload", `${field} must be an object`) };
  }

  if (requiredType === "array" && !Array.isArray(value)) {
    return { error: makeValidationError("invalid request payload", `${field} must be an array`) };
  }

  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      return { error: makeValidationError("invalid request payload", `${field} is not valid JSON`) };
    }
    if (Buffer.byteLength(serialized, "utf8") > maxBytes) {
      return { error: makeValidationError("payload too large", `${field} exceeds ${maxBytes} bytes`, 413, 41301) };
    }
    return { value: JSON.parse(serialized) };
  } catch {
    return { error: makeValidationError("invalid request payload", `${field} is not valid JSON`) };
  }
}

function validateBodyShape(body) {
  if (!isPlainObject(body)) {
    return makeValidationError("invalid request payload", "request body must be a JSON object");
  }
  return null;
}

function validateSimpleSavePayload(body, req) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const deviceId = sanitizeString(body.deviceId ?? getSingleHeaderValue(req.headers["x-device-id"]) ?? "default", {
    field: "deviceId",
    maxLength: MAX_DEVICE_ID_LENGTH,
    fallback: "default",
  });
  if (deviceId.error) return deviceId;

  const state = sanitizeJsonBlob(body.state, {
    field: "state",
    maxBytes: MAX_SAVE_STATE_BYTES,
    fallback: null,
  });
  if (state.error) return state;

  const timestamp = sanitizeInteger(body.timestamp, {
    field: "timestamp",
    fallback: now(),
    min: 0,
    max: 9999999999999,
  });
  if (timestamp.error) return timestamp;

  const version = sanitizeInteger(body.version, {
    field: "version",
    fallback: 1,
    min: 0,
    max: 2147483647,
  });
  if (version.error) return version;

  const playerName = sanitizeString(body.playerName, {
    field: "playerName",
    maxLength: MAX_PLAYER_NAME_LENGTH,
    fallback: "",
  });
  if (playerName.error) return playerName;

  const saveSize = sanitizeInteger(body.saveSize, {
    field: "saveSize",
    fallback: 0,
    min: 0,
    max: MAX_SAVE_STATE_BYTES,
  });
  if (saveSize.error) return saveSize;

  return {
    value: {
      deviceId: deviceId.value,
      state: state.value,
      timestamp: timestamp.value,
      version: version.value,
      playerName: playerName.value,
      saveSize: saveSize.value,
      requestId: extractRequestId(req, body),
    },
  };
}

function validateSyncSavePayload(body) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const opId = sanitizeString(body.opId, { field: "opId", maxLength: MAX_ID_LENGTH, fallback: "" });
  if (opId.error) return opId;

  const integrityHash = sanitizeString(body.integrityHash, {
    field: "integrityHash",
    maxLength: MAX_HASH_LENGTH,
    fallback: "",
  });
  if (integrityHash.error) return integrityHash;

  const saveVersion = sanitizeInteger(body.saveVersion, {
    field: "saveVersion",
    fallback: 0,
    min: 0,
    max: 2147483647,
  });
  if (saveVersion.error) return saveVersion;

  const clientSaveTime = sanitizeInteger(body.clientSaveTime, {
    field: "clientSaveTime",
    fallback: now(),
    min: 0,
    max: 9999999999999,
  });
  if (clientSaveTime.error) return clientSaveTime;

  const snapshot = sanitizeJsonBlob(body.snapshot, {
    field: "snapshot",
    maxBytes: MAX_SAVE_SNAPSHOT_BYTES,
    fallback: {},
    requiredType: "object",
  });
  if (snapshot.error) return snapshot;

  const queue = sanitizeJsonBlob(body.queue, {
    field: "queue",
    maxBytes: MAX_QUEUE_BYTES,
    fallback: [],
    requiredType: "array",
  });
  if (queue.error) return queue;

  return {
    value: {
      opId: opId.value,
      integrityHash: integrityHash.value,
      saveVersion: saveVersion.value,
      clientSaveTime: clientSaveTime.value,
      snapshot: snapshot.value,
      queue: queue.value,
    },
  };
}

function validateLeaderboardPayload(body) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const opId = sanitizeString(body.opId, { field: "opId", maxLength: MAX_ID_LENGTH, fallback: "" });
  if (opId.error) return opId;

  const leaderboardId = sanitizeString(body.leaderboardId, {
    field: "leaderboardId",
    maxLength: MAX_ID_LENGTH,
    required: true,
  });
  if (leaderboardId.error) return leaderboardId;

  const stageId = sanitizeString(body.stageId, {
    field: "stageId",
    maxLength: MAX_STAGE_ID_LENGTH,
    fallback: "",
  });
  if (stageId.error) return stageId;

  const teamHash = sanitizeString(body.teamHash, {
    field: "teamHash",
    maxLength: MAX_HASH_LENGTH,
    fallback: "",
  });
  if (teamHash.error) return teamHash;

  const battleSeed = sanitizeString(body.battleSeed, {
    field: "battleSeed",
    maxLength: MAX_HASH_LENGTH,
    fallback: "",
  });
  if (battleSeed.error) return battleSeed;

  const score = sanitizeInteger(body.score, {
    field: "score",
    min: 0,
    max: MAX_LEADERBOARD_SCORE,
  });
  if (score.error) return score;

  const proof = sanitizeJsonBlob(body.proof, {
    field: "proof",
    maxBytes: MAX_PROOF_BYTES,
    fallback: {},
    requiredType: "object",
  });
  if (proof.error) return proof;

  return {
    value: {
      opId: opId.value,
      leaderboardId: leaderboardId.value,
      stageId: stageId.value,
      teamHash: teamHash.value,
      battleSeed: battleSeed.value,
      score: score.value,
      proof: proof.value,
    },
  };
}

function validateCreateOrderPayload(body) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const productId = sanitizeString(body.productId, {
    field: "productId",
    maxLength: MAX_ID_LENGTH,
    required: true,
  });
  if (productId.error) return productId;

  const provider = sanitizeString(body.provider, {
    field: "provider",
    maxLength: MAX_PROVIDER_LENGTH,
    fallback: "sandbox",
  });
  if (provider.error) return provider;

  const allowedProviders = new Set(["sandbox", "wechat_h5", "alipay_h5", "wechat", "alipay"]);
  if (!allowedProviders.has(provider.value)) {
    return { error: makeValidationError("invalid request payload", "provider is not supported") };
  }

  return {
    value: {
      productId: productId.value,
      provider: provider.value,
      requestId: body.requestId || body.idempotencyKey || "",
    },
  };
}

function validatePaymentNotifyPayload(body) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const orderId = sanitizeString(body.orderId, {
    field: "orderId",
    maxLength: MAX_ID_LENGTH,
    required: true,
  });
  if (orderId.error) return orderId;

  const providerTradeNo = sanitizeString(body.providerTradeNo || body.tradeNo, {
    field: "providerTradeNo",
    maxLength: MAX_HASH_LENGTH,
    fallback: "",
  });
  if (providerTradeNo.error) return providerTradeNo;

  return {
    value: {
      orderId: orderId.value,
      providerTradeNo: providerTradeNo.value,
      status: typeof body.status === "string" ? body.status.trim().toUpperCase() : "",
      amountCents: Number.isInteger(body.amountCents) ? body.amountCents : null,
      raw: body,
    },
  };
}

function validateAnalyticsPayload(body, req) {
  const shapeError = validateBodyShape(body);
  if (shapeError) return { error: shapeError };

  const events = sanitizeJsonBlob(body.events, {
    field: "events",
    maxBytes: MAX_ANALYTICS_BATCH_BYTES,
    fallback: [],
    requiredType: "array",
  });
  if (events.error) return events;
  if (events.value.length === 0) {
    return { error: makeValidationError("invalid request payload", "events array required") };
  }
  if (events.value.length > MAX_ANALYTICS_BATCH_ITEMS) {
    return { error: makeValidationError("payload too large", `events exceeds ${MAX_ANALYTICS_BATCH_ITEMS} items`, 413, 41301) };
  }

  return {
    value: {
      events: events.value,
      requestId: extractRequestId(req, body),
    },
  };
}

function respondCommercialError(res, error) {
  respond(
    res,
    error.status || 400,
    error.code || 40001,
    error.message || "commercial operation failed",
    error.data || {},
  );
}

function normalizeProvider(provider) {
  if (provider === "wechat") return "wechat_h5";
  if (provider === "alipay") return "alipay_h5";
  return provider || "sandbox";
}

function isExternalPaymentProvider(provider) {
  return provider === "wechat_h5" || provider === "alipay_h5";
}

function isTerminalOrderStatus(status) {
  return new Set(["DELIVERED", "CLOSED", "FAILED", "REFUNDED"]).has(String(status || "").trim().toUpperCase());
}

function resolveClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || "127.0.0.1";
}

function tryNormalizeReturnUrl(rawValue) {
  const value = String(rawValue || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch (_error) {
    return "";
  }
  return "";
}

function shouldPrepareExternalCheckout(order) {
  return !!order && isExternalPaymentProvider(order.provider) && !String(order.payUrl || "").trim();
}

async function prepareExternalCheckout(order, req) {
  const provider = normalizeProvider(order?.provider);
  if (!order || !isExternalPaymentProvider(provider)) {
    return order;
  }
  if (!paymentProviderManager.isConfigured(provider)) {
    const error = new Error(`${provider} is not configured`);
    error.status = 503;
    error.code = 50301;
    error.data = { provider, configured: false };
    throw error;
  }
  try {
    const checkout = await paymentProviderManager.createOrder(provider, {
      order,
      description: order.productName || order.productId,
      clientIp: resolveClientIp(req),
      returnUrl: tryNormalizeReturnUrl(req.body?.returnUrl || req.query?.returnUrl),
    });
    return commercialStore.setOrderCheckoutState({
      orderId: order.orderId,
      provider,
      payUrl: checkout.payUrl,
      providerPayload: checkout.providerPayload,
      actorId: `${provider}.create`,
    });
  } catch (error) {
    commercialStore.setOrderCreateFailure({
      orderId: order.orderId,
      provider,
      code: "payment_create_failed",
      message: error.message || "payment provider create order failed",
      raw: error.data || {},
      actorId: `${provider}.create`,
    });
    error.status = error.status || 502;
    error.code = error.code || 50201;
    error.data = {
      ...(error.data || {}),
      provider,
      orderId: order.orderId,
    };
    throw error;
  }
}

async function syncOrderFromProvider(order, actorId) {
  const provider = normalizeProvider(order?.provider);
  if (!order || !isExternalPaymentProvider(provider) || isTerminalOrderStatus(order.status)) {
    return order;
  }
  if (!paymentProviderManager.isConfigured(provider)) {
    return order;
  }
  const queried = await paymentProviderManager.queryOrder(provider, { order });
  return commercialStore.updateOrderPaymentState({
    orderId: order.orderId,
    provider,
    providerTradeNo: queried.providerTradeNo,
    status: queried.status,
    raw: queried.raw,
    actorId,
  }).order;
}

async function reconcileOrderAgainstProvider(order, actorId) {
  const provider = normalizeProvider(order?.provider);
  if (!order) {
    const error = new Error("order not found");
    error.status = 404;
    error.code = 40401;
    throw error;
  }
  if (!isExternalPaymentProvider(provider)) {
    return commercialStore.reconcileOrder({ orderId: order.orderId, actorId });
  }
  if (!paymentProviderManager.isConfigured(provider)) {
    const error = new Error(`${provider} is not configured`);
    error.status = 503;
    error.code = 50301;
    error.data = { provider, configured: false };
    throw error;
  }
  const beforeStatus = String(order.status || "").trim().toUpperCase();
  const refreshedOrder = await syncOrderFromProvider(order, actorId);
  return {
    order: refreshedOrder,
    delivery: commercialStore.getDelivery(order.orderId),
    entitlements: commercialStore.getEntitlements(order.playerId),
    reconciled: beforeStatus !== "DELIVERED" && String(refreshedOrder.status || "").trim().toUpperCase() === "DELIVERED",
  };
}

async function recoverPlayerOrdersSafely(playerId, actorId) {
  const recoverableOrders = commercialStore.listRecoverableOrders(playerId);
  const recovered = [];
  const failed = [];
  for (const order of recoverableOrders) {
    try {
      const result = await reconcileOrderAgainstProvider(order, actorId);
      recovered.push({
        order: result.order,
        delivery: result.delivery || null,
        reconciled: !!result.reconciled,
      });
    } catch (error) {
      failed.push({
        orderId: order.orderId,
        code: error.code || 50000,
        message: error.message || "recover failed",
      });
    }
  }
  if (recovered.length > 0 || failed.length > 0) {
    commercialStore.recordAudit("order.auto_recover", actorId, {
      playerId,
      recoveredOrderIds: recovered.map((item) => item.order?.orderId).filter(Boolean),
      failed,
    });
  }
  return {
    recovered,
    failed,
    recoveredCount: recovered.filter((item) => item.reconciled).length,
    attemptedCount: recoverableOrders.length,
  };
}

function toPublicProduct(product) {
  return {
    productId: product.id,
    sku: product.providerSku || product.id,
    title: product.name,
    description: product.desc || "",
    category: product.category || "bundle",
    priceCents: Number(product.priceCents) || 0,
    currency: "CNY",
    rewards: product.rewards || {},
    entitlements: product.entitlements || {},
    limit: product.limit || { type: "none" },
  };
}

function toPublicEntitlements(entitlements, playerId) {
  if (!entitlements) return [];
  if (Array.isArray(entitlements)) return entitlements;
  const list = [];
  const grantedAt = entitlements.updatedAt || now();

  for (const [key, value] of Object.entries(entitlements.wallet || {})) {
    const amount = Number(value) || 0;
    if (amount <= 0) continue;
    list.push({
      entitlementId: `wallet_${playerId}_${key}`,
      playerId,
      entitlementType: "currency",
      entitlementKey: key,
      amount,
      status: "ACTIVE",
      grantedAt,
      expiresAt: null,
    });
  }

  if (Number(entitlements.monthlyCardExpireAt) > 0) {
    list.push({
      entitlementId: `monthly_${playerId}`,
      playerId,
      entitlementType: "subscription",
      entitlementKey: "monthly_card",
      amount: 1,
      status: "ACTIVE",
      grantedAt,
      expiresAt: entitlements.monthlyCardExpireAt,
    });
  }

  if (entitlements.lifetimeCard) {
    list.push({
      entitlementId: `lifetime_${playerId}`,
      playerId,
      entitlementType: "feature_unlock",
      entitlementKey: "lifetime_card",
      amount: 1,
      status: "ACTIVE",
      grantedAt,
      expiresAt: null,
    });
  }

  for (const season of entitlements.battlePassPremium || []) {
    list.push({
      entitlementId: `bp_${playerId}_${season}`,
      playerId,
      entitlementType: "battle_pass",
      entitlementKey: season,
      amount: 1,
      status: "ACTIVE",
      grantedAt,
      expiresAt: null,
    });
  }

  for (const fund of entitlements.growthFunds || []) {
    list.push({
      entitlementId: `gf_${playerId}_${fund}`,
      playerId,
      entitlementType: "growth_fund",
      entitlementKey: fund,
      amount: 1,
      status: "ACTIVE",
      grantedAt,
      expiresAt: null,
    });
  }

  for (const [key, enabled] of Object.entries(entitlements.flags || {})) {
    if (!enabled) continue;
    list.push({
      entitlementId: `flag_${playerId}_${key}`,
      playerId,
      entitlementType: "flag",
      entitlementKey: key,
      amount: 1,
      status: "ACTIVE",
      grantedAt,
      expiresAt: null,
    });
  }

  return list;
}

function toPublicShipment(delivery) {
  if (!delivery) return null;
  return {
    shipmentId: delivery.deliveryId,
    orderId: delivery.orderId,
    playerId: delivery.playerId,
    productId: delivery.productId,
    status: delivery.status || "DELIVERED",
    deliveredAt: delivery.deliveredAt || 0,
    rewards: delivery.rewards || {},
    entitlements: delivery.entitlements || {},
  };
}

function toPublicOrderEvent(event) {
  if (!event) return null;
  return {
    eventId: event.eventId,
    orderId: event.orderId,
    type: event.type || "unknown",
    createdAt: Number(event.createdAt) || 0,
    data: event.data && typeof event.data === "object" ? event.data : {},
  };
}

function toPublicOrder(order) {
  if (!order) return null;
  const rawStatus = String(order.status || "created").trim().toLowerCase();
  const statusMap = {
    created: "CREATED",
    pending: "PENDING",
    paid: "PAID",
    delivering: "DELIVERING",
    delivered: "DELIVERED",
    closed: "CLOSED",
    refunded: "REFUNDED",
    failed: "FAILED",
  };
  const status = statusMap[rawStatus] || "CREATED";
  const errorCode = String(order.error || "").trim();
  const errorMessage = String(order.errorMessage || "").trim();
  const providerStatus = String(order.errorStatus || "").trim().toUpperCase();
  return {
    orderId: order.orderId,
    playerId: order.playerId,
    productId: order.productId,
    productName: order.productName,
    provider: order.provider,
    requestId: order.requestId || "",
    status,
    amountCents: Number(order.amountCents) || 0,
    currency: order.currency || "CNY",
    payUrl: order.payUrl || "",
    createdAt: order.createdAt || 0,
    updatedAt: order.updatedAt || 0,
    paidAt: order.paidAt || 0,
    deliveredAt: order.deliveredAt || 0,
    errorCode,
    errorMessage,
    providerStatus,
  };
}

function listPlayersForAdmin({ limit = 100, search = "" } = {}) {
  const keyword = String(search || "").trim().toLowerCase();
  return [...players.values()]
    .filter((player) => {
      if (!keyword) return true;
      return [player.playerId, player.guestId, player.deviceId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
    })
    .sort((a, b) => (Number(b.lastSeen) || 0) - (Number(a.lastSeen) || 0))
    .slice(0, limit)
    .map((player) => ({
      playerId: player.playerId,
      guestId: player.guestId || "",
      deviceId: player.deviceId || "",
      riskState: player.riskState || "normal",
      riskCount: Number(player.riskCount) || 0,
      serverSaveVersion: Number(player.serverSaveVersion) || 0,
      snapshotCount: Array.isArray(player.snapshots) ? player.snapshots.length : 0,
      lastSeen: Number(player.lastSeen) || 0,
      latestSummary: latestSnapshot(player)?.summary || null,
    }));
}

function listOrdersForAdmin({ limit = 100, search = "", status = "" } = {}) {
  const keyword = String(search || "").trim().toLowerCase();
  const normalizedStatus = String(status || "").trim().toLowerCase();
  return commercialStore
    .listOrders({ limit: Math.max(limit * 5, 200) })
    .filter((order) => {
      if (normalizedStatus && String(order.status || "").toLowerCase() !== normalizedStatus) {
        return false;
      }
      if (!keyword) return true;
      return [
        order.orderId,
        order.playerId,
        order.productId,
        order.productName,
        order.provider,
        order.requestId,
        order.providerTradeNo,
        order.deviceId,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
    })
    .slice(0, limit)
    .map((order) => ({
      ...toPublicOrder(order),
      deviceId: order.deviceId || "",
      providerTradeNo: order.providerTradeNo || "",
      shipment: toPublicShipment(commercialStore.getDelivery(order.orderId)),
      error: order.error || "",
    }));
}

function listLeaderboardsForAdmin({ limitBoards = 20, limitEntries = 10 } = {}) {
  return [...leaderboards.entries()]
    .sort((left, right) => (right[1]?.length || 0) - (left[1]?.length || 0))
    .slice(0, limitBoards)
    .map(([leaderboardId, entries]) => ({
      leaderboardId,
      totalEntries: entries.length,
      topEntries: entries.slice(0, limitEntries),
    }));
}

function listLeaderboardAnomaliesForAdmin({ limit = 50, search = "", riskState = "", leaderboardId = "", action = "" } = {}) {
  const keyword = String(search || "").trim().toLowerCase();
  const normalizedRiskState = String(riskState || "").trim().toLowerCase();
  const normalizedLeaderboardId = String(leaderboardId || "").trim().toLowerCase();
  const normalizedAction = String(action || "").trim().toLowerCase();
  const rows = [];

  for (const [leaderboardId, entries] of leaderboards.entries()) {
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const player = players.get(entry.playerId);
      if (!player) continue;
      ensurePlayerRiskState(player);
      if (player.riskState === "normal" && (!player.riskFlags || player.riskFlags.length === 0)) {
        continue;
      }
      const recentFlags = (player.riskFlags || []).slice(-3).reverse();
      rows.push({
        anomalyType: "ranking_entry",
        leaderboardId,
        playerId: entry.playerId,
        score: Number(entry.score) || 0,
        rank: index + 1,
        riskState: player.riskState || "normal",
        riskCount: Number(player.riskCount) || 0,
        lastRiskAt: Number(player.lastRiskAt) || 0,
        reasons: recentFlags.map((flag) => flag.flag),
        latestFlag: recentFlags[0] || null,
        action: recentFlags[0]?.flag || "",
        createdAt: Number(player.lastRiskAt) || 0,
      });
    }
  }

  commercialStore
    .listAuditLogs({ limit: 500 })
    .filter((entry) => ["leaderboard.rejected", "leaderboard.restricted"].includes(entry.action))
    .forEach((entry) => {
      const player = players.get(entry.actorId);
      ensurePlayerRiskState(player || {});
      rows.push({
        anomalyType: "audit_event",
        leaderboardId: entry.data?.leaderboardId || "",
        playerId: entry.actorId || entry.data?.playerId || "",
        score: Number(entry.data?.score) || 0,
        rank: 0,
        riskState: player?.riskState || entry.data?.riskState || "",
        riskCount: Number(player?.riskCount) || 0,
        lastRiskAt: Number(player?.lastRiskAt) || 0,
        reasons: [entry.data?.reason || entry.action],
        latestFlag: null,
        action: entry.action,
        createdAt: Number(entry.createdAt) || 0,
      });
    });

  return rows
    .filter((row) => {
      if (normalizedRiskState && String(row.riskState || "").toLowerCase() !== normalizedRiskState) {
        return false;
      }
      if (normalizedLeaderboardId && String(row.leaderboardId || "").toLowerCase() !== normalizedLeaderboardId) {
        return false;
      }
      if (normalizedAction && String(row.action || "").toLowerCase() !== normalizedAction) {
        return false;
      }
      if (!keyword) return true;
      return [
        row.anomalyType,
        row.leaderboardId,
        row.playerId,
        row.riskState,
        row.action || "",
        ...(row.reasons || []),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
    })
    .sort((left, right) => (Number(right.createdAt) || 0) - (Number(left.createdAt) || 0))
    .slice(0, limit);
}

function upsertLeaderboardEntry(leaderboardId, playerId, score) {
  const board = leaderboards.get(leaderboardId) || [];
  const next = [
    ...board.filter((entry) => entry.playerId !== playerId),
    { playerId, score: Number(score) || 0, submittedAt: now() },
  ]
    .sort((left, right) => Number(right.score) - Number(left.score))
    .slice(0, 100);
  leaderboards.set(leaderboardId, next);
  persistLeaderboards();
  return next.find((entry) => entry.playerId === playerId) || null;
}

function findLatestLeaderboardReviewCandidate(playerId, leaderboardId) {
  const candidates = commercialStore
    .listAuditLogs({ limit: 500 })
    .filter((entry) => {
      if (!["leaderboard.rejected", "leaderboard.restricted"].includes(entry.action)) {
        return false;
      }
      if (String(entry.actorId || "") !== String(playerId || "")) {
        return false;
      }
      if (String(entry.data?.leaderboardId || "") !== String(leaderboardId || "")) {
        return false;
      }
      return Number(entry.data?.score) > 0;
    })
    .sort((left, right) => (Number(right.createdAt) || 0) - (Number(left.createdAt) || 0));

  return candidates.find((entry) => entry.action === "leaderboard.rejected")
    || candidates.find((entry) => entry.action === "leaderboard.restricted")
    || null;
}

function approveLeaderboardReview({ playerId, leaderboardId, actorId = "admin", reason = "", requestId = "" }) {
  const player = players.get(playerId);
  if (!player) {
    const error = new Error("player not found");
    error.code = 40401;
    error.status = 404;
    throw error;
  }
  const candidate = findLatestLeaderboardReviewCandidate(playerId, leaderboardId);
  if (!candidate) {
    const error = new Error("leaderboard review candidate not found");
    error.code = 40401;
    error.status = 404;
    throw error;
  }

  const approvedEntry = upsertLeaderboardEntry(leaderboardId, playerId, Number(candidate.data?.score) || 0);
  const nextPlayer = setPlayerRiskState(player, "normal", actorId, reason || "leaderboard review approved", {
    source: "leaderboard_review",
    leaderboardId,
    requestId,
  });
  commercialStore.recordAdminAction("admin.leaderboard_review_approve", actorId, {
    playerId,
    leaderboardId,
    score: approvedEntry?.score || Number(candidate.data?.score) || 0,
    sourceAuditId: candidate.auditId,
    reason,
    requestId,
  });
  return {
    approved: true,
    playerId,
    leaderboardId,
    score: approvedEntry?.score || 0,
    sourceAuditId: candidate.auditId,
    riskState: nextPlayer.riskState,
    riskCount: nextPlayer.riskCount,
  };
}

function listMailForAdmin({ limit = 50, search = "" } = {}) {
  const keyword = String(search || "").trim().toLowerCase();
  const playerIdByDeviceId = new Map(
    [...players.values()].map((player) => [String(player.deviceId || ""), String(player.playerId || "")]),
  );
  const rows = [];
  for (const [deviceId, mails] of mailStore.entries()) {
    for (const mail of mails || []) {
      const attachments = Array.isArray(mail.attachments) ? mail.attachments : [];
      rows.push({
        deviceId,
        playerId: playerIdByDeviceId.get(String(deviceId || "")) || "",
        mailId: mail.id,
        title: mail.title || "",
        contentPreview: String(mail.content || "").slice(0, 80),
        type: mail.type || "notification",
        status: mail.status || "unread",
        createdAt: Number(mail.createdAt) || 0,
        claimedAt: Number(mail.claimedAt) || 0,
        source: mail.source || "",
        sentBy: mail.sentBy || "",
        attachmentCount: attachments.length,
        attachmentSummary: attachments.map((attachment) => ({
          type: attachment.type || "",
          name: attachment.name || "",
          amount: Number(attachment.amount) || 0,
        })),
      });
    }
  }
  return rows
    .filter((row) => {
      if (!keyword) return true;
      return [row.deviceId, row.playerId, row.mailId, row.title, row.type, row.status, row.source, row.sentBy, row.contentPreview]
        .some((value) => String(value || "").toLowerCase().includes(keyword));
    })
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

function listAuditLogsForAdmin({ limit = 50, search = "", action = "", actorId = "" } = {}) {
  const keyword = String(search || "").trim().toLowerCase();
  const normalizedAction = String(action || "").trim().toLowerCase();
  const normalizedActorId = String(actorId || "").trim().toLowerCase();
  return commercialStore
    .listAuditLogs({ limit: Math.max(limit * 5, 200) })
    .filter((entry) => {
      if (normalizedAction && String(entry.action || "").toLowerCase() !== normalizedAction) {
        return false;
      }
      if (normalizedActorId && String(entry.actorId || "").toLowerCase() !== normalizedActorId) {
        return false;
      }
      if (!keyword) return true;
      return [
        entry.auditId,
        entry.action,
        entry.actorId,
        entry.data?.playerId,
        entry.data?.orderId,
        entry.data?.mailId,
        JSON.stringify(entry.data || {}),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
    })
    .slice(0, limit)
    .map((entry) => ({
      auditId: entry.auditId,
      action: entry.action || "",
      actorId: entry.actorId || "",
      createdAt: Number(entry.createdAt) || 0,
      data: entry.data && typeof entry.data === "object" ? entry.data : {},
    }));
}

function getSaveSummaryForAdmin(playerId) {
  const player = players.get(playerId);
  if (!player) return null;
  const latest = latestSnapshot(player);
  const saveState = saves.get(player.deviceId) || null;
  const localHistory = saveHistory.get(player.deviceId) || [];
  return {
    playerId: player.playerId,
    deviceId: player.deviceId || "",
    serverSaveVersion: Number(player.serverSaveVersion) || 0,
    snapshotCount: Array.isArray(player.snapshots) ? player.snapshots.length : 0,
    latestSummary: latest?.summary || null,
    latestSnapshotMeta: latest ? {
      saveVersion: Number(latest.saveVersion) || 0,
      clientSaveTime: Number(latest.clientSaveTime) || 0,
      receivedAt: Number(latest.receivedAt) || 0,
      integrityHash: latest.integrityHash || "",
    } : null,
    recentSnapshots: (player.snapshots || []).slice(-3).reverse().map((snapshot) => ({
      saveVersion: Number(snapshot.saveVersion) || 0,
      clientSaveTime: Number(snapshot.clientSaveTime) || 0,
      receivedAt: Number(snapshot.receivedAt) || 0,
      summary: snapshot.summary || null,
      integrityHash: snapshot.integrityHash || "",
    })),
    localSave: saveState ? {
      updatedAt: Number(saveState.updatedAt) || 0,
      hasState: !!saveState.state,
      silver: Number(saveState.state?.silver) || 0,
      stageId: saveState.state?.battle?.stageId || saveState.state?.stageId || "",
    } : null,
    localHistory: (localHistory || []).slice(-5).reverse().map((entry) => ({
      saveId: entry.saveId || "",
      savedAt: Number(entry.savedAt) || 0,
      summary: entry.summary || null,
    })),
  };
}

function getPlayerDetailForAdmin(playerId) {
  const player = players.get(playerId);
  if (!player) return null;
  const latest = latestSnapshot(player);
  const relatedOrders = commercialStore.listPlayerOrders(playerId).slice(0, 50);
  const deviceMail = mailStore.get(player.deviceId) || [];
  return {
    player: {
      playerId: player.playerId,
      guestId: player.guestId || "",
      deviceId: player.deviceId || "",
      token: player.token || "",
      serverSaveVersion: Number(player.serverSaveVersion) || 0,
      lastSeen: Number(player.lastSeen) || 0,
      riskState: player.riskState || "normal",
      riskCount: Number(player.riskCount) || 0,
      riskFlags: Array.isArray(player.riskFlags) ? player.riskFlags : [],
      lastRiskAt: Number(player.lastRiskAt) || 0,
      snapshotCount: Array.isArray(player.snapshots) ? player.snapshots.length : 0,
    },
    latestSnapshot: latest || null,
    entitlements: toPublicEntitlements(commercialStore.getEntitlements(player.playerId), player.playerId),
    orders: relatedOrders.map((order) => ({
      ...toPublicOrder(order),
      providerTradeNo: order.providerTradeNo || "",
      delivery: toPublicShipment(commercialStore.getDelivery(order.orderId)),
      events: commercialStore.listOrderEvents(order.orderId),
    })),
    mail: deviceMail.slice(0, 50),
  };
}

function toPublicRecovery(recovery = {}) {
  return {
    order: toPublicOrder(recovery.order),
    shipment: toPublicShipment(recovery.delivery),
    reconciled: !!recovery.reconciled,
  };
}

function shouldAutoRecoverOrders(req) {
  const raw = String(req.query.autoRecover || req.query.recoverOrders || "").trim().toLowerCase();
  return !["0", "false", "off", "no"].includes(raw);
}

function buildPlayerEntitlementsResponse(player, { recoveries = [], recoveryFailures = [], autoRecovered = false } = {}) {
  const entitlements = commercialStore.getEntitlements(player.playerId);
  return {
    playerId: player.playerId,
    entitlements: toPublicEntitlements(entitlements, player.playerId),
    orders: commercialStore.listPlayerOrders(player.playerId).slice(0, 20).map(toPublicOrder),
    autoRecovered,
    recoveries: recoveries.map(toPublicRecovery),
    recoveryFailures: recoveryFailures,
  };
}

function buildOrderQueryResponse(order, playerId) {
  const shipment = toPublicShipment(commercialStore.getDelivery(order.orderId));
  return {
    order: toPublicOrder(order),
    shipments: shipment ? [shipment] : [],
    entitlements: toPublicEntitlements(commercialStore.getEntitlements(playerId), playerId),
    events: commercialStore.listOrderEvents(order.orderId).map(toPublicOrderEvent),
  };
}

function setPlayerRiskState(player, riskState, actorId, reason = "", extra = {}) {
  ensurePlayerRiskState(player);
  const previousState = player.riskState;
  if (riskState === "normal") {
    player.riskState = "normal";
    player.riskCount = 0;
    player.lastRiskAt = now();
    player.riskFlags = [...player.riskFlags, {
      flag: "admin_clear",
      detail: { reason, actorId, previousState },
      at: player.lastRiskAt,
    }].slice(-10);
  } else {
    player.riskState = riskState;
    player.riskCount = Math.max(Number(player.riskCount) || 0, riskState === "restricted" ? 3 : 1);
    player.lastRiskAt = now();
    player.riskFlags = [...player.riskFlags, {
      flag: "admin_set",
      detail: { reason, actorId, previousState, nextState: riskState },
      at: player.lastRiskAt,
    }].slice(-10);
  }
  recordServerAudit("admin.player_risk_state", actorId, {
    playerId: player.playerId,
    previousState,
    riskState: player.riskState,
    reason,
    ...extra,
  });
  persistPlayers();
  return player;
}

function adminOverview() {
  const allPlayers = [...players.values()];
  const allOrders = commercialStore.listOrders({ limit: 5000 });
  const paidOrders = allOrders.filter((order) => ["paid", "delivering", "delivered"].includes(order.status));
  const deliveries = commercialStore.listDeliveries({ limit: 5000 });
  const auditLogs = commercialStore.listAuditLogs({ limit: 20 });
  return {
    playerCount: allPlayers.length,
    activePlayers24h: allPlayers.filter((player) => (Number(player.lastSeen) || 0) >= now() - 24 * 60 * 60 * 1000).length,
    orderCount: allOrders.length,
    paidOrderCount: paidOrders.length,
    deliveredOrderCount: deliveries.length,
    analyticsEventCount: commercialStore.getAnalyticsEventCount(),
    leaderboardCount: leaderboards.size,
    mailDeviceCount: mailStore.size,
    configVersion: manifest.currentConfigVersion || manifest.configVersion || "",
    clientVersion: manifest.clientVersion || "",
    runtime: summarizeRuntimeConfig(runtimeConfig),
    latestAuditLogs: auditLogs,
  };
}

function adminConfigSnapshot() {
  const catalog = commercialStore.listProducts();
  const configHistory = commercialStore.listConfigVersions();
  return {
    clientVersion: manifest.clientVersion || "",
    minClientVersion: manifest.minClientVersion || "",
    configVersion: manifest.currentConfigVersion || manifest.configVersion || "",
    minConfigVersion: manifest.minConfigVersion || "",
    generatedAt: Number(manifest.generatedAt) || 0,
    generatedAtIso: manifest.generatedAtIso || "",
    sourceWorkbook: manifest.sourceWorkbook || "",
    rollout: manifest.gray || {},
    history: configHistory.map((entry) => ({
      configVersion: entry.configVersion,
      rolloutPercent: Number(entry.rolloutPercent) || 0,
      status: entry.status || "",
      createdAt: Number(entry.createdAt) || 0,
      updatedAt: Number(entry.updatedAt) || 0,
    })),
    configFiles: Array.isArray(manifest.files)
      ? manifest.files.map((file) => ({
        name: file.name,
        url: file.url,
        hash: file.hash,
        size: Number(file.size) || 0,
      }))
      : [],
    commerce: {
      schemaVersion: catalog.schema_version || "",
      generatedAt: catalog.generated_at || "",
      currency: catalog.currency || "CNY",
      productCount: Array.isArray(catalog.products) ? catalog.products.length : 0,
      products: Array.isArray(catalog.products)
        ? catalog.products.map((product) => ({
          id: product.id,
          name: product.name,
          category: product.category || "",
          priceCents: Number(product.priceCents) || 0,
          providerSku: product.providerSku || "",
          public: product.public !== false,
        }))
        : [],
    },
    runtime: summarizeRuntimeConfig(runtimeConfig),
    paymentProviders: paymentProviderManager.summary(),
  };
}

function latestSnapshot(player) {
  return player.snapshots[player.snapshots.length - 1] || null;
}

function parseStageOrdinal(stageId) {
  const matched = String(stageId || "").match(/(\d+)(?!.*\d)/);
  return matched ? Number(matched[1]) || 0 : 0;
}

function extractSnapshotSilver(snapshot = {}) {
  return Number(
    snapshot?.snapshot?.operationSummary?.silver
    ?? snapshot?.snapshot?.playerSnapshot?.resources?.silver
    ?? snapshot?.snapshot?.resources?.silver
    ?? snapshot?.summary?.silver
    ?? 0,
  ) || 0;
}

function detectSaveAnomalies(previousSnapshot, nextSnapshot) {
  if (!previousSnapshot || !nextSnapshot) return [];
  const previousSummary = previousSnapshot.summary || {};
  const nextSummary = nextSnapshot.summary || {};
  const previousPower = Number(previousSummary.power) || 0;
  const nextPower = Number(nextSummary.power) || 0;
  const previousSilver = extractSnapshotSilver(previousSnapshot);
  const nextSilver = extractSnapshotSilver(nextSnapshot);
  const previousStage = parseStageOrdinal(previousSummary.stageId);
  const nextStage = parseStageOrdinal(nextSummary.stageId);
  const previousClientTime = Number(previousSnapshot.clientSaveTime || previousSnapshot.serverSaveTime || 0) || 0;
  const nextClientTime = Number(nextSnapshot.clientSaveTime || nextSnapshot.serverSaveTime || 0) || 0;
  const deltaMinutes = Math.max(1, Math.floor(Math.max(0, nextClientTime - previousClientTime) / 60000));
  const anomalies = [];

  if (deltaMinutes <= 10 && previousPower > 0 && nextPower - previousPower > Math.max(2000, Math.floor(previousPower * 1.5))) {
    anomalies.push({
      reason: "save_power_spike",
      detail: {
        deltaMinutes,
        previousPower,
        nextPower,
        deltaPower: nextPower - previousPower,
      },
    });
  }

  if (deltaMinutes <= 10 && nextSilver - previousSilver > Math.max(500000, Math.floor(previousSilver * 2) + 100000)) {
    anomalies.push({
      reason: "save_silver_spike",
      detail: {
        deltaMinutes,
        previousSilver,
        nextSilver,
        deltaSilver: nextSilver - previousSilver,
      },
    });
  }

  if (deltaMinutes <= 10 && nextStage - previousStage > 20) {
    anomalies.push({
      reason: "save_stage_spike",
      detail: {
        deltaMinutes,
        previousStage,
        nextStage,
        deltaStage: nextStage - previousStage,
      },
    });
  }

  // 客户端时间漂移检测：clientSaveTime 与 serverSaveTime 偏差 > 5 分钟即标记
  const serverSaveTime = Number(nextSnapshot.serverSaveTime) || 0;
  const clientSaveTime = Number(nextSnapshot.clientSaveTime) || 0;
  const driftMs = Math.abs(clientSaveTime - serverSaveTime);
  if (driftMs > 5 * 60 * 1000) {
    anomalies.push({
      reason: "save_time_drift",
      detail: {
        driftMs,
        driftMinutes: Math.floor(driftMs / 60000),
        clientSaveTime,
        serverSaveTime,
      },
    });
  }

  // 离线时长异常检测：快照中 offlineMinutes > 1440（24小时）即标记
  const offlineMinutes = Number(
    nextSnapshot.snapshot?.operationSummary?.offlineMinutes
    ?? nextSnapshot.snapshot?.playerSnapshot?.idle?.offlineMinutes
    ?? nextSnapshot?.summary?.offlineMinutes
    ?? 0,
  ) || 0;
  if (offlineMinutes > 1440) {
    anomalies.push({
      reason: "save_excessive_offline",
      detail: {
        offlineMinutes,
        offlineHours: Math.floor(offlineMinutes / 60),
        clientSaveTime,
        serverSaveTime,
      },
    });
  }

  return anomalies;
}

function hasRecentBlockingLeaderboardRisk(player) {
  const riskyFlags = new Set([
    "save_power_spike",
    "save_silver_spike",
    "save_stage_spike",
    "save_time_drift",
    "save_excessive_offline",
    "leaderboard_without_save",
  ]);
  return (player?.riskFlags || []).slice(-3).some((entry) => riskyFlags.has(entry?.flag));
}

function ensurePlayerRiskState(player) {
  if (!player.riskState) player.riskState = "normal";
  if (!Array.isArray(player.riskFlags)) player.riskFlags = [];
  if (!Number.isFinite(player.riskCount)) player.riskCount = 0;
  if (!Number.isFinite(player.lastRiskAt)) player.lastRiskAt = 0;
  return player;
}

function appendPlayerRisk(player, flag, detail = {}) {
  ensurePlayerRiskState(player);
  player.riskCount += 1;
  player.lastRiskAt = now();
  player.riskFlags = [...player.riskFlags, { flag, detail, at: player.lastRiskAt }].slice(-10);
  player.riskState = player.riskCount >= 3 ? "restricted" : "suspicious";
}

function recordServerAudit(action, actorId, data = {}) {
  try {
    commercialStore.recordAudit(action, actorId, data);
  } catch (_error) {
    // best-effort only
  }
}

function getCommercialRecoveryBlock(player, action, extra = {}) {
  ensurePlayerRiskState(player);
  if (player.riskState !== "restricted") {
    return null;
  }
  recordServerAudit(action, player.playerId, {
    playerId: player.playerId,
    riskState: player.riskState,
    ...extra,
  });
  return {
    status: 403,
    code: 47005,
    message: "commercial recovery restricted",
    data: {
      allowed: false,
      review: true,
      riskState: player.riskState,
    },
  };
}

function acceptSave(player, body) {
  ensurePlayerRiskState(player);
  const latest = latestSnapshot(player);
  const incomingVersion = Number(body.saveVersion || 0);
  const serverSaveVersion = Math.max(player.serverSaveVersion + 1, incomingVersion);
  const conflict = latest && incomingVersion + 100 < latest.saveVersion;

  if (conflict) {
    appendPlayerRisk(player, "save_conflict", {
      incomingVersion,
      serverSaveVersion: latest.saveVersion,
      latestStageId: latest.summary?.stageId || "",
    });
    recordServerAudit("save.conflict", player.playerId, {
      incomingVersion,
      serverSaveVersion: latest.saveVersion,
      latestSummary: latest.summary || null,
    });
    return {
      accepted: false,
      serverSaveVersion: latest.saveVersion,
      conflict: {
        reason: "client_save_too_old",
        serverSummary: latest.summary,
      },
      nextSyncAfter: 30000,
    };
  }

  const snapshot = {
    saveVersion: serverSaveVersion,
    clientSaveTime: body.clientSaveTime || now(),
    serverSaveTime: now(),
    integrityHash: body.integrityHash || body.snapshot?.integrityHash || "",
    configVersion: String(body._configVersion || body.configVersion || "").trim() || (manifest.currentConfigVersion || manifest.configVersion || ""),
    snapshot: body.snapshot || {},
    queue: Array.isArray(body.queue) ? body.queue : [],
    summary: {
      level: body.snapshot?.operationSummary?.level || body.snapshot?.playerSnapshot?.profile?.level || 1,
      stageId: body.snapshot?.operationSummary?.latestStageId || body.snapshot?.playerSnapshot?.profile?.stageId || "stage_001",
      power: body.snapshot?.operationSummary?.power || body.snapshot?.playerSnapshot?.profile?.power || 0,
      silver: Number(
        body.snapshot?.operationSummary?.silver
        ?? body.snapshot?.playerSnapshot?.resources?.silver
        ?? body.snapshot?.resources?.silver
        ?? 0,
      ) || 0,
    },
  };

  const anomalies = detectSaveAnomalies(latest, snapshot);
  for (const anomaly of anomalies) {
    appendPlayerRisk(player, anomaly.reason, {
      latestSummary: latest?.summary || null,
      nextSummary: snapshot.summary,
      ...anomaly.detail,
    });
    recordServerAudit("save.suspicious_growth", player.playerId, {
      playerId: player.playerId,
      reason: anomaly.reason,
      latestSummary: latest?.summary || null,
      nextSummary: snapshot.summary,
      configVersion: snapshot.configVersion,
      ...anomaly.detail,
    });
  }

  player.serverSaveVersion = serverSaveVersion;
  player.snapshots.push(snapshot);
  player.snapshots = player.snapshots.slice(-3);

  return {
    accepted: true,
    serverSaveVersion,
    conflict: null,
    nextSyncAfter: 300000,
  };
}

function submitLeaderboard(player, body) {
  ensurePlayerRiskState(player);
  const score = body.score;
  const latest = latestSnapshot(player);
  const currentConfigVersion = manifest.currentConfigVersion || manifest.configVersion || "";

  if (player.riskState === "restricted") {
    recordServerAudit("leaderboard.restricted", player.playerId, {
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
    });
    return {
      code: 47003,
      message: "leaderboard access restricted",
      data: { accepted: false, review: true, riskState: player.riskState },
    };
  }

  if (!latest) {
    appendPlayerRisk(player, "leaderboard_without_save", {
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
    });
    recordServerAudit("leaderboard.rejected", player.playerId, {
      reason: "missing_latest_snapshot",
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
    });
    return {
      code: 47001,
      message: "suspicious score queued for review",
      data: { accepted: false, review: true, riskState: player.riskState, reason: "missing_latest_snapshot" },
    };
  }

  if (hasRecentBlockingLeaderboardRisk(player)) {
    const latestRisk = (player.riskFlags || []).slice(-3).reverse().find((entry) => entry?.flag);
    recordServerAudit("leaderboard.rejected", player.playerId, {
      reason: "recent_save_risk",
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
      latestRisk: latestRisk || null,
    });
    return {
      code: 47001,
      message: "suspicious score queued for review",
      data: { accepted: false, review: true, riskState: player.riskState, reason: "recent_save_risk" },
    };
  }

  const scoreOutOfRange = score < 0 || score > MAX_LEADERBOARD_SCORE;
  const stageMismatch = !!(latest.summary?.stageId && body.stageId && latest.summary.stageId !== body.stageId);
  const configVersionMismatch = !!(latest.configVersion && currentConfigVersion && latest.configVersion !== currentConfigVersion);
  const power = Number(latest.summary?.power) || 0;
  const proofScore = Number(body.proof?.score || body.proof?.damage || 0);
  const scoreTooHighForPower = power > 0 && score > power * 30;
  const proofMismatch = proofScore > 0 && Math.abs(proofScore - score) > Math.max(100, Math.floor(score * 0.2));

  if (scoreOutOfRange || stageMismatch || configVersionMismatch || scoreTooHighForPower || proofMismatch) {
    const reason = scoreOutOfRange
      ? "score_out_of_range"
      : stageMismatch
        ? "stage_mismatch"
        : configVersionMismatch
          ? "config_version_mismatch"
        : scoreTooHighForPower
          ? "score_too_high_for_power"
          : "proof_mismatch";
    appendPlayerRisk(player, reason, {
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
      configVersion: latest.configVersion || "",
      latestSummary: latest.summary || null,
    });
    recordServerAudit("leaderboard.rejected", player.playerId, {
      reason,
      leaderboardId: body.leaderboardId,
      score,
      stageId: body.stageId,
      configVersion: latest.configVersion || "",
      proof: body.proof || {},
      latestSummary: latest.summary || null,
    });
    return {
      code: 47001,
      message: "suspicious score queued for review",
      data: { accepted: false, review: true, riskState: player.riskState, reason },
    };
  }

  // 已通过所有校验，检查同一玩家对同一榜单的提交冷却期（60秒防刷榜）
  const cooldownKey = `${player.playerId}:${body.leaderboardId}`;
  const lastSubmit = leaderboardCooldowns.get(cooldownKey) || 0;
  const timeSinceLastSubmit = now() - lastSubmit;
  if (timeSinceLastSubmit < LEADERBOARD_COOLDOWN_MS) {
    return {
      code: 42903,
      message: "leaderboard submission cooldown",
      data: {
        accepted: false,
        retryAfterMs: LEADERBOARD_COOLDOWN_MS - timeSinceLastSubmit,
      },
    };
  }

  const board = leaderboards.get(body.leaderboardId) || [];
  const entry = {
    playerId: player.playerId,
    score,
    stageId: body.stageId,
    teamHash: body.teamHash,
    battleSeed: body.battleSeed,
    proof: body.proof || {},
    riskState: player.riskState,
    submittedAt: now(),
  };

  const next = board
    .filter((item) => item.playerId !== player.playerId)
    .concat(entry)
    .sort((a, b) => b.score - a.score)
    .slice(0, 100);

  leaderboards.set(body.leaderboardId, next);
  leaderboardCooldowns.set(cooldownKey, now());
  recordServerAudit("leaderboard.accepted", player.playerId, {
    leaderboardId: body.leaderboardId,
    score,
    stageId: body.stageId,
    power,
  });

  return {
    code: 0,
    message: "ok",
    data: {
      accepted: true,
      leaderboardId: body.leaderboardId,
      rank: next.findIndex((item) => item.playerId === player.playerId) + 1,
      top: next.slice(0, 20),
    },
  };
}

// --- 閫氱敤鍝嶅簲 ---

function respond(res, status, code, message, data = {}) {
  res.status(status).json({
    code,
    message,
    serverTime: now(),
    data,
  });
}

function respondError(res, error) {
  respond(
    res,
    error.status || 400,
    error.code || 40001,
    error.message || "invalid request payload",
    error.data || {},
  );
}

// ======================== 璺敱 ========================

// 鍋ュ悍妫€鏌?
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path === "/config/manifest") {
    next();
    return;
  }

  const clientVersionError = validateMinHeaderVersion(req.headers["x-client-version"], MIN_CLIENT_VERSION, {
    headerName: "X-Client-Version",
    code: 42601,
  });
  if (clientVersionError) {
    respondError(res, clientVersionError);
    return;
  }

  const configVersionError = validateMinHeaderVersion(req.headers["x-config-version"], MIN_CONFIG_VERSION, {
    headerName: "X-Config-Version",
    code: 42602,
  });
  if (configVersionError) {
    respondError(res, configVersionError);
    return;
  }

  next();
});

app.get("/api/health", (_req, res) => {
  respond(res, 200, 0, "ok", { service: "shuihu-mvp-api", version: manifest.clientVersion || "1.5.6" });
});

// 鍏煎鏃ц矾寰?
app.get("/health", (_req, res) => {
  respond(res, 200, 0, "ok", { service: "shuihu-mvp-api", version: manifest.clientVersion || "1.5.6" });
});

// 閰嶇疆娓呭崟
app.get("/api/config/manifest", (_req, res) => {
  respond(res, 200, 0, "ok", manifest);
});

app.use("/api/admin", (req, res, next) => {
  const authError = requireAdmin(req);
  if (authError) {
    respondError(res, authError);
    return;
  }
  next();
});

app.get("/api/admin/overview", (_req, res) => {
  try {
    respond(res, 200, 0, "ok", adminOverview());
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

app.get("/api/admin/players", (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const q = String(req.query.q || req.query.search || "");
    const items = listPlayersForAdmin({ limit, search: q });
    respond(res, 200, 0, "ok", {
      items,
      total: players.size,
      search: q,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

app.get("/api/admin/orders", (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const q = String(req.query.q || req.query.search || "");
    const status = String(req.query.status || "");
    const items = listOrdersForAdmin({ limit, search: q, status });
    respond(res, 200, 0, "ok", {
      items,
      total: items.length,
      search: q,
      status,
    });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/admin/leaderboards", (req, res) => {
  try {
    const limitBoards = Math.min(Math.max(Number(req.query.limitBoards) || 20, 1), 50);
    const limitEntries = Math.min(Math.max(Number(req.query.limitEntries) || 10, 1), 50);
    const items = listLeaderboardsForAdmin({ limitBoards, limitEntries });
    respond(res, 200, 0, "ok", {
      items,
      total: leaderboards.size,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

app.get("/api/admin/leaderboard-anomalies", (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const q = String(req.query.q || req.query.search || "");
    const riskState = String(req.query.riskState || "");
    const leaderboardId = String(req.query.leaderboardId || "");
    const action = String(req.query.action || "");
    const items = listLeaderboardAnomaliesForAdmin({
      limit,
      search: q,
      riskState,
      leaderboardId,
      action,
    });
    respond(res, 200, 0, "ok", {
      items,
      total: items.length,
      search: q,
      riskState,
      leaderboardId,
      action,
    });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/admin/mail", (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const q = String(req.query.q || req.query.search || "");
    const items = listMailForAdmin({ limit, search: q });
    respond(res, 200, 0, "ok", {
      items,
      total: items.length,
      search: q,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

app.get("/api/admin/audit-logs", (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const q = String(req.query.q || req.query.search || "");
    const action = String(req.query.action || "");
    const actorId = String(req.query.actorId || "");
    const items = listAuditLogsForAdmin({ limit, search: q, action, actorId });
    respond(res, 200, 0, "ok", {
      items,
      total: items.length,
      search: q,
      action,
      actorId,
    });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/admin/config", (_req, res) => {
  try {
    const snapshot = adminConfigSnapshot();
    respond(res, 200, 0, "ok", {
      manifest: snapshot,
      versions: {
        clientVersion: snapshot.clientVersion,
        minClientVersion: snapshot.minClientVersion,
        configVersion: snapshot.configVersion,
        minConfigVersion: snapshot.minConfigVersion,
      },
      productsVersion: snapshot.commerce?.schemaVersion || "commerce.v1",
    });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/admin/save-summary", (req, res) => {
  try {
    const playerId = String(req.query.playerId || "").trim();
    if (!playerId) {
      respond(res, 400, 40001, "playerId required");
      return;
    }
    const summary = getSaveSummaryForAdmin(playerId);
    if (!summary) {
      respond(res, 404, 40401, "player not found");
      return;
    }
    respond(res, 200, 0, "ok", summary);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/admin/player/:playerId", (req, res) => {
  try {
    const playerId = String(req.params.playerId || "").trim();
    if (!playerId) {
      respond(res, 400, 40001, "playerId required");
      return;
    }
    const detail = getPlayerDetailForAdmin(playerId);
    if (!detail) {
      respond(res, 404, 40401, "player not found");
      return;
    }
    respond(res, 200, 0, "ok", detail);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.post("/api/admin/order/reconcile", (req, res) => {
  void (async () => {
    try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.order_reconcile",
      identity: readAdminToken(req) || "admin",
      limit: 20,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const orderId = sanitizeString(req.body.orderId, {
      field: "orderId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (orderId.error) {
      respondError(res, orderId.error);
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(res, actorId.error);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:order_reconcile:${actorId.value}:${orderId.value}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const order = commercialStore.getOrder(orderId.value);
    if (!order) {
      respond(res, 404, 40401, "order not found");
      return;
    }
    const result = await reconcileOrderAgainstProvider(order, actorId.value);
    commercialStore.recordAdminAction("admin.order_reconcile", actorId.value, {
      orderId: orderId.value,
      reconciled: !!result.reconciled,
      provider: order.provider,
      requestId,
    });
    const responseData = {
      order: toPublicOrder(result.order),
      shipment: toPublicShipment(result.delivery),
      entitlements: result.order
        ? toPublicEntitlements(
          result.entitlements || commercialStore.getEntitlements(result.order.playerId),
          result.order.playerId,
        )
        : [],
      reconciled: !!result.reconciled,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

app.post("/api/admin/player/risk-state", (req, res) => {
  try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.player_risk_state",
      identity: readAdminToken(req) || "admin",
      limit: 20,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const playerId = sanitizeString(req.body.playerId, {
      field: "playerId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (playerId.error) {
      respondError(res, playerId.error);
      return;
    }
    const riskState = sanitizeString(req.body.riskState, {
      field: "riskState",
      maxLength: 32,
      required: true,
    });
    if (riskState.error) {
      respondError(res, riskState.error);
      return;
    }
    const normalizedState = riskState.value.toLowerCase();
    if (!["normal", "suspicious", "restricted"].includes(normalizedState)) {
      respond(res, 400, 40001, "riskState must be normal, suspicious, or restricted");
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(res, actorId.error);
      return;
    }
    const reason = sanitizeString(req.body.reason || "", {
      field: "reason",
      maxLength: 256,
      fallback: "",
    });
    if (reason.error) {
      respondError(res, reason.error);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:player_risk_state:${actorId.value}:${playerId.value}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const player = players.get(playerId.value);
    if (!player) {
      respond(res, 404, 40401, "player not found");
      return;
    }
    const nextPlayer = setPlayerRiskState(player, normalizedState, actorId.value, reason.value, { requestId });
    const responseData = {
      playerId: nextPlayer.playerId,
      riskState: nextPlayer.riskState,
      riskCount: nextPlayer.riskCount,
      lastRiskAt: nextPlayer.lastRiskAt,
      reason: reason.value,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.post("/api/admin/leaderboard/review", (req, res) => {
  try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.leaderboard_review",
      identity: readAdminToken(req) || "admin",
      limit: 20,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const playerId = sanitizeString(req.body.playerId, {
      field: "playerId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (playerId.error) {
      respondError(res, playerId.error);
      return;
    }
    const leaderboardId = sanitizeString(req.body.leaderboardId, {
      field: "leaderboardId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (leaderboardId.error) {
      respondError(res, leaderboardId.error);
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(res, actorId.error);
      return;
    }
    const reason = sanitizeString(req.body.reason || "", {
      field: "reason",
      maxLength: 256,
      fallback: "",
    });
    if (reason.error) {
      respondError(res, reason.error);
      return;
    }
    const decision = sanitizeString(req.body.decision || "approve", {
      field: "decision",
      maxLength: 32,
      fallback: "approve",
    });
    if (decision.error) {
      respondError(res, decision.error);
      return;
    }
    if (decision.value !== "approve") {
      respond(res, 400, 40001, "decision must be approve");
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:leaderboard_review:${actorId.value}:${playerId.value}:${leaderboardId.value}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const result = approveLeaderboardReview({
      playerId: playerId.value,
      leaderboardId: leaderboardId.value,
      actorId: actorId.value,
      reason: reason.value,
      requestId,
    });
    const responseData = {
      ...result,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.post("/api/admin/leaderboard/review/batch", (req, res) => {
  try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.leaderboard_review_batch",
      identity: readAdminToken(req) || "admin",
      limit: 12,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const items = sanitizeJsonBlob(req.body.items, {
      field: "items",
      maxBytes: 64 * 1024,
      fallback: [],
      requiredType: "array",
    });
    if (items.error) {
      respondError(items.error);
      return;
    }
    if ((items.value || []).length === 0) {
      respond(res, 400, 40001, "items required");
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(actorId.error);
      return;
    }
    const reason = sanitizeString(req.body.reason || "", {
      field: "reason",
      maxLength: 256,
      fallback: "",
    });
    if (reason.error) {
      respondError(reason.error);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:leaderboard_review_batch:${actorId.value}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }

    const results = [];
    const failures = [];
    for (const rawItem of items.value) {
      const normalizedPlayerId = sanitizeString(rawItem?.playerId, {
        field: "playerId",
        maxLength: MAX_ID_LENGTH,
        required: true,
      });
      const normalizedLeaderboardId = sanitizeString(rawItem?.leaderboardId, {
        field: "leaderboardId",
        maxLength: MAX_ID_LENGTH,
        required: true,
      });
      if (normalizedPlayerId.error || normalizedLeaderboardId.error) {
        failures.push({
          playerId: rawItem?.playerId || "",
          leaderboardId: rawItem?.leaderboardId || "",
          code: 40001,
          message: "invalid item payload",
        });
        continue;
      }
      try {
        results.push(approveLeaderboardReview({
          playerId: normalizedPlayerId.value,
          leaderboardId: normalizedLeaderboardId.value,
          actorId: actorId.value,
          reason: reason.value,
          requestId,
        }));
      } catch (error) {
        failures.push({
          playerId: normalizedPlayerId.value,
          leaderboardId: normalizedLeaderboardId.value,
          code: error.code || 50000,
          message: error.message || "batch review failed",
        });
      }
    }

    const responseData = {
      approvedCount: results.length,
      failedCount: failures.length,
      results,
      failures,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.post("/api/admin/player/risk-state/batch", (req, res) => {
  try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.player_risk_state_batch",
      identity: readAdminToken(req) || "admin",
      limit: 12,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const items = sanitizeJsonBlob(req.body.playerIds, {
      field: "playerIds",
      maxBytes: 32 * 1024,
      fallback: [],
      requiredType: "array",
    });
    if (items.error) {
      respondError(items.error);
      return;
    }
    if ((items.value || []).length === 0) {
      respond(res, 400, 40001, "playerIds required");
      return;
    }
    const riskState = sanitizeString(req.body.riskState || "normal", {
      field: "riskState",
      maxLength: 32,
      fallback: "normal",
    });
    if (riskState.error) {
      respondError(riskState.error);
      return;
    }
    const normalizedState = riskState.value.toLowerCase();
    if (!["normal", "suspicious", "restricted"].includes(normalizedState)) {
      respond(res, 400, 40001, "riskState must be normal, suspicious, or restricted");
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(actorId.error);
      return;
    }
    const reason = sanitizeString(req.body.reason || "", {
      field: "reason",
      maxLength: 256,
      fallback: "",
    });
    if (reason.error) {
      respondError(reason.error);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:player_risk_state_batch:${actorId.value}:${normalizedState}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }

    const results = [];
    const failures = [];
    for (const rawPlayerId of items.value) {
      const normalizedPlayerId = sanitizeString(rawPlayerId, {
        field: "playerId",
        maxLength: MAX_ID_LENGTH,
        required: true,
      });
      if (normalizedPlayerId.error) {
        failures.push({
          playerId: rawPlayerId || "",
          code: 40001,
          message: "invalid playerId",
        });
        continue;
      }
      const player = players.get(normalizedPlayerId.value);
      if (!player) {
        failures.push({
          playerId: normalizedPlayerId.value,
          code: 40401,
          message: "player not found",
        });
        continue;
      }
      const nextPlayer = setPlayerRiskState(player, normalizedState, actorId.value, reason.value, { requestId });
      results.push({
        playerId: nextPlayer.playerId,
        riskState: nextPlayer.riskState,
        riskCount: nextPlayer.riskCount,
        lastRiskAt: nextPlayer.lastRiskAt,
      });
    }

    const responseData = {
      updatedCount: results.length,
      failedCount: failures.length,
      results,
      failures,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.post("/api/admin/mail/send", (req, res) => {
  try {
    if (!enforceWriteRateLimit(req, res, {
      scope: "admin.mail_send",
      identity: readAdminToken(req) || "admin",
      limit: 20,
    })) return;
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const playerId = sanitizeString(req.body.playerId, {
      field: "playerId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (playerId.error) {
      respondError(res, playerId.error);
      return;
    }
    const title = sanitizeString(req.body.title, {
      field: "title",
      maxLength: 64,
      required: true,
    });
    if (title.error) {
      respondError(res, title.error);
      return;
    }
    const content = sanitizeString(req.body.content, {
      field: "content",
      maxLength: 512,
      fallback: "",
    });
    if (content.error) {
      respondError(res, content.error);
      return;
    }
    const actorId = sanitizeString(req.body.actorId || "admin", {
      field: "actorId",
      maxLength: MAX_ID_LENGTH,
      fallback: "admin",
    });
    if (actorId.error) {
      respondError(res, actorId.error);
      return;
    }
    const attachments = sanitizeJsonBlob(req.body.attachments, {
      field: "attachments",
      maxBytes: 16 * 1024,
      fallback: [],
      requiredType: "array",
    });
    if (attachments.error) {
      respondError(res, attachments.error);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `admin:mail_send:${actorId.value}:${playerId.value}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const player = players.get(playerId.value);
    if (!player) {
      respond(res, 404, 40401, "player not found");
      return;
    }
    const mail = serverSendMail(player.deviceId, {
      type: attachments.value.length ? "reward" : "notification",
      title: title.value,
      content: content.value,
      attachments: attachments.value,
      source: "admin.mail_send",
      sentBy: actorId.value,
    });
    commercialStore.recordAdminAction("admin.mail_send", actorId.value, {
      playerId: player.playerId,
      deviceId: player.deviceId,
      mailId: mail.id,
      attachmentCount: attachments.value.length,
      requestId,
    });
    persistAll();
    const responseData = {
      playerId: player.playerId,
      deviceId: player.deviceId,
      mail,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
  } catch (error) {
    respondCommercialError(res, error);
  }
});

// 娓稿鐧诲綍
app.post("/api/auth/guest", (req, res) => {
  try {
    const body = req.body || {};
    const requestId = extractRequestId(req, body);
    const deviceIdResult = sanitizeString(
      body.deviceId ?? getSingleHeaderValue(req.headers["x-device-id"]) ?? "",
      {
        field: "deviceId",
        maxLength: MAX_DEVICE_ID_LENGTH,
        fallback: "",
      },
    );
    if (deviceIdResult.error) {
      respondError(res, deviceIdResult.error);
      return;
    }

    const deviceId = deviceIdResult.value || createId("d");
    const scopeId = deviceIdResult.value ? `auth:guest:${deviceId}` : "auth:guest:auto";
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const existingPlayer = findPlayerByDeviceId(deviceId);
    if (existingPlayer) {
      respondScopedWriteSuccess(res, scopeId, requestId, {
        token: existingPlayer.token,
        guestId: existingPlayer.guestId,
        playerId: existingPlayer.playerId,
        deviceId: existingPlayer.deviceId,
        bindRequired: false,
      });
      return;
    }

    const guestId = createId("guest");
    const token = createId("token");
    const player = {
      playerId: guestId,
      guestId,
      deviceId,
      token,
      serverSaveVersion: 0,
      snapshots: [],
      riskState: "normal",
      riskFlags: [],
      riskCount: 0,
      lastRiskAt: 0,
      lastSeen: now(),
    };
    players.set(player.playerId, player);
    persistPlayers();
    respondScopedWriteSuccess(res, scopeId, requestId, {
      token,
      guestId,
      playerId: player.playerId,
      deviceId,
      bindRequired: false,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 鑾峰彇鏈€鏂板瓨妗ｏ紙闇€璁よ瘉锛?
app.get("/api/save/latest", (req, res) => {
  try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    respond(res, 200, 0, "ok", {
      playerId: player.playerId,
      serverSaveVersion: player.serverSaveVersion,
      latest: latestSnapshot(player),
      historyCount: player.snapshots.length,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 瀛樻。鍚屾锛堥渶璁よ瘉锛?
app.post("/api/save/sync", (req, res) => {
  try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    if (!enforceWriteRateLimit(req, res, {
      scope: "save.sync",
      identity: player.playerId,
      limit: 18,
    })) return;

    const validated = validateSyncSavePayload(req.body || {});
    if (validated.error) {
      respondError(res, validated.error);
      return;
    }

    const body = validated.value;
    const opId = body.opId || getSingleHeaderValue(req.headers["x-request-id"]) || "";
    const duplicate = getOpCache(player.playerId, opId);
    if (duplicate) {
      const duplicateData = { ...duplicate };
      delete duplicateData.timestamp;
      if (duplicateData.accepted) {
        respond(res, 200, 0, "ok", duplicateData);
      } else {
        respond(res, 409, 40901, "save conflict", duplicateData);
      }
      return;
    }

    const result = acceptSave(player, {
      ...body,
      _configVersion: getSingleHeaderValue(req.headers["x-config-version"]) || "",
    });
    persistPlayers();
    storeOpCache(player.playerId, opId, result);

    if (result.accepted) {
      const latest = latestSnapshot(player);
      recordServerAudit("save.sync.accepted", player.playerId, {
        playerId: player.playerId,
        saveVersion: result.serverSaveVersion,
        stageId: latest?.summary?.stageId || "",
        level: Number(latest?.summary?.level) || 0,
        power: Number(latest?.summary?.power) || 0,
        requestId: opId,
      });
      respond(res, 200, 0, "ok", result);
    } else {
      respond(res, 409, 40901, "save conflict", result);
    }
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 鎺掕姒滄彁浜わ紙闇€璁よ瘉锛?
app.post("/api/leaderboard/submit", (req, res) => {
  try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    if (!enforceWriteRateLimit(req, res, {
      scope: "leaderboard.submit",
      identity: player.playerId,
      limit: 12,
    })) return;

    const validated = validateLeaderboardPayload(req.body || {});
    if (validated.error) {
      respondError(res, validated.error);
      return;
    }

    const body = validated.value;
    const opId = body.opId || getSingleHeaderValue(req.headers["x-request-id"]) || "";
    const duplicate = getOpCache(player.playerId, opId);
    if (duplicate) {
      const duplicateData = { ...duplicate };
      delete duplicateData.timestamp;
      respond(
        res,
        duplicateData.code === 0 ? 200 : 400,
        duplicateData.code,
        duplicateData.message,
        duplicateData.data,
      );
      return;
    }

    const result = submitLeaderboard(player, body);
    persistPlayers();
    if (result.code === 0) persistLeaderboards();
    storeOpCache(player.playerId, opId, result);
    const status = result.code === 0 ? 200 : 400;
    respond(res, status, result.code, result.message, result.data);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 鏂板 MVP 璺敱 ========================

// 瀛樻。鍘嗗彶瀛樺偍锛堝凡鍦ㄩ《閮ㄥ垵濮嬪寲 + 鎸佷箙鍖栵級

// 绠€鍗曞瓨妗ｄ笂浼狅紙鏃犻渶璁よ瘉锛岀敤 deviceId 鏍囪瘑锛?
app.post("/api/save", (req, res) => {
  try {
    const validated = validateSimpleSavePayload(req.body || {}, req);
    if (validated.error) {
      respondError(res, validated.error);
      return;
    }

    const body = validated.value;
    const deviceId = body.deviceId;
    const scopeId = `save:local:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, body);
    if (replayed) return;
    const saveData = {
      state: body.state,
      timestamp: body.timestamp,
      version: body.version,
      serverTime: now(),
      playerName: body.playerName,
      saveSize: body.saveSize,
    };
    saves.set(deviceId, saveData);
    // 瀛樻。鍘嗗彶
    if (!saveHistory.has(deviceId)) saveHistory.set(deviceId, []);
    saveHistory.get(deviceId).unshift(saveData);
    if (saveHistory.get(deviceId).length > MAX_SAVE_HISTORY_ITEMS) {
      saveHistory.get(deviceId).length = MAX_SAVE_HISTORY_ITEMS;
    }
    persistSaves();
    respondScopedWriteSuccess(res, scopeId, requestId, saveData);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 瀛樻。鍘嗗彶鏌ヨ
app.get("/api/save/history", (req, res) => {
  const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
  const history = (saveHistory.get(deviceId) || []).map(h => ({
    serverTime: h.serverTime,
    timestamp: h.timestamp,
    playerName: h.playerName,
    saveSize: h.saveSize,
  }));
  respond(res, 200, 0, "ok", { history });
});

// 绠€鍗曞瓨妗ｄ笅杞斤紙鏃犻渶璁よ瘉锛?
app.get("/api/save", (req, res) => {
  try {
    const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
    const saveData = saves.get(deviceId);
    if (!saveData) {
      respond(res, 404, 40401, "no save found", null);
      return;
    }
    respond(res, 200, 0, "ok", saveData);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 获取排行榜 Top 50
app.get("/api/leaderboard", (req, res) => {
  try {
    const leaderboardId = req.query.leaderboardId || "default";
    const board = leaderboards.get(leaderboardId) || [];
    const top50 = board.slice(0, 50);
    respond(res, 200, 0, "ok", {
      leaderboardId,
      total: board.length,
      rankings: top50,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/rumors — 江湖传闻
app.get("/api/rumors", (_req, res) => {
  try {
    const rumorPool = [
      "梁山泊近日来了一位云游道士，自称能卜算吉凶，不少好汉前去问卦。",
      "祝家庄正在招兵买马，据说已聚集三千庄客，昼夜操练枪棒阵法。",
      "东京城内风传高太尉欲调禁军围剿梁山，朝中已有多人联名上书。",
      "景阳冈又有猛虎出没，县里开出重赏，寻勇士除害。",
      "沧州牢城营走脱了一名配军，传闻武艺高强，十余名解差都拦不住。",
      "浔阳江口商船遇劫，劫匪自称混江龙门下，来去无踪。",
      "蓟州二仙山下有人炼丹，据说丹成之日紫气冲天，围观者甚众。",
      "大名府正在筹备生辰纲，金银珠宝装了十数车，不日启程。",
      "沂水县百丈村出了一条好汉，臂力惊人，能倒拔垂杨柳。",
      "江州题壁诗一事闹得满城风雨，知府已下令严查。",
      "十字坡酒肆生意兴隆，可路过商旅总有人一去不返。",
      "曾头市放出话来，要与梁山泊一决高下，已送来挑战书。",
      "东平府新练了一支铁骑，号称双枪无敌，连挑周边三寨。",
      "青州城外清风山又聚起一伙好汉，劫富济贫，官府数次无功而返。",
      "北京大名府的玉麒麟又有新传闻，棍棒本事仍是天下少有敌手。",
    ];
    const today = new Date().toISOString().slice(0, 10);
    const seed = today.split("-").reduce((sum, part) => sum * 31 + parseInt(part, 10), 0);
    const shuffled = [...rumorPool];
    let current = seed;
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      current = (current * 1664525 + 1013904223) >>> 0;
      const j = current % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    respond(res, 200, 0, "ok", {
      date: today,
      rumors: shuffled.slice(0, 6),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/analytics 鈥?鍩嬬偣鎵归噺涓婃姤
app.post("/api/analytics", (req, res) => {
  try {
    const validated = validateAnalyticsPayload(req.body || {}, req);
    if (validated.error) {
      respondError(res, validated.error);
      return;
    }
    const scopeId = "analytics:batch";
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, validated.value);
    if (replayed) return;
    const stored = commercialStore.recordAnalyticsEvents(validated.value.events);
    respondScopedWriteSuccess(res, scopeId, requestId, { received: stored.length });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

// ======================== 鍟嗕笟鍖栧叕娴嬶細鍟嗗搧 / 璁㈠崟 / 鏀粯 / 鏉冪泭 ========================

app.get("/api/shop/products", (_req, res) => {
  try {
    const catalog = commercialStore.listProducts();
    respond(res, 200, 0, "ok", {
      schemaVersion: catalog.schema_version || "commerce.v1",
      currency: catalog.currency || "CNY",
      products: (catalog.products || []).map(toPublicProduct),
    });
  } catch (error) {
    respondCommercialError(res, error);
  }
});

app.get("/api/player/entitlements", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    let recovery = { recovered: [], failed: [], recoveredCount: 0 };
    if (shouldAutoRecoverOrders(req)) {
      const blockedRecovery = getCommercialRecoveryBlock(player, "payment.auto_recover.restricted");
      if (blockedRecovery) {
        recovery = {
          recovered: [],
          failed: [{
            code: blockedRecovery.code,
            message: blockedRecovery.message,
            riskState: player.riskState,
          }],
          recoveredCount: 0,
        };
      } else {
        recovery = await recoverPlayerOrdersSafely(player.playerId, `${player.playerId}.auto_recover`);
      }
    }
    respond(res, 200, 0, "ok", buildPlayerEntitlementsResponse(player, {
      recoveries: recovery.recovered,
      recoveryFailures: recovery.failed,
      autoRecovered: recovery.recoveredCount > 0,
    }));
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

app.post("/api/pay/order/create", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    if (!enforceWriteRateLimit(req, res, {
      scope: "pay.order_create",
      identity: player.playerId,
      limit: 8,
    })) return;
    const validated = validateCreateOrderPayload(req.body || {});
    if (validated.error) {
      respondError(res, validated.error);
      return;
    }
    const requestId = validated.value.requestId || getSingleHeaderValue(req.headers["x-request-id"]) || "";
    const provider = normalizeProvider(validated.value.provider);
    if (isExternalPaymentProvider(provider) && !paymentProviderManager.isConfigured(provider)) {
      respond(res, 503, 50301, "payment provider is not configured", { provider });
      return;
    }
    const result = commercialStore.createOrder({
      player,
      productId: validated.value.productId,
      provider,
      requestId,
    });
    let order = result.order;
    if (shouldPrepareExternalCheckout(order)) {
      order = await prepareExternalCheckout(order, req);
    }
    respond(res, result.created ? 201 : 200, 0, "ok", {
      created: result.created,
      order: toPublicOrder(order),
    });
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

app.get("/api/pay/order/:orderId", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    const routeOrderId = req.params.orderId === "query"
      ? sanitizeString(req.query.orderId, {
        field: "orderId",
        maxLength: MAX_ID_LENGTH,
        required: true,
      })
      : { value: req.params.orderId };
    if (routeOrderId.error) {
      respondError(res, routeOrderId.error);
      return;
    }
    const order = commercialStore.getOrder(routeOrderId.value);
    if (!order || order.playerId !== player.playerId) {
      respond(res, 404, 40401, "order not found");
      return;
    }
    const refreshedOrder = await syncOrderFromProvider(order, `${player.playerId}.query`);
    respond(res, 200, 0, "ok", buildOrderQueryResponse(refreshedOrder, player.playerId));
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

app.get("/api/pay/order/query", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    const orderId = sanitizeString(req.query.orderId, {
      field: "orderId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (orderId.error) {
      respondError(res, orderId.error);
      return;
    }
    const order = commercialStore.getOrder(orderId.value);
    if (!order || order.playerId !== player.playerId) {
      respond(res, 404, 40401, "order not found");
      return;
    }
    const refreshedOrder = await syncOrderFromProvider(order, `${player.playerId}.query`);
    respond(res, 200, 0, "ok", buildOrderQueryResponse(refreshedOrder, player.playerId));
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

function handlePaymentNotify(req, res, provider) {
  try {
    const normalizedProvider = normalizeProvider(provider);
    const usesProviderSignedNotify =
      (normalizedProvider === "wechat_h5" && !!req.headers["wechatpay-signature"])
      || (normalizedProvider === "alipay_h5" && !!req.body?.sign);
    let payload = null;
    if (usesProviderSignedNotify) {
      payload = paymentProviderManager.verifyNotify(normalizedProvider, req);
    } else {
      const validated = validatePaymentNotifyPayload(req.body || {});
      if (validated.error) {
        respondError(res, validated.error);
        return;
      }
      payload = validated.value;
    }
    const existingOrder = commercialStore.getOrder(payload.orderId);
    if (!existingOrder) {
      if (usesProviderSignedNotify) {
        if (normalizedProvider === "wechat_h5") {
          res.status(404).json({ code: "FAIL", message: "order not found" });
        } else {
          res.status(404).send("fail");
        }
      } else {
        respond(res, 404, 40401, "order not found");
      }
      return;
    }
    if (
      Number.isInteger(payload.amountCents)
      && Number(existingOrder.amountCents) !== payload.amountCents
    ) {
      if (usesProviderSignedNotify) {
        if (normalizedProvider === "wechat_h5") {
          res.status(400).json({ code: "FAIL", message: "amount mismatch" });
        } else {
          res.status(400).send("fail");
        }
      } else {
        respond(res, 400, 40001, "invalid request payload", { detail: "amountCents does not match order amount" });
      }
      return;
    }
    const result = commercialStore.updateOrderPaymentState({
      orderId: payload.orderId,
      provider: normalizedProvider,
      providerTradeNo: payload.providerTradeNo,
      status: payload.status,
      raw: payload.raw,
      actorId: `${provider}.notify`,
    });
    if (usesProviderSignedNotify) {
      if (normalizedProvider === "wechat_h5") {
        res.status(200).json({ code: "SUCCESS", message: "成功" });
      } else {
        res.status(200).send("success");
      }
      return;
    }
    respond(res, 200, 0, "ok", {
      order: toPublicOrder(result.order),
      shipment: toPublicShipment(result.delivery),
      entitlements: toPublicEntitlements(result.entitlements, result.order.playerId),
      events: commercialStore.listOrderEvents(result.order.orderId).map(toPublicOrderEvent),
      delivered: !result.duplicated && result.order.status === "delivered",
      duplicate: !!result.duplicated,
      ignored: !!result.ignored,
    });
  } catch (error) {
    if (normalizeProvider(provider) === "wechat_h5" && req.headers["wechatpay-signature"]) {
      res.status(400).json({ code: "FAIL", message: error.message || "notify failed" });
      return;
    }
    if (normalizeProvider(provider) === "alipay_h5" && req.body?.sign) {
      res.status(400).send("fail");
      return;
    }
    respondCommercialError(res, error);
  }
}

app.post("/api/pay/wechat/notify", (req, res) => {
  handlePaymentNotify(req, res, "wechat_h5");
});

app.post("/api/pay/alipay/notify", (req, res) => {
  handlePaymentNotify(req, res, "alipay_h5");
});

app.post("/api/pay/order/reconcile", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    if (!enforceWriteRateLimit(req, res, {
      scope: "pay.order_reconcile",
      identity: player.playerId,
      limit: 8,
    })) return;
    const blockedRecovery = getCommercialRecoveryBlock(player, "payment.reconcile.restricted");
    if (blockedRecovery) {
      respond(
        res,
        blockedRecovery.status,
        blockedRecovery.code,
        blockedRecovery.message,
        blockedRecovery.data,
      );
      return;
    }
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const orderId = sanitizeString(req.body.orderId, {
      field: "orderId",
      maxLength: MAX_ID_LENGTH,
      required: true,
    });
    if (orderId.error) {
      respondError(res, orderId.error);
      return;
    }
    const order = commercialStore.getOrder(orderId.value);
    if (!order || order.playerId !== player.playerId) {
      respond(res, 404, 40401, "order not found");
      return;
    }
    const result = await reconcileOrderAgainstProvider(order, player.playerId);
    respond(res, 200, 0, "ok", {
      order: toPublicOrder(result.order),
      shipment: toPublicShipment(result.delivery),
      entitlements: toPublicEntitlements(
        result.entitlements || commercialStore.getEntitlements(player.playerId),
        player.playerId,
      ),
      reconciled: !!result.reconciled,
    });
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

app.post("/api/pay/orders/recover", (req, res) => {
  void (async () => {
    try {
    const player = requireAuthenticatedPlayer(req, res);
    if (!player) return;
    if (!enforceWriteRateLimit(req, res, {
      scope: "pay.orders_recover",
      identity: player.playerId,
      limit: 8,
    })) return;
    const blockedRecovery = getCommercialRecoveryBlock(player, "payment.recover_orders.restricted");
    if (blockedRecovery) {
      respond(
        res,
        blockedRecovery.status,
        blockedRecovery.code,
        blockedRecovery.message,
        blockedRecovery.data,
      );
      return;
    }
    const shapeError = validateBodyShape(req.body || {});
    if (shapeError) {
      respondError(res, shapeError);
      return;
    }
    const requestId = extractRequestId(req, req.body || {});
    const scopeId = `pay:orders_recover:${player.playerId}`;
    if (replayCachedOperation(res, getScopedOpCache(scopeId, requestId), requestId)) {
      return;
    }
    const recovery = await recoverPlayerOrdersSafely(player.playerId, `${player.playerId}.recover_orders`);
    const responseData = {
      ...buildPlayerEntitlementsResponse(player, {
        recoveries: recovery.recovered,
        recoveryFailures: recovery.failed,
        autoRecovered: recovery.recoveredCount > 0,
      }),
      recoveredCount: recovery.recoveredCount,
      attemptedCount: recovery.attemptedCount,
      requestId,
      deduplicated: false,
    };
    storeScopedOpCache(scopeId, requestId, { status: 200, data: responseData });
    respond(res, 200, 0, "ok", responseData);
    } catch (error) {
      respondCommercialError(res, error);
    }
  })();
});

// ======================== PVP 绔炴妧鍦?========================

// --- PVP 鏁版嵁瀛樺偍锛堝唴瀛橈級 ---
const pvpDefenses = new Map();   // deviceId 鈫?{ heroes: [], updatedAt }
const pvpHistory = new Map();    // deviceId 鈫?[battleReport]
const pvpRankings = new Map();
const leaderboardCooldowns = new Map();  // playerId:leaderboardId => lastSubmitTime

// --- PVP 閫氱敤鍥炲悎寮曟搸锛圕JS 鍐呰仈锛屼笌 combat.js 涓€鑷达級 ---
function pvpCombat(allies, enemies, maxRounds = 20) {
  const teamA = allies.map(u => ({
    id: u.id, name: u.name, team: "a", maxHp: u.hp, hp: u.hp,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));
  const teamB = enemies.map(u => ({
    id: u.id, name: u.name, team: "b", maxHp: u.hp, hp: u.hp,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));
  const allUnits = [...teamA, ...teamB];
  const logs = [];
  let victory = false;
  let turns = 0;

  for (let round = 1; round <= maxRounds; round++) {
    const alive = allUnits.filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);
    if (alive.filter(u => u.team === "a").length === 0) break;
    if (alive.filter(u => u.team === "b").length === 0) { victory = true; break; }

    for (const actor of alive) {
      if (actor.hp <= 0) continue;
      const enemyTeam = actor.team === "a" ? "b" : "a";
      const targets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
      if (targets.length === 0) { victory = actor.team === "a"; break; }

      const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
      const crit = Math.random() < 0.15;
      const variance = 0.8 + Math.random() * 0.4;
      const dmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
      ));
      target.hp = Math.max(0, target.hp - dmg);
      turns++;
      if (crit || target.hp <= 0) {
        logs.push(`${crit ? "[CRIT] " : ""}${actor.name} -> ${target.name} -${dmg}${target.hp <= 0 ? " KO" : ""}`);
      }
      if (target.hp <= 0) {
        const enemyRemaining = alive.filter(u => u.team === enemyTeam && u.hp > 0).length;
        if (enemyRemaining === 0) { victory = actor.team === "a"; break; }
      }
    }
    if (victory) break;
    if (round % 5 === 0) {
      const aLive = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
      const bLive = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
      logs.push(`-- Round ${round}/${maxRounds} | attackers ${aLive} | defenders ${bLive} --`);
    }
  }
  if (!victory) {
    const aRemain = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
    const bRemain = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
    victory = aRemain >= bRemain;
  }
  return { victory, logs, turns };
}

// --- 鎴樺姏璁＄畻 ---
function pvpCalcPower(hero) {
  return Math.floor((Number(hero.atk) || 0) * 3 + (Number(hero.hp) || 0) * 1.5 + (Number(hero.level) || 1) * 10);
}

// --- 鐢熸垚鏈哄櫒浜洪槻瀹堥樀瀹?---
function generateBotDefense(botId) {
  const botNames = ["姊佸北宸″摠", "瀹樺啗鍏堥攱", "缁挎灄璞澃", "灞辫醇澶村瓙", "绂佸啗鏁欏ご"];
  const heroes = [];
  for (let i = 0; i < 4; i++) {
    const baseHp = 300 + Math.floor(Math.random() * 400);
    const baseAtk = 80 + Math.floor(Math.random() * 120);
    heroes.push({
      id: `${botId}_h${i}`,
      name: `${botNames[i % botNames.length]}${i + 1}`,
      atk: baseAtk, hp: baseHp, def: 20 + Math.floor(Math.random() * 30),
      speed: 8 + Math.floor(Math.random() * 10), level: 10 + Math.floor(Math.random() * 40),
    });
  }
  return heroes;
}

// POST /api/pvp/defense 鈥?璁剧疆闃插畧闃靛
app.post("/api/pvp/defense", (req, res) => {
  try {
    const { deviceId, heroes } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!Array.isArray(heroes) || heroes.length === 0) return respond(res, 400, 40001, "heroes array required");
    if (!enforceWriteRateLimit(req, res, {
      scope: "pvp.defense",
      identity: deviceId,
      limit: 10,
    })) return;
    const scopeId = `pvp:defense:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;
    const updatedAt = now();

    pvpDefenses.set(deviceId, { heroes, updatedAt });

    // 鍒濆鍖栨帓琛屾璁板綍
    if (!pvpRankings.has(deviceId)) {
      pvpRankings.set(deviceId, { wins: 0, losses: 0 });
    }

    respondScopedWriteSuccess(res, scopeId, requestId, { ok: true, updatedAt });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/defense 鈥?鏌ヨ闃插畧闃靛
app.get("/api/pvp/defense", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const defense = pvpDefenses.get(deviceId);
    if (!defense) return respond(res, 404, 40401, "no defense set");

    const power = defense.heroes.reduce((sum, h) => sum + pvpCalcPower(h), 0);
    respond(res, 200, 0, "ok", { ...defense, power });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/match 鈥?鍖归厤瀵规墜
app.get("/api/pvp/match", (req, res) => {
  try {
    const selfDeviceId = req.query.deviceId || "";

    // 浠庨槻瀹堟睜涓殢鏈洪€夊彇瀵规墜锛堟帓闄よ嚜宸憋級
    const candidates = [];
    for (const [id, def] of pvpDefenses) {
      if (id === selfDeviceId) continue;
      candidates.push({ deviceId: id, heroes: def.heroes, updatedAt: def.updatedAt });
    }

    // 闅忔満鎵撲贡鍙?涓?
    const shuffled = candidates.sort(() => Math.random() - 0.5);

    // 涓嶈冻3涓細鐢ㄦ満鍣ㄤ汉琛ラ綈
    const opponents = [];
    for (let i = 0; i < 3; i++) {
      if (i < shuffled.length) {
        opponents.push(shuffled[i]);
      } else {
        const botId = `bot_${i}_${now()}`;
        opponents.push({
          deviceId: botId,
          heroes: generateBotDefense(botId),
          isBot: true,
        });
      }
    }

    respond(res, 200, 0, "ok", { opponents });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/pvp/battle 鈥?鎻愪氦鎴樻枟
app.post("/api/pvp/battle", (req, res) => {
  try {
    const { attacker, defenderId } = req.body || {};
    if (!attacker || !Array.isArray(attacker.heroes)) return respond(res, 400, 40001, "attacker.heroes required");
    if (!defenderId) return respond(res, 400, 40001, "defenderId required");

    const attackerId = attacker.deviceId || "unknown";
    if (!enforceWriteRateLimit(req, res, {
      scope: "pvp.battle",
      identity: attackerId,
      limit: 10,
    })) return;

    // 获取防守方数据
    let defenderHeroes;
    const defense = pvpDefenses.get(defenderId);
    if (defense) {
      defenderHeroes = defense.heroes;
    } else {
      // 机器人
      defenderHeroes = generateBotDefense(defenderId);
    }

    const scopeId = `pvp:battle:${attackerId}:${defenderId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    // 服务端模拟战斗
    const result = pvpCombat(attacker.heroes, defenderHeroes, 20);

    // 奖励计算
    const rewards = { silver: result.victory ? 800 : 200 };
    if (result.victory) rewards.silver += Math.floor(Math.random() * 700);

    // 更新排行
    if (!pvpRankings.has(attackerId)) pvpRankings.set(attackerId, { wins: 0, losses: 0 });
    if (!pvpRankings.has(defenderId)) pvpRankings.set(defenderId, { wins: 0, losses: 0 });
    if (result.victory) {
      pvpRankings.get(attackerId).wins += 1;
      pvpRankings.get(defenderId).losses += 1;
    } else {
      pvpRankings.get(attackerId).losses += 1;
      pvpRankings.get(defenderId).wins += 1;
    }

    // 保存战报
    const battleReport = {
      battleId: createId("pvp"),
      attackerId, defenderId,
      victory: result.victory,
      logs: result.logs,
      rewards,
      turns: result.turns,
      timestamp: now(),
    };

    // 攻击方历史
    if (!pvpHistory.has(attackerId)) pvpHistory.set(attackerId, []);
    pvpHistory.get(attackerId).unshift(battleReport);
    if (pvpHistory.get(attackerId).length > 20) pvpHistory.get(attackerId).length = 20;

    // 防守方历史
    if (!pvpHistory.has(defenderId)) pvpHistory.set(defenderId, []);
    pvpHistory.get(defenderId).unshift(battleReport);
    if (pvpHistory.get(defenderId).length > 20) pvpHistory.get(defenderId).length = 20;

    const attackerPlayer = findPlayerByDeviceId(attackerId);
    recordServerAudit("pvp.battle", attackerPlayer?.playerId || attackerId, {
      attackerId,
      defenderId,
      battleId: battleReport.battleId,
      victory: result.victory,
      rewards,
      requestId,
    });

    respondScopedWriteSuccess(res, scopeId, requestId, {
      battleId: battleReport.battleId,
      victory: result.victory,
      logs: result.logs,
      rewards,
      turns: result.turns,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/history 鈥?鏈€杩?20 鏉℃垬鎶?
app.get("/api/pvp/history", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const history = pvpHistory.get(deviceId) || [];
    respond(res, 200, 0, "ok", { history: history.slice(0, 20) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/ranking 鈥?Top 20 鎺掕姒滐紙鎸夎儨鍦烘帓搴忥級
app.get("/api/pvp/ranking", (_req, res) => {
  try {
    const rankings = [];
    for (const [deviceId, record] of pvpRankings) {
      rankings.push({
        deviceId,
        wins: record.wins,
        losses: record.losses,
        total: record.wins + record.losses,
        winRate: record.wins + record.losses > 0
          ? Math.round(record.wins / (record.wins + record.losses) * 100)
          : 0,
      });
    }
    rankings.sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
    respond(res, 200, 0, "ok", { rankings: rankings.slice(0, 20) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 鍏細绯荤粺 ========================

// guilds 宸插湪椤堕儴澹版槑锛坙et guilds = new Map()锛?

// 鍏細绛夌骇闃堝€?
const GUILD_LEVEL_THRESHOLDS = [0, 0, 5000, 20000];

// 鍗囩骇濂栧姳
const GUILD_LEVEL_UP_REWARDS = {
  2: { silver: 1000, grain: 200 },
  3: { silver: 3000, grain: 500 },
};

// Boss 鍑昏触濂栧姳
const BOSS_KILL_REWARDS = { silver: 2000, grain: 400, heroSoul: 5 };

function calcGuildLevel(totalContribution) {
  let level = 1;
  for (let i = 2; i < GUILD_LEVEL_THRESHOLDS.length; i++) {
    if (totalContribution >= GUILD_LEVEL_THRESHOLDS[i]) level = i;
  }
  return level;
}

function calcBossHP(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  return 10000 + (level - 1) * 5000;
}

function getCurrentWeekKey() {
  const now = new Date();
  const day = now.getDay() || 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

function getGuild(name) {
  const g = guilds.get(name);
  if (!g) return null;
  // 姣忓懆鑷姩閲嶇疆 Boss
  const weekKey = getCurrentWeekKey();
  if (g.bossWeek !== weekKey) {
    g.bossHP = calcBossHP(g.totalContribution);
    g.bossMaxHP = g.bossHP;
    g.bossWeek = weekKey;
    g.bossKilled = false;
  }
  return g;
}

function buildGuildInfo(g) {
  return {
    name: g.name,
    totalContribution: g.totalContribution,
    bossHP: g.bossHP,
    bossMaxHP: g.bossMaxHP,
    bossKilled: g.bossKilled,
    bossWeek: g.bossWeek,
    members: g.members.map(m => ({
      deviceId: m.deviceId,
      playerName: m.playerName,
      role: m.role,
      contribution: m.contribution,
    })),
  };
}

// POST /api/guild/create 鈥?鍒涘缓鍏細
app.post("/api/guild/create", (req, res) => {
  try {
    const { deviceId, playerName, guildName } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName || guildName.length < 4 || guildName.length > 8) {
      return respond(res, 400, 40001, "guildName must be 4-8 characters");
    }
    const scopeId = `guild:create:${deviceId}:${guildName}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;
    if (guilds.has(guildName)) {
      return respond(res, 409, 40901, "guild already exists");
    }

    const guild = {
      name: guildName,
      ownerDeviceId: deviceId,
      totalContribution: 0,
      bossHP: calcBossHP(0),
      bossMaxHP: calcBossHP(0),
      bossKilled: false,
      bossWeek: getCurrentWeekKey(),
      members: [{ deviceId, playerName: playerName || "姊佸北鏂板", role: "owner", contribution: 0 }],
    };
    guilds.set(guildName, guild);
    respondScopedWriteSuccess(res, scopeId, requestId, buildGuildInfo(guild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/join 鈥?鍔犲叆鍏細
app.post("/api/guild/join", (req, res) => {
  try {
    const { deviceId, playerName, guildName } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName) return respond(res, 400, 40001, "guildName required");
    const scopeId = `guild:join:${deviceId}:${guildName}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    const guild = getGuild(guildName);
    if (!guild) return respond(res, 404, 40401, "guild not found");
    if (guild.members.length >= 30) return respond(res, 400, 40001, "guild is full");
    if (guild.members.find(m => m.deviceId === deviceId)) {
      return respond(res, 409, 40901, "already in guild");
    }

    guild.members.push({ deviceId, playerName: playerName || "姊佸北鏂板", role: "member", contribution: 0 });
    respondScopedWriteSuccess(res, scopeId, requestId, buildGuildInfo(guild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/donate 鈥?鎹愯禒閾朵袱
app.post("/api/guild/donate", (req, res) => {
  try {
    const { deviceId, amount, contribution } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!amount || amount < 1000) return respond(res, 400, 40001, "amount must be at least 1000");
    const scopeId = `guild:donate:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    // 鏌ユ壘璇ョ帺瀹舵墍鍦ㄧ殑鍏細
    let foundGuild = null;
    let foundMember = null;
    for (const g of guilds.values()) {
      const m = g.members.find(m => m.deviceId === deviceId);
      if (m) { foundGuild = getGuild(g.name); foundMember = foundGuild.members.find(m => m.deviceId === deviceId); break; }
    }
    if (!foundGuild) return respond(res, 404, 40401, "not in guild");

    const contrib = contribution || Math.floor(amount / 1000);
    foundMember.contribution = (foundMember.contribution || 0) + contrib;
    foundGuild.totalContribution = (foundGuild.totalContribution || 0) + contrib;

    // 妫€鏌ユ槸鍚﹀崌绾?
    const oldLevel = calcGuildLevel(foundGuild.totalContribution - contrib);
    const newLevel = calcGuildLevel(foundGuild.totalContribution);

    respondScopedWriteSuccess(res, scopeId, requestId, {
      ...buildGuildInfo(foundGuild),
      donated: amount,
      contribution: contrib,
      leveledUp: newLevel > oldLevel ? { from: oldLevel, to: newLevel, reward: GUILD_LEVEL_UP_REWARDS[newLevel] } : null,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/guild/info 鈥?鑾峰彇鍏細淇℃伅
app.get("/api/guild/info", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    const guildName = req.query.guildName || "";

    if (guildName) {
      const guild = getGuild(guildName);
      if (!guild) return respond(res, 404, 40401, "guild not found");
      return respond(res, 200, 0, "ok", buildGuildInfo(guild));
    }

    // 鎸?deviceId 鏌ユ壘
    if (deviceId) {
      for (const g of guilds.values()) {
        if (g.members.find(m => m.deviceId === deviceId)) {
          const guild = getGuild(g.name);
          return respond(res, 200, 0, "ok", buildGuildInfo(guild));
        }
      }
      return respond(res, 404, 40401, "not in guild");
    }

    respond(res, 400, 40001, "deviceId or guildName required");
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/boss/attack 鈥?鏀诲嚮鍏細Boss
app.post("/api/guild/boss/attack", (req, res) => {
  try {
    const { deviceId, dmg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    const damage = Number(dmg) || 0;
    const scopeId = `guild:boss_attack:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    let foundGuild = null;
    for (const g of guilds.values()) {
      if (g.members.find(m => m.deviceId === deviceId)) { foundGuild = getGuild(g.name); break; }
    }
    if (!foundGuild) return respond(res, 404, 40401, "not in guild");

    if (foundGuild.bossHP <= 0) {
      return respond(res, 400, 40001, "boss already killed");
    }

    foundGuild.bossHP = Math.max(0, foundGuild.bossHP - damage);
    const killed = foundGuild.bossHP <= 0;
    if (killed) foundGuild.bossKilled = true;

    const result = {
      ...buildGuildInfo(foundGuild),
      damage,
      bossHP: foundGuild.bossHP,
      killed,
    };

    if (killed) {
      result.rewards = BOSS_KILL_REWARDS;
    }

    respondScopedWriteSuccess(res, scopeId, requestId, result);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/kick 鈥?浼氶暱韪汉
app.post("/api/guild/kick", (req, res) => {
  try {
    const { deviceId, targetDeviceId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!targetDeviceId) return respond(res, 400, 40001, "targetDeviceId required");
    const scopeId = `guild:kick:${deviceId}:${targetDeviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    let foundGuild = null;
    let ownerMember = null;
    for (const g of guilds.values()) {
      const m = g.members.find(m => m.deviceId === deviceId);
      if (m && m.role === "owner") { foundGuild = getGuild(g.name); ownerMember = m; break; }
    }
    if (!foundGuild) return respond(res, 403, 40301, "not guild owner");

    if (targetDeviceId === deviceId) return respond(res, 400, 40001, "cannot kick yourself");

    const idx = foundGuild.members.findIndex(m => m.deviceId === targetDeviceId);
    if (idx === -1) return respond(res, 404, 40401, "member not found");

    foundGuild.members.splice(idx, 1);
    respondScopedWriteSuccess(res, scopeId, requestId, buildGuildInfo(foundGuild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 閭欢绯荤粺 ========================

// ======================== 鍏細鎴橈紙GDD Ch14锛氭敾鍩庢帬鍦版ā寮廙VP锛?========================

// 鍏細鎴樻寔涔呭寲
let guildWarData = persistedState.guildWarData;
let guildWarSeasons = persistedState.guildWarSeasons;

function persistGuildWar() {
  gameDataRepository.saveGuildWar({ guildWarData, guildWarSeasons });
}

/** 鍒ゆ柇褰撳墠鏄惁鍦ㄥ叕浼氭垬鏃堕棿鍐?*/
function isWarTime() {
  const d = new Date();
  const day = d.getDay();
  const hour = d.getHours();
  return (day === 6 && hour >= 12) || (day === 0 && hour < 20);
}

/** 璁＄畻鐜╁鎴樺姏 */
function warCalcPower(hero) {
  return Math.floor((Number(hero.atk) || 0) * 3 + (Number(hero.hp) || 0) * 1.5 + (Number(hero.level) || 1) * 10);
}

/** 鑾峰彇褰撳墠璧涘key锛堝懆鍏棩鏈燂級 */
function getWarSeasonKey() {
  const now = new Date();
  const day = now.getDay();
  const d = new Date(now);
  if (day !== 6) d.setDate(now.getDate() - ((day + 1) % 7)); // 鍥炴函鍒颁笂鍛ㄥ叚
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 鑾峰彇鎴栧垵濮嬪寲鍏細鎴樿禌瀛?*/
function ensureWarSeason() {
  if (!isWarTime()) return null;
  const key = getWarSeasonKey();
  if (!guildWarSeasons[key]) {
    // 鍒濆鍖栨柊璧涘锛氶厤瀵规墍鏈夊叕浼?
    const guildList = Array.from(guilds.values())
      .filter(g => g.members.length >= 3)
      .sort((a, b) => (b.totalContribution || 0) - (a.totalContribution || 0));

    const season = {
      key,
      pairings: {},
      scores: {},
      memberDamages: {},
      dailyAttacks: {},
      startedAt: Date.now(),
    };

    // 閰嶉槦锛氱浉閭诲叕浼氫袱涓ら厤瀵?
    for (let i = 0; i < guildList.length - 1; i += 2) {
      const a = guildList[i].name;
      const b = guildList[i + 1].name;
      season.pairings[a] = b;
      season.pairings[b] = a;
      season.scores[a] = 0;
      season.scores[b] = 0;
    }
    if (guildList.length % 2 === 1) {
      const last = guildList[guildList.length - 1].name;
      season.pairings[last] = null;
      season.scores[last] = 0;
    }

    guildWarSeasons[key] = season;
    persistGuildWar();
  }
  return guildWarSeasons[key];
}

/** 鑾峰彇瀵规柟鍏細鐨勫墠5鍚嶆垬鍔涢槻瀹堥樀瀹?*/
function getGuildDefenseTeams(guildName) {
  const guild = guilds.get(guildName);
  if (!guild) return [];

  // 浠?pvpDefenses 鑾峰彇姣忎釜鎴愬憳鐨勯槻瀹堥樀瀹?
  const memberDefenses = guild.members.map(m => {
    const def = pvpDefenses.get(m.deviceId);
    if (def && def.heroes && def.heroes.length > 0) {
      const power = def.heroes.reduce((s, h) => s + warCalcPower(h), 0);
      return { deviceId: m.deviceId, playerName: m.playerName, heroes: def.heroes, power };
    }
    // 娌℃湁闃插畧闃靛鐨勭敓鎴愭満鍣ㄤ汉
    const botHeroes = generateBotDefense(`gw_${guildName}_${m.deviceId}`);
    const power = botHeroes.reduce((s, h) => s + warCalcPower(h), 0);
    return { deviceId: m.deviceId, playerName: m.playerName, heroes: botHeroes, power };
  });

  // 鎸夋垬鍔涙帓搴忓彇鍓?
  return memberDefenses.sort((a, b) => b.power - a.power).slice(0, 5);
}

/** 鍏細鎴樻垬鏂楁ā鎷燂紙鏀诲嚮鏂?vs 闃插畧鏂归樀瀹癸級锛岃繑鍥炴€讳激瀹冲拰鎴樻枟鏃ュ織 */
function warCombat(attackHeroes, defenseTeams) {
  const logs = [];
  let totalDamage = 0;
  const attackerTeam = attackHeroes.map(u => ({
    id: u.id, name: u.name, maxHp: Number(u.hp) || 500, hp: Number(u.hp) || 500,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));

  // 鍚堝苟闃插畧闃靛鐨勬墍鏈夎嫳闆?
  const defenderUnits = [];
  for (const dm of defenseTeams) {
    for (const h of dm.heroes) {
      defenderUnits.push({
        id: h.id || `${dm.deviceId}_h${defenderUnits.length}`,
        name: h.name || dm.playerName, maxHp: Number(h.hp) || 500,
        hp: Number(h.hp) || 500, atk: Number(h.atk) || 30,
        def: Number(h.def) || 10, speed: Number(h.speed) || 10,
      });
    }
  }

  const allDefenders = [...defenderUnits];
  const maxRounds = 20;

  for (let round = 1; round <= maxRounds; round++) {
    const atkAlive = attackerTeam.filter(u => u.hp > 0);
    const defAlive = defenderUnits.filter(u => u.hp > 0);
    if (atkAlive.length === 0) break;
    if (defAlive.length === 0) break;

    const allAlive = [...atkAlive, ...defAlive].sort((a, b) => b.speed - a.speed);

    for (const actor of allAlive) {
      if (actor.hp <= 0) continue;
      const isAttacker = attackerTeam.includes(actor);
      const targets = isAttacker
        ? defenderUnits.filter(u => u.hp > 0)
        : attackerTeam.filter(u => u.hp > 0);
      if (targets.length === 0) break;

      const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
      const crit = Math.random() < 0.15;
      const variance = 0.8 + Math.random() * 0.4;
      const dmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
      ));
      target.hp = Math.max(0, target.hp - dmg);

      if (isAttacker) {
        totalDamage += dmg;
      }

      if (crit || target.hp <= 0) {
        logs.push(`${crit ? "[CRIT] " : ""}${actor.name} -> ${target.name} -${dmg}${target.hp <= 0 ? " KO" : ""}`);
      }
    }

    if (attackerTeam.every(u => u.hp <= 0) || defenderUnits.every(u => u.hp <= 0)) break;

    if (round % 5 === 0) {
      const aLive = attackerTeam.filter(u => u.hp > 0).length;
      const dLive = defenderUnits.filter(u => u.hp > 0).length;
      logs.push(`-- Round ${round}/${maxRounds} | attackers ${aLive} | defenders ${dLive} --`);
    }
  }

  const victory = defenderUnits.every(u => u.hp <= 0);
  // 闃插畧鏂规€籋P鐢ㄤ簬璁＄畻浼ゅ
  const defenseTotalHp = allDefenders.reduce((s, h) => s + h.maxHp, 0);
  const damagePct = Math.min(100, Math.round(totalDamage / defenseTotalHp * 100));

  return { totalDamage, logs, victory, turns: logs.length, damagePct };
}

/** 鑾峰彇褰撴棩鏀诲嚮娆℃暟 */
function getDailyAttackCount(season, deviceId) {
  const today = new Date().toISOString().slice(0, 10);
  const key = `${deviceId}:${today}`;
  return (season.dailyAttacks[key] || 0);
}

/** 璁板綍鏀诲嚮 */
function recordWarAttack(season, deviceId, guildName, opponentGuild, damage) {
  const today = new Date().toISOString().slice(0, 10);
  const atkKey = `${deviceId}:${today}`;
  season.dailyAttacks[atkKey] = (season.dailyAttacks[atkKey] || 0) + 1;

  // 鍏細鎬诲垎
  if (season.scores[guildName] !== undefined) {
    season.scores[guildName] = (season.scores[guildName] || 0) + damage;
  }

  // 涓汉浼ゅ
  const memberKey = `${guildName}:${deviceId}`;
  season.memberDamages[memberKey] = (season.memberDamages[memberKey] || 0) + damage;
  persistGuildWar();
}

// GET /api/guildwar/status - current guild war state
app.get("/api/guildwar/status", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    if (!isWarTime()) {
      return respond(res, 200, 0, "ok", {
        active: false,
        nextWar: "Saturday 12:00",
        message: "Guild war is closed. It opens from Saturday 12:00 to Sunday 20:00.",
      });
    }

    const season = ensureWarSeason();
    if (!season) {
      return respond(res, 200, 0, "ok", { active: false, message: "Season init failed." });
    }

    let playerGuild = null;
    for (const guild of guilds.values()) {
      if (guild.members.find((member) => member.deviceId === deviceId)) {
        playerGuild = guild;
        break;
      }
    }

    if (!playerGuild) {
      return respond(res, 200, 0, "ok", {
        active: true,
        inGuild: false,
        message: "Player is not currently in a guild.",
      });
    }

    const guildName = playerGuild.name;
    const opponentName = season.pairings[guildName] || null;
    const ourScore = season.scores[guildName] || 0;
    const theirScore = opponentName ? (season.scores[opponentName] || 0) : 0;
    const remainingAttacks = Math.max(0, 2 - getDailyAttackCount(season, deviceId));

    const memberDamages = playerGuild.members
      .map((member) => ({
        deviceId: member.deviceId,
        playerName: member.playerName,
        damage: season.memberDamages[`${guildName}:${member.deviceId}`] || 0,
      }))
      .sort((a, b) => b.damage - a.damage);

    let opponentDamages = [];
    if (opponentName) {
      const opponentGuild = guilds.get(opponentName);
      if (opponentGuild) {
        opponentDamages = opponentGuild.members
          .map((member) => ({
            deviceId: member.deviceId,
            playerName: member.playerName,
            damage: season.memberDamages[`${opponentName}:${member.deviceId}`] || 0,
          }))
          .sort((a, b) => b.damage - a.damage);
      }
    }

    respond(res, 200, 0, "ok", {
      active: true,
      inGuild: true,
      season: season.key,
      guildName,
      opponentGuild: opponentName,
      ourScore,
      theirScore,
      remainingAttacks,
      myDamage: season.memberDamages[`${guildName}:${deviceId}`] || 0,
      memberDamages: memberDamages.slice(0, 10),
      opponentDamages: opponentDamages.slice(0, 5),
      endsAt: "Sunday 20:00",
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guildwar/attack - attack opposing guild defense
app.post("/api/guildwar/attack", (req, res) => {
  try {
    const { deviceId, targetGuild, heroes } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!Array.isArray(heroes) || heroes.length === 0) return respond(res, 400, 40001, "heroes array required");
    if (!enforceWriteRateLimit(req, res, {
      scope: "guildwar.attack",
      identity: deviceId,
      limit: 6,
    })) return;
    const scopeId = `guildwar:attack:${deviceId}:${targetGuild || "paired"}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;
    if (!isWarTime()) return respond(res, 400, 40002, "Guild war is closed");

    const season = ensureWarSeason();
    if (!season) return respond(res, 500, 50000, "season init failed");

    let playerGuild = null;
    for (const guild of guilds.values()) {
      if (guild.members.find((member) => member.deviceId === deviceId)) {
        playerGuild = guild;
        break;
      }
    }
    if (!playerGuild) return respond(res, 404, 40401, "not in guild");

    const guildName = playerGuild.name;
    const pairedGuild = season.pairings[guildName] || null;
    const target = targetGuild || pairedGuild;
    if (!target) return respond(res, 400, 40003, "no opponent");
    if (pairedGuild && target !== pairedGuild) return respond(res, 400, 40004, "target must match paired guild");

    const dailyAtk = getDailyAttackCount(season, deviceId);
    if (dailyAtk >= 2) return respond(res, 400, 40005, "daily attack limit reached");

    const defenseTeams = getGuildDefenseTeams(target);
    if (defenseTeams.length === 0) return respond(res, 404, 40402, "opponent has no defense team");

    const result = warCombat(heroes, defenseTeams);
    recordWarAttack(season, deviceId, guildName, target, result.totalDamage);
    const player = findPlayerByDeviceId(deviceId);
    recordServerAudit("guildwar.attack", player?.playerId || deviceId, {
      deviceId,
      playerId: player?.playerId || "",
      guildName,
      targetGuild: target,
      totalDamage: result.totalDamage,
      victory: !!result.victory,
      requestId,
    });

    const newDailyAtk = getDailyAttackCount(season, deviceId);
    respondScopedWriteSuccess(res, scopeId, requestId, {
      damage: result.totalDamage,
      damagePct: result.damagePct,
      logs: result.logs,
      victory: result.victory,
      turns: result.turns,
      guildScore: season.scores[guildName] || 0,
      opponentScore: season.scores[target] || 0,
      remainingAttacks: Math.max(0, 2 - newDailyAtk),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/guildwar/ranking - guild ranking board
app.get("/api/guildwar/ranking", (_req, res) => {
  try {
    if (!isWarTime()) {
      return respond(res, 200, 0, "ok", {
        active: false,
        message: "Guild war is closed.",
        rankings: [],
      });
    }

    const season = ensureWarSeason();
    if (!season) return respond(res, 200, 0, "ok", { active: false, rankings: [] });

    const rankings = Object.entries(season.scores || {})
      .map(([name, score]) => ({
        guildName: name,
        score,
        members: (guilds.get(name)?.members || []).length,
      }))
      .sort((a, b) => b.score - a.score);

    const rankRewards = {
      1: { silver: 5000, heroSoul: 10, repPoints: 100 },
      2: { silver: 3000, heroSoul: 5, repPoints: 60 },
      3: { silver: 1500, heroSoul: 3, repPoints: 30 },
    };

    const ranked = rankings.map((row, index) => ({
      ...row,
      rank: index + 1,
      reward: rankRewards[index + 1] || null,
    }));

    respond(res, 200, 0, "ok", {
      active: true,
      season: season.key,
      rankings: ranked,
      startedAt: season.startedAt,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});
// 閭欢瀛樺偍锛堝凡鍦ㄩ《閮ㄥ垵濮嬪寲 + 鎸佷箙鍖栵級
// 邮件存储（已在顶部初始化 + 持久化）
// server mail helper
function serverSendMail(deviceId, mailData) {
  if (!mailStore.has(deviceId)) mailStore.set(deviceId, []);
  const mail = {
    id: createId("sysmail"),
    type: mailData.type || "notification",
    title: mailData.title || "",
    content: mailData.content || "",
    attachments: mailData.attachments || [],
    status: "unread",
    createdAt: now(),
    source: mailData.source || "system",
    sentBy: mailData.sentBy || "",
  };
  mailStore.get(deviceId).unshift(mail);
  if (mailStore.get(deviceId).length > 50) mailStore.get(deviceId).length = 50;
  return mail;
}
// GET /api/mail/list 鈥?鑾峰彇閭欢鍒楄〃
app.get("/api/mail/list", (req, res) => {
  try {
    const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
    const mails = mailStore.get(deviceId) || [];
    const cutoff = now() - 30 * 24 * 60 * 60 * 1000;
    const valid = mails.filter(m => m.createdAt > cutoff);
    if (valid.length !== mails.length) mailStore.set(deviceId, valid);
    respond(res, 200, 0, "ok", { mails: valid, unreadCount: valid.filter(m => m.status === "unread").length });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/mail/claim 鈥?棰嗗彇鍗曞皝閭欢
app.post("/api/mail/claim", (req, res) => {
  try {
    const { deviceId, mailId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!mailId) return respond(res, 400, 40001, "mailId required");
    const scopeId = `mail:claim:${deviceId}:${mailId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;
    const player = findPlayerByDeviceId(deviceId);
    if (player?.riskState === "restricted") {
      recordServerAudit("mail.claim.restricted", player.playerId, { deviceId, mailId });
      return respond(res, 403, 47004, "reward access restricted", {
        accepted: false,
        review: true,
        riskState: player.riskState,
      });
    }

    const mails = mailStore.get(deviceId) || [];
    const mail = mails.find(m => m.id === mailId);
    if (!mail) return respond(res, 404, 40401, "mail not found");
    if (mail.status === "claimed") return respond(res, 400, 40002, "already claimed");

    mail.status = "claimed";
    const attachments = (mail.type === "reward" && mail.attachments) ? mail.attachments : [];
    const claimedAt = now();
    mail.claimedAt = claimedAt;
    recordServerAudit("mail.claim", player?.playerId || deviceId, {
      deviceId,
      playerId: player?.playerId || "",
      mailId: mail.id,
      attachmentCount: attachments.length,
      claimedAt,
      source: mail.source || "",
      sentBy: mail.sentBy || "",
    });

    respondScopedWriteSuccess(res, scopeId, requestId, {
      mailId: mail.id,
      mailTitle: mail.title,
      attachments,
      claimedAt,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/mail/claim-all 鈥?涓€閿鍙?
app.post("/api/mail/claim-all", (req, res) => {
  try {
    const { deviceId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    const scopeId = `mail:claim_all:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;
    const player = findPlayerByDeviceId(deviceId);
    if (player?.riskState === "restricted") {
      recordServerAudit("mail.claim_all.restricted", player.playerId, { deviceId });
      return respond(res, 403, 47004, "reward access restricted", {
        accepted: false,
        review: true,
        riskState: player.riskState,
      });
    }

    const mails = mailStore.get(deviceId) || [];
    const allAttachments = [];
    let claimedCount = 0;

    for (const mail of mails) {
      if (mail.status === "claimed") continue;
      mail.status = "claimed";
      mail.claimedAt = now();
      claimedCount++;
      if (mail.type === "reward" && mail.attachments && mail.attachments.length) {
        for (const att of mail.attachments) {
          allAttachments.push(att);
        }
      }
    }

    // 鍚堝苟鍚岀被闄勪欢
    const merged = {};
    for (const att of allAttachments) {
      if (!merged[att.type]) {
        merged[att.type] = { type: att.type, name: att.name, amount: 0 };
      }
      merged[att.type].amount += att.amount;
    }
    const claimedAt = now();
    recordServerAudit("mail.claim_all", player?.playerId || deviceId, {
      deviceId,
      playerId: player?.playerId || "",
      claimedCount,
      attachmentTypes: Object.keys(merged),
      claimedAt,
    });

    respondScopedWriteSuccess(res, scopeId, requestId, {
      attachments: Object.values(merged),
      claimedCount,
      claimedAt,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 濂藉弸绯荤粺 ========================

// 濂藉弸瀛樺偍锛堝凡鍦ㄩ《閮ㄥ垵濮嬪寲 + 鎸佷箙鍖栵級

function getTodayKey() {
  const d = new Date();
  if (d.getHours() < 5) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function updateProfile(deviceId, info) {
  const existing = playerProfiles.get(deviceId) || {};
  playerProfiles.set(deviceId, {
    deviceId,
    playerName: info.playerName || existing.playerName || "",
    level: info.level || existing.level || 1,
    power: info.power || existing.power || 0,
    lastSeen: Date.now(),
  });
}

function getFriendProfile(deviceId) {
  const p = playerProfiles.get(deviceId);
  return p || { deviceId, playerName: "姊佸北濂芥眽", level: 1, power: 0, lastSeen: 0 };
}

// POST /api/friends/add 鈥?娣诲姞濂藉弸
app.post("/api/friends/add", (req, res) => {
  try {
    const { deviceId, playerName, level, power, friendId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!friendId) return respond(res, 400, 40001, "friendId required");
    if (deviceId === friendId) return respond(res, 400, 40001, "cannot add yourself");
    const scopeId = `friends:add:${deviceId}:${friendId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    // 鏇存柊鑷繁鐨?profile
    updateProfile(deviceId, { playerName, level, power });

    // 妫€鏌ュソ鍙嬫槸鍚﹀瓨鍦紙鑷冲皯瑕佹湁 profile 鎴栧凡娉ㄥ唽锛?
    const friendProfile = getFriendProfile(friendId);
    if (!playerProfiles.has(friendId) && !pvpDefenses.has(friendId)) {
      return respond(res, 404, 40401, "player not found");
    }
    if (!playerProfiles.has(friendId)) {
      updateProfile(friendId, friendProfile);
    }

    // 妫€鏌ユ槸鍚﹀凡鏄ソ鍙?
    const myFriends = friendsMap.get(deviceId) || [];
    if (myFriends.some(f => f.friendId === friendId)) {
      return respond(res, 409, 40901, "already friends");
    }

    // 妫€鏌ュソ鍙嬩笂闄?
    if (myFriends.length >= 50) {
      return respond(res, 400, 40002, "friends list full (max 50)");
    }

    // 妫€鏌ュ鏂圭殑濂藉弸涓婇檺
    const theirFriends = friendsMap.get(friendId) || [];
    if (theirFriends.length >= 50) {
      return respond(res, 400, 40003, "target friends list full");
    }

    // 鍙屽悜娣诲姞濂藉弸
    const now_ts = Date.now();
    const todayKey = getTodayKey();
    const giftKey = `${deviceId}_${friendId}`;
    const selfEntry = {
      friendId,
      playerName: friendProfile.playerName || "",
      level: friendProfile.level || 1,
      power: friendProfile.power || 0,
      addedAt: now_ts,
    };
    const selfProfile = getFriendProfile(deviceId);
    const theirEntry = {
      friendId: deviceId,
      playerName: selfProfile.playerName || playerName || "",
      level: selfProfile.level || level || 1,
      power: selfProfile.power || power || 0,
      addedAt: now_ts,
    };
    friendsMap.set(deviceId, [...myFriends, selfEntry]);
    friendsMap.set(friendId, [...theirFriends, theirEntry]);
    friendGifts.set(giftKey, todayKey);

    // 给被赠送方发邮件
    const sender = playerProfiles.get(deviceId);
    const senderName = sender?.playerName || "梁山好汉";
    serverSendMail(friendId, {
      type: "reward",
      title: "好友赠礼",
      content: `${senderName} 给你赠送了 5 点体力！`,
      attachments: [{ type: "stamina", name: "体力", amount: 5 }],
      source: "friends.add",
      sentBy: deviceId,
    });
    recordServerAudit("friends.add", deviceId, {
      deviceId,
      friendId,
      gifted: true,
      staminaAmount: 5,
    });

    persistAll();
    respondScopedWriteSuccess(res, scopeId, requestId, { gifted: true, staminaAmount: 5 });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/friends/remove — 删除好友
app.post("/api/friends/remove", (req, res) => {
  try {
    const { deviceId, friendId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!friendId) return respond(res, 400, 40001, "friendId required");
    const scopeId = `friends:remove:${deviceId}:${friendId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    let myFriends = friendsMap.get(deviceId) || [];
    friendsMap.set(deviceId, myFriends.filter(f => f.friendId !== friendId));

    let theirFriends = friendsMap.get(friendId) || [];
    friendsMap.set(friendId, theirFriends.filter(f => f.friendId !== deviceId));

    const giftKey = `${deviceId}_${friendId}`;
    friendGifts.delete(giftKey);
    recordServerAudit("friends.remove", deviceId, {
      deviceId,
      friendId,
    });

    persistAll();
    respondScopedWriteSuccess(res, scopeId, requestId, { removed: true });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/friends/search — 搜索玩家
app.get("/api/friends/search", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    const q = (req.query.q || "").trim();
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!q) return respond(res, 400, 40001, "search query required");

    const results = [];
    for (const [id, profile] of playerProfiles) {
      if (id === deviceId) continue;
      if (id === q || id.startsWith(q)) {
        results.push({ deviceId: id, ...profile });
      }
    }

    respond(res, 200, 0, "ok", { players: results.slice(0, 10) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

const CHAT_MSG_MAX_LEN = 50;       // 娑堟伅瀛楁暟闄愬埗
const CHAT_MSG_LIMIT = 50;         // 姣忎釜棰戦亾鏈€澶氫繚鐣欐秷鎭暟

// GET /api/chat/world 鈥?鏈€杩?50 鏉′笘鐣屾秷鎭?
app.get("/api/chat/world", (_req, res) => {
  try {
    respond(res, 200, 0, "ok", { messages: worldMessages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/chat/world 鈥?鍙戦€佷笘鐣屾秷鎭?
app.post("/api/chat/world", (req, res) => {
  try {
    const { deviceId, playerName, msg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!msg || typeof msg !== "string" || msg.trim().length === 0) {
      return respond(res, 400, 40001, "msg required");
    }
    if (msg.length > CHAT_MSG_MAX_LEN) {
      return respond(res, 400, 40002, `msg exceeded max length of ${CHAT_MSG_MAX_LEN}`);
    }
    if (!enforceWriteRateLimit(req, res, {
      scope: "chat.world",
      identity: deviceId,
      limit: 5,
    })) return;
    const scopeId = `chat:world:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    const message = {
      playerName: playerName || "姊佸北濂芥眽",
      msg: msg.trim(),
      time: now(),
      channel: "world",
    };

    worldMessages.push(message);
    if (worldMessages.length > CHAT_MSG_LIMIT) {
      worldMessages.splice(0, worldMessages.length - CHAT_MSG_LIMIT);
    }

    respondScopedWriteSuccess(res, scopeId, requestId, { messages: worldMessages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/chat/guild 鈥?鍏細娑堟伅
app.get("/api/chat/guild", (req, res) => {
  try {
    const guildName = req.query.guildName || "";
    if (!guildName) return respond(res, 400, 40001, "guildName required");

    const messages = guildMessages.get(guildName) || [];
    respond(res, 200, 0, "ok", { messages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/chat/guild 鈥?鍙戦€佸叕浼氭秷鎭?
app.post("/api/chat/guild", (req, res) => {
  try {
    const { deviceId, playerName, guildName, msg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName) return respond(res, 400, 40001, "guildName required");
    if (!msg || typeof msg !== "string" || msg.trim().length === 0) {
      return respond(res, 400, 40001, "msg required");
    }
    if (msg.length > CHAT_MSG_MAX_LEN) {
      return respond(res, 400, 40002, `msg exceeded max length of ${CHAT_MSG_MAX_LEN}`);
    }
    if (!enforceWriteRateLimit(req, res, {
      scope: "chat.guild",
      identity: `${guildName}:${deviceId}`,
      limit: 5,
    })) return;
    const scopeId = `chat:guild:${guildName}:${deviceId}`;
    const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
    if (replayed) return;

    const message = {
      playerName: playerName || "姊佸北濂芥眽",
      msg: msg.trim(),
      time: now(),
      channel: "guild",
    };

    if (!guildMessages.has(guildName)) {
      guildMessages.set(guildName, []);
    }
    const msgs = guildMessages.get(guildName);
    msgs.push(message);
    if (msgs.length > CHAT_MSG_LIMIT) {
      msgs.splice(0, msgs.length - CHAT_MSG_LIMIT);
    }

    respondScopedWriteSuccess(res, scopeId, requestId, { messages: msgs });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 涓栫晫Boss
// 涓栫晫Boss瀛樺偍锛堝凡鍦ㄩ《閮ㄥ垵濮嬪寲 + 鎸佷箙鍖栵級
app.get("/api/worldboss", (_req, res) => {
  respond(res, 200, 0, "ok", worldBossState);
});
app.post("/api/worldboss/attack", (req, res) => {
  const { deviceId, damage } = req.body || {};
  if (!deviceId) return respond(res, 400, 40001, "deviceId required");
  if (!damage) return respond(res, 400, 40001, "damage required");
  if (!enforceWriteRateLimit(req, res, {
    scope: "worldboss.attack",
    identity: deviceId,
    limit: 10,
  })) return;
  const scopeId = `worldboss:attack:${deviceId}`;
  const { requestId, replayed } = getScopedRequestState(req, res, scopeId, req.body || {});
  if (replayed) return;
  worldBossState.hp = Math.max(0, (worldBossState.hp || worldBossState.maxHp) - damage);
  worldBossState.damage[deviceId] = (worldBossState.damage[deviceId] || 0) + damage;
  const player = findPlayerByDeviceId(deviceId);
  recordServerAudit("worldboss.attack", player?.playerId || deviceId, {
    deviceId,
    playerId: player?.playerId || "",
    damage,
    totalDamage: worldBossState.damage[deviceId],
    remainingHp: worldBossState.hp,
    requestId,
  });
  persistAuxiliaryState();
  respondScopedWriteSuccess(res, scopeId, requestId, {
    remainingHp: worldBossState.hp,
    totalDamage: worldBossState.damage[deviceId],
  });
});

// ======================== 鍟嗕笟鍖?/ 鏀粯娌欑洅 ========================

// 404
app.use((_req, res) => {
  respond(res, 404, 40001, "not found");
});

// --- 鍚姩鏈嶅姟鍣?---
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Shuihu MVP API (Express) listening on http://localhost:${PORT}`);
});
