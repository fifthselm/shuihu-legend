// 水浒好汉传 V1.5.6 — 好友系统
// 通过 deviceId 搜索添加好友、好友列表、好友赠送、好友助战

// === 常量 ===
export const FRIENDS_MAX = 50;
export const GIFT_STAMINA = 5;           // 每次赠送体力+5
export const GIFT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 每人每天1次
export const GIFT_DAILY_RESET_HOUR = 5;  // 凌晨5点重置

// === 客户端存储 ===
const FRIENDS_STORAGE_KEY = "shuihu_friends_v1";

/** 获取本地好友缓存 */
export function getLocalFriends() {
  try {
    return JSON.parse(localStorage.getItem(FRIENDS_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

/** 保存本地好友缓存 */
export function saveLocalFriends(friends) {
  localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(friends));
}

/** 获取今日日期键（用于每日重置） */
export function getTodayKey() {
  const d = new Date();
  // 凌晨5点重置：如果当前时间 < 5点，算作昨天
  if (d.getHours() < GIFT_DAILY_RESET_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

async function friendPost(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
  return data;
}

async function friendGet(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json();
  if (!res.ok || (data.code !== undefined && data.code !== 0)) throw new Error(data.message || "请求失败");
  return data;
}

// === API 函数 ===

/** 搜索玩家（通过 deviceId 前缀匹配） */
export async function apiFriendSearch(searchTerm) {
  const deviceId = getDeviceId();
  return friendGet(`/api/friends/search?deviceId=${encodeURIComponent(deviceId)}&q=${encodeURIComponent(searchTerm)}`);
}

/** 添加好友 */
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

/** 获取好友列表 */
export async function apiFriendList() {
  const deviceId = getDeviceId();
  return friendGet(`/api/friends/list?deviceId=${encodeURIComponent(deviceId)}`);
}

/** 赠送体力 */
export async function apiFriendGift(friendId) {
  const deviceId = getDeviceId();
  return friendPost("/api/friends/gift", { deviceId, friendId });
}

/** 删除好友 */
export async function apiFriendRemove(friendId) {
  const deviceId = getDeviceId();
  return friendPost("/api/friends/remove", { deviceId, friendId });
}

/** 获取好友防守阵容（用于助战） */
export async function apiFriendDefense(friendId) {
  return friendGet(`/api/pvp/defense?deviceId=${encodeURIComponent(friendId)}`);
}

// === 本地缓存管理 ===

/** 获取赠送记录（支付记录，每天重置） */
export function getGiftRecords() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_friend_gifts_v1") || "{}");
  } catch {
    return {};
  }
}

/** 是否已在今天赠送过 */
export function canGiftToday(friendId) {
  const records = getGiftRecords();
  const myId = getDeviceId();
  const key = `${myId}_${friendId}`;
  if (!records[key]) return true;
  return records[key] !== getTodayKey();
}

/** 记录今日已赠送 */
export function markGifted(friendId) {
  const records = getGiftRecords();
  const myId = getDeviceId();
  const key = `${myId}_${friendId}`;
  records[key] = getTodayKey();
  localStorage.setItem("shuihu_friend_gifts_v1", JSON.stringify(records));
}

/** 根据玩家数据计算战力 */
export function calcPower(playerData) {
  if (!playerData) return 0;
  // 尝试多种来源计算战力
  if (playerData.power) return playerData.power;
  if (playerData.heroes && Array.isArray(playerData.heroes)) {
    return playerData.heroes.reduce((sum, h) => {
      return sum + (Number(h.atk) || 0) * 3 + (Number(h.hp) || 0) * 1.5 + (Number(h.level) || 1) * 10;
    }, 0);
  }
  return (playerData.level || 1) * 50;
}

/** 格式化在线状态 */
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
