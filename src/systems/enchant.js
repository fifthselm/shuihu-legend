// 水浒好汉传 V1.8.0 — 装备精炼（附魔）系统
import { normalizeState, getEquipment } from "./state.js";

// 附魔石类型定义
export const ENCHANT_STONE_TYPES = {
  atk: { id: 'atk', name: '攻击石', icon: '⚔️', desc: 'atk+5~15', statLabel: (v) => `攻+${v}` },
  hp:  { id: 'hp',  name: '生命石', icon: '❤️', desc: 'hp+20~60', statLabel: (v) => `HP+${v}` },
  spd: { id: 'spd', name: '速度石', icon: '💨', desc: 'spd+1~5', statLabel: (v) => `速+${v}` },
};

// 附魔数值范围
const ENCHANT_RANGES = {
  atk: { min: 5, max: 15 },
  hp:  { min: 20, max: 60 },
  spd: { min: 1, max: 5 },
};

// 每件装备最大附魔次数
const MAX_ENCHANT_COUNT = 3;

// 获取库存中某种附魔石的数量
export function getStoneCount(state, stoneType) {
  const stones = (state.inventory || {}).enchantStones || {};
  return stones[stoneType] || 0;
}

// 设置库存中某种附魔石的数量
function setStoneCount(inventory, stoneType, count) {
  const stones = inventory.enchantStones || {};
  return { ...inventory, enchantStones: { ...stones, [stoneType]: Math.max(0, count) } };
}

// 添加附魔石到库存
export function addEnchantStone(state, stoneType, count = 1) {
  if (!ENCHANT_STONE_TYPES[stoneType]) return state;
  const s = normalizeState(state);
  const current = getStoneCount(s, stoneType);
  const newInventory = setStoneCount(s.inventory, stoneType, current + count);
  return { ...s, inventory: newInventory };
}

// 消耗附魔石，返回新 state 或 null
function consumeEnchantStone(state, stoneType, count) {
  const current = getStoneCount(state, stoneType);
  if (current < count) return null;
  const newInventory = setStoneCount(state.inventory, stoneType, current - count);
  return { ...state, inventory: newInventory };
}

// 获取某装备的附魔信息
export function getEnchant(equip) {
  return equip.enchant || { atk: 0, hp: 0, spd: 0, count: 0 };
}

// 计算精炼消耗 { stones, silver }
export function getEnchantCost(equip) {
  const enchant = getEnchant(equip);
  const count = enchant.count || 0;
  const stones = count + 1;
  const silver = (count + 1) * (equip.level || 1) * 50;
  return { stones, silver };
}

// 是否可以继续附魔
export function canEnchant(equip) {
  const enchant = getEnchant(equip);
  return (enchant.count || 0) < MAX_ENCHANT_COUNT;
}

// 预览精炼结果
export function previewEnchant(equip, stoneType) {
  const enchant = getEnchant(equip);
  const range = ENCHANT_RANGES[stoneType];
  if (!range) return null;

  const current = enchant[stoneType] || 0;
  const rollValue = range.min + Math.floor(Math.random() * (range.max - range.min + 1));

  const info = ENCHANT_STONE_TYPES[stoneType];
  return {
    stoneType,
    currentValue: current,
    newValue: rollValue,
    willReplace: rollValue > current,
    label: info.statLabel(rollValue),
    currentLabel: info.statLabel(current),
    stoneName: info.name,
    stoneIcon: info.icon,
  };
}

// 执行精炼
export function applyEnchant(state, equipId, stoneType, previewResult) {
  const s = normalizeState(state);
  const equip = getEquipment(s).find(e => e.id === equipId);
  if (!equip) return { success: false, error: "装备不存在" };

  if (!canEnchant(equip)) {
    return { success: false, error: "附魔已达上限（最多3次）" };
  }

  const enchant = getEnchant(equip);
  const cost = getEnchantCost(equip);

  // 检查附魔石
  const stoneCount = getStoneCount(s, stoneType);
  if (stoneCount < cost.stones) {
    const name = ENCHANT_STONE_TYPES[stoneType]?.name || stoneType;
    return { success: false, error: `${name}不足（需要${cost.stones}个，当前${stoneCount}个）` };
  }

  // 检查银两
  if (s.resources.silver < cost.silver) {
    return { success: false, error: `银两不足（需要${cost.silver}）` };
  }

  // 消耗
  let nextState = consumeEnchantStone(s, stoneType, cost.stones);
  if (!nextState) return { success: false, error: "附魔石不足" };

  nextState = {
    ...nextState,
    resources: { ...nextState.resources, silver: nextState.resources.silver - cost.silver },
  };

  // 计算新值
  let newValue;
  if (previewResult && typeof previewResult.newValue === "number") {
    newValue = previewResult.newValue;
  } else {
    const range = ENCHANT_RANGES[stoneType];
    newValue = range.min + Math.floor(Math.random() * (range.max - range.min + 1));
  }

  const oldValue = enchant[stoneType] || 0;
  const shouldReplace = newValue > oldValue;
  const finalValue = shouldReplace ? newValue : oldValue;

  // 更新装备
  const newEquipment = nextState.equipment.map(e => {
    if (e.id !== equipId) return e;
    return {
      ...e,
      enchant: {
        ...enchant,
        [stoneType]: finalValue,
        count: (enchant.count || 0) + 1,
      },
    };
  });

  const finalState = {
    ...nextState,
    equipment: newEquipment,
  };

  const info = ENCHANT_STONE_TYPES[stoneType];
  const resultMsg = shouldReplace
    ? `${equip.name} 精炼成功！${info.name} ${info.statLabel(newValue)}（替换原值 ${info.statLabel(oldValue)}）`
    : `${equip.name} 精炼结果 ${info.statLabel(newValue)}，未超过当前值 ${info.statLabel(oldValue)}，保留原值`;

  return {
    success: true,
    newState: finalState,
    replaced: shouldReplace,
    oldValue,
    newValue,
    finalValue,
    resultMsg,
    stoneType,
  };
}

// 随机获取一种附魔石类型（战斗掉落等）
export function randomStoneType() {
  const types = Object.keys(ENCHANT_RANGES);
  return types[Math.floor(Math.random() * types.length)];
}

// ========== 装备突破系统 ==========

// 品质消耗倍数
const QUALITY_MULT = { common: 1, good: 2, rare: 3 };

// 获取装备突破状态
export function getBreakthrough(equip) {
  return equip.breakthrough || { count: 0, maxLevel: 10 };
}

// 是否需要突破（才能继续强化）
export function needsBreakthrough(equip) {
  const bt = getBreakthrough(equip);
  return equip.level >= bt.maxLevel;
}

// 获取突破消耗：银两 + 同品质装备1件
export function getBreakthroughCost(equip) {
  const qualityMult = QUALITY_MULT[equip.quality] || 1;
  const silver = qualityMult * equip.level * 200;
  return { silver, materialCount: 1, materialQuality: equip.quality };
}

// 预览突破后属性
export function previewBreakthrough(equip) {
  const bt = getBreakthrough(equip);
  const newCount = bt.count + 1;
  const newMaxLevel = bt.maxLevel + 10;

  // 基础属性 +20%
  let newStat = '';
  let newAffixes = null;
  if (Array.isArray(equip.fixed_affixes) && equip.fixed_affixes.length) {
    const newValue = Math.floor(equip.fixed_affixes[0].value * 1.2);
    const newLabel = equip.fixed_affixes[0].label.replace(/\d+/, m => String(newValue));
    newAffixes = [{ ...equip.fixed_affixes[0], value: newValue, label: newLabel }];
    newStat = newLabel;
  } else if (equip.stat) {
    newStat = equip.stat.replace(/\d+/, m => String(Math.floor(Number(m) * 1.2)));
  }

  return {
    afterName: `${equip.name} +${newCount}`,
    newBreakthrough: { count: newCount, maxLevel: newMaxLevel },
    newStat,
    newAffixes,
    currentStat: equip.stat,
    currentMaxLevel: bt.maxLevel,
    newMaxLevel,
    newCount,
  };
}

// 执行突破
export function applyBreakthrough(state, equipId, materialEquipId) {
  const s = normalizeState(state);
  const equip = getEquipment(s).find(e => e.id === equipId);
  if (!equip) return { success: false, error: "装备不存在" };

  if (!needsBreakthrough(equip)) {
    return { success: false, error: "该装备尚未达到突破条件" };
  }

  const material = getEquipment(s).find(e => e.id === materialEquipId);
  if (!material) return { success: false, error: "材料装备不存在" };

  if (material.id === equipId) {
    return { success: false, error: "不能使用同一件装备作为材料" };
  }

  if (material.quality !== equip.quality) {
    return { success: false, error: `需要${equip.quality}品质装备作为材料` };
  }

  if (material.owner && material.owner !== '未穿戴') {
    return { success: false, error: "材料装备正在穿戴中，请先卸下" };
  }

  const cost = getBreakthroughCost(equip);
  if (s.resources.silver < cost.silver) {
    return { success: false, error: `银两不足（需要${cost.silver}）` };
  }

  // 计算预览结果
  const preview = previewBreakthrough(equip);

  // 更新装备：移除材料装备，更新目标装备
  const newEquipment = s.equipment
    .filter(e => e.id !== materialEquipId)
    .map(e => {
      if (e.id !== equipId) return e;
      return {
        ...e,
        breakthrough: preview.newBreakthrough,
        stat: preview.newStat,
        fixed_affixes: preview.newAffixes || e.fixed_affixes,
      };
    });

  const newState = {
    ...s,
    equipment: newEquipment,
    resources: { ...s.resources, silver: s.resources.silver - cost.silver },
  };

  return {
    success: true,
    newState,
    resultMsg: `${equip.name} 突破成功！成为「${preview.afterName}」！等级上限 ${preview.newMaxLevel}，基础属性 +20%`,
    afterName: preview.afterName,
    newBreakthrough: preview.newBreakthrough,
  };
}
