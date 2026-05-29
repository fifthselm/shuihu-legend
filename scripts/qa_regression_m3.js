// QA 回归测试脚本 M3 — 水浒好汉传 M0-M2 全模块回归
// 测试范围: state.js / battle.js / buildings.js / save.js / idle.js

// Node.js 环境 mock localStorage（save.js 依赖）
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
}
if (!globalThis.window) {
  globalThis.window = globalThis;
}

const PASS = "✅ 通过";
const FAIL = "❌ 失败";
const results = [];

function test(name, fn) {
  try {
    const r = fn();
    const passed = r === true;
    results.push({
      name,
      status: passed ? PASS : FAIL,
      expected: r.expected || "正确",
      actual: r.actual || (passed ? "符合预期" : "不符合预期"),
    });
    console.log(`${passed ? "  PASS" : "  FAIL"}  ${name}`);
  } catch (e) {
    results.push({ name, status: FAIL, expected: "无异常", actual: e.message });
    console.log(`  FAIL  ${name} — ${e.message}`);
  }
}

function ok() { return true; }
function no(actual, expected) {
  return { expected: String(expected), actual: String(actual) };
}

async function runAll() {
  const stateMod = await import("../src/systems/state.js");
  const battleMod = await import("../src/systems/battle.js");
  const buildingsMod = await import("../src/systems/buildings.js");
  const saveMod = await import("../src/systems/save.js");
  const idleMod = await import("../src/systems/idle.js");

  const {
    createInitialState, normalizeState, addRewards, spendSilver,
    upgradeHero, equipItem, unequipItem, consumeStamina, updateStamina,
    getHeroes, getEquipment, getBattleLogs, getPlayerPower,
    recordBattleResult, recruitHero, enhanceEquipment, starUpHero,
    addBuilding, serializeState, setIdleTimestamps, DEFAULT_STATE, upgradeBuilding: stateUpgradeBuilding,
  } = stateMod;

  const { tickBattle, calculatePower, generateEnemy } = battleMod;
  const {
    getBuildings, getBuildingLevel, getUpgradeCost,
    upgradeBuilding: buildingUpgradeBuilding, calculateBuildingBonus, calculateBonus,
  } = buildingsMod;
  const { saveToLocal, loadFromLocal, exportSave, importSave } = saveMod;
  const { calculateIdleReward } = idleMod;

  // =====================================================
  // 一、state.js 回归测试（13项）
  // =====================================================
  console.log("\n========== 一、state.js 回归测试 ==========");

  test("S1-createInitialState: 返回有效state，player.name='梁山新客'", () => {
    const s = createInitialState({ now: 1000 });
    if (!s?.player || s.player.name !== "梁山新客") return no("state缺失player", JSON.stringify(s?.player));
    if (s.idle.lastTickAt !== 1000) return no("lastTickAt不正确", s.idle.lastTickAt);
    if (s.staminaLastTick !== 1000) return no("staminaLastTick不正确", s.staminaLastTick);
    return ok();
  });

  test("S2-normalizeState: 填充默认值", () => {
    const s = normalizeState({ player: { name: "测试" } });
    if (s.player.name !== "测试") return no("name未覆盖", s.player.name);
    if (s.resources.silver !== DEFAULT_STATE.resources.silver) return no("resources.silver丢失", s.resources.silver);
    if (!Array.isArray(s.team) || s.team.length < 3) return no("team默认值缺失", s.team?.length);
    return ok();
  });

  test("S3-addRewards: 资源累加正确", () => {
    const s = normalizeState({ player: { name: "测试" } });
    const initialSilver = s.resources.silver;
    const r = addRewards(s, { silver: 100, grain: 50, heroSoul: 10, stamina: 5, exp: 20 });
    if (r.resources.silver !== initialSilver + 100) return no("silver计算错误", `${r.resources.silver} != ${initialSilver + 100}`);
    if (r.resources.grain !== DEFAULT_STATE.resources.grain + 50) return no("grain计算错误", r.resources.grain);
    return ok();
  });

  test("S4-spendSilver: 正常扣除银两", () => {
    const s = normalizeState({ resources: { silver: 1000 } });
    const r = spendSilver(s, 300);
    if (!r) return no("返回null", "null");
    if (r.resources.silver !== 700) return no("扣除金额错误", r.resources.silver);
    return ok();
  });

  test("S5-upgradeHero: 等级+1，属性增长5%", () => {
    const s = normalizeState();
    const hero = s.team[0];
    const oldLevel = hero.level, oldAtk = hero.atk, oldHp = hero.hp;
    const r = upgradeHero(s, hero.id);
    const upgraded = r.team.find(h => h.id === hero.id);
    if (upgraded.level !== oldLevel + 1) return no("等级未+1", upgraded.level);
    if (upgraded.atk !== Math.floor(oldAtk * 1.05)) return no("atk计算错误", `${upgraded.atk} != ${Math.floor(oldAtk * 1.05)}`);
    if (upgraded.hp !== Math.floor(oldHp * 1.05)) return no("hp计算错误", upgraded.hp);
    return ok();
  });

  test("S6-equipItem: 装备绑定到好汉", () => {
    const s = normalizeState();
    const r = equipItem(s, "armor_good_01", "lin_chong");
    const e = r.equipment.find(x => x.id === "armor_good_01");
    if (!e) return no("装备未找到", "undefined");
    if (e.owner !== "lin_chong") return no("owner不正确", e.owner);
    return ok();
  });

  test("S7-unequipItem: 卸下装备owner='未穿戴'", () => {
    const s = normalizeState();
    const r = unequipItem(s, "spear_rare_01");
    const e = r.equipment.find(x => x.id === "spear_rare_01");
    if (!e) return no("装备未找到", "undefined");
    if (e.owner !== "未穿戴") return no("未正确卸下", e.owner);
    return ok();
  });

  test("S8-updateStamina: 300秒恢复1点", () => {
    const s = {
      resources: { stamina: 50, silver: 100, grain: 10, heroSoul: 0, exp: 0 },
      staminaLastTick: 1000, player: {}, progress: {}, idle: {}, battle: {},
      team: [], equipment: [], buildings: [],
    };
    const r = updateStamina(s, 1000 + 600 * 1000);
    if (r.resources.stamina !== 52) return no("600秒应恢复2点", r.resources.stamina);
    return ok();
  });

  test("S9-updateStamina: 不超过上限120", () => {
    const s = {
      resources: { stamina: 119, silver: 100, grain: 10, heroSoul: 0, exp: 0 },
      staminaLastTick: 1000, player: {}, progress: {}, idle: {}, battle: {},
      team: [], equipment: [], buildings: [],
    };
    const r = updateStamina(s, 1000 + 3000 * 1000);
    if (r.resources.stamina !== 120) return no("超过上限", r.resources.stamina);
    return ok();
  });

  test("S10-consumeStamina: 正常扣除体力", () => {
    const s = {
      resources: { stamina: 50, silver: 100, grain: 10, heroSoul: 0, exp: 0 },
      staminaLastTick: 1000, player: {}, progress: {}, idle: {}, battle: {},
      team: [], equipment: [], buildings: [],
    };
    const r = consumeStamina(s, 1, 1000 + 1000);
    if (!r) return no("返回null", "null");
    if (r.resources.stamina !== 49) return no("扣除错误", r.resources.stamina);
    return ok();
  });

  test("S11-getHelpers: getHeroes/getEquipment/getPlayerPower/getBattleLogs", () => {
    const s = normalizeState();
    const heroes = getHeroes(s);
    const equip = getEquipment(s);
    const power = getPlayerPower(s);
    const logs = getBattleLogs(s);
    if (!Array.isArray(heroes) || heroes.length < 3) return no("getHeroes异常", heroes?.length);
    if (!Array.isArray(equip) || equip.length !== 4) return no("getEquipment异常", equip?.length);
    if (typeof power !== "number" || power <= 0) return no("getPlayerPower异常", power);
    if (!Array.isArray(logs)) return no("getBattleLogs异常", typeof logs);
    return ok();
  });

  test("S12-recordBattleResult: 胜利推进关卡", () => {
    const s = normalizeState();
    const r = recordBattleResult(s, { victory: true, stageId: 3 });
    if (r.progress.highestStageCleared !== 3) return no("最高关卡未更新", r.progress.highestStageCleared);
    if (r.progress.currentStageId !== 4) return no("当前关卡未更新", r.progress.currentStageId);
    if (!r.battle.lastBattle || r.battle.reports.length < 1) return no("战斗记录未保存", r.battle.reports?.length);
    return ok();
  });

  test("S13-recordBattleResult: 失败不推进关卡", () => {
    const s = normalizeState();
    const initialStage = s.progress.currentStageId;
    const r = recordBattleResult(s, { victory: false, stageId: 3 });
    if (r.progress.highestStageCleared > initialStage) return no("失败后最高关卡不应更新", r.progress.highestStageCleared);
    if (r.progress.currentStageId !== 3) return no("失败后currentStageId应保持", r.progress.currentStageId);
    return ok();
  });

  test("S14-recruitHero: 招募新好汉", () => {
    const s = normalizeState({ resources: { ...normalizeState().resources, silver: 10000, heroSoul: 100 } });
    const heroConfig = { id: "wu_song", name: "武松", nickname: "行者", rarity: 2, baseAtk: 150, baseHp: 600, role: "突击", baseDef: 30, baseSpd: 12 };
    const r = recruitHero(s, heroConfig);
    if (!r) return no("招募失败，返回null", "null");
    if (!r.team.find(h => h.id === "wu_song")) return no("新好汉未出现在team", JSON.stringify(r.team.map(h => h.id)));
    if (r.team.find(h => h.id === "wu_song").level !== 1) return no("新好汉等级不是1", r.team.find(h => h.id === "wu_song").level);
    return ok();
  });

  test("S15-recruitHero: 已招募好汉不可重复", () => {
    const s = normalizeState({ resources: { ...normalizeState().resources, silver: 10000, heroSoul: 100 } });
    const r = recruitHero(s, { id: "lin_chong", name: "林冲", nickname: "豹子头", rarity: 3, baseAtk: 200, baseHp: 800, role: "突击", baseDef: 40, baseSpd: 14 });
    if (r !== null) return no("应返回null(已拥有)", "非null");
    return ok();
  });

  test("S16-recruitHero: 资源不足返回null", () => {
    const s = normalizeState({ resources: { silver: 10, grain: 10, heroSoul: 0, stamina: 10, exp: 0 } });
    const heroConfig = { id: "wu_song", name: "武松", nickname: "行者", rarity: 3, baseAtk: 150, baseHp: 600, role: "突击", baseDef: 30, baseSpd: 12 };
    const r = recruitHero(s, heroConfig);
    if (r !== null) return no("应返回null(资源不足)", "非null");
    return ok();
  });

  test("S17-enhanceEquipment: 装备强化", () => {
    const s = normalizeState({ resources: { ...normalizeState().resources, silver: 5000 } });
    const r = enhanceEquipment(s, "spear_rare_01");
    if (!r) return no("强化失败返回null", "null");
    const e = r.equipment.find(x => x.id === "spear_rare_01");
    if (e.level !== 13) return no("等级未+1", e.level);
    if (r.resources.silver < s.resources.silver) return ok(); // 消耗了银两
    return no("银两未消耗", r.resources.silver);
  });

  test("S18-enhanceEquipment: 不存在的装备返回null", () => {
    const s = normalizeState();
    const r = enhanceEquipment(s, "nonexistent");
    if (r !== null) return no("应返回null", "非null");
    return ok();
  });

  test("S19-starUpHero: 升星属性增长", () => {
    const s = normalizeState({ resources: { ...normalizeState().resources, silver: 50000, heroSoul: 500 } });
    const hero = s.team[2]; // 宋江 star=2
    const oldStar = hero.star, oldPower = hero.power;
    const r = starUpHero(s, hero.id);
    if (!r) return no("升星失败返回null", "null");
    const upgraded = r.team.find(h => h.id === hero.id);
    if (upgraded.star !== oldStar + 1) return no("星级未+1", upgraded.star);
    if (upgraded.power <= oldPower) return no("战力未增长", `${upgraded.power} <= ${oldPower}`);
    return ok();
  });

  test("S20-starUpHero: 已达6星不可升星", () => {
    const s = normalizeState({ resources: { ...normalizeState().resources, silver: 50000, heroSoul: 500 } });
    // 手动修改team为6星
    const s6 = { ...s, team: s.team.map(h => h.id === s.team[0].id ? { ...h, star: 6 } : h) };
    const r = starUpHero(s6, s.team[0].id);
    if (r !== null) return no("应返回null(已达6星)", "非null");
    return ok();
  });

  test("S21-addBuilding: 添加建筑", () => {
    const s = normalizeState();
    const r = addBuilding(s, "juyiting");
    if (!r.buildings.some(b => b.id === "juyiting")) return no("建筑未添加", JSON.stringify(r.buildings));
    if (r.buildings.find(b => b.id === "juyiting").level !== 1) return no("建筑等级不是1", r.buildings.find(b => b.id === "juyiting").level);
    return ok();
  });

  test("S22-addBuilding: 重复添加不重复", () => {
    const s = normalizeState();
    const s1 = addBuilding(s, "juyiting");
    const s2 = addBuilding(s1, "juyiting");
    const count = s2.buildings.filter(b => b.id === "juyiting").length;
    if (count > 1) return no("重复添加", count);
    return ok();
  });

  test("S23-serializeState: 序列化含version和savedAt", () => {
    const s = normalizeState();
    const serialized = serializeState(s);
    if (!serialized.savedAt || serialized.savedAt <= 0) return no("缺少savedAt", serialized.savedAt);
    if (serialized.version !== "1.7.0") return no("version错误", serialized.version);
    return ok();
  });

  test("S24-setIdleTimestamps: 设置空闲时间戳", () => {
    const s = normalizeState();
    const ts = 999999;
    const r = setIdleTimestamps(s, { lastTickAt: ts, offlineStartAt: ts - 3600000 });
    if (r.idle.lastTickAt !== ts) return no("lastTickAt未设置", r.idle.lastTickAt);
    if (r.idle.offlineStartAt !== ts - 3600000) return no("offlineStartAt未设置", r.idle.offlineStartAt);
    return ok();
  });

  // =====================================================
  // 二、battle.js 回归测试（5项）
  // =====================================================
  console.log("\n========== 二、battle.js 回归测试 ==========");

  test("B1-tickBattle: 初始化返回正确结构", () => {
    const s = { battle: {}, heroes: DEFAULT_STATE.team, player: { stage: "主线 1-1" } };
    const result = tickBattle(s);
    if (!result || result.victory !== null) return no("首回合不应结束", result?.victory);
    if (!("victory" in result) || !("logs" in result) || !("rewards" in result) || !("progress" in result))
      return no("缺少必要字段", JSON.stringify(Object.keys(result)));
    if (!Array.isArray(result.logs) || result.logs.length === 0) return no("logs为空", result.logs?.length);
    return ok();
  });

  test("B2-tickBattle: 推进回合输出含'第 1 回合'", () => {
    const s = { battle: {}, heroes: DEFAULT_STATE.team, player: { stage: "主线 1-1" } };
    tickBattle(s);
    const result = tickBattle(s);
    const hasRound = result.logs.some(l => l.includes("第 1 回合"));
    if (!hasRound) return no("日志未含回合标记", result.logs.slice(3, 10).join("; "));
    return ok();
  });

  test("B3-calculatePower: atk×3 + hp×1.5 + level×10", () => {
    const actual = calculatePower({ atk: 100, hp: 200, level: 5 });
    const expected = Math.floor(100 * 3 + 200 * 1.5 + 5 * 10);
    if (actual !== expected) return no("计算错误", `${actual} != ${expected}`);
    return ok();
  });

  test("B4-generateEnemy: 生成有效敌人", () => {
    const enemies = generateEnemy(1);
    if (!Array.isArray(enemies) || enemies.length === 0) return no("未生成敌人", enemies?.length);
    const e = enemies[0];
    if (!e.name || !e.hp || !e.atk || e.side !== "enemy") return no("属性缺失", JSON.stringify(e));
    return ok();
  });

  test("B5-tickBattle: 连续20轮决出胜负", () => {
    const s = { battle: {}, heroes: DEFAULT_STATE.team, player: { stage: "主线 1-1" } };
    let result;
    for (let i = 0; i < 20; i++) {
      result = tickBattle(s);
      if (result.victory !== null) break;
    }
    if (result.victory === null) return no("20轮后未决出胜负", JSON.stringify(result));
    if (result.progress !== 100) return no("结束后progress不是100", result.progress);
    return ok();
  });

  // =====================================================
  // 三、buildings.js 回归测试（6项）
  // =====================================================
  console.log("\n========== 三、buildings.js 回归测试 ==========");

  test("D1-getBuildings: 返回9种建筑定义", () => {
    const list = getBuildings();
    if (!Array.isArray(list) || list.length !== 9) return no("建筑数量错误", list.length);
    const ids = list.map(b => b.id);
    const required = ["juyiting", "tiejiang", "jiuguan", "xiaochang", "zhongyitang", "yaodian", "majiu", "cangku", "yanwuchang"];
    for (const id of required) {
      if (!ids.includes(id)) return no(`缺少建筑: ${id}`, ids);
    }
    return ok();
  });

  test("D2-getBuildingLevel: 获取建筑等级", () => {
    const s = { buildings: [{ id: "juyiting", level: 5 }, { id: "tiejiang", level: 3 }] };
    if (getBuildingLevel(s, "juyiting") !== 5) return no("等级不正确", getBuildingLevel(s, "juyiting"));
    if (getBuildingLevel(s, "tiejiang") !== 3) return no("等级不正确", getBuildingLevel(s, "tiejiang"));
    if (getBuildingLevel(s, "nonexistent") !== 0) return no("未建造应返回0", getBuildingLevel(s, "nonexistent"));
    return ok();
  });

  test("D3-getUpgradeCost: 返回升级消耗", () => {
    const costL1 = getUpgradeCost("juyiting", 1); // Lv.1→2
    if (!costL1 || costL1 < 0) return no("Lv.1升级消耗异常", costL1);
    // 验证成长公式: baseCost * costGrowth^(level-1)
    // juyiting baseCost=1000, costGrowth=2.5, level=1→cost=1000
    if (costL1 !== 1000) return no("juyiting Lv.1升级消耗应为1000", costL1);
    return ok();
  });

  test("D4-getUpgradeCost: 满级返回null", () => {
    const juyiting = getBuildings().find(b => b.id === "juyiting");
    const cost = getUpgradeCost("juyiting", juyiting.maxLv);
    if (cost !== null) return no("满级应返回null", cost);
    return ok();
  });

  test("D5-upgradeBuilding: 首次建造=添加建筑+扣银两", () => {
    const s = { resources: { silver: 5000 }, buildings: [] };
    const r = buildingUpgradeBuilding(s, "jiuguan");
    if (!r) return no("建造失败返回null", "null");
    if (!r.buildings.some(b => b.id === "jiuguan")) return no("建筑未添加", JSON.stringify(r.buildings));
    if (r.buildings.find(b => b.id === "jiuguan").level !== 1) return no("等级不是1", r.buildings.find(b => b.id === "jiuguan").level);
    if (r.resources.silver >= s.resources.silver) return no("银两未扣除", `${r.resources.silver} >= ${s.resources.silver}`);
    return ok();
  });

  test("D6-upgradeBuilding: 升级建筑+扣银两", () => {
    const s = { resources: { silver: 5000 }, buildings: [{ id: "tiejiang", level: 1 }] };
    const r = buildingUpgradeBuilding(s, "tiejiang");
    if (!r) return no("升级失败返回null", "null");
    if (r.buildings.find(b => b.id === "tiejiang").level !== 2) return no("等级未+1", r.buildings.find(b => b.id === "tiejiang").level);
    if (r.resources.silver >= s.resources.silver) return no("银两未扣除", `${r.resources.silver} >= ${s.resources.silver}`);
    return ok();
  });

  test("D7-upgradeBuilding: 满级返回null", () => {
    const maxLv = getBuildings().find(b => b.id === "juyiting").maxLv;
    const s = { resources: { silver: 50000 }, buildings: [{ id: "juyiting", level: maxLv }] };
    const r = buildingUpgradeBuilding(s, "juyiting");
    if (r !== null) return no("满级应返回null", "非null");
    return ok();
  });

  test("D8-upgradeBuilding: 银两不足返回null", () => {
    const s = { resources: { silver: 10 }, buildings: [{ id: "yaodian", level: 1 }] };
    const r = buildingUpgradeBuilding(s, "yaodian");
    if (r !== null) return no("应返回null(银两不足)", "非null");
    return ok();
  });

  test("D9-calculateBuildingBonus: 计算产出加成", () => {
    const s = { buildings: [{ id: "tiejiang", level: 3 }, { id: "jiuguan", level: 2 }] };
    const bonus = calculateBuildingBonus(s);
    if (bonus.atk !== 2 * 3) return no("atk加成计算错误", bonus.atk);
    if (bonus.silver !== 5 * 2) return no("silver加成计算错误", bonus.silver);
    if (bonus.hp !== 0) return no("hp应为0(未建药店)", bonus.hp);
    return ok();
  });

  test("D10-calculateBonus: 计算完整加成(扩展版)", () => {
    const s = { buildings: [
      { id: "juyiting", level: 2 },
      { id: "cangku", level: 3 },
      { id: "zhongyitang", level: 2 },
    ] };
    const bonus = calculateBonus(s);
    if (bonus.teamSlots !== 4 + 2) return no("上阵数加成错误", bonus.teamSlots);
    if (bonus.maxOfflineMinutes !== 480 + 60 * 3) return no("离线时长加成错误", bonus.maxOfflineMinutes);
    if (bonus.bondSlots !== 2) return no("羁绊槽位加成错误", bonus.bondSlots);
    return ok();
  });

  // =====================================================
  // 四、save.js 回归测试（6项）
  // =====================================================
  console.log("\n========== 四、save.js 回归测试 ==========");

  test("V1-saveToLocal/loadFromLocal: 保存+读取完整循环", () => {
    const s = normalizeState({ player: { name: "存档测试" } });
    const saveResult = saveToLocal(s);
    if (saveResult !== true) return no("保存失败", saveResult);
    const loaded = loadFromLocal();
    if (!loaded) return no("读取失败", "null");
    if (!loaded.state) return no("缺少state", JSON.stringify(Object.keys(loaded)));
    if (loaded.state.player.name !== "存档测试") return no("数据不一致", loaded.state.player.name);
    if (!loaded.timestamp || loaded.version !== 1) return no("元数据缺失", JSON.stringify({ ts: loaded.timestamp, v: loaded.version }));
    return ok();
  });

  test("V2-exportSave: 导出为JSON字符串", () => {
    const s = normalizeState({ player: { name: "导出测试" } });
    saveToLocal(s);
    const exported = exportSave();
    if (!exported || typeof exported !== "string") return no("导出不是字符串", typeof exported);
    const parsed = JSON.parse(exported);
    if (!parsed.state || parsed.state.player.name !== "导出测试") return no("导出数据不完整", parsed.state?.player?.name);
    return ok();
  });

  test("V3-importSave: 导入有效JSON恢复状态", () => {
    const s = normalizeState({ player: { name: "导入测试" } });
    saveToLocal(s);
    const exported = exportSave();
    if (!exported) return no("exportSave失败", "null");
    const result = importSave(exported);
    if (!result) return no("导入失败", "null");
    if (result.state.player.name !== "导入测试") return no("导入数据不一致", result.state.player.name);
    return ok();
  });

  test("V4-loadFromLocal: 无存档时返回null", () => {
    // 备份当前存档
    const backup = loadFromLocal();
    let backupJson = null;
    try { backupJson = JSON.stringify(backup); } catch (_) {}
    // 清空测试key
    try { localStorage.removeItem("shuihu_save_v1"); } catch (_) {}
    const loaded = loadFromLocal();
    const isNull = loaded === null;
    // 恢复存档（如果之前有的话）
    if (backupJson) {
      try { localStorage.setItem("shuihu_save_v1", backupJson); } catch (_) {}
    }
    if (!isNull) return no("无存档应返回null", JSON.stringify(loaded));
    return ok();
  });

  test("V5-importSave: 无效JSON返回null", () => {
    const result = importSave("这不是JSON");
    if (result !== null) return no("应返回null", JSON.stringify(result));
    return ok();
  });

  // =====================================================
  // 五、idle.js 回归测试（4项）
  // =====================================================
  console.log("\n========== 五、idle.js 回归测试 ==========");

  test("I1-calculateIdleReward: 返回结构{silver,grain,events,offlineMinutes}", () => {
    const s = { idle: { offlineMinutes: 60, silverPerHour: 920, grainPerHour: 28 } };
    const result = calculateIdleReward(s);
    if (!result || typeof result !== "object") return no("返回非对象", String(result));
    if (!("silver" in result) || !("grain" in result) || !("events" in result) || !("offlineMinutes" in result))
      return no("缺少字段", JSON.stringify(Object.keys(result)));
    return ok();
  });

  test("I2-calculateIdleReward: 离线1h银两=920×1×0.6=552", () => {
    const s = { idle: { offlineMinutes: 60, silverPerHour: 920, grainPerHour: 28 } };
    const result = calculateIdleReward(s);
    if (result.silver !== 552) return no("计算错误", `${result.silver} != 552`);
    return ok();
  });

  test("I3-calculateIdleReward: 离线12h上限", () => {
    const s = { idle: { offlineMinutes: 720, silverPerHour: 920, grainPerHour: 28 } };
    const result = calculateIdleReward(s);
    if (result.offlineMinutes !== 720) return no("cappedMinutes错误", result.offlineMinutes);
    if (result.silver !== Math.floor(920 * 12 * 0.6)) return no("12h收益错误", result.silver);
    return ok();
  });

  test("I4-calculateIdleReward: 离线24h截断为12h", () => {
    const s = { idle: { offlineMinutes: 1440, silverPerHour: 920, grainPerHour: 28 } };
    const result = calculateIdleReward(s);
    if (result.offlineMinutes !== 720) return no("未截断为12h", result.offlineMinutes);
    return ok();
  });

  // =====================================================
  // 六、边界/异常测试（5项）
  // =====================================================
  console.log("\n========== 六、边界/异常测试 ==========");

  test("E1-spendSilver: 银两不足返回null", () => {
    const s = { resources: { silver: 100, grain: 10, heroSoul: 0, stamina: 0, exp: 0 } };
    const r = spendSilver(s, 500);
    if (r !== null) return no("应返回null", "非null");
    return ok();
  });

  test("E2-consumeStamina: 体力不足返回null", () => {
    const s = { resources: { stamina: 5, silver: 100, grain: 10, heroSoul: 0, exp: 0 }, staminaLastTick: 1000,
      player: {}, progress: {}, idle: {}, battle: {}, team: [], equipment: [], buildings: [] };
    const r = consumeStamina(s, 10, 1000 + 1000);
    if (r !== null) return no("应返回null", "非null");
    return ok();
  });

  test("E3-tickBattle: 连续100次不崩溃", () => {
    const s = { battle: {}, heroes: DEFAULT_STATE.team, player: { stage: "主线 1-1" } };
    try {
      for (let i = 0; i < 100; i++) tickBattle(s);
    } catch (e) {
      return no("崩溃: " + e.message, "");
    }
    return ok();
  });

  test("E4-normalizeState({}): 空对象不崩溃", () => {
    const s = normalizeState({});
    if (!s?.player || !s?.team) return no("默认值缺失", "");
    return ok();
  });

  test("E5-spendSilver: 银两恰好够时成功扣到0", () => {
    const s = { resources: { silver: 100, grain: 10, heroSoul: 0, stamina: 0, exp: 0 } };
    const r = spendSilver(s, 100);
    if (!r) return no("应成功", "null");
    if (r.resources.silver !== 0) return no("银两应为0", r.resources.silver);
    return ok();
  });

  // =====================================================
  // 统计输出
  // =====================================================
  console.log("\n========================================");
  console.log("           回归测试统计结果");
  console.log("========================================");
  const passCount = results.filter(r => r.status === PASS).length;
  const failCount = results.filter(r => r.status === FAIL).length;
  console.log(`总测试: ${results.length} | 通过: ${passCount} | 失败: ${failCount} | 通过率: ${(passCount / results.length * 100).toFixed(1)}%`);
  console.log("$RESULT_START$");
  console.log(JSON.stringify(results, null, 2));
  console.log("$RESULT_END$");
  
  if (failCount > 0) process.exit(1);
}

runAll().catch(e => { console.error("测试脚本异常:", e); process.exit(1); });
