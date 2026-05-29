// 世界Boss — 3Boss全天开放，按总伤害排名，12点结算
const BOSS_LIST = [
  { id:"gao_qiu", name:"高俅", icon:"👹", hp:500000, atk:60, def:25, desc:"太尉府势力" },
  { id:"fang_la", name:"方腊", icon:"🐉", hp:800000, atk:80, def:35, desc:"江南义军首领" },
  { id:"liao_yuan", name:"辽国元帅", icon:"⚔️", hp:650000, atk:70, def:30, desc:"北境铁骑统帅" },
];

export function getBossList() { return BOSS_LIST; }
export function getBossById(id) { return BOSS_LIST.find(b=>b.id===id); }

export function getScoreboardKey() {
  const now = new Date();
  return now.getHours() < 12 ? new Date(now.getTime()-86400000).toDateString() : now.toDateString();
}

export function getDailyAttempts() { return 3; }
export function getMaxRounds() { return 20; }

export function getDamageRankReward(rank) {
  if (rank === 1) return { tier:"传说", label:"👑 榜首", silver:10000, heroSoul:20, gems:5 };
  if (rank <= 3)  return { tier:"史诗", label:"🥇 前三", silver:6000, heroSoul:12, gems:3 };
  if (rank <= 10) return { tier:"稀有", label:"🥈 前十", silver:3000, heroSoul:8, gems:2 };
  if (rank <= 50) return { tier:"精良", label:"🥉 前50", silver:1500, heroSoul:4, gems:1 };
  return { tier:"参与", label:"🎖 参与奖", silver:500, heroSoul:2, gems:0 };
}

export function getNextResetTime() {
  const now = new Date();
  const reset = new Date(now);
  if (now.getHours() >= 12) reset.setDate(reset.getDate()+1);
  reset.setHours(12, 0, 0, 0);
  return reset.getTime();
}

export function countdownText(ms) {
  if (ms <= 0) return "结算中...";
  const h = Math.floor(ms/3600000);
  const m = Math.floor((ms%3600000)/60000);
  return `${h}时${m}分后结算`;
}

// 护卫精英模板
const ELITE_GUARDS = [
  { name: "禁军教头", hp: 800, atk: 40, def: 20, speed: 12 },
  { name: "太尉亲卫", hp: 600, atk: 50, def: 15, speed: 14 },
  { name: "铁甲护卫", hp: 1200, atk: 30, def: 30, speed: 8 },
  { name: "暗杀密探", hp: 500, atk: 60, def: 10, speed: 18 },
  { name: "重甲统领", hp: 1000, atk: 35, def: 25, speed: 10 },
];

/**
 * 生成世界Boss战斗的初始状态（我方+敌方全量单位）
 */
export function generateBossBattle(bossConf, team, scale = 1) {
  const allies = (team || []).slice(0, 4).map(h => ({
    id: h.id, name: h.name || "好汉",
    atk: Math.floor((h.atk || 50) * scale * 0.7),
    maxHp: Math.floor((h.hp || 400) * scale * 0.7),
    hp: Math.floor((h.hp || 400) * scale * 0.7),
    def: h.def || 15,
    speed: h.speed || 10,
    level: h.level || 1,
    side: "ally",
    team: "a",
    nameRaw: h.name || "好汉",
  }));

  const enemies = [
    {
      id: bossConf.id, name: bossConf.name,
      atk: Math.floor(bossConf.atk * scale),
      maxHp: Math.floor(bossConf.hp * scale),
      hp: Math.floor(bossConf.hp * scale),
      def: bossConf.def,
      speed: 15,
      level: 30,
      side: "enemy",
      team: "b",
      nameRaw: bossConf.name,
      isBoss: true,
    },
    ...ELITE_GUARDS.slice(0, 2).map((g, i) => ({
      id: `guard_${i}`, name: g.name,
      atk: Math.floor(g.atk * scale),
      maxHp: Math.floor(g.hp * scale),
      hp: Math.floor(g.hp * scale),
      def: g.def,
      speed: g.speed,
      level: 20,
      side: "enemy",
      team: "b",
      nameRaw: g.name,
      isElite: true,
    })),
  ];

  return { allies, enemies, maxRounds: getMaxRounds() };
}

/**
 * 推进一回合 Boss 战斗
 * @param {Object} combat — { allies[], enemies[], currentRound, maxRounds, logs[], phase, victory }
 * @returns {Object} 更新后的 combat 状态
 */
export function advanceBossRound(combat) {
  if (!combat || combat.phase === "done") return combat;
  combat.currentRound += 1;
  const round = combat.currentRound;

  // 收集所有存活单位并按速度排序
  const allUnits = [...combat.allies, ...combat.enemies];
  const alive = allUnits.filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);

  const aAlive = alive.filter(u => u.team === "a").length;
  const bAlive = alive.filter(u => u.team === "b").length;

  // 判定胜负
  if (aAlive === 0) {
    combat.phase = "done";
    combat.victory = false;
    combat.logs.push(`—— 第 ${round} 回合 · 全军覆没！ ——`);
    return combat;
  }
  if (bAlive === 0) {
    combat.phase = "done";
    combat.victory = true;
    combat.logs.push(`—— 第 ${round} 回合 · 🏆 敌方全灭！ ——`);
    return combat;
  }
  if (round > combat.maxRounds) {
    combat.phase = "done";
    combat.victory = false;
    combat.logs.push(`—— 第 ${round} 回合 · ⏰ 回合耗尽！未能击败Boss ——`);
    return combat;
  }

  // 每个存活单位依次行动
  for (const actor of alive) {
    if (actor.hp <= 0) continue;
    const enemyTeam = actor.team === "a" ? "b" : "a";
    const targets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
    if (targets.length === 0) break;

    // 攻击 HP 最低的敌人
    const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
    const crit = Math.random() < 0.15;
    const variance = 0.8 + Math.random() * 0.4;
    const dmg = Math.max(1, Math.floor(
      (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
    ));
    target.hp = Math.max(0, target.hp - dmg);

    if (crit || target.hp <= 0) {
      const actorName = actor.nameRaw || actor.name;
      const targetName = target.nameRaw || target.name;
      combat.logs.push(`${crit ? "💥【暴击】" : ""}${actorName} → ${targetName} -${dmg}${target.hp <= 0 ? " 💀" : ""}`);
    }
  }

  // 检测是否敌方全灭
  const remaining = alive.filter(u => u.team === "b" && u.hp > 0);
  if (remaining.length === 0) {
    combat.phase = "done";
    combat.victory = true;
    combat.logs.push(`—— 第 ${round} 回合 · 🏆 敌方全灭！ ——`);
    return combat;
  }

  // 每5回合汇总
  if (round % 5 === 0) {
    const aL = alive.filter(u => u.team === "a" && u.hp > 0).length;
    const bL = alive.filter(u => u.team === "b" && u.hp > 0).length;
    combat.logs.push(`—— 第 ${round}/${combat.maxRounds} 回合 · 进攻${aL}人 · 防守${bL}人 ——`);
  }

  return combat;
}

/**
 * 计算实际伤害（基于敌方被打掉的HP）
 */
export function calcBossDamage(combat) {
  const totalEnemyHp = combat.enemies.reduce((s, e) => s + (e.maxHp || 0), 0);
  const remainingHp = combat.enemies.reduce((s, e) => s + Math.max(0, e.hp), 0);
  const dealt = totalEnemyHp - remainingHp;
  // 胜利时按全额HP计算（敌方全灭），失败时按实际打掉量
  if (combat.victory) return totalEnemyHp;
  return Math.max(100, dealt);
}

/**
 * 创建初始 combat 状态（第0回合，未开始）
 */
export function initBossCombat(allies, enemies, maxRounds) {
  return {
    phase: "fighting",
    victory: null,
    allies,
    enemies,
    currentRound: 0,
    maxRounds,
    logs: [],
  };
}
