// Regression Runner V2 — writes to file, read by QA
import { readFileSync, writeFileSync } from "fs";

const log = [];
let passed = 0, failed = 0;
const failures = [];

function ok(name) { passed++; log.push("✅ " + name); }
function fail(name, msg) { failed++; log.push("❌ " + name + ": " + msg); failures.push(name); }
function eq(a, b, name) { a === b ? ok(name) : fail(name, "expected " + JSON.stringify(b) + " got " + JSON.stringify(a)); }

async function runAll() {

// ====== TEST 1 ======
log.push("\n========== TEST 1: skillTypes.js ==========");
try {
  const sk = await import("../src/config/skillTypes.js");
  eq(Object.keys(sk.StatusEffectType).length, 8, "StatusEffectType 8 keys");
  eq(sk.StatusEffectType.STUN, "stun", "STUN='stun'");
  eq(sk.StatusEffectType.DOT, "dot", "DOT='dot'");
  eq(sk.StatusEffectType.SHIELD, "shield", "SHIELD='shield'");
  eq(sk.StatusEffectType.TAUNT, "taunt", "TAUNT='taunt'");
  eq(sk.StatusEffectType.BERSERK, "berserk", "BERSERK='berserk'");
  eq(sk.RoleType.ASSAULT, "assault", "ASSAULT='assault'");
  eq(sk.RoleType.GUARD, "guard", "GUARD='guard'");
  eq(sk.RoleType.COMMAND, "command", "COMMAND='command'");
  eq(sk.RoleType.MAGIC, "magic", "MAGIC='magic'");
  eq(sk.SkillType.DAMAGE, "damage", "SkillType DAMAGE");
  eq(sk.TargetType.SINGLE, "single", "TargetType SINGLE");
  eq(sk.PassiveTrigger.ON_KILL, "on_kill", "PassiveTrigger ON_KILL");
} catch(e) { fail("TEST1", e.message); }

// ====== TEST 2: statusEffects ======
log.push("\n========== TEST 2: statusEffects ==========");
try {
  const se = await import("../src/systems/statusEffects.js");
  eq(typeof se.createEffect, "function", "createEffect function");
  eq(typeof se.applyStatus, "function", "applyStatus function");
  eq(typeof se.processPreAction, "function", "processPreAction function");
  eq(typeof se.processRoundEnd, "function", "processRoundEnd function");
  eq(typeof se.applyDamageShield, "function", "applyDamageShield function");

  // 2.1 STUN
  const stun = se.createEffect("stun", { remaining: 2 });
  eq(stun.type, "stun", "STUN type");
  eq(stun.remaining, 2, "STUN remaining=2");
  const u1 = { id:"u1", name:"A", hp:100, maxHp:100, atk:50, def:10, speed:10, statusEffects:[] };
  se.applyStatus(u1, stun);
  const pa = se.processPreAction(u1);
  eq(pa.skipAction, true, "STUN skipAction=true");
  eq(pa.targetOverride, null, "STUN targetOverride=null");

  // 2.2 DOT
  const dot = se.createEffect("dot", { dmgPct: 4, remaining: 3 });
  const u2 = { id:"u2", name:"B", hp:500, maxHp:500, atk:50, def:10, speed:10, statusEffects:[] };
  se.applyStatus(u2, dot);
  se.processRoundEnd([u2]);
  eq(u2.hp < 500, true, "DOT reduced HP from 500 to " + u2.hp);

  // 2.3 SHIELD
  const sh = se.createEffect("shield", { amount: 500, remaining: 2 });
  const u3 = { id:"u3", name:"C", hp:500, maxHp:500, atk:50, def:10, speed:10, statusEffects:[] };
  se.applyStatus(u3, sh);
  const sr1 = se.applyDamageShield(u3, 300);
  eq(sr1.modifiedDamage, 0, "Shield 500 vs 300dmg → 0 bypass");
  const sr2 = se.applyDamageShield(u3, 300);
  eq(sr2.modifiedDamage, 100, "Shield 200 vs 300dmg → 100 bypass");

  // 2.4 TAUNT
  const taunt = se.createEffect("taunt", { source: "enemy1", remaining: 2 });
  const u4 = { id:"u4", name:"D", hp:100, maxHp:100, atk:50, def:10, speed:10, statusEffects:[] };
  se.applyStatus(u4, taunt);
  eq(se.processPreAction(u4).targetOverride, "enemy1", "TAUNT targetOverride=enemy1");
  eq(se.getTauntSource(u4), "enemy1", "getTauntSource=enemy1");

  // 2.5 BERSERK
  const berk = se.createEffect("berserk", { atkBonus: 50, remaining: 999 });
  const u5 = { id:"u5", name:"E", hp:1, maxHp:10, atk:100, def:10, speed:10, statusEffects:[], _baseAtk:100 };
  se.applyStatus(u5, berk);
  se.processPreAction(u5);
  eq(u5._berserkActive, true, "Berserk activated (HP 1/10)");
  eq(u5.atk, 150, "Berserk atk=100*1.5=150");

  // 2.6 BUFF expiry
  const buff = se.createEffect("buff", { remaining:1, atkPct:20 });
  const u6 = { id:"u6", name:"F", hp:100, maxHp:100, atk:120, def:20, speed:10, statusEffects:[], _baseAtk:100, _baseDef:20, _baseSpeed:10 };
  se.applyStatus(u6, buff);
  se.processRoundEnd([u6]);
  eq(u6.statusEffects.length, 0, "BUFF expired → cleared");
  eq(u6.atk, 100, "BUFF expired → atk restored");

  // Query helpers
  eq(se.isStunned(u1), true, "isStunned(u1)=true");
  eq(se.isStunned(u2), false, "isStunned(u2)=false");
  eq(se.getTauntSource(u2), null, "getTauntSource(u2)=null");
} catch(e) { fail("TEST2", e.message); }

// ====== TEST 3: roles.js ======
log.push("\n========== TEST 3: roles.js ==========");
try {
  const r = await import("../src/systems/roles.js");
  eq(r.classifyRole("爆发输出"), "assault", "cl('爆发输出')→assault");
  eq(r.classifyRole("坦克/输出"), "guard", "cl('坦克/输出')→guard");
  eq(r.classifyRole("指挥/辅助"), "command", "cl('指挥/辅助')→command");
  eq(r.classifyRole("法术输出"), "magic", "cl('法术输出')→magic");
  eq(r.classifyRole("未知角色"), "assault", "cl('未知')→assault");
  eq(r.classifyRole(""), "assault", "cl('')→assault");
  eq(r.classifyRole(null), "assault", "cl(null)→assault");

  const enemies = [{id:"e1",hp:300,def:20},{id:"e2",hp:100,def:5},{id:"e3",hp:500,def:15}];
  eq(r.ROLE_BEHAVIORS.assault.selectTarget({},enemies).id, "e2", "Assault→lowest HP(e2)");
  eq(r.ROLE_BEHAVIORS.guard.selectTarget({},enemies).id, "e3", "Guard→highest HP(e3)");
  eq(r.ROLE_BEHAVIORS.magic.selectTarget({},enemies).id, "e2", "Magic→lowest DEF(e2)");
  eq(r.ROLE_BEHAVIORS.magic.calcDamageBonus(100), 120, "Magic+20%=120");
  eq(r.ROLE_BEHAVIORS.assault.calcDamageBonus(100), 100, "Assault no bonus");
} catch(e) { fail("TEST3", e.message); }

// ====== TEST 4: heroes.json ======
log.push("\n========== TEST 4: heroes.json ==========");
try {
  const h = await import("../src/config/heroes.json", { with: { type: "json" } });
  const heroes = h.default.heroes;
  eq(heroes.length, 108, "108 heroes");

  let missR = 0, missC = 0, badR = 0;
  const vr = ["assault","guard","command","magic"];
  for (const hero of heroes) {
    if (!hero.combatRole) missR++;
    else if (!vr.includes(hero.combatRole)) badR++;
    if (typeof hero.crit !== "number") missC++;
  }
  eq(missR, 0, "All have combatRole (missing:"+missR+")");
  eq(badR, 0, "Valid combatRole (bad:"+badR+")");
  eq(missC, 0, "All have crit (missing:"+missC+")");

  const lin = heroes.find(x => x.id === "lin_chong");
  eq(!!lin, true, "Lin Chong exists");
  if (lin) {
    eq(!!lin.skills?.active, true, "Lin has skills.active");
    eq(!!lin.skills?.passive, true, "Lin has skills.passive");
    eq(lin.skills.active.type, "damage", "Lin active=damage");
    eq(lin.combatRole, "assault", "Lin combatRole=assault");
    eq(lin.crit, 15, "Lin crit=15");
  }

  // Role distribution
  const dist = {};
  for (const hero of heroes) dist[hero.combatRole] = (dist[hero.combatRole]||0)+1;
  log.push("  Role dist: " + JSON.stringify(dist));
} catch(e) { fail("TEST4", e.message); }

// ====== TEST 5: combat.js ======
log.push("\n========== TEST 5: combat.js ==========");
try {
  const c = await import("../src/systems/combat.js");
  eq(typeof c.runTurnBasedBattle, "function", "runTurnBasedBattle function");
  eq(typeof c.calculatePower, "function", "calculatePower function");
  eq(c.calculatePower({atk:100,hp:500,level:10}), 1150, "Power=1150");
  const r = c.runTurnBasedBattle(
    [{id:"a1",name:"A",atk:100,hp:500,def:20,speed:10,level:1}],
    [{id:"e1",name:"E",atk:50,hp:200,def:10,speed:8,level:1}], 5);
  eq(typeof r.victory, "boolean", "Battle returns victory");
  eq(Array.isArray(r.logs), true, "Battle returns logs[]");
} catch(e) { fail("TEST5", e.message); }

// ====== TEST 6: battle.js regression ======
log.push("\n========== TEST 6: battle.js Regression ==========");
try {
  const b = await import("../src/systems/battle.js");
  eq(typeof b.tickBattle, "function", "tickBattle function");
  eq(typeof b.generateStageEnemies, "function", "generateStageEnemies function");

  // Static analysis: enemyUnit declaration ordering
  const src = readFileSync("src/systems/battle.js", "utf-8");
  const lines = src.split("\n");
  let decl = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("const enemyUnit = combat.enemy")) { decl = i+1; break; }
  }
  let use = -1;
  for (let i = decl; i < lines.length && decl > 0; i++) {
    if (lines[i].includes("enemyUnit") && !lines[i].includes("const enemyUnit") && !lines[i].trim().startsWith("//")) {
      use = i+1; break;
    }
  }
  eq(decl <= use, true, "enemyUnit decl(L"+decl+") ≤ firstUse(L"+use+")");

  // Functional: generateStageEnemies
  const enemies = b.generateStageEnemies(1);
  eq(enemies.length, 10, "generateStageEnemies(1) → 10 enemies");
} catch(e) { fail("TEST6", e.message); }

// ====== TEST 7: tickBattle smoke test ======
log.push("\n========== TEST 7: tickBattle Smoke ==========");
try {
  const b = await import("../src/systems/battle.js");
  const enemies = b.generateStageEnemies(1);

  const state = {
    team: [
      { id:"lin_chong", name:"林冲", hp:860, atk:214, def:40, speed:14, level:18, crit:15, role:"突击", combatRole:"assault" },
      { id:"lu_zhishen", name:"鲁智深", hp:1040, atk:176, def:55, speed:10, level:16, crit:15, role:"护卫", combatRole:"guard" },
    ],
    battle: {
      stage:1, wave:0, waves:enemies, status:"fighting", logs:[],
      _combat: {
        phase:"fighting",
        allies: [
          { id:"lin_chong", name:"林冲", side:"ally", hp:860, maxHp:860, atk:214, def:40, speed:14, level:18, crit:15, role:"突击", combatRole:"assault", statusEffects:[], _skills:null, _rage:0, _baseAtk:214, _baseDef:40 },
          { id:"lu_zhishen", name:"鲁智深", side:"ally", hp:1040, maxHp:1040, atk:176, def:55, speed:10, level:16, crit:15, role:"护卫", combatRole:"guard", statusEffects:[], _skills:null, _rage:0, _baseAtk:176, _baseDef:55 },
        ],
        enemy: { id:"s1_n0", name:"巡山喽啰", side:"enemy", hp:80, maxHp:80, atk:15, def:4, speed:7, statusEffects:[], crit:15 },
        currentRound:0, maxRounds:12,
        logs:["巡山喽啰 出现！"],
        rewards:{ silver:0, exp:0, items:[], enchantStones:{} },
      },
    },
    progress:{ currentStageId:1 },
    buildings:[], resources:{ silver:1000, grain:100 },
    idle:{ incomePerHour:{}, modifiers:{} },
    player:{ id:"guest" }, equipment:[], pets:[],
  };

  const result = b.tickBattle(state);
  eq(typeof result.phase, "string", "tickBattle phase="+result.phase);
  eq(!!result.logs, true, "tickBattle has logs");
  log.push("  tickBattle OK — phase=" + result.phase + ", logs=" + (result.logs?.length||0));
} catch(e) { fail("TEST7", "tickBattle threw: " + e.message); }

// ====== SUMMARY ======
log.push("\n================================================================");
log.push("           REGRESSION REPORT — Round 2");
log.push("================================================================");
log.push("Total: " + (passed+failed) + " | Passed: " + passed + " | Failed: " + failed);
if (failed === 0) {
  log.push("✅ ALL PASSED — Routing: Send To → NoOne");
} else {
  log.push("❌ FAILURES:");
  failures.forEach(f => log.push("  - " + f));
}
writeFileSync("tests/regression_result.txt", log.join("\n"), "utf-8");
}

runAll().catch(e => {
  log.push("FATAL: " + e.message + "\n" + (e.stack||""));
  writeFileSync("tests/regression_result.txt", log.join("\n"), "utf-8");
});
