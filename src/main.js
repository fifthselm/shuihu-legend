import { createGameApp } from "./ui.js";
import { createInitialState, normalizeState, updateStamina, getPlayerPower, upgradeHero } from "./systems/state.js";
import { tickBattle, generateEnemy, calculatePower } from "./systems/battle.js";
import { calculateIdleReward } from "./systems/idle.js";
import { saveToLocal, loadFromLocal, exportSave, importSave } from "./systems/save.js";
import { uploadSave, downloadSave, checkConnection } from "./systems/network.js";

// 加载 heroes.json 供招募池使用
fetch("./src/config/heroes.json").then(r => r.json()).then(data => {
  window.__HEROES_DATA__ = data.heroes || data;
  const hint = document.getElementById('load-hint');
  if (hint) hint.style.display = 'none';
}).catch((err) => {
  console.warn("Failed to load heroes.json. Please check your network connection. Some features may be unavailable.", err.message || err);
  const hint = document.getElementById('load-hint');
  if (hint) hint.style.display = 'none';
});

const root = document.querySelector("#app");
if (!root) {
  console.error("Fatal: #app not found");
  throw new Error("Fatal: #app not found");
}

// ?reset=1 清空所有存档数据
if (new URLSearchParams(location.search).has("reset")) {
  localStorage.clear();
  console.log("所有游戏数据已清空，刷新页面开始新游戏。");
}

const saved = loadFromLocal();
const now = Date.now();
const gameState = saved?.state; // 从存档信封中取出真实游戏数据
const initialState = gameState ? normalizeState({ ...gameState, idle: { ...gameState.idle, lastTickAt: gameState.idle?.lastTickAt || now } }) : createInitialState({ now });
const app = createGameApp(root, { state: initialState });

window.ShuihuGame = {
  ui: app, state: app.state,
  tickBattle, generateEnemy, calculatePower, calculateIdleReward, getPlayerPower,
  getState: () => app.state,
  setState: (ns) => { app.setState(ns); saveToLocal(app.state); },
  updateStamina: (s, n) => updateStamina(s || app.state, n),
  addBattleLog: (line) => app.addBattleLog(line),
  upgradeHero: (heroId) => { const ns = upgradeHero(app.state, heroId); if (ns) app.setState(ns); },
  saveToLocal: () => saveToLocal(app.state), loadFromLocal, exportSave, importSave,
  uploadSave: () => uploadSave(app.state), downloadSave, checkConnection,
};
