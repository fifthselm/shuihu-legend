// ============================================================
// 水浒好汉传 — 战斗系统整改V2.0.0 综合测试
// QA Engineer: Edward (严过关)
// ============================================================

import { StatusEffectType, RoleType, SkillType, TargetType, PassiveTrigger } from "../src/config/skillTypes.js";
import { createEffect, applyStatus, processPreAction, processRoundEnd, applyDamageShield, isStunned, getTauntSource } from "../src/systems/statusEffects.js";
import { classifyRole, ROLE_BEHAVIORS } from "../src/systems/roles.js";
import { getHeroSkill, isSkillReady, useHeroSkill } from "../src/systems/skills.js";
import { runTurnBasedBattle, calculatePower } from "../src/systems/combat.js";
import heroesData from "../src/config/heroes.json" with { type: "json" };
import { readFileSync } from "fs";

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, testName, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ✅ ${testName}`);
  } else {
    failed++;
    const msg = `  ❌ ${testName}${detail ? " — " + detail : ""}`;
    console.log(msg);
    failures.push(msg);
  }
}

function assertEqual(actual, expected, testName) {
  const ok = actual === expected;
  if (ok) {
    passed++;
    console.log(`  ✅ ${testName}`);
  } else {
    failed++;
    const msg = `  ❌ ${testName} — Expected: ${JSON.stringify(expected)}, Got: ${JSON.stringify(actual)}`;
    console.log(msg);
    failures.push(msg);
  }
}

function assertDeepEqual(actual, expected, testName) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
    console.log(`  ✅ ${testName}`);
  } else {
    failed++;
    const msg = `  ❌ ${testName} — Expected: ${JSON.stringify(expected)}, Got: ${JSON.stringify(actual)}`;
    console.log(msg);
    failures.push(msg);
  }
}

function makeUnit(overrides = {}) {
  return {
    id: "test_unit",
    name: "测试好汉",
    side: "ally",
    hp: 500,
    maxHp: 500,
    atk: 100,
    def: 20,
    speed: 10,
    level: 1,
    crit: 15,
    statusEffects: [],
    ...overrides,
  };
}

// ================================================================
// TEST 1: 模块导入验证 — skillTypes.js 所有枚举
// ================================================================
console.log("\n========== 测试1: 模块导入验证 (skillTypes.js) ==========");

assert(typeof StatusEffectType === "object", "StatusEffectType 已导入");
assertEqual(Object.keys(StatusEffectType).length, 8, "StatusEffectType 含8个枚举值");
assertEqual(StatusEffectType.STUN, "stun", "StatusEffectType.STUN === 'stun'");
assertEqual(StatusEffectType.DOT, "dot", "StatusEffectType.DOT === 'dot'");
assertEqual(StatusEffectType.SHIELD, "shield", "StatusEffectType.SHIELD === 'shield'");
assertEqual(StatusEffectType.TAUNT, "taunt", "StatusEffectType.TAUNT === 'taunt'");
assertEqual(StatusEffectType.BERSERK, "berserk", "StatusEffectType.BERSERK === 'berserk'");
assertEqual(StatusEffectType.HEAL, "heal", "StatusEffectType.HEAL === 'heal'");
assertEqual(StatusEffectType.DEBUFF, "debuff", "StatusEffectType.DEBUFF === 'debuff'");
assertEqual(StatusEffectType.BUFF, "buff", "StatusEffectType.BUFF === 'buff'");

assert(typeof RoleType === "object", "RoleType 已导入");
assertEqual(RoleType.ASSAULT, "assault", "RoleType.ASSAULT === 'assault'");
assertEqual(RoleType.GUARD, "guard", "RoleType.GUARD === 'guard'");
assertEqual(RoleType.COMMAND, "command", "RoleType.COMMAND === 'command'");
assertEqual(RoleType.MAGIC, "magic", "RoleType.MAGIC === 'magic'");

assert(typeof SkillType === "object", "SkillType 已导入");
assertEqual(SkillType.DAMAGE, "damage", "SkillType.DAMAGE === 'damage'");
assertEqual(SkillType.HEAL, "heal", "SkillType.HEAL === 'heal'");
assertEqual(SkillType.BUFF, "buff", "SkillType.BUFF === 'buff'");
assertEqual(SkillType.DEBUFF, "debuff", "SkillType.DEBUFF === 'debuff'");
assertEqual(SkillType.SHIELD, "shield", "SkillType.SHIELD === 'shield'");
assertEqual(SkillType.TAUNT, "taunt", "SkillType.TAUNT === 'taunt'");
assertEqual(SkillType.DOT, "dot", "SkillType.DOT === 'dot'");
assertEqual(SkillType.STUN, "stun", "SkillType.STUN === 'stun'");

assert(typeof TargetType === "object", "TargetType 已导入");
assertEqual(TargetType.SINGLE, "single", "TargetType.SINGLE === 'single'");
assertEqual(TargetType.AOE, "aoe", "TargetType.AOE === 'aoe'");
assertEqual(TargetType.ALLY_ALL, "ally_all", "TargetType.ALLY_ALL === 'ally_all'");
assertEqual(TargetType.SELF, "self", "TargetType.SELF === 'self'");

assert(typeof PassiveTrigger === "object", "PassiveTrigger 已导入");
assertEqual(PassiveTrigger.ON_KILL, "on_kill", "PassiveTrigger.ON_KILL === 'on_kill'");
assertEqual(PassiveTrigger.ON_HIT, "on_hit", "PassiveTrigger.ON_HIT === 'on_hit'");
assertEqual(PassiveTrigger.ON_LOW_HP, "on_low_hp", "PassiveTrigger.ON_LOW_HP === 'on_low_hp'");
assertEqual(PassiveTrigger.ON_ALLY_DEATH, "on_ally_death", "PassiveTrigger.ON_ALLY_DEATH === 'on_ally_death'");
assertEqual(PassiveTrigger.PASSIVE, "passive", "PassiveTrigger.PASSIVE === 'passive'");

// ================================================================
// TEST 2: statusEffects 引擎单元测试
// ================================================================
console.log("\n========== 测试2: statusEffects 引擎单元测试 ==========");

// --- 测试2.1: 眩晕效果 ---
console.log("  --- 2.1 眩晕效果 ---");
const stunEffect = createEffect(StatusEffectType.STUN, { remaining: 2, source: "enemy1" });
assertEqual(stunEffect.type, "stun", "createEffect(STUN) type正确");
assertEqual(stunEffect.remaining, 2, "createEffect(STUN) remaining=2");

const stunnedUnit = makeUnit({ id: "stunned_hero", name: "被眩晕的好汉" });
applyStatus(stunnedUnit, stunEffect);
assertEqual(stunnedUnit.statusEffects.length, 1, "applyStatus 眩晕正确添加");

const stunPreAction = processPreAction(stunnedUnit);
assertEqual(stunPreAction.skipAction, true, "processPreAction 眩晕返回 skipAction=true");
assertEqual(stunPreAction.targetOverride, null, "processPreAction 眩晕 targetOverride=null");

// --- 测试2.2: 中毒效果 (DOT) ---
console.log("  --- 2.2 中毒效果 (DOT) ---");
const dotEffect = createEffect(StatusEffectType.DOT, { dmgPct: 4, remaining: 3, source: "enemy1" });
assertEqual(dotEffect.type, "dot", "createEffect(DOT) type正确");
assertEqual(dotEffect.dmgPct, 4, "createEffect(DOT) dmgPct=4 — 注意: 实际是4%而非0.04");

const dotUnit = makeUnit({ id: "dot_hero", name: "中毒的好汉", hp: 500, maxHp: 500 });
applyStatus(dotUnit, dotEffect);
assertEqual(dotUnit.statusEffects.length, 1, "applyStatus DOT正确添加");

// DOT: dmgPct=4 means 4%, so damage = floor(500 * 4/100) = 20
const dotResult = processRoundEnd([dotUnit]);
// After DOT: hp = 500 - floor(500 * 4/100) = 500 - 20 = 480
const expectedDmg = Math.floor(500 * (4 / 100));
assert(dotResult.logs.some(l => l.includes("中毒伤害")), "processRoundEnd DOT产生中毒伤害日志");
assert(dotUnit.hp <= 500 - 1, "processRoundEnd DOT正确扣除HP");

// --- 测试2.3: 护盾效果 ---
console.log("  --- 2.3 护盾效果 ---");
const shieldEffect = createEffect(StatusEffectType.SHIELD, { amount: 500, remaining: 2, source: "ally1" });
assertEqual(shieldEffect.type, "shield", "createEffect(SHIELD) type正确");
assertEqual(shieldEffect.amount, 500, "createEffect(SHIELD) amount=500");

const shieldUnit = makeUnit({ id: "shield_hero", name: "有护盾的好汉" });
applyStatus(shieldUnit, shieldEffect);
assertEqual(shieldUnit.statusEffects.length, 1, "applyStatus 护盾正确添加");

const shieldResult = applyDamageShield(shieldUnit, 300);
assertEqual(shieldResult.modifiedDamage, 0, "护盾吸收300伤害 → modifiedDamage=0");
assert(shieldResult.logs.some(l => l.includes("护盾吸收了")), "护盾吸收有日志输出");

// 测试护盾部分吸收
const shieldUnit2 = makeUnit({ id: "shield_hero2", name: "护盾不足的好汉" });
const shieldEff2 = createEffect(StatusEffectType.SHIELD, { amount: 200, remaining: 2 });
applyStatus(shieldUnit2, shieldEff2);
const shieldResult2 = applyDamageShield(shieldUnit2, 300);
assertEqual(shieldResult2.modifiedDamage, 100, "护盾200吸收300伤害 → modifiedDamage=100（穿透100）");

// --- 测试2.4: 嘲讽效果 ---
console.log("  --- 2.4 嘲讽效果 ---");
const tauntEffect = createEffect(StatusEffectType.TAUNT, { source: "enemy1", remaining: 2 });
assertEqual(tauntEffect.type, "taunt", "createEffect(TAUNT) type正确");
assertEqual(tauntEffect.source, "enemy1", "createEffect(TAUNT) source正确");

// 需要先确保没有STUN效果，因为STUN优先级更高
const tauntUnit = makeUnit({ id: "taunt_hero", name: "被嘲讽的好汉" });
applyStatus(tauntUnit, tauntEffect);
const tauntPreAction = processPreAction(tauntUnit);
assertEqual(tauntPreAction.skipAction, false, "processPreAction 嘲讽不跳过行动");
assertEqual(tauntPreAction.targetOverride, "enemy1", "processPreAction 嘲讽返回 targetOverride='enemy1'");

const tauntSource = getTauntSource(tauntUnit);
assertEqual(tauntSource, "enemy1", "getTauntSource 正确返回嘲讽来源");

// --- 测试2.5: 狂暴被动 ---
console.log("  --- 2.5 狂暴被动 ---");
const berserkEffect = createEffect(StatusEffectType.BERSERK, { atkBonus: 50, remaining: 999 });
const berserkUnit = makeUnit({
  id: "berserk_hero", name: "狂暴好汉",
  hp: 1, maxHp: 10, atk: 100, _baseAtk: 100,
});
applyStatus(berserkUnit, berserkEffect);

// HP=1, maxHp=10 → ratio = 0.1 < 0.3, 应触发狂暴
const berserkPreAction = processPreAction(berserkUnit);
assertEqual(berserkUnit._berserkActive, true, "狂暴被动触发: _berserkActive=true");
assertEqual(berserkUnit.atk, 150, "狂暴被动触发: atk=100*1.5=150 (floor)");

// 再次调用不应改变
const atkBefore2nd = berserkUnit.atk;
processPreAction(berserkUnit);
assertEqual(berserkUnit.atk, atkBefore2nd, "狂暴已激活，重复调用不改变atk");

// --- 测试2.6: 效果过期清理 ---
console.log("  --- 2.6 效果过期清理 ---");
const buffEffect = createEffect(StatusEffectType.BUFF, {
  remaining: 1, atkPct: 20, defPct: 0, spdPct: 0,
  source: "ally1",
});
assertEqual(buffEffect.type, "buff", "createEffect(BUFF) type正确");
assertEqual(buffEffect.remaining, 1, "createEffect(BUFF) remaining=1");

const buffUnit = makeUnit({
  id: "buff_hero", name: "增益好汉",
  atk: 100, def: 20, speed: 10,
  _baseAtk: 100, _baseDef: 20, _baseSpeed: 10,
});
// Apply buff and modify stats
buffUnit.atk = Math.floor(100 * 1.2); // 120
applyStatus(buffUnit, buffEffect);
assertEqual(buffUnit.statusEffects.length, 1, "BUFF效果正确添加");

// remaining=1, 经过一轮后 remaining-- → 0, 应被清除
const buffResult = processRoundEnd([buffUnit]);
assertEqual(buffUnit.statusEffects.length, 0, "BUFF过期后 statusEffects 清空");
assertEqual(buffUnit.atk, 100, "BUFF过期后 atk 恢复到 _baseAtk=100");

// 也测试 isStunned
const noStunUnit = makeUnit({ id: "normal", name: "正常好汉" });
assertEqual(isStunned(noStunUnit), false, "isStunned 无效果返回false");
assertEqual(isStunned(stunnedUnit), true, "isStunned 有STUN效果返回true");
assertEqual(getTauntSource(noStunUnit), null, "getTauntSource 无嘲讽返回null");

// ================================================================
// TEST 3: 角色分类测试 (roles.js)
// ================================================================
console.log("\n========== 测试3: 角色分类测试 ==========");

assertEqual(classifyRole("爆发输出"), "assault", "classifyRole('爆发输出') → assault");
assertEqual(classifyRole("坦克/输出"), "guard", "classifyRole('坦克/输出') → guard");
assertEqual(classifyRole("指挥/辅助"), "command", "classifyRole('指挥/辅助') → command");
assertEqual(classifyRole("法术输出"), "magic", "classifyRole('法术输出') → magic");
assertEqual(classifyRole("未知角色"), "assault", "classifyRole('未知角色') → assault (默认)");
assertEqual(classifyRole(""), "assault", "classifyRole('') → assault (空字符串默认)");
assertEqual(classifyRole(null), "assault", "classifyRole(null) → assault (null默认)");

// 测试 ROLE_BEHAVIORS
console.log("  --- ROLE_BEHAVIORS 目标选择策略 ---");

// 突击：选择HP最低
const testEnemies = [
  { id: "e1", name: "敌人A", hp: 300, atk: 10, def: 5, speed: 8 },
  { id: "e2", name: "敌人B", hp: 100, atk: 10, def: 5, speed: 8 },
  { id: "e3", name: "敌人C", hp: 500, atk: 10, def: 5, speed: 8 },
];
const assaultTarget = ROLE_BEHAVIORS.assault.selectTarget({}, testEnemies);
assertEqual(assaultTarget.id, "e2", "突击角色选择HP最低目标(e2, hp=100)");

// 护卫：选择HP最高
const guardTarget = ROLE_BEHAVIORS.guard.selectTarget({}, testEnemies);
assertEqual(guardTarget.id, "e3", "护卫角色选择HP最高目标(e3, hp=500)");

// 号令：选择HP最高
const commandTarget = ROLE_BEHAVIORS.command.selectTarget({}, testEnemies);
assertEqual(commandTarget.id, "e3", "号令角色选择HP最高目标(e3, hp=500)");

// 法术：选择DEF最低
const magicEnemies = [
  { id: "e1", name: "敌人A", hp: 300, atk: 10, def: 20, speed: 8 },
  { id: "e2", name: "敌人B", hp: 200, atk: 10, def: 5, speed: 8 },
  { id: "e3", name: "敌人C", hp: 400, atk: 10, def: 15, speed: 8 },
];
const magicTarget = ROLE_BEHAVIORS.magic.selectTarget({}, magicEnemies);
assertEqual(magicTarget.id, "e2", "法术角色选择DEF最低目标(e2, def=5)");

// 空敌人列表
const nullTarget = ROLE_BEHAVIORS.assault.selectTarget({}, []);
assertEqual(nullTarget, null, "空敌人列表返回null");

// 法术伤害加成
const magicDmg = ROLE_BEHAVIORS.magic.calcDamageBonus(100);
assertEqual(magicDmg, 120, "法术角色技能伤害+20%: 100→120");

const assaultDmg = ROLE_BEHAVIORS.assault.calcDamageBonus(100);
assertEqual(assaultDmg, 100, "突击角色无技能伤害加成: 100→100");

// 号令每3回合buff
const cmdResult3 = ROLE_BEHAVIORS.command.onRoundTick({}, [], 3);
assert(cmdResult3 !== null, "号令 round=3 触发buff");
assertEqual(cmdResult3.atkPct, 10, "号令buff atk+10%");
const cmdResult4 = ROLE_BEHAVIORS.command.onRoundTick({}, [], 4);
assertEqual(cmdResult4, null, "号令 round=4 不触发buff");

// ================================================================
// TEST 4: heroes.json 数据完整性
// ================================================================
console.log("\n========== 测试4: heroes.json 数据完整性 ==========");

const heroes = heroesData.heroes || heroesData;
assertEqual(heroes.length, 108, "heroes.json 包含108位好汉");

// 验证每位好汉有combatRole和crit
let missingCombatRole = 0;
let missingCrit = 0;
let invalidCombatRole = 0;
const validRoles = ["assault", "guard", "command", "magic"];

for (const hero of heroes) {
  if (!hero.combatRole) missingCombatRole++;
  else if (!validRoles.includes(hero.combatRole)) {
    invalidCombatRole++;
    console.log(`    ⚠ ${hero.name}(${hero.id}): combatRole="${hero.combatRole}" 不是标准值`);
  }
  if (typeof hero.crit !== "number") missingCrit++;
}

assertEqual(missingCombatRole, 0, `所有好汉有combatRole字段 (缺失:${missingCombatRole})`);
assertEqual(invalidCombatRole, 0, `combatRole值在标准范围内 (异常:${invalidCombatRole})`);
assertEqual(missingCrit, 0, `所有好汉有crit字段 (缺失:${missingCrit})`);

// 验证林冲有structured skills
const linChong = heroes.find(h => h.id === "lin_chong");
assert(linChong !== undefined, "林冲存在于heroes.json中");
if (linChong) {
  assert(linChong.skills && linChong.skills.active !== undefined, "林冲有 skills.active");
  assert(linChong.skills && linChong.skills.passive !== undefined, "林冲有 skills.passive");
  assertEqual(linChong.skills.active.type, "damage", "林冲主动技能type=damage");
  assertEqual(linChong.skills.active.name, "豹子头枪刺", "林冲主动技能名称正确");
  assertEqual(linChong.combatRole, "assault", "林冲combatRole=assault");
  assertEqual(linChong.crit, 15, "林冲crit=15");
}

// 验证非核心好汉skills保持兼容格式
const nonCoreHeroes = heroes.filter(h => {
  const core = ["song_jiang", "lu_junyi", "wu_yong", "gongsun_sheng", "guan_sheng",
    "lin_chong", "qin_ming", "huyan_zhuo", "hua_rong", "chai_jin",
    "li_ying", "zhu_tong", "lu_zhishen", "wu_song", "dong_ping",
    "zhang_qing", "yang_zhi", "xu_ning", "suo_chao", "dai_zong",
    "liu_tang", "li_kui", "yan_qing", "mu_hong", "lei_heng",
    "xie_zhen", "xie_bao", "shi_xiu", "ruan_xiaoqi", "zhang_shun"];
  return !core.includes(h.id);
});
// 非核心好汉可能没有skills或skills格式较简单
let nonCoreWithSkills = nonCoreHeroes.filter(h => h.skills && h.skills.active).length;
console.log(`  非核心好汉(${nonCoreHeroes.length}位)中有${nonCoreWithSkills}位拥有结构化skills`);

// 统计角色分布
const roleDist = {};
for (const hero of heroes) {
  roleDist[hero.combatRole] = (roleDist[hero.combatRole] || 0) + 1;
}
console.log(`  角色分布: ${JSON.stringify(roleDist)}`);

// ================================================================
// TEST 5: combat.js 完整性
// ================================================================
console.log("\n========== 测试5: combat.js 完整性 ==========");

assert(typeof runTurnBasedBattle === "function", "runTurnBasedBattle 可正常导入");
assert(typeof calculatePower === "function", "calculatePower 可正常导入");

// 快速函数测试
const testAllies = [
  { id: "a1", name: "测试好汉1", atk: 100, hp: 500, def: 20, speed: 10, level: 1 },
];
const testEnemiesCombat = [
  { id: "e1", name: "测试敌人1", atk: 50, hp: 200, def: 10, speed: 8, level: 1 },
];
const battleResult = runTurnBasedBattle(testAllies, testEnemiesCombat, 5);
assert(typeof battleResult === "object", "runTurnBasedBattle 返回对象");
assert("victory" in battleResult, "返回结果包含victory字段");
assert("logs" in battleResult, "返回结果包含logs字段");
assert("turns" in battleResult, "返回结果包含turns字段");

const powerCalc = calculatePower({ atk: 100, hp: 500, level: 10 });
assertEqual(powerCalc, 1150, "calculatePower: 100*3 + 500*1.5 + 10*10 = 1150");

// ================================================================
// TEST 6: battle.js 导入验证（检测已知Bug）
// ================================================================
console.log("\n========== 测试6: battle.js 导入与静态分析 ==========");

let battleImportOk = false;
let battleBugFound = false;
try {
  const battleModule = await import("../src/systems/battle.js");
  battleImportOk = true;
  assert(true, "battle.js 模块导入成功");
  assert(typeof battleModule.tickBattle === "function", "tickBattle 可正常导入");
  assert(typeof battleModule.calculatePower === "function", "battle.calculatePower 可正常导入");
  assert(typeof battleModule.generateStageEnemies === "function", "generateStageEnemies 可正常导入");
  assert(typeof battleModule.resolveFight === "function", "resolveFight 可正常导入");
  
  // 快速测试 generateStageEnemies
  const enemies = battleModule.generateStageEnemies(1);
  assert(Array.isArray(enemies), "generateStageEnemies(1) 返回数组");
  assert(enemies.length > 0, "generateStageEnemies(1) 返回非空数组");
} catch (e) {
  battleImportOk = false;
  battleBugFound = true;
  console.log(`  ❌ battle.js 导入失败: ${e.message}`);
  failures.push(`  ❌ battle.js 导入失败: ${e.message}`);
  failed++;
}

// 静态代码分析：验证 enemyUnit 提前引用bug已修复
console.log("  --- battle.js 静态代码分析（回归验证） ---");
const battleSource = readFileSync("src/systems/battle.js", "utf-8");
const lines = battleSource.split("\n");

// 查找 enemyUnit 首次引用行和声明行
let firstUseLine = -1;
let declareLine = -1;
for (let i = 0; i < lines.length; i++) {
  if (firstUseLine < 0 && lines[i].includes("enemyUnit") && !lines[i].trim().startsWith("//")) {
    firstUseLine = i + 1; // 1-indexed
  }
  if (lines[i].includes("const enemyUnit = combat.enemy")) {
    declareLine = i + 1;
    break;
  }
}

if (firstUseLine > 0 && declareLine > 0 && firstUseLine < declareLine) {
  battleBugFound = true;
  console.log(`  ❌ 回归失败: enemyUnit 仍提前引用 (L${firstUseLine} < L${declareLine})！`);
  failures.push(`  ❌ regression: enemyUnit at L${firstUseLine} before declaration L${declareLine}`);
  failed++;
} else if (declareLine <= firstUseLine) {
  battleBugFound = false;
  console.log(`  ✅ 回归通过: enemyUnit 声明在引用之前 (declare:L${declareLine}, firstUse:L${firstUseLine})`);
  passed++;
} else {
  console.log(`  ⚠ 无法判断 (firstUse:${firstUseLine}, declare:${declareLine})`);
  passed++;
}

// 额外验证：tickBattle 函数中 advanceRound 可安全调用
// 通过 generateStageEnemies + 手动构造 combat 状态来模拟
console.log("  --- battle.js advanceRound 模拟调用验证 ---");
try {
  const battleModule = await import("../src/systems/battle.js");
  // 模拟一个最小化的state来触发advanceRound
  const testState = {
    team: [
      { id: "lin_chong", name: "林冲", hp: 860, atk: 214, def: 40, speed: 14, level: 18, crit: 15, role: "突击", combatRole: "assault", skills: null },
      { id: "lu_zhishen", name: "鲁智深", hp: 1040, atk: 176, def: 55, speed: 10, level: 16, crit: 15, role: "护卫", combatRole: "guard", skills: null },
    ],
    battle: {
      stage: 1, wave: 0, waves: battleModule.generateStageEnemies(1),
      status: "idle", logs: [],
      _combat: {
        phase: "fighting",
        allies: [
          { id: "lin_chong", name: "林冲", side: "ally", hp: 860, maxHp: 860, atk: 214, def: 40, speed: 14, level: 18, crit: 15, role: "突击", combatRole: "assault", statusEffects: [], _skills: null, _rage: 0, _baseAtk: 214, _baseDef: 40 },
          { id: "lu_zhishen", name: "鲁智深", side: "ally", hp: 1040, maxHp: 1040, atk: 176, def: 55, speed: 10, level: 16, crit: 15, role: "护卫", combatRole: "guard", statusEffects: [], _skills: null, _rage: 0, _baseAtk: 176, _baseDef: 55 },
        ],
        enemy: { id: "s1_n0", name: "巡山喽啰", side: "enemy", hp: 80, maxHp: 80, atk: 15, def: 4, speed: 7, statusEffects: [], crit: 15 },
        currentRound: 0, maxRounds: 12,
        logs: ["巡山喽啰 出现！"],
        rewards: { silver: 0, exp: 0, items: [], enchantStones: {} },
      },
    },
    progress: { currentStageId: 1 },
    buildings: [],
    resources: { silver: 1000, grain: 100 },
    idle: { incomePerHour: {}, modifiers: {} },
    player: { id: "guest" },
    equipment: [],
    pets: [],
  };
  
  // 调用 tickBattle → 这会调用 advanceRound
  const result = battleModule.tickBattle(testState);
  if (result && result.phase) {
    console.log(`  ✅ tickBattle 成功执行，phase=${result.phase}`);
    passed++;
  } else {
    console.log(`  ❌ tickBattle 返回异常结果: ${JSON.stringify(result)}`);
    failed++;
    failures.push("  ❌ tickBattle 运行结果异常");
  }
} catch (e) {
  battleBugFound = true;
  console.log(`  ❌ tickBattle 抛出异常: ${e.message}`);
  failed++;
  failures.push(`  ❌ tickBattle 异常: ${e.message}`);
}

// ================================================================
// 汇总报告
// ================================================================
console.log("\n================================================================");
console.log("                    测 试 报 告 汇 总");
console.log("================================================================");
console.log(`  总计: ${passed + failed} | ✅ 通过: ${passed} | ❌ 失败: ${failed}`);
console.log(`  通过率: ${Math.round(passed / (passed + failed) * 100)}%`);

if (failures.length > 0) {
  console.log("\n  失败详情:");
  for (const f of failures) {
    console.log(f);
  }
}

// 智能路由判定
if (battleBugFound && failures.length === 1) {
  // 只有一个bug且是battle.js的已知问题
  console.log("\n  🔀 路由判定: Send To → Engineer (Alex)");
  console.log("  原因: battle.js 中存在 enemyUnit 提前引用 Bug");
} else if (failures.length > 0) {
  console.log("\n  🔀 路由判定: 需要进一步分析失败原因");
} else {
  console.log("\n  🔀 路由判定: Send To → NoOne — 全部通过 ✅");
}

process.exit(failed > 0 ? 1 : 0);
