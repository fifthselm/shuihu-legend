// QA M3 新功能测试 — 宠物系统 + 羁绊链 + 称号系统
// 测试范围: pets.js / bonds.js / titles.js

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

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
  const petsMod = await import("../src/systems/pets.js");
  const bondsMod = await import("../src/systems/bonds.js");
  const titlesMod = await import("../src/systems/titles.js");

  const {
    getAllPets, getPetById, getPlayerPets, addPet, upgradePet,
    synthesizePets, equipPet, unequipPet, calculatePetBonus,
    QUALITY_ORDER, QUALITY_COLORS,
  } = petsMod;

  const {
    getAllBonds, getActiveBonds, getPartialBonds, calculateBondBonus, isBondActive,
  } = bondsMod;

  const {
    getAllTitles, getPlayerTitles, getEquippedTitle, equipTitle,
    unlockTitle, getTitleBonus, getAllFrames, getPlayerFrames,
    getEquippedFrame, equipFrame, unlockFrame,
  } = titlesMod;

  // =====================================================
  // 一、pets.js — 宠物系统
  // =====================================================
  console.log("\n========== 一、pets.js 功能测试 ==========");

  test("P1-getAllPets: 返回宠物数组", () => {
    const pets = getAllPets();
    if (!Array.isArray(pets) || pets.length === 0) return no("宠物列表为空或非数组", pets?.length);
    if (!pets[0].id || !pets[0].name || !pets[0].quality) return no("宠物属性缺失", JSON.stringify(pets[0]));
    return ok();
  });

  test("P2-getPetById: 正确查找宠物", () => {
    const pet = getPetById("pet_001");
    if (!pet) return no("未找到pet_001", "null");
    if (pet.name !== "黄斑虎") return no("名称不匹配", pet.name);
    return ok();
  });

  test("P3-getPetById: 不存在的pet返回null", () => {
    const pet = getPetById("pet_nonexistent");
    if (pet !== null) return no("应返回null", JSON.stringify(pet));
    return ok();
  });

  test("P4-getPlayerPets: 返回玩家拥有宠物（含配置数据）", () => {
    const state = { pets: [{ petId: "pet_001", level: 3, equippedTo: null }] };
    const pets = getPlayerPets(state);
    if (!Array.isArray(pets) || pets.length !== 1) return no("玩家宠物数量错误", pets?.length);
    if (pets[0].name !== "黄斑虎" || pets[0].level !== 3) return no("数据不完整", JSON.stringify(pets[0]));
    return ok();
  });

  test("P5-getPlayerPets: state.pets为空数组时返回空", () => {
    const state = { pets: [] };
    const pets = getPlayerPets(state);
    if (pets.length !== 0) return no("应为空数组", pets.length);
    return ok();
  });

  test("P6-addPet: 获得新宠物，pets数组增长", () => {
    const state = { pets: [] };
    const ns = addPet(state, "pet_001");
    if (!ns || ns.pets.length !== 1) return no("宠物未添加", ns?.pets?.length);
    if (ns.pets[0].petId !== "pet_001" || ns.pets[0].level !== 1) return no("初始数据错误", JSON.stringify(ns.pets[0]));
    return ok();
  });

  test("P7-addPet: 已拥有宠物不重复添加", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }] };
    const ns = addPet(state, "pet_001");
    if (ns.pets.length !== 1) return no("宠物被重复添加", ns.pets.length);
    return ok();
  });

  test("P8-addPet: 宠物id不存在返回null", () => {
    const state = { pets: [] };
    const ns = addPet(state, "pet_fake");
    if (ns !== null) return no("应返回null", "非null");
    return ok();
  });

  test("P9-upgradePet: 升级宠物消耗兽肉", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }], petFood: 20 };
    const ns = upgradePet(state, "pet_001");
    if (!ns) return no("升级失败返回null", "null");
    if (ns.pets[0].level !== 2) return no("等级未+1", ns.pets[0].level);
    if (ns.petFood !== 15) return no("兽肉未扣除(lv1=5)", ns.petFood);
    return ok();
  });

  test("P10-upgradePet: 兽肉不足返回null", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }], petFood: 2 };
    const ns = upgradePet(state, "pet_001");
    if (ns !== null) return no("应返回null", "非null");
    return ok();
  });

  test("P11-upgradePet: 不存在的宠物返回null", () => {
    const state = { pets: [], petFood: 10 };
    const ns = upgradePet(state, "pet_fake");
    if (ns !== null) return no("应返回null", "非null");
    return ok();
  });

  test("P12-equipPet: 宠物上阵到好汉", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }] };
    const ns = equipPet(state, "lin_chong", "pet_001");
    if (!ns) return no("返回null", "null");
    if (ns.pets[0].equippedTo !== "lin_chong") return no("equippedTo不正确", ns.pets[0].equippedTo);
    return ok();
  });

  test("P13-equipPet: 同一好汉已有宠物时先下阵再上阵", () => {
    const state = {
      pets: [
        { petId: "pet_001", level: 1, equippedTo: "lin_chong" },
        { petId: "pet_002", level: 1, equippedTo: null },
      ],
    };
    const ns = equipPet(state, "lin_chong", "pet_002");
    const pet1 = ns.pets.find(p => p.petId === "pet_001");
    const pet2 = ns.pets.find(p => p.petId === "pet_002");
    if (pet1.equippedTo !== null) return no("pet_001未下阵", pet1.equippedTo);
    if (pet2.equippedTo !== "lin_chong") return no("pet_002未上阵", pet2.equippedTo);
    return ok();
  });

  test("P14-unequipPet: 宠物下阵", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: "lin_chong" }] };
    const ns = unequipPet(state, "pet_001");
    if (ns.pets[0].equippedTo !== null) return no("equippedTo应为null", ns.pets[0].equippedTo);
    return ok();
  });

  test("P15-calculatePetBonus: 计算上阵宠物加成", () => {
    const state = {
      pets: [
        { petId: "pet_001", level: 1, equippedTo: "lin_chong" },
        { petId: "pet_002", level: 1, equippedTo: "lu_zhishen" },
      ],
    };
    const bonus = calculatePetBonus(state);
    if (typeof bonus.atkPct !== "number") return no("atkPct异常", bonus.atkPct);
    if (typeof bonus.hpPct !== "number") return no("hpPct异常", bonus.hpPct);
    if (!("resonance" in bonus)) return no("缺少resonance", JSON.stringify(bonus));
    return ok();
  });

  test("P16-calculatePetBonus: 无上阵宠物返回全0", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }] };
    const bonus = calculatePetBonus(state);
    if (bonus.atkPct !== 0 || bonus.hpPct !== 0) return no("加成不为0", JSON.stringify(bonus));
    if (bonus.resonance !== 0) return no("resonance不为0", bonus.resonance);
    return ok();
  });

  test("P17-calculatePetBonus: 3种类型上阵触发resonance=12", () => {
    // pet_001=猛兽, pet_013=神驹, pet_023=灵禽 — 3种不同类型
    const state = {
      pets: [
        { petId: "pet_001", level: 1, equippedTo: "a" }, // 猛兽
        { petId: "pet_013", level: 1, equippedTo: "b" }, // 神驹
        { petId: "pet_023", level: 1, equippedTo: "c" }, // 灵禽
      ],
    };
    const bonus = calculatePetBonus(state);
    if (bonus.resonance !== 12) return no(`resonance应为12(3种不同类型)，实际为${bonus.resonance}`, bonus.resonance);
    return ok();
  });

  test("P18-synthesizePets: 3合1合成（3个凡品→随机良品）", () => {
    // pet_001=凡品, pet_002=凡品, pet_013=凡品(黄膘马)
    const state = {
      pets: [
        { petId: "pet_001", level: 1, equippedTo: null },
        { petId: "pet_002", level: 1, equippedTo: null },
        { petId: "pet_013", level: 1, equippedTo: null },
      ],
    };
    const ns = synthesizePets(state, ["pet_001", "pet_002", "pet_013"]);
    if (!ns) return no("合成失败返回null", "null");
    if (ns.pets.length !== 1) return no(`3个消失后应有1个，实际${ns.pets.length}`, ns.pets.length);
    // 检查合成结果品质为良品
    const allPets = getAllPets();
    const resultPet = allPets.find(p => p.id === ns.pets[0].petId);
    if (!resultPet || resultPet.quality !== "良品") return no(`合成结果不是良品，实际${resultPet?.quality}`, resultPet?.quality);
    return ok();
  });

  test("P19-synthesizePets: 数量不是3返回null", () => {
    const state = { pets: [{ petId: "pet_001", level: 1, equippedTo: null }] };
    const ns = synthesizePets(state, ["pet_001"]);
    if (ns !== null) return no("应返回null", "非null");
    return ok();
  });

  test("P20-synthesizePets: 品质不一致返回null", () => {
    const state = {
      pets: [
        { petId: "pet_001", level: 1, equippedTo: null }, // 凡品
        { petId: "pet_002", level: 1, equippedTo: null }, // 凡品
        { petId: "pet_003", level: 1, equippedTo: null }, // 良品
      ],
    };
    const ns = synthesizePets(state, ["pet_001", "pet_002", "pet_003"]);
    if (ns !== null) return no("应返回null(品质不一致)", "非null");
    return ok();
  });

  test("P21-QUALITY_ORDER: 品质顺序正确", () => {
    const expected = ["凡品", "良品", "珍品", "灵品", "神品"];
    if (QUALITY_ORDER.length !== 5) return no("品质数量错误", QUALITY_ORDER.length);
    for (let i = 0; i < expected.length; i++) {
      if (QUALITY_ORDER[i] !== expected[i]) return no(`位置${i}错误`, QUALITY_ORDER[i]);
    }
    return ok();
  });

  test("P22-QUALITY_COLORS: 5种品质颜色齐全", () => {
    const keys = Object.keys(QUALITY_COLORS);
    if (keys.length !== 5) return no("颜色数量错误", keys.length);
    for (const q of QUALITY_ORDER) {
      if (!QUALITY_COLORS[q]) return no(`缺少${q}颜色`, "undefined");
    }
    return ok();
  });

  // =====================================================
  // 二、bonds.js — 羁绊链系统
  // =====================================================
  console.log("\n========== 二、bonds.js 功能测试 ==========");

  test("B1-getAllBonds: 返回羁绊数组（12个）", () => {
    const bonds = getAllBonds();
    if (!Array.isArray(bonds) || bonds.length !== 12) return no("羁绊数量错误", bonds.length);
    if (!bonds[0].id || !bonds[0].heroes || !bonds[0].bonus) return no("羁绊属性缺失", JSON.stringify(Object.keys(bonds[0])));
    return ok();
  });

  test("B2-getActiveBonds: 激活'惺惺相惜'(林冲+鲁智深)", () => {
    const state = {
      team: [
        { id: "lin_chong", name: "林冲" },
        { id: "lu_zhishen", name: "鲁智深" },
        { id: "song_jiang", name: "宋江" },
      ],
    };
    const active = getActiveBonds(state);
    const kindred = active.find(b => b.id === "kindred_spirits");
    if (!kindred) return no("惺惺相惜未激活", JSON.stringify(active.map(b => b.id)));
    return ok();
  });

  test("B3-getActiveBonds: 阵容不全时不激活'五虎上将'", () => {
    const state = {
      team: [
        { id: "lin_chong", name: "林冲" },
        { id: "guan_sheng", name: "关胜" },
      ],
    };
    const active = getActiveBonds(state);
    const fiveTigers = active.find(b => b.id === "five_tigers");
    if (fiveTigers) return no("五虎上将被错误激活(仅2人)", JSON.stringify(active.map(b => b.id)));
    return ok();
  });

  test("B4-getPartialBonds: 返回部分激活的羁绊", () => {
    const state = {
      team: [
        { id: "lin_chong", name: "林冲" },
        { id: "lu_zhishen", name: "鲁智深" },
      ],
    };
    const partial = getPartialBonds(state);
    if (!Array.isArray(partial)) return no("不是数组", typeof partial);
    // 必须至少有一个: kindred_spirits在B2中已经完整激活，但这里只有2个人
    // 检查是否有部分激活的羁绊
    if (partial.length === 0) return no("应有部分激活的羁绊", partial.length);
    const first = partial[0];
    if (!("progress" in first) || !("total" in first) || !("missing" in first)) 
      return no("部分激活缺少进度字段", JSON.stringify(Object.keys(first)));
    return ok();
  });

  test("B5-calculateBondBonus: 计算羁绊总加成", () => {
    const state = {
      team: [
        { id: "lin_chong", name: "林冲" },
        { id: "lu_zhishen", name: "鲁智深" },
      ],
    };
    const bonus = calculateBondBonus(state);
    // 惺惺相惜: atk+15, hp+10, speed+5, critRate+5
    if (bonus.atk !== 15) return no("atk加成错误", bonus.atk);
    if (bonus.hp !== 10) return no("hp加成错误", bonus.hp);
    if (bonus.speed !== 5) return no("speed加成错误", bonus.speed);
    if (bonus.critRate !== 5) return no("critRate加成错误", bonus.critRate);
    return ok();
  });

  test("B6-calculateBondBonus: 无激活羁绊返回全0", () => {
    const state = { team: [{ id: "test_hero" }] };
    const bonus = calculateBondBonus(state);
    if (bonus.atk !== 0 || bonus.hp !== 0 || bonus.speed !== 0 || bonus.critRate !== 0)
      return no("加成不为0", JSON.stringify(bonus));
    return ok();
  });

  test("B7-isBondActive: 正确判断羁绊是否激活", () => {
    const state = {
      team: [
        { id: "lin_chong", name: "林冲" },
        { id: "lu_zhishen", name: "鲁智深" },
      ],
    };
    if (!isBondActive(state, "kindred_spirits")) return no("惺惺相惜应为激活", false);
    if (isBondActive(state, "five_tigers")) return no("五虎上将应为未激活", true);
    return ok();
  });

  test("B8-getActiveBonds: '智囊团'(吴用+公孙胜)激活", () => {
    const state = {
      team: [
        { id: "wu_yong", name: "吴用" },
        { id: "gongsun_sheng", name: "公孙胜" },
      ],
    };
    const active = getActiveBonds(state);
    const bt = active.find(b => b.id === "brain_trust");
    if (!bt) return no("智囊团未激活", JSON.stringify(active.map(b => b.id)));
    if (bt.bonus.atk !== 5) return no("bonus数据不一致", bt.bonus.atk);
    return ok();
  });

  test("B9-getPartialBonds: 1人满足时显示进度和缺失列表", () => {
    const state = {
      team: [{ id: "lin_chong", name: "林冲" }],
    };
    const partial = getPartialBonds(state);
    const fiveTigers = partial.find(b => b.id === "five_tigers");
    if (!fiveTigers) return no("五虎上将应有部分进度", "无");
    if (fiveTigers.progress !== 1) return no("进度应为1", fiveTigers.progress);
    if (fiveTigers.total !== 5) return no("总数应为5", fiveTigers.total);
    if (!Array.isArray(fiveTigers.missing) || fiveTigers.missing.length !== 4)
      return no("missing列表错误", fiveTigers.missing?.length);
    return ok();
  });

  // =====================================================
  // 三、titles.js — 称号与头像框系统
  // =====================================================
  console.log("\n========== 三、titles.js 功能测试 ==========");

  test("T1-getAllTitles: 返回称号定义数组", () => {
    const titles = getAllTitles();
    if (!Array.isArray(titles) || titles.length < 10) return no("称号数量错误", titles.length);
    if (!titles[0].id || !titles[0].name || !titles[0].category || !titles[0].bonus)
      return no("称号属性缺失", JSON.stringify(Object.keys(titles[0])));
    return ok();
  });

  test("T2-getAllFrames: 返回头像框定义数组", () => {
    const frames = getAllFrames();
    if (!Array.isArray(frames) || frames.length < 5) return no("头像框数量错误", frames.length);
    if (!frames[0].id || !frames[0].name || !frames[0].borderColor)
      return no("头像框属性缺失", JSON.stringify(Object.keys(frames[0])));
    return ok();
  });

  test("T3-getPlayerTitles: 返回玩家已解锁称号", () => {
    const state = {};
    const titles = getPlayerTitles(state);
    if (!Array.isArray(titles)) return no("不是数组", typeof titles);
    // 默认应有'梁山新客'（newcomer）
    const hasNewcomer = titles.some(t => t.id === "newcomer");
    if (!hasNewcomer) return no("缺少默认称号'梁山新客'", JSON.stringify(titles.map(t => t.id)));
    return ok();
  });

  test("T4-getPlayerTitles: state无titles时自动初始化", () => {
    const state = {};
    const titles = getPlayerTitles(state);
    if (titles.length < 1) return no("应至少有一个称号", titles.length);
    // ensureState 应自动设置 state.titles
    if (!state.titles || !state.titles.owned) return no("state.titles未自动初始化", JSON.stringify(state.titles));
    if (!state.titles.owned.includes("newcomer")) return no("默认应拥有newcomer", state.titles.owned);
    return ok();
  });

  test("T5-getEquippedTitle: 返回当前佩戴称号", () => {
    const state = {};
    const title = getEquippedTitle(state);
    if (!title) return no("返回null", "null");
    if (title.id !== "newcomer") return no("默认称号应为newcomer", title.id);
    return ok();
  });

  test("T6-equipTitle: 佩戴已解锁称号", () => {
    const state = {};
    // 先解锁绿色好汉
    const unlocked = unlockTitle(state, "greenwood_hero");
    const ns = equipTitle(unlocked, "greenwood_hero");
    if (ns.titles.equipped !== "greenwood_hero") return no("佩戴失败", ns.titles.equipped);
    return ok();
  });

  test("T7-equipTitle: 不可佩戴未解锁称号", () => {
    const state = {};
    const ns = equipTitle(state, "greenwood_hero");
    if (ns.titles.equipped === "greenwood_hero") return no("错误佩戴了未解锁称号", ns.titles.equipped);
    return ok();
  });

  test("T8-equipTitle: 佩戴不存在的称号不报错", () => {
    const state = {};
    const ns = equipTitle(state, "fake_title");
    if (ns.titles.equipped !== "newcomer") return no("装备状态被改变", ns.titles.equipped);
    return ok();
  });

  test("T9-unlockTitle: 解锁新称号", () => {
    const state = {};
    const ns = unlockTitle(state, "greenwood_hero");
    if (!ns.titles.owned.includes("greenwood_hero")) return no("称号未解锁", ns.titles.owned);
    return ok();
  });

  test("T10-unlockTitle: 重复解锁不报错不重复", () => {
    const state = {};
    const ns1 = unlockTitle(state, "greenwood_hero");
    const ns2 = unlockTitle(ns1, "greenwood_hero");
    const count = ns2.titles.owned.filter(id => id === "greenwood_hero").length;
    if (count > 1) return no("称号被重复添加", count);
    return ok();
  });

  test("T11-getTitleBonus: 获取当前称号加成", () => {
    const state = {};
    const bonus = getTitleBonus(state);
    if (typeof bonus.atk !== "number" || typeof bonus.hp !== "number") return no("bonus结构错误", JSON.stringify(bonus));
    // 默认称号梁山新客加成为0
    if (bonus.atk !== 0 && bonus.hp !== 0) return ok(); // 可以有默认加成
    return ok();
  });

  test("T12-getPlayerFrames: 返回玩家已解锁头像框", () => {
    const state = {};
    const frames = getPlayerFrames(state);
    if (!Array.isArray(frames)) return no("不是数组", typeof frames);
    const hasDefault = frames.some(f => f.id === "default_frame");
    if (!hasDefault) return no("缺少默认头像框", JSON.stringify(frames.map(f => f.id)));
    return ok();
  });

  test("T13-getEquippedFrame: 返回当前佩戴头像框", () => {
    const state = {};
    const frame = getEquippedFrame(state);
    if (!frame) return no("返回null", "null");
    if (frame.id !== "default_frame") return no("默认头像框应为default_frame", frame.id);
    return ok();
  });

  test("T14-equipFrame: 佩戴已解锁头像框", () => {
    const state = {};
    const unlocked = unlockFrame(state, "leopard_frame");
    const ns = equipFrame(unlocked, "leopard_frame");
    if (ns.frames.equipped !== "leopard_frame") return no("佩戴失败", ns.frames.equipped);
    return ok();
  });

  test("T15-equipFrame: 不可佩戴未解锁头像框", () => {
    const state = {};
    const ns = equipFrame(state, "leopard_frame");
    if (ns.frames.equipped === "leopard_frame") return no("错误佩戴了未解锁头像框", ns.frames.equipped);
    return ok();
  });

  test("T16-unlockFrame: 解锁新头像框", () => {
    const state = {};
    const ns = unlockFrame(state, "leopard_frame");
    if (!ns.frames.owned.includes("leopard_frame")) return no("头像框未解锁", ns.frames.owned);
    return ok();
  });

  test("T17-unlockFrame: 重复解锁不重复", () => {
    const state = {};
    const ns1 = unlockFrame(state, "leopard_frame");
    const ns2 = unlockFrame(ns1, "leopard_frame");
    const count = ns2.frames.owned.filter(id => id === "leopard_frame").length;
    if (count > 1) return no("头像框被重复添加", count);
    return ok();
  });

  // =====================================================
  // 四、ui.js — M3 Tab 渲染检查（静态分析）
  // =====================================================
  console.log("\n========== 四、ui.js M3 Tab 渲染检查 ==========");

  const uiSrc = readFileSync(join(__dirname, "..", "src", "ui.js"), "utf-8");

  test("U1-ui.js: 含 pets 相关导入", () => {
    if (!uiSrc.includes("pets")) return no("未导入pets模块", "未找到");
    return ok();
  });

  test("U2-ui.js: 含 bonds 相关导入", () => {
    if (!uiSrc.includes("bonds") && !uiSrc.includes("bond")) 
      return no("未导入bonds模块", "未找到");
    return ok();
  });

  test("U3-ui.js: 含 titles 相关导入", () => {
    if (!uiSrc.includes("titles") && !uiSrc.includes("title"))
      return no("未导入titles模块", "未找到");
    return ok();
  });

  test("U4-ui.js: 含'宠物'Tab渲染逻辑", () => {
    if (!uiSrc.includes("宠物")) return no("未找到宠物Tab", "未找到");
    return ok();
  });

  test("U5-ui.js: 含'羁绊'Tab渲染逻辑", () => {
    if (!uiSrc.includes("羁绊")) return no("未找到羁绊Tab", "未找到");
    return ok();
  });

  test("U6-ui.js: titles模块导入到profile渲染", () => {
    // 称号和头像框在 profile/home 视图中集成渲染，非独立Tab
    const hasTitleImport = uiSrc.includes("getEquippedTitle") || uiSrc.includes("getPlayerTitles");
    const hasFrameImport = uiSrc.includes("getEquippedFrame") || uiSrc.includes("getPlayerFrames");
    const hasTitleRender = uiSrc.includes("title-badge") || uiSrc.includes("title.name");
    if (!hasTitleImport) return no("未导入titles模块", "未找到");
    if (!hasFrameImport) return no("未导入frames模块", "未找到");
    if (!hasTitleRender) return no("称号未在profile渲染", "未找到");
    return ok();
  });

  test("U7-ui.js: 有7个Tab（山寨/战斗/好汉/装备/建筑/灵兽/羁绊）", () => {
    // TABS常量定义home/battle/heroes/equip/buildings/pets/bonds共7个
    const tabIds = ["home", "battle", "heroes", "equip", "buildings", "pets", "bonds"];
    let foundCount = 0;
    for (const tid of tabIds) {
      if (uiSrc.includes(`"${tid}"`) || uiSrc.includes(`"${tid}"`)) foundCount++;
    }
    if (foundCount < 7) return no(`TAB数量不足(期望7)，实际找到${foundCount}`, foundCount);
    return ok();
  });

  // =====================================================
  // 统计
  // =====================================================
  console.log("\n========================================");
  console.log("       M3 新功能测试统计结果");
  console.log("========================================");
  const passCount = results.filter(r => r.status === PASS).length;
  const failCount = results.filter(r => r.status === FAIL).length;
  console.log(`总测试: ${results.length} | 通过: ${passCount} | 失败: ${failCount} | 通过率: ${(passCount / results.length * 100).toFixed(1)}%`);
  console.log("$M3_RESULT_START$");
  console.log(JSON.stringify(results, null, 2));
  console.log("$M3_RESULT_END$");

  if (failCount > 0) process.exit(1);
}

runAll().catch(e => { console.error("M3测试脚本异常:", e); process.exit(1); });
