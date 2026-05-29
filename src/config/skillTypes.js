// ============================================================
// 水浒好汉传 — 共享枚举与常量定义
// 战斗系统整改 V2.0.0 — 状态效果/角色/技能/目标/被动触发
// ============================================================

/** 状态效果类型枚举 */
export const StatusEffectType = Object.freeze({
  STUN:    'stun',     // 眩晕：跳过行动
  DOT:     'dot',      // 中毒：回合末扣血
  SHIELD:  'shield',   // 护盾：吸收伤害
  TAUNT:   'taunt',    // 嘲讽：强制攻击来源
  BERSERK: 'berserk',  // 狂暴：低血量攻击提升
  HEAL:    'heal',     // 治疗：即时回血
  DEBUFF:  'debuff',   // 减益：降低属性
  BUFF:    'buff',     // 增益：提升属性
});

/** 标准战斗角色类型 */
export const RoleType = Object.freeze({
  ASSAULT: 'assault',  // 突击：HP最低目标，击杀额外行动
  GUARD:   'guard',    // 护卫：HP最高目标，保护低HP队友
  COMMAND: 'command',  // 号令：HP最高目标，每3回合全队buff
  MAGIC:   'magic',    // 法术：DEF最低目标，技能伤害+20%
});

/** 技能效果类型 */
export const SkillType = Object.freeze({
  DAMAGE: 'damage',
  HEAL:   'heal',
  BUFF:   'buff',
  DEBUFF: 'debuff',
  SHIELD: 'shield',
  TAUNT:  'taunt',
  DOT:    'dot',
  STUN:   'stun',
});

/** 技能目标类型 */
export const TargetType = Object.freeze({
  SINGLE:    'single',
  AOE:       'aoe',
  ALLY_ALL:  'ally_all',
  SELF:      'self',
});

/** 被动技能触发条件 */
export const PassiveTrigger = Object.freeze({
  ON_KILL:       'on_kill',
  ON_HIT:        'on_hit',
  ON_LOW_HP:     'on_low_hp',
  ON_ALLY_DEATH: 'on_ally_death',
  PASSIVE:       'passive',
});
