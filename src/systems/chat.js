// 水浒好汉传 V1.5.6 — 聊天系统
// 世界频道 + 公会频道

// === 常量 ===
export const MSG_MAX_LEN = 50;
export const WORLD_MSG_LIMIT = 50;

const BASE_URL = (typeof location !== "undefined" && location.origin) || "http://localhost:8787";

// === 客户端本地缓存 ===
let worldCache = [];
let guildCache = {}; // guildName → msg[]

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

async function chatGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
  return data;
}

async function chatPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
  return data;
}

// === API ===

/** 获取世界频道消息 */
export async function apiChatWorld() {
  try {
    const result = await chatGet("/api/chat/world");
    worldCache = result.data?.messages || result.messages || [];
    return worldCache;
  } catch {
    return worldCache;
  }
}

/** 发送世界频道消息 */
export async function apiChatSendWorld(msg) {
  if (!msg || msg.trim().length === 0) throw new Error("消息不能为空");
  if (msg.length > MSG_MAX_LEN) throw new Error(`消息不能超过${MSG_MAX_LEN}字`);

  const deviceId = getDeviceId();
  const playerName = getPlayerName();
  const result = await chatPost("/api/chat/world", { deviceId, playerName, msg: msg.trim() });
  const messages = result.data?.messages || result.messages || [];
  worldCache = messages;
  return messages;
}

/** 获取公会频道消息 */
export async function apiChatGuild(guildName) {
  if (!guildName) return [];
  try {
    const result = await chatGet(`/api/chat/guild?guildName=${encodeURIComponent(guildName)}`);
    const messages = result.data?.messages || result.messages || [];
    guildCache[guildName] = messages;
    return messages;
  } catch {
    return guildCache[guildName] || [];
  }
}

/** 发送公会频道消息 */
export async function apiChatSendGuild(guildName, msg) {
  if (!msg || msg.trim().length === 0) throw new Error("消息不能为空");
  if (msg.length > MSG_MAX_LEN) throw new Error(`消息不能超过${MSG_MAX_LEN}字`);
  if (!guildName) throw new Error("请先加入公会");

  const deviceId = getDeviceId();
  const playerName = getPlayerName();
  const result = await chatPost("/api/chat/guild", { deviceId, playerName, guildName, msg: msg.trim() });
  const messages = result.data?.messages || result.messages || [];
  guildCache[guildName] = messages;
  return messages;
}

/** 本地缓存 */
export function getCachedWorld() { return worldCache; }
export function getCachedGuild(guildName) { return guildCache[guildName] || []; }
export function clearChatCache() { worldCache = []; guildCache = {}; }
