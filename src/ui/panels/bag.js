import { BAG_CATEGORIES, getBagItemsByCategory } from "../../systems/bag.js";
import { fmt } from "../components.js";

function renderBagNotice(app) {
  const notice = app?._bagNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin-bottom:12px;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app?._bagRetry ? `<button class="text-button" type="button" data-action="bag-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="bag" style="padding:6px 12px">留在背包页</button>
    </div>
  </div>`;
}

export function renderBag(state, app) {
  const activeCat = app._bagCategory || "all";

  const categoriesHtml = BAG_CATEGORIES.map((category) => `
    <button class="header-tab ${category.id === activeCat ? "is-active" : ""}" type="button"
      data-action="bag-category" data-cat-id="${category.id}"><span>${category.icon}</span>${category.label}</button>`).join("");

  const items = getBagItemsByCategory(state, activeCat);

  const itemsHtml = items.length > 0
    ? items.map((item) => renderBagItem(item)).join("")
    : `<div style="text-align:center;padding:40px 20px;color:#666">
        <p style="font-size:36px;margin:0 0 8px">📭</p>
        <p style="font-size:14px">此分类暂时没有道具</p>
      </div>`;

  return `<section class="panel">
    <div class="panel-heading"><h2>🎒 背包</h2></div>
    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px">${categoriesHtml}</div>
    ${renderBagNotice(app)}
    <div class="card-list">${itemsHtml}</div>
  </section>`;
}

function renderBagItem(item) {
  const hasCount = item.count > 0;
  const canUse = item.usable && hasCount;

  return `<article class="equip-card" style="flex-direction:row;align-items:center;padding:12px;gap:12px">
    <div style="font-size:32px;flex-shrink:0;width:44px;text-align:center">${item.icon}</div>
    <div style="flex:1;min-width:0">
      <div class="name-line">
        <strong>${item.name}</strong>
        <span style="color:${hasCount ? "#fbbf24" : "#666"};font-size:14px">x${fmt(item.count)}</span>
      </div>
      <p style="color:#888;font-size:11px;margin:2px 0">${item.desc}</p>
    </div>
    ${item.usable ? renderUseButton(item, canUse) : ""}
  </article>`;
}

function renderUseButton(item, canUse) {
  const heroAttr = item.useAction === "bag-use-hero-fragment" ? ` data-hero-id="${item.heroId}"` : "";
  return `<button class="text-button" type="button" data-action="${item.useAction}"${heroAttr}
    style="flex-shrink:0;padding:6px 16px;font-size:13px;${canUse ? "background:#fbbf24;color:#000;cursor:pointer" : "background:#333;color:#555;cursor:not-allowed"}"
    ${!canUse ? "disabled" : ""}>
    ${canUse ? "使用" : "不足"}
  </button>`;
}

export function handleBagCategory(app, catId) {
  app._bagCategory = catId;
  app.render();
}
