// 水浒好汉传 V1.5.6 — 训练计划系统
// GDD Ch3.5：6种自动策略，减少重复操作

import { normalizeState, upgradeHero, enhanceEquipment } from "./state.js";

const PLANS = [
  { id: "speed", name: "速推模式", desc: "自动推图至卡关，优先强化装备", icon: "⚡" },
  { id: "hoard", name: "囤积模式", desc: "停止消费，全部资源囤积", icon: "💰" },
  { id: "balance", name: "均衡发展", desc: "自动升级好汉+强化装备", icon: "⚖️" },
  { id: "upgrade", name: "精兵强将", desc: "只升级好汉，不强化装备", icon: "👤" },
  { id: "enhance", name: "神兵利器", desc: "只强化装备，不升级好汉", icon: "🛡️" },
  { id: "smart", name: "智能推荐", desc: "AI判断最优投资方向", icon: "🤖" },
];

export function getPlans() {
  return PLANS;
}

export function getActivePlan(state) {
  const activeId = state.trainingPlan?.active || "";
  if (!activeId) return null;
  return PLANS.find(p => p.id === activeId) || null;
}

export function setPlan(state, planId) {
  const s = normalizeState(state);
  const plan = PLANS.find(p => p.id === planId);
  if (!plan) return s;

  let autoUpgrade = false;
  let autoEnhance = false;
  switch (planId) {
    case "speed":
      autoEnhance = true;
      break;
    case "balance":
      autoUpgrade = true;
      autoEnhance = true;
      break;
    case "upgrade":
      autoUpgrade = true;
      break;
    case "enhance":
      autoEnhance = true;
      break;
    case "smart":
      autoUpgrade = true;
      autoEnhance = true;
      break;
    // hoard: both false
  }

  return {
    ...s,
    trainingPlan: {
      ...s.trainingPlan,
      active: planId,
      autoUpgrade,
      autoEnhance,
      focusHero: s.trainingPlan?.focusHero || "",
    },
  };
}

export function getPlanEffect(planId) {
  const plan = PLANS.find(p => p.id === planId);
  return plan ? `【${plan.icon} ${plan.name}】${plan.desc}` : "未激活";
}

// ---- 执行训练计划 ----
export function executePlan(state) {
  const s = normalizeState(state);
  const activePlan = getActivePlan(s);
  if (!activePlan) return s;

  switch (activePlan.id) {
    case "speed":   return _executeSpeed(s);
    case "hoard":   return s;
    case "balance": return _executeBalance(s);
    case "upgrade": return _executeUpgrade(s);
    case "enhance": return _executeEnhance(s);
    case "smart":   return _executeSmart(s);
    default:        return s;
  }
}

// 速推：优先强化装备（选最便宜的）
function _executeSpeed(state) {
  let s = state;
  const eq = [...s.equipment].sort((a, b) => (a.level || 1) - (b.level || 1));
  for (const e of eq) {
    const result = enhanceEquipment(s, e.id);
    if (result && !result.__blocked) {
      s = result;
      break;
    }
  }
  return s;
}

// 均衡：好汉等级低则升级好汉，否则强化装备
function _executeBalance(state) {
  const team = [...state.team].sort((a, b) => (a.level || 1) - (b.level || 1));
  const eq = [...state.equipment].sort((a, b) => (a.level || 1) - (b.level || 1));
  const minHeroLv = team.length > 0 ? team[0].level : Infinity;
  const minEqLv = eq.length > 0 ? eq[0].level : Infinity;

  // 好汉等级更低 → 升级好汉
  if (minHeroLv <= minEqLv && team.length > 0) {
    const hero = team[0];
    const result = upgradeHero(state, hero.id);
    if (result) return result;
  }

  // 否则强化装备
  for (const e of eq) {
    const result = enhanceEquipment(state, e.id);
    if (result && !result.__blocked) return result;
  }

  return state;
}

// 精兵强将：只升级好汉（有focusHero则优先，否则升级最低等级）
function _executeUpgrade(state) {
  const focusId = state.trainingPlan?.focusHero;
  const team = [...state.team];

  if (focusId) {
    const focus = team.find(h => h.id === focusId);
    if (focus) {
      const result = upgradeHero(state, focusId);
      if (result) return result;
    }
  }

  // 没有focusHero或focusHero升级失败，升级最低等级
  const sorted = team.sort((a, b) => (a.level || 1) - (b.level || 1));
  if (sorted.length > 0) {
    const result = upgradeHero(state, sorted[0].id);
    if (result) return result;
  }

  return state;
}

// 神兵利器：只强化装备
function _executeEnhance(state) {
  let s = state;
  const eq = [...s.equipment].sort((a, b) => (a.level || 1) - (b.level || 1));
  for (const e of eq) {
    const result = enhanceEquipment(s, e.id);
    if (result && !result.__blocked) {
      s = result;
      break;
    }
  }
  return s;
}

// 智能推荐：计算平均等级，好汉平均等级<装备平均等级则升级好汉
function _executeSmart(state) {
  const team = state.team || [];
  const eq = state.equipment || [];

  const avgHeroLv = team.length > 0
    ? team.reduce((s, h) => s + (h.level || 1), 0) / team.length
    : Infinity;
  const avgEqLv = eq.length > 0
    ? eq.reduce((s, e) => s + (e.level || 1), 0) / eq.length
    : 0;

  if (avgHeroLv < avgEqLv && team.length > 0) {
    // 好汉偏低 → 升级好汉
    const sorted = [...team].sort((a, b) => (a.level || 1) - (b.level || 1));
    const result = upgradeHero(state, sorted[0].id);
    if (result) return result;
  }

  // 装备偏低 → 强化装备
  const sortedEq = [...eq].sort((a, b) => (a.level || 1) - (b.level || 1));
  for (const e of sortedEq) {
    const result = enhanceEquipment(state, e.id);
    if (result && !result.__blocked) return result;
  }

  return state;
}
