// 水浒好汉传 V1.8.0 — 商城系统
const STORAGE_KEY = "shuihu_shop_v1";

// 商品定义
const PRODUCTS = [
  { id: "stamina_potion", name: "体力药水", icon: "🧪", desc: "恢复60点体力", price: 500, reward: { stamina: 60 }, dailyLimit: 5 },
  { id: "hero_fragment_pack", name: "英雄碎片随机包", icon: "🎁", desc: "随机获得好汉碎片", price: 2000, reward: { fragmentPack: true }, dailyLimit: 3 },
  { id: "enhance_stone_5", name: "强化石x5", icon: "💎", desc: "用于装备强化", price: 1000, reward: { enhanceStone: 5 }, dailyLimit: 10 },
  { id: "beast_meat_10", name: "兽肉x10", icon: "🍖", desc: "用于灵兽升级", price: 800, reward: { petFood: 10 }, dailyLimit: 10 },
  { id: "hero_soul_5", name: "将魂x5", icon: "👻", desc: "用于招募好汉", price: 1500, reward: { heroSoul: 5 }, dailyLimit: 10 },
  { id: "rename_card", name: "改名卡", icon: "📝", desc: "修改梁山称号", price: 5000, reward: { renameCard: 1 }, dailyLimit: 10 },
  { id: "enchant_atk_stone", name: "攻击石", icon: "⚔️", desc: "装备精炼：atk+5~15", price: 500, reward: { enchantAtkStone: 1 }, dailyLimit: 10 },
  { id: "enchant_hp_stone", name: "生命石", icon: "❤️", desc: "装备精炼：hp+20~60", price: 500, reward: { enchantHpStone: 1 }, dailyLimit: 10 },
  { id: "enchant_spd_stone", name: "速度石", icon: "💨", desc: "装备精炼：spd+1~5", price: 500, reward: { enchantSpdStone: 1 }, dailyLimit: 10 },
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function loadShopDaily() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { date: "", purchases: {} };
  } catch {
    return { date: "", purchases: {} };
  }
}

function saveShopDaily(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function getShopDaily() {
  const data = loadShopDaily();
  const t = today();
  if (data.date !== t) {
    const fresh = { date: t, purchases: {} };
    saveShopDaily(fresh);
    return fresh;
  }
  return data;
}

export function getProducts() {
  return PRODUCTS;
}

export function getProductById(id) {
  return PRODUCTS.find(p => p.id === id);
}

// 获取某商品今日已购次数
export function getBuyCount(productId) {
  const daily = getShopDaily();
  return daily.purchases[productId] || 0;
}

// 获取某商品今日剩余可购次数
export function getRemaining(productId) {
  const product = getProductById(productId);
  if (!product) return 0;
  return Math.max(0, product.dailyLimit - getBuyCount(productId));
}

// 获取所有商品的状态（剩余次数等）
export function getShopStatus() {
  return PRODUCTS.map(p => ({
    ...p,
    bought: getBuyCount(p.id),
    remaining: getRemaining(p.id),
  }));
}

// 购买商品，返回 { newState, success, error }
export function buyProduct(state, productId) {
  const product = getProductById(productId);
  if (!product) return { success: false, error: "商品不存在" };

  const remaining = getRemaining(productId);
  if (remaining <= 0) return { success: false, error: "今日购买次数已用完" };

  if (state.resources.silver < product.price) {
    return { success: false, error: "银两不足" };
  }

  // 扣银两
  const newState = { ...state, resources: { ...state.resources, silver: state.resources.silver - product.price } };

  // 发放奖励
  if (product.reward.stamina) {
    newState.resources = { ...newState.resources, stamina: Math.min(120, newState.resources.stamina + product.reward.stamina) };
  }
  if (product.reward.heroSoul) {
    newState.resources = { ...newState.resources, heroSoul: newState.resources.heroSoul + product.reward.heroSoul };
  }
  if (product.reward.petFood) {
    newState.petFood = (newState.petFood || 0) + product.reward.petFood;
  }
  if (product.reward.enhanceStone) {
    newState.inventory = { ...(newState.inventory || {}), enhanceStone: (newState.inventory?.enhanceStone || 0) + product.reward.enhanceStone };
  }
  if (product.reward.renameCard) {
    newState.inventory = { ...(newState.inventory || {}), renameCard: (newState.inventory?.renameCard || 0) + product.reward.renameCard };
  }
  if (product.reward.fragmentPack) {
    newState.inventory = { ...(newState.inventory || {}), fragmentPack: (newState.inventory?.fragmentPack || 0) + 1 };
  }
  if (product.reward.enchantAtkStone) {
    newState.inventory = { ...(newState.inventory || {}), enchantAtkStone: (newState.inventory?.enchantAtkStone || 0) + product.reward.enchantAtkStone };
  }
  if (product.reward.enchantHpStone) {
    newState.inventory = { ...(newState.inventory || {}), enchantHpStone: (newState.inventory?.enchantHpStone || 0) + product.reward.enchantHpStone };
  }
  if (product.reward.enchantSpdStone) {
    newState.inventory = { ...(newState.inventory || {}), enchantSpdStone: (newState.inventory?.enchantSpdStone || 0) + product.reward.enchantSpdStone };
  }

  // 更新购买记录
  const daily = getShopDaily();
  daily.purchases[productId] = (daily.purchases[productId] || 0) + 1;
  saveShopDaily(daily);

  return { success: true, newState, product };
}

// 给英雄碎片随机包开出碎片
import HEROES_DATA from "../config/heroes.json" with { type: "json" };

export function openFragmentPack(state) {
  const inventory = state.inventory || {};
  if (!inventory.fragmentPack || inventory.fragmentPack <= 0) {
    return { success: false, error: "没有英雄碎片随机包" };
  }
  const pool = (HEROES_DATA?.heroes || []).map(h => h.id);
  if (pool.length === 0) return { success: false, error: "无可用好汉" };

  const heroId = pool[Math.floor(Math.random() * pool.length)];
  const count = Math.random() < 0.1 ? 5 : (Math.random() < 0.4 ? 3 : 1);

  const newState = { ...state };
  newState.inventory = { ...newState.inventory, fragmentPack: newState.inventory.fragmentPack - 1 };
  if (newState.inventory.fragmentPack <= 0) delete newState.inventory.fragmentPack;
  newState.fragments = { ...(newState.fragments || {}), [heroId]: (newState.fragments?.[heroId] || 0) + count };

  return { success: true, newState, heroId, count };
}

export { PRODUCTS };
