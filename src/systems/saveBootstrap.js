import { createInitialState, normalizeState } from "./state.js";
import { downloadSave } from "./network.js";
import { exportSave, importSave, loadFromLocal, parseSaveEnvelope, saveToLocal } from "./save.js";

const CLOUD_BOOT_TIMEOUT_MS = 1200;

function normalizeBootState(state, now = Date.now()) {
  return normalizeState({
    ...state,
    idle: {
      ...state?.idle,
      lastTickAt: state?.idle?.lastTickAt || now,
    },
  });
}

function withTimeout(promise, timeoutMs) {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      setTimeout(() => resolve(null), timeoutMs);
    }),
  ]);
}

export async function fetchCloudSaveEnvelope(options = {}) {
  const result = await withTimeout(downloadSave(), options.timeoutMs);
  return parseSaveEnvelope(result?.data);
}

export async function resolveStartupSave(options = {}) {
  const now = options.now ?? Date.now();
  const localSave = loadFromLocal();
  const localTimestamp = localSave?.timestamp || 0;
  const cloudSave = await fetchCloudSaveEnvelope({
    timeoutMs: options.cloudTimeoutMs ?? CLOUD_BOOT_TIMEOUT_MS,
  });

  let source = "fresh";
  let selected = localSave;

  if (cloudSave?.state && (!selected?.state || (cloudSave.timestamp || 0) > localTimestamp)) {
    selected = cloudSave;
    source = "cloud";
    saveToLocal(cloudSave.state, {
      timestamp: cloudSave.timestamp,
      version: cloudSave.version,
      source: "cloud",
    });
  } else if (localSave?.state) {
    source = "local";
  }

  const state = selected?.state
    ? normalizeBootState(selected.state, now)
    : createInitialState({ now });

  return {
    source,
    localSave,
    cloudSave,
    selectedSave: selected,
    state,
  };
}

export function applySaveToApp(app, state, options = {}) {
  const nextState = normalizeBootState(state, options.now);
  app.setState(nextState);
  saveToLocal(nextState, {
    timestamp: options.timestamp,
    version: options.version,
    source: options.source || "local",
  });
  if (options.source === "cloud") {
    app.cloudSynced = true;
    app.cloudSyncTime = options.syncedAt || Date.now();
  }
  return nextState;
}

export async function loadCloudSaveToApp(app, options = {}) {
  const cloudSave = await fetchCloudSaveEnvelope(options);
  if (!cloudSave?.state) return null;
  applySaveToApp(app, cloudSave.state, {
    timestamp: cloudSave.timestamp,
    version: cloudSave.version,
    source: "cloud",
  });
  return cloudSave;
}

export function importSaveToApp(app, jsonStr) {
  const imported = importSave(jsonStr);
  if (!imported?.state) return null;
  applySaveToApp(app, imported.state, {
    timestamp: imported.timestamp,
    version: imported.version,
    source: imported.source || "import",
  });
  return imported;
}

export function exportCurrentSave(state) {
  return exportSave(state);
}
