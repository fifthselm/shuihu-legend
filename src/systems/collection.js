// 水浒好汉传 V1.8.0 — 装备图鉴收集系统 (GDD 9.1)
import EQUIP_CONFIG from "../config/equipment.json" with { type: "json" };

// 装备类型枚举
const EQUIP_TYPES = ["武器", "铠甲", "头盔", "饰品", "坐骑", "兵书", "令牌"];

// 从equipment.json品质层级 × 装备类型，生成全图鉴装备列表
function generateCollectionList() {
  const tiers = EQUIP_CONFIG.equipment || [];
  const list = [];
  for (const tier of tiers) {
    for (const type of EQUIP_TYPES) {
      list.push({ id: `${tier.quality}_${type}`, quality: tier.quality, type, color: tier.color });
    }
  }
  return list;
}

const COLLECTION_LIST = generateCollectionList();

// 图鉴品质顺序（用于UI排序）
const QUALITY_ORDER = ["凡品", "良品", "精品", "极品", "传说", "神话", "水浒神兵"];

// 收集里程碑：每10%进度解锁全队加成
const MILESTONES = [
  { pct: 10, bonus: { atkPct: 3 }, desc: "全队攻击+3%" },
  { pct: 30, bonus: { hpPct: 5 }, desc: "全队生命+5%" },
  { pct: 50, bonus: { atkPct: 5 }, desc: "全队攻击+5%" },
  { pct: 70, bonus: { defPct: 8 }, desc: "全队防御+8%" },
  { pct: 100, bonus: { allPct: 10, title: "装备大师" }, desc: "全属性+10%，获得称号「装备大师」" },
];

// 根据装备ID推断所属品质（从equipment.json匹配或降级默认）
function inferQuality(equipId) {
  const lower = equipId.toLowerCase();
  // 按品质关键词匹配
  if (lower.includes("mythic") || lower.includes("legend_red")) return "神话";
  if (lower.includes("legend") || lower.includes("orange")) return "传说";
  if (lower.includes("epic") || lower.includes("purple")) return "极品";
  if (lower.includes("rare")) return "精品";
  if (lower.includes("good")) return "良品";
  if (lower.includes("common")) return "凡品";
  // 降级：根据id包含的数字判断
  return "良品";
}

// 根据装备ID推断装备类型
function inferType(equipId) {
  const lower = equipId.toLowerCase();
  if (lower.startsWith("spear") || lower.startsWith("sword") || lower.startsWith("blade") || lower.startsWith("staff") || lower.startsWith("axe") || lower.includes("_blade") || lower.includes("_sword")) return "武器";
  if (lower.startsWith("armor") || lower.startsWith("robe") || lower.includes("_armor") || lower.includes("_robe")) return "铠甲";
  if (lower.startsWith("helm") || lower.startsWith("crown") || lower.includes("_helm")) return "头盔";
  if (lower.startsWith("ring") || lower.startsWith("necklace") || lower.startsWith("token") || lower.startsWith("amulet") || lower.includes("_ring") || lower.includes("_token")) return "饰品";
  if (lower.startsWith("mount") || lower.startsWith("horse") || lower.includes("_mount")) return "坐骑";
  if (lower.startsWith("book") || lower.startsWith("scroll") || lower.startsWith("manual") || lower.includes("_book") || lower.includes("_scroll")) return "兵书";
  if (lower.startsWith("item") || lower.startsWith("potion") || lower.startsWith("elixir") || lower.includes("_item") || lower.includes("_potion")) return "令牌";
  // 降级：默认武器
  return "武器";
}

// 根据装备的quality字段和ID推断对应的图鉴条目ID
function getCollectionId(equip) {
  const quality = equip.quality || inferQuality(equip.id);
  const type = inferType(equip.id);
  return `${quality}_${type}`;
}

/**
 * 获取图鉴收集进度
 * @returns {{ total: number, collected: number, pct: number, bonus: object|null }}
 */
export function getCollectionProgress(state) {
  const discovered = state.collection?.discovered || [];
  const total = COLLECTION_LIST.length;
  const collected = Math.min(discovered.length, total);
  const pct = total > 0 ? Math.min(100, Math.floor((collected / total) * 100)) : 0;

  let bonus = null;
  for (const m of MILESTONES) {
    if (pct >= m.pct) bonus = m;
  }

  return { total, collected, pct, bonus };
}

/**
 * 记录新装备到图鉴（即使卖了也算已收集）
 * @returns 新的 state
 */
export function recordEquipment(state, equipId) {
  if (!equipId) return state;
  const collection = state.collection || { discovered: [], progress: 0 };
  const discovered = collection.discovered || [];
  if (discovered.includes(equipId)) return { ...state, collection: { ...collection, discovered } };

  const newDiscovered = [...discovered, equipId];
  const total = COLLECTION_LIST.length;
  const progress = total > 0 ? Math.floor((newDiscovered.length / total) * 100) : 0;
  return { ...state, collection: { discovered: newDiscovered, progress } };
}

/**
 * 获取当前已解锁的加成列表
 * @returns Array<{ pct, bonus, desc, unlocked: boolean }>
 */
export function getCollectionBonus(state) {
  const { pct } = getCollectionProgress(state);
  return MILESTONES.map(m => ({ ...m, unlocked: pct >= m.pct }));
}

/**
 * normalizeState 兼容：标准化 collection 字段
 */
export function normalizeCollection(state) {
  if (state.collection && typeof state.collection === "object") {
    return {
      discovered: Array.isArray(state.collection.discovered) ? [...new Set(state.collection.discovered)] : [],
      progress: typeof state.collection.progress === "number" ? Math.max(0, Math.min(100, state.collection.progress)) : 0,
    };
  }
  return { discovered: [], progress: 0 };
}

export { COLLECTION_LIST, MILESTONES, QUALITY_ORDER, EQUIP_TYPES, getCollectionId };
