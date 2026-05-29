// 水浒好汉传 V1.5.6 — 装备洗炼系统
import { normalizeState, getEquipment } from "./state.js";

// 获取某装备最近5次洗炼记录
export function getReforgeHistory(state, equipId) {
  const history = state.refineHistory || [];
  return history.filter(r => r.equipId === equipId).slice(-5);
}

// 洗炼词缀池（按品质分级）
const AFFIX_POOLS = {
  common: [
    { type: "atk", min: 5, max: 20, label: (v) => `攻+${v}` },
    { type: "hp", min: 20, max: 80, label: (v) => `HP+${v}` },
  ],
  good: [
    { type: "atk", min: 15, max: 40, label: (v) => `攻+${v}` },
    { type: "hp", min: 50, max: 150, label: (v) => `HP+${v}` },
    { type: "def", min: 5, max: 25, label: (v) => `防+${v}` },
  ],
  rare: [
    { type: "atk", min: 30, max: 70, label: (v) => `攻+${v}` },
    { type: "hp", min: 100, max: 250, label: (v) => `HP+${v}` },
    { type: "def", min: 15, max: 45, label: (v) => `防+${v}` },
    { type: "spd", min: 3, max: 12, label: (v) => `速+${v}` },
    { type: "crit", min: 2, max: 8, label: (v) => `暴击+${v}%` },
  ],
};

// 品质费用系数
const QUALITY_COEFF = { common: 1, good: 2, rare: 3 };

// 各品质随机词缀数量
const RANDOM_AFFIX_COUNT = { common: 1, good: 1, rare: 1 };

// 计算洗炼费用：品质系数 * 等级 * 80
export function getReforgeCost(equip) {
  const coeff = QUALITY_COEFF[equip.quality] || 1;
  return coeff * (equip.level || 1) * 80;
}

// 从词缀池随机生成一条词缀
function rollAffix(poolEntry) {
  const value = poolEntry.min + Math.floor(Math.random() * (poolEntry.max - poolEntry.min + 1));
  return { type: poolEntry.type, value, label: poolEntry.label(value) };
}

// 预览洗炼结果（不实际执行，不消耗银两）
export function previewReforge(equip) {
  const oldAffixes = Array.isArray(equip.random_affixes) ? equip.random_affixes : [];
  const pool = AFFIX_POOLS[equip.quality];
  if (!pool || !pool.length) {
    return { oldAffixes, newAffixes: [] };
  }
  const count = RANDOM_AFFIX_COUNT[equip.quality] || 1;
  const newAffixes = [];
  const poolCopy = [...pool]; // 浅拷贝避免重复取同一条
  for (let i = 0; i < count; i++) {
    const entry = poolCopy[Math.floor(Math.random() * poolCopy.length)];
    newAffixes.push(rollAffix(entry));
  }
  return { oldAffixes, newAffixes };
}

// 执行洗炼：扣除银两，替换 random_affixes
// newAffixes 可选：传入则使用指定词缀（UI预览→确认场景），不传则重新随机
export function applyReforge(state, equipId, newAffixes) {
  const s = normalizeState(state);
  const equip = getEquipment(s).find(e => e.id === equipId);
  if (!equip) return null;

  const cost = getReforgeCost(equip);
  if (s.resources.silver < cost) return null;

  const affixes = Array.isArray(newAffixes) ? newAffixes : previewReforge(equip).newAffixes;

  const newEquipment = s.equipment.map(e => {
    if (e.id !== equipId) return e;
    return { ...e, random_affixes: affixes, refineCount: (e.refineCount || 0) + 1 };
  });

  // 记录洗炼历史
  const historyRecord = {
    equipId,
    equipName: equip.name,
    date: new Date().toISOString().slice(0, 10),
    oldAffixes: Array.isArray(equip.random_affixes) ? equip.random_affixes.map(a => a.label) : [],
    newAffixes: affixes.map(a => a.label),
  };
  const refineHistory = [...(s.refineHistory || []), historyRecord].slice(-50);

  return {
    ...s,
    equipment: newEquipment,
    resources: { ...s.resources, silver: s.resources.silver - cost },
    refineHistory,
  };
}
