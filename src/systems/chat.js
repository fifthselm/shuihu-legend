export const MSG_MAX_LEN = 50;
export const WORLD_MSG_LIMIT = 50;

const BASE_URL = (typeof location !== "undefined" && location.origin) || "http://localhost:8787";

let worldCache = [];
let guildCache = {};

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

async function chatGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  return parseResponse(res);
}

async function chatPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function apiChatWorld() {
  const result = await chatGet("/api/chat/world");
  worldCache = result.data?.messages || result.messages || [];
  return worldCache;
}

export async function apiChatSendWorld(msg) {
  if (!msg || msg.trim().length === 0) throw new Error("消息不能为空");
  if (msg.length > MSG_MAX_LEN) throw new Error(`消息不能超过 ${MSG_MAX_LEN} 字`);

  const result = await chatPost("/api/chat/world", {
    deviceId: getDeviceId(),
    playerName: getPlayerName(),
    msg: msg.trim(),
  });
  const messages = result.data?.messages || result.messages || [];
  worldCache = messages;
  return messages;
}

export async function apiChatGuild(guildName) {
  if (!guildName) return [];
  const result = await chatGet(`/api/chat/guild?guildName=${encodeURIComponent(guildName)}`);
  const messages = result.data?.messages || result.messages || [];
  guildCache[guildName] = messages;
  return messages;
}

export async function apiChatSendGuild(guildName, msg) {
  if (!msg || msg.trim().length === 0) throw new Error("消息不能为空");
  if (msg.length > MSG_MAX_LEN) throw new Error(`消息不能超过 ${MSG_MAX_LEN} 字`);
  if (!guildName) throw new Error("请先加入公会");

  const result = await chatPost("/api/chat/guild", {
    deviceId: getDeviceId(),
    playerName: getPlayerName(),
    guildName,
    msg: msg.trim(),
  });
  const messages = result.data?.messages || result.messages || [];
  guildCache[guildName] = messages;
  return messages;
}

export function getCachedWorld() {
  return worldCache;
}

export function getCachedGuild(guildName) {
  return guildCache[guildName] || [];
}

export function clearChatCache() {
  worldCache = [];
  guildCache = {};
}
