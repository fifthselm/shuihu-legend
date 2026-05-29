// 水浒好汉传 — 装备升星系统 (GDD 5.4.2)
// 装备升星1-10星，消耗同名装备或星辰碎片
import { normalizeState, getEquipment } from "./state.js";

const MAX_STAR = 10;

/**
 * 获取星级对应的属性加成比例（小数）
 * @param {number} star - 当前星级 (0-10)
 * @returns {number} 加成比例（如 5 星 = 0.25，10 星 = 0.50）
 */
export function getStarBonus(star) {
  return Math.min(Math.max(0, star), MAX_STAR) * 0.05;
}

/**
 * 获取升星消耗
 * @param {number} currentStar - 当前星级
 * @returns {{ sameNameEquip: number, starFragments: number }}
 */
export function getStarCost(currentStar) {
  const s = Math.min(Math.max(0, currentStar), MAX_STAR - 1);
  return {
    sameNameEquip: Math.ceil((s + 1) / 2),
    starFragments: (s + 1) * 15,
  };
}

/**
 * 检查是否可以升星
 * @param {Object} state - 游戏状态
 * @param {string} equipId - 装备ID
 * @returns {{ ok: boolean, reason?: string, cost?: { type: string, count: number, display: string }, sameNameCount?: number, star?: number }}
 */
export function canStarUp(state, equipId) {
  const s = normalizeState(state);
  const equip = getEquipment(s).find(e => e.id === equipId);
  if (!equip) return { ok: false, reason: '装备不存在' };

  const star = equip.star || 0;
  if (star >= MAX_STAR) return { ok: false, reason: '已达满星', star };

  const sc = getStarCost(star);
  const equipName = equip.name;
  const sameNameCount = s.equipment.filter(e => e.name === equipName && e.id !== equipId).length;
  const hasFragments = (s.inventory?.starFragments || 0) >= sc.starFragments;
  const hasSameName = sameNameCount >= sc.sameNameEquip;

  if (hasSameName || hasFragments) {
    // 优先展示碎片消耗，如果有足够碎片
    const useFragments = hasFragments;
    return {
      ok: true,
      star,
      sameNameCount,
      cost: useFragments
        ? { type: 'fragments', count: sc.starFragments, display: `${sc.starFragments}碎片` }
        : { type: 'sameName', count: sc.sameNameEquip, display: `同名×${sc.sameNameEquip}` },
    };
  }

  return {
    ok: false,
    reason: `需要同名装备×${sc.sameNameEquip}(当前${sameNameCount})或星辰碎片×${sc.starFragments}`,
    star,
    sameNameCount,
  };
}

/**
 * 执行装备升星
 * @param {Object} state - 游戏状态
 * @param {string} equipId - 装备ID
 * @param {boolean} [useFragments=false] - 是否使用星辰碎片（而非同名装备）
 * @returns {Object|null} 新状态，失败返回 null
 */
export function starUp(state, equipId, useFragments = false) {
  const s = normalizeState(state);
  const equip = s.equipment.find(e => e.id === equipId);
  if (!equip) return null;

  const star = equip.star || 0;
  if (star >= MAX_STAR) return null;

  const sc = getStarCost(star);
  const newStar = star + 1;

  if (useFragments) {
    const frags = s.inventory?.starFragments || 0;
    if (frags < sc.starFragments) return null;

    const scale = 1 + newStar * 0.05;
    const newEquip = s.equipment.map(e => {
      if (e.id !== equipId) return e;
      const updatedAffixes = Array.isArray(e.fixed_affixes)
        ? e.fixed_affixes.map(a => {
            const newValue = Math.floor(a.value * scale);
            return { ...a, value: newValue, label: a.label.replace(/\d+(\.\d+)?/, m => String(newValue)) };
          })
        : e.fixed_affixes;
      return { ...e, star: newStar, fixed_affixes: updatedAffixes };
    });

    return {
      ...s,
      equipment: newEquip,
      inventory: { ...s.inventory, starFragments: frags - sc.starFragments },
    };
  }

  // 使用同名装备升星
  const equipName = equip.name;
  const sameNameCandidates = s.equipment.filter(e => e.name === equipName && e.id !== equipId);
  if (sameNameCandidates.length < sc.sameNameEquip) return null;

  const consumed = new Set(sameNameCandidates.slice(0, sc.sameNameEquip).map(e => e.id));
  const scale = 1 + newStar * 0.05;
  const newEquip = s.equipment
    .filter(e => !consumed.has(e.id))
    .map(e => {
      if (e.id !== equipId) return e;
      const updatedAffixes = Array.isArray(e.fixed_affixes)
        ? e.fixed_affixes.map(a => {
            const newValue = Math.floor(a.value * scale);
            return { ...a, value: newValue, label: a.label.replace(/\d+(\.\d+)?/, m => String(newValue)) };
          })
        : e.fixed_affixes;
      return { ...e, star: newStar, fixed_affixes: updatedAffixes };
    });

  return { ...s, equipment: newEquip };
}
