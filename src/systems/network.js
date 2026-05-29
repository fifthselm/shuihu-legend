import { buildCloudSnapshot, loadSave, markCloudSynced } from "./save.js";
import { syncQueue } from "./syncQueue.js";
import { getAccount } from "./account.js";

const DEFAULT_BASE_URL = "http://localhost:8787";
const DEFAULT_CLIENT_VERSION = "1.5.6";
const DEFAULT_CONFIG_VERSION = "v1.7.0";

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
    return result.data;
  }

  async fetchManifest() {
    const result = await this.request("/api/config/manifest");
    return result.data;
  }

  async fetchLatestSave() {
    const result = await this.request("/api/save/latest");
    return result.data;
  }

  async syncCloudSave() {
    if (!getOnlineState()) {
      const save = await loadSave();
      return this.queue.enqueue("cloud_save_sync", buildCloudSnapshot(save), {
        baseSaveVersion: save.meta.saveVersion,
      });
    }

    const save = await loadSave();
    const body = {
      opId: createId("save"),
      saveVersion: save.meta.saveVersion,
      clientSaveTime: save.meta.clientTime,
      snapshot: buildCloudSnapshot(save),
      queue: this.queue.list(),
      integrityHash: save.meta.integrityHash,
    };

    const result = await this.request("/api/save/sync", {
      method: "POST",
      body,
    });

    await markCloudSynced(result.data);
    this.queue.clear();
    return result.data;
  }

  async submitLeaderboard(candidate) {
    const save = await loadSave();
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

    const result = await this.request("/api/leaderboard/submit", {
      method: "POST",
      body,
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
}

export const networkClient = new NetworkClient();

// --- 独立导出函数 ---

/**
 * 上传存档到服务器
 */
export async function uploadSave(state) {
  const account = getAccount();
  try {
    const payload = {
      state,
      timestamp: Date.now(),
      version: 1,
      deviceId: account.deviceId,
      guestId: account.guestId,
      playerName: account.playerName,
      saveSize: JSON.stringify(state).length
    };
    const result = await networkClient.requestWithRetry("/api/save", {
      method: "POST",
      body: payload,
    });
    return { ...result, _meta: { saveTime: Date.now(), saveSize: payload.saveSize, serverTime: result?.serverTime } };
  } catch (error) {
    console.error("[network] uploadSave failed:", error.message);
    return null;
  }
}

/**
 * 从服务器下载存档
 */
export async function downloadSave() {
  const account = getAccount();
  try {
    const result = await networkClient.requestWithRetry("/api/save?deviceId=" + encodeURIComponent(account.deviceId), {
      method: "GET",
    });
    return result;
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
    return result;
  } catch (error) {
    console.error("[network] getRankings failed:", error.message);
    return null;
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

