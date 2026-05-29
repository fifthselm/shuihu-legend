// 水浒好汉传 V1.5.6 — 赛季战令系统
const STORAGE_KEY = "shuihu_battlepass_v1";

const SEASON_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30天
const MAX_LEVEL = 30;

// 经验来源
export const EXP_SOURCES = {
  battle: 10,       // 战斗 +10
  upgradeHero: 30,  // 升级好汉 +30
  dailyQuest: 50,   // 完成每日任务 +50
  pvpWin: 40,       // PVP胜利 +40
};

// 每级所需经验：Lv1=100, Lv2=120, ..., Lv30=680
function expForLevel(level) {
  return 80 + level * 20;
}

// 累计经验表（到达LvN所需总经验）
function totalExpForLevel(level) {
  let total = 0;
  for (let i = 1; i <= level; i++) {
    total += expForLevel(i);
  }
  return total;
}

// 免费轨奖励（每3级一个）
const FREE_REWARDS = {
  3:  { silver: 500, grain: 100 },
  6:  { silver: 800, heroSoul: 5 },
  9:  { silver: 1200, grain: 200 },
  12: { silver: 1500, heroSoul: 10 },
  15: { silver: 2000, grain: 300, fragmentPack: 1 },
  18: { silver: 2500, heroSoul: 15 },
  21: { silver: 3000, grain: 400 },
  24: { silver: 3500, heroSoul: 20 },
  27: { silver: 4000, grain: 500 },
  30: { silver: 5000, heroSoul: 30, fragmentPack: 2 },
};

// 付费轨奖励
const PAID_REWARDS = {
  3:  { silver: 1000, grain: 200 },
  6:  { silver: 1600, heroSoul: 10 },
  9:  { silver: 2400, grain: 400 },
  12: { silver: 3000, heroSoul: 20, limitedEquip: "战令头盔" },
  15: { silver: 4000, grain: 600, limitedFrame: "战令头像框" },
  18: { silver: 5000, heroSoul: 30 },
  21: { silver: 6000, grain: 800, limitedTitle: "战令大将" },
  24: { silver: 7000, heroSoul: 40 },
  27: { silver: 8000, grain: 1000 },
  30: { silver: 10000, heroSoul: 60, limitedEquip: "战令神兵", limitedTitle: "战令霸主" },
};

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return { season: 1, level: 0, exp: 0, premium: false, claimed: [] };
  }
}

function save(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function getBattlePassState() {
  const saved = load();
  const now = Date.now();
  if (saved && saved.seasonStartAt) {
    // 检查赛季是否过期
    if (now - saved.seasonStartAt >= SEASON_DURATION_MS) {
      return createNewSeason();
    }
    return saved;
  }
  return createNewSeason();
}

function createNewSeason() {
  const now = Date.now();
  return {
    seasonStartAt: now,
    seasonEndAt: now + SEASON_DURATION_MS,
    exp: 0,
    level: 1,
    paid: false,         // 是否激活付费战令
    claimedFree: [],     // 已领取的免费奖励等级
    claimedPaid: [],     // 已领取的付费奖励等级
  };
}

// 获取当前等级（基于累计经验）
function calcLevel(totalExp) {
  let level = 1;
  let acc = 0;
  for (let i = 1; i <= MAX_LEVEL; i++) {
    acc += expForLevel(i);
    if (totalExp >= acc) level = i + 1;
    else break;
  }
  return Math.min(level, MAX_LEVEL);
}

// 获取当前等级的经验区间
export function getLevelProgress(bpState) {
  const lv = Math.min(bpState.level, MAX_LEVEL);
  if (lv >= MAX_LEVEL) {
    // 已满级
    const totalPrev = totalExpForLevel(MAX_LEVEL - 1);
    return { level: MAX_LEVEL, current: 0, required: 0, progress: 100 };
  }
  const totalPrev = lv > 1 ? totalExpForLevel(lv - 1) : 0;
  const expIntoCurrent = bpState.exp - totalPrev;
  const required = expForLevel(lv);
  const progress = Math.min(100, Math.floor((expIntoCurrent / required) * 100));
  return { level: lv, current: Math.max(0, expIntoCurrent), required, progress };
}

// 添加经验
export function addBattlePassExp(bpState, amount) {
  if (!bpState || bpState.level >= MAX_LEVEL) return bpState;
  const newExp = bpState.exp + amount;
  const newLevel = calcLevel(newExp);
  return { ...bpState, exp: newExp, level: newLevel };
}

// 领取奖励
export function claimBattlePassReward(bpState, rewardLevel, track) {
  if (!bpState || bpState.level < rewardLevel) return null;
  const claimKey = track === "paid" ? "claimedPaid" : "claimedFree";
  if (bpState[claimKey].includes(rewardLevel)) return null;
  if (track === "paid" && !bpState.paid) return null;

  const rewards = track === "paid" ? PAID_REWARDS : FREE_REWARDS;
  const reward = rewards[rewardLevel];
  if (!reward) return null;

  const newBp = { ...bpState };
  newBp[claimKey] = [...bpState[claimKey], rewardLevel];
  return { newBp, reward };
}

// 激活付费战令
export function activatePremium(bpState) {
  if (!bpState || bpState.paid) return bpState;
  return { ...bpState, paid: true };
}

// 获取免费轨奖励列表
export function getFreeRewards() {
  const levels = Object.keys(FREE_REWARDS).map(Number).sort((a, b) => a - b);
  return levels.map(lv => ({ level: lv, ...FREE_REWARDS[lv] }));
}

// 获取付费轨奖励列表
export function getPaidRewards() {
  const levels = Object.keys(PAID_REWARDS).map(Number).sort((a, b) => a - b);
  return levels.map(lv => ({ level: lv, ...PAID_REWARDS[lv] }));
}

// 持久化
export function saveBattlePassState(bpState) {
  save(bpState);
}

// 赛季剩余时间（毫秒）
export function getSeasonRemaining(bpState) {
  if (!bpState || !bpState.seasonEndAt) return 0;
  return Math.max(0, bpState.seasonEndAt - Date.now());
}

// 格式化倒计时
export function formatCountdown(ms) {
  if (ms <= 0) return "已结束";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${d}天${h}时${m}分`;
}

export { expForLevel, totalExpForLevel, MAX_LEVEL, FREE_REWARDS, PAID_REWARDS };
