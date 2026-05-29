// 水浒好汉传 V1.8.5 — 水浒宝箱系统 (GDD 9.2)
// 3层宝箱+隐藏层，心理博弈机制

const STORAGE_KEY = "shuihu_treasure_v1";
const HISTORY_KEY = "shuihu_treasure_history_v1";

// 品质概率表
const QUALITY_TABLES = {
  OUTER:    [{ q:"common", p:90 }, { q:"good", p:10 }],
  MIDDLE:   [{ q:"good", p:70 }, { q:"rare", p:30 }],
  INNER:    [{ q:"rare", p:50 }, { q:"epic", p:35 }, { q:"legend", p:15 }],
  HIDDEN:   [{ q:"legend", p:40 }, { q:"mythic", p:5 }, { q:"empty", p:55 }],
};

// 品质名映射
const QUALITY_NAMES = {
  common: "凡品", good: "良品", rare: "精品", epic: "极品", legend: "传说", mythic: "神话"
};

// 品质色
const QUALITY_COLORS = {
  common: "#6b7280", good: "#3b82f6", rare: "#a855f7", epic: "#f59e0b", legend: "#ef4444", mythic: "#ffd700"
};

// 装备模板（按品质）
const EQUIP_POOLS = {
  common: [
    { name:"铁剑", type:"武器", statLabel:"攻+40", affix:{ type:"atk", value:40, label:"攻+40" } },
    { name:"布甲", type:"防具", statLabel:"防+20", affix:{ type:"def", value:20, label:"防+20" } },
    { name:"草鞋", type:"鞋靴", statLabel:"速+3", affix:{ type:"spd", value:3, label:"速+3" } },
    { name:"木盾", type:"防具", statLabel:"HP+50", affix:{ type:"hp", value:50, label:"HP+50" } },
    { name:"短弓", type:"武器", statLabel:"攻+35", affix:{ type:"atk", value:35, label:"攻+35" } },
  ],
  good: [
    { name:"镔铁刀", type:"武器", statLabel:"攻+68", affix:{ type:"atk", value:68, label:"攻+68" } },
    { name:"锁子甲", type:"防具", statLabel:"防+42", affix:{ type:"def", value:42, label:"防+42" } },
    { name:"皮靴", type:"鞋靴", statLabel:"速+6", affix:{ type:"spd", value:6, label:"速+6" } },
    { name:"铁盾", type:"防具", statLabel:"HP+120", affix:{ type:"hp", value:120, label:"HP+120" } },
    { name:"硬弓", type:"武器", statLabel:"攻+62", affix:{ type:"atk", value:62, label:"攻+62" } },
  ],
  rare: [
    { name:"青龙刀", type:"武器", statLabel:"攻+96", affix:{ type:"atk", value:96, label:"攻+96" } },
    { name:"明光铠", type:"防具", statLabel:"防+65", affix:{ type:"def", value:65, label:"防+65" } },
    { name:"乌骓靴", type:"鞋靴", statLabel:"速+9", affix:{ type:"spd", value:9, label:"速+9" } },
    { name:"玄铁盾", type:"防具", statLabel:"HP+180", affix:{ type:"hp", value:180, label:"HP+180" } },
    { name:"穿云弓", type:"武器", statLabel:"攻+88", affix:{ type:"atk", value:88, label:"攻+88" } },
  ],
  epic: [
    { name:"方天画戟", type:"武器", statLabel:"攻+140", affix:{ type:"atk", value:140, label:"攻+140" } },
    { name:"黄金甲", type:"防具", statLabel:"防+95", affix:{ type:"def", value:95, label:"防+95" } },
    { name:"追风靴", type:"鞋靴", statLabel:"速+13", affix:{ type:"spd", value:13, label:"速+13" } },
    { name:"麒麟盾", type:"防具", statLabel:"HP+260", affix:{ type:"hp", value:260, label:"HP+260" } },
    { name:"落日弓", type:"武器", statLabel:"攻+128", affix:{ type:"atk", value:128, label:"攻+128" } },
  ],
  legend: [
    { name:"青龙偃月刀", type:"武器", statLabel:"攻+200", affix:{ type:"atk", value:200, label:"攻+200" } },
    { name:"龙鳞铠", type:"防具", statLabel:"防+135", affix:{ type:"def", value:135, label:"防+135" } },
    { name:"筋斗云", type:"鞋靴", statLabel:"速+18", affix:{ type:"spd", value:18, label:"速+18" } },
    { name:"八卦镜", type:"法宝", statLabel:"HP+400", affix:{ type:"hp", value:400, label:"HP+400" } },
    { name:"射日神弓", type:"武器", statLabel:"攻+180", affix:{ type:"atk", value:180, label:"攻+180" } },
  ],
  mythic: [
    { name:"盘古斧", type:"神器", statLabel:"攻+320", affix:{ type:"atk", value:320, label:"攻+320" } },
    { name:"女娲石", type:"神器", statLabel:"HP+600", affix:{ type:"hp", value:600, label:"HP+600" } },
    { name:"昆仑镜", type:"神器", statLabel:"防+200", affix:{ type:"def", value:200, label:"防+200" } },
    { name:"轩辕剑", type:"神器", statLabel:"攻+300", affix:{ type:"atk", value:300, label:"攻+300" } },
    { name:"伏羲琴", type:"神器", statLabel:"速+25", affix:{ type:"spd", value:25, label:"速+25" } },
  ],
};

const COST_SILVER = 3000;
const DAILY_FREE = 1;

// ---- helpers ----
function today() {
  return new Date().toISOString().slice(0, 10);
}

function rollQuality(table) {
  let roll = Math.random() * 100;
  for (const { q, p } of table) {
    roll -= p;
    if (roll <= 0) return q;
  }
  return table[table.length - 1].q; // fallback
}

function generateEquipment(quality) {
  const pool = EQUIP_POOLS[quality] || EQUIP_POOLS.common;
  const template = pool[Math.floor(Math.random() * pool.length)];
  const id = `chest_${quality}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: template.name,
    quality,
    level: { common:3, good:6, rare:9, epic:12, legend:15, mythic:18 }[quality] || 1,
    owner: "未穿戴",
    stat: template.statLabel,
    fixed_affixes: [template.affix],
    random_affixes: [],
    type: template.type,
    source: "宝箱",
  };
}

// ---- daily data ----
function loadDaily() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { date:"", freeUsed:0 };
  } catch { return { date:"", freeUsed:0 }; }
}
function saveDaily(d) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
}
function getDaily() {
  const d = loadDaily();
  const t = today();
  if (d.date !== t) { const f = { date:t, freeUsed:0 }; saveDaily(f); return f; }
  return d;
}

// ---- history ----
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; }
  catch { return []; }
}
function saveHistory(h) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 20)));
}
function addHistory(entry) {
  const h = loadHistory();
  h.unshift(entry);
  saveHistory(h);
}

// ---- exports ----
export function getQualityName(q) { return QUALITY_NAMES[q] || q; }
export function getQualityColor(q) { return QUALITY_COLORS[q] || "#9d9d9d"; }

export function getFreeCount() {
  const d = getDaily();
  return Math.max(0, DAILY_FREE - d.freeUsed);
}

export function getHistory() {
  return loadHistory();
}

export function getCostSilver() {
  return COST_SILVER;
}

function tryDeductSilver(state) {
  const daily = getDaily();
  const freeRemain = Math.max(0, DAILY_FREE - daily.freeUsed);

  if (freeRemain > 0) {
    daily.freeUsed++;
    saveDaily(daily);
    return { type:"free", newState:state };
  }

  if (state.resources.silver < COST_SILVER) {
    return { type:"insufficient", error:"银两不足！需要3000银两" };
  }

  const newState = {
    ...state,
    resources: { ...state.resources, silver: state.resources.silver - COST_SILVER },
  };
  return { type:"paid", newState };
}

// 开启外层宝箱
export function openChest(state) {
  const deduct = tryDeductSilver(state);
  if (deduct.error) return { success:false, error:deduct.error };

  const quality = rollQuality(QUALITY_TABLES.OUTER);
  const item = generateEquipment(quality);

  return {
    success: true,
    newState: deduct.newState,
    layer: "outer",
    layerName: "外层宝箱",
    item,
    canContinue: true,
    rewards: [item],
    freeUsed: deduct.type === "free",
  };
}

// 继续开下一层
export function continueChest(state, currentLayer, rewards) {
  let nextLayer, layerName, table;

  if (currentLayer === "outer") { nextLayer = "middle"; layerName = "中层宝箱"; table = QUALITY_TABLES.MIDDLE; }
  else if (currentLayer === "middle") { nextLayer = "inner"; layerName = "内层宝箱"; table = QUALITY_TABLES.INNER; }
  else if (currentLayer === "inner") { nextLayer = "hidden"; layerName = "隐藏宝箱"; table = QUALITY_TABLES.HIDDEN; }
  else return { success:false, error:"已经是最后层" };

  const quality = rollQuality(table);

  // 隐藏层抽到空 → 失去全部
  if (nextLayer === "hidden" && quality === "empty") {
    addHistory({
      date: today(),
      layers: currentLayer,
      result: "lost_all",
      rewards: rewards.map(i => ({ name:i.name, qualityName:QUALITY_NAMES[i.quality]||i.quality })),
    });
    return {
      success: true,
      newState: state,
      layer: "hidden",
      layerName: "隐藏宝箱",
      lost: true,
      lostRewards: rewards,
      canContinue: false,
    };
  }

  const item = generateEquipment(quality);
  const newRewards = [...rewards, item];

  return {
    success: true,
    newState: state,
    layer: nextLayer,
    layerName,
    item,
    canContinue: nextLayer !== "hidden",
    rewards: newRewards,
  };
}

// 停止开箱，拿走当前奖励
export function stopChest(state, rewards) {
  const equipment = [...(state.equipment || [])];
  for (const item of rewards) {
    equipment.push({ ...item, owner: "未穿戴" });
  }

  addHistory({
    date: today(),
    layers: rewards.length === 1 ? "outer" : rewards.length === 2 ? "middle" : "inner",
    result: "claimed",
    rewards: rewards.map(i => ({ name:i.name, qualityName:QUALITY_NAMES[i.quality]||i.quality })),
  });

  return {
    ...state,
    equipment,
  };
}

// 获取品质色与名称映射（供UI使用）
export { QUALITY_NAMES, QUALITY_COLORS, QUALITY_TABLES, DAILY_FREE, COST_SILVER };
