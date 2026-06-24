const DEFAULT_QUEUE_KEY = "shuihu:syncQueue:v1";
const DEFAULT_MAX_ITEMS = 100;

function now() {
  return Date.now();
}

function createId(prefix = "op") {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}_${now()}_${Math.random().toString(16).slice(2)}`;
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(",")}}`;
}

function fallbackHash(payload) {
  const text = stableStringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function safeStorage() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const testKey = "__shuihu_storage_test__";
    storage.setItem(testKey, "1");
    storage.removeItem(testKey);
    return storage;
  } catch (_error) {
    return null;
  }
}

export class SyncQueue {
  constructor(options = {}) {
    this.key = options.key || DEFAULT_QUEUE_KEY;
    this.maxItems = options.maxItems || DEFAULT_MAX_ITEMS;
    this.storage = options.storage || safeStorage();
    this.memoryQueue = [];
  }

  list() {
    if (!this.storage) {
      return [...this.memoryQueue];
    }

    try {
      const raw = this.storage.getItem(this.key);
      return raw ? JSON.parse(raw) : [];
    } catch (_error) {
      return [];
    }
  }

  save(items) {
    const trimmed = items
      .slice()
      .sort((a, b) => a.clientTime - b.clientTime)
      .slice(-this.maxItems);

    if (!this.storage) {
      this.memoryQueue = trimmed;
      return trimmed;
    }

    this.storage.setItem(this.key, JSON.stringify(trimmed));
    return trimmed;
  }

  enqueue(type, payload = {}, options = {}) {
    const item = {
      opId: options.opId || createId("op"),
      type,
      clientTime: options.clientTime || now(),
      baseSaveVersion: options.baseSaveVersion || 0,
      payloadHash: options.payloadHash || fallbackHash(payload),
      payload,
      retryCount: options.retryCount || 0,
    };

    this.save([...this.list(), item]);
    return item;
  }

  remove(opId) {
    const next = this.list().filter((item) => item.opId !== opId);
    this.save(next);
    return next;
  }

  markFailed(opId, errorMessage) {
    const next = this.list().map((item) => {
      if (item.opId !== opId) return item;
      return {
        ...item,
        retryCount: item.retryCount + 1,
        lastError: errorMessage || "sync_failed",
        lastTriedAt: now(),
      };
    });
    this.save(next);
    return next.find((item) => item.opId === opId) || null;
  }

  clear() {
    this.save([]);
  }

  isFull() {
    return this.list().length >= this.maxItems;
  }
}

export const syncQueue = new SyncQueue();

// --- 独立导出函数 ---

function defaultServer() {
  if (typeof location !== "undefined" && location?.origin) {
    return location.origin;
  }
  return "http://localhost:8787";
}

const DEFAULT_SERVER = defaultServer();

/**
 * 将操作加入离线同步队列
 */
export function enqueue(action) {
  try {
    return syncQueue.enqueue("action", action);
  } catch (error) {
    console.error("[syncQueue] enqueue failed:", error.message);
    return null;
  }
}

/**
 * 尝试将队列中的操作发送到服务器
 * @param {string} baseUrl - 服务器地址，默认 http://localhost:8787
 */
export async function flush(baseUrl) {
  const items = syncQueue.list();
  if (items.length === 0) {
    return { flushed: 0, remaining: 0, message: "queue_empty" };
  }

  const serverUrl = baseUrl || DEFAULT_SERVER;
  let flushed = 0;

  for (const item of items) {
    try {
      const response = await fetch(`${serverUrl}/api/save/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opId: item.opId,
          saveVersion: item.baseSaveVersion || 0,
          clientSaveTime: item.clientTime,
          snapshot: item.payload,
          queue: [item],
          integrityHash: item.payloadHash || "",
        }),
      });

      if (response.ok) {
        syncQueue.remove(item.opId);
        flushed += 1;
      } else {
        syncQueue.markFailed(item.opId, `HTTP ${response.status}`);
      }
    } catch (error) {
      syncQueue.markFailed(item.opId, error.message);
    }
  }

  return {
    flushed,
    remaining: syncQueue.list().length,
    message: flushed > 0 ? "partial_sync" : "sync_failed",
  };
}

/**
 * 获取当前队列长度
 */
export function getQueueLength() {
  try {
    return syncQueue.list().length;
  } catch (error) {
    return 0;
  }
}
