// ============================================================
// 水浒好汉传 — 战斗系统（关卡制+回合制）
// ============================================================

import { normalizeState as normalizeGameState } from "./state.js";
import { applyFormationBonus } from "./formation.js";
import { runTurnBasedBattle } from "./combat.js";
import { getHeroSkill, isSkillReady, useSkill, useHeroSkill } from "./skills.js";
import { checkActiveSet, applySetBonus } from "./equipSets.js";
import { randomStoneType, ENCHANT_STONE_TYPES } from "./enchant.js";
import { applyCap, calcBossResilience, calcPenetration } from "./cap.js";
import { StatusEffectType, RoleType } from "../config/skillTypes.js";
import { createEffect, applyStatus, processPreAction, processRoundEnd, applyDamageShield, isStunned, getTauntSource } from "./statusEffects.js";
import { classifyRole, ROLE_BEHAVIORS } from "./roles.js";

// ============================================================
// 战力计算
// ============================================================
export function calculatePower(hero) {
  const atk = Number(hero.atk) || 0;
  const hp = Number(hero.hp) || 0;
  const level = Number(hero.level) || 1;
  return Math.floor(atk * 3 + hp * 1.5 + level * 10);
}

// ============================================================
// 敌人模板
// ============================================================
const NORMAL_TEMPLATES = [
  { name: "巡山喽啰", baseHp: 80,  baseAtk: 15, baseDef: 4,  baseSpeed: 7 },
  { name: "山寨头目", baseHp: 140, baseAtk: 22, baseDef: 8,  baseSpeed: 8 },
  { name: "衙门捕快", baseHp: 110, baseAtk: 18, baseDef: 6,  baseSpeed: 10 },
  { name: "流寇匪首", baseHp: 170, baseAtk: 26, baseDef: 10, baseSpeed: 7 },
  { name: "贪官家丁", baseHp: 100, baseAtk: 16, baseDef: 5,  baseSpeed: 9 },
  { name: "野狼凶兽", baseHp: 90,  baseAtk: 20, baseDef: 3,  baseSpeed: 13 },
  { name: "绿林豪贼", baseHp: 130, baseAtk: 21, baseDef: 7,  baseSpeed: 8 },
  { name: "铁甲护卫", baseHp: 190, baseAtk: 14, baseDef: 14, baseSpeed: 5 },
  { name: "暗器高手", baseHp: 95,  baseAtk: 24, baseDef: 4,  baseSpeed: 14 },
];

const BOSS_TEMPLATES = [
  { name: "高俅",       baseHp: 500, baseAtk: 50, baseDef: 25, baseSpeed: 12 },
  { name: "童贯",       baseHp: 450, baseAtk: 55, baseDef: 20, baseSpeed: 14 },
  { name: "蔡京",       baseHp: 600, baseAtk: 40, baseDef: 30, baseSpeed: 8 },
  { name: "杨戬",       baseHp: 520, baseAtk: 48, baseDef: 22, baseSpeed: 13 },
  { name: "方腊",       baseHp: 700, baseAtk: 60, baseDef: 28, baseSpeed: 15 },
  { name: "田虎",       baseHp: 650, baseAtk: 55, baseDef: 25, baseSpeed: 12 },
  { name: "王庆",       baseHp: 600, baseAtk: 52, baseDef: 24, baseSpeed: 14 },
  { name: "辽国大将",   baseHp: 550, baseAtk: 45, baseDef: 26, baseSpeed: 10 },
  { name: "祝朝奉",     baseHp: 480, baseAtk: 42, baseDef: 22, baseSpeed: 11 },
  { name: "曾头市教头", baseHp: 500, baseAtk: 50, baseDef: 20, baseSpeed: 16 },
  // Sprint 4 — 水浒反派扩充 10→20
  { name: "西门庆",     baseHp: 420, baseAtk: 38, baseDef: 18, baseSpeed: 11 },
  { name: "蒋门神",     baseHp: 500, baseAtk: 48, baseDef: 22, baseSpeed: 10 },
  { name: "祝彪",       baseHp: 460, baseAtk: 44, baseDef: 20, baseSpeed: 13 },
  { name: "曾涂",       baseHp: 480, baseAtk: 50, baseDef: 21, baseSpeed: 14 },
  { name: "栾廷玉",     baseHp: 620, baseAtk: 56, baseDef: 28, baseSpeed: 13 },
  { name: "史文恭",     baseHp: 680, baseAtk: 62, baseDef: 26, baseSpeed: 16 },
  { name: "李固",       baseHp: 400, baseAtk: 35, baseDef: 16, baseSpeed: 12 },
  { name: "殷天锡",     baseHp: 440, baseAtk: 42, baseDef: 19, baseSpeed: 11 },
  { name: "牛二",       baseHp: 430, baseAtk: 40, baseDef: 15, baseSpeed: 10 },
  { name: "陆谦",       baseHp: 410, baseAtk: 38, baseDef: 20, baseSpeed: 15 },
];

// ============================================================
// 关卡敌人生成（9普通 + 1精英/BOSS）
// ============================================================
export function generateStageEnemies(stageNum) {
  const stage = Math.max(1, Math.floor(Number(stageNum)) || 1);
  const scale = 1 + (stage - 1) * 0.05;  // 数值仿真修正：8%→5%
  const isMilestone = stage % 5 === 0;
  const milBonus = isMilestone ? 1.2 : 1;
  const enemies = [];

  for (let i = 0; i < 9; i++) {
    const t = NORMAL_TEMPLATES[i % NORMAL_TEMPLATES.length];
    const eliteScale = (i === 4 || i === 7) ? 1.3 : 1;
    const prefix = eliteScale > 1 ? "凶悍" : "";
    enemies.push({
      id: `s${stage}_n${i}`,
      name: prefix + t.name,
      maxHp: Math.floor(t.baseHp * scale * eliteScale * milBonus),
      hp: Math.floor(t.baseHp * scale * eliteScale * milBonus),
      atk: Math.floor(t.baseAtk * scale * eliteScale * milBonus),
      def: Math.floor(t.baseDef * scale * milBonus),
      speed: Math.floor(t.baseSpeed * scale),
      side: "enemy", isElite: eliteScale > 1, isBoss: false,
    });
  }

  const isBoss = stage % 10 === 0;
  if (isBoss) {
    const t = BOSS_TEMPLATES[(stage / 10 - 1) % BOSS_TEMPLATES.length];
    enemies.push({
      id: `s${stage}_boss`,
      name: "【BOSS】" + t.name,
      maxHp: Math.floor(t.baseHp * scale * 1.3 * milBonus),
      hp: Math.floor(t.baseHp * scale * 1.3 * milBonus),
      atk: Math.floor(t.baseAtk * scale * 1.3 * milBonus),
      def: Math.floor(t.baseDef * scale * 1.3 * milBonus),
      speed: Math.floor(t.baseSpeed * scale),
      side: "enemy", isElite: true, isBoss: true,
    });
  } else {
    const t = NORMAL_TEMPLATES[stage % NORMAL_TEMPLATES.length];
    enemies.push({
      id: `s${stage}_elite`,
      name: "精英" + t.name,
      maxHp: Math.floor(t.baseHp * scale * 2.2 * milBonus),
      hp: Math.floor(t.baseHp * scale * 2.2 * milBonus),
      atk: Math.floor(t.baseAtk * scale * 1.6 * milBonus),
      def: Math.floor(t.baseDef * scale * 1.3 * milBonus),
      speed: Math.floor(t.baseSpeed * scale * 1.1),
      side: "enemy", isElite: true, isBoss: false,
    });
  }

  return enemies;
}

// ============================================================
// 初始化关卡
// ============================================================
export function initStage(state, stageNum) {
  const enemies = generateStageEnemies(stageNum);
  return {
    ...state,
    battle: {
      stage: stageNum, wave: 0, waves: enemies, totalWaves: 10,
      status: "idle", logs: [`第 ${stageNum} 关 · 共 10 波`, `第 1 波: ${enemies[0]?.name}`],
      _combat: null,
    },
  };
}

// ============================================================
// 工具
// ============================================================
function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }

function heroToUnit(hero, idx, state) {
  const unit = {
    id: hero.id || `h${idx}`,
    name: hero.name || `好汉${idx}`,
    side: "ally",
    role: hero.role || "",
    combatRole: hero.combatRole || classifyRole(hero.role || ""),
    maxHp: Number(hero.hp) || 200,
    hp: Number(hero.hp) || 200,
    atk: Number(hero.atk) || 30,
    def: Number(hero.def) || 10,
    speed: Number(hero.speed) || 10,
    level: Number(hero.level) || 1,
    crit: typeof hero.crit === "number" ? hero.crit : 15,
    equipped: hero.equipped || "",
    statusEffects: [],
  };

  // 装备套装加成
  if (state) {
    const setBonus = checkActiveSet(state, hero.id);
    if (setBonus) {
      applySetBonus(unit, setBonus);
      unit._setBonus = setBonus;
    }
  }

  // 保存基础属性用于 buff 重置
  unit._baseAtk = unit.atk;
  unit._baseDef = unit.def;

  // V2.0: 传递技能数据和怒气
  unit._skills = hero.skills || null;
  unit._rage = hero._rage || 0;

  return unit;
}

// ============================================================
// 逐回合战斗 — 每次调用推进一回合
// ============================================================

/**
 * 推进一回合战斗
 * @returns {{ phase: "fighting"|"done", victory: boolean|null, logs: string[], rewards, progress, stageResult?, enemy? }}
 */
export function tickBattle(state) {
  if (!state.battle) state.battle = {};

  // 没有关卡数据则初始化
  if (!state.battle.waves || state.battle.waves.length === 0) {
    const stageNum = state.progress?.currentStageId || state.progress?.highestStageCleared + 1 || 1;
    const init = initStage(state, stageNum);
    Object.assign(state.battle, init.battle);
  }

  const battle = state.battle;

  // 初始化当前敌人的战斗
  if (!battle._combat || battle._combat.phase === "done") {
    const wave = battle.wave ?? 0;
    const enemy = battle.waves?.[wave];
    if (!enemy) return { phase: "done", victory: false, logs: ["无敌人数据"], rewards: { silver: 0, exp: 0, items: [], enchantStones: {} }, progress: 0 };

    const team = Array.isArray(state.team) ? state.team : [];
    const allies = (team.length > 0 ? team : [{ name: "梁山新兵", hp: 200, atk: 25, def: 8, speed: 8, level: 1 }])
      .slice(0, 4).map((h, i) => heroToUnit(h, i, state));

    // 阵型加成（站位+角色+阵型三重）
    applyFormationBonus(allies, state);

    const maxRounds = 12 + Math.floor((battle.stage || 1) / 5);
    battle._combat = {
      phase: "fighting",
      allies,
      enemy: { ...enemy, statusEffects: [], crit: enemy.crit || 15 },
      currentRound: 0,
      maxRounds,
      logs: [`${enemy.name} 出现！`],
      rewards: { silver: 0, exp: 0, items: [], enchantStones: {} },
    };
    return {
      phase: "fighting", victory: null,
      logs: [...battle._combat.logs],
      rewards: { silver: 0, exp: 0, items: [], enchantStones: {} },
      progress: 0, enemy: enemy.name,
    };
  }

  // 推进一回合
  return advanceRound(state);
}

function advanceRound(state) {
  const combat = state.battle._combat;
  combat.currentRound += 1;
  const round = combat.currentRound;

  // ---- 初始化技能状态 ----
  if (!combat._skillState) {
    combat._skillState = { lastSkill: {} };
  }

  // ---- 初始化BOSS韧性状态 ----
  if (combat.enemy.isBoss && !combat._bossResilience) {
    combat._bossResilience = {
      critCount: 0,       // 累计受到暴击次数
      currentResist: 0,   // 当前暴击抗性 0-25%
    };
  }

  // ---- Buff 过期处理 ----
  for (const ally of combat.allies) {
    if (ally._buff && ally._buff.remaining > 0) {
      ally._buff.remaining--;
      if (ally._buff.remaining <= 0) {
        if (ally._buff.type === "def_boost") {
          ally.def = ally._baseDef || ally.def;
          combat.logs.push(`${ally.name} 的【铁壁】效果结束`);
        } else if (ally._buff.type === "atk_boost") {
          ally.atk = ally._baseAtk || ally.atk;
          combat.logs.push(`${ally.name} 的【狂暴】效果结束`);
        }
        delete ally._buff;
      }
    }
  }

  // ---- V2.0: 回合开始 — 状态效果行动前检查 ----
  for (const ally of combat.allies) {
    if (ally.hp <= 0) continue;
    const preAction = processPreAction(ally);
    if (preAction.skipAction) {
      ally._skipAction = true;
      combat.logs.push(`${ally.name} 被眩晕，跳过本回合行动！`);
    }
    if (preAction.targetOverride) {
      ally._targetOverride = preAction.targetOverride;
    }
  }
  // V2.0: 敌方单位行动前检查
  const enemyUnit = combat.enemy;
  if (enemyUnit.hp > 0) {
    const enemyPreAction = processPreAction(enemyUnit);
    if (enemyPreAction.skipAction) {
      enemyUnit._skipAction = true;
      combat.logs.push(`${enemyUnit.name} 被眩晕，跳过本回合行动！`);
    }
    if (enemyPreAction.targetOverride) {
      enemyUnit._targetOverride = enemyPreAction.targetOverride;
    }
  }

  const allyUnits = combat.allies.filter(u => u.hp > 0);
  if (enemyUnit.hp <= 0) {
    return finishFight(state, true);
  }
  if (allyUnits.length === 0) {
    return finishFight(state, false);
  }

  // 按速度排序行动
  const units = [...allyUnits, enemyUnit].filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);
  for (const actor of units) {
    if (actor.hp <= 0) continue;

    // V2.0: 检查是否被跳过（眩晕）
    if (actor._skipAction) {
      delete actor._skipAction;
      continue;
    }

    // V2.0: 确定目标列表（考虑嘲讽重定向）
    let targets;
    if (actor._targetOverride && actor.side === "ally") {
      // 被嘲讽：攻击来源
      const tauntTarget = combat.allies.find(a => a.id === actor._targetOverride);
      targets = tauntTarget ? [tauntTarget] : [enemyUnit].filter(u => u.hp > 0);
      delete actor._targetOverride;
    } else {
      targets = actor.side === "ally" ? [enemyUnit].filter(u => u.hp > 0) : allyUnits;
    }
    if (targets.length === 0) break;

    // V2.0: 角色目标选择
    const actorRole = classifyRole(actor.role || actor.combatRole || "");
    const behavior = ROLE_BEHAVIORS[actorRole] || ROLE_BEHAVIORS[RoleType.ASSAULT];
    const target = behavior.selectTarget(actor, targets);
    if (!target || target.hp <= 0) continue;

    // ---- 好汉技能判定 ----
    let skillResult = null;
    if (actor.side === "ally") {
      const lastTurn = combat._skillState.lastSkill[actor.id] ?? 0;
      const heroProxy = {
        id: actor.id,
        name: actor.name,
        role: actor.role,
        skills: actor._skills,
        _rage: actor._rage,
      };
      // V2.0: 优先使用useHeroSkill
      if (isSkillReady(heroProxy, round, lastTurn)) {
        // 检查英雄是否有结构化技能数据
        const hasStructuredSkill = heroProxy.skills && heroProxy.skills.active && heroProxy.skills.active.type;
        if (hasStructuredSkill) {
          skillResult = useHeroSkill(heroProxy, combat.allies, [combat.enemy], round);
        } else {
          skillResult = useSkill(heroProxy, combat.allies, [combat.enemy], round);
        }
        if (skillResult) {
          combat._skillState.lastSkill[actor.id] = round;
          combat.logs.push(...skillResult.logs);
          // V2.0: 怒气驱动技能（CD=0）释放后清空怒气
          if (heroProxy._rage >= 3) {
            heroProxy._rage = 0;
            actor._rage = 0;
          }
        }
      }
    }

    // ---- 执行攻击（或技能效果） ----
    if (skillResult) {
      // V2.0: 新版结构化技能处理
      if (skillResult.type && !skillResult.effect) {
        switch (skillResult.type) {
          case "damage": {
            const hits = 1 + (skillResult.extraHits || 0);
            let skillTargets = skillResult.aoeDmg ? targets.filter(t => t.hp > 0) : [target];
            for (const st of skillTargets) {
              if (st.hp <= 0) continue;
              for (let h = 0; h < hits; h++) {
                if (st.hp <= 0) break;
                const critChance = (actor.crit || 15) / 100;
                const crit = Math.random() < critChance;
                const variance = rand(0.8, 1.2);
                const mult = skillResult.dmgMultiplier || 1;
                let critMult = crit ? 1.8 : 1;
                let defenseMult = 0.55; // V2.0: 基础防御系数 0.55
                if (enemyUnit.isBoss && crit) {
                  critMult = 1.8 * calcBossResilience(true, combat._bossResilience.critCount).critDamageMultiplier;
                  combat._bossResilience.critCount++;
                }
                defenseMult = 0.55 + calcPenetration(0); // V2.0: 穿透叠加
                // V2.0: 法术伤害加成
                let baseDmg = Math.max(1, Math.floor((actor.atk * variance * mult - st.def * defenseMult) * critMult));
                baseDmg = behavior.calcDamageBonus(baseDmg);
                // V2.0: 护盾吸收
                const shieldResult = applyDamageShield(st, baseDmg);
                combat.logs.push(...shieldResult.logs);
                st.hp = Math.max(0, st.hp - shieldResult.modifiedDamage);
                const actualDmg = shieldResult.modifiedDamage;

                const killed = st.hp <= 0;
                if (crit || killed || h === hits - 1) {
                  const hitTag = hits > 1 ? `(${h + 1}/${hits})` : "";
                  combat.logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${st.name} -${actualDmg}${hitTag}${killed ? " 💀" : ""}`);
                }
                if (st.hp <= 0 && behavior.onKill(actor, combat)) {
                  combat.logs.push(`⚡ ${actor.name} 触发额外行动！`);
                  // 额外攻击一次
                  const nextTarget = behavior.selectTarget(actor, targets.filter(t => t.hp > 0));
                  if (nextTarget && nextTarget.hp > 0) {
                    const extraCrit = Math.random() < ((actor.crit || 15) / 100);
                    const extraVar = rand(0.8, 1.2);
                    let extraCritMult = extraCrit ? 1.8 : 1;
                    let extraDefMult = 0.55 + calcPenetration(0);
                    if (enemyUnit.isBoss && extraCrit) {
                      extraCritMult = 1.8 * calcBossResilience(true, combat._bossResilience.critCount).critDamageMultiplier;
                      combat._bossResilience.critCount++;
                    }
                    let extraDmg = Math.max(1, Math.floor((actor.atk * extraVar - nextTarget.def * extraDefMult) * extraCritMult));
                    extraDmg = behavior.calcDamageBonus(extraDmg);
                    const extraShield = applyDamageShield(nextTarget, extraDmg);
                    combat.logs.push(...extraShield.logs);
                    nextTarget.hp = Math.max(0, nextTarget.hp - extraShield.modifiedDamage);
                    combat.logs.push(`${extraCrit ? "【暴击】" : ""}${actor.name} 额外→ ${nextTarget.name} -${extraShield.modifiedDamage}${nextTarget.hp <= 0 ? " 💀" : ""}`);
                  }
                }
              }
            }
            break;
          }
          case "heal": {
            // 治疗已在 useHeroSkill 中完成
            break;
          }
          case "buff": {
            // 对目标施加buff状态效果
            const buffEffect = createEffect(StatusEffectType.BUFF, {
              remaining: 2,
              atkPct: skillResult.buffAtkPct || 0,
              defPct: skillResult.buffDefPct || 0,
              source: actor.id,
            });
            if (!actor._baseAtk) actor._baseAtk = actor.atk;
            if (!actor._baseDef) actor._baseDef = actor.def;
            actor.atk = Math.floor(actor.atk * (1 + (skillResult.buffAtkPct || 0) / 100));
            actor.def = Math.floor(actor.def * (1 + (skillResult.buffDefPct || 0) / 100));
            applyStatus(actor, buffEffect);
            combat.logs.push(`${actor.name} 获得了增益效果！`);
            break;
          }
          case "debuff": {
            // 对敌人施加debuff
            const debuffEffect = createEffect(StatusEffectType.DEBUFF, {
              remaining: 2,
              atkPct: skillResult.debuffAtkPct || 0,
              defPct: skillResult.debuffDefPct || 0,
              source: actor.id,
            });
            applyStatus(enemyUnit, debuffEffect);
            enemyUnit.atk = Math.floor(enemyUnit.atk * (1 - (skillResult.debuffAtkPct || 0) / 100));
            enemyUnit.def = Math.floor(enemyUnit.def * (1 - (skillResult.debuffDefPct || 0) / 100));
            combat.logs.push(`${enemyUnit.name} 被施加了减益效果！`);
            break;
          }
          case "shield": {
            // 护盾已通过 useHeroSkill 返回 shieldAmount，在battle.js中应用
            const shieldAmt = Math.floor(actor.atk * (skillResult.shieldAmount || 200) / 100);
            const shieldEffect = createEffect(StatusEffectType.SHIELD, {
              remaining: 2,
              amount: shieldAmt,
              source: actor.id,
            });
            applyStatus(actor, shieldEffect);
            combat.logs.push(`🛡 ${actor.name} 获得 ${shieldAmt} 点护盾！`);
            break;
          }
          case "taunt": {
            const tauntEffect = createEffect(StatusEffectType.TAUNT, {
              remaining: 2,
              source: actor.id,
            });
            applyStatus(enemyUnit, tauntEffect);
            combat.logs.push(`${actor.name} 嘲讽了 ${enemyUnit.name}！`);
            break;
          }
          case "dot": {
            const dotEffect = createEffect(StatusEffectType.DOT, {
              remaining: skillResult.dotRemaining || 3,
              dmgPct: skillResult.dotDmgPct || 0.04,
              source: actor.id,
            });
            applyStatus(target, dotEffect);
            combat.logs.push(`☠ ${target.name} 中毒了！持续${dotEffect.remaining}回合`);
            break;
          }
          case "stun": {
            const stunEffect = createEffect(StatusEffectType.STUN, {
              remaining: skillResult.stunRemaining || 2,
              source: actor.id,
            });
            // AOE眩晕：选2个随机敌人
            if (skillResult.target === "aoe") {
              const aliveEnemies = targets.filter(t => t.hp > 0);
              const shuffled = aliveEnemies.sort(() => Math.random() - 0.5);
              const stunTargets = shuffled.slice(0, 2);
              for (const st of stunTargets) {
                applyStatus(st, createEffect(StatusEffectType.STUN, {
                  remaining: skillResult.stunRemaining || 2,
                  source: actor.id,
                }));
                combat.logs.push(`💫 ${st.name} 被眩晕 ${skillResult.stunRemaining || 2} 回合！`);
              }
            } else {
              applyStatus(target, stunEffect);
              combat.logs.push(`💫 ${target.name} 被眩晕 ${skillResult.stunRemaining || 2} 回合！`);
            }
            break;
          }
          default:
            combat.logs.push(`${actor.name} 使用了未知技能类型: ${skillResult.type}`);
            break;
        }
      } else if (skillResult.buffType) {
        // 旧版Buff技能回退逻辑
        if (skillResult.buffType === "def_boost") {
          if (!actor._baseDef) actor._baseDef = actor.def;
          actor.def = Math.floor(actor.def * skillResult.buffValue);
        } else if (skillResult.buffType === "atk_boost") {
          if (!actor._baseAtk) actor._baseAtk = actor.atk;
          actor.atk = Math.floor(actor.atk * skillResult.buffValue);
        }
        actor._buff = { type: skillResult.buffType, value: skillResult.buffValue, remaining: 2 };
      } else if (skillResult.healAllies > 0) {
        // 治疗已在 useSkill 中完成
      } else {
        // 旧版伤害技能
        const hits = 1 + (skillResult.extraHits || 0);
        for (let h = 0; h < hits; h++) {
          if (target.hp <= 0) break;
          const critChance = (actor.crit || 15) / 100;
          const crit = Math.random() < critChance;
          const variance = rand(0.8, 1.2);
          const mult = skillResult.dmgMultiplier || 1;
          let critMult = crit ? 1.8 : 1;
          let defenseMult = 0.55;
          if (enemyUnit.isBoss && crit) {
            critMult = 1.8 * calcBossResilience(true, combat._bossResilience.critCount).critDamageMultiplier;
            combat._bossResilience.critCount++;
          }
          defenseMult = 0.55 + calcPenetration(0);
          let dmg = Math.max(1, Math.floor((actor.atk * variance * mult - target.def * defenseMult) * critMult));
          dmg = behavior.calcDamageBonus(dmg);
          const shieldResult = applyDamageShield(target, dmg);
          combat.logs.push(...shieldResult.logs);
          target.hp = Math.max(0, target.hp - shieldResult.modifiedDamage);

          const killed = target.hp <= 0;
          if (crit || killed || h === hits - 1) {
            const hitTag = hits > 1 ? `(${h + 1}/${hits})` : "";
            combat.logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${target.name} -${shieldResult.modifiedDamage}${hitTag}${killed ? " 💀" : ""}`);
          }
        }
      }
    } else {
      // 普通攻击（V2.0: 新防御公式 + 角色暴击率 + 护盾）
      const critChance = (actor.crit || 15) / 100;
      const crit = Math.random() < critChance;
      const variance = rand(0.8, 1.2);
      let critMult = crit ? 1.8 : 1;
      let defenseMult = 0.55; // V2.0: 基础防御系数
      if (enemyUnit.isBoss && crit) {
        critMult = 1.8 * calcBossResilience(true, combat._bossResilience.critCount).critDamageMultiplier;
        combat._bossResilience.critCount++;
      }
      defenseMult = 0.55 + calcPenetration(0);
      let dmg = Math.max(1, Math.floor((actor.atk * variance - target.def * defenseMult) * critMult));
      dmg = behavior.calcDamageBonus(dmg);
      // V2.0: 护盾吸收
      const shieldResult = applyDamageShield(target, dmg);
      combat.logs.push(...shieldResult.logs);
      target.hp = Math.max(0, target.hp - shieldResult.modifiedDamage);

      const killed = target.hp <= 0;
      if (crit || killed) {
        combat.logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${target.name} -${shieldResult.modifiedDamage}${killed ? " 💀" : ""}`);
      }

      // V2.0: 怒气积累（受击+1层，林冲等英雄的怒气机制）
      if (target.side === "ally" && actor.side === "enemy" && target._rage !== undefined) {
        target._rage = (target._rage || 0) + 1;
        if (target._rage >= 3) {
          combat.logs.push(`💢 ${target.name} 怒气满溢！可释放技能`);
        }
      }

      // V2.0: 击杀后角色特殊行为
      if (killed && behavior.onKill(actor, combat)) {
        combat.logs.push(`⚡ ${actor.name} 触发额外行动！`);
        const nextTarget = behavior.selectTarget(actor, targets.filter(t => t.hp > 0));
        if (nextTarget && nextTarget.hp > 0) {
          const extraCrit = Math.random() < ((actor.crit || 15) / 100);
          const extraVar = rand(0.8, 1.2);
          let extraCritMult = extraCrit ? 1.8 : 1;
          let extraDefMult = 0.55 + calcPenetration(0);
          if (enemyUnit.isBoss && extraCrit) {
            extraCritMult = 1.8 * calcBossResilience(true, combat._bossResilience.critCount).critDamageMultiplier;
            combat._bossResilience.critCount++;
          }
          let extraDmg = Math.max(1, Math.floor((actor.atk * extraVar - nextTarget.def * extraDefMult) * extraCritMult));
          extraDmg = behavior.calcDamageBonus(extraDmg);
          const extraShield = applyDamageShield(nextTarget, extraDmg);
          combat.logs.push(...extraShield.logs);
          nextTarget.hp = Math.max(0, nextTarget.hp - extraShield.modifiedDamage);
          combat.logs.push(`${extraCrit ? "【暴击】" : ""}${actor.name} 额外→ ${nextTarget.name} -${extraShield.modifiedDamage}${nextTarget.hp <= 0 ? " 💀" : ""}`);
        }
      }

      // V2.0: 护卫保护逻辑（处理后置）
      if (actor.side === "enemy" && target.side === "ally" && target.hp > 0) {
        for (const ally of combat.allies) {
          if (ally.hp <= 0 || ally.id === target.id) continue;
          const allyRole = classifyRole(ally.role || ally.combatRole || "");
          const allyBehavior = ROLE_BEHAVIORS[allyRole];
          if (allyBehavior && allyBehavior.onProtect) {
            const protectResult = allyBehavior.onProtect(ally, combat.allies, dmg, target.hp);
            if (protectResult && protectResult.redirectTo) {
              combat.logs.push(`🛡 ${ally.name} 替 ${target.name} 承受了伤害！`);
            }
          }
        }
      }
    }

    if (enemyUnit.hp <= 0 || allyUnits.filter(u => u.hp > 0).length === 0) break;
  }

  // 每5回合输出汇总
  if (round % 5 === 0) {
    const allyAlive = allyUnits.filter(u => u.hp > 0).length;
    const enemyHp = enemyUnit.hp;
    combat.logs.push(`—— 第 ${round}/${combat.maxRounds} 回合 · 我方${allyAlive}人 · 敌方HP ${enemyHp} ——`);
  }

  // BOSS韧性恢复：每回合结束时暴击抗性-5%（最低归零）
  if (enemyUnit.isBoss && combat._bossResilience) {
    const res = calcBossResilience(true, combat._bossResilience.critCount, combat._bossResilience.currentResist);
    combat._bossResilience.currentResist = res.resistRecovery;
  }

  // V2.0: 回合结束 — 状态效果处理（DOT扣血/buff递减/过期清理）
  const endResult = processRoundEnd([...combat.allies, enemyUnit]);
  combat.logs.push(...endResult.logs);

  // V2.0: 号令角色每3回合全队buff
  for (const ally of combat.allies) {
    if (ally.hp <= 0) continue;
    const allyRole = classifyRole(ally.role || ally.combatRole || "");
    if (allyRole === RoleType.COMMAND) {
      const cmdBehavior = ROLE_BEHAVIORS[RoleType.COMMAND];
      const cmdResult = cmdBehavior.onRoundTick(ally, combat.allies, round);
      if (cmdResult) {
        for (const a of combat.allies) {
          if (a.hp <= 0) continue;
          if (!a._baseAtk) a._baseAtk = a.atk;
          if (!a._baseDef) a._baseDef = a.def;
          a.atk = Math.floor(a.atk * (1 + cmdResult.atkPct / 100));
          a.def = Math.floor(a.def * (1 + cmdResult.defPct / 100));
          const cmdBuff = createEffect(StatusEffectType.BUFF, {
            remaining: cmdResult.remaining,
            atkPct: cmdResult.atkPct,
            defPct: cmdResult.defPct,
            spdPct: cmdResult.spdPct,
            source: ally.id,
          });
          applyStatus(a, cmdBuff);
        }
        combat.logs.push(`📯 ${ally.name} 发动号令，全队属性+${cmdResult.atkPct}%（1回合）！`);
      }
    }
  }

  // 检查结束
  if (enemyUnit.hp <= 0) return finishFight(state, true);
  if (allyUnits.filter(u => u.hp > 0).length === 0) return finishFight(state, false);

  // 回合上限 — 敌人没死即失败
  if (round >= combat.maxRounds) {
    combat.logs.push(`—— 回合耗尽！未能击败${enemyUnit.name} ——`);
    return finishFight(state, false);
  }

  return {
    phase: "fighting", victory: null,
    logs: [...combat.logs],
    rewards: { silver: combat.rewards.silver, exp: combat.rewards.exp, items: [...combat.rewards.items], enchantStones: { ...combat.rewards.enchantStones } },
    progress: Math.floor(round / combat.maxRounds * 100),
  };
}

function finishFight(state, victory) {
  const combat = state.battle._combat;
  combat.phase = "done";
  const enemy = combat.enemy;
  const stage = state.battle.stage || 1;

  if (victory) {
    combat.logs.push(`🏆 击败 ${enemy.name}！`);
    const silver = randInt(20 + stage * 8, 50 + stage * 15);
    combat.rewards.silver += silver;
    combat.rewards.exp += Math.floor(10 + stage * 5);
    if (enemy.isBoss) {
      combat.rewards.silver += randInt(100, 300);
      combat.rewards.items.push("英雄碎片");
      combat.logs.push("✨ BOSS掉落: 英雄碎片！");
    } else if (enemy.isElite) {
      combat.rewards.silver += randInt(40, 120);
    }

    // 附魔石掉落（10%概率随机掉落）
    if (Math.random() < 0.1) {
      const stoneType = randomStoneType();
      const stoneInfo = ENCHANT_STONE_TYPES[stoneType];
      combat.rewards.enchantStones = combat.rewards.enchantStones || {};
      combat.rewards.enchantStones[stoneType] = (combat.rewards.enchantStones[stoneType] || 0) + 1;
      combat.logs.push(`💎 掉落：${stoneInfo.name}！`);
    }

    // 装备掉落（每波胜利有概率获得装备）
    if (!enemy.isBoss) {
      const isBoss = enemy.isBoss || false;
      const equipDropChance = isBoss ? 0.60 : 0.08 + (stage * 0.002);
      if (Math.random() < equipDropChance) {
        const qualities = ["common", "good", "rare"];
        const qualityWeights = isBoss ? [0.3, 0.45, 0.25] : [0.65, 0.28, 0.07];
        const r = Math.random();
        let qualityIdx = 0;
        let cumulative = 0;
        for (let i = 0; i < qualityWeights.length; i++) {
          cumulative += qualityWeights[i];
          if (r < cumulative) { qualityIdx = i; break; }
        }
        const quality = qualities[qualityIdx];
        const equipTypes = ["blade", "staff", "spear", "armor", "mount", "token", "item"];
        const type = equipTypes[Math.floor(Math.random() * equipTypes.length)];
        const equipNames = {
          blade: ["铁刀","钢刀","镔铁刀","泼风刀","青龙偃月刀"],
          staff: ["木棍","铁棍","镔铁棍","狼牙棒","降魔杵"],
          spear: ["长枪","铁枪","点钢枪","丈八矛","霸王枪"],
          armor: ["布甲","皮甲","锁子甲","铁甲","黄金甲"],
          mount: ["驽马","黄骠马","乌骓马","赤兔马","的卢"],
          token: ["令牌","将令","聚义令","天罡令","替天行道令"],
          item: ["护符","玉佩","宝珠","夜明珠","和氏璧"]
        };
        const nameIdx = qualityIdx < equipNames[type].length ? qualityIdx : equipNames[type].length - 1;
        const equipName = equipNames[type][nameIdx];
        const equipId = `${type}_${quality}_${Date.now().toString(36)}`;
        if (!combat.rewards.equipment) combat.rewards.equipment = [];
        combat.rewards.equipment.push({
          id: equipId, name: equipName, type, quality,
          level: 1, star: 0, exp: 0,
          fixed_affixes: [{ type: type === "armor" ? "hp" : "atk", value: Math.floor(10 + stage * 2), label: "" }],
          random_affixes: []
        });
        combat.rewards.items = combat.rewards.items || [];
        combat.rewards.items.push(`${equipName}(${quality === "rare" ? "精良" : quality === "good" ? "良品" : "凡品"})`);
      }
    }

    // 推进波次
    const wave = state.battle.wave ?? 0;
    if (wave >= 9) {
      // 里程碑关卡：每5关额外奖励
      const isMilestone = stage % 5 === 0;
      if (isMilestone) {
        const bonusSilver = combat.rewards.silver;
        combat.rewards.silver += bonusSilver; // 银两×2
        combat.logs.push(`🏅 第 ${stage} 关里程碑！奖励翻倍！`);
        // 首次通关里程碑额外奖励
        const highest = state.progress?.highestStageCleared || 0;
        if (stage > highest) {
          const firstBonus = stage * 100;
          combat.rewards.silver += firstBonus;
          combat.rewards.items.push("英雄碎片");
          combat.logs.push(`🎁 首次通关里程碑！额外银两 +${firstBonus}，英雄碎片 +1`);
        }
      }
      const newStage = stage + 1;
      const nextEnemies = generateStageEnemies(newStage);
      // AVG 战斗选择触发（GDD Ch4.2.4：第2-8章,BOSS关卡,非自动模式）
      const chapterId = getChapterForStage(stage);
      const isAutoMode = state.battle?.status === "auto";
      const avgChoice = (chapterId && !isAutoMode) ? triggerAvgChoice(state, chapterId) : null;

      // 关卡类里程碑检查
      var allMilestones = getMilestones();
      var msReached = state.milestones?.reached || [];
      var msClaimed = state.milestones?.claimed || [];
      var stageMilestones = [];
      for (var mi = 0; mi < allMilestones.length; mi++) {
        var m = allMilestones[mi];
        if (m.type === "stage" && stage >= m.trigger && msReached.indexOf(m.id) < 0) {
          stageMilestones.push(m);
        }
      }
      var newMsIds = stageMilestones.map(function (m) { return m.id; });

      Object.assign(state.battle, {
        stage: newStage, wave: 0, waves: nextEnemies, totalWaves: 10,
        status: "auto", _combat: null,
        logs: [...combat.logs, `🎉 第 ${stage} 关通关！进入第 ${newStage} 关`],
      });
      return {
        phase: "done", victory: true,
        logs: [...combat.logs, `🎉 第 ${stage} 关通关！`],
        rewards: { ...combat.rewards },
        progress: 100, stageResult: "stage_clear", newStage,
        isMilestone: isMilestone || false,
        milestoneFirstClear: isMilestone && stage > (state.progress?.highestStageCleared || 0),
        avgChoice: avgChoice || null,
        stageMilestones: { stageCleared: stage, newlyReached: newMsIds, milestones: stageMilestones },
      };
    } else {
      const newWave = wave + 1;
      state.battle.wave = newWave;
      state.battle._combat = null;
      const nextName = state.battle.waves[newWave]?.name || "???";
      state.battle.logs = [...(state.battle.logs || []), ...combat.logs, `第 ${newWave + 1}/10 波: ${nextName}`];
      return {
        phase: "done", victory: true,
        logs: [...combat.logs, `⏸ 进入第 ${newWave + 1} 波`],
        rewards: { ...combat.rewards },
        progress: Math.round(newWave / 10 * 100),
        stageResult: "continue", wave: newWave, totalWaves: 10,
      };
    }
  } else {
    combat.logs.push("💔 战败……");
    state.battle._combat = null;
    return {
      phase: "done", victory: false,
      logs: combat.logs,
      rewards: { silver: 0, exp: 0, items: [], enchantStones: {} },
      progress: Math.round((state.battle.wave || 0) / 10 * 100),
    };
  }
}

// ============================================================
// 一键结算战斗（调用通用回合引擎）
// ============================================================
export function resolveFight(allies, enemies, maxRounds = 20) {
  return runTurnBasedBattle(allies, enemies, maxRounds);
}

// 兼容旧接口
export { generateStageEnemies as generateEnemy };

if (typeof window !== "undefined") {
  window.ShuihuGame = window.ShuihuGame || {};
  window.ShuihuGame.tickBattle = tickBattle;
  window.ShuihuGame.calculatePower = calculatePower;
  window.ShuihuGame.generateEnemy = generateStageEnemies;
}
