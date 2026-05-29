// 洗炼系统功能测试
import { getReforgeCost, previewReforge, applyReforge } from "../src/systems/reforge.js";

const testEquipments = [
  { id: "test_common", name: "木枪", quality: "common", level: 5, fixed_affixes: [{ type: "atk", value: 10, label: "攻+10" }], random_affixes: [], refineCount: 0 },
  { id: "test_good", name: "铁剑", quality: "good", level: 8, fixed_affixes: [{ type: "atk", value: 25, label: "攻+25" }], random_affixes: [{ type: "hp", value: 80, label: "HP+80" }], refineCount: 1 },
  { id: "test_rare", name: "丈八蛇矛", quality: "rare", level: 12, fixed_affixes: [{ type: "atk", value: 96, label: "攻+96" }], random_affixes: [{ type: "crit", value: 5, label: "暴击+5%" }], refineCount: 2 },
];

let errors = 0;

// 测试费用计算
console.log("=== 1. 费用计算 ===");
for (const equip of testEquipments) {
  const cost = getReforgeCost(equip);
  console.log(`  ${equip.name}(${equip.quality} Lv.${equip.level}): ${cost} 银两`);
}
// 验证: common*1*5*80=400, good*2*8*80=1280, rare*3*12*80=2880

// 测试预览
console.log("\n=== 2. 预览洗炼 ===");
for (const equip of testEquipments) {
  for (let i = 0; i < 3; i++) {
    const { oldAffixes, newAffixes } = previewReforge(equip);
    const oldStr = oldAffixes.map(a => a.label).join(",") || "空";
    const newStr = newAffixes.map(a => a.label).join(",");
    console.log(`  ${equip.name}: [${oldStr}] → [${newStr}]`);
    // 验证新词缀在范围内
    for (const a of newAffixes) {
      if (a.value < 0) errors++;
      if (!a.label) errors++;
    }
  }
}

// 测试执行洗炼
console.log("\n=== 3. 执行洗炼 ===");
const mockState = {
  resources: { silver: 10000, grain: 100 },
  equipment: [
    { id: "test_good", name: "铁剑", quality: "good", level: 8, fixed_affixes: [{ type: "atk", value: 25, label: "攻+25" }], random_affixes: [{ type: "hp", value: 80, label: "HP+80" }], refineCount: 1, stat: "攻+25" },
  ],
  team: [],
  battle: {},
  idle: { incomePerHour: {}, modifiers: {} },
  player: {},
  progress: {},
  buildings: [],
  pets: [],
};

const { newAffixes } = previewReforge(mockState.equipment[0]);
const result = applyReforge(mockState, "test_good", newAffixes);
if (result) {
  const reforgeEquip = result.equipment[0];
  console.log(`  银两: ${mockState.resources.silver} → ${result.resources.silver}`);
  console.log(`  词缀: [HP+80] → [${reforgeEquip.random_affixes.map(a => a.label).join(",")}]`);
  console.log(`  洗炼次数: 1 → ${reforgeEquip.refineCount}`);
  // 验证消耗
  const expectedCost = getReforgeCost(mockState.equipment[0]);
  if (result.resources.silver !== 10000 - expectedCost) {
    console.log(`  ERROR: 银两扣减不正确！期望 ${10000 - expectedCost}，实际 ${result.resources.silver}`);
    errors++;
  }
} else {
  console.log("  ERROR: applyReforge 返回 null");
  errors++;
}

// 测试银两不足
console.log("\n=== 4. 银两不足 ===");
const poorState = { ...mockState, resources: { silver: 50, grain: 100 } };
const poorResult = applyReforge(poorState, "test_good", newAffixes);
console.log(`  银两50时洗炼: ${poorResult === null ? '正确拒绝' : 'ERROR: 应返回 null'}`);
if (poorResult !== null) errors++;

console.log(`\n${errors > 0 ? `❌ ${errors} 个错误` : '✅ 全部通过'}`);
process.exit(errors > 0 ? 1 : 0);
