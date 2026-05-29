// 水浒好汉传 V1.5.6 — 皮肤/外观系统
// Sprint 11-A：8位好汉各3档专属皮肤

const SKINS_DATA = [
  // === 宋江 ===
  { id: "skin_default_song_jiang", name: "素衣书生", heroId: "song_jiang", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "宋江的日常装扮，儒雅素朴。" },
  { id: "skin_rare_song_jiang", name: "青衫儒将", heroId: "song_jiang", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "青衫仗剑，儒将风范。全属性+5%。" },
  { id: "skin_legend_song_jiang", name: "天魁星君", heroId: "song_jiang", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "天魁星降世，紫气东来。全属性+10%，解锁专属入场特效。" },

  // === 卢俊义 ===
  { id: "skin_default_lu_junyi", name: "员外锦衣", heroId: "lu_junyi", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "卢俊义的富贾装束，锦衣玉带。" },
  { id: "skin_rare_lu_junyi", name: "麒麟战甲", heroId: "lu_junyi", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "麒麟纹战甲，威猛慑敌。全属性+5%。" },
  { id: "skin_legend_lu_junyi", name: "玉麒麟真身", heroId: "lu_junyi", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "麒麟真身显化，金芒万丈。全属性+10%，解锁专属击杀特效。" },

  // === 吴用 ===
  { id: "skin_default_wu_yong", name: "灰袍学究", heroId: "wu_yong", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "吴用的学究打扮，灰袍羽扇。" },
  { id: "skin_rare_wu_yong", name: "羽扇纶巾", heroId: "wu_yong", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "纶巾羽扇，谈笑间运筹帷幄。全属性+5%。" },
  { id: "skin_legend_wu_yong", name: "智多星君", heroId: "wu_yong", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "星辰之力加身，智慧如海。全属性+10%，解锁专属阵法特效。" },

  // === 林冲 ===
  { id: "skin_default_lin_chong", name: "禁军教头", heroId: "lin_chong", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "林冲的教头装束，英武不凡。" },
  { id: "skin_rare_lin_chong", name: "风雪行者", heroId: "lin_chong", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "风雪夜行衣，孤冷凌厉。全属性+5%。" },
  { id: "skin_legend_lin_chong", name: "豹子天罡", heroId: "lin_chong", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "天罡星觉醒，豹魂附体。全属性+10%，解锁专属暴击特效。" },

  // === 鲁智深 ===
  { id: "skin_default_lu_zhishen", name: "花和尚", heroId: "lu_zhishen", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "鲁智深的僧袍装束，花绣遍体。" },
  { id: "skin_rare_lu_zhishen", name: "金刚怒目", heroId: "lu_zhishen", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "金刚怒目，降妖伏魔。全属性+5%。" },
  { id: "skin_legend_lu_zhishen", name: "罗汉真身", heroId: "lu_zhishen", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "罗汉金身，万法不侵。全属性+10%，解锁专属守护特效。" },

  // === 武松 ===
  { id: "skin_default_wu_song", name: "行者武松", heroId: "wu_song", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "武松的行者装束，刚猛豪迈。" },
  { id: "skin_rare_wu_song", name: "打虎英雄", heroId: "wu_song", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "打虎英雄装，威震山林。全属性+5%。" },
  { id: "skin_legend_wu_song", name: "天伤星降", heroId: "wu_song", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "天伤星宿降世，拳碎山河。全属性+10%，解锁专属连击特效。" },

  // === 李逵 ===
  { id: "skin_default_li_kui", name: "黑旋风", heroId: "li_kui", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "李逵的粗犷装束，旋风般狂猛。" },
  { id: "skin_rare_li_kui", name: "铁牛狂战", heroId: "li_kui", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "铁牛怒号，横扫千军。全属性+5%。" },
  { id: "skin_legend_li_kui", name: "天杀星煞", heroId: "li_kui", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "天杀星煞附体，血斧开天。全属性+10%，解锁专属斩杀特效。" },

  // === 花荣 ===
  { id: "skin_default_hua_rong", name: "少年将军", heroId: "hua_rong", tier: "default", tierLabel: "默认", bonus: { atk: 0, hp: 0, def: 0, spd: 0 }, unlock: "default", desc: "花荣的戎装打扮，英姿飒爽。" },
  { id: "skin_rare_hua_rong", name: "穿云银甲", heroId: "hua_rong", tier: "rare", tierLabel: "稀有", bonus: { atk: 5, hp: 5, def: 5, spd: 5 }, unlock: "silver", cost: 5000, desc: "银甲穿云，箭无虚发。全属性+5%。" },
  { id: "skin_legend_hua_rong", name: "天英星芒", heroId: "hua_rong", tier: "legend", tierLabel: "传说", bonus: { atk: 10, hp: 10, def: 10, spd: 10 }, unlock: "premium", desc: "天英星光芒万丈，百步穿杨。全属性+10%，解锁专属箭雨特效。" },
];

// ---- 皮肤索引 ----
const skinById = Object.fromEntries(SKINS_DATA.map(s => [s.id, s]));
const skinsByHero = {};
for (const s of SKINS_DATA) {
  if (!skinsByHero[s.heroId]) skinsByHero[s.heroId] = [];
  skinsByHero[s.heroId].push(s);
}

// 皮肤品质配色
export const SKIN_TIER_COLORS = {
  default: { bg: "#374151", border: "#6b7280", text: "#9ca3af", label: "默认" },
  rare: { bg: "#1e3a5f", border: "#3b82f6", text: "#60a5fa", label: "稀有" },
  legend: { bg: "#4a1d6e", border: "#a855f7", text: "#c084fc", label: "传说" },
};

// ---- 导出 API ----

/** 获取所有皮肤数据 */
export function getSkins() {
  return SKINS_DATA;
}

/** 获取指定好汉的所有皮肤 */
export function getHeroSkins(heroId) {
  return skinsByHero[heroId] || [];
}

/** 获取好汉当前装备的皮肤 */
export function getHeroSkin(state, heroId) {
  const equipped = state.skins?.equipped || {};
  const skinId = equipped[heroId];
  if (skinId && skinById[skinId]) return skinById[skinId];
  // 默认返回默认皮肤
  return skinsByHero[heroId]?.find(s => s.tier === "default") || null;
}

/** 为好汉装备皮肤，返回新 state */
export function equipSkin(state, heroId, skinId) {
  const skin = skinById[skinId];
  if (!skin || skin.heroId !== heroId) return null;
  const equipped = { ...(state.skins?.equipped || {}), [heroId]: skinId };
  return {
    ...state,
    skins: { ...(state.skins || {}), equipped },
  };
}

/** 获取皮肤属性加成 */
export function getSkinBonus(state, heroId) {
  const skin = getHeroSkin(state, heroId);
  return skin ? skin.bonus : { atk: 0, hp: 0, def: 0, spd: 0 };
}

/** 获取皮肤的层级标签和配色 */
export function getSkinTierStyle(tier) {
  return SKIN_TIER_COLORS[tier] || SKIN_TIER_COLORS.default;
}

/** 检查玩家是否拥有某皮肤（default 皮肤始终拥有） */
export function hasSkin(state, skinId) {
  const skin = skinById[skinId];
  if (!skin) return false;
  if (skin.unlock === "default") return true;
  const owned = state.skins?.owned || [];
  return owned.includes(skinId);
}
