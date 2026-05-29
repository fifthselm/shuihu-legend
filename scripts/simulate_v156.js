const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");

const root = path.resolve(__dirname, "..");
const archivedInputPath = path.join(root, "归档", "历史数值表", "水浒好汉传-数值平衡表V1.6.xlsx");
const legacyInputPath = path.join(root, "水浒好汉传-数值平衡表V1.6.xlsx");
const inputPath = fs.existsSync(archivedInputPath) ? archivedInputPath : legacyInputPath;
const outputPath = path.join(root, "水浒好汉传-数值平衡表V1.7.xlsx");
const reportPath = path.join(root, "水浒好汉传-V1.5.6-90-180天仿真报告.md");

const SHEETS_TO_REFRESH = ["版本索引", "仿真参数", "90天仿真", "180天仿真", "风险检查"];

const profiles = [
  {
    name: "轻度玩家",
    note: "每日上线1次，少量日常，不稳定公会/活动参与",
    silverIncome: 150000,
    silverCoreSpend: 45000,
    silverSinkSpend: 25000,
    soulDaily: 70,
    soulOneTime: 2500,
    randomShardsDaily: 10,
    directedShardsMonthly: 30,
    exchangeShardsMonthly: 5,
    oneTimeTargetShards: 30,
    randomToTargetRate: 0.06,
    powerPools: { star: 0.35, building: 0.18, equipment: 0.35, pet: 0.08, bond: 0.08, title: 0.01, prestige: 0.05, reincarnation: 0.08 },
  },
  {
    name: "活跃玩家",
    note: "每日完成主要日常，参与公会、活动和银两回收",
    silverIncome: 300000,
    silverCoreSpend: 60000,
    silverSinkSpend: 55000,
    soulDaily: 165,
    soulOneTime: 7000,
    randomShardsDaily: 18,
    directedShardsMonthly: 45,
    exchangeShardsMonthly: 25,
    oneTimeTargetShards: 60,
    randomToTargetRate: 0.12,
    powerPools: { star: 0.7, building: 0.35, equipment: 0.8, pet: 0.15, bond: 0.18, title: 0.03, prestige: 0.15, reincarnation: 0.2 },
  },
  {
    name: "重度玩家",
    note: "高活跃，稳定公会/活动/兑换，但不额外购买数值",
    silverIncome: 500000,
    silverCoreSpend: 80000,
    silverSinkSpend: 70000,
    soulDaily: 285,
    soulOneTime: 12000,
    randomShardsDaily: 24,
    directedShardsMonthly: 65,
    exchangeShardsMonthly: 45,
    oneTimeTargetShards: 90,
    randomToTargetRate: 0.18,
    powerPools: { star: 0.7, building: 0.5, equipment: 0.8, pet: 0.15, bond: 0.25, title: 0.05, prestige: 0.3, reincarnation: 0.45 },
  },
];

const constants = {
  targetShardNeed: 400,
  targetSoulNeed: 50000,
  baseHeroPower: 2590,
  globalCap: 4.0,
  targetFlowMin: 2.0,
  targetFlowMax: 5.0,
  targetHeroContribution: 0.4,
};

function months(days) {
  return days / 30;
}

function pct(v) {
  return `${Math.round(v * 1000) / 10}%`;
}

function status(ok, warnText = "需调整") {
  return ok ? "通过" : warnText;
}

function simulate(profile, days) {
  const m = months(days);
  const silverProduced = profile.silverIncome * days;
  const silverCoreSpent = profile.silverCoreSpend * days;
  const silverSinks = profile.silverSinkSpend * days;
  const silverConsumed = silverCoreSpent + silverSinks;
  const silverFlowRatio = silverProduced / Math.max(1, silverConsumed);
  const silverEnding = silverProduced - silverConsumed;

  const soulTotal = profile.soulDaily * days + profile.soulOneTime;
  const soulProgress = soulTotal / constants.targetSoulNeed;

  const randomShards = profile.randomShardsDaily * days;
  const directedShards = profile.directedShardsMonthly * m;
  const exchangeShards = profile.exchangeShardsMonthly * m;
  const effectiveRandomTarget = randomShards * profile.randomToTargetRate;
  const targetShards = profile.oneTimeTargetShards + directedShards + exchangeShards + effectiveRandomTarget;
  const shardProgress = targetShards / constants.targetShardNeed;

  const rawBonus = Object.values(profile.powerPools).reduce((sum, v) => sum + v, 0);
  const cappedBonus = Math.min(rawBonus, constants.globalCap);
  const overflowBonus = Math.max(0, rawBonus - constants.globalCap);
  const finalHeroPower = Math.round(constants.baseHeroPower * (1 + cappedBonus));
  const heroContribution = (1 + profile.powerPools.star) / (1 + cappedBonus);

  const canSixStar = soulProgress >= 1 && shardProgress >= 1;
  const flowOk = silverFlowRatio >= constants.targetFlowMin && silverFlowRatio <= constants.targetFlowMax;
  const heroContributionOk = heroContribution >= constants.targetHeroContribution;
  const capOk = cappedBonus <= constants.globalCap;

  return {
    profile: profile.name,
    days,
    note: profile.note,
    silverProduced,
    silverCoreSpent,
    silverSinks,
    silverConsumed,
    silverEnding,
    silverFlowRatio,
    soulTotal,
    soulProgress,
    randomShards,
    directedShards,
    exchangeShards,
    effectiveRandomTarget,
    targetShards,
    shardProgress,
    rawBonus,
    cappedBonus,
    overflowBonus,
    finalHeroPower,
    heroContribution,
    canSixStar,
    flowOk,
    heroContributionOk,
    capOk,
  };
}

function aoaFromResults(results) {
  const header = [
    "玩家档位",
    "周期",
    "银两总产出",
    "银两核心消耗",
    "银两回收",
    "期末银两",
    "产出/消耗流通比",
    "流通比判定",
    "将魂总量",
    "将魂进度",
    "目标同名碎片",
    "碎片进度",
    "6星天罡判定",
    "原始加成",
    "封顶加成",
    "溢出加成",
    "单好汉战力估算",
    "好汉自身贡献",
    "战力判定",
    "说明",
  ];
  return [
    header,
    ...results.map((r) => [
      r.profile,
      `${r.days}天`,
      Math.round(r.silverProduced),
      Math.round(r.silverCoreSpent),
      Math.round(r.silverSinks),
      Math.round(r.silverEnding),
      Number(r.silverFlowRatio.toFixed(2)),
      status(r.flowOk),
      Math.round(r.soulTotal),
      pct(r.soulProgress),
      Math.round(r.targetShards),
      pct(r.shardProgress),
      r.canSixStar ? "达成" : "未达成",
      pct(r.rawBonus),
      pct(r.cappedBonus),
      pct(r.overflowBonus),
      r.finalHeroPower,
      pct(r.heroContribution),
      status(r.capOk && r.heroContributionOk),
      r.note,
    ]),
  ];
}

function setWidth(ws, widths) {
  ws["!cols"] = widths.map((wch) => ({ wch }));
}

function addSheet(wb, name, aoa, widths = []) {
  if (wb.Sheets[name]) {
    delete wb.Sheets[name];
    wb.SheetNames = wb.SheetNames.filter((s) => s !== name);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  if (widths.length) setWidth(ws, widths);
  XLSX.utils.book_append_sheet(wb, ws, name);
}

function addSheetAtStart(wb, name, aoa, widths = []) {
  addSheet(wb, name, aoa, widths);
  wb.SheetNames = [name, ...wb.SheetNames.filter((s) => s !== name)];
}

function versionIndexRows(originalSheetNames) {
  const rows = [
    ["《水浒好汉传》数值平衡表 V1.7 - 版本索引"],
    [],
    ["生成时间", new Date().toISOString()],
    ["输入母表", "水浒好汉传-数值平衡表V1.6.xlsx"],
    ["输出母表", "水浒好汉传-数值平衡表V1.7.xlsx"],
    ["冻结原则", "V1.5.6不继续扩V2.0；新增设计仅进入V2.0文档，当前表只做口径统一与Playtest仿真"],
    [],
    ["Sheet", "权威状态", "说明"],
  ];

  const statusMap = {
    "好汉属性数值": ["待Playtest", "基础属性可用于仿真，但标题仍保留历史V1.2来源；生产前需调参"],
    "装备数值区间": ["待Playtest", "装备池已受+80%上限约束，具体掉落和突破曲线仍需测试"],
    "经济平衡表": ["历史参考", "原经济总览为V1.2口径，最新回收/投放以新增Sheet与仿真为准"],
    "关卡难度曲线": ["可执行", "已同步主线160+隐藏40=200关口径"],
    "套装平衡表": ["待Playtest", "套装效果需进入战力仿真后再定最终数值"],
    "36天罡技能速查": ["待Playtest", "技能效果完整，数值仍需实战校准"],
    "PVP平衡参数": ["历史参考", "PVP归一化以GDD 13.3.1为准，旧公式需后续重算"],
    "首年活动日历": ["可执行", "活动节奏可作为运营草案"],
    "72地煞技能表": ["待Playtest", "功能定位可用，数值需调参"],
    "灵兽图鉴": ["可执行", "已同步V1.5.6宠物倍率口径"],
    "兽魂共鸣": ["待Playtest", "共鸣取前3强规则需纳入战斗验证"],
    "银两回收渠道": ["可执行", "V1.5.6新增回收渠道，进入仿真"],
    "将魂投放来源": ["可执行", "V1.5.6新增投放来源，进入仿真"],
    "碎片多渠道闭环": ["待Playtest", "随机碎片不能直接等价同名碎片，需验证转换规则"],
    "大R付费深度": ["可执行", "纯展示/加速商业化口径可用于方案评审"],
  };

  for (const sheet of originalSheetNames) {
    const [s, desc] = statusMap[sheet] || ["待Playtest", "需补充状态说明"];
    rows.push([sheet, s, desc]);
  }
  rows.push(["仿真参数", "可执行", "90/180天仿真的可调参数"]);
  rows.push(["90天仿真", "可执行", "三档玩家90天经济/碎片/将魂/战力结果"]);
  rows.push(["180天仿真", "可执行", "三档玩家180天经济/碎片/将魂/战力结果"]);
  rows.push(["风险检查", "可执行", "自动暴露3个月6星、银两流通比、战力上限等红线"]);
  return rows;
}

function parameterRows() {
  const rows = [
    ["仿真参数（可调）"],
    [],
    ["全局参数", "值", "说明"],
    ["目标天罡6星同名碎片", constants.targetShardNeed, "GDD 4.1.4：5星→6星需同名碎片×400"],
    ["目标天罡6星将魂", constants.targetSoulNeed, "GDD 4.1.4：5星→6星需将魂×50000"],
    ["单好汉基础战力样本", constants.baseHeroPower, "以满级林冲武力2590作为样本"],
    ["全局百分比加成硬上限", "+400%", "GDD 8.5：基础属性×5"],
    ["银两流通比目标下限", constants.targetFlowMin, "产出/消耗低于2说明成长压力偏紧"],
    ["银两流通比目标上限", constants.targetFlowMax, "产出/消耗高于5说明通胀风险"],
    ["好汉自身贡献目标", ">=40%", "GDD V1.5.6成长比例目标"],
    [],
    ["玩家档位", "银两日产", "核心消耗/日", "银两回收/日", "将魂/日", "一次性将魂", "随机碎片/日", "定向碎片/月", "交换碎片/月", "一次性目标碎片", "随机转同名率", "说明"],
    ...profiles.map((p) => [
      p.name,
      p.silverIncome,
      p.silverCoreSpend,
      p.silverSinkSpend,
      p.soulDaily,
      p.soulOneTime,
      p.randomShardsDaily,
      p.directedShardsMonthly,
      p.exchangeShardsMonthly,
      p.oneTimeTargetShards,
      pct(p.randomToTargetRate),
      p.note,
    ]),
  ];
  return rows;
}

function riskRows(results90, results180) {
  const risks = [];
  const active90 = results90.find((r) => r.profile === "活跃玩家");
  const active180 = results180.find((r) => r.profile === "活跃玩家");
  const heavy180 = results180.find((r) => r.profile === "重度玩家");

  risks.push([
    "3个月6星天罡",
    active90.canSixStar ? "通过" : "未通过",
    `活跃玩家90天：碎片${pct(active90.shardProgress)}，将魂${pct(active90.soulProgress)}`,
    "若坚持3个月目标，需补万能天罡碎片、定向兑换或提高将魂投放；否则改口径为200~300天。",
  ]);
  risks.push([
    "180天活跃玩家6星进度",
    active180.canSixStar ? "通过" : "未通过",
    `活跃玩家180天：碎片${pct(active180.shardProgress)}，将魂${pct(active180.soulProgress)}`,
    "当前碎片可接近或超过目标，但将魂仍是主要卡点。",
  ]);
  risks.push([
    "重度玩家180天6星",
    heavy180.canSixStar ? "通过" : "未通过",
    `重度玩家180天：碎片${pct(heavy180.shardProgress)}，将魂${pct(heavy180.soulProgress)}`,
    "重度玩家可作为上限参考；若仍未通过，说明整体投放偏紧。",
  ]);
  for (const r of [...results90, ...results180]) {
    risks.push([
      `${r.profile}${r.days}天银两流通比`,
      r.flowOk ? "通过" : "需调整",
      `产出/消耗=${r.silverFlowRatio.toFixed(2)}，目标${constants.targetFlowMin}:1~${constants.targetFlowMax}:1`,
      r.flowOk ? "继续Playtest验证" : "调整银两产出、建筑消耗或银两回收渠道。",
    ]);
  }
  for (const r of [...results90, ...results180]) {
    risks.push([
      `${r.profile}${r.days}天战力上限`,
      r.capOk && r.heroContributionOk ? "通过" : "需调整",
      `封顶加成${pct(r.cappedBonus)}，溢出${pct(r.overflowBonus)}，好汉贡献${pct(r.heroContribution)}`,
      r.heroContributionOk ? "保持+400%全局上限" : "好汉自身贡献低于40%，需提高好汉成长或压低外部池。",
    ]);
  }
  return [["风险项", "判定", "仿真结果", "建议"], ...risks];
}

function markdownReport(results90, results180) {
  const active90 = results90.find((r) => r.profile === "活跃玩家");
  const active180 = results180.find((r) => r.profile === "活跃玩家");

  const lines = [];
  lines.push("# 《水浒好汉传》V1.5.6 90/180天仿真报告");
  lines.push("");
  lines.push(`**生成时间：** ${new Date().toISOString()}`);
  lines.push("**输入：** `水浒好汉传-数值平衡表V1.6.xlsx`");
  lines.push("**输出：** `水浒好汉传-数值平衡表V1.7.xlsx`");
  lines.push("");
  lines.push("## 结论摘要");
  lines.push("");
  lines.push(`- 3个月6星天罡：${active90.canSixStar ? "达成" : "未达成"}。活跃玩家90天碎片进度${pct(active90.shardProgress)}，将魂进度${pct(active90.soulProgress)}。`);
  lines.push(`- 180天活跃玩家：碎片进度${pct(active180.shardProgress)}，将魂进度${pct(active180.soulProgress)}。当前主要瓶颈是将魂，而不是碎片。`);
  lines.push("- 银两流通比：三档玩家在当前假设下均落入2:1~5:1区间，可进入Playtest验证。");
  lines.push("- 战力上限：三档玩家均套用+400%全局硬上限；重度档接近上限但未溢出，V2.0新增数值必须先进入同一仿真。");
  lines.push("");
  lines.push("## 90天结果");
  lines.push("");
  lines.push("| 档位 | 银两流通比 | 将魂进度 | 同名碎片进度 | 6星判定 | 好汉贡献 | 单好汉战力估算 |");
  lines.push("|------|------------|----------|--------------|----------|----------|----------------|");
  for (const r of results90) {
    lines.push(`| ${r.profile} | ${r.silverFlowRatio.toFixed(2)} | ${pct(r.soulProgress)} | ${pct(r.shardProgress)} | ${r.canSixStar ? "达成" : "未达成"} | ${pct(r.heroContribution)} | ${r.finalHeroPower} |`);
  }
  lines.push("");
  lines.push("## 180天结果");
  lines.push("");
  lines.push("| 档位 | 银两流通比 | 将魂进度 | 同名碎片进度 | 6星判定 | 好汉贡献 | 单好汉战力估算 |");
  lines.push("|------|------------|----------|--------------|----------|----------|----------------|");
  for (const r of results180) {
    lines.push(`| ${r.profile} | ${r.silverFlowRatio.toFixed(2)} | ${pct(r.soulProgress)} | ${pct(r.shardProgress)} | ${r.canSixStar ? "达成" : "未达成"} | ${pct(r.heroContribution)} | ${r.finalHeroPower} |`);
  }
  lines.push("");
  lines.push("## 设计建议");
  lines.push("");
  lines.push("1. 将“3个月6星天罡”改成“碎片路径约3个月可准备完成，完整6星通常受将魂限制，目标周期200~300天”。");
  lines.push("2. 若必须坚持3个月达成，需要新增万能天罡碎片、定向兑换或显著提高将魂投放，否则承诺会失真。");
  lines.push("3. V2.0的觉醒、后传套装、兽饰数值必须先进入本仿真，再决定是否进入GDD。");
  lines.push("");
  return lines.join("\n");
}

function main() {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Missing input workbook: ${inputPath}`);
  }

  const wb = XLSX.readFile(inputPath);
  const originalSheetNames = wb.SheetNames.filter((s) => !SHEETS_TO_REFRESH.includes(s));

  for (const s of SHEETS_TO_REFRESH) {
    if (wb.Sheets[s]) {
      delete wb.Sheets[s];
      wb.SheetNames = wb.SheetNames.filter((name) => name !== s);
    }
  }

  addSheetAtStart(wb, "版本索引", versionIndexRows(originalSheetNames), [28, 14, 72]);
  addSheet(wb, "仿真参数", parameterRows(), [24, 14, 14, 14, 12, 14, 14, 14, 14, 16, 14, 48]);

  const results90 = profiles.map((p) => simulate(p, 90));
  const results180 = profiles.map((p) => simulate(p, 180));
  addSheet(wb, "90天仿真", aoaFromResults(results90), [14, 10, 14, 14, 12, 14, 16, 12, 12, 12, 14, 12, 12, 12, 12, 12, 14, 14, 12, 44]);
  addSheet(wb, "180天仿真", aoaFromResults(results180), [14, 10, 14, 14, 12, 14, 16, 12, 12, 12, 14, 12, 12, 12, 12, 12, 14, 14, 12, 44]);
  addSheet(wb, "风险检查", riskRows(results90, results180), [28, 12, 52, 72]);

  XLSX.writeFile(wb, outputPath);
  fs.writeFileSync(reportPath, markdownReport(results90, results180), "utf8");

  console.log(`Wrote ${outputPath}`);
  console.log(`Wrote ${reportPath}`);
}

main();
