// 水浒好汉传 V1.8.5 — 背包面板
import { BAG_CATEGORIES, getBagItemsByCategory } from "../../systems/bag.js";
import { fmt } from "../components.js";

export function renderBag(state, app) {
  const activeCat = app._bagCategory || "all";

  const categoriesHtml = BAG_CATEGORIES.map(c => `
    <button class="header-tab ${c.id === activeCat ? "is-active" : ""}" type="button"
      data-action="bag-category" data-cat-id="${c.id}"><span>${c.icon}</span>${c.label}</button>`).join("");

  const items = getBagItemsByCategory(state, activeCat);

  const itemsHtml = items.length > 0
    ? items.map(item => renderBagItem(item, state)).join("")
    : `<div style="text-align:center;padding:40px 20px;color:#666">
        <p style="font-size:36px;margin:0 0 8px">📭</p>
        <p style="font-size:14px">此分类暂无道具</p>
      </div>`;

  return `<section class="panel">
    <div class="panel-heading"><h2>🎒 背包</h2></div>
    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px">${categoriesHtml}</div>
    <div class="card-list">${itemsHtml}</div>
  </section>`;
}

function renderBagItem(item, state) {
  const hasCount = item.count > 0;
  const canUse = item.usable && hasCount;

  return `<article class="equip-card" style="flex-direction:row;align-items:center;padding:12px;gap:12px">
    <div style="font-size:32px;flex-shrink:0;width:44px;text-align:center">${item.icon}</div>
    <div style="flex:1;min-width:0">
      <div class="name-line">
        <strong>${item.name}</strong>
        <span style="color:${hasCount ? '#fbbf24' : '#666'};font-size:14px">x${fmt(item.count)}</span>
      </div>
      <p style="color:#888;font-size:11px;margin:2px 0">${item.desc}</p>
    </div>
    ${item.usable ? renderUseButton(item, canUse) : ""}
  </article>`;
}

function renderUseButton(item, canUse) {
  const hrefAttr = item.useAction === "bag-use-hero-fragment"
    ? ` data-hero-id="${item.heroId}"` : "";
  return `<button class="text-button" type="button" data-action="${item.useAction}"${hrefAttr}
    style="flex-shrink:0;padding:6px 16px;font-size:13px;
      ${canUse
        ? 'background:#fbbf24;color:#000;cursor:pointer'
        : 'background:#333;color:#555;cursor:not-allowed'}"
    ${!canUse ? 'disabled' : ''}>
    ${canUse ? '使用' : '不足'}
  </button>`;
}

// 背包分类切换
export function handleBagCategory(app, catId) {
  app._bagCategory = catId;
  app.render();
}
