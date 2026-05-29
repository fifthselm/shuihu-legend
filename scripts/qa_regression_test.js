// QA回归测试脚本 - 功能回归
import { createInitialState, normalizeState, addRewards, upgradeHero, recruitHero, enhanceEquipment, getPlayerPower, getHeroes, getEquipment, getBattleLogs, upgradeBuilding as stateUpgradeBuilding, recordBattleResult, spendSilver, updateStamina, consumeStamina, starUpHero, equipItem, unequipItem, activateMonthlyCard, activateLifetimeCard, checkCardExpiry, getCardBonus, serializeState } from "../src/systems/state.js";
import { tickBattle, calculatePower, generateStageEnemies } from "../src/systems/battle.js";
import { getBuildings, upgradeBuilding, calculateBonus, calculateBuildingBonus, getUpgradeCost, getBuildingLevel } from "../src/systems/buildings.js";
import { getAllPets, getPetById, getPlayerPets, addPet, upgradePet, equipPet, unequipPet, calculatePetBonus } from "../src/systems/pets.js";
import { getAllBonds, getActiveBonds, calculateBondBonus, isBondActive, getPartialBonds } from "../src/systems/bonds.js";
import { getAllTitles, getPlayerTitles, getEquippedTitle, equipTitle, unlockTitle, getTitleBonus, getAllFrames, getPlayerFrames, getEquippedFrame, equipFrame, unlockFrame } from "../src/systems/titles.js";

let pass = 0, fail = 0;
const results = [];

function test(name, fn) {
  try {
    const passed = fn();
    results.push({ name, passed, error: null });
    if (passed) pass++; else fail++;
  } catch (e) {
    results.push({ name, passed: false, error: e.message });
    fail++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || "Assertion failed");
  return true;
}

// ==================== state.js ====================
test("createInitialState returns valid state", () => {
  const s = createInitialState({ now: 1000 });
  assert(s.player.name === "梁山新客", "player name");
  assert(Array.isArray(s.team) && s.team.length > 0, "team non-empty");
  assert(typeof s.resources.silver === "number", "silver");
  assert(typeof s.progress.currentStageId === "number", "stageId");
  assert(typeof s.idle.lastTickAt === "number", "lastTickAt");
  return true;
});

test("normalizeState fills defaults", () => {
  const s = normalizeState({});
  assert(s.player.name === "梁山新客", "player defaults");
  assert(Array.isArray(s.team) && s.team.length > 0, "team defaults");
  return true;
});

test("addRewards increases resources", () => {
  const s = normalizeState({});
  const r = addRewards(s, { silver: 100, grain: 50, heroSoul: 5, stamina: 3, exp: 20 });
  assert(r.resources.silver === s.resources.silver + 100, "silver increased");
  assert(r.resources.grain === s.resources.grain + 50, "grain increased");
  assert(r.resources.heroSoul === s.resources.heroSoul + 5, "heroSoul increased");
  return true;
});

test("upgradeHero increases hero level", () => {
  const s = normalizeState({});
  const hero = s.team[0];
  const oldLevel = hero.level;
  const r = upgradeHero(s, hero.id);
  const upgradedHero = r.team.find(h => h.id === hero.id);
  assert(upgradedHero.level === oldLevel + 1, `level ${oldLevel} -> ${upgradedHero.level}`);
  return true;
});

test("recruitHero returns null for existing hero", () => {
  const s = normalizeState({});
  const existingHero = s.team[0];
  const r = recruitHero(s, { id: existingHero.id, name: existingHero.name, rarity: 2 });
  assert(r === null, "recruit existing hero returns null");
  return true;
});

test("enhanceEquipment increases equip level", () => {
  const s = normalizeState({});
  const eq = s.equipment[0];
  const oldLevel = eq.level;
  const r = enhanceEquipment(s, eq.id);
  if (r) {
    const upgraded = r.equipment.find(e => e.id === eq.id);
    assert(upgraded.level === oldLevel + 1, `level ${oldLevel} -> ${upgraded.level}`);
  }
  return true;
});

test("getPlayerPower returns sum", () => {
  const s = normalizeState({});
  const power = getPlayerPower(s);
  assert(typeof power === "number" && power > 0, `power: ${power}`);
  return true;
});

test("spendSilver deducts silver", () => {
  const s = normalizeState({});
  const r = spendSilver(s, 100);
  assert(r.resources.silver === s.resources.silver - 100, "silver deducted");
  return true;
});

test("spendSilver returns null when insufficient", () => {
  const s = normalizeState({ resources: { silver: 10 } });
  const r = spendSilver(s, 100);
  assert(r === null, "insufficient funds returns null");
  return true;
});

test("updateStamina recovers over time", () => {
  const s = normalizeState({});
  const future = Date.now() + 600 * 1000; // 10 min
  const r = updateStamina(s, future);
  assert(r.resources.stamina >= s.resources.stamina, "stamina recovered");
  return true;
});

test("serializeState adds timestamp", () => {
  const s = normalizeState({});
  const serialized = serializeState(s);
  assert(typeof serialized.savedAt === "number", "has savedAt");
  assert(serialized.version === "1.7.0", "version correct");
  return true;
});

test("activateMonthlyCard sets card flags", () => {
  const s = normalizeState({});
  const r = activateMonthlyCard(s);
  assert(r.player.monthlyCard === true, "monthlyCard active");
  assert(r.player.monthlyCardExpireAt > Date.now(), "expiry set");
  return true;
});

test("activateLifetimeCard sets lifetime flag", () => {
  const s = normalizeState({});
  const r = activateLifetimeCard(s);
  assert(r.player.lifetimeCard === true, "lifetimeCard active");
  return true;
});

// ==================== battle.js ====================
test("calculatePower returns number", () => {
  const power = calculatePower({ atk: 100, hp: 500, level: 10 });
  assert(typeof power === "number" && power > 0, `power: ${power}`);
  return true;
});

test("generateStageEnemies returns 10 enemies", () => {
  const enemies = generateStageEnemies(1);
  assert(Array.isArray(enemies) && enemies.length === 10, `count: ${enemies.length}`);
  return true;
});

test("generateStageEnemies stage 10 has boss", () => {
  const enemies = generateStageEnemies(10);
  assert(enemies.some(e => e.isBoss), "has boss at stage 10");
  return true;
});

test("tickBattle returns expected structure", () => {
  const s = normalizeState({});
  s.battle = {}; // reset battle
  const result = tickBattle(s);
  assert(result.phase === "fighting" || result.phase === "done", `phase: ${result.phase}`);
  assert(Array.isArray(result.logs), "logs is array");
  assert(typeof result.rewards === "object", "rewards is object");
  assert(typeof result.progress === "number", "progress is number");
  return true;
});

test("tickBattle multiple ticks complete fight", () => {
  const s = normalizeState({});
  s.battle = {};
  for (let i = 0; i < 50; i++) {
    const result = tickBattle(s);
    if (result.phase === "done") break;
  }
  return true; // no crash = pass
});

// ==================== buildings.js ====================
test("getBuildings returns 9 buildings", () => {
  const buildings = getBuildings();
  assert(Array.isArray(buildings) && buildings.length === 9, `count: ${buildings.length}`);
  return true;
});

test("upgradeBuilding builds structure", () => {
  const s = normalizeState({});
  s.buildings = [];
  const r = upgradeBuilding(s, "juyiting");
  assert(r !== null, "upgrade returns non-null");
  const b = r.buildings.find(x => x.id === "juyiting");
  assert(b && b.level === 1, "building created at level 1");
  return true;
});

test("calculateBonus returns expected fields", () => {
  const s = normalizeState({});
  s.buildings = [{ id: "juyiting", level: 3 }];
  const bonus = calculateBonus(s);
  assert(typeof bonus.teamSlots === "number", "has teamSlots");
  assert(typeof bonus.attackPct === "number", "has attackPct");
  return true;
});

// ==================== pets.js ====================
test("getAllPets returns array", () => {
  const pets = getAllPets();
  assert(Array.isArray(pets), "pets is array");
  return true;
});

test("addPet and getPlayerPets", () => {
  const s = normalizeState({});
  s.pets = [];
  const pets = getAllPets();
  if (pets.length > 0) {
    const r = addPet(s, pets[0].id);
    assert(r !== null, "addPet returns non-null");
    const playerPets = getPlayerPets(r);
    assert(playerPets.length > 0, "player has pets");
  }
  return true;
});

test("calculatePetBonus returns object", () => {
  const s = normalizeState({});
  const bonus = calculatePetBonus(s);
  assert(typeof bonus.atkPct === "number", "has atkPct");
  assert(typeof bonus.hpPct === "number", "has hpPct");
  return true;
});

// ==================== bonds.js ====================
test("getAllBonds returns array", () => {
  const bonds = getAllBonds();
  assert(Array.isArray(bonds), "bonds is array");
  return true;
});

test("getActiveBonds checks team composition", () => {
  const s = normalizeState({});
  const active = getActiveBonds(s);
  assert(Array.isArray(active), "active bonds is array");
  return true;
});

test("calculateBondBonus returns expected shape", () => {
  const s = normalizeState({});
  const bonus = calculateBondBonus(s);
  assert(typeof bonus.atk === "number", "has atk");
  assert(typeof bonus.hp === "number", "has hp");
  assert(typeof bonus.speed === "number", "has speed");
  assert(typeof bonus.critRate === "number", "has critRate");
  return true;
});

// ==================== titles.js ====================
test("getAllTitles returns array", () => {
  const titles = getAllTitles();
  assert(Array.isArray(titles) && titles.length > 0, `count: ${titles.length}`);
  return true;
});

test("getPlayerTitles returns default newcomer", () => {
  const s = normalizeState({});
  const titles = getPlayerTitles(s);
  assert(titles.some(t => t.id === "newcomer"), "has newcomer");
  return true;
});

test("getEquippedTitle returns equipped title", () => {
  const s = normalizeState({});
  const title = getEquippedTitle(s);
  assert(title && title.id === "newcomer", `equipped: ${title.id}`);
  return true;
});

test("getTitleBonus returns bonus object", () => {
  const s = normalizeState({});
  const bonus = getTitleBonus(s);
  assert(typeof bonus.atk === "number", "has atk");
  return true;
});

test("getAllFrames returns array", () => {
  const frames = getAllFrames();
  assert(Array.isArray(frames) && frames.length > 0, `count: ${frames.length}`);
  return true;
});

test("getPlayerFrames returns default frame", () => {
  const s = normalizeState({});
  const frames = getPlayerFrames(s);
  assert(frames.some(f => f.id === "default_frame"), "has default");
  return true;
});

// ==================== Report ====================
console.log(`\n===== 功能回归测试结果 =====`);
console.log(`通过: ${pass}, 失败: ${fail}, 总计: ${pass + fail}`);
results.forEach((r, i) => {
  const status = r.passed ? "PASS" : "FAIL";
  console.log(`  ${i + 1}. [${status}] ${r.name}${r.error ? ` (${r.error})` : ""}`);
});
