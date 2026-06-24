import { syncQueue } from "./syncQueue.js";
import { getAccount } from "./account.js";

const STORAGE_PREFIX = "shuihu:save:";
const LOCAL_SAVE_KEY = "shuihu_save_v1";
const DEFAULT_SYNC_SOURCE = "local";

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
    .map((k) => `"${k}":${stableStringify(value[k])}`)
    .join(",")}}`;
}

function safeLocalStorageSet(key, value) {
  try {
    globalThis.localStorage?.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch (_error) {
    return false;
  }
}

function safeLocalStorageGet(key) {
  try {
    const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : undefined;
  } catch (_error) {
    return undefined;
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function checksum(obj) {
  try {
    const str = stableStringify(obj);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return hash.toString(36);
  } catch (_error) {
    return "0";
  }
}

function normalizeSyncMeta(raw) {
  if (!isObject(raw)) return {};
  return {
    playerId: raw.playerId || raw.nickname || "",
    guestId: raw.guestId || raw.playerId || "",
    deviceId: raw.deviceId || raw.playerId || "",
    playerName: raw.playerName || raw.nickname || "",
    authToken: raw.authToken || raw.token || "",
    saveVersion: raw.saveVersion ?? raw.version ?? 1,
    lastSyncAt: raw.lastSyncAt ?? raw.syncedAt ?? 0,
    serverTimeAtLastSync: raw.serverTimeAtLastSync ?? raw.syncedAt ?? 0,
    integrityHash: raw.integrityHash || "",
  };
}

function getSyncMeta(account) {
  if (!account || typeof account !== "object") return {};
  return normalizeSyncMeta({
    playerId: account.getPlayerId?.(),
    guestId: account.getGuestId?.(),
    deviceId: account.getDeviceId?.(),
    playerName: account.getPlayerName?.(),
    authToken: account.getAuthToken?.(),
    lastSyncAt: account.lastSyncAt,
    serverTimeAtLastSync: account.serverTimeAtLastSync,
  });
}

function deriveProfileFromState(state) {
  if (!isObject(state)) return {};
  return {
    stageId: state.progress?.stageId ?? state.stage ?? 1,
    level: Number(state.progress?.level ?? state.level ?? 1),
    power: Number(state.progress?.power ?? state.power ?? 0),
    name: state.meta?.playerName ?? state.playerName ?? "",
  };
}

function deriveInventoryFromState(state) {
  if (!isObject(state)) return {};
  return {
    gold: state.inventory?.gold ?? state.gold ?? 0,
    gems: state.inventory?.gems ?? state.gems ?? 0,
    heroShards: state.inventory?.heroShards ?? state.heroShards ?? {},
    equipment: state.inventory?.equipment ?? state.equipment ?? [],
    items: state.inventory?.items ?? state.items ?? [],
  };
}

function deriveProgressFromState(state, source = DEFAULT_SYNC_SOURCE) {
  if (!isObject(state)) return {};
  return {
    stageId: state.progress?.stageId ?? state.stage ?? 1,
    level: Number(state.progress?.level ?? state.level ?? 1),
    power: Number(state.progress?.power ?? state.power ?? 0),
    source,
  };
}

// --- Single save chain: localStorage only ---

let _autoSaveTimer = null;

export function createSaveEnvelope(state, overrides = {}) {
  return {
    state,
    timestamp: overrides.timestamp ?? Date.now(),
    version: overrides.version ?? 1,
    source: overrides.source || DEFAULT_SYNC_SOURCE,
    sync: normalizeSyncMeta(overrides.sync),
  };
}

export function parseSaveEnvelope(raw) {
  if (!isObject(raw) || !isObject(raw.state)) {
    return null;
  }
  return createSaveEnvelope(raw.state, {
    timestamp: raw.timestamp,
    version: raw.version,
    source: raw.source,
    sync: raw.sync,
  });
}

export function saveToLocal(state, overrides = {}) {
  try {
    const previousEnvelope = loadFromLocal();
    const data = createSaveEnvelope(state, {
      ...overrides,
      sync: {
        ...previousEnvelope?.sync,
        ...overrides.sync,
      },
    });
    safeLocalStorageSet(LOCAL_SAVE_KEY, data);
    return data;
  } catch (error) {
    console.error("[save] saveToLocal failed:", error.message);
    return null;
  }
}

export function loadFromLocal() {
  try {
    return parseSaveEnvelope(safeLocalStorageGet(LOCAL_SAVE_KEY));
  } catch (error) {
    console.error("[save] loadFromLocal failed:", error.message);
    return null;
  }
}

// --- Compatibility bridge: localStorage-backed IndexedDB API ---

export async function loadSave() {
  const envelope = loadFromLocal();
  if (!envelope?.state) {
    return { meta: {}, profile: {}, inventory: {}, progress: {}, gameState: null };
  }
  const meta = {
    playerId: envelope.sync?.playerId || "",
    guestId: envelope.sync?.guestId || "",
    deviceId: envelope.sync?.deviceId || "",
    playerName: envelope.sync?.playerName || "",
    authToken: envelope.sync?.authToken || "",
    saveVersion: envelope.sync?.saveVersion ?? envelope.version ?? 1,
    configVersion: "v1.7.0",
    configVersionAtSave: "v1.7.0",
    clientTime: envelope.timestamp || now(),
    serverTimeAtLastSync: envelope.sync?.serverTimeAtLastSync ?? 0,
    lastSyncAt: envelope.sync?.lastSyncAt ?? 0,
    integrityHash: envelope.sync?.integrityHash || checksum(envelope.state),
    signature: envelope.source || DEFAULT_SYNC_SOURCE,
  };
  return {
    meta,
    profile: deriveProfileFromState(envelope.state),
    inventory: deriveInventoryFromState(envelope.state),
    progress: deriveProgressFromState(envelope.state, envelope.source),
    gameState: envelope.state,
  };
}

export async function saveGame(nextSave, options = {}) {
  if (!nextSave?.gameState && !isObject(nextSave)) {
    console.warn("[save] saveGame called without gameState, skipping");
    return null;
  }
  const state = nextSave.gameState || nextSave;
  const meta = nextSave.meta || {};

  const data = saveToLocal(state, {
    timestamp: meta.clientTime ?? now(),
    version: meta.saveVersion ?? 1,
    source: meta.signature || DEFAULT_SYNC_SOURCE,
    sync: {
      playerId: meta.playerId,
      guestId: meta.guestId,
      deviceId: meta.deviceId,
      playerName: meta.playerName,
      authToken: meta.authToken,
      saveVersion: meta.saveVersion,
      lastSyncAt: meta.lastSyncAt,
      serverTimeAtLastSync: meta.serverTimeAtLastSync,
      integrityHash: meta.integrityHash,
    },
  });

  if (!options.immediate && options.enqueue !== false) {
    syncQueue.enqueue?.("save_game", data, { priority: "low" });
  }

  return data;
}

export async function markCloudSynced(serverMeta = {}) {
  const envelope = loadFromLocal();
  if (!envelope?.state) return null;

  return saveToLocal(envelope.state, {
    source: "cloud",
    sync: normalizeSyncMeta({
      ...envelope.sync,
      lastSyncAt: now(),
      serverTimeAtLastSync: serverMeta.serverTime || now(),
      playerId: serverMeta.playerId || envelope.sync?.playerId,
      deviceId: serverMeta.deviceId || envelope.sync?.deviceId,
      authToken: serverMeta.authToken || envelope.sync?.authToken,
      saveVersion: serverMeta.saveVersion ?? envelope.version ?? 1,
      integrityHash: serverMeta.integrityHash || envelope.sync?.integrityHash,
    }),
  });
}

export function buildCloudSnapshot(save) {
  const envelope = save?.gameState
    ? createSaveEnvelope(save.gameState, {
        timestamp: save.meta?.clientTime,
        version: save.meta?.saveVersion,
        source: "cloud",
        sync: {
          playerId: save.meta?.playerId,
          guestId: save.meta?.guestId,
          deviceId: save.meta?.deviceId,
          playerName: save.meta?.playerName,
          saveVersion: save.meta?.saveVersion,
          lastSyncAt: save.meta?.lastSyncAt,
          serverTimeAtLastSync: save.meta?.serverTimeAtLastSync,
          integrityHash: save.meta?.integrityHash,
        },
      })
    : null;

  return {
    saveVersion: save.meta?.saveVersion ?? 1,
    clientSaveTime: save.meta?.clientTime ?? now(),
    envelope,
    gameState: save.gameState || null,
    playerSnapshot: {
      profile: save.profile || deriveProfileFromState(save.gameState),
      inventory: save.inventory || deriveInventoryFromState(save.gameState),
      progress: save.progress || deriveProgressFromState(save.gameState),
    },
    operationSummary: {
      pendingQueueCount: syncQueue.list?.().length ?? 0,
      latestStageId: save.profile?.stageId ?? 1,
      level: save.profile?.level ?? 1,
      power: save.profile?.power ?? 0,
    },
    integrityHash: save.meta?.integrityHash,
  };
}

export async function clearLocalSave() {
  try {
    globalThis.localStorage?.removeItem(LOCAL_SAVE_KEY);
  } catch (_error) {
    // Ignore cleanup errors
  }
  try {
    globalThis.localStorage?.removeItem(`${STORAGE_PREFIX}meta`);
    globalThis.localStorage?.removeItem(`${STORAGE_PREFIX}profile`);
    globalThis.localStorage?.removeItem(`${STORAGE_PREFIX}inventory`);
    globalThis.localStorage?.removeItem(`${STORAGE_PREFIX}progress`);
  } catch (_error) {
    // Clean up legacy keys if they exist
  }
  syncQueue.clear();
}

export function exportSave(state = null) {
  try {
    const data = state ? createSaveEnvelope(state) : loadFromLocal();
    if (!data) return null;
    return JSON.stringify(data, null, 2);
  } catch (error) {
    console.error("[save] exportSave failed:", error.message);
    return null;
  }
}

export function importSave(jsonStr) {
  try {
    const data = parseSaveEnvelope(JSON.parse(jsonStr));
    if (!data) {
      throw new Error("Invalid save data: missing state");
    }
    saveToLocal(data.state, {
      timestamp: data.timestamp,
      version: data.version,
      source: data.source || "import",
      sync: data.sync,
    });
    return data;
  } catch (error) {
    console.error("[save] importSave failed:", error.message);
    return null;
  }
}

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

// --- Debounced save ---

let _saveTimer = null;

export function debouncedSave(state, delay = 5000) {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    saveToLocal(state);
    _saveTimer = null;
  }, delay);
}

export function flushSave(state) {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  saveToLocal(state);
}

// --- Expose to window.ShuihuGame ---
if (typeof globalThis !== "undefined" && typeof globalThis.window !== "undefined") {
  globalThis.window.ShuihuGame = globalThis.window.ShuihuGame || {};
  Object.assign(globalThis.window.ShuihuGame, {
    saveToLocal,
    loadFromLocal,
    exportSave,
    importSave,
  });
}
