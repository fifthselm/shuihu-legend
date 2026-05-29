// ============================================================
// 水浒好汉传 — 通用回合制战斗引擎（纯计算，无状态依赖）
// V2.0 — 状态效果引擎 + 角色行为 + 新防御公式 + 护盾系统
// ============================================================
// 可用于 PvE（battle.js）和 PvP（server/index.cjs）
// 伤害公式、暴击率、目标选择与 battle.js 完全一致
// ============================================================

import { StatusEffectType, RoleType } from "../config/skillTypes.js";
import { createEffect, applyStatus, processPreAction, processRoundEnd, applyDamageShield, isStunned, getTauntSource } from "./statusEffects.js";
import { classifyRole, ROLE_BEHAVIORS } from "./roles.js";

// ============================================================
// 工具函数
// ============================================================
function rand(min, max) { return Math.random() * (max - min) + min; }

// ============================================================
// V2.0: 通用回合制战斗引擎（多对多模拟）
// ============================================================

/**
 * 通用回合制战斗引擎（多对多模拟）
 * @param {Array}  allies  — [{id, name, atk, hp, def, speed, level, crit?, combatRole?, skills?}]
 * @param {Array}  enemies — [{id, name, atk, hp, def, speed, level, crit?, combatRole?}]
 * @param {number} [maxRounds=20]
 * @returns {{ victory: boolean, logs: string[], turns: number }}
 */
export function runTurnBasedBattle(allies, enemies, maxRounds = 20) {
  // 深拷贝避免修改原数组（V2.0: 增加 crit/combatRole/statusEffects/_base 字段）
  const teamA = allies.map(u => ({
    id: u.id, name: u.name, side: "ally", team: "a",
    maxHp: u.hp || u.maxHp || 200,
    hp: u.hp || u.maxHp || 200,
    atk: Number(u.atk) || 30,
    def: Number(u.def) || 10,
    speed: Number(u.speed) || 10,
    level: Number(u.level) || 1,
    crit: typeof u.crit === "number" ? u.crit : 15,
    combatRole: u.combatRole || classifyRole(u.role || ""),
    statusEffects: [],
    _skills: u.skills || null,
  }));
  const teamB = enemies.map(u => ({
    id: u.id || u.name, name: u.name, side: "enemy", team: "b",
    maxHp: u.hp || u.maxHp || 200,
    hp: u.hp || u.maxHp || 200,
    atk: Number(u.atk) || 30,
    def: Number(u.def) || 10,
    speed: Number(u.speed) || 10,
    level: Number(u.level) || 1,
    // V2.0: 敌方默认 crit=10, combatRole=assault
    crit: typeof u.crit === "number" ? u.crit : 10,
    combatRole: u.combatRole || "assault",
    statusEffects: [],
    _skills: null,
  }));

  const allUnits = [...teamA, ...teamB];
  const logs = [];
  let victory = false;
  let turns = 0;

  for (let round = 1; round <= maxRounds; round++) {
    // V2.0: 回合开始 — 状态效果行动前检查
    for (const unit of allUnits) {
      if (unit.hp <= 0) continue;
      const preAction = processPreAction(unit);
      if (preAction.skipAction) {
        unit._skipAction = true;
      }
      if (preAction.targetOverride) {
        unit._targetOverride = preAction.targetOverride;
      }
    }

    const alive = allUnits.filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);

    const aAliveCount = alive.filter(u => u.team === "a").length;
    const bAliveCount = alive.filter(u => u.team === "b").length;

    if (aAliveCount === 0) break;
    if (bAliveCount === 0) { victory = true; break; }

    for (const actor of alive) {
      if (actor.hp <= 0) continue;

      // V2.0: 眩晕跳过
      if (actor._skipAction) {
        delete actor._skipAction;
        continue;
      }

      const enemyTeam = actor.team === "a" ? "b" : "a";

      // V2.0: 嘲讽重定向
      let targets;
      if (actor._targetOverride) {
        const tauntSource = allUnits.find(u => u.id === actor._targetOverride && u.hp > 0);
        targets = tauntSource ? [tauntSource] : alive.filter(u => u.team === enemyTeam && u.hp > 0);
        delete actor._targetOverride;
      } else {
        targets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
      }

      if (targets.length === 0) {
        victory = actor.team === "a";
        break;
      }

      // V2.0: 角色目标选择（替换固定攻击HP最低）
      const actorRole = actor.combatRole || classifyRole("突击");
      const behavior = ROLE_BEHAVIORS[actorRole] || ROLE_BEHAVIORS[RoleType.ASSAULT];
      const target = behavior.selectTarget(actor, targets);
      if (!target || target.hp <= 0) continue;

      // V2.0: 暴击率从actor.crit读取（敌方默认10%）
      const critChance = (actor.crit || 15) / 100;
      const crit = Math.random() < critChance;
      const variance = 0.8 + Math.random() * 0.4;

      // V2.0: 新防御公式 defenseMult = 0.55
      const defenseMult = 0.55;
      let critMult = crit ? 1.8 : 1;
      let baseDmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * defenseMult) * critMult
      ));

      // V2.0: 法术伤害加成
      baseDmg = behavior.calcDamageBonus(baseDmg);

      // V2.0: 护盾吸收
      const shieldResult = applyDamageShield(target, baseDmg);
      target.hp = Math.max(0, target.hp - shieldResult.modifiedDamage);
      const finalDmg = shieldResult.modifiedDamage;
      turns++;

      if (crit || target.hp <= 0) {
        logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${target.name} -${finalDmg}${target.hp <= 0 ? " 💀" : ""}`);
      }

      // V2.0: 突击击杀额外行动
      if (target.hp <= 0 && behavior.onKill(actor, null)) {
        const nextTargets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
        const nextTarget = behavior.selectTarget(actor, nextTargets);
        if (nextTarget && nextTarget.hp > 0) {
          const extraCrit = Math.random() < ((actor.crit || 15) / 100);
          const extraVar = 0.8 + Math.random() * 0.4;
          let extraCritMult = extraCrit ? 1.8 : 1;
          let extraDmg = Math.max(1, Math.floor(
            (actor.atk * extraVar - nextTarget.def * defenseMult) * extraCritMult
          ));
          extraDmg = behavior.calcDamageBonus(extraDmg);
          const extraShield = applyDamageShield(nextTarget, extraDmg);
          nextTarget.hp = Math.max(0, nextTarget.hp - extraShield.modifiedDamage);
          logs.push(`${extraCrit ? "【暴击】" : ""}${actor.name} 额外→ ${nextTarget.name} -${extraShield.modifiedDamage}${nextTarget.hp <= 0 ? " 💀" : ""}`);
          turns++;
        }
      }

      if (target.hp <= 0) {
        const enemyRemaining = alive.filter(u => u.team === enemyTeam && u.hp > 0).length;
        if (enemyRemaining === 0) {
          victory = actor.team === "a";
          break;
        }
      }
    }
    if (victory) break;

    // V2.0: 回合结束 — 状态效果处理（DOT扣血/效果递减/过期清理）
    const endResult = processRoundEnd(allUnits);
    // Only add non-empty logs to avoid noise
    if (endResult.logs.length > 0) {
      logs.push(...endResult.logs);
    }

    // 每 5 回合输出汇总
    if (round % 5 === 0) {
      const aLive = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
      const bLive = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
      logs.push(`—— 第 ${round}/${maxRounds} 回合 · 进攻${aLive}人 · 防守${bLive}人 ——`);
    }
  }

  // 回合上限 → 按存活人数判定
  if (!victory) {
    const aRemain = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
    const bRemain = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
    victory = aRemain >= bRemain;
  }

  return { victory, logs, turns };
}

// ============================================================
// 战力计算（与 battle.js 完全一致）
// ============================================================
export function calculatePower(hero) {
  const atk = Number(hero.atk) || 0;
  const hp = Number(hero.hp) || 0;
  const level = Number(hero.level) || 1;
  return Math.floor(atk * 3 + hp * 1.5 + level * 10);
}
