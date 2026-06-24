import { createGameApp } from "./ui.js";
import { loadConfig, loadManifest, getManifestVersionInfo } from "./config/loader.js";
import { createInitialState, updateStamina, getPlayerPower, upgradeHero } from "./systems/state.js";
import { tickBattle, generateEnemy, calculatePower } from "./systems/battle.js";
import { calculateIdleReward } from "./systems/idle.js";
import { saveToLocal, loadFromLocal, exportSave, importSave } from "./systems/save.js";
import { resolveStartupSave } from "./systems/saveBootstrap.js";
import { networkClient, uploadSave, downloadSave, checkConnection } from "./systems/network.js";
import { initNetworkStatus } from "./systems/networkStatus.js";

const MANIFEST_STATUS_STORAGE_KEY = "shuihu_manifest_status_v1";

function getGameRoot() {
  if (typeof window === "undefined") return {};
  window.ShuihuGame = window.ShuihuGame || {};
  return window.ShuihuGame;
}

function hideLoadHint() {
  const hint = document.getElementById("load-hint");
  if (hint) hint.style.display = "none";
}

function parseVersionWeight(input) {
  return String(input || "")
    .split(/[^0-9a-zA-Z]+/)
    .filter(Boolean)
    .map((part) => {
      const asNumber = Number(part);
      return Number.isFinite(asNumber) ? asNumber : part.toLowerCase();
    });
}

function compareVersionWeight(a, b) {
  const left = parseVersionWeight(a);
  const right = parseVersionWeight(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index];
    const r = right[index];
    if (l === undefined && r === undefined) return 0;
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (typeof l === "number" && typeof r === "number") {
      if (l !== r) return l > r ? 1 : -1;
      continue;
    }
    const lText = String(l);
    const rText = String(r);
    if (lText !== rText) return lText > rText ? 1 : -1;
  }
  return 0;
}

function readStoredManifestStatus() {
  try {
    return JSON.parse(localStorage.getItem(MANIFEST_STATUS_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

function persistManifestStatus(snapshot) {
  try {
    localStorage.setItem(MANIFEST_STATUS_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore local persistence failure
  }
}

function buildConfigStatusNotice(manifest, versionInfo) {
  const current = {
    configVersion: versionInfo.configVersion || "",
    generatedAt: Number(manifest?.generatedAt) || 0,
    generatedAtIso: manifest?.generatedAtIso || "",
  };
  const previous = readStoredManifestStatus();
  persistManifestStatus(current);
  if (!previous?.configVersion) return null;
  if (previous.configVersion === current.configVersion && Number(previous.generatedAt || 0) === current.generatedAt) {
    return null;
  }

  const generatedAtRolledBack = Number(previous.generatedAt || 0) > 0 && current.generatedAt > 0 && current.generatedAt < Number(previous.generatedAt || 0);
  const versionRolledBack = compareVersionWeight(current.configVersion, previous.configVersion) < 0;
  if (generatedAtRolledBack || versionRolledBack) {
    return {
      type: "warning",
      title: "活动配置已回退",
      message: `当前配置已从 ${previous.configVersion} 切回 ${current.configVersion}。若活动入口或奖励条件有变化，请刷新活动页后按最新规则参与。`,
      action: "dismiss-config-status",
    };
  }
  return {
    type: "info",
    title: "活动配置已更新",
    message: `当前配置已从 ${previous.configVersion} 切换到 ${current.configVersion}。活动开放状态、奖励条件和掉落加成可能已经刷新。`,
    action: "dismiss-config-status",
  };
}

async function primeRuntimeConfig() {
  const gameRoot = getGameRoot();

  try {
    const manifest = await loadManifest();
    const versionInfo = getManifestVersionInfo(manifest);
    const heroesConfig = await loadConfig("heroes");
    const configStatusNotice = buildConfigStatusNotice(manifest, versionInfo);

    gameRoot.manifest = manifest;
    gameRoot.configManifest = manifest;
    gameRoot.clientVersion = versionInfo.clientVersion;
    gameRoot.configVersion = versionInfo.configVersion;
    gameRoot.configStatusNotice = configStatusNotice;
    gameRoot.config = {
      ...(gameRoot.config || {}),
      heroes: heroesConfig,
    };

    networkClient.clientVersion = versionInfo.clientVersion;
    networkClient.configVersion = versionInfo.configVersion;
    window.__HEROES_DATA__ = heroesConfig.heroes || heroesConfig;
  } catch (err) {
    console.warn("Failed to load config manifest/heroes. Some features may be unavailable.", err.message || err);
  } finally {
    hideLoadHint();
  }
}

const root = document.querySelector("#app");
if (!root) {
  console.error("Fatal: #app not found");
  throw new Error("Fatal: #app not found");
}

if (new URLSearchParams(location.search).has("reset")) {
  localStorage.clear();
  console.log("All game save data has been cleared. Refresh to start a new run.");
}

function bindGameApi(app, startup = null) {
  const gameRoot = getGameRoot();
  Object.assign(gameRoot, {
    ui: app,
    state: app.state,
    startupSave: startup,
    tickBattle,
    generateEnemy,
    calculatePower,
    calculateIdleReward,
    getPlayerPower,
    getState: () => app.state,
    setState: (ns) => { app.setState(ns); saveToLocal(app.state); },
    updateStamina: (s, n) => updateStamina(s || app.state, n),
    addBattleLog: (line) => app.addBattleLog(line),
    upgradeHero: (heroId) => { const ns = upgradeHero(app.state, heroId); if (ns) app.setState(ns); },
    saveToLocal: () => saveToLocal(app.state),
    loadFromLocal,
    exportSave,
    importSave,
    uploadSave: () => uploadSave(app.state),
    downloadSave,
    checkConnection,
  });
}

function pickStartupTab() {
  if (typeof window === "undefined") return "";
  const hash = String(window.location.hash || "").replace(/^#/, "").trim().toLowerCase();
  if (hash) return hash;
  if (new URLSearchParams(window.location.search).has("payReturn")) {
    return "shop";
  }
  return "";
}

async function boot() {
  await primeRuntimeConfig();
  const startup = await resolveStartupSave({ now: Date.now() });
  const app = createGameApp(root, { state: startup.state });
  const startupTab = pickStartupTab();
  if (startupTab) {
    app.activeTab = startupTab;
  }
  app.startupSave = startup;
  bindGameApi(app, startup);
  initNetworkStatus().catch(() => {});
}

boot().catch((error) => {
  console.error("Failed to bootstrap save chain:", error);
  const app = createGameApp(root, { state: createInitialState({ now: Date.now() }) });
  bindGameApi(app);
  initNetworkStatus().catch(() => {});
});
