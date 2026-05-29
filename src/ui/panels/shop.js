// 水浒好汉传 V1.8.0 — 商城面板
import { getProducts, getBuyCount, getRemaining, openFragmentPack } from "../../systems/shop.js";
import { fmt } from "../components.js";

export function renderShop(state, app) {
  const products = getProducts();

  const renderedProducts = getShopStatus(state).map(p => renderProductCard(p, state)).join("");

  // 碎片随机包区域（如果有）
  const fragmentPacks = (state.inventory?.fragmentPack || 0);
  const fragmentSection = fragmentPacks > 0 ? renderFragmentPackSection(state, app) : "";

  return `<section class="panel">
    <div class="panel-heading"><h2>🛒 商城</h2></div>
    <article class="summary-card" style="margin-bottom:12px">
      <div class="name-line">
        <strong>可用银两</strong>
        <span style="color:#fbbf24;font-size:18px">💰 ${fmt(state.resources.silver)}</span>
      </div>
    </article>
    ${fragmentSection}
    <div class="card-list">
      ${renderedProducts}
    </div>
  </section>`;
}

function getShopStatus(state) {
  return getProducts().map(p => ({
    ...p,
    bought: getBuyCount(p.id),
    remaining: getRemaining(p.id),
  }));
}

function renderProductCard(product, state) {
  const canBuy = product.remaining > 0 && state.resources.silver >= product.price;
  const soldOut = product.remaining <= 0;

  return `<article class="equip-card" style="flex-direction:row;align-items:center;padding:12px;gap:12px">
    <div style="font-size:36px;flex-shrink:0;width:48px;text-align:center">${product.icon}</div>
    <div style="flex:1;min-width:0">
      <div class="name-line">
        <strong>${product.name}</strong>
        <span style="color:#fbbf24;font-size:13px">💰 ${fmt(product.price)}</span>
      </div>
      <p style="color:#888;font-size:11px;margin:2px 0">${product.desc}</p>
      <p style="color:#666;font-size:10px;margin:0">
        今日剩余: <span style="color:${product.remaining > 0 ? '#4ade80' : '#ef4444'}">${product.remaining}/${product.dailyLimit}</span>
      </p>
    </div>
    <button class="text-button" type="button" data-action="shop-buy" data-product-id="${product.id}"
      style="flex-shrink:0;padding:6px 16px;font-size:13px;
        ${!canBuy ? 'background:#333;color:#555;cursor:not-allowed' : 'background:#fbbf24;color:#000;cursor:pointer'}"
      ${!canBuy ? 'disabled' : ''}>
      ${soldOut ? '已售罄' : (state.resources.silver < product.price ? '银两不足' : '购买')}
    </button>
  </article>`;
}

function renderFragmentPackSection(state, app) {
  const count = state.inventory?.fragmentPack || 0;
  if (count <= 0) return "";

  return `<article class="summary-card" style="margin-bottom:12px;border:2px solid #a78bfa;background:linear-gradient(135deg,#2d1f2e,#1a1a2e)">
    <div class="name-line" style="margin-bottom:8px">
      <strong style="color:#a78bfa;font-size:16px">🎁 英雄碎片随机包</strong>
      <span style="color:#fbbf24;font-size:14px">x${count}</span>
    </div>
    <p style="color:#999;font-size:12px;margin:4px 0">打开后可随机获得好汉碎片（1~5个）</p>
    <div style="text-align:center;margin-top:8px">
      <button class="text-button" type="button" data-action="shop-open-fragment-pack"
        style="background:#a78bfa;color:#000;padding:8px 24px">🎲 打开碎片包</button>
    </div>
  </article>`;
}
