// === 水浒好汉传 — 聚义声望重置系统 ===
// GDD第十八章：梁山聚义声望重置系统
// MVP版本：基础聚义功能 + 聚义值自动效果 + 聚义堂商店

import { DEFAULT_STATE } from "./state.js";

/** 聚义最低通关章节（第4章=40关） */
export const PRESTIGE_UNLOCK_STAGE = 4;
/** 聚义最低等级要求 */
export const PRESTIGE_UNLOCK_LEVEL = 30;

/** 关卡数内部阈值（每章≈10关） */
const PRESTIGE_STAGE_MIN = 40;
/** 聚义值累计上限 */
const PRESTIGE_MAX_VALUE = 400;
/** 聚义冷却：需至少通关至第3章才能再次聚义 */
const PRESTIGE_COOLDOWN_STAGE = 30;

/**
 * 检查是否可以聚义
 * 条件：通关第4章(≥40关) + 玩家等级≥30 + 未达聚义值上限 + 冷却已过
 * @returns {boolean}
 */
export function canPrestige(state) {
  const stage = state.progress?.highestStageCleared || 0;
  const level = state.player?.level || 1;
  // 基础条件
  if (stage < PRESTIGE_STAGE_MIN || level < PRESTIGE_UNLOCK_LEVEL) return false;
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  // 风控：已达聚义值上限
  if ((prestige.totalValue || 0) >= PRESTIGE_MAX_VALUE) return false;
  // 风控：冷却检测 — 聚义后需至少通关至第3章(30关)
  if (prestige.lastPrestigeAt && stage < PRESTIGE_COOLDOWN_STAGE) return false;
  return true;
}

/**
 * 计算本次聚义可获得的聚义值
 * 公式：通关最高章节数 × 10 = Math.floor(highestStageCleared / 10) × 10
 * 保底10点
 */
export function calculatePrestigeValue(state) {
  const stage = state.progress?.highestStageCleared || 0;
  const chapterNum = Math.floor(stage / 10);
  return Math.max(10, chapterNum * 10);
}

/**
 * 获取当前聚义加成效果
 * 银两挂机收益：+0.5%/聚义值（最高+200%）
 * 经验挂机收益：+0.3%/聚义值（最高+120%）
 */
export function getPrestigeBonus(state) {
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  const totalValue = Math.min(prestige.totalValue || 0, PRESTIGE_MAX_VALUE);
  return {
    silver: Math.min(totalValue * 0.5, 200),
    exp: Math.min(totalValue * 0.3, 120),
  };
}

/**
 * 执行聚义重置
 * 重置：章节进度、银两、经验、战斗状态、体力计时
 * 保留：好汉、装备、建筑、将魂/粮草/体力、灵兽、羁绊、PVP排名、
 *       背包、成就、皮肤、战令、碎片等
 * @returns {{ state: object, reward: number }} | {{ error: string }}
 */
export function executePrestige(state) {
  if (!canPrestige(state)) return { error: "不满足聚义条件" };

  const prestigeValue = calculatePrestigeValue(state);
  const current = state.prestige || DEFAULT_STATE.prestige;
  const newTotalValue = Math.min((current.totalValue || 0) + prestigeValue, PRESTIGE_MAX_VALUE);

  const now = Date.now();

  const newState = {
    ...state,
    // 重置进度
    progress: {
      currentStageId: 1,
      highestStageCleared: 0,
      unlockedStageId: 1,
    },
    // 重置银两和经验，保留将魂/粮草/体力
    resources: {
      silver: 0,
      grain: state.resources?.grain || 0,
      heroSoul: state.resources?.heroSoul || 0,
      stamina: Math.max(88, state.resources?.stamina || 88),
      exp: 0,
    },
    // 聚义数据
    prestige: {
      totalValue: newTotalValue,
      count: (current.count || 0) + 1,
      shopPurchases: current.shopPurchases && typeof current.shopPurchases === "object"
        ? { ...current.shopPurchases } : {},
      bonuses: current.bonuses && typeof current.bonuses === "object"
        ? { silver: current.bonuses.silver || 0, exp: current.bonuses.exp || 0 }
        : { silver: 0, exp: 0 },
      lastPrestigeAt: now,
    },
    // 重置战斗状态
    battle: DEFAULT_STATE.battle,
    idle: {
      ...DEFAULT_STATE.idle,
      lastTickAt: now,
      offlineStartAt: now,
    },
    staminaLastTick: now,
    // 以下字段全部保留
    player: state.player,
    team: state.team,
    equipment: state.equipment,
    buildings: state.buildings,
    pets: state.pets,
    petFood: state.petFood,
    bonds: state.bonds,
    skins: state.skins,
    formation: state.formation,
    formationSlots: state.formationSlots,
    achievements: state.achievements,
    stats: state.stats,
    fragments: state.fragments,
    battlePass: state.battlePass,
    inventory: state.inventory,
    exchangeDaily: state.exchangeDaily,
    exchangeHistory: state.exchangeHistory,
    mails: state.mails,
    friends: state.friends,
    guild: state.guild,
    vip: state.vip,
    rebirth: state.rebirth,
    collection: state.collection,
    story: state.story,
    council: state.council,
    guildWar: state.guildWar,
    biography: state.biography,
    trainingPlan: state.trainingPlan,
    milestones: state.milestones,
    avgChoices: state.avgChoices,
    endingWeights: state.endingWeights,
    microDecisions: state.microDecisions,
    rep: state.rep,
  };

  return { state: newState, reward: prestigeValue };
}

// ============== 聚义堂商店 ==============

/**
 * 聚义堂商店商品列表
 * permanent: 永久加成（限购1次）
 * consumable: 消耗型（可反复购买，maxBuy=-1）
 */
export const PRESTIGE_SHOP_ITEMS = [
  { id: "loyal_heart", name: "忠义之心", desc: "全队HP+10%（永久）", icon: "❤️", cost: 100, type: "permanent", maxBuy: 1 },
  { id: "martial_arts", name: "武学精进", desc: "全队攻击+10%（永久）", icon: "⚔️", cost: 100, type: "permanent", maxBuy: 1 },
  { id: "iron_wall", name: "铁壁铜墙", desc: "全队防御+10%（永久）", icon: "🛡️", cost: 100, type: "permanent", maxBuy: 1 },
  { id: "tiangang_bless", name: "天罡庇佑", desc: "天罡好汉升星碎片消耗-10%", icon: "⭐", cost: 200, type: "permanent", maxBuy: 1 },
  { id: "disha_awaken", name: "地煞觉醒", desc: "地煞好汉最高升星上限+5", icon: "💫", cost: 300, type: "permanent", maxBuy: 1 },
  { id: "spirit_wine", name: "聚义之酒", desc: "好汉技能升级消耗-10%", icon: "🍶", cost: 150, type: "permanent", maxBuy: 1 },
  { id: "liangshan_flag", name: "梁山旗帜", desc: "所有建筑升级费用-10%", icon: "🚩", cost: 200, type: "permanent", maxBuy: 1 },
  { id: "divine_weapon", name: "神兵天降", desc: "装备熔炼成功率+10%", icon: "🔮", cost: 250, type: "permanent", maxBuy: 1 },
  { id: "prestige_rewind", name: "聚义回溯", desc: "回溯上次BOSS战的选择", icon: "⏪", cost: 50, type: "consumable", maxBuy: -1 },
  { id: "prestige_speed", name: "聚义加速", desc: "挂机收益×2持续24小时", icon: "⚡", cost: 30, type: "consumable", maxBuy: -1 },
];

/** 获取聚义堂商店商品列表 */
export function getPrestigeShopItems() {
  return PRESTIGE_SHOP_ITEMS;
}

/**
 * 检查商品是否可购买
 */
export function canBuyPrestigeItem(state, itemId) {
  const item = PRESTIGE_SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return false;
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  // 永久型商品：检查购买上限
  if (item.maxBuy > 0) {
    const purchased = prestige.shopPurchases?.[itemId] || 0;
    if (purchased >= item.maxBuy) return false;
  }
  // 余额检查
  if ((prestige.totalValue || 0) < item.cost) return false;
  return true;
}

/**
 * 购买聚义堂商品
 * @returns {{ state: object, item: object }} | {{ error: string }}
 */
export function buyPrestigeItem(state, itemId) {
  const item = PRESTIGE_SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return { error: "商品不存在" };

  const prestige = state.prestige || DEFAULT_STATE.prestige;

  // 永久型商品：检查购买上限
  if (item.maxBuy > 0) {
    const purchased = prestige.shopPurchases?.[itemId] || 0;
    if (purchased >= item.maxBuy) return { error: "已达购买上限" };
  }

  // 余额检查
  if ((prestige.totalValue || 0) < item.cost) return { error: "聚义值不足" };

  const newState = {
    ...state,
    prestige: {
      ...prestige,
      totalValue: prestige.totalValue - item.cost,
      shopPurchases: {
        ...(prestige.shopPurchases || {}),
        [itemId]: (prestige.shopPurchases?.[itemId] || 0) + 1,
      },
    },
  };

  return { state: newState, item };
}

/**
 * 执行回溯AVG选择（消耗50聚义值）
 * @returns {{ state: object }} | {{ error: string }}
 */
export function executeRecallChoice(state, choiceId) {
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  if ((prestige.totalValue || 0) < 50) return { error: "聚义值不足50，无法回溯" };

  const choices = state.avgChoices || [];
  if (choices.length === 0) return { error: "暂无历史选择可回溯" };

  // 找到目标选择并移除
  let found = false;
  const newChoices = choices.filter(c => {
    const id = typeof c === "string" ? c : (c.choiceId || c.id || "");
    if (id === choiceId && !found) { found = true; return false; }
    return true;
  });

  // 如果没找到指定ID，移除最后一个
  if (!found && choiceId) {
    // 返回错误，让调用方决定如何处理
    // 降级：如果没有找到指定ID，移除最后一个
    newChoices.pop();
  }

  const newState = {
    ...state,
    prestige: {
      ...prestige,
      totalValue: prestige.totalValue - 50,
    },
    avgChoices: newChoices,
  };

  return { state: newState };
}

/**
 * 检查是否可以回溯AVG选择（消耗聚义值×50）
 */
export function canRecallChoice(state) {
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  return (prestige.totalValue || 0) >= 50;
}

// ============== 风控 ==============

/**
 * 聚义风控：推图速度上限检测
 * 第1~3章(≤30关)：每章最快2分钟 — 由战斗系统控制节奏
 * 第4~8章(>30关)：每关最快10秒
 */
export function checkPrestigeSpeed(state, stageId, elapsedSeconds) {
  const isPrestige = !!(state.prestige?.lastPrestigeAt);
  if (!isPrestige) return null;
  // 第4章以上：每关最少10秒
  if (stageId > 30 && elapsedSeconds < 10) {
    return "推图速度过快，请稍候再战";
  }
  return null;
}

/**
 * 聚义冷却检查 — 当前用关卡数判断
 * @returns {boolean} 是否仍处于冷却
 */
export function getPrestigeCooldownRemaining(state) {
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  if (!prestige.lastPrestigeAt) return 0;
  const stage = state.progress?.highestStageCleared || 0;
  if (stage >= PRESTIGE_COOLDOWN_STAGE) return 0;
  return -1; // 仍需推图
}
