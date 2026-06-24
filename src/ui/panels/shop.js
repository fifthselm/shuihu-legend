import { fmt } from "../components.js";
import { buildCommercialShopView, refreshCommercialData } from "../../systems/commerce.js";

function formatPrice(priceCents, currency = "CNY") {
  const amount = (Number(priceCents) || 0) / 100;
  if (currency === "CNY") return `CNY ${amount.toFixed(2)}`;
  return `${currency} ${amount.toFixed(2)}`;
}

function renderStatus(product) {
  return `<span style="color:${product.statusTone || "#9ca3af"}">${product.statusText || "Ready"}</span>`;
}

function renderProviderSelector(shopState) {
  const providers = [
    { id: "wechat", label: "微信 H5" },
    { id: "alipay", label: "支付宝 H5" },
    { id: "sandbox", label: "沙箱" },
  ];
  return `<div style="display:flex;gap:6px;flex-wrap:wrap">
    ${providers.map((provider) => {
      const active = (shopState.currentProvider || "wechat") === provider.id;
      return `<button
        class="text-button"
        type="button"
        data-action="shop-set-provider"
        data-provider="${provider.id}"
        style="padding:6px 12px;min-width:82px;background:${active ? "#fbbf24" : "#1f2937"};color:${active ? "#111827" : "#cbd5e1"}"
      >${provider.label}</button>`;
    }).join("")}
  </div>`;
}

function renderBenefits(product) {
  const items = [];
  for (const [key, value] of Object.entries(product.rewards || {})) {
    items.push(`${key}+${fmt(value)}`);
  }
  for (const [key, value] of Object.entries(product.entitlements || {})) {
    if (!value) continue;
    items.push(typeof value === "number" ? `${key}+${fmt(value)}` : `${key}`);
  }
  return items.length ? items.join(" / ") : "Server-delivered entitlement package";
}

function renderProductCard(product) {
  const action = product.canReconcile ? "shop-reconcile" : "shop-buy";
  const orderIdAttr = product.latestOrder?.orderId ? `data-order-id="${product.latestOrder.orderId}"` : "";
  const orderText = product.latestOrder?.orderId ? `Order ${product.latestOrder.orderId}` : product.providerLabel;
  const orderMeta = product.latestIssue
    ? `<div style="margin-top:4px;color:#fca5a5;font-size:11px">${product.latestIssue}</div>`
    : "";

  return `<article class="equip-card" style="padding:12px;gap:10px">
    <div class="name-line" style="align-items:flex-start">
      <div>
        <strong>${product.title}</strong>
        <p style="margin:4px 0 0;color:#9ca3af;font-size:12px">${product.description || "Commercial entitlement delivered by server."}</p>
      </div>
      <span style="color:#fbbf24;font-size:14px;white-space:nowrap">${formatPrice(product.priceCents, product.currency)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px">
      <span style="color:#cbd5e1">${renderBenefits(product)}</span>
      ${renderStatus(product)}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div style="color:#64748b;font-size:11px">${orderText}${orderMeta}</div>
      <button class="text-button" type="button" data-action="${action}" data-product-id="${product.productId}" ${orderIdAttr}
        style="padding:8px 14px;min-width:100px;${product.disabled ? "background:#1f2937;color:#6b7280;cursor:not-allowed" : "background:#fbbf24;color:#111827"}"
        ${product.disabled ? "disabled" : ""}>
        ${product.actionLabel}
      </button>
    </div>
  </article>`;
}

function renderPaymentResult(shopState) {
  const result = shopState.paymentResult;
  if (!result) return "";
  const actions = [];
  if (result.canContinuePay) {
    actions.push(`<button class="text-button" type="button" data-action="shop-continue-pay" style="padding:8px 14px;background:#fbbf24;color:#111827">继续支付</button>`);
  }
  actions.push(`<button class="text-button" type="button" data-action="shop-refresh-result" style="padding:8px 14px">刷新结果</button>`);
  if (result.canReconcile) {
    actions.push(`<button class="text-button" type="button" data-action="shop-reconcile-result" data-order-id="${result.orderId}" style="padding:8px 14px;background:#fb923c;color:#111827">补发权益</button>`);
  }
  if (result.isTerminal) {
    actions.push(`<button class="text-button" type="button" data-action="shop-clear-result" style="padding:8px 14px">关闭</button>`);
  }
  return `<article class="summary-card" style="margin-bottom:12px;border:1px solid ${result.tone};border-left:4px solid ${result.tone}">
    <div class="name-line" style="align-items:flex-start">
      <div>
        <strong style="color:${result.tone}">${result.title}</strong>
        <p style="margin:6px 0 0;color:#cbd5e1;font-size:12px">${result.hint}</p>
      </div>
      <span style="color:${result.tone};font-size:12px;white-space:nowrap">${result.providerLabel}</span>
    </div>
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">
      <div style="font-size:11px;color:#94a3b8">
        <div>订单：${result.orderId}</div>
        <div>状态：${result.status}</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
        ${actions.join("")}
      </div>
    </div>
  </article>`;
}

function renderFragmentPackSection(state) {
  const count = state.inventory?.fragmentPack || 0;
  if (count <= 0) return "";

  return `<article class="summary-card" style="margin-top:12px;border:1px solid #6d28d9">
    <div class="name-line">
      <strong>Fragment Pack</strong>
      <span style="color:#fbbf24">x${count}</span>
    </div>
    <p style="color:#9ca3af;font-size:12px;margin:6px 0 10px">Offline-safe local pack. It can still be opened without network.</p>
    <button class="text-button" type="button" data-action="shop-open-fragment-pack" style="background:#a78bfa;color:#111827;padding:8px 18px">
      Open Now
    </button>
  </article>`;
}

function renderLocalRewardNotice(app) {
  const notice = app?._shopLocalNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<article class="summary-card" style="margin-top:12px;border-left:4px solid ${tone}">
    <div class="name-line">
      <strong style="color:${tone}">${notice.title}</strong>
      <span style="color:#94a3b8;font-size:11px">Local reward</span>
    </div>
    <p style="color:#cbd5e1;font-size:12px;margin:6px 0 0">${notice.message}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      ${app?._shopLocalRetry ? `<button class="text-button" type="button" data-action="shop-local-retry-last" style="padding:8px 14px">Retry</button>` : ""}
      <button class="text-button" type="button" data-tab="shop" style="padding:8px 14px">Stay Here</button>
    </div>
  </article>`;
}

export function renderShop(state, app) {
  if (!app.shopState?.initialized && !app.shopState?.loading) {
    queueMicrotask(() => refreshCommercialData(app));
  }

  const shopProducts = buildCommercialShopView(app);
  const shopState = app.shopState || {};
  const summary = shopState.online
    ? `Synced ${shopProducts.length} commercial products`
    : "Offline mode: read-only catalog";
  const modeText = shopState.loading ? "Syncing" : (shopState.online ? "Online" : "Offline");
  const hint = shopState.error || "Supports H5 payment redirect return, order query, replay-safe callbacks, and manual reconcile.";

  return `<section class="panel">
    <div class="panel-heading" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <h2>Commercial Shop</h2>
      <button class="text-button" type="button" data-action="shop-refresh" style="padding:6px 12px">Refresh</button>
    </div>
    <article class="summary-card" style="margin-bottom:12px">
      <div class="name-line">
        <strong>${summary}</strong>
        <span style="color:${shopState.online ? "#4ade80" : "#f97316"}">${modeText}</span>
      </div>
      <div style="margin-top:10px">${renderProviderSelector(shopState)}</div>
      <p style="color:#9ca3af;font-size:12px;margin:6px 0 0">${hint}</p>
    </article>
    ${renderPaymentResult(shopState)}
    <div class="card-list">
      ${shopProducts.map(renderProductCard).join("")}
    </div>
    ${renderFragmentPackSection(state)}
    ${renderLocalRewardNotice(app)}
  </section>`;
}
