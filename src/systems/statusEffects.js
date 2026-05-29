// ============================================================
// 水浒好汉传 — 状态效果引擎
// 实现8种状态效果的纯函数引擎：眩晕/中毒/护盾/嘲讽/狂暴/治疗/减益/增益
// 遵循"纯函数+不可变数据"模式
// ============================================================

import { StatusEffectType } from "../config/skillTypes.js";

// ============================================================
// 工厂函数：创建状态效果对象
// ============================================================

/**
 * 创建一个新的状态效果对象
 * @param {string} type - StatusEffectType 枚举值
 * @param {object} params - 效果参数（取决于类型）
 * @returns {object} StatusEffect 对象
 */
export function createEffect(type, params = {}) {
  const base = {
    type,
    remaining: params.remaining || 1,
    source: params.source || "",
  };

  switch (type) {
    case StatusEffectType.STUN:
      return { ...base, remaining: params.remaining || 1 };
    case StatusEffectType.DOT:
      return { ...base, dmgPct: params.dmgPct || 0.04, remaining: params.remaining || 3 };
    case StatusEffectType.SHIELD:
      return { ...base, amount: params.amount || 0, remaining: params.remaining || 2 };
    case StatusEffectType.TAUNT:
      return { ...base, remaining: params.remaining || 2 };
    case StatusEffectType.BERSERK:
      return { ...base, atkBonus: params.atkBonus || 50, remaining: params.remaining || 999 };
    case StatusEffectType.BUFF:
      return {
        ...base,
        atkPct: params.atkPct || 0,
        defPct: params.defPct || 0,
        spdPct: params.spdPct || 0,
        atkFlat: params.atkFlat || 0,
        defFlat: params.defFlat || 0,
        remaining: params.remaining || 2,
      };
    case StatusEffectType.DEBUFF:
      return {
        ...base,
        atkPct: params.atkPct || 0,
        defPct: params.defPct || 0,
        spdPct: params.spdPct || 0,
        atkFlat: params.atkFlat || 0,
        defFlat: params.defFlat || 0,
        remaining: params.remaining || 2,
      };
    case StatusEffectType.HEAL:
      return { ...base, healPct: params.healPct || 0, remaining: 0 };
    default:
      return base;
  }
}

// ============================================================
// 应用状态效果
// ============================================================

/**
 * 将状态效果应用到单位上
 * - 同类型护盾取 max 值（不叠加）
 * - 其余效果直接追加
 * @param {object} unit - BattleUnit 对象
 * @param {object} effect - StatusEffect 对象
 */
export function applyStatus(unit, effect) {
  if (!unit.statusEffects) {
    unit.statusEffects = [];
  }

  if (effect.type === StatusEffectType.SHIELD) {
    // 同类型护盾取最大值，不叠加
    const existingIdx = unit.statusEffects.findIndex(
      (e) => e.type === StatusEffectType.SHIELD && e.source === effect.source
    );
    if (existingIdx >= 0) {
      if (effect.amount > unit.statusEffects[existingIdx].amount) {
        unit.statusEffects[existingIdx] = effect;
      }
      return;
    }
    // 不同来源的护盾也取最大值
    const anyShield = unit.statusEffects.find((e) => e.type === StatusEffectType.SHIELD);
    if (anyShield) {
      if (effect.amount > anyShield.amount) {
        const idx = unit.statusEffects.indexOf(anyShield);
        unit.statusEffects[idx] = effect;
      }
      return;
    }
  }

  unit.statusEffects.push(effect);
}

// ============================================================
// 行动前处理：眩晕跳过 / 嘲讽重定向 / 狂暴被动检测
// ============================================================

/**
 * 处理单位行动前检查
 * 优先级：stun > taunt > 正常行动
 * @param {object} unit - BattleUnit 对象
 * @returns {{ skipAction: boolean, targetOverride: string|null }}
 */
export function processPreAction(unit) {
  const result = { skipAction: false, targetOverride: null };

  if (!unit.statusEffects || unit.statusEffects.length === 0) {
    return result;
  }

  // 检查眩晕（优先级最高）
  const stunEffect = unit.statusEffects.find(
    (e) => e.type === StatusEffectType.STUN && e.remaining > 0
  );
  if (stunEffect) {
    result.skipAction = true;
    return result;
  }

  // 检查狂暴被动触发（HP < 30% 自动激活）
  const berserkEffect = unit.statusEffects.find(
    (e) => e.type === StatusEffectType.BERSERK
  );
  if (berserkEffect && unit.hp > 0 && unit.maxHp > 0) {
    const hpRatio = unit.hp / unit.maxHp;
    if (hpRatio < 0.3 && !unit._berserkActive) {
      // 激活狂暴：攻击力+50%
      unit._berserkActive = true;
      if (!unit._baseAtk) unit._baseAtk = unit.atk;
      unit.atk = Math.floor(unit._baseAtk * (1 + berserkEffect.atkBonus / 100));
    }
  }

  // 检查嘲讽（强制目标重定向）
  const tauntEffect = unit.statusEffects.find(
    (e) => e.type === StatusEffectType.TAUNT && e.remaining > 0
  );
  if (tauntEffect) {
    result.targetOverride = tauntEffect.source;
  }

  return result;
}

// ============================================================
// 伤害护盾吸收
// ============================================================

/**
 * 护盾伤害吸收：先于HP扣除
 * 多个护盾按 amount 从大到小排序，依次扣除
 * @param {object} unit - BattleUnit 对象
 * @param {number} damage - 原始伤害值
 * @returns {{ modifiedDamage: number, remainingShield: number, logs: string[] }}
 */
export function applyDamageShield(unit, damage) {
  const logs = [];
  let remainingDamage = damage;
  let totalShield = 0;

  if (!unit.statusEffects || unit.statusEffects.length === 0) {
    return { modifiedDamage: remainingDamage, remainingShield: 0, logs };
  }

  // 找出所有护盾并按amount从大到小排序
  const shields = unit.statusEffects
    .filter((e) => e.type === StatusEffectType.SHIELD && e.amount > 0 && e.remaining > 0)
    .sort((a, b) => b.amount - a.amount);

  for (const shield of shields) {
    totalShield += shield.amount;
    if (remainingDamage <= 0) break;

    if (shield.amount >= remainingDamage) {
      const absorbed = remainingDamage;
      shield.amount -= remainingDamage;
      remainingDamage = 0;
      logs.push(`🛡 ${unit.name} 的护盾吸收了 ${absorbed} 点伤害！`);
      break;
    } else {
      remainingDamage -= shield.amount;
      logs.push(`🛡 ${unit.name} 的护盾吸收了 ${shield.amount} 点伤害（护盾破碎）`);
      shield.amount = 0;
    }
  }

  // 清除已消耗的护盾
  unit.statusEffects = unit.statusEffects.filter(
    (e) => !(e.type === StatusEffectType.SHIELD && e.amount <= 0)
  );

  return {
    modifiedDamage: remainingDamage,
    remainingShield: unit.statusEffects
      .filter((e) => e.type === StatusEffectType.SHIELD)
      .reduce((sum, e) => sum + e.amount, 0),
    logs,
  };
}

// ============================================================
// 回合结束处理：DOT扣血 / buff递减 / 过期清理
// ============================================================

/**
 * 回合结束处理所有单位的状态效果
 * - DOT 类型：扣除 maxHp * dmgPct
 * - 所有效果 remaining--
 * - 过期效果（remaining <= 0）：BUFF/DEBUFF 恢复 _base 属性，BERSERK 恢复 atk，SHIELD 清除
 * @param {object[]} allUnits - 所有 BattleUnit 数组
 * @returns {{ allUnits: object[], logs: string[] }}
 */
export function processRoundEnd(allUnits) {
  const logs = [];

  for (const unit of allUnits) {
    if (!unit.statusEffects || unit.statusEffects.length === 0) continue;
    if (unit.hp <= 0) continue;

    // DOT 扣血
    const dotEffects = unit.statusEffects.filter(
      (e) => e.type === StatusEffectType.DOT && e.remaining > 0
    );
    for (const dot of dotEffects) {
      const dmg = Math.floor((unit.maxHp || unit.hp) * (dot.dmgPct || 0.04));
      unit.hp = Math.max(0, unit.hp - dmg);
      logs.push(`☠ ${unit.name} 受到中毒伤害 -${dmg} 点`);
    }

    // 所有效果 remaining--
    const expiredEffects = [];
    for (let i = unit.statusEffects.length - 1; i >= 0; i--) {
      const effect = unit.statusEffects[i];
      effect.remaining--;

      if (effect.remaining <= 0) {
        expiredEffects.push(effect);
        unit.statusEffects.splice(i, 1);
      }
    }

    // 过期效果恢复
    for (const expired of expiredEffects) {
      switch (expired.type) {
        case StatusEffectType.BUFF:
          // 恢复增益属性到基线
          if (unit._baseAtk !== undefined) unit.atk = unit._baseAtk;
          if (unit._baseDef !== undefined) unit.def = unit._baseDef;
          if (unit._baseSpeed !== undefined) unit.speed = unit._baseSpeed;
          logs.push(`${unit.name} 的增益效果已过期`);
          break;
        case StatusEffectType.DEBUFF:
          // 恢复减益属性到基线
          if (unit._baseAtk !== undefined) unit.atk = unit._baseAtk;
          if (unit._baseDef !== undefined) unit.def = unit._baseDef;
          if (unit._baseSpeed !== undefined) unit.speed = unit._baseSpeed;
          logs.push(`${unit.name} 的减益效果已过期`);
          break;
        case StatusEffectType.BERSERK:
          // 恢复狂暴攻击力
          if (unit._baseAtk !== undefined) unit.atk = unit._baseAtk;
          unit._berserkActive = false;
          logs.push(`${unit.name} 的狂暴状态结束`);
          break;
        case StatusEffectType.SHIELD:
          logs.push(`${unit.name} 的护盾已消散`);
          break;
        case StatusEffectType.STUN:
          logs.push(`${unit.name} 从眩晕中恢复`);
          break;
        case StatusEffectType.TAUNT:
          logs.push(`${unit.name} 不再受嘲讽影响`);
          break;
        default:
          break;
      }
    }
  }

  return { allUnits, logs };
}

// ============================================================
// 便捷查询函数
// ============================================================

/**
 * 检查单位是否被眩晕
 * @param {object} unit - BattleUnit 对象
 * @returns {boolean}
 */
export function isStunned(unit) {
  if (!unit.statusEffects || unit.statusEffects.length === 0) return false;
  return unit.statusEffects.some(
    (e) => e.type === StatusEffectType.STUN && e.remaining > 0
  );
}

/**
 * 获取嘲讽来源（第一个TAUNT效果的source）
 * @param {object} unit - BattleUnit 对象
 * @returns {string|null} 嘲讽来源ID，无则返回 null
 */
export function getTauntSource(unit) {
  if (!unit.statusEffects || unit.statusEffects.length === 0) return null;
  const taunt = unit.statusEffects.find(
    (e) => e.type === StatusEffectType.TAUNT && e.remaining > 0
  );
  return taunt ? taunt.source : null;
}
