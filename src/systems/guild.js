// 水浒好汉传 V1.5.6 — 公会系统
// 创建/加入公会、贡献值、公会等级、公会Boss

// === 常量 ===
export const GUILD_NAME_MIN = 4;
export const GUILD_NAME_MAX = 8;
export const GUILD_MAX_MEMBERS = 30;

// 贡献值规则
export const CONTRIBUTION = {
  BATTLE: 1,        // 战斗+1
  UPGRADE: 2,       // 升级+2
  DONATE_PER_1000: 1, // 捐赠银两每1000=1
};

// 公会等级阈值
export const LEVEL_THRESHOLDS = [
  0,     // Lv0 (unused)
  0,     // Lv1 初始
  5000,  // Lv2
  20000, // Lv3
];

// 升级全员奖励
export const LEVEL_UP_REWARDS = {
  2: { silver: 1000, grain: 200 },
  3: { silver: 3000, grain: 500 },
};

// Boss 配置
export const BOSS_CONFIG = {
  BASE_HP: 10000,
  HP_PER_LEVEL: 5000,
  WEEKLY_RESET_DAY: 1, // 周一（周一=1, 周日=7）
};

// Boss 击败奖励
export const BOSS_KILL_REWARDS = {
  silver: 2000,
  grain: 400,
  heroSoul: 5,
};

// === 客户端存储 ===
const GUILD_STORAGE_KEY = "shuihu_guild_v1";

/** 获取本地公会状态 */
export function getLocalGuild() {
  try {
    return JSON.parse(localStorage.getItem(GUILD_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

/** 保存本地公会状态 */
export function saveLocalGuild(data) {
  localStorage.setItem(GUILD_STORAGE_KEY, JSON.stringify(data));
}

/** 清除本地公会状态 */
export function clearLocalGuild() {
  localStorage.removeItem(GUILD_STORAGE_KEY);
}

// === 纯函数：计算 ==========================================

/** 根据总贡献计算公会等级 */
export function calcGuildLevel(totalContribution) {
  let level = 1;
  for (let i = 2; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalContribution >= LEVEL_THRESHOLDS[i]) level = i;
  }
  return level;
}

/** 计算当前等级到下一级需要多少贡献 */
export function calcNextLevelProgress(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  const nextLevel = level + 1;
  if (nextLevel >= LEVEL_THRESHOLDS.length) return { current: totalContribution, required: totalContribution, pct: 100 };
  const required = LEVEL_THRESHOLDS[nextLevel];
  const current = totalContribution;
  const prev = LEVEL_THRESHOLDS[level];
  const pct = Math.min(100, Math.round(((current - prev) / (required - prev)) * 100));
  return { current, required, pct };
}

/** 根据总贡献和成员数计算Boss HP */
export function calcBossHP(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  return BOSS_CONFIG.BASE_HP + (level - 1) * BOSS_CONFIG.HP_PER_LEVEL;
}

/** 获取当前周编号（周一为起始） */
export function getCurrentWeekKey() {
  const now = new Date();
  const day = now.getDay() || 7; // 周日=7
  // 以周一起始计算
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

/** 捐赠收益计算 */
export function calcDonateContribution(silverAmount) {
  return Math.floor(silverAmount / 1000);
}

// === 网络 API（与 server/index.cjs 对应） ===

const BASE_URL = (typeof location !== "undefined" && location.origin) || "http://localhost:8787";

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

async function guildPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
  return data;
}

async function guildGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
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

// === 公会战（GDD Ch14：攻城掠地模式MVP） ===

/** 检查当前是否在公会战时间内（周六12:00 - 周日20:00） */
export function isWarActive() {
  const now = new Date();
  const day = now.getDay(); // 0=周日, 6=周六
  const hour = now.getHours();
  if (day === 6 && hour >= 12) return true; // 周六12:00起
  if (day === 0 && hour < 20) return true;  // 周日20:00前
  return false;
}

/** 获取本方公会战况（基于本地state和服务器数据） */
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

/** 执行攻击（实际战斗由服务端计算，此函数发送请求） */
export function attackGuild(targetGuild, heroes) {
  const deviceId = getDeviceId();
  const playerName = getPlayerName();
  return guildPost("/api/guildwar/attack", { deviceId, playerName, targetGuild, heroes });
}

/** 获取公会战状态 */
export async function apiGuildWarStatus() {
  const deviceId = getDeviceId();
  return guildGet(`/api/guildwar/status?deviceId=${encodeURIComponent(deviceId)}`);
}

/** 获取公会战排名 */
export async function apiGuildWarRanking() {
  const deviceId = getDeviceId();
  return guildGet(`/api/guildwar/ranking?deviceId=${encodeURIComponent(deviceId)}`);
}
