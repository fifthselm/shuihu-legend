// === 水浒好汉传 V1.8.5 背包系统 ===
import HEROES_DATA from "../config/heroes.json" with { type: "json" };

// 道具分类
export const BAG_CATEGORIES = [
  { id: "all", label: "全部", icon: "🎒" },
  { id: "consumable", label: "消耗品", icon: "🧪" },
  { id: "material", label: "材料", icon: "💎" },
  { id: "fragment", label: "碎片", icon: "🧩" },
];

// 好汉名称映射（用于碎片展示）
function getHeroName(heroId) {
  const hero = (HEROES_DATA?.heroes || []).find(h => h.id === heroId);
  return hero ? hero.name : heroId;
}

// 从 state 构建完整道具列表
export function getBagItems(state) {
  const inv = state.inventory || {};
  const petFood = state.petFood || 0;
  const fragments = state.fragments || {};
  const items = [];

  // ---- 消耗品 ----
  items.push({
    id: "stamina_potion", category: "consumable", icon: "🧪",
    name: "体力药水", desc: "使用后恢复60点体力",
    count: inv.staminaPotion || 0,
    usable: true, useAction: "bag-use-stamina-potion",
  });

  items.push({
    id: "pet_food", category: "consumable", icon: "🍖",
    name: "兽肉", desc: "用于灵兽升级的食材",
    count: petFood, usable: false,
  });

  items.push({
    id: "rename_card", category: "consumable", icon: "📝",
    name: "改名卡", desc: "修改梁山称号",
    count: inv.renameCard || 0, usable: false,
  });

  // ---- 材料 ----
  items.push({
    id: "enhance_stone", category: "material", icon: "💎",
    name: "强化石", desc: "用于装备强化",
    count: inv.enhanceStone || 0, usable: false,
  });

  const enchantStones = inv.enchantStones || { atk: 0, hp: 0, spd: 0 };
  items.push({
    id: "enchant_stone_atk", category: "material", icon: "⚔️",
    name: "攻击附魔石", desc: "为装备附加攻击属性",
    count: enchantStones.atk || 0, usable: false,
  });
  items.push({
    id: "enchant_stone_hp", category: "material", icon: "❤️",
    name: "生命附魔石", desc: "为装备附加生命属性",
    count: enchantStones.hp || 0, usable: false,
  });
  items.push({
    id: "enchant_stone_spd", category: "material", icon: "💨",
    name: "速度附魔石", desc: "为装备附加速度属性",
    count: enchantStones.spd || 0, usable: false,
  });

  // ---- 英雄碎片（材料分类 + 碎片分类）----
  // 按好汉id分组的碎片（在材料和碎片标签都显示）
  for (const [heroId, count] of Object.entries(fragments)) {
    if (!count) continue;
    const heroName = getHeroName(heroId);
    items.push({
      id: `hero_fragment_${heroId}`,
      category: "fragment",
      icon: "🧩",
      name: `${heroName}碎片`,
      desc: `${heroName}的升星碎片`,
      count, heroId,
      usable: true,
      useAction: "bag-use-hero-fragment",
    });
    // 同时在材料中也显示
    items.push({
      id: `hero_fragment_mat_${heroId}`,
      category: "material",
      icon: "🧩",
      name: `${heroName}碎片`,
      desc: `${heroName}的升星材料`,
      count, heroId,
      usable: false,
    });
  }

  // ---- 通用碎片 ----
  items.push({
    id: "fragment_pack", category: "fragment", icon: "🎁",
    name: "通用碎片包", desc: "打开随机获得好汉碎片（1~5个）",
    count: inv.fragmentPack || 0,
    usable: true, useAction: "bag-use-fragment-pack",
  });

  return items;
}

// 按分类过滤
export function getBagItemsByCategory(state, category) {
  const all = getBagItems(state);
  if (category === "all") {
    // 去重（材料中的英雄碎片和碎片中的重复）
    const seen = new Set();
    return all.filter(item => {
      const key = item.id.startsWith("hero_fragment_mat_")
        ? item.id.replace("hero_fragment_mat_", "hero_fragment_")
        : item.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return all.filter(item => item.category === category);
}

// ---- 使用道具 ----

// 使用体力药水
export function useStaminaPotion(state) {
  const inv = state.inventory || {};
  if (!inv.staminaPotion || inv.staminaPotion <= 0) return null;
  const newState = { ...state };
  newState.inventory = { ...inv, staminaPotion: inv.staminaPotion - 1 };
  newState.resources = { ...newState.resources, stamina: Math.min(120, newState.resources.stamina + 60) };
  return newState;
}

// 使用通用碎片包
export function useFragmentPack(state) {
  const inv = state.inventory || {};
  if (!inv.fragmentPack || inv.fragmentPack <= 0) return null;
  const pool = (HEROES_DATA?.heroes || []).map(h => h.id);
  if (pool.length === 0) return null;
  const heroId = pool[Math.floor(Math.random() * pool.length)];
  const count = Math.random() < 0.1 ? 5 : (Math.random() < 0.4 ? 3 : 1);
  const newState = { ...state };
  newState.inventory = { ...newState.inventory, fragmentPack: newState.inventory.fragmentPack - 1 };
  newState.fragments = { ...(newState.fragments || {}), [heroId]: (newState.fragments?.[heroId] || 0) + count };
  return { newState, heroId, count };
}

// 使用英雄碎片（跳转升星，不消耗）
export function navigateToStarUp(state, heroId) {
  return { targetTab: "heroes", heroId };
}
