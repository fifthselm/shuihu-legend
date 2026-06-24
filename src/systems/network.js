import { buildCloudSnapshot, createSaveEnvelope, loadSave, markCloudSynced, parseSaveEnvelope, saveGame, saveToLocal } from "./save.js";
import { syncQueue } from "./syncQueue.js";
import { getAccount } from "./account.js";
import { DEFAULT_CLIENT_VERSION, DEFAULT_CONFIG_VERSION } from "../config/loader.js";

function defaultBaseUrl() {
  if (typeof location !== "undefined" && location?.origin) {
    return location.origin;
  }
  return "http://localhost:8787";
}

const DEFAULT_BASE_URL = defaultBaseUrl();
const LEADERBOARD_CACHE_KEY = "shuihu:leaderboardCache:v1";

function createId(prefix = "req") {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function getOnlineState() {
  if (typeof globalThis.navigator === "undefined") return true;
  return globalThis.navigator.onLine !== false;
}

function readJsonStorage(key, fallback = null) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_error) {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
    return true;
  } catch (_error) {
    return false;
  }
}

function isSaveQueueType(type) {
  return type === "save_game" || type === "cloud_save_sync";
}

function pickLocalStage(state) {
  return Number(
    state?.progress?.currentStageId
    ?? state?.progress?.highestStageCleared
    ?? state?.progress?.stageId
    ?? 0,
  ) || 0;
}

function pickLocalPower(state) {
  const team = Array.isArray(state?.team) ? state.team : [];
  return team.reduce((total, hero) => total + (Number(hero?.power) || 0), 0);
}

export function buildSaveSummary(state, extras = {}) {
  return {
    label: extras.label || "",
    stageId: pickLocalStage(state),
    highestStageCleared: Number(state?.progress?.highestStageCleared ?? 0) || 0,
    level: Number(state?.player?.level ?? state?.progress?.level ?? 0) || 0,
    power: Number(extras.power ?? pickLocalPower(state)) || 0,
    silver: Number(state?.resources?.silver ?? 0) || 0,
    heroCount: Array.isArray(state?.team) ? state.team.length : 0,
    updatedAt: Number(extras.updatedAt ?? Date.now()) || Date.now(),
    saveVersion: Number(extras.saveVersion ?? 0) || 0,
  };
}

function normalizeConflictPayload(data, localState) {
  if (!data?.conflict) return null;
  return {
    reason: data.conflict.reason || "save_conflict",
    serverSaveVersion: Number(data.serverSaveVersion ?? data.conflict.serverSaveVersion ?? 0) || 0,
    nextSyncAfter: Number(data.nextSyncAfter ?? 0) || 0,
    localSummary: buildSaveSummary(localState, {
      label: "local",
      updatedAt: Date.now(),
    }),
    serverSummary: {
      ...(data.conflict.serverSummary || {}),
      label: "server",
    },
  };
}

export class NetworkClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || DEFAULT_BASE_URL;
    this.token = options.token || "";
    this.clientVersion = options.clientVersion || DEFAULT_CLIENT_VERSION;
    this.configVersion = options.configVersion || DEFAULT_CONFIG_VERSION;
    this.queue = options.queue || syncQueue;
    this.fetchImpl = options.fetchImpl || globalThis.fetch?.bind(globalThis);
    this.timeoutMs = options.timeoutMs || 5000;
    this.maxRetries = options.maxRetries || 2;
  }

  setToken(token) {
    this.token = token || "";
  }

  async ensureGuestSession() {
    if (this.token) {
      return this.token;
    }

    const save = await loadSave();
    if (save.meta?.authToken) {
      this.setToken(save.meta.authToken);
      return this.token;
    }

    const session = await this.guestLogin(save.meta?.deviceId);
    return session.token;
  }

  /**
   * 带超时控制的 fetch 封装
   */
  async _fetchWithTimeout(url, options = {}) {
    if (!this.fetchImpl) {
      throw new Error("fetch is unavailable in this runtime");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 带重试和超时的请求
   */
  async requestWithRetry(path, reqOptions = {}) {
    let lastError;
    const retries = reqOptions.retries !== undefined ? reqOptions.retries : this.maxRetries;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const result = await this.request(path, reqOptions);
        return result;
      } catch (error) {
        lastError = error;
        if (error.response?.code === 40101 && attempt < retries) {
          this.setToken("");
          const save = await loadSave();
          await saveGame({
            ...save,
            meta: {
              ...save.meta,
              authToken: "",
            },
          }, {
            enqueue: false,
            keepVersion: true,
          });
          await this.ensureGuestSession();
          continue;
        }
        if (attempt < retries) {
          // 短暂等待后重试
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  }

  async request(path, options = {}) {
    if (!this.fetchImpl) {
      throw new Error("fetch is unavailable in this runtime");
    }

    const save = await loadSave();
    const requestId = options.requestId || createId();
    const headers = {
      "Content-Type": "application/json",
      "X-Client-Version": this.clientVersion,
      "X-Config-Version": this.configVersion,
      "X-Device-Id": save.meta.deviceId,
      "X-Request-Id": requestId,
      ...options.headers,
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const response = await this._fetchWithTimeout(`${this.baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    const payload = await response.json().catch(() => ({
      code: response.ok ? 0 : response.status,
      message: response.statusText,
      data: null,
    }));

    if (!response.ok || payload.code !== 0) {
      const error = new Error(payload.message || "request_failed");
      error.response = payload;
      throw error;
    }

    return payload;
  }

  async guestLogin(deviceId) {
    const body = deviceId ? { deviceId } : { deviceId: (await loadSave()).meta.deviceId };
    const result = await this.request("/api/auth/guest", {
      method: "POST",
      body,
    });
    this.setToken(result.data.token);
    const save = await loadSave();
    await saveGame({
      ...save,
      meta: {
        ...save.meta,
        playerId: result.data.playerId || save.meta.playerId,
        guestId: result.data.guestId || save.meta.guestId,
        deviceId: body.deviceId || save.meta.deviceId,
        authToken: result.data.token || "",
      },
    }, {
      enqueue: false,
      keepVersion: true,
    });
    return result.data;
  }

  async fetchManifest() {
    const result = await this.requestWithRetry("/api/config/manifest");
    return result.data;
  }

  async fetchLatestSave() {
    await this.ensureGuestSession();
    const result = await this.requestWithRetry("/api/save/latest");
    return result.data;
  }

  async syncCloudSave(options = {}) {
    if (!getOnlineState()) {
      const save = await loadSave();
      return this.queue.enqueue("cloud_save_sync", buildCloudSnapshot(save), {
        baseSaveVersion: save.meta.saveVersion,
      });
    }

    const save = await loadSave();
    await this.ensureGuestSession();
    const outgoingSaveVersion = Number(options.forceSaveVersion ?? save.meta.saveVersion ?? 1) || 1;
    const body = {
      opId: createId("save"),
      saveVersion: outgoingSaveVersion,
      clientSaveTime: save.meta.clientTime,
      snapshot: buildCloudSnapshot(save),
      queue: this.queue.list(),
      integrityHash: save.meta.integrityHash,
    };

    const result = await this.requestWithRetry("/api/save/sync", {
      method: "POST",
      body,
    });

    await markCloudSynced(result.data);
    this.queue.clear();
    return result.data;
  }

  async submitLeaderboard(candidate) {
    const save = await loadSave();
    await this.ensureGuestSession();
    const body = {
      opId: candidate.opId || createId("rank"),
      leaderboardId: candidate.leaderboardId,
      score: candidate.score,
      stageId: candidate.stageId || save.profile.stageId,
      teamHash: candidate.teamHash,
      battleSeed: candidate.battleSeed,
      proof: candidate.proof || {},
      configVersion: this.configVersion,
    };

    if (!getOnlineState()) {
      return this.queue.enqueue("leaderboard_submit", body, {
        baseSaveVersion: save.meta.saveVersion,
      });
    }

    const result = await this.requestWithRetry("/api/leaderboard/submit", {
      method: "POST",
      body,
    });
    return result.data;
  }

  async fetchShopProducts() {
    const result = await this.requestWithRetry("/api/shop/products", {
      method: "GET",
      retries: 1,
    });
    return result.data;
  }

  async createPayOrder({ productId, provider = "sandbox", quantity = 1, requestId = "", returnUrl = "" } = {}) {
    await this.ensureGuestSession();
    const result = await this.requestWithRetry("/api/pay/order/create", {
      method: "POST",
      body: { productId, provider, quantity, returnUrl },
      requestId: requestId || createId("pay"),
      retries: 1,
    });
    return result.data;
  }

  async queryPayOrder(orderId) {
    await this.ensureGuestSession();
    const encoded = encodeURIComponent(orderId);
    try {
      const result = await this.requestWithRetry(`/api/pay/order/${encoded}`, {
        method: "GET",
        retries: 1,
      });
      return result.data;
    } catch (error) {
      if (error.response?.code !== 40001 && error.response?.code !== 40401) throw error;
      const fallback = await this.requestWithRetry(`/api/pay/order/query?orderId=${encoded}`, {
        method: "GET",
        retries: 1,
      });
      return fallback.data;
    }
  }

  async reconcilePayOrder(orderId) {
    await this.ensureGuestSession();
    const encoded = encodeURIComponent(orderId);
    const body = { orderId };
    const candidates = [
      ["/api/pay/order/reconcile", body],
      [`/api/pay/order/${encoded}/reconcile`, {}],
      ["/api/pay/order/resend", body],
    ];
    let lastError;
    for (const [path, payload] of candidates) {
      try {
        const result = await this.requestWithRetry(path, {
          method: "POST",
          body: payload,
          retries: 1,
        });
        return result.data;
      } catch (error) {
        lastError = error;
        if (error.response?.code !== 40001 && error.response?.code !== 40401) throw error;
      }
    }
    throw lastError;
  }

  async recoverPayOrders(requestId = "") {
    await this.ensureGuestSession();
    const result = await this.requestWithRetry("/api/pay/orders/recover", {
      method: "POST",
      body: {},
      requestId: requestId || createId("pay_recover"),
      retries: 1,
    });
    return result.data;
  }

  async fetchPlayerEntitlements() {
    await this.ensureGuestSession();
    const result = await this.requestWithRetry("/api/player/entitlements", {
      method: "GET",
      retries: 1,
    });
    return result.data;
  }

  async flushQueue() {
    if (!getOnlineState()) {
      return { flushed: 0, remaining: this.queue.list().length, offline: true };
    }

    const items = this.queue.list();
    let flushed = 0;

    for (const item of items) {
      try {
        if (item.type === "leaderboard_submit") {
          await this.request("/api/leaderboard/submit", {
            method: "POST",
            body: item.payload,
            requestId: item.opId,
          });
        } else if (isSaveQueueType(item.type)) {
          const latestSave = await loadSave();
          await this.request("/api/save/sync", {
            method: "POST",
            body: {
              opId: item.opId,
              saveVersion: latestSave.meta?.saveVersion || item.baseSaveVersion || 1,
              clientSaveTime: latestSave.meta?.clientTime || item.clientTime,
              snapshot: buildCloudSnapshot(latestSave),
              queue: [],
              integrityHash: latestSave.meta?.integrityHash || item.payloadHash,
            },
            requestId: item.opId,
          });
        } else {
          await this.request("/api/save/sync", {
            method: "POST",
            body: {
              opId: item.opId,
              saveVersion: item.baseSaveVersion,
              clientSaveTime: item.clientTime,
              snapshot: item.payload,
              queue: [item],
              integrityHash: item.payloadHash,
            },
            requestId: item.opId,
          });
        }
        this.queue.remove(item.opId);
        flushed += 1;
      } catch (error) {
        this.queue.markFailed(item.opId, error.message);
      }
    }

    return { flushed, remaining: this.queue.list().length, offline: false };
  }

  async recoverAfterReconnect() {
    if (!getOnlineState()) {
      return { flushed: 0, remaining: this.queue.list().length, offline: true, recoveredOrders: 0 };
    }

    const queueResult = await this.flushQueue();
    let recoveredOrders = 0;
    try {
      const recoverResult = await this.recoverPayOrders(createId("pay_recover"));
      recoveredOrders = Number(recoverResult?.recoveredCount || 0);
    } catch (_error) {
      recoveredOrders = 0;
    }
    return {
      ...queueResult,
      recoveredOrders,
      online: true,
    };
  }
}

export const networkClient = new NetworkClient();

export function loadCachedRankings() {
  const cached = readJsonStorage(LEADERBOARD_CACHE_KEY, null);
  if (!cached || !Array.isArray(cached.items)) return null;
  return {
    items: cached.items,
    updatedAt: Number(cached.updatedAt) || 0,
    source: cached.source || "cache",
    stale: true,
    offline: false,
    error: "",
  };
}

function saveCachedRankings(items = [], source = "server") {
  const payload = {
    items: Array.isArray(items) ? items : [],
    updatedAt: Date.now(),
    source,
  };
  writeJsonStorage(LEADERBOARD_CACHE_KEY, payload);
  return payload;
}

// --- 独立导出函数 ---

/**
 * 上传存档到服务器
 */
export async function uploadSave(state, options = {}) {
  try {
    saveToLocal(state, { source: "manual_upload" });
    const result = await networkClient.syncCloudSave({
      forceSaveVersion: options.forceSaveVersion,
    });
    return {
      code: 0,
      message: "ok",
      data: result,
      _meta: {
        saveTime: Date.now(),
        saveSize: JSON.stringify(state).length,
        serverTime: result?.serverTime || result?.serverSaveVersion || null,
        forced: !!options.forceSaveVersion,
      },
    };
  } catch (error) {
    console.error("[network] uploadSave failed:", error.message);
    return {
      code: error.response?.code || 50000,
      message: error.message || "upload_failed",
      data: error.response?.data || null,
      conflict: normalizeConflictPayload(error.response?.data, state),
      error,
    };
  }
}

/**
 * 从服务器下载存档
 */
export async function downloadSave() {
  const account = getAccount();
  try {
    const latest = await networkClient.fetchLatestSave();
    const envelope = parseSaveEnvelope(latest?.latest?.snapshot?.envelope)
      || parseSaveEnvelope(
        latest?.latest?.snapshot?.gameState
          ? createSaveEnvelope(latest.latest.snapshot.gameState, {
              timestamp: latest.latest.clientSaveTime || latest.latest.serverSaveTime || Date.now(),
              version: latest.serverSaveVersion || latest.latest.saveVersion || 1,
              source: "cloud",
            })
          : null,
      );

    if (!envelope) {
      const legacyResult = await networkClient.requestWithRetry(`/api/save?deviceId=${encodeURIComponent(account.deviceId)}`, {
        method: "GET",
      }).catch(() => null);
      if (!legacyResult?.data) {
        return null;
      }
      return legacyResult;
    }

    return {
      code: 0,
      message: "ok",
      serverTime: latest?.latest?.serverSaveTime || Date.now(),
      data: envelope,
    };
  } catch (error) {
    console.error("[network] downloadSave failed:", error.message);
    return null;
  }
}

export async function getSaveHistory() {
  const account = getAccount();
  try {
    const result = await networkClient.requestWithRetry("/api/save/history?deviceId=" + encodeURIComponent(account.deviceId), {
      method: "GET",
    });
    return result?.data?.history || [];
  } catch { return []; }
}

/**
 * 上传排行榜分数
 */
export async function uploadScore(score) {
  try {
    const result = await networkClient.requestWithRetry("/api/leaderboard", {
      method: "POST",
      body: { score, timestamp: Date.now() },
    });
    return result;
  } catch (error) {
    console.error("[network] uploadScore failed:", error.message);
    return null;
  }
}

/**
 * 获取排行榜
 */
export async function getRankings() {
  try {
    const result = await networkClient.requestWithRetry("/api/leaderboard", {
      method: "GET",
    });
    const list = Array.isArray(result?.data) ? result.data : (result?.data?.rankings || result?.data?.list || []);
    const cache = saveCachedRankings(list, "server");
    return {
      code: 0,
      message: "ok",
      data: {
        items: list,
        updatedAt: cache.updatedAt,
        source: "server",
        stale: false,
        offline: false,
        error: "",
      },
    };
  } catch (error) {
    console.error("[network] getRankings failed:", error.message);
    const cached = loadCachedRankings();
    if (cached) {
      return {
        code: 0,
        message: "cached",
        data: {
          ...cached,
          source: "cache",
          stale: true,
          offline: !getOnlineState(),
          error: error.message || "leaderboard_unavailable",
        },
      };
    }
    return {
      code: error.response?.code || 50000,
      message: error.message || "leaderboard_unavailable",
      data: {
        items: [],
        updatedAt: 0,
        source: "empty",
        stale: true,
        offline: !getOnlineState(),
        error: error.message || "leaderboard_unavailable",
      },
    };
  }
}

/**
 * 检测网络连通性
 */
export async function checkConnection() {
  try {
    const result = await networkClient.requestWithRetry("/api/health", {
      method: "GET",
      retries: 0,
    });
    return !!(result && result.code === 0);
  } catch (error) {
    return false;
  }
}

// --- 暴露到 window.ShuihuGame ---
if (typeof globalThis !== "undefined" && typeof globalThis.window !== "undefined") {
  globalThis.window.ShuihuGame = globalThis.window.ShuihuGame || {};
  Object.assign(globalThis.window.ShuihuGame, {
    uploadSave,
    downloadSave,
    checkConnection,
  });
}
