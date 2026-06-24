import PRODUCTS_CONFIG from "../config/products.json" with { type: "json" };
import { networkClient } from "./network.js";

const PAYMENT_SESSION_KEY = "shuihu_payment_session_v1";
const RETURN_FLAG = "payReturn";

function isOnline() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

function readStorageJson(key, fallback) {
  if (typeof localStorage === "undefined") return fallback;
  try {
    return JSON.parse(localStorage.getItem(key) || "null") || fallback;
  } catch (_error) {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

function clearStorageKey(key) {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(key);
}

function normalizeFallbackProduct(product) {
  return {
    productId: product.id,
    sku: product.providerSku || product.id,
    title: product.name,
    description: product.desc || "",
    category: product.category || "bundle",
    priceCents: Number(product.priceCents) || 0,
    currency: PRODUCTS_CONFIG.currency || "CNY",
    rewards: product.rewards || {},
    entitlements: product.entitlements || {},
    limit: product.limit || { type: "none" },
  };
}

export function getFallbackCatalog() {
  return {
    currency: PRODUCTS_CONFIG.currency || "CNY",
    products: (PRODUCTS_CONFIG.products || []).map(normalizeFallbackProduct),
  };
}

function providerMeta(provider) {
  if (provider === "alipay" || provider === "alipay_h5") {
    return { code: "alipay", apiValue: "alipay", label: "支付宝 H5" };
  }
  if (provider === "sandbox") {
    return { code: "sandbox", apiValue: "sandbox", label: "沙盒支付" };
  }
  return { code: "wechat", apiValue: "wechat", label: "微信 H5" };
}

function ensureShopState(app) {
  if (!app.shopState) {
    app.shopState = {
      loading: false,
      initialized: false,
      online: isOnline(),
      error: "",
      products: [],
      entitlements: [],
      orders: [],
      updatedAt: 0,
      currentProductId: "",
      currentOrderId: "",
      currentAction: "",
      currentProvider: "wechat",
      listenersBound: false,
      paymentResult: null,
      pendingPayment: readStorageJson(PAYMENT_SESSION_KEY, null),
    };
  }
  if (!app.shopState.currentProvider) {
    app.shopState.currentProvider = "wechat";
  }
  if (!Object.prototype.hasOwnProperty.call(app.shopState, "paymentResult")) {
    app.shopState.paymentResult = null;
  }
  if (!Object.prototype.hasOwnProperty.call(app.shopState, "pendingPayment")) {
    app.shopState.pendingPayment = readStorageJson(PAYMENT_SESSION_KEY, null);
  }
  return app.shopState;
}

function ensureShopListeners(app) {
  const shopState = ensureShopState(app);
  if (shopState.listenersBound || typeof window === "undefined") return;
  const syncOnlineState = () => {
    const wasOnline = shopState.online;
    shopState.online = isOnline();
    if (!shopState.online) {
      shopState.error = "当前离线，支付入口已禁用，可继续浏览商品与本地玩法。";
    } else if (shopState.error === "当前离线，支付入口已禁用，可继续浏览商品与本地玩法。") {
      shopState.error = "";
    }
    app.render();
    if (!wasOnline && shopState.online) {
      refreshCommercialData(app, { force: true }).catch((error) => {
        shopState.error = error.message || "Shop refresh failed";
        app.render();
      });
    }
  };
  window.addEventListener("online", syncOnlineState);
  window.addEventListener("offline", syncOnlineState);
  shopState.listenersBound = true;
}

function entitlementMatchesProduct(entitlement, product) {
  if (!entitlement || !product) return false;
  if (entitlement.productId && entitlement.productId === product.productId) return true;
  const productEntitlements = product.entitlements || {};
  const key = entitlement.entitlementKey;
  if (!key) return false;
  if (productEntitlements.battlePassPremium && key === productEntitlements.battlePassPremium) return true;
  if (productEntitlements.growthFund && key === productEntitlements.growthFund) return true;
  if (productEntitlements.monthlyCardDays && key === "monthly_card") return true;
  if (productEntitlements.lifetimeCard && key === "lifetime_card") return true;
  if (productEntitlements.firstCharge && key === "firstCharge") return true;
  return false;
}

function productIsDurable(product) {
  return ["subscription", "battle_pass", "growth_fund", "starter"].includes(product.category);
}

function getOrderPresentation(latestOrder, owned) {
  const status = String(latestOrder?.status || "").trim().toUpperCase();
  if (owned || status === "DELIVERED") {
    return { statusCode: "active", statusText: "Active", statusTone: "#4ade80" };
  }
  if (status === "CREATED" || status === "PENDING") {
    return { statusCode: "pending", statusText: "Pending", statusTone: "#fbbf24" };
  }
  if (status === "PAID" || status === "DELIVERING") {
    return { statusCode: "recoverable", statusText: "Recoverable", statusTone: "#f97316" };
  }
  if (status === "FAILED") {
    return { statusCode: "failed", statusText: "Failed", statusTone: "#ef4444" };
  }
  if (status === "CLOSED" || status === "REFUNDED") {
    return { statusCode: "closed", statusText: "Closed", statusTone: "#94a3b8" };
  }
  return { statusCode: "ready", statusText: "Ready", statusTone: "#9ca3af" };
}

function orderSortValue(order) {
  return Number(order?.updatedAt || order?.createdAt || 0);
}

function getLatestOrder(productId, orders) {
  return [...(orders || [])]
    .filter((order) => order.productId === productId)
    .sort((left, right) => orderSortValue(right) - orderSortValue(left))[0] || null;
}

function getNotifyPath(provider) {
  if (provider === "alipay" || provider === "alipay_h5") {
    return "/api/pay/alipay/notify";
  }
  return "/api/pay/wechat/notify";
}

function buildReturnUrl() {
  if (typeof window === "undefined" || !window.location) return "";
  const current = new URL(window.location.href);
  current.searchParams.set(RETURN_FLAG, "1");
  current.hash = "#shop";
  return current.toString();
}

function savePendingPayment(order, productId) {
  const provider = providerMeta(order?.provider);
  const session = {
    orderId: order?.orderId || "",
    productId: productId || order?.productId || "",
    provider: provider.code,
    providerLabel: provider.label,
    payUrl: order?.payUrl || "",
    createdAt: Number(order?.createdAt || Date.now()) || Date.now(),
  };
  writeStorageJson(PAYMENT_SESSION_KEY, session);
  return session;
}

function loadPendingPayment() {
  return readStorageJson(PAYMENT_SESSION_KEY, null);
}

function clearPendingPayment() {
  clearStorageKey(PAYMENT_SESSION_KEY);
}

function isTerminalStatus(status) {
  return new Set(["DELIVERED", "CLOSED", "FAILED", "REFUNDED"]).has(String(status || "").trim().toUpperCase());
}

function summarizePaymentResult(order, pendingPayment = null) {
  if (!order) return null;
  const provider = providerMeta(order.provider || pendingPayment?.provider || "wechat");
  const status = String(order.status || "").trim().toUpperCase();
  let title = "支付处理中";
  let hint = "已创建订单，请完成支付后返回游戏，我们会自动查单。";
  let tone = "#fbbf24";

  if (status === "DELIVERED") {
    title = "支付成功";
    hint = "权益已发放到账，可直接继续体验。";
    tone = "#4ade80";
  } else if (status === "PAID" || status === "DELIVERING") {
    title = "支付已完成，正在补发";
    hint = "服务端已收到支付结果，正在同步权益。";
    tone = "#f97316";
  } else if (status === "CLOSED") {
    title = "支付已关闭";
    hint = order.errorMessage || "订单已取消或超时，可重新拉起支付。";
    tone = "#94a3b8";
  } else if (status === "FAILED") {
    title = "支付失败";
    hint = order.errorMessage || "支付未完成，请重试或切换支付方式。";
    tone = "#ef4444";
  }

  return {
    orderId: order.orderId,
    productId: order.productId,
    provider: provider.code,
    providerLabel: provider.label,
    payUrl: order.payUrl || pendingPayment?.payUrl || "",
    status,
    title,
    hint,
    tone,
    canContinuePay: (status === "CREATED" || status === "PENDING" || status === "CLOSED") && !!(order.payUrl || pendingPayment?.payUrl),
    canReconcile: status === "PAID" || status === "DELIVERING" || status === "PENDING",
    isTerminal: isTerminalStatus(status),
  };
}

async function syncPendingPaymentResult(app) {
  const shopState = ensureShopState(app);
  const pendingPayment = loadPendingPayment();
  shopState.pendingPayment = pendingPayment;

  const hasReturnFlag = typeof window !== "undefined" && new URLSearchParams(window.location.search).has(RETURN_FLAG);
  if (!pendingPayment && !hasReturnFlag) {
    return null;
  }
  if (!pendingPayment?.orderId) {
    return null;
  }

  const orderDetail = await networkClient.queryPayOrder(pendingPayment.orderId);
  if (orderDetail?.order) {
    const nextOrders = [...(shopState.orders || []).filter((item) => item.orderId !== orderDetail.order.orderId)];
    nextOrders.unshift(orderDetail.order);
    shopState.orders = nextOrders;
    shopState.paymentResult = summarizePaymentResult(orderDetail.order, pendingPayment);
    if (shopState.paymentResult?.isTerminal) {
      clearPendingPayment();
      shopState.pendingPayment = null;
    }
  }

  if (hasReturnFlag && typeof window !== "undefined") {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete(RETURN_FLAG);
    window.history.replaceState({}, "", nextUrl.toString());
  }
  return shopState.paymentResult;
}

function mergeLatestOrder(shopState, order) {
  if (!order) return;
  const nextOrders = [...(shopState.orders || []).filter((item) => item.orderId !== order.orderId)];
  nextOrders.unshift(order);
  shopState.orders = nextOrders;
}

export function buildCommercialShopView(app) {
  const shopState = ensureShopState(app);
  ensureShopListeners(app);
  const products = shopState.products?.length ? shopState.products : getFallbackCatalog().products;
  const entitlements = shopState.entitlements || [];
  const orders = shopState.orders || [];

  return products.map((product) => {
    const latestOrder = getLatestOrder(product.productId, orders);
    const owned = productIsDurable(product)
      && (entitlements.some((entitlement) => entitlementMatchesProduct(entitlement, product))
        || latestOrder?.status === "DELIVERED");
    const pending = latestOrder?.status === "CREATED" || latestOrder?.status === "PENDING";
    const delivered = latestOrder?.status === "DELIVERED";
    const canReconcile = pending || latestOrder?.status === "PAID" || latestOrder?.status === "DELIVERING";
    const presentation = getOrderPresentation(latestOrder, owned);
    const latestIssue = latestOrder?.errorMessage || latestOrder?.errorCode || "";
    const currentProvider = providerMeta(shopState.currentProvider);

    let actionLabel = `使用${currentProvider.label}`;
    if (!shopState.online) actionLabel = "离线不可支付";
    else if (shopState.loading && shopState.currentProductId === product.productId) actionLabel = "处理中";
    else if (owned) actionLabel = "已拥有";
    else if (canReconcile) actionLabel = "补发权益";

    return {
      ...product,
      latestOrder,
      owned,
      pending,
      delivered,
      canReconcile,
      statusCode: presentation.statusCode,
      statusText: presentation.statusText,
      statusTone: presentation.statusTone,
      latestIssue,
      providerLabel: currentProvider.label,
      disabled: !shopState.online || (owned && !canReconcile) || (shopState.loading && shopState.currentProductId === product.productId),
      actionLabel,
    };
  });
}

export function setPreferredPaymentProvider(app, provider) {
  const shopState = ensureShopState(app);
  shopState.currentProvider = providerMeta(provider).code;
  app.render();
}

export function dismissPaymentResult(app) {
  const shopState = ensureShopState(app);
  shopState.paymentResult = null;
  app.render();
}

export function continuePendingPayment(app) {
  const shopState = ensureShopState(app);
  const target = shopState.paymentResult || shopState.pendingPayment;
  if (!target?.payUrl) {
    throw new Error("当前没有可继续的支付链接");
  }
  if (typeof window !== "undefined") {
    window.location.assign(target.payUrl);
  }
}

export async function refreshCommercialData(app, { force = false } = {}) {
  const shopState = ensureShopState(app);
  ensureShopListeners(app);
  if (shopState.loading) return;
  if (!force && shopState.initialized && shopState.updatedAt > 0) return;

  shopState.loading = true;
  shopState.error = "";
  shopState.online = isOnline();
  shopState.pendingPayment = loadPendingPayment();
  app.render();

  try {
    if (!shopState.online) {
      shopState.products = getFallbackCatalog().products;
      shopState.initialized = true;
      shopState.updatedAt = Date.now();
      shopState.error = "当前离线，支付入口已禁用，可继续浏览商品与本地玩法。";
      return;
    }

    await networkClient.recoverPayOrders(`shop_recover_${Date.now()}`);
    const [catalog, entitlementsData] = await Promise.all([
      networkClient.fetchShopProducts(),
      networkClient.fetchPlayerEntitlements(),
    ]);

    shopState.products = catalog?.products || getFallbackCatalog().products;
    shopState.entitlements = entitlementsData?.entitlements || [];
    shopState.orders = entitlementsData?.orders || [];
    await syncPendingPaymentResult(app);
    shopState.initialized = true;
    shopState.updatedAt = Date.now();
  } catch (error) {
    shopState.products = shopState.products?.length ? shopState.products : getFallbackCatalog().products;
    shopState.error = error.message || "Shop refresh failed";
    shopState.initialized = true;
  } finally {
    shopState.loading = false;
    app.render();
  }
}

export async function purchaseCommercialProduct(app, productId, provider = "wechat") {
  const shopState = ensureShopState(app);
  ensureShopListeners(app);
  const product = (shopState.products || []).find((item) => item.productId === productId)
    || getFallbackCatalog().products.find((item) => item.productId === productId);
  if (!product) {
    throw new Error("Product not found");
  }
  if (!isOnline()) {
    throw new Error("当前离线，支付入口已禁用");
  }

  const selectedProvider = providerMeta(provider);
  shopState.loading = true;
  shopState.currentProductId = productId;
  shopState.currentAction = "create";
  shopState.error = "";
  app.render();

  try {
    const createResult = await networkClient.createPayOrder({
      productId,
      provider: selectedProvider.apiValue,
      requestId: `shop_${productId}_${Date.now()}`,
      returnUrl: buildReturnUrl(),
    });
    const order = createResult?.order;
    if (!order?.orderId) {
      throw new Error("Order creation failed");
    }

    mergeLatestOrder(shopState, order);
    if (selectedProvider.code === "sandbox") {
      await networkClient.requestWithRetry(getNotifyPath(selectedProvider.code), {
        method: "POST",
        body: {
          orderId: order.orderId,
          transactionId: `${selectedProvider.code}_${order.orderId}`,
          status: "SUCCESS",
          amountCents: order.amountCents,
        },
        retries: 1,
      });

      const [orderDetail, entitlementsData] = await Promise.all([
        networkClient.queryPayOrder(order.orderId),
        networkClient.fetchPlayerEntitlements(),
      ]);
      mergeLatestOrder(shopState, orderDetail?.order || order);
      shopState.entitlements = entitlementsData?.entitlements || shopState.entitlements || [];
      shopState.paymentResult = summarizePaymentResult(orderDetail?.order || order);
      shopState.updatedAt = Date.now();
      return { product, order: orderDetail?.order || order, redirected: false };
    }

    const pendingPayment = savePendingPayment(order, productId);
    shopState.pendingPayment = pendingPayment;
    shopState.paymentResult = summarizePaymentResult(order, pendingPayment);
    shopState.updatedAt = Date.now();

    if (typeof window !== "undefined" && order.payUrl) {
      window.location.assign(order.payUrl);
    }
    return { product, order, redirected: true };
  } catch (error) {
    shopState.error = error.message || "Payment failed";
    throw error;
  } finally {
    shopState.loading = false;
    shopState.currentProductId = "";
    shopState.currentAction = "";
    app.render();
  }
}

export async function reconcileCommercialOrder(app, orderId) {
  const shopState = ensureShopState(app);
  ensureShopListeners(app);
  if (!orderId) {
    throw new Error("Missing order id");
  }
  shopState.loading = true;
  shopState.currentOrderId = orderId;
  shopState.currentAction = "reconcile";
  shopState.error = "";
  app.render();

  try {
    const result = await networkClient.reconcilePayOrder(orderId);
    if (result?.order) {
      mergeLatestOrder(shopState, result.order);
      shopState.paymentResult = summarizePaymentResult(result.order, shopState.pendingPayment);
      if (shopState.paymentResult?.isTerminal) {
        clearPendingPayment();
        shopState.pendingPayment = null;
      }
    }
    await refreshCommercialData(app, { force: true });
    return result;
  } catch (error) {
    shopState.error = error.message || "Reconcile failed";
    throw error;
  } finally {
    shopState.loading = false;
    shopState.currentOrderId = "";
    shopState.currentAction = "";
    app.render();
  }
}
