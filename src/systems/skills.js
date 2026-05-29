// ============================================================
// 水浒好汉传 — 好汉技能系统 (Sprint 7 + V2.0重构)
// ============================================================
// 优先读取 hero.skills.active 结构化数据
// 不存在时回退到 SKILL_TABLE 通用模板

export const SKILL_TABLE = {
  "坦克": { name: "铁壁", effect: "def_boost", value: 30, desc: "提升30%防御2回合", cooldown: 3 },
  "战士": { name: "猛击", effect: "bonus_dmg", value: 50, desc: "造成额外50%伤害", cooldown: 3 },
  "狂战": { name: "狂暴", effect: "atk_boost", value: 40, desc: "提升40%攻击2回合", cooldown: 4 },
  "突击": { name: "突袭", effect: "first_strike", value: 30, desc: "首回合额外攻击+30%", cooldown: 3 },
  "射手": { name: "连珠", effect: "multi_hit", value: 2, desc: "攻击2次", cooldown: 4 },
  "辅助": { name: "鼓舞", effect: "team_heal", value: 15, desc: "全体恢复15%HP", cooldown: 5 },
  "法师": { name: "天雷", effect: "aoe_dmg", value: 40, desc: "对全体敌人造成40%伤害", cooldown: 5 },
};

// 将英雄的详细角色映射为技能角色类型
function mapHeroRole(role) {
  if (!role) return null;
  if (role.includes("坦克") || role === "护卫") return "坦克";
  if (role.includes("辅助") || role.includes("控制") || role.includes("资源") || role.includes("保护") || role.includes("阵法师") || role === "号令") return "辅助";
  if (role.includes("法术") || role.includes("火系") || role.includes("毒系") || role.includes("水战") || role.includes("AOE")) return "法师";
  if (role.includes("狂战") || role.includes("爆发") || role.includes("群体")) return "狂战";
  if (role.includes("突击") || role.includes("连击") || role.includes("双刀")) return "突击";
  if (role.includes("射手") || role.includes("远程") || role.includes("弓手") || role.includes("三叉戟")) return "射手";
  if (role.includes("战士") || role.includes("单体") || role.includes("武将") || role.includes("平衡")) return "战士";
  return null;
}

/** 获取英雄的技能定义（优先结构化数据，回退到通用模板） */
export function getHeroSkill(hero) {
  // 优先使用结构化技能数据
  if (hero.skills && hero.skills.active && hero.skills.active.type) {
    return hero.skills.active;
  }
  // 回退到旧版 SKILL_TABLE 映射
  const skillRole = mapHeroRole(hero.role);
  if (!skillRole) return null;
  const genericSkill = SKILL_TABLE[skillRole];
  if (!genericSkill) return null;
  // 转换为新格式
  return {
    name: genericSkill.name,
    type: mapEffectToType(genericSkill.effect),
    value: genericSkill.value,
    cooldown: genericSkill.cooldown,
    desc: genericSkill.desc,
    _legacyEffect: genericSkill.effect, // 保留旧effect类型供回退逻辑使用
  };
}

/** 将旧版 effect 字符串映射为新的 SkillType */
function mapEffectToType(effect) {
  const map = {
    bonus_dmg: "damage",
    def_boost: "buff",
    atk_boost: "buff",
    first_strike: "damage",
    multi_hit: "damage",
    team_heal: "heal",
    aoe_dmg: "damage",
  };
  return map[effect] || "damage";
}

/** 检查技能是否冷却完毕 */
export function isSkillReady(hero, turn, lastSkillTurn) {
  const skill = getHeroSkill(hero);
  if (!skill) return false;
  // CD=0 表示怒气驱动或其他条件驱动，不依赖回合冷却
  if (skill.cooldown === 0) {
    // 林冲的怒气机制：检查 _rage 是否满3层
    if (hero._rage !== undefined && hero._rage >= 3) return true;
    // 其他CD=0的机制（如被动触发）：不由 isSkillReady 控制
    return false;
  }
  if (lastSkillTurn == null || lastSkillTurn === 0) return true;
  return turn - lastSkillTurn >= skill.cooldown;
}

// ============================================================
// 新版技能调用：useHeroSkill（支持8种技能类型）
// ============================================================

/**
 * 使用英雄技能（V2.0 - 支持结构化技能数据）
 * 优先读取 hero.skills.active，不存在时回退到 SKILL_TABLE
 *
 * @param {object} hero - 英雄对象（需包含 id, name, role, skills）
 * @param {object[]} allies - 己方单位数组
 * @param {object[]} enemies - 敌方单位数组
 * @param {number} turn - 当前回合数
 * @returns {object|null} SkillResult { type, target, dmgMultiplier, logs, ... }
 */
export function useHeroSkill(hero, allies, enemies, turn) {
  const skill = getHeroSkill(hero);
  if (!skill) return null;

  // 如果只有旧格式的 _legacyEffect 而没有新 type，回退到旧版 useSkill
  if (skill._legacyEffect && (!skill.type || skill._legacyEffect)) {
    return useSkillLegacy(hero, allies, enemies, turn, skill);
  }

  // 新版结构化技能处理
  const result = {
    skillName: skill.name,
    type: skill.type,
    target: skill.target || "single",
    value: skill.value || 0,
    logs: [],
    dmgMultiplier: 1,
    extraHits: 0,
    healAmount: 0,
    shieldAmount: 0,
    stunRemaining: 0,
    dotDmgPct: 0,
    dotRemaining: 0,
    buffAtkPct: 0,
    buffDefPct: 0,
    debuffAtkPct: 0,
    debuffDefPct: 0,
    tauntSource: null,
    aoeDmg: false,
  };

  switch (skill.type) {
    case "damage":
      // 武松的150%×3段伤害特殊处理
      if (hero.id === "wu_song" && skill.value === 150) {
        result.dmgMultiplier = skill.value / 100;
        result.extraHits = 2; // 2次额外 = 总计3段
        result.logs.push(`【${skill.name}】${hero.name}发动景阳冈三连击！`);
      } else {
        result.dmgMultiplier = skill.value / 100;
        result.logs.push(`【${skill.name}】${hero.name}发动攻击！`);
      }
      if (skill.target === "aoe") result.aoeDmg = true;
      break;

    case "heal":
      result.healAmount = skill.value;
      if (skill.target === "ally_all") {
        for (const ally of allies) {
          if (ally.hp <= 0) continue;
          const healAmt = Math.floor(ally.maxHp * skill.value / 100);
          ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
        }
        result.logs.push(`【${skill.name}】${hero.name}治疗全队，恢复${skill.value}%HP！`);
      } else {
        // 单体治疗：选HP最低的队友
        const lowestAlly = allies.filter(a => a.hp > 0).reduce((a, b) => a.hp < b.hp ? a : b);
        if (lowestAlly) {
          const healAmt = Math.floor(lowestAlly.maxHp * skill.value / 100);
          lowestAlly.hp = Math.min(lowestAlly.maxHp, lowestAlly.hp + healAmt);
          result.logs.push(`【${skill.name}】${hero.name}治疗${lowestAlly.name}，恢复${skill.value}%HP！`);
        }
      }
      break;

    case "buff":
      result.buffAtkPct = skill.value;
      result.buffDefPct = skill.value;
      result.logs.push(`【${skill.name}】${hero.name}获得增益，属性+${skill.value}%！`);
      break;

    case "debuff":
      result.debuffAtkPct = skill.value;
      result.debuffDefPct = skill.value;
      result.logs.push(`【${skill.name}】${hero.name}对敌人施加减益，攻防-${skill.value}%！`);
      break;

    case "shield":
      result.shieldAmount = skill.value;
      result.logs.push(`【${skill.name}】${hero.name}获得护盾！`);
      break;

    case "taunt":
      result.tauntSource = hero.id;
      result.logs.push(`【${skill.name}】${hero.name}嘲讽敌人！`);
      break;

    case "dot":
      result.dotDmgPct = skill.value / 100; // 将百分比转为小数
      result.dotRemaining = 3;
      result.logs.push(`【${skill.name}】${hero.name}对敌人施加中毒！`);
      break;

    case "stun":
      result.stunRemaining = skill.value;
      result.logs.push(`【${skill.name}】${hero.name}使敌人眩晕${skill.value}回合！`);
      break;

    default:
      result.logs.push(`【${skill.name}】${hero.name}使用了技能（未知类型:${skill.type}）`);
      break;
  }

  return result;
}

// ============================================================
// 旧版技能调用（回退兼容 - 原有 useSkill 逻辑）
// ============================================================

/** 使用旧版技能（回退兼容） */
export function useSkill(hero, allies, enemies, turn) {
  const skill = getHeroSkill(hero);
  if (!skill) return null;

  // 如果新版结构化技能可用，使用新版
  if (skill.type && !skill._legacyEffect) {
    return useHeroSkill(hero, allies, enemies, turn);
  }

  return useSkillLegacy(hero, allies, enemies, turn, skill);
}

/** 旧版技能内部实现 */
function useSkillLegacy(hero, allies, enemies, turn, skill) {
  const effect = skill._legacyEffect || skill.effect;
  if (!effect) return null;

  const result = {
    skillName: skill.name,
    effect: effect,
    value: skill.value,
    desc: skill.desc,
    logs: [],
    dmgMultiplier: 1,
    extraHits: 0,
    healAllies: 0,
    buffTarget: null,
    buffType: null,
    buffValue: 0,
    aoeDmg: false,
  };

  switch (effect) {
    case "bonus_dmg":
      result.dmgMultiplier = 1 + skill.value / 100;
      result.logs.push(`【${skill.name}】${hero.name}发动猛击！`);
      break;
    case "def_boost":
      result.buffType = "def_boost";
      result.buffValue = 1 + skill.value / 100;
      result.buffTarget = hero;
      result.logs.push(`【${skill.name}】${hero.name}提升${skill.value}%防御（2回合）`);
      break;
    case "atk_boost":
      result.buffType = "atk_boost";
      result.buffValue = 1 + skill.value / 100;
      result.buffTarget = hero;
      result.logs.push(`【${skill.name}】${hero.name}提升${skill.value}%攻击（2回合）`);
      break;
    case "first_strike":
      result.dmgMultiplier = 1 + skill.value / 100;
      result.logs.push(`【${skill.name}】${hero.name}发动突袭！`);
      break;
    case "multi_hit":
      result.extraHits = skill.value - 1;
      result.logs.push(`【${skill.name}】${hero.name}连珠射击！`);
      break;
    case "team_heal":
      result.healAllies = skill.value;
      for (const ally of allies) {
        if (ally.hp <= 0) continue;
        const healAmount = Math.floor(ally.maxHp * skill.value / 100);
        ally.hp = Math.min(ally.maxHp, ally.hp + healAmount);
      }
      result.logs.push(`【${skill.name}】${hero.name}鼓舞全军，恢复${skill.value}%HP！`);
      break;
    case "aoe_dmg":
      result.aoeDmg = true;
      result.dmgMultiplier = skill.value / 100;
      result.logs.push(`【${skill.name}】${hero.name}召唤天雷！`);
      break;
    default:
      break;
  }

  return result;
}

export { mapHeroRole };
