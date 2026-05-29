// 水浒好汉传 V1.7.0 — 碎片交换系统（NPC模拟交换）
import HEROES_DATA from "../config/heroes.json" with { type: "json" };

// NPC名字池
const NPC_NAMES = [
  "过路商人", "云游道士", "江湖郎中", "退役教头",
  "行脚僧人", "走镖镖师", "隐世铁匠", "浪荡剑客",
  "落第书生", "无名人",
  "山间樵夫", "酒楼掌柜", "衙门捕快", "江湖艺人",
  "游方郎中", "贩盐商人", "采药童子", "退休军士",
  "渡口艄公", "客栈掌柜",
];

// 碎片池：从 heroes.json 提取所有好汉ID
const FRAGMENT_POOL = (HEROES_DATA?.heroes || []).map(h => h.id);

// 好汉名称快速查询
const HERO_NAME_MAP = {};
(HEROES_DATA?.heroes || []).forEach(h => { HERO_NAME_MAP[h.id] = h.name; });

// 好汉稀有度映射
const HERO_RARITY_MAP = {};
(HEROES_DATA?.heroes || []).forEach(h => { HERO_RARITY_MAP[h.id] = h.rarity; });

// ---- 每日上限 ----
const DAILY_MAX = 3;

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// 获取今日剩余次数
export function getDailyRemaining(state) {
  const daily = state.exchangeDaily || { date: "", count: 0 };
  const today = todayStr();
  if (daily.date !== today) return DAILY_MAX;
  return Math.max(0, DAILY_MAX - daily.count);
}

// 获取交换历史（最近10条）
export function getExchangeHistory(state) {
  return (state.exchangeHistory || []).slice(-10);
}

// 生成NPC交换请求
// 策略：优先请求玩家碎片≥5的冗余类型，提供玩家最少或没有的碎片
export function generateNPCExchange(playerState) {
  const fragments = playerState.fragments || {};
  const pool = FRAGMENT_POOL.length > 0 ? FRAGMENT_POOL : [];

  if (pool.length === 0) {
    return null; // 无可用碎片池
  }

  // 玩家拥有的碎片，按数量降序排列
  const playerOwned = Object.entries(fragments)
    .filter(([, count]) => count >= 5)
    .sort((a, b) => b[1] - a[1]);

  // NPC请求的碎片：从玩家≥5的碎片中取top3随机选1个
  let requestHeroId;
  let requestCount;

  if (playerOwned.length > 0) {
    const topPool = playerOwned.slice(0, Math.min(3, playerOwned.length));
    const picked = topPool[Math.floor(Math.random() * topPool.length)];
    requestHeroId = picked[0];
    requestCount = Math.max(1, Math.floor(picked[1] * 0.35));
  } else {
    // 玩家没有≥5的碎片，随机选一个
    requestHeroId = pool[Math.floor(Math.random() * pool.length)];
    requestCount = 2;
  }

  // NPC提供的碎片：优先玩家没有的，其次数量最少的
  const playerHeroIds = new Set(Object.keys(fragments));
  const missingHeroes = pool.filter(id => !playerHeroIds.has(id) && id !== requestHeroId);
  const ownedSorted = Object.entries(fragments)
    .filter(([id]) => id !== requestHeroId)
    .sort((a, b) => a[1] - b[1]);

  let offerPool;
  // 按质量匹配：天罡换天罡，地煞换地煞
  const requestRarity = HERO_RARITY_MAP[requestHeroId] || "";
  const isRequestCelestial = requestRarity.includes("天罡") || requestRarity.includes("★★★");

  if (missingHeroes.length > 0) {
    // 优先从缺失中按质量筛选
    const qualityFilter = missingHeroes.filter(id => {
      const r = HERO_RARITY_MAP[id] || "";
      const isCel = r.includes("天罡") || r.includes("★★★");
      return isCel === isRequestCelestial;
    });
    offerPool = qualityFilter.length > 0 ? qualityFilter : missingHeroes;
  } else if (ownedSorted.length > 0) {
    const qualityFilter = ownedSorted.filter(([id]) => {
      const r = HERO_RARITY_MAP[id] || "";
      const isCel = r.includes("天罡") || r.includes("★★★");
      return isCel === isRequestCelestial;
    });
    offerPool = (qualityFilter.length > 0 ? qualityFilter : ownedSorted).map(([id]) => id);
  } else {
    // 只剩下requestHeroId，随便给一个
    offerPool = pool.filter(id => id !== requestHeroId);
  }

  const offerHeroId = offerPool[Math.floor(Math.random() * offerPool.length)];

  return {
    id: `exc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    npcName: NPC_NAMES[Math.floor(Math.random() * NPC_NAMES.length)],
    offerFragment: offerHeroId,
    requestFragment: requestHeroId,
    offerCount: requestCount,
    requestCount,
  };
}

// 接受交换
export function acceptExchange(state, exchange) {
  if (!exchange) return state;

  const daily = state.exchangeDaily || { date: "", count: 0 };
  const today = todayStr();

  // 检查每日上限
  if (daily.date === today && daily.count >= DAILY_MAX) {
    return state; // 已达上限
  }

  const fragments = { ...state.fragments };
  const currentRequest = fragments[exchange.requestFragment] || 0;

  // 检查是否有足够的请求碎片
  if (currentRequest < exchange.requestCount) {
    return state;
  }

  // 扣除请求碎片
  fragments[exchange.requestFragment] = currentRequest - exchange.requestCount;
  if (fragments[exchange.requestFragment] <= 0) {
    delete fragments[exchange.requestFragment];
  }

  // 添加获得碎片
  fragments[exchange.offerFragment] = (fragments[exchange.offerFragment] || 0) + exchange.offerCount;

  // 更新每日计数
  const newDaily = daily.date === today
    ? { date: today, count: daily.count + 1 }
    : { date: today, count: 1 };

  // 记录历史
  const record = {
    date: today,
    npcName: exchange.npcName,
    give: { heroId: exchange.requestFragment, count: exchange.requestCount },
    receive: { heroId: exchange.offerFragment, count: exchange.offerCount },
    accepted: true,
  };
  const exchangeHistory = [...(state.exchangeHistory || []), record].slice(-10);

  return {
    ...state,
    fragments,
    exchangeDaily: newDaily,
    exchangeHistory,
  };
}

// 拒绝交换（不消耗每日次数，但刷新NPC可选）
export function rejectExchange(state, exchange) {
  if (!exchange) return state;

  const record = {
    date: todayStr(),
    npcName: exchange.npcName,
    give: { heroId: exchange.requestFragment, count: exchange.requestCount },
    receive: { heroId: exchange.offerFragment, count: exchange.offerCount },
    accepted: false,
  };
  const exchangeHistory = [...(state.exchangeHistory || []), record].slice(-10);

  return {
    ...state,
    exchangeHistory,
  };
}

// 获取好汉名称
export function getHeroName(heroId) {
  return HERO_NAME_MAP[heroId] || heroId;
}

// 重置每日次数（跨天时调用）
export function resetExchangeDaily(state) {
  const today = todayStr();
  const daily = state.exchangeDaily || { date: "", count: 0 };
  if (daily.date !== today) {
    return { ...state, exchangeDaily: { date: today, count: 0 } };
  }
  return state;
}
