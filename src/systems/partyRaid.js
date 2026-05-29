// ============================================================
// 水浒好汉传 — 梁山聚义组队副本系统
// GDD 9.3：每周一次，MVP单人挑战选3好汉
// 战斗引擎复用 combat.js 的 runTurnBasedBattle
// ============================================================

import { runTurnBasedBattle } from "./combat.js";
import { getAllBonds, getActiveBonds } from "./bonds.js";

const STORAGE_KEY = "shuihu_party_raid_v1";

// ============================================================
// 副本BOSS定义（固定：史文恭 + 高俅）
// ============================================================
const RAID_BOSS_TEMPLATES = [
  { name: "史文恭", title: "曾头市教头", emoji: "⚔️", baseHp: 900, baseAtk: 85, baseDef: 35, baseSpeed: 18 },
  { name: "高俅",   title: "太尉",       emoji: "👑", baseHp: 950, baseAtk: 75, baseDef: 40, baseSpeed: 14 },
];

// ============================================================
// 精英敌人模板
// ============================================================
const ELITE_TEMPLATES = [
  { name: "曾涂",   title: "曾家五虎",   baseHp: 400, baseAtk: 55, baseDef: 20, baseSpeed: 15 },
  { name: "陆谦",   title: "陆虞候",     baseHp: 380, baseAtk: 48, baseDef: 18, baseSpeed: 16 },
  { name: "蒋门神", title: "快活林霸主", baseHp: 450, baseAtk: 52, baseDef: 22, baseSpeed: 11 },
];

// ============================================================
// 奖励定义
// ============================================================
const RAID_REWARDS = {
  silver: { min: 3000, max: 5000 },
  heroSoul: { min: 8, max: 15 },
  fragments: { count: 3, desc: "稀有英雄碎片" },
};

// ============================================================
// 工具函数
// ============================================================
function getWeekId() {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=周日 ... 6=周六
  // 以周一为一周起始
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(now);
  monday.setDate(now.getDate() - daysSinceMonday);
  return `W${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

function loadRaidData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveRaidData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function createDefaultData() {
  return {
    weekId: getWeekId(),
    completed: false,
    bestReward: null,
  };
}

export function ensureRaidData() {
  let data = loadRaidData();
  const currentWeekId = getWeekId();

  if (!data || data.weekId !== currentWeekId) {
    data = createDefaultData();
    saveRaidData(data);
  }
  return data;
}

// ============================================================
// 获取副本状态
// ============================================================
export function getPartyRaidStatus() {
  const data = ensureRaidData();
  return {
    weekId: data.weekId,
    completed: data.completed,
    bestReward: data.bestReward,
    canChallenge: !data.completed,
  };
}

// ============================================================
// 跨玩家羁绊模拟：检查所选好汉是否能触发任何羁绊
// ============================================================
export function checkCrossPlayerBonds(heroIds) {
  const allBonds = getAllBonds();
  const heroSet = new Set(heroIds);

  for (const bond of allBonds) {
    const matched = bond.heroes.every(hid => heroSet.has(hid));
    if (matched) return { bondName: bond.name, bondTier: bond.tier };
  }
  return null;
}

// ============================================================
// 生成敌人
// ============================================================
function generateRaidEnemies(playerLevel) {
  const levelScale = 1 + (Math.max(1, playerLevel) - 1) * 0.08;
  const enemies = [];

  // 3个精英敌人
  for (let i = 0; i < 3; i++) {
    const t = ELITE_TEMPLATES[i];
    enemies.push({
      id: `raid_elite_${i}`,
      name: `【精英】${t.name}（${t.title}）`,
      hp: Math.floor(t.baseHp * levelScale),
      atk: Math.floor(t.baseAtk * levelScale),
      def: Math.floor(t.baseDef * levelScale),
      speed: t.baseSpeed,
      level: Math.floor(playerLevel * 1.1),
      side: "enemy",
    });
  }

  // 2个BOSS
  for (let i = 0; i < 2; i++) {
    const t = RAID_BOSS_TEMPLATES[i];
    enemies.push({
      id: `raid_boss_${i}`,
      name: `${t.emoji} 【BOSS】${t.name}（${t.title}）`,
      hp: Math.floor(t.baseHp * levelScale * 1.2),
      atk: Math.floor(t.baseAtk * levelScale * 1.2),
      def: Math.floor(t.baseDef * levelScale * 1.2),
      speed: t.baseSpeed,
      level: Math.floor(playerLevel * 1.3),
      side: "enemy",
      isBoss: true,
    });
  }

  return enemies;
}

// ============================================================
// 计算奖励
// ============================================================
function createReward(playerLevel) {
  const r = RAID_REWARDS;
  const lvBonus = 1 + (Math.max(1, playerLevel) - 1) * 0.05;
  const silver = Math.floor((r.silver.min + Math.random() * (r.silver.max - r.silver.min)) * lvBonus);
  const heroSoul = Math.floor((r.heroSoul.min + Math.random() * (r.heroSoul.max - r.heroSoul.min)) * lvBonus);
  return {
    silver,
    heroSoul,
    fragments: { count: r.fragments.count, desc: r.fragments.desc },
  };
}

// ============================================================
// 挑战组队副本
// ============================================================
export function challengePartyRaid(state, selectedHeroIds) {
  const data = ensureRaidData();

  if (data.completed) {
    return { error: "本周组队副本已完成，请下周再来！" };
  }

  if (!Array.isArray(selectedHeroIds) || selectedHeroIds.length !== 3) {
    return { error: "请选择3名好汉出战！" };
  }

  const playerLevel = state.player?.level || 1;

  // 从队伍中查找选中的好汉
  const team = state.team || [];
  const selectedHeroes = selectedHeroIds.map(hid => team.find(h => h.id === hid)).filter(Boolean);

  if (selectedHeroes.length !== 3) {
    return { error: "所选好汉不在当前队伍中！" };
  }

  // 检查跨玩家羁绊
  const crossBond = checkCrossPlayerBonds(selectedHeroIds);
  const bondMultiplier = crossBond ? 1.2 : 1.0;

  // 创建我方单位（应用羁绊加成）
  const allies = selectedHeroes.map(h => {
    const baseAtk = Number(h.atk) || 30;
    const baseHp = Number(h.hp) || 200;
    const baseDef = Number(h.def) || 10;
    const baseSpeed = Number(h.speed) || 10;
    return {
      id: h.id,
      name: h.name,
      atk: Math.floor(baseAtk * bondMultiplier),
      hp: Math.floor(baseHp * bondMultiplier),
      def: Math.floor(baseDef * bondMultiplier),
      speed: Math.floor(baseSpeed * bondMultiplier),
      level: h.level || 1,
    };
  });

  // 生成敌人
  const enemies = generateRaidEnemies(playerLevel);

  // 执行战斗
  const result = runTurnBasedBattle(allies, enemies, 25);

  if (!result.victory) {
    return {
      victory: false,
      logs: result.logs,
      turns: result.turns,
      crossBond: crossBond ? crossBond.bondName : null,
      bondBonus: crossBond ? "+20%全属性" : null,
      enemies: enemies.map(e => ({ name: e.name, hp: e.hp })),
      reward: null,
    };
  }

  // 胜利 — 计算奖励并标记完成
  const reward = createReward(playerLevel);

  data.completed = true;
  data.bestReward = reward;
  saveRaidData(data);

  return {
    victory: true,
    logs: result.logs,
    turns: result.turns,
    crossBond: crossBond ? crossBond.bondName : null,
    bondBonus: crossBond ? "+20%全属性" : null,
    enemies: enemies.map(e => ({ name: e.name, hp: e.hp })),
    reward,
  };
}

// ============================================================
// 领取奖励（资源合并到 state）
// ============================================================
export function applyRaidReward(state, reward) {
  if (!reward) return state;
  const s = { ...state };
  s.resources = {
    ...s.resources,
    silver: (s.resources?.silver || 0) + (reward.silver || 0),
    heroSoul: (s.resources?.heroSoul || 0) + (reward.heroSoul || 0),
  };
  // 碎片累加
  if (reward.fragments && reward.fragments.count > 0) {
    s.fragments = {
      ...(s.fragments || {}),
      rare: ((s.fragments?.rare || 0) + reward.fragments.count),
    };
  }
  return s;
}
