// 水浒好汉传 — 装备经验系统 (GDD 5.1.3)
// 装备获取经验值，exp→等级，每级exp = 当前等级 × 100

/** 内部：计算等级和当前等级内剩余经验 */
function calcLevel(equip) {
  const exp = equip.exp || 0;
  let level = 1;
  let remaining = exp;
  while (remaining >= level * 100) {
    remaining -= level * 100;
    level++;
  }
  return { level, remaining };
}

/**
 * 从 exp 计算装备经验等级（纯数字）
 */
export function getEquipLevel(equip) {
  return calcLevel(equip).level;
}

/**
 * 获取升级所需经验信息
 * 返回 { current, needed, remaining }
 *   current:   当前等级内已累积经验
 *   needed:    升到下一级所需总经验
 *   remaining: 还需多少经验升级
 */
export function getExpToNext(equip) {
  const { level, remaining } = calcLevel(equip);
  const needed = level * 100;
  return { current: remaining, needed, remaining: needed - remaining };
}

/**
 * 给指定装备增加经验值
 */
export function addEquipExp(state, equipId, exp) {
  const equip = state.equipment.find(e => e.id === equipId);
  if (!equip) return false;
  if (equip.exp == null) equip.exp = 0;
  equip.exp += exp;
  return true;
}

/**
 * 喂食：将 foodIds 装备的经验 100% 转移给 targetId 装备
 * 被吃掉的装备从装备列表中移除
 */
export function feedEquip(state, targetId, foodIds) {
  const target = state.equipment.find(e => e.id === targetId);
  if (!target) return { success: false, reason: '目标装备不存在' };

  let totalExp = 0;
  for (const foodId of foodIds) {
    const food = state.equipment.find(e => e.id === foodId);
    if (!food) continue;
    if (food.id === targetId) continue;
    totalExp += food.exp || 0;
    const idx = state.equipment.indexOf(food);
    state.equipment.splice(idx, 1);
  }

  if (totalExp === 0) return { success: false, reason: '没有有效的食物装备' };

  if (target.exp == null) target.exp = 0;
  target.exp += totalExp;

  return { success: true, totalExp };
}
