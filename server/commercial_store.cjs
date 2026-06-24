const { readFileSync } = require("fs");
const { join } = require("path");
const { createInitialCommercialState, createJsonCommercialRepository } = require("./repositories/commercialRepository.cjs");

const ORDER_STATUS = {
  CREATED: "created",
  PENDING: "pending",
  PAID: "paid",
  DELIVERING: "delivering",
  DELIVERED: "delivered",
  CLOSED: "closed",
  REFUNDED: "refunded",
  FAILED: "failed",
};

const RECOVERABLE_ORDER_STATUSES = new Set([
  ORDER_STATUS.CREATED,
  ORDER_STATUS.PENDING,
  ORDER_STATUS.PAID,
  ORDER_STATUS.DELIVERING,
]);

const PROVIDER_PENDING_STATUSES = new Set(["USERPAYING", "PENDING", "PROCESSING"]);
const PROVIDER_CLOSED_STATUSES = new Set(["CLOSED", "CANCEL", "CANCELLED", "CANCELED"]);
const PROVIDER_TIMEOUT_STATUSES = new Set(["TIMEOUT", "EXPIRED"]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function normalizeProviderStatus(status) {
  return String(status || "").trim().toUpperCase();
}

function clearOrderFailure(order) {
  order.error = "";
  order.errorMessage = "";
  order.errorStatus = "";
}

function setOrderFailure(order, code, message, providerStatus = "") {
  order.error = code || "";
  order.errorMessage = message || "";
  order.errorStatus = providerStatus || "";
}

function loadProducts(rootDir) {
  const configPath = join(rootDir, "configs", "products.json");
  const raw = JSON.parse(readFileSync(configPath, "utf8"));
  return {
    ...raw,
    products: (raw.products || []).filter((product) => product.public !== false),
  };
}

class CommercialStore {
  constructor({ dataDir, rootDir, clock = Date.now, repository } = {}) {
    this.dataDir = dataDir;
    this.rootDir = rootDir;
    this.clock = clock;
    this.repository = repository || createJsonCommercialRepository({ dataFile: join(dataDir, "commercial_db.json") });
    this.db = createInitialCommercialState();
  }

  init() {
    this.repository.init?.();
    this.db = { ...createInitialCommercialState(), ...this.repository.load() };
    this.products = loadProducts(this.rootDir);
    this.persist();
  }

  persist() {
    return this.repository.save(this.db);
  }

  listProducts() {
    return clone(this.products);
  }

  getProduct(productId) {
    return this.products.products.find((product) => product.id === productId) || null;
  }

  getOrder(orderId) {
    const order = this.db.orders[orderId];
    return order ? clone(order) : null;
  }

  getDelivery(orderId) {
    const delivery = this.db.deliveries[orderId];
    return delivery ? clone(delivery) : null;
  }

  listOrders({ limit = 100 } = {}) {
    return Object.values(this.db.orders)
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
      .slice(0, limit)
      .map(clone);
  }

  listDeliveries({ limit = 100 } = {}) {
    return Object.values(this.db.deliveries)
      .sort((a, b) => (Number(b.deliveredAt) || 0) - (Number(a.deliveredAt) || 0))
      .slice(0, limit)
      .map(clone);
  }

  listAuditLogs({ limit = 100 } = {}) {
    return [...this.db.auditLogs]
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
      .slice(0, limit)
      .map(clone);
  }

  listAnalyticsEvents({ limit = 100 } = {}) {
    return [...(this.db.analyticsEvents || [])]
      .sort((a, b) => (Number(b.receivedAt) || 0) - (Number(a.receivedAt) || 0))
      .slice(0, limit)
      .map(clone);
  }

  getAnalyticsEventCount() {
    return Array.isArray(this.db.analyticsEvents) ? this.db.analyticsEvents.length : 0;
  }

  listConfigVersions() {
    return Object.values(this.db.configVersions || {})
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
      .map(clone);
  }

  upsertConfigVersion(entry = {}) {
    const configVersion = String(entry.configVersion || entry.version || "").trim();
    if (!configVersion) return null;
    const current = this.db.configVersions[configVersion] || {};
    const next = {
      ...current,
      configVersion,
      manifest: clone(entry.manifest || current.manifest || {}),
      rolloutPercent: Number(entry.rolloutPercent ?? current.rolloutPercent) || 0,
      status: String(entry.status || current.status || "active").trim() || "active",
      createdAt: Number(entry.createdAt || current.createdAt) || this.clock(),
      updatedAt: this.clock(),
    };
    this.db.configVersions[configVersion] = next;
    this.persist();
    return clone(next);
  }

  listOrderEvents(orderId) {
    return this.db.orderEvents
      .filter((event) => event.orderId === orderId)
      .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0))
      .map(clone);
  }

  listPlayerOrders(playerId) {
    return Object.values(this.db.orders)
      .filter((order) => order.playerId === playerId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(clone);
  }

  listRecoverableOrders(playerId) {
    return Object.values(this.db.orders)
      .filter((order) => order.playerId === playerId && RECOVERABLE_ORDER_STATUSES.has(order.status))
      .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0))
      .map(clone);
  }

  getEntitlements(playerId) {
    const entitlements = this.db.entitlements[playerId] || {
      playerId,
      monthlyCardExpireAt: 0,
      lifetimeCard: false,
      battlePassPremium: [],
      growthFunds: [],
      flags: {},
      wallet: {},
      updatedAt: this.clock(),
    };
    return clone(entitlements);
  }

  saveEntitlements(playerId, entitlements) {
    this.db.entitlements[playerId] = { ...entitlements, playerId, updatedAt: this.clock() };
    this.persist();
    return this.getEntitlements(playerId);
  }

  createOrder({ player, productId, provider = "sandbox", requestId = "" }) {
    const product = this.getProduct(productId);
    if (!product) {
      const error = new Error("product not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }

    if (requestId) {
      const duplicate = Object.values(this.db.orders).find(
        (order) => order.playerId === player.playerId && order.requestId === requestId,
      );
      if (duplicate) return { order: clone(duplicate), created: false };
    }

    const now = this.clock();
    const order = {
      orderId: createId("order"),
      playerId: player.playerId,
      deviceId: player.deviceId,
      productId,
      productName: product.name,
      provider,
      providerTradeNo: "",
      requestId,
      status: ORDER_STATUS.CREATED,
      amountCents: product.priceCents,
      currency: this.products.currency || "CNY",
      payUrl: provider === "sandbox" ? `/mock-pay/${provider}/${product.id}` : "",
      createdAt: now,
      updatedAt: now,
      paidAt: 0,
      deliveredAt: 0,
      rewards: product.rewards || {},
      entitlements: product.entitlements || {},
      error: "",
      errorMessage: "",
      errorStatus: "",
    };
    this.db.orders[order.orderId] = order;
    this.recordOrderEvent(order.orderId, "created", { productId, provider });
    this.recordAudit("order.create", player.playerId, { orderId: order.orderId, productId, provider });
    this.persist();
    return { order: clone(order), created: true };
  }

  setOrderCheckoutState({ orderId, provider = "", payUrl = "", providerPayload = null, actorId = "payment.provider" }) {
    const order = this.db.orders[orderId];
    if (!order) {
      const error = new Error("order not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }

    order.provider = provider || order.provider;
    order.payUrl = payUrl || order.payUrl || "";
    order.providerPayload = providerPayload ? clone(providerPayload) : order.providerPayload || null;
    order.updatedAt = this.clock();
    clearOrderFailure(order);
    this.recordOrderEvent(orderId, "checkout_ready", {
      provider: order.provider,
      payUrl: order.payUrl,
    });
    this.recordAudit("order.checkout_ready", actorId, {
      orderId,
      playerId: order.playerId,
      provider: order.provider,
    });
    this.persist();
    return clone(order);
  }

  setOrderCreateFailure({
    orderId,
    provider = "",
    code = "payment_create_failed",
    message = "payment provider create order failed",
    raw = {},
    actorId = "payment.provider",
  }) {
    const order = this.db.orders[orderId];
    if (!order) {
      const error = new Error("order not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }

    order.provider = provider || order.provider;
    order.payUrl = "";
    order.status = ORDER_STATUS.FAILED;
    order.updatedAt = this.clock();
    setOrderFailure(order, code, message);
    this.recordOrderEvent(orderId, "provider_create_failed", {
      provider: order.provider,
      code,
      message,
      raw,
    });
    this.recordAudit("order.provider_create_failed", actorId, {
      orderId,
      playerId: order.playerId,
      provider: order.provider,
      code,
      message,
    });
    this.persist();
    return clone(order);
  }

  recordOrderEvent(orderId, type, data = {}) {
    this.db.orderEvents.push({
      eventId: createId("oe"),
      orderId,
      type,
      data,
      createdAt: this.clock(),
    });
  }

  recordAudit(action, actorId, data = {}) {
    this.db.auditLogs.push({
      auditId: createId("audit"),
      action,
      actorId: actorId || "system",
      data,
      createdAt: this.clock(),
    });
  }

  recordAnalyticsEvents(events = []) {
    const receivedAt = this.clock();
    const stored = [];
    for (const event of events || []) {
      if (!event || typeof event !== "object" || Array.isArray(event)) continue;
      const eventName = String(event.eventName || event.event || "").trim() || "unknown";
      const playerId = String(event.playerId || event.data?.playerId || "").trim();
      const entry = {
        eventId: createId("analytics"),
        playerId,
        eventName,
        data: clone(event.data && typeof event.data === "object" ? {
          ...event.data,
          sessionId: event.sessionId || event.data.sessionId || "",
          clientTs: Number(event.ts) || 0,
        } : {
          ...event,
          clientTs: Number(event.ts) || 0,
        }),
        receivedAt,
      };
      this.db.analyticsEvents.push(entry);
      stored.push(entry);
    }
    if (stored.length > 0) {
      this.persist();
    }
    return stored.map(clone);
  }

  mergeWallet(wallet, rewards = {}) {
    const next = { ...(wallet || {}) };
    for (const [key, rawValue] of Object.entries(rewards || {})) {
      const value = Number(rawValue) || 0;
      if (!value) continue;
      next[key] = (Number(next[key]) || 0) + value;
    }
    return next;
  }

  applyEntitlements(playerId, product, order) {
    const current = this.getEntitlements(playerId);
    const next = { ...current, flags: { ...(current.flags || {}) } };
    const entitlements = product.entitlements || {};
    const now = this.clock();

    if (entitlements.monthlyCardDays) {
      const base = Math.max(now, Number(next.monthlyCardExpireAt) || 0);
      next.monthlyCardExpireAt = base + Number(entitlements.monthlyCardDays) * 24 * 60 * 60 * 1000;
      next.flags.monthlyCard = true;
    }
    if (entitlements.lifetimeCard) {
      next.lifetimeCard = true;
      next.flags.lifetimeCard = true;
    }
    if (entitlements.battlePassPremium) {
      const list = new Set(next.battlePassPremium || []);
      list.add(entitlements.battlePassPremium);
      next.battlePassPremium = [...list];
    }
    if (entitlements.growthFund) {
      const list = new Set(next.growthFunds || []);
      list.add(entitlements.growthFund);
      next.growthFunds = [...list];
    }
    if (entitlements.firstCharge) {
      next.flags.firstCharge = true;
    }

    next.wallet = this.mergeWallet(next.wallet, order.rewards);
    return this.saveEntitlements(playerId, next);
  }

  markPaidAndDeliver({ orderId, providerTradeNo = "", provider = "sandbox", raw = {}, actorId = "payment.notify" }) {
    const order = this.db.orders[orderId];
    if (!order) {
      const error = new Error("order not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }

    if (order.status === ORDER_STATUS.DELIVERED && this.db.deliveries[orderId]) {
      return {
        order: clone(order),
        delivery: clone(this.db.deliveries[orderId]),
        entitlements: this.getEntitlements(order.playerId),
        duplicated: true,
      };
    }

    const product = this.getProduct(order.productId);
    if (!product) {
      order.status = ORDER_STATUS.FAILED;
      setOrderFailure(order, "product_missing", "product configuration missing");
      order.updatedAt = this.clock();
      this.recordOrderEvent(orderId, "failed", {
        reason: "product_missing",
        message: "product configuration missing",
      });
      this.persist();
      const error = new Error("product missing");
      error.code = 50010;
      error.status = 500;
      throw error;
    }

    order.status = ORDER_STATUS.PAID;
    order.provider = provider || order.provider;
    order.providerTradeNo = providerTradeNo || order.providerTradeNo || createId("trade");
    order.paidAt = order.paidAt || this.clock();
    order.updatedAt = this.clock();
    clearOrderFailure(order);
    this.recordOrderEvent(orderId, "paid", { provider, providerTradeNo: order.providerTradeNo, raw });

    order.status = ORDER_STATUS.DELIVERING;
    this.recordOrderEvent(orderId, "delivering", { provider, providerTradeNo: order.providerTradeNo });
    const entitlements = this.applyEntitlements(order.playerId, product, order);
    const delivery = {
      deliveryId: createId("delivery"),
      orderId,
      playerId: order.playerId,
      productId: order.productId,
      rewards: clone(order.rewards),
      entitlements: clone(order.entitlements),
      deliveredAt: this.clock(),
      status: "DELIVERED",
    };
    this.db.deliveries[orderId] = delivery;
    this.db.inventoryChanges.push({
      changeId: createId("inv"),
      playerId: order.playerId,
      source: "payment",
      orderId,
      rewards: clone(order.rewards),
      createdAt: this.clock(),
    });
    order.status = ORDER_STATUS.DELIVERED;
    order.deliveredAt = delivery.deliveredAt;
    order.updatedAt = this.clock();
    this.recordOrderEvent(orderId, "delivered", { deliveryId: delivery.deliveryId });
    this.recordAudit("order.deliver", actorId, { orderId, playerId: order.playerId });
    this.persist();
    return { order: clone(order), delivery: clone(delivery), entitlements, duplicated: false };
  }

  updateOrderPaymentState({
    orderId,
    providerTradeNo = "",
    provider = "sandbox",
    status = "",
    raw = {},
    actorId = "payment.notify",
  }) {
    const order = this.db.orders[orderId];
    if (!order) {
      const error = new Error("order not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }

    const normalizedStatus = normalizeProviderStatus(status);
    if (!normalizedStatus || normalizedStatus === "SUCCESS") {
      return this.markPaidAndDeliver({ orderId, providerTradeNo, provider, raw, actorId });
    }

    if (order.status === ORDER_STATUS.DELIVERED) {
      this.recordOrderEvent(orderId, "notify_ignored", {
        provider,
        providerTradeNo,
        status: normalizedStatus,
        reason: "already_delivered",
      });
      this.persist();
      return {
        order: clone(order),
        delivery: clone(this.db.deliveries[orderId] || null),
        entitlements: this.getEntitlements(order.playerId),
        duplicated: true,
        ignored: true,
      };
    }

    order.provider = provider || order.provider;
    order.providerTradeNo = providerTradeNo || order.providerTradeNo || "";
    order.updatedAt = this.clock();

    let nextStatus = ORDER_STATUS.FAILED;
    let errorCode = "payment_failed";
    let errorMessage = "payment provider reported failure";
    let eventType = "failed";

    if (PROVIDER_PENDING_STATUSES.has(normalizedStatus)) {
      nextStatus = ORDER_STATUS.PENDING;
      errorCode = "";
      errorMessage = "";
      eventType = "pending";
    } else if (PROVIDER_CLOSED_STATUSES.has(normalizedStatus)) {
      nextStatus = ORDER_STATUS.CLOSED;
      errorCode = "payment_cancelled";
      errorMessage = "payment cancelled before completion";
      eventType = "closed";
    } else if (PROVIDER_TIMEOUT_STATUSES.has(normalizedStatus)) {
      nextStatus = ORDER_STATUS.CLOSED;
      errorCode = "payment_timeout";
      errorMessage = "payment timed out before completion";
      eventType = "closed";
    }

    order.status = nextStatus;
    if (errorCode || errorMessage) {
      setOrderFailure(order, errorCode, errorMessage, normalizedStatus);
    } else {
      clearOrderFailure(order);
      order.errorStatus = normalizedStatus;
    }
    this.recordOrderEvent(orderId, eventType, {
      provider,
      providerTradeNo: order.providerTradeNo,
      status: normalizedStatus,
      reason: errorCode,
      message: errorMessage,
      raw,
    });
    this.recordAudit("order.payment_status", actorId, {
      orderId,
      playerId: order.playerId,
      provider,
      providerTradeNo: order.providerTradeNo,
      status: normalizedStatus,
      nextStatus,
      errorCode,
    });
    this.persist();
    return {
      order: clone(order),
      delivery: clone(this.db.deliveries[orderId] || null),
      entitlements: this.getEntitlements(order.playerId),
      duplicated: false,
      ignored: false,
    };
  }

  reconcileOrder({ orderId, actorId = "player" }) {
    const order = this.db.orders[orderId];
    if (!order) {
      const error = new Error("order not found");
      error.code = 40401;
      error.status = 404;
      throw error;
    }
    if (order.status === ORDER_STATUS.DELIVERED) {
      return { order: clone(order), delivery: clone(this.db.deliveries[orderId] || null), reconciled: false };
    }
    this.recordOrderEvent(orderId, "reconcile_requested", {
      actorId,
      currentStatus: order.status,
    });
    return { ...this.markPaidAndDeliver({ orderId, provider: order.provider, actorId: actorId || "reconcile" }), reconciled: true };
  }

  recoverPlayerOrders({ playerId, actorId = "player.auto_recover" }) {
    const recoverableOrders = this.listRecoverableOrders(playerId);
    const recovered = [];
    const failed = [];
    for (const order of recoverableOrders) {
      try {
        this.recordOrderEvent(order.orderId, "recover_requested", {
          actorId,
          currentStatus: order.status,
        });
        const result = this.reconcileOrder({ orderId: order.orderId, actorId });
        recovered.push({
          order: clone(result.order),
          delivery: clone(result.delivery || null),
          reconciled: !!result.reconciled,
        });
      } catch (error) {
        failed.push({
          orderId: order.orderId,
          code: error.code || 50000,
          message: error.message || "recover failed",
        });
      }
    }
    if (recovered.length > 0 || failed.length > 0) {
      this.recordAudit("order.auto_recover", actorId, {
        playerId,
        recoveredOrderIds: recovered.map((item) => item.order?.orderId).filter(Boolean),
        failed,
      });
      this.persist();
    }
    return {
      recovered,
      failed,
      recoveredCount: recovered.filter((item) => item.reconciled).length,
      attemptedCount: recoverableOrders.length,
    };
  }

  recordAdminAction(action, actorId, data = {}) {
    this.recordAudit(action, actorId || "admin", data);
    this.persist();
  }
}

module.exports = {
  CommercialStore,
  ORDER_STATUS,
};
