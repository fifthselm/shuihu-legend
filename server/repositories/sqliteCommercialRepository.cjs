const { existsSync } = require("fs");
const { join } = require("path");
const {
  COMMERCIAL_DB_VERSION,
  createInitialCommercialState,
  createJsonCommercialRepository,
} = require("./commercialRepository.cjs");
const { initializeSqliteDatabase, openSqliteDatabase } = require("./databaseRuntime.cjs");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function parseJson(value, fallback) {
  if (value == null || value === "") return clone(fallback);
  try {
    return JSON.parse(value);
  } catch (_error) {
    return clone(fallback);
  }
}

function objectEntriesSortedByTime(objectMap, field) {
  return Object.values(objectMap || {}).sort((left, right) => (Number(left?.[field]) || 0) - (Number(right?.[field]) || 0));
}

class SqliteCommercialRepository {
  constructor({ databasePath, schemaPath, legacyDataFile }) {
    this.databasePath = databasePath;
    this.schemaPath = schemaPath;
    this.legacyDataFile = legacyDataFile;
  }

  init() {
    initializeSqliteDatabase({ databasePath: this.databasePath, schemaPath: this.schemaPath });
    this.applyCompatibilityMigrations();
    this.seedFromLegacyFileIfNeeded();
  }

  applyCompatibilityMigrations() {
    const db = openSqliteDatabase(this.databasePath);
    try {
      const orderColumns = db.prepare("PRAGMA table_info(orders)").all();
      const hasPayload = orderColumns.some((column) => column.name === "payload");
      if (!hasPayload) {
        db.exec("ALTER TABLE orders ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
      }
    } finally {
      db.close();
    }
  }

  seedFromLegacyFileIfNeeded() {
    if (!this.legacyDataFile || !existsSync(this.legacyDataFile)) return;
    const db = openSqliteDatabase(this.databasePath);
    try {
      const row = db.prepare("SELECT COUNT(*) AS count FROM orders").get();
      if (Number(row?.count) > 0) return;
    } finally {
      db.close();
    }
    const legacyRepository = createJsonCommercialRepository({ dataFile: this.legacyDataFile });
    const legacyState = legacyRepository.load();
    if (Object.keys(legacyState.orders || {}).length === 0) return;
    this.save(legacyState);
  }

  load() {
    const db = openSqliteDatabase(this.databasePath);
    try {
      const state = createInitialCommercialState();

      const orders = db.prepare(`
        SELECT order_id, player_id, product_id, provider, provider_trade_no, status, amount_cents, currency, request_id, payload, paid_at, delivered_at, created_at, updated_at
        FROM orders
      `).all();
      for (const row of orders) {
        const payload = parseJson(row.payload, {});
        state.orders[row.order_id] = {
          ...payload,
          orderId: row.order_id,
          playerId: row.player_id,
          productId: row.product_id,
          provider: row.provider,
          providerTradeNo: row.provider_trade_no || "",
          status: row.status,
          amountCents: Number(row.amount_cents) || 0,
          currency: row.currency || "CNY",
          requestId: row.request_id || "",
          paidAt: Number(row.paid_at) || 0,
          deliveredAt: Number(row.delivered_at) || 0,
          createdAt: Number(row.created_at) || 0,
          updatedAt: Number(row.updated_at) || 0,
        };
      }

      const orderEvents = db.prepare(`
        SELECT event_id, order_id, event_type, event_data, created_at
        FROM order_events
        ORDER BY created_at ASC, event_id ASC
      `).all();
      state.orderEvents = orderEvents.map((row) => ({
        eventId: row.event_id,
        orderId: row.order_id,
        type: row.event_type,
        data: parseJson(row.event_data, {}),
        createdAt: Number(row.created_at) || 0,
      }));

      const deliveries = db.prepare(`
        SELECT delivery_id, order_id, player_id, product_id, rewards, entitlements, status, delivered_at
        FROM deliveries
      `).all();
      for (const row of deliveries) {
        state.deliveries[row.order_id] = {
          deliveryId: row.delivery_id,
          orderId: row.order_id,
          playerId: row.player_id,
          productId: row.product_id,
          rewards: parseJson(row.rewards, {}),
          entitlements: parseJson(row.entitlements, {}),
          status: row.status || "DELIVERED",
          deliveredAt: Number(row.delivered_at) || 0,
        };
      }

      const entitlementRows = db.prepare(`
        SELECT player_id, entitlements, updated_at
        FROM player_entitlements
      `).all();
      for (const row of entitlementRows) {
        state.entitlements[row.player_id] = {
          ...parseJson(row.entitlements, {}),
          playerId: row.player_id,
          updatedAt: Number(row.updated_at) || 0,
        };
      }

      state.inventoryChanges = db.prepare(`
        SELECT change_id, player_id, source, order_id, rewards, created_at
        FROM inventory_changes
        ORDER BY created_at ASC, change_id ASC
      `).all().map((row) => ({
        changeId: row.change_id,
        playerId: row.player_id,
        source: row.source,
        orderId: row.order_id || "",
        rewards: parseJson(row.rewards, {}),
        createdAt: Number(row.created_at) || 0,
      }));

      state.auditLogs = db.prepare(`
        SELECT audit_id, actor_id, action, data, created_at
        FROM audit_logs
        ORDER BY created_at ASC, audit_id ASC
      `).all().map((row) => ({
        auditId: row.audit_id,
        actorId: row.actor_id,
        action: row.action,
        data: parseJson(row.data, {}),
        createdAt: Number(row.created_at) || 0,
      }));

      state.analyticsEvents = db.prepare(`
        SELECT event_id, player_id, event_name, event_data, received_at
        FROM analytics_events
        ORDER BY received_at ASC, event_id ASC
      `).all().map((row) => ({
        eventId: row.event_id,
        playerId: row.player_id || "",
        eventName: row.event_name,
        data: parseJson(row.event_data, {}),
        receivedAt: Number(row.received_at) || 0,
      }));

      const configRows = db.prepare(`
        SELECT config_version, manifest, rollout_percent, status, created_at
        FROM config_versions
      `).all();
      for (const row of configRows) {
        state.configVersions[row.config_version] = {
          configVersion: row.config_version,
          manifest: parseJson(row.manifest, {}),
          rolloutPercent: Number(row.rollout_percent) || 0,
          status: row.status || "",
          createdAt: Number(row.created_at) || 0,
        };
      }

      return state;
    } finally {
      db.close();
    }
  }

  save(state) {
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");

      db.exec("DELETE FROM order_events;");
      db.exec("DELETE FROM deliveries;");
      db.exec("DELETE FROM inventory_changes;");
      db.exec("DELETE FROM player_entitlements;");
      db.exec("DELETE FROM analytics_events;");
      db.exec("DELETE FROM audit_logs;");
      db.exec("DELETE FROM config_versions;");
      db.exec("DELETE FROM orders;");

      const insertOrder = db.prepare(`
        INSERT INTO orders
        (order_id, player_id, product_id, provider, provider_trade_no, status, amount_cents, currency, request_id, payload, paid_at, delivered_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const order of objectEntriesSortedByTime(state.orders, "createdAt")) {
        insertOrder.run(
          order.orderId,
          order.playerId,
          order.productId,
          order.provider,
          order.providerTradeNo || "",
          order.status,
          Number(order.amountCents) || 0,
          order.currency || "CNY",
          order.requestId || "",
          JSON.stringify(order),
          Number(order.paidAt) || 0,
          Number(order.deliveredAt) || 0,
          Number(order.createdAt) || 0,
          Number(order.updatedAt) || 0,
        );
      }

      const insertOrderEvent = db.prepare(`
        INSERT INTO order_events
        (event_id, order_id, event_type, event_data, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const event of state.orderEvents || []) {
        insertOrderEvent.run(
          event.eventId,
          event.orderId,
          event.type || "",
          JSON.stringify(event.data || {}),
          Number(event.createdAt) || 0,
        );
      }

      const insertDelivery = db.prepare(`
        INSERT INTO deliveries
        (delivery_id, order_id, player_id, product_id, rewards, entitlements, status, delivered_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const delivery of objectEntriesSortedByTime(state.deliveries, "deliveredAt")) {
        insertDelivery.run(
          delivery.deliveryId,
          delivery.orderId,
          delivery.playerId,
          delivery.productId,
          JSON.stringify(delivery.rewards || {}),
          JSON.stringify(delivery.entitlements || {}),
          delivery.status || "DELIVERED",
          Number(delivery.deliveredAt) || 0,
        );
      }

      const insertEntitlement = db.prepare(`
        INSERT INTO player_entitlements
        (player_id, entitlements, updated_at)
        VALUES (?, ?, ?)
      `);
      for (const entitlement of Object.values(state.entitlements || {})) {
        insertEntitlement.run(
          entitlement.playerId,
          JSON.stringify(entitlement),
          Number(entitlement.updatedAt) || 0,
        );
      }

      const insertInventoryChange = db.prepare(`
        INSERT INTO inventory_changes
        (change_id, player_id, source, order_id, rewards, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const change of state.inventoryChanges || []) {
        insertInventoryChange.run(
          change.changeId,
          change.playerId,
          change.source || "",
          change.orderId || "",
          JSON.stringify(change.rewards || {}),
          Number(change.createdAt) || 0,
        );
      }

      const insertAudit = db.prepare(`
        INSERT INTO audit_logs
        (audit_id, actor_id, action, data, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const audit of state.auditLogs || []) {
        insertAudit.run(
          audit.auditId,
          audit.actorId || "system",
          audit.action || "",
          JSON.stringify(audit.data || {}),
          Number(audit.createdAt) || 0,
        );
      }

      const insertAnalytics = db.prepare(`
        INSERT INTO analytics_events
        (event_id, player_id, event_name, event_data, received_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const event of state.analyticsEvents || []) {
        insertAnalytics.run(
          event.eventId,
          event.playerId || "",
          event.eventName || "",
          JSON.stringify(event.data || {}),
          Number(event.receivedAt) || 0,
        );
      }

      const insertConfig = db.prepare(`
        INSERT INTO config_versions
        (config_version, manifest, rollout_percent, status, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const config of Object.values(state.configVersions || {})) {
        const manifest = config.manifest || config.payload || {};
        insertConfig.run(
          config.configVersion || config.version || "",
          JSON.stringify(manifest),
          Number(config.rolloutPercent) || 0,
          config.status || "",
          Number(config.createdAt) || 0,
        );
      }

      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try {
        db.exec("ROLLBACK;");
      } catch (_rollbackError) {
        // Ignore rollback failure after an earlier error.
      }
      console.error("[sqliteCommercialRepository] save failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }
}

function createSqliteCommercialRepository({ dataDir, databasePath, schemaPath }) {
  return new SqliteCommercialRepository({
    databasePath,
    schemaPath,
    legacyDataFile: join(dataDir, "commercial_db.json"),
  });
}

module.exports = {
  SqliteCommercialRepository,
  createSqliteCommercialRepository,
};
