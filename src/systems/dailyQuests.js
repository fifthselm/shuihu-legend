// 水浒好汉传 V1.5.6 — 每日任务系统
const STORAGE_KEY = "shuihu_daily_v1";

const DAILY_QUESTS = [
  { id: "battle", name: "征战四方", desc: "击败 10 个敌人", target: 10, reward: { silver: 2000, exp: 100 } },
  { id: "collect", name: "聚财纳宝", desc: "累计获得 5000 银两", target: 5000, reward: { silver: 1500 } },
  { id: "upgrade", name: "强将精兵", desc: "升级好汉 1 次", target: 1, reward: { heroSoul: 5 } },
];

export function getDailyQuests() {
  return DAILY_QUESTS;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { date: "", progress: { battle: 0, collect: 0, upgrade: 0 }, claimed: [] };
  } catch {
    return { date: "", progress: { battle: 0, collect: 0, upgrade: 0 }, claimed: [] };
  }
}

function ensureDaily() {
  const data = load();
  const t = today();
  if (data.date !== t) {
    return { date: t, progress: { battle: 0, collect: 0, upgrade: 0 }, claimed: [] };
  }
  return data;
}

function save(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function getQuestProgress(state, questId) {
  const data = ensureDaily();
  return data.progress[questId] || 0;
}

export function checkQuestCompletion(state) {
  const data = ensureDaily();
  const results = {};
  for (const q of DAILY_QUESTS) {
    const progress = data.progress[q.id] || 0;
    results[q.id] = { progress, target: q.target, done: progress >= q.target, claimed: data.claimed.includes(q.id), reward: q.reward };
  }
  return { quests: results, allDone: Object.values(results).every(r => r.done), allClaimed: Object.values(results).every(r => r.claimed) };
}

export function claimReward(state, questId) {
  const data = ensureDaily();
  const q = DAILY_QUESTS.find(q => q.id === questId);
  if (!q) return null;
  if (data.claimed.includes(questId)) return null;
  if ((data.progress[questId] || 0) < q.target) return null;
  data.claimed.push(questId);
  save(data);
  return { reward: q.reward };
}

// 自动累计进度
export function addBattleProgress(didKill = false, silverGained = 0) {
  const data = ensureDaily();
  if (didKill) {
    data.progress.battle = Math.min((data.progress.battle || 0) + 1, DAILY_QUESTS[0].target * 2);
  }
  if (silverGained > 0) {
    data.progress.collect = Math.min((data.progress.collect || 0) + silverGained, DAILY_QUESTS[1].target * 2);
  }
  save(data);
}

export function addUpgradeProgress() {
  const data = ensureDaily();
  data.progress.upgrade = Math.min((data.progress.upgrade || 0) + 1, DAILY_QUESTS[2].target * 2);
  save(data);
  return data;
}

export { DAILY_QUESTS };
