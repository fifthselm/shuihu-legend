export const GUILD_NAME_MIN = 4;
export const GUILD_NAME_MAX = 8;
export const GUILD_MAX_MEMBERS = 30;

export const CONTRIBUTION = {
  BATTLE: 1,
  UPGRADE: 2,
  DONATE_PER_1000: 1,
};

export const LEVEL_THRESHOLDS = [
  0,
  0,
  5000,
  20000,
];

export const LEVEL_UP_REWARDS = {
  2: { silver: 1000, grain: 200 },
  3: { silver: 3000, grain: 500 },
};

export const BOSS_CONFIG = {
  BASE_HP: 10000,
  HP_PER_LEVEL: 5000,
  WEEKLY_RESET_DAY: 1,
};

export const BOSS_KILL_REWARDS = {
  silver: 2000,
  grain: 400,
  heroSoul: 5,
};

const GUILD_STORAGE_KEY = "shuihu_guild_v1";
const BASE_URL = (typeof location !== "undefined" && location.origin) || "http://localhost:8787";

export function getLocalGuild() {
  try {
    return JSON.parse(localStorage.getItem(GUILD_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

export function saveLocalGuild(data) {
  localStorage.setItem(GUILD_STORAGE_KEY, JSON.stringify(data));
}

export function clearLocalGuild() {
  localStorage.removeItem(GUILD_STORAGE_KEY);
}

export function calcGuildLevel(totalContribution) {
  let level = 1;
  for (let i = 2; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (totalContribution >= LEVEL_THRESHOLDS[i]) level = i;
  }
  return level;
}

export function calcNextLevelProgress(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  const nextLevel = level + 1;
  if (nextLevel >= LEVEL_THRESHOLDS.length) {
    return { current: totalContribution, required: totalContribution, pct: 100 };
  }
  const required = LEVEL_THRESHOLDS[nextLevel];
  const prev = LEVEL_THRESHOLDS[level];
  const pct = Math.min(100, Math.round(((totalContribution - prev) / (required - prev)) * 100));
  return { current: totalContribution, required, pct };
}

export function calcBossHP(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  return BOSS_CONFIG.BASE_HP + (level - 1) * BOSS_CONFIG.HP_PER_LEVEL;
}

export function getCurrentWeekKey() {
  const now = new Date();
  const day = now.getDay() || 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

export function calcDonateContribution(silverAmount) {
  return Math.floor(silverAmount / 1000);
}

function getDeviceId() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_account_v1") || "{}").deviceId || "guest";
  } catch {
    return "guest";
  }
}

function getPlayerName() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_account_v1") || "{}").playerName || "梁山新客";
  } catch {
    return "梁山新客";
  }
}

async function parseResponse(res) {
  const data = await res.json().catch(() => ({ code: res.status, message: res.statusText, data: null }));
  if (!res.ok || (data.code !== undefined && data.code !== 0)) {
    const error = new Error(data.message || "请求失败");
    error.response = data;
    throw error;
  }
  return data;
}

async function guildPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await parseResponse(res);
  if (data?.data?.name) saveLocalGuild(data.data);
  return data;
}

async function guildGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  const data = await parseResponse(res);
  if (data?.data?.name) saveLocalGuild(data.data);
  return data;
}

export async function apiGuildCreate(name) {
  const deviceId = getDeviceId();
  return guildPost("/api/guild/create", { deviceId, playerName: getPlayerName(), guildName: name });
}

export async function apiGuildJoin(guildName) {
  const deviceId = getDeviceId();
  return guildPost("/api/guild/join", { deviceId, playerName: getPlayerName(), guildName });
}

export async function apiGuildDonate(amount) {
  const deviceId = getDeviceId();
  return guildPost("/api/guild/donate", { deviceId, amount, contribution: Math.floor(amount / 1000) });
}

export async function apiGuildInfo() {
  const deviceId = getDeviceId();
  return guildGet(`/api/guild/info?deviceId=${encodeURIComponent(deviceId)}`);
}

export async function apiGuildBossAttack(atk) {
  const deviceId = getDeviceId();
  return guildPost("/api/guild/boss/attack", { deviceId, dmg: atk });
}

export async function apiGuildKick(targetDeviceId) {
  const deviceId = getDeviceId();
  return guildPost("/api/guild/kick", { deviceId, targetDeviceId });
}

export function isWarActive() {
  const now = new Date();
  const day = now.getDay();
  const hour = now.getHours();
  if (day === 6 && hour >= 12) return true;
  if (day === 0 && hour < 20) return true;
  return false;
}

export function getWarStatus(state) {
  const gw = state.guildWar || {};
  return {
    season: gw.season || 0,
    contribution: gw.contribution || 0,
    totalDamage: gw.totalDamage || 0,
    dailyAttacks: gw.dailyAttacks || 0,
    rewards: gw.rewards || [],
    active: isWarActive(),
  };
}

export function attackGuild(targetGuild, heroes) {
  const deviceId = getDeviceId();
  const playerName = getPlayerName();
  return guildPost("/api/guildwar/attack", { deviceId, playerName, targetGuild, heroes });
}

export async function apiGuildWarStatus() {
  const deviceId = getDeviceId();
  return guildGet(`/api/guildwar/status?deviceId=${encodeURIComponent(deviceId)}`);
}

export async function apiGuildWarRanking() {
  const deviceId = getDeviceId();
  return guildGet(`/api/guildwar/ranking?deviceId=${encodeURIComponent(deviceId)}`);
}
