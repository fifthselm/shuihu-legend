// ============================================================
// 水浒好汉传 V1.5.6 — 属性叠加全局规则与递减机制（cap.js）
// 基于GDD第八章8.5「属性叠加全局规则与递减机制」
// ============================================================
//
// 三大铁律：
//   1. 加法叠加原则：所有百分比属性加成均为加法叠加
//   2. 全局上限原则：单角色总百分比加成硬上限+400%（即最终属性最高5倍）
//   3. 递减优先原则：高价值加成源必须引入递减机制
//
// 11个加成源清单：
//   heroStar / building / equip（装备池） / bond / pet / resonance
//   / title / prestige / rebirth / vip / pvp
//
// 所有加成源归入统一的 bonuses 对象传递

// ============================================================
// 全局常量
// ============================================================

/** 单角色总百分比加成硬上限（+400%，即最终属性最高为基础属性的5倍） */
export const GLOBAL_MAX_BONUS = 4.0;

/** 装备加成共享池上限（+80%） */
export const EQUIP_POOL_MAX = 0.80;

/** 装备强化最高贡献（+30%，强化+10时+25%按比例折算） */
export const ENHANCE_MAX_CONTRIBUTION = 0.30;

/** 装备升星最高贡献（+30%，10星时+50%折算为+30%） */
export const STAR_MAX_CONTRIBUTION = 0.30;

/** 套装效果最高贡献（+20%） */
export const SET_MAX_CONTRIBUTION = 0.20;

// ============================================================
// 核心：计算所有加成后的最终属性
// ============================================================

/**
 * 计算所有加成后的最终属性，强制不超过+400%硬上限。
 *
 * @param {number} baseAttr - 基础属性值
 * @param {object} bonuses - 各加成池百分比（小数形式，如0.70表示+70%）
 *   @param {number} bonuses.heroStar    - 好汉升星加成
 *   @param {number} bonuses.building    - 建筑加成
 *   @param {number} bonuses.equip       - 装备加成池（已含合并后值，见calcEquipPool）
 *   @param {number} bonuses.bond        - 羁绊加成
 *   @param {number} bonuses.pet         - 宠物加成
 *   @param {number} bonuses.resonance   - 兽魂共鸣加成（已取前3强，见calcResonanceBonus）
 *   @param {number} bonuses.title       - 称号加成
 *   @param {number} bonuses.prestige    - 声望（聚义武学精进）加成
 *   @param {number} bonuses.rebirth     - 轮回值加成（已递减后，见calcRebirthDecay）
 * @param {string} type - 属性类型 'attack' | 'defense' | 'hp' | 'speed' | 'crit'
 * @returns {object} { final: number, baseAttr: number, totalPct: number, capped: boolean, overflow: number, overflowConverted: object }
 */
export function applyCap(baseAttr, bonuses = {}, type = 'attack') {
  // 汇总所有加成池
  const totalPct = (
    (bonuses.heroStar || 0) +
    (bonuses.building || 0) +
    (bonuses.equip || 0) +
    (bonuses.bond || 0) +
    (bonuses.pet || 0) +
    (bonuses.resonance || 0) +
    (bonuses.title || 0) +
    (bonuses.prestige || 0) +
    (bonuses.rebirth || 0)
  );

  // 检查是否超过硬上限
  const cappedPct = Math.min(totalPct, GLOBAL_MAX_BONUS);
  const capped = totalPct > GLOBAL_MAX_BONUS;
  const overflow = Math.max(0, totalPct - GLOBAL_MAX_BONUS);

  // 溢出转化（仅当实际溢出时计算）
  let overflowConverted = { hp: 0, def: 0, resist: 0 };
  if (capped && overflow > 0) {
    overflowConverted = calcOverflow(overflow);
  }

  // 计算最终属性
  const final = Math.floor(baseAttr * (1 + cappedPct));

  return {
    final,
    baseAttr,
    totalPct,
    cappedPct,
    capped,
    overflow,
    overflowConverted,
  };
}

// ============================================================
// 装备加成共享池（上限+80%）
// ============================================================

/**
 * 计算装备加成共享池，装备强化/升星/套装效果合并，上限+80%。
 *
 * @param {number} enhancePct - 装备强化贡献百分比（小数）
 * @param {number} starPct - 装备升星贡献百分比（小数）
 * @param {number} setPct - 套装效果贡献百分比（小数）
 * @returns {object} { total: number, capped: boolean, detail: { enhance, star, set } }
 */
export function calcEquipPool(enhancePct = 0, starPct = 0, setPct = 0) {
  const enhance = Math.min(enhancePct, ENHANCE_MAX_CONTRIBUTION);
  const star = Math.min(starPct, STAR_MAX_CONTRIBUTION);
  const set = Math.min(setPct, SET_MAX_CONTRIBUTION);
  const sum = enhance + star + set;
  const total = Math.min(sum, EQUIP_POOL_MAX);
  return {
    total,
    capped: sum > EQUIP_POOL_MAX,
    detail: { enhance, star, set },
  };
}

// ============================================================
// 兽魂共鸣取前3强规则
// ============================================================

/**
 * 兽魂共鸣取前3强：排序取前3，第4+减半。
 *
 * @param {number[]} resonances - 共鸣加成百分比数组（小数形式）
 * @returns {object} { total: number, top3: number[], rest: number[], detail: string }
 */
export function calcResonanceBonus(resonances = []) {
  if (!Array.isArray(resonances) || resonances.length === 0) {
    return { total: 0, top3: [], rest: [] };
  }

  // 从高到低排序
  const sorted = [...resonances].sort((a, b) => b - a);

  // 前3完全生效
  const top3 = sorted.slice(0, 3);
  // 第4及以后减半
  const rest = sorted.slice(3);

  const total = top3.reduce((s, v) => s + v, 0) +
    rest.reduce((s, v) => s + v * 0.5, 0);

  return {
    total,
    top3,
    rest,
    detail: `前3: +${(top3.reduce((s, v) => s + v, 0) * 100).toFixed(0)}% + 其余×0.5: +${(rest.reduce((s, v) => s + v * 0.5, 0) * 100).toFixed(0)}% = +${(total * 100).toFixed(0)}%`,
  };
}

// ============================================================
// 轮回值分段递减
// ============================================================

/**
 * 轮回值分段递减计算。
 *   0-10点: 每点+2.0% → 区间最高+20%
 *   11-20点: 每点+1.5% → 区间最高+15%（累计+35%）
 *   21-50点: 每点+1.0% → 区间最高+30%（累计+65%）
 *   51-100点: 每点+0.5% → 区间最高+25%（累计+90%）
 *   101+点: 每点+0.25% → 无上限但趋近+100%
 *
 * @param {number} rebirthValue - 累计轮回值点数
 * @returns {object} { total: number, breakdown: { range: string, points: number, perPointRate: string, subtotal: number }[], detail: string }
 */
export function calcRebirthDecay(rebirthValue = 0) {
  const rv = Math.max(0, Math.floor(rebirthValue));
  let remaining = rv;
  let total = 0;
  const breakdown = [];

  const segments = [
    { range: '0-10', max: 10, perPoint: 0.02, label: '+2.0%/点' },
    { range: '11-20', max: 10, perPoint: 0.015, label: '+1.5%/点' },
    { range: '21-50', max: 30, perPoint: 0.01, label: '+1.0%/点' },
    { range: '51-100', max: 50, perPoint: 0.005, label: '+0.5%/点' },
    { range: '101+', max: Infinity, perPoint: 0.0025, label: '+0.25%/点' },
  ];

  for (const seg of segments) {
    if (remaining <= 0) break;
    const points = Math.min(remaining, seg.max);
    const subtotal = points * seg.perPoint;
    total += subtotal;
    breakdown.push({
      range: seg.range,
      points,
      perPointRate: seg.label,
      subtotal: parseFloat(subtotal.toFixed(4)),
    });
    remaining -= points;
  }

  return {
    total,
    breakdown,
    detail: `轮回值${rv}点 → 总加成+${(total * 100).toFixed(0)}%`,
  };
}

// ============================================================
// BOSS韧性机制（V1.5.5新增）
// ============================================================

/**
 * 计算BOSS韧性效果。
 *   - 暴击伤害减免：BOSS受到的暴击伤害额外-30%
 *   - 累计抗性：BOSS每受到一次暴击，暴击抗性+5%（最高+25%）
 *   - 韧性恢复：BOSS每回合结束时暴击抗性-5%（最低归零）
 *
 * @param {boolean} isBoss - 是否为BOSS敌人
 * @param {number} [critCount=0] - 当前累计受到暴击次数
 * @param {number} [currentResist=0] - 当前暴击抗性（0-25）
 * @returns {object} { critDamageMultiplier: number, resistGain: number, resistRecovery: number }
 */
export function calcBossResilience(isBoss, critCount = 0, currentResist = 0) {
  if (!isBoss) {
    // 非BOSS敌人无韧性效果
    return {
      critDamageMultiplier: 1.0,   // 暴击倍率不变
      resistGain: 0,
      resistRecovery: 0,
      newResist: 0,
    };
  }

  // 暴击伤害减免：暴击2.0x → 实际1.7x（-30%）
  const critDamageMultiplier = 0.7;

  // 累计抗性：每受一次暴击 +5%
  const resistGain = Math.min(critCount * 0.05, 0.25);

  // 韧性恢复：每回合 -5%
  const resistRecovery = Math.max(currentResist - 0.05, 0);

  // 综合抗性（最大值+25%）
  const newResist = Math.min(Math.max(0, resistGain - resistRecovery), 0.25);

  return {
    critDamageMultiplier,
    resistGain,
    resistRecovery,
    newResist,
  };
}

// ============================================================
// 属性溢出转化规则
// ============================================================

/**
 * 属性溢出转化：当总加成超过+400%硬上限时，超出部分自动转化。
 *   溢出值 ÷ 10 = 额外HP加成%
 *   溢出值 ÷ 20 = 额外DEF加成%
 *   溢出值 ÷ 20 = 额外抗性加成%
 *
 * @param {number} excess - 溢出百分比（小数形式，如0.50表示+50%）
 * @param {number} [baseAttr] - 基础属性（保留参数，兼容性）
 * @returns {object} { hp: number, def: number, resist: number }
 */
export function calcOverflow(excess, baseAttr) {
  // _baseAttr参数保留用于未来扩展，暂不参与计算
  return {
    hp: excess / 10,      // 溢出÷10 → HP加成
    def: excess / 20,     // 溢出÷20 → DEF加成
    resist: excess / 20,  // 溢出÷20 → 抗性加成
  };
}

// ============================================================
// 穿透替代无视防御（V1.5.5修正）
// ============================================================

/**
 * 穿透替代无视防御：全系统"无视防御N%" → "穿透防御N%×0.5"。
 *
 * @param {number} ignoreDefPct - 原无视防御百分比（小数形式，如0.30表示30%）
 * @returns {number} 穿透值（小数形式，如0.15表示穿透15%）
 */
export function calcPenetration(ignoreDefPct = 0) {
  return ignoreDefPct * 0.5;
}

// ============================================================
// 便捷：从游戏状态构建完整的 bonuses 对象
// ============================================================

/**
 * 从游戏状态构建所有加成池的 bonuses 对象。
 * 这是一个便捷函数，供各系统调用以统一获取加成数据。
 *
 * @param {object} state - 游戏状态（要求包含team/building/bond/pet/rebirth等字段）
 * @returns {object} bonuses - 标准的11加成池对象（小数形式）
 */
export function buildBonuses(state) {
  // 注意：此函数需要从各子系统导入计算函数
  // 为避免循环依赖，各调用方应自行构建 bonuses 对象
  // 此处提供空实现作为默认回退
  return {
    heroStar: 0,
    building: 0,
    equip: 0,
    bond: 0,
    pet: 0,
    resonance: 0,
    title: 0,
    prestige: 0,
    rebirth: 0,
  };
}

// ============================================================
// 导出到全局命名空间
// ============================================================

if (typeof window !== "undefined") {
  window.ShuihuGame = window.ShuihuGame || {};
  window.ShuihuGame.applyCap = applyCap;
  window.ShuihuGame.calcEquipPool = calcEquipPool;
  window.ShuihuGame.calcResonanceBonus = calcResonanceBonus;
  window.ShuihuGame.calcRebirthDecay = calcRebirthDecay;
  window.ShuihuGame.calcBossResilience = calcBossResilience;
  window.ShuihuGame.calcOverflow = calcOverflow;
  window.ShuihuGame.calcPenetration = calcPenetration;
}
