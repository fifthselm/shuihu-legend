import { syncQueue } from "./syncQueue.js";

const DB_NAME = "shuihu_save_db";
const DB_VERSION = 1;
const STORE_NAME = "save_parts";
const STORAGE_PREFIX = "shuihu:save:";
const SAVE_PARTS = ["meta", "profile", "inventory", "progress"];

function now() {
  return Date.now();
}

function createId(prefix) {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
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

function checksum(value) {
  const text = stableStringify(value);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 33) ^ text.charCodeAt(i);
  }
  return `djb2_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function defaultSave() {
  const clientTime = now();
  const deviceId = createId("d");
  return {
    meta: {
      playerId: createId("guest"),
      guestId: createId("guest"),
      deviceId,
      saveVersion: 1,
      configVersion: "v1.7.0",
      configVersionAtSave: "v1.7.0",
      clientTime,
      serverTimeAtLastSync: 0,
      lastSyncAt: 0,
      integrityHash: "",
      signature: "local_mock",
    },
    profile: {
      level: 1,
      stageId: "stage_001",
      silver: 0,
      jade: 0,
      power: 0,
    },
    inventory: {
      heroes: [],
      equipment: [],
      pets: [],
      bonds: [],
      titles: [],
    },
    progress: {
      tasks: {},
      activities: {},
      lastOfflineAt: clientTime,
      pendingQueueCount: 0,
    },
  };
}

function openDb() {
  if (!globalThis.indexedDB) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function idbGet(key) {
  const db = await openDb();
  if (!db) return undefined;

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  if (!db) return false;

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

function lsGet(key) {
  try {
    const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : undefined;
  } catch (_error) {
    return undefined;
  }
}

function lsSet(key, value) {
  try {
    globalThis.localStorage?.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch (_error) {
    return false;
  }
}

async function readPart(part) {
  const indexedValue = await idbGet(part);
  if (indexedValue !== undefined) return indexedValue;
  return lsGet(part);
}

async function writePart(part, value) {
  const ok = await idbSet(part, value);
  if (!ok) {
    lsSet(part, value);
  }
}

export async function loadSave() {
  const loaded = {};
  await Promise.all(
    SAVE_PARTS.map(async (part) => {
      loaded[part] = await readPart(part);
    }),
  );

  if (!loaded.meta) {
    const fresh = defaultSave();
    await saveGame(fresh, { immediate: true, enqueue: false });
    return fresh;
  }

  return {
    ...defaultSave(),
    ...loaded,
    progress: {
      ...defaultSave().progress,
      ...loaded.progress,
      pendingQueueCount: syncQueue.list().length,
    },
  };
}

export async function saveGame(nextSave, options = {}) {
  const current = await loadExistingOrDefault();
  const merged = {
    ...current,
    ...nextSave,
    meta: {
      ...current.meta,
      ...nextSave.meta,
      saveVersion: options.keepVersion
        ? nextSave.meta?.saveVersion || current.meta.saveVersion
        : (nextSave.meta?.saveVersion || current.meta.saveVersion) + 1,
      clientTime: now(),
    },
    progress: {
      ...current.progress,
      ...nextSave.progress,
      pendingQueueCount: syncQueue.list().length,
    },
  };

  merged.meta.integrityHash = checksum({
    profile: merged.profile,
    inventory: merged.inventory,
    progress: merged.progress,
  });

  await Promise.all(SAVE_PARTS.map((part) => writePart(part, merged[part])));

  if (options.enqueue !== false) {
    syncQueue.enqueue("save_local_update", {
      saveVersion: merged.meta.saveVersion,
      integrityHash: merged.meta.integrityHash,
    }, {
      baseSaveVersion: current.meta.saveVersion,
    });
  }

  return merged;
}

async function loadExistingOrDefault() {
  const loaded = {};
  await Promise.all(
    SAVE_PARTS.map(async (part) => {
      loaded[part] = await readPart(part);
    }),
  );
  return loaded.meta ? { ...defaultSave(), ...loaded } : defaultSave();
}

export async function savePart(part, value, options = {}) {
  if (!SAVE_PARTS.includes(part) || part === "meta") {
    throw new Error(`Unsupported save part: ${part}`);
  }
  const current = await loadSave();
  return saveGame({ ...current, [part]: value }, options);
}

export async function markCloudSynced(serverMeta = {}) {
  const current = await loadSave();
  return saveGame({
    ...current,
    meta: {
      ...current.meta,
      serverTimeAtLastSync: serverMeta.serverTime || now(),
      lastSyncAt: now(),
      saveVersion: serverMeta.serverSaveVersion || current.meta.saveVersion,
    },
  }, {
    enqueue: false,
    keepVersion: true,
  });
}

export function buildCloudSnapshot(save) {
  return {
    saveVersion: save.meta.saveVersion,
    clientSaveTime: save.meta.clientTime,
    playerSnapshot: {
      profile: save.profile,
      inventory: save.inventory,
      progress: save.progress,
    },
    operationSummary: {
      pendingQueueCount: syncQueue.list().length,
      latestStageId: save.profile.stageId,
      level: save.profile.level,
      power: save.profile.power,
    },
    integrityHash: save.meta.integrityHash,
  };
}

export async function clearLocalSave() {
  await Promise.all(SAVE_PARTS.map((part) => writePart(part, undefined)));
  SAVE_PARTS.forEach((part) => {
    try {
      globalThis.localStorage?.removeItem(`${STORAGE_PREFIX}${part}`);
    } catch (_error) {
      // Ignore storage cleanup errors; the next save will overwrite stale data.
    }
  });
  syncQueue.clear();
}

// --- Simple localStorage save/load (MVP 轻量存档) ---

const LOCAL_SAVE_KEY = "shuihu_save_v1";
let _autoSaveTimer = null;

/**
 * 将完整 state 存入 localStorage
 */
export function saveToLocal(state) {
  try {
    const data = {
      state,
      timestamp: Date.now(),
      version: 1,
    };
    globalThis.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("[save] saveToLocal failed:", error.message);
    return false;
  }
}

/**
 * 从 localStorage 读取存档
 */
export function loadFromLocal() {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.error("[save] loadFromLocal failed:", error.message);
    return null;
  }
}

/**
 * 导出存档为 JSON 字符串（用于手动备份）
 */
export function exportSave() {
  try {
    const data = loadFromLocal();
    if (!data) return null;
    return JSON.stringify(data, null, 2);
  } catch (error) {
    console.error("[save] exportSave failed:", error.message);
    return null;
  }
}

/**
 * 从 JSON 字符串导入存档
 */
export function importSave(jsonStr) {
  try {
    const data = JSON.parse(jsonStr);
    if (!data || !data.state) {
      throw new Error("Invalid save data: missing state");
    }
    saveToLocal(data.state);
    return data;
  } catch (error) {
    console.error("[save] importSave failed:", error.message);
    return null;
  }
}

/**
 * 通知 state 变更，触发 2 秒 debounce 自动存档
 */
export function notifyStateChange(state) {
  if (_autoSaveTimer) {
    clearTimeout(_autoSaveTimer);
  }
  _autoSaveTimer = setTimeout(() => {
    try {
      saveToLocal(state);
    } catch (error) {
      console.error("[save] autoSave failed:", error.message);
    }
    _autoSaveTimer = null;
  }, 2000);
}

// --- Debounced save（防抖存档）---

let _saveTimer = null;

/**
 * 防抖存档：5秒内多次调用只写一次，避免 IndexedDB 事务冲突
 */
export function debouncedSave(state, delay = 5000) {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    saveToLocal(state);
    _saveTimer = null;
  }, delay);
}

/**
 * 立即存档：清除防抖定时器并立即写入，用于关键节点
 */
export function flushSave(state) {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  saveToLocal(state);
}

// --- 暴露到 window.ShuihuGame ---
if (typeof globalThis !== "undefined" && typeof globalThis.window !== "undefined") {
  globalThis.window.ShuihuGame = globalThis.window.ShuihuGame || {};
  Object.assign(globalThis.window.ShuihuGame, {
    saveToLocal,
    loadFromLocal,
    exportSave,
    importSave,
  });
}

