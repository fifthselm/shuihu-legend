// ============================================================
// 水浒好汉传 — 职业角色行为模块
// 4种标准角色：突击/护卫/号令/法术
// 提供角色分类映射 + 差异化战斗行为策略
// ============================================================

import { RoleType } from "../config/skillTypes.js";

// ============================================================
// 角色文本分类函数
// ============================================================

/**
 * 将碎片化 role 文本映射为4种标准 RoleType
 * 关键词匹配规则（按优先级）：
 *   含"输出/刺客/射手/弓手/突击/爆发/连击/武将/AOE" → ASSAULT
 *   含"坦克/护卫/防御/反伤/肉盾/护盾" → GUARD
 *   含"辅助/控制/指挥/治疗/医/资源/阵法" → COMMAND
 *   含"法术/法师/毒/火/水/雷/风" → MAGIC
 *   无法匹配 → 默认 ASSAULT
 *
 * @param {string} roleText - 原始角色描述文本
 * @returns {string} RoleType 枚举值
 */
export function classifyRole(roleText) {
  if (!roleText || typeof roleText !== "string") return RoleType.ASSAULT;

  const text = roleText.toLowerCase();

  // 按优先级匹配（先匹配更具体的守卫/辅助/法术，最后默认突击）

  // 守卫类：坦克/护卫/防御/反伤/肉盾/护盾
  if (/坦克|护卫|防御|反伤|肉盾|护盾/.test(text)) {
    return RoleType.GUARD;
  }

  // 号令类：辅助/控制/指挥/治疗/医/资源/阵法/保护
  if (/辅助|控制|指挥|治疗|医|资源|阵法|保护|号令|加速|执法|文书|裁缝|造船|兽医|会计|金石/.test(text)) {
    return RoleType.COMMAND;
  }

  // 法术类：法术/法师/毒/火/水/雷/风
  if (/法术|法师|毒|火|水|雷|风/.test(text)) {
    return RoleType.MAGIC;
  }

  // 默认突击类：输出/刺客/射手/弓手/突击/爆发/连击/武将/AOE/单体/群体/双刀/双戟/远程/平衡/精准/单挑/肉搏/狂战/盗匪/敏捷/游走/盗/赌徒/力士/相扑/霸王/豹子/虎/龙/夜叉/判官/花/鬼/贼/寇/始祖/差役
  // 实际上任何未匹配的都归突击
  return RoleType.ASSAULT;
}

// ============================================================
// 角色行为策略表
// ============================================================

/**
 * 4种标准角色的差异化战斗行为策略
 * 每个策略对象包含：selectTarget, onKill, onProtect, onRoundTick, calcDamageBonus
 */
export const ROLE_BEHAVIORS = {
  /** 突击：HP最低目标，击杀后30%概率额外行动 */
  [RoleType.ASSAULT]: {
    /**
     * 选择HP最低的敌人
     */
    selectTarget(actor, enemies) {
      if (!enemies || enemies.length === 0) return null;
      const alive = enemies.filter((e) => e.hp > 0);
      if (alive.length === 0) return null;
      return alive.reduce((a, b) => (a.hp < b.hp ? a : b));
    },

    /**
     * 击杀后30%概率触发额外行动
     * @returns {boolean} 是否触发额外行动
     */
    onKill(actor, combat) {
      return Math.random() < 0.3;
    },

    /** @returns {null} 突击无保护行为 */
    onProtect(actor, allies, damageToAlly, allyHp) {
      return null;
    },

    /** 突击无周期性buff */
    onRoundTick(actor, allies, round) {
      return null;
    },

    /** 突击无技能伤害加成 */
    calcDamageBonus(baseDmg) {
      return baseDmg;
    },
  },

  /** 护卫：HP最高目标，50%概率替低HP队友承伤 */
  [RoleType.GUARD]: {
    /**
     * 选择HP最高的敌人
     */
    selectTarget(actor, enemies) {
      if (!enemies || enemies.length === 0) return null;
      const alive = enemies.filter((e) => e.hp > 0);
      if (alive.length === 0) return null;
      return alive.reduce((a, b) => (a.hp > b.hp ? a : b));
    },

    /** @returns {boolean} 护卫通过onProtect处理 */
    onKill(actor, combat) {
      return false;
    },

    /**
     * 50%概率替HP < 50% maxHp 的最低HP队友承受伤害
     * @returns {{ redirectTo: object, reducedDamage?: number } | null}
     */
    onProtect(actor, allies, damageToAlly, allyHp) {
      // 找出HP < 50% maxHp 的存活队友
      const lowHpAllies = allies.filter(
        (a) => a.hp > 0 && a.id !== actor.id && a.maxHp > 0 && a.hp / a.maxHp < 0.5
      );
      if (lowHpAllies.length === 0) return null;

      // 50%概率触发保护
      if (Math.random() >= 0.5) return null;

      // 选择HP最低的队友
      const protectTarget = lowHpAllies.reduce((a, b) => (a.hp < b.hp ? a : b));
      return { redirectTo: protectTarget };
    },

    /** 护卫无周期性buff */
    onRoundTick(actor, allies, round) {
      return null;
    },

    /** 护卫无技能伤害加成 */
    calcDamageBonus(baseDmg) {
      return baseDmg;
    },
  },

  /** 号令：HP最高目标，每3回合给全队+10%全属性buff */
  [RoleType.COMMAND]: {
    /**
     * 选择HP最高的敌人
     */
    selectTarget(actor, enemies) {
      if (!enemies || enemies.length === 0) return null;
      const alive = enemies.filter((e) => e.hp > 0);
      if (alive.length === 0) return null;
      return alive.reduce((a, b) => (a.hp > b.hp ? a : b));
    },

    /** @returns {boolean} 号令通过onRoundTick处理 */
    onKill(actor, combat) {
      return false;
    },

    /** 号令无保护行为 */
    onProtect(actor, allies, damageToAlly, allyHp) {
      return null;
    },

    /**
     * 每3回合（round % 3 === 0）给全队+10%全属性buff（持续1回合）
     * @returns {{ type: string, atkPct: number, defPct: number, remaining: number } | null}
     */
    onRoundTick(actor, allies, round) {
      if (round % 3 !== 0) return null;
      return {
        type: "buff",
        atkPct: 10,
        defPct: 10,
        spdPct: 10,
        remaining: 1,
      };
    },

    /** 号令无技能伤害加成 */
    calcDamageBonus(baseDmg) {
      return baseDmg;
    },
  },

  /** 法术：DEF最低目标，技能伤害+20% */
  [RoleType.MAGIC]: {
    /**
     * 选择DEF最低的敌人
     */
    selectTarget(actor, enemies) {
      if (!enemies || enemies.length === 0) return null;
      const alive = enemies.filter((e) => e.hp > 0);
      if (alive.length === 0) return null;
      return alive.reduce((a, b) => ((a.def || 0) < (b.def || 0) ? a : b));
    },

    /** @returns {boolean} 法术无onKill行为 */
    onKill(actor, combat) {
      return false;
    },

    /** 法术无保护行为 */
    onProtect(actor, allies, damageToAlly, allyHp) {
      return null;
    },

    /** 法术无周期性buff */
    onRoundTick(actor, allies, round) {
      return null;
    },

    /**
     * 法术角色技能伤害+20%
     * @param {number} baseDmg - 基础伤害
     * @returns {number} 加成后伤害
     */
    calcDamageBonus(baseDmg) {
      return baseDmg * 1.2;
    },
  },
};
