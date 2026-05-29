// 水浒好汉传 — 成就系统
const ACHIEVEMENTS = [
  // 战斗类
  { id: "first_win",   category: "combat",   name: "初战告捷", desc: "获得第一场战斗胜利",     icon: "⚔️" },
  { id: "hundred_wins",category: "combat",   name: "百战不殆", desc: "累计获得100场战斗胜利",   icon: "⚔️" },
  { id: "thousand_wins",category: "combat",  name: "千军破阵", desc: "累计获得1000场战斗胜利",  icon: "⚔️" },
  { id: "stage_10",    category: "combat",   name: "步步为营", desc: "通关第10关",              icon: "🗺️" },
  { id: "stage_50",    category: "combat",   name: "横扫千军", desc: "通关第50关",              icon: "🗺️" },
  // 养成类
  { id: "hero_lv10",   category: "growth",   name: "初露锋芒", desc: "拥有第一位Lv10好汉",      icon: "📈" },
  { id: "hero_lv30",   category: "growth",   name: "威震一方", desc: "拥有第一位Lv30好汉",      icon: "📈" },
  { id: "hero_5star",  category: "growth",   name: "星耀梁山", desc: "拥有第一位5星好汉",       icon: "⭐" },
  // 收集类
  { id: "heroes_10",   category: "collect",  name: "小聚义",   desc: "集齐10位好汉",            icon: "👥" },
  { id: "heroes_20",   category: "collect",  name: "大聚义",   desc: "集齐20位好汉",            icon: "👥" },
  { id: "recruit_12",  category: "collect",  name: "广纳贤才", desc: "累计招募12位好汉",         icon: "🤝" },
  // 资源类
  { id: "silver_100k", category: "resource", name: "富甲一方", desc: "累计获得10万银两",         icon: "💰" },
];

export function getAchievements() {
  return ACHIEVEMENTS;
}

export function checkAchievements(state) {
  const stats = state.stats || {};
  const unlocked = state.achievements?.unlocked || {};
  const team = state.team || [];
  const newlyUnlocked = [];

  const checks = {
    first_win:      (stats.totalWins ?? 0) >= 1,
    hundred_wins:   (stats.totalWins ?? 0) >= 100,
    thousand_wins:  (stats.totalWins ?? 0) >= 1000,
    stage_10:       (state.progress?.highestStageCleared ?? 0) >= 10,
    stage_50:       (state.progress?.highestStageCleared ?? 0) >= 50,
    hero_lv10:      team.some(h => (h.level || 1) >= 10),
    hero_lv30:      team.some(h => (h.level || 1) >= 30),
    hero_5star:     team.some(h => (h.star || 1) >= 5),
    heroes_10:      team.length >= 10,
    heroes_20:      team.length >= 20,
    recruit_12:     (stats.totalRecruits ?? 0) >= 12,
    silver_100k:    (stats.totalSilverEarned ?? 0) >= 100000,
  };

  for (const [id, met] of Object.entries(checks)) {
    if (met && !unlocked[id]) {
      unlocked[id] = Date.now();
      const ach = ACHIEVEMENTS.find(a => a.id === id);
      newlyUnlocked.push(ach);
    }
  }

  return {
    achievements: { ...state.achievements, unlocked: { ...unlocked }, claimed: state.achievements?.claimed || {} },
    newlyUnlocked,
  };
}

export function claimAchievement(state, id) {
  const ach = ACHIEVEMENTS.find(a => a.id === id);
  if (!ach) return null;
  if (!state.achievements?.unlocked?.[id]) return null; // 未解锁
  if (state.achievements?.claimed?.[id]) return null;    // 已领取

  const claimed = { ...(state.achievements?.claimed || {}), [id]: Date.now() };
  return {
    ...state,
    achievements: { ...state.achievements, claimed },
  };
}
