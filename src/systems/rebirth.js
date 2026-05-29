// 水浒好汉传 V1.7.0 — 声望系统（梁山聚义声望）
// Sprint 14 Round 1-B：声望等级1-10，替代原转生次数；声望点=原转生点，来源不变

import { DEFAULT_STATE } from "./state.js";
import { calcRebirthDecay } from "./cap.js";

// ---- 声望等级阈值 ----
// Lv1=0, Lv2=100, Lv3=300, Lv4=600, Lv5=1000, Lv6=1500, Lv7=2100, Lv8=2800, Lv9=3600, Lv10=5000
export const REP_LEVEL_THRESHOLDS = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 5000];

// ---- 声望称号 ----
const REP_TITLES = ["梁山新丁", "梁山喽啰", "梁山头目", "梁山头领", "梁山首领", "梁山副将", "梁山虎将", "梁山天将", "梁山星君", "梁山魁首"];

/** 根据声望点数计算声望等级（1-10） */
function getRepLevelFromPoints(points) {
  if (points == null || points < 0) return 1;
  for (let i = REP_LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (points >= REP_LEVEL_THRESHOLDS[i]) return i + 1;
  }
  return 1;
}

/** 获取当前声望等级 */
export function getRepLevel(state) {
  const pts = state.rebirth?.points || 0;
  return getRepLevelFromPoints(pts);
}

/** 获取当前声望点数 */
export function getRepPoints(state) {
  return state.rebirth?.points || 0;
}

/** 获取声望等级对应的称号文本 */
function getRepTitleByLevel(level) {
  if (!level || level <= 0) return "";
  if (level <= 10) return REP_TITLES[level - 1];
  return `梁山${toRoman(level)}星`;
}

// ---- 转生条件 ----
export const REBIRTH_STAGE_MIN = 50;

/** 检查玩家是否满足转生条件 */
export function canRebirth(state) {
  const stage = state.progress?.currentStageId || 1;
  return stage >= REBIRTH_STAGE_MIN;
}

/** 获取转生称号（内部改为声望体系，保留原 API 签名） */
export function getRebirthTitle(count) {
  if (!count || count <= 0) return "";
  return getRepTitleByLevel(count);
}

function toRoman(num) {
  if (num <= 0) return "";
  const vals = [100, 90, 50, 40, 10, 9, 5, 4, 1];
  const syms = ["C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];
  let result = "";
  for (let i = 0; i < vals.length && num > 0; i++) {
    while (num >= vals[i]) { result += syms[i]; num -= vals[i]; }
  }
  return result;
}

/** 获取玩家的转生显示名（姓名 + 转生次数） */
export function getRebirthDisplayName(state) {
  const name = state.player?.name || "梁山新客";
  const title = getRebirthTitle(state.rebirth?.count || 0);
  return title ? `${name} ${title}` : name;
}

// ---- 转生奖励计算 ----
/** 计算转生获得的声望点（含递减机制） */
export function calcRebirthReward(state) {
  const repLevel = getRepLevel(state);
  const stage = state.progress?.currentStageId || 1;
  // 基础点 = 关卡数 / 10，随声望等级递增倍率
  const base = Math.floor(stage / 10);
  const multiplier = 1 + (repLevel - 1) * 0.5;
  let reward = Math.max(5, Math.floor(base * multiplier));

  // GDD 8.5.5 — 转生收益递减
  // 转生次数>3后，每次收益×0.85；转生次数>5后，每次收益×0.7
  const rebirthCount = state.rebirth?.count || 0;
  if (rebirthCount > 5) {
    reward = Math.floor(reward * 0.7);
  } else if (rebirthCount > 3) {
    reward = Math.floor(reward * 0.85);
  }
  return Math.max(5, reward);
}

// ---- 执行转生 ----
/** 执行转生，返回新 state。重置进度并保留永久性内容 */
export function doRebirth(state) {
  if (!canRebirth(state)) return null;

  const rewardPoints = calcRebirthReward(state);
  const currentRebirth = state.rebirth || DEFAULT_STATE.rebirth;
  const currentBonuses = currentRebirth.bonuses || DEFAULT_STATE.rebirth.bonuses;

  // 保留永久内容
  const newPoints = (currentRebirth.points || 0) + rewardPoints;
  const newRepLevel = getRepLevelFromPoints(newPoints);

  const preserved = {
    // 转生数据（声望等级自动计算，点数累加）
    rebirth: {
      count: newRepLevel,
      points: newPoints,
      bonuses: { ...currentBonuses },
    },
    // VIP等级
    player: { ...(state.player || {}), name: state.player?.name || "梁山新客" },
    // 皮肤
    skins: state.skins ? {
      equipped: { ...(state.skins.equipped || {}) },
      owned: [...(state.skins.owned || [])],
    } : DEFAULT_STATE.skins,
    // 阵型
    formation: state.formation ? { ...(state.formation) } : undefined,
    // 建筑等级
    buildings: Array.isArray(state.buildings)
      ? state.buildings.map(b => ({ ...b }))
      : [],
    // 保留部分资源（将魂、粮草、体力等）
    grain: state.resources?.grain || 0,
    heroSoul: state.resources?.heroSoul || 0,
    stamina: state.resources?.stamina || 88,
    // 成就
    achievements: state.achievements || { unlocked: {}, claimed: {} },
    // 统计
    stats: state.stats || { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 },
    // 碎片
    fragments: state.fragments || {},
    // 战令
    battlePass: state.battlePass,
    // 宠物
    pets: state.pets || [],
    petFood: state.petFood || 0,
    // 羁绊
    bonds: state.bonds,
    // 背包
    inventory: state.inventory || DEFAULT_STATE.inventory,
    // 阵容
    formationSlots: state.formationSlots,
    // 交换记录
    exchangeDaily: state.exchangeDaily || { date: "", count: 0 },
    exchangeHistory: state.exchangeHistory || [],
    // 邮件
    mails: state.mails,
    // 好友
    friends: state.friends,
    // 公会
    guild: state.guild,
  };

  // 构建新状态：重置进度 + 保留永久性内容
  return {
    ...state,
    // 重置进度
    progress: {
      currentStageId: 1,
      highestStageCleared: 0,
      unlockedStageId: 1,
    },
    // 重置资源（银两清零，保留其他）
    resources: {
      silver: 0,
      grain: preserved.grain,
      heroSoul: preserved.heroSoul,
      stamina: Math.max(88, preserved.stamina), // 转生后体力回满
      exp: 0,
    },
    // 保留好汉（不重置，转生应该是"带着好汉转世"，好汉等级保留更合理）
    // 但任务说"好汉→初始"，所以重置
    team: DEFAULT_STATE.team,
    // 重置装备
    equipment: DEFAULT_STATE.equipment,
    // 永久保留
    rebirth: preserved.rebirth,
    player: preserved.player,
    skins: preserved.skins,
    formation: preserved.formation,
    buildings: preserved.buildings,
    achievements: preserved.achievements,
    stats: preserved.stats,
    fragments: preserved.fragments,
    battlePass: preserved.battlePass,
    pets: preserved.pets,
    petFood: preserved.petFood,
    bonds: preserved.bonds,
    inventory: preserved.inventory,
    formationSlots: preserved.formationSlots,
    exchangeDaily: preserved.exchangeDaily,
    exchangeHistory: preserved.exchangeHistory,
    mails: preserved.mails,
    friends: preserved.friends,
    guild: preserved.guild,
    // 重置战斗相关
    battle: DEFAULT_STATE.battle,
    idle: {
      ...DEFAULT_STATE.idle,
      lastTickAt: Date.now(),
      offlineStartAt: Date.now(),
    },
    staminaLastTick: Date.now(),
  };
}

// ---- 永久加成系统 ----
const BONUS_TYPES = {
  atk: { name: "攻击力", desc: "全体好汉攻击 +5%", icon: "⚔️", pct: 5 },
  hp: { name: "生命值", desc: "全体好汉生命 +5%", icon: "❤️", pct: 5 },
  silver: { name: "银两收益", desc: "银两获得量 +10%", icon: "💰", pct: 10 },
  exp: { name: "经验获取", desc: "经验获取量 +10%", icon: "✨", pct: 10 },
};

/** 获取所有加成类型 */
export function getBonusTypes() {
  return BONUS_TYPES;
}

/** 获取某加成升级消耗（递增：1,2,4,7,11,16...） */
export function getBonusUpgradeCost(state, bonusType) {
  const currentLevel = state.rebirth?.bonuses?.[bonusType] || 0;
  // 消耗 = 1 + sum(1..currentLevel) = 1 + currentLevel*(currentLevel+1)/2
  return 1 + Math.floor(currentLevel * (currentLevel + 1) / 2);
}

/** 升级某永久加成，返回新 state */
export function upgradeBonus(state, bonusType) {
  if (!BONUS_TYPES[bonusType]) return null;
  const rebirth = state.rebirth || DEFAULT_STATE.rebirth;
  const currentLevel = rebirth.bonuses?.[bonusType] || 0;
  const cost = getBonusUpgradeCost(state, bonusType);
  if (rebirth.points < cost) return null;
  return {
    ...state,
    rebirth: {
      ...rebirth,
      points: rebirth.points - cost,
      bonuses: {
        ...(rebirth.bonuses || {}),
        [bonusType]: currentLevel + 1,
      },
    },
  };
}

/** 获取当前转生永久加成汇总 */
export function getRebirthBonuses(state) {
  const bonuses = state.rebirth?.bonuses || DEFAULT_STATE.rebirth.bonuses;
  const result = {};
  for (const type of Object.keys(BONUS_TYPES)) {
    const level = bonuses[type] || 0;
    result[type] = level * BONUS_TYPES[type].pct;
  }
  // 轮回值衰减加成（基于声望点数）
  const rebirthPoints = state.rebirth?.points || 0;
  const decayResult = calcRebirthDecay(rebirthPoints);
  result.rebirthAttr = decayResult.total; // 小数形式衰减加成
  result.rebirthDecayDetail = decayResult.detail;
  return result;
}

/** 获取单项加成的百分比数值 */
export function getBonusPct(state, bonusType) {
  const bonuses = state.rebirth?.bonuses || DEFAULT_STATE.rebirth.bonuses;
  const level = bonuses[bonusType] || 0;
  const pct = BONUS_TYPES[bonusType]?.pct || 0;
  return level * pct;
}

// ---- 声望商店 ----
const REP_SHOP_ITEMS = [
  { id: "rep_atk", name: "攻击加成", desc: "全体好汉攻击 +5%", icon: "⚔️", cost: 30, effect: { type: "atk", pct: 5 } },
  { id: "rep_hp", name: "生命加成", desc: "全体好汉生命 +5%", icon: "❤️", cost: 30, effect: { type: "hp", pct: 5 } },
  { id: "rep_silver", name: "银两加成", desc: "银两获得量 +10%", icon: "💰", cost: 40, effect: { type: "silver", pct: 10 } },
  { id: "rep_exp", name: "经验加成", desc: "经验获取量 +10%", icon: "✨", cost: 40, effect: { type: "exp", pct: 10 } },
  { id: "rep_fragment", name: "英雄碎片", desc: "获得稀有英雄碎片 x3", icon: "💎", cost: 50, effect: { type: "fragment", amount: 3 } },
];

/** 获取声望商店商品列表 */
export function getRepShop() {
  return REP_SHOP_ITEMS;
}

/** 消耗声望点购买声望商店商品，返回新 state 或 null */
export function buyRepShopItem(state, itemId) {
  const item = REP_SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return null;

  const rebirth = state.rebirth || DEFAULT_STATE.rebirth;
  if (rebirth.points < item.cost) return null;

  const newPoints = rebirth.points - item.cost;

  // 英雄碎片类：不增加 bonus，仅返回扣点后的 state
  if (item.effect.type === "fragment") {
    return {
      ...state,
      rebirth: { ...rebirth, points: newPoints },
    };
  }

  // 百分比加成类：累加 bonus
  const bonusType = item.effect.type;
  const currentBonus = rebirth.bonuses?.[bonusType] || 0;
  return {
    ...state,
    rebirth: {
      ...rebirth,
      points: newPoints,
      bonuses: {
        ...(rebirth.bonuses || {}),
        [bonusType]: currentBonus + item.effect.pct,
      },
    },
  };
}
