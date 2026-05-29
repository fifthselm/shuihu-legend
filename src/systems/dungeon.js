// ============================================================
// 水浒好汉传 — 活动副本系统
// ============================================================
// 每日副本：3个难度，每日各1次
// 每周Boss：每周六刷新，全员共享击杀次数
// 战斗引擎复用 combat.js 的 runTurnBasedBattle
// ============================================================

import { runTurnBasedBattle } from "./combat.js";

const STORAGE_KEY = "shuihu_dungeon_v1";

// ============================================================
// 每日副本定义
// ============================================================
export const DAILY_DUNGEONS = [
  {
    id: "daily_easy",
    name: "清风山巡逻",
    difficulty: "简单",
    difficultyEmoji: "🟢",
    desc: "沿山路巡逻，驱赶山贼喽啰",
    enemyCount: 3,
    enemyScale: 0.7,
    reward: { silver: 800, exp: 60, fragments: 1 },
  },
  {
    id: "daily_normal",
    name: "祝家庄外围",
    difficulty: "普通",
    difficultyEmoji: "🟡",
    desc: "潜入祝家庄外围，侦查敌情",
    enemyCount: 4,
    enemyScale: 1.0,
    reward: { silver: 1600, exp: 120, fragments: 2 },
  },
  {
    id: "daily_hard",
    name: "曾头市暗哨",
    difficulty: "困难",
    difficultyEmoji: "🔴",
    desc: "突袭曾头市暗哨，强攻敌营",
    enemyCount: 5,
    enemyScale: 1.5,
    reward: { silver: 3000, exp: 200, fragments: 3 },
  },
];

// ============================================================
// 每周Boss定义
// ============================================================
const WEEKLY_BOSS_POOL = [
  { id: "boss_gao", name: "高俅", title: "太尉", emoji: "👑", baseHp: 800, baseAtk: 80, baseDef: 40, baseSpeed: 14 },
  { id: "boss_tong", name: "童贯", title: "枢密使", emoji: "🗡️", baseHp: 700, baseAtk: 90, baseDef: 35, baseSpeed: 16 },
  { id: "boss_cai", name: "蔡京", title: "太师", emoji: "📜", baseHp: 950, baseAtk: 65, baseDef: 45, baseSpeed: 10 },
  { id: "boss_fang", name: "方腊", title: "圣公", emoji: "🔥", baseHp: 1000, baseAtk: 100, baseDef: 50, baseSpeed: 18 },
  { id: "boss_tian", name: "田虎", title: "晋王", emoji: "⚔️", baseHp: 900, baseAtk: 85, baseDef: 42, baseSpeed: 15 },
  { id: "boss_wang", name: "王庆", title: "楚王", emoji: "🏹", baseHp: 850, baseAtk: 88, baseDef: 38, baseSpeed: 17 },
  { id: "boss_liao", name: "辽国大将", title: "番将", emoji: "🐺", baseHp: 880, baseAtk: 75, baseDef: 44, baseSpeed: 13 },
  { id: "boss_zhu", name: "祝朝奉", title: "庄主", emoji: "🏰", baseHp: 750, baseAtk: 70, baseDef: 38, baseSpeed: 12 },
];

// ============================================================
// 敌人模板（用于副本）
// ============================================================
const DUNGEON_ENEMY_TEMPLATES = [
  { name: "山贼喽啰", type: "普通" },
  { name: "流寇探子", type: "普通" },
  { name: "土匪打手", type: "普通" },
  { name: "绿林强盗", type: "精英" },
  { name: "暗哨守卫", type: "精英" },
  { name: "寨门护卫", type: "精英" },
  { name: "铁甲兵", type: "精英" },
  { name: "飞刀手", type: "普通" },
  { name: "毒箭手", type: "普通" },
  { name: "莽夫壮汉", type: "精英" },
];

const BOSS_GUARD_TEMPLATES = [
  { name: "亲卫队长", type: "精英" },
  { name: "贴身护卫", type: "精英" },
  { name: "心腹大将", type: "精英" },
  { name: "帐前先锋", type: "精英" },
];

// ============================================================
// 工具函数
// ============================================================
function today() {
  return new Date().toISOString().slice(0, 10);
}

function getWeekId() {
  const now = new Date();
  // 获取周六为一周起始的周标识
  // ISO 8601: 周一=1 ... 周日=7
  // 以周六为基准：先算出最近的周六
  const dayOfWeek = now.getDay(); // 0=周日, 1=周一, ..., 6=周六
  const daysAfterSaturday = dayOfWeek === 6 ? 0 : (dayOfWeek + 1) % 7;
  const lastSaturday = new Date(now);
  lastSaturday.setDate(now.getDate() - daysAfterSaturday);
  return `W${lastSaturday.getFullYear()}-${String(lastSaturday.getMonth() + 1).padStart(2, "0")}-${String(lastSaturday.getDate()).padStart(2, "0")}`;
}

function loadDungeonData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveDungeonData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function createDefaultData() {
  const t = today();
  return {
    date: t,
    dailyAttempts: { easy: 0, normal: 0, hard: 0 },
    weeklyBoss: null,
  };
}

function pickBoss(playerLevel) {
  // 根据玩家等级选择boss（等级越高越强）
  const idx = Math.min(Math.floor(playerLevel / 10), WEEKLY_BOSS_POOL.length - 1);
  const boss = WEEKLY_BOSS_POOL[idx];
  return boss;
}

function generateBossData(playerLevel) {
  const boss = pickBoss(playerLevel);
  const weekId = getWeekId();
  const levelScale = 1 + (playerLevel - 1) * 0.1;
  const targetKills = 50 + Math.floor(playerLevel * 5);
  // 模拟其他玩家的击杀进度 (50-80%)
  const simulatedKills = Math.floor(targetKills * (0.5 + Math.random() * 0.3));

  return {
    weekId,
    bossId: boss.id,
    bossName: boss.name,
    bossTitle: boss.title,
    bossEmoji: boss.emoji,
    baseHp: boss.baseHp,
    baseAtk: boss.baseAtk,
    baseDef: boss.baseDef,
    baseSpeed: boss.baseSpeed,
    levelScale,
    targetKills,
    totalKills: simulatedKills,
    playerKills: 0,
    maxPlayerKills: 5, // 每个玩家最多击杀5次
    claimed: false,
  };
}

export function ensureDungeonData(playerLevel = 1) {
  let data = loadDungeonData();
  const t = today();

  if (!data) {
    data = createDefaultData();
    data.weeklyBoss = generateBossData(playerLevel);
    saveDungeonData(data);
    return data;
  }

  // 每日重置
  if (data.date !== t) {
    data.date = t;
    data.dailyAttempts = { easy: 0, normal: 0, hard: 0 };
  }

  // 每周Boss重置（周六刷新）
  const currentWeekId = getWeekId();
  if (!data.weeklyBoss || data.weeklyBoss.weekId !== currentWeekId) {
    data.weeklyBoss = generateBossData(playerLevel);
  }

  // 模拟其他玩家的额外击杀（每次查询时有概率增加）
  if (data.weeklyBoss && data.weeklyBoss.totalKills < data.weeklyBoss.targetKills) {
    const extraKills = Math.floor(Math.random() * 3);
    data.weeklyBoss.totalKills = Math.min(
      data.weeklyBoss.targetKills,
      data.weeklyBoss.totalKills + extraKills
    );
  }

  saveDungeonData(data);
  return data;
}

// ============================================================
// 获取每日副本状态
// ============================================================
export function getDailyDungeonStatus(playerLevel = 1) {
  const data = ensureDungeonData(playerLevel);
  return DAILY_DUNGEONS.map(d => ({
    ...d,
    remaining: d.difficulty === "简单" ? 1 - (data.dailyAttempts.easy || 0) :
               d.difficulty === "普通" ? 1 - (data.dailyAttempts.normal || 0) :
               1 - (data.dailyAttempts.hard || 0),
    completed: d.difficulty === "简单" ? (data.dailyAttempts.easy || 0) >= 1 :
               d.difficulty === "普通" ? (data.dailyAttempts.normal || 0) >= 1 :
               (data.dailyAttempts.hard || 0) >= 1,
  }));
}

// ============================================================
// 获取每周Boss状态
// ============================================================
export function getWeeklyBossStatus(playerLevel = 1) {
  const data = ensureDungeonData(playerLevel);
  const boss = data.weeklyBoss;
  if (!boss) return null;

  return {
    ...boss,
    completed: boss.totalKills >= boss.targetKills,
    playerRemaining: boss.maxPlayerKills - boss.playerKills,
    progressPct: Math.min(100, Math.round((boss.totalKills / boss.targetKills) * 100)),
    // 根据时间模拟动态进度条
  };
}

// ============================================================
// 生成敌人
// ============================================================
function generateEnemies(count, scale, playerLevel) {
  const enemies = [];
  const levelScale = 1 + (playerLevel - 1) * 0.06;

  for (let i = 0; i < count; i++) {
    const t = DUNGEON_ENEMY_TEMPLATES[i % DUNGEON_ENEMY_TEMPLATES.length];
    const isElite = t.type === "精英";
    const eliteBonus = isElite ? 1.4 : 1;

    enemies.push({
      id: `d_enemy_${i}`,
      name: t.name,
      hp: Math.floor(150 * scale * levelScale * eliteBonus),
      atk: Math.floor(22 * scale * levelScale * eliteBonus),
      def: Math.floor(8 * scale * levelScale),
      speed: Math.floor(8 + Math.random() * 6),
      level: playerLevel,
      side: "enemy",
    });
  }
  return enemies;
}

function generateBossEnemies(bossData) {
  const enemies = [];
  const { baseHp, baseAtk, baseDef, baseSpeed, levelScale, bossName, bossTitle, bossEmoji } = bossData;

  // 2个护卫
  for (let i = 0; i < 2; i++) {
    const t = BOSS_GUARD_TEMPLATES[i];
    enemies.push({
      id: `boss_guard_${i}`,
      name: `${bossName}的${t.name}`,
      hp: Math.floor(baseHp * 0.4 * levelScale),
      atk: Math.floor(baseAtk * 0.5 * levelScale),
      def: Math.floor(baseDef * 0.6 * levelScale),
      speed: Math.floor(baseSpeed * 0.8),
      level: Math.floor(levelScale * 10),
      side: "enemy",
    });
  }

  // Boss
  enemies.push({
    id: "weekly_boss",
    name: `${bossEmoji} ${bossName}（${bossTitle}）`,
    hp: Math.floor(baseHp * levelScale),
    atk: Math.floor(baseAtk * levelScale),
    def: Math.floor(baseDef * levelScale),
    speed: baseSpeed,
    level: Math.floor(levelScale * 12),
    side: "enemy",
    isBoss: true,
  });

  return enemies;
}

// ============================================================
// 挑战每日副本
// ============================================================
export function challengeDailyDungeon(state, dungeonId) {
  const dg = DAILY_DUNGEONS.find(d => d.id === dungeonId);
  if (!dg) return { error: "副本不存在" };

  const data = ensureDungeonData(state.player?.level || 1);
  const diffKey = dg.difficulty === "简单" ? "easy" :
                  dg.difficulty === "普通" ? "normal" : "hard";

  if ((data.dailyAttempts[diffKey] || 0) >= 1) {
    return { error: "今日挑战次数已用完" };
  }

  // 创建敌人
  const enemies = generateEnemies(dg.enemyCount, dg.enemyScale, state.player?.level || 1);

  // 创建我方阵容（使用 state.team）
  const allies = (state.team || []).map(h => ({
    id: h.id,
    name: h.name,
    atk: h.atk || 30,
    hp: h.hp || 200,
    def: h.def || 10,
    speed: h.speed || 10,
    level: h.level || 1,
  }));

  // 执行战斗
  const result = runTurnBasedBattle(allies, enemies);

  // 标记已挑战
  data.dailyAttempts[diffKey] = (data.dailyAttempts[diffKey] || 0) + 1;
  saveDungeonData(data);

  return {
    victory: result.victory,
    logs: result.logs,
    turns: result.turns,
    reward: result.victory ? dg.reward : null,
    dungeonName: dg.name,
    enemies: enemies.map(e => ({ name: e.name, hp: e.hp })),
  };
}

// ============================================================
// 挑战每周Boss
// ============================================================
export function challengeWeeklyBoss(state) {
  const data = ensureDungeonData(state.player?.level || 1);
  const boss = data.weeklyBoss;
  if (!boss) return { error: "本周暂无Boss" };

  if (boss.playerKills >= boss.maxPlayerKills) {
    return { error: "已达本周最大挑战次数" };
  }

  if (boss.totalKills >= boss.targetKills) {
    return { error: "本周Boss已被击败" };
  }

  // 创建敌人
  const enemies = generateBossEnemies(boss);

  // 创建我方阵容
  const allies = (state.team || []).map(h => ({
    id: h.id,
    name: h.name,
    atk: h.atk || 30,
    hp: h.hp || 200,
    def: h.def || 10,
    speed: h.speed || 10,
    level: h.level || 1,
  }));

  // 执行战斗
  const result = runTurnBasedBattle(allies, enemies);

  // 更新击杀计数
  if (result.victory) {
    boss.playerKills = (boss.playerKills || 0) + 1;
    boss.totalKills = Math.min(boss.targetKills, (boss.totalKills || 0) + 1);
    // 模拟其他玩家也击杀了一些
    const extraKills = Math.floor(Math.random() * 5) + 2;
    boss.totalKills = Math.min(boss.targetKills, boss.totalKills + extraKills);
  }
  saveDungeonData(data);

  const bossDefeated = boss.totalKills >= boss.targetKills;

  return {
    victory: result.victory,
    logs: result.logs,
    turns: result.turns,
    bossName: `${boss.bossEmoji} ${boss.bossName}`,
    bossDefeated,
    playerKills: boss.playerKills,
    totalKills: boss.totalKills,
    targetKills: boss.targetKills,
    enemies: enemies.map(e => ({ name: e.name, hp: e.hp })),
  };
}

// ============================================================
// 领取每周Boss全员奖励
// ============================================================
export function claimWeeklyBossReward(playerLevel = 1) {
  const data = ensureDungeonData(playerLevel);
  const boss = data.weeklyBoss;
  if (!boss) return { error: "本周暂无Boss" };

  if (boss.claimed) return { error: "奖励已领取" };
  if (boss.totalKills < boss.targetKills) return { error: "Boss尚未被击败" };

  boss.claimed = true;
  saveDungeonData(data);

  return {
    reward: {
      silver: 5000 + playerLevel * 200,
      exp: 300 + playerLevel * 30,
      heroSoul: 5,
    },
    bossName: `${boss.bossEmoji} ${boss.bossName}`,
  };
}
