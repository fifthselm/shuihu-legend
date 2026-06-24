export const FRIENDS_MAX = 50;
export const GIFT_STAMINA = 5;
export const GIFT_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const GIFT_DAILY_RESET_HOUR = 5;

const FRIENDS_STORAGE_KEY = "shuihu_friends_v1";
const BASE_URL = (typeof location !== "undefined" && location.origin) || "http://localhost:8787";

export function getLocalFriends() {
  try {
    return JSON.parse(localStorage.getItem(FRIENDS_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveLocalFriends(friends) {
  localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(friends));
}

export function getTodayKey() {
  const d = new Date();
  if (d.getHours() < GIFT_DAILY_RESET_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

function getPlayerData() {
  try {
    const raw = localStorage.getItem("shuihu_save_v1");
    if (!raw) return { level: 1, name: "梁山新客", power: 0 };
    const save = JSON.parse(raw);
    const state = save.state || save;
    const profile = state.playerSnapshot?.profile || state.player || {};
    return {
      level: profile.level || 1,
      name: getPlayerName(),
      power: state.operationSummary?.power || profile.power || 0,
    };
  } catch {
    return { level: 1, name: "梁山新客", power: 0 };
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

async function friendPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

async function friendGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  return parseResponse(res);
}

export async function apiFriendSearch(searchTerm) {
  const deviceId = getDeviceId();
  return friendGet(`/api/friends/search?deviceId=${encodeURIComponent(deviceId)}&q=${encodeURIComponent(searchTerm)}`);
}

export async function apiFriendAdd(friendId) {
  const deviceId = getDeviceId();
  const playerData = getPlayerData();
  return friendPost("/api/friends/add", {
    deviceId,
    playerName: playerData.name,
    level: playerData.level,
    power: playerData.power,
    friendId,
  });
}

export async function apiFriendList() {
  const deviceId = getDeviceId();
  const result = await friendGet(`/api/friends/list?deviceId=${encodeURIComponent(deviceId)}`);
  const list = result.data?.friends || result.data || [];
  if (Array.isArray(list)) saveLocalFriends(list);
  return result;
}

export async function apiFriendGift(friendId) {
  const deviceId = getDeviceId();
  return friendPost("/api/friends/gift", { deviceId, friendId });
}

export async function apiFriendRemove(friendId) {
  const deviceId = getDeviceId();
  return friendPost("/api/friends/remove", { deviceId, friendId });
}

export async function apiFriendDefense(friendId) {
  return friendGet(`/api/pvp/defense?deviceId=${encodeURIComponent(friendId)}`);
}

export function getGiftRecords() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_friend_gifts_v1") || "{}");
  } catch {
    return {};
  }
}

export function canGiftToday(friendId) {
  const records = getGiftRecords();
  const myId = getDeviceId();
  const key = `${myId}_${friendId}`;
  if (!records[key]) return true;
  return records[key] !== getTodayKey();
}

export function markGifted(friendId) {
  const records = getGiftRecords();
  const myId = getDeviceId();
  const key = `${myId}_${friendId}`;
  records[key] = getTodayKey();
  localStorage.setItem("shuihu_friend_gifts_v1", JSON.stringify(records));
}

export function calcPower(playerData) {
  if (!playerData) return 0;
  if (playerData.power) return playerData.power;
  if (playerData.heroes && Array.isArray(playerData.heroes)) {
    return playerData.heroes.reduce((sum, h) => (
      sum + (Number(h.atk) || 0) * 3 + (Number(h.hp) || 0) * 1.5 + (Number(h.level) || 1) * 10
    ), 0);
  }
  return (playerData.level || 1) * 50;
}

export function formatOnlineStatus(playerData) {
  if (!playerData) return { text: "离线", cls: "offline" };
  const now = Date.now();
  const lastSeen = playerData.lastSeen || playerData.updatedAt || 0;
  const diffMin = (now - lastSeen) / 60000;
  if (diffMin < 5) return { text: "在线", cls: "online" };
  if (diffMin < 60) return { text: `${Math.floor(diffMin)}分钟前`, cls: "away" };
  if (diffMin < 1440) return { text: `${Math.floor(diffMin / 60)}小时前`, cls: "away" };
  return { text: `${Math.floor(diffMin / 1440)}天前`, cls: "offline" };
}
