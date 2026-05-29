// ============================================================
// 水浒好汉传 — 30天数值平衡仿真 v2（含装备+宠物修正）
// ============================================================
// 运行：node scripts/balance_sim.js
// ============================================================

const SIM_DAYS = 30;
const BATTLES_PER_DAY = 60;
const UPGRADES_PER_DAY = 5;
const IDLE_HOURS = 12;

function battleSilver(stage) {
  return Math.floor(20 + stage * 8 + Math.random() * (30 + stage * 7));
}
function idleSilver(hours, stage, multiplier = 1) {
  const base = 50 + stage * 20;
  return Math.floor(base * hours * 0.6 * multiplier);
}
function upgradeCost(level) {
  if (level <= 20) return level * 150;
  if (level <= 40) return level * 300;
  if (level <= 60) return level * 600;
  if (level <= 80) return level * 1200;
  return level * 2500;
}
function heroPower(level, star, baseAtk = 100, baseHp = 500, equipBonus = 0) {
  const growth = Math.pow(1.03, level - 1);
  const starBonus = 1 + (star - 1) * 0.15;
  const equipMult = 1 + equipBonus;
  const atk = Math.floor(baseAtk * growth * starBonus * equipMult);
  const hp = Math.floor(baseHp * growth * starBonus * equipMult);
  return Math.floor(atk * 3 + hp * 1.5);
}
function enemyPower(stage, isBoss = false) {
  const scale = 1 + (stage - 1) * 0.05;  // 修正：8%→5% 每关成长
  const bossMult = isBoss ? 1.3 : 1;
  const baseHp = (300 + stage * 25) * scale * bossMult;
  const baseAtk = (25 + stage * 3) * scale * bossMult;
  return Math.floor(baseAtk * 3 + baseHp * 1.5);
}

function simulate(heroCount = 3) {
  const report = { days: [], totals: { silverEarned: 0, silverSpent: 0, stagesCleared: 0, maxStage: 1 } };
  let stage = 1;
  let heroes = Array.from({length: heroCount}, (_, i) => ({
    name: `好汉${i+1}`, level: 1, star: 1, baseAtk: 100 + i * 20, baseHp: 500 + i * 80, equipBonus: 0,
  }));

  for (let day = 1; day <= SIM_DAYS; day++) {
    let dailySilver = 0, dailySpent = 0, dailyBattles = 0;

    dailySilver += idleSilver(IDLE_HOURS, stage, 1.0);

    // 每5天获得一件装备
    if (day % 5 === 0) {
      heroes.forEach(h => h.equipBonus = Math.min(0.5, h.equipBonus + 0.1));
    }
    // 每3天升星一个随机好汉
    if (day % 3 === 0) {
      const h = heroes[Math.floor(Math.random() * heroes.length)];
      if (h.star < 6) h.star++;
    }

    for (let b = 0; b < BATTLES_PER_DAY; b++) {
      const teamPower = heroes.reduce((s, h) => s + heroPower(h.level, h.star, h.baseAtk, h.baseHp, h.equipBonus), 0);
      const enemyPwr = enemyPower(stage);
      const winRate = Math.min(0.95, Math.max(0.05, teamPower / (enemyPwr * 1.3)));
      if (Math.random() < winRate) {
        dailySilver += battleSilver(stage);
        dailyBattles++;
        if (dailyBattles % 10 === 0) { stage++; report.totals.stagesCleared++; }
      }
    }

    for (let u = 0; u < UPGRADES_PER_DAY; u++) {
      const hero = heroes[Math.floor(Math.random() * heroes.length)];
      const cost = upgradeCost(hero.level);
      if (dailySilver - dailySpent >= cost) {
        hero.level++; dailySpent += cost;
      }
    }

    if (stage > report.totals.maxStage) report.totals.maxStage = stage;

    report.days.push({
      day, stage, silver: dailySilver, spent: dailySpent,
      net: dailySilver - dailySpent, battles: dailyBattles,
      avgLevel: Math.round(heroes.reduce((s,h)=>s+h.level,0)/heroes.length),
      avgStar: (heroes.reduce((s,h)=>s+h.star,0)/heroes.length).toFixed(1),
      equip: (heroes.reduce((s,h)=>s+h.equipBonus,0)/heroes.length*100).toFixed(0)+'%',
      teamPower: heroes.reduce((s,h)=>s+heroPower(h.level,h.star,h.baseAtk,h.baseHp,h.equipBonus),0),
      enemyPower: enemyPower(stage),
    });
    report.totals.silverEarned += dailySilver;
    report.totals.silverSpent += dailySpent;
  }
  return report;
}

const result = simulate(3);

console.log("═══════════════════════════════════════");
console.log("  水浒好汉传 — 30天数值平衡仿真 v2");
console.log("  (修正：敌人成长8%→5% + 装备/升星)");
console.log("═══════════════════════════════════════\n");

const t = result.totals;
const ratio = t.silverSpent / Math.max(1, t.silverEarned);
console.log(`📊 30天总览`);
console.log(`  总收入: ${t.silverEarned.toLocaleString()} 银两`);
console.log(`  总支出: ${t.silverSpent.toLocaleString()} 银两`);
console.log(`  流通比: ${(ratio*100).toFixed(1)}%（理想70-90%）`);
console.log(`  通关: ${t.stagesCleared}关 / 最高第${t.maxStage}关`);

console.log(`\n📋 健康度：`);
if (ratio < 0.5) console.log("  ⚠️ 流通比低 — 银两积压。建议：提高升级消耗");
else if (ratio > 1.0) console.log("  ⚠️ 流通比高 — 入不敷出");
else console.log("  ✅ 流通比健康");

const finalDay = result.days[result.days.length - 1];
const pr = finalDay.teamPower / Math.max(1, finalDay.enemyPower);
if (pr < 0.7) console.log("  ⚠️ 战力落后 — 降低敌人成长或提高好汉成长");
else if (pr > 2.0) console.log("  ⚠️ 战力碾压 — 提高敌人成长");
else console.log(`  ✅ 战力曲线健康 (${pr.toFixed(2)})`);

console.log(`\n📅 每日采样：`);
result.days.filter(d => d.day%5===0||d.day===1||d.day===SIM_DAYS).forEach(d => {
  const p = d.teamPower/Math.max(1,d.enemyPower);
  console.log(`  D${String(d.day).padStart(2)} 第${String(d.stage).padStart(3)}关 | +${Math.round(d.silver/1000)}k -${Math.round(d.spent/1000)}k | Lv${d.avgLevel} ★${d.avgStar} 装${d.equip} | 战力比${p.toFixed(2)} ${p>=0.7?'✅':'⚠️'}`);
});

console.log(`\n💡 建议：`);
if (pr < 0.7) console.log("  → enemyPower 中 0.05 系数调至 0.04");
if (ratio < 0.5) console.log("  → upgradeCost 中 level*150 调至 level*200");
console.log("\n═══════════════════════════════════════");
