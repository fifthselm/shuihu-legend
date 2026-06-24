const {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} = require("fs");
const { createHash } = require("crypto");
const { dirname, join, resolve } = require("path");

const DEFAULT_SQLITE_FILENAME = "public_beta.sqlite";
const CORE_TABLES = [
  "players",
  "auth_sessions",
  "saves",
  "save_history",
  "orders",
  "order_events",
  "deliveries",
  "player_entitlements",
  "inventory_changes",
  "leaderboards",
  "analytics_events",
  "audit_logs",
  "config_versions",
  "mail",
  "guilds",
  "friends",
  "runtime_state",
  "player_profiles",
  "friend_gifts",
  "chat_messages",
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function hashValue(value) {
  return createHash("sha256").update(String(value || "")).digest("hex");
}

function stableId(prefix, ...parts) {
  const hash = createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
  return `${prefix}_${hash}`;
}

function numberValue(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function stringValue(value, fallback = "") {
  if (value == null) return fallback;
  return String(value);
}

function jsonValue(value, fallback = null) {
  return JSON.stringify(value == null ? fallback : value);
}

function arrayValue(value) {
  return Array.isArray(value) ? value : [];
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function resolveDatabaseConfig({ dataDir, env = process.env } = {}) {
  const nodeEnv = String(env.NODE_ENV || "development").toLowerCase();
  const rawUrl = String(env.DATABASE_URL || "").trim();
  if (rawUrl) return parseDatabaseUrl(rawUrl, dataDir);

  if (nodeEnv === "production") {
    return {
      dialect: "postgresql",
      databaseUrl: "",
      ready: false,
      reason: "DATABASE_URL is required in production; expected a postgresql:// URL.",
    };
  }

  return {
    dialect: "sqlite",
    databaseUrl: `sqlite:${join(dataDir, DEFAULT_SQLITE_FILENAME)}`,
    databasePath: join(dataDir, DEFAULT_SQLITE_FILENAME),
    ready: true,
  };
}

function parseDatabaseUrl(rawUrl, dataDir) {
  if (/^postgres(ql)?:\/\//i.test(rawUrl)) {
    return {
      dialect: "postgresql",
      databaseUrl: rawUrl,
      ready: true,
    };
  }

  if (/^sqlite:\/\//i.test(rawUrl)) {
    const withoutScheme = rawUrl.replace(/^sqlite:\/\//i, "");
    const databasePath = resolve(withoutScheme || join(dataDir, DEFAULT_SQLITE_FILENAME));
    return {
      dialect: "sqlite",
      databaseUrl: rawUrl,
      databasePath,
      ready: true,
    };
  }

  if (/^sqlite:/i.test(rawUrl)) {
    const withoutScheme = rawUrl.replace(/^sqlite:/i, "");
    const databasePath = resolve(withoutScheme || join(dataDir, DEFAULT_SQLITE_FILENAME));
    return {
      dialect: "sqlite",
      databaseUrl: rawUrl,
      databasePath,
      ready: true,
    };
  }

  const databasePath = resolve(rawUrl || join(dataDir, DEFAULT_SQLITE_FILENAME));
  return {
    dialect: "sqlite",
    databaseUrl: `sqlite:${databasePath}`,
    databasePath,
    ready: true,
  };
}

function loadSqlite() {
  try {
    return require("node:sqlite");
  } catch (error) {
    const next = new Error(`node:sqlite is required for local SQLite migrations: ${error.message}`);
    next.cause = error;
    throw next;
  }
}

function openSqliteDatabase(databasePath) {
  mkdirSync(dirname(databasePath), { recursive: true });
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  return db;
}

function ensureSqliteColumn(db, tableName, columnName, alterSql) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!columns.some((column) => column.name === columnName)) {
    db.exec(alterSql);
  }
}

function initializeSqliteDatabase({ databasePath, schemaPath }) {
  const schema = readFileSync(schemaPath, "utf8");
  const db = openSqliteDatabase(databasePath);
  try {
    db.exec(schema);
  } finally {
    db.close();
  }
}

function collectOrderEvents(value) {
  if (Array.isArray(value)) return value;
  const events = [];
  for (const item of Object.values(objectValue(value))) {
    if (Array.isArray(item)) events.push(...item);
    else if (item && typeof item === "object") events.push(item);
  }
  return events;
}

function getPlayerIdForDevice(deviceToPlayer, deviceId) {
  if (!deviceId) return "";
  return deviceToPlayer.get(deviceId) || `device:${deviceId}`;
}

function ensureDevicePlayer(insertPlayer, deviceToPlayer, deviceId, now) {
  if (!deviceId || deviceToPlayer.has(deviceId)) return getPlayerIdForDevice(deviceToPlayer, deviceId);
  const playerId = `device:${deviceId}`;
  deviceToPlayer.set(deviceId, playerId);
  insertPlayer.run(
    playerId,
    "",
    deviceId,
    "",
    jsonValue({
      playerId,
      guestId: "",
      deviceId,
      token: "",
      riskState: "normal",
      riskCount: 0,
      riskFlags: [],
      snapshots: [],
      lastSeen: now,
      serverSaveVersion: 0,
    }, {}),
    "normal",
    now,
    now,
  );
  return playerId;
}

function migrateSnapshotToSqlite({ databasePath, schemaPath, snapshot, runId, source = "json", startedAt = Date.now() }) {
  const db = openSqliteDatabase(databasePath);
  const safeRunId = runId || stableId("migration", source, startedAt);
  const data = clone(snapshot || {});
  const deviceToPlayer = new Map();

  try {
    db.exec(readFileSync(schemaPath, "utf8"));
    ensureSqliteColumn(db, "players", "payload", "ALTER TABLE players ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
    ensureSqliteColumn(db, "orders", "payload", "ALTER TABLE orders ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
    ensureSqliteColumn(db, "leaderboards", "payload", "ALTER TABLE leaderboards ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
    db.exec("BEGIN IMMEDIATE;");

    const insertPlayer = db.prepare(`
      INSERT OR REPLACE INTO players
      (player_id, guest_id, device_id, token_hash, payload, risk_state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSession = db.prepare(`
      INSERT OR REPLACE INTO auth_sessions
      (session_id, player_id, token_hash, device_id, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertSave = db.prepare(`
      INSERT OR REPLACE INTO saves
      (player_id, device_id, server_save_version, latest_snapshot, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertSaveHistory = db.prepare(`
      INSERT OR REPLACE INTO save_history
      (save_history_id, player_id, save_version, snapshot, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertOrder = db.prepare(`
      INSERT OR REPLACE INTO orders
      (order_id, player_id, product_id, provider, provider_trade_no, status, amount_cents, currency, request_id, payload, paid_at, delivered_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderEvent = db.prepare(`
      INSERT OR REPLACE INTO order_events
      (event_id, order_id, event_type, event_data, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertDelivery = db.prepare(`
      INSERT OR REPLACE INTO deliveries
      (delivery_id, order_id, player_id, product_id, rewards, entitlements, status, delivered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEntitlements = db.prepare(`
      INSERT OR REPLACE INTO player_entitlements
      (player_id, entitlements, updated_at)
      VALUES (?, ?, ?)
    `);
    const insertInventoryChange = db.prepare(`
      INSERT OR REPLACE INTO inventory_changes
      (change_id, player_id, source, order_id, rewards, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertLeaderboard = db.prepare(`
      INSERT OR REPLACE INTO leaderboards
      (leaderboard_id, player_id, score, proof, payload, risk_state, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAnalytics = db.prepare(`
      INSERT OR REPLACE INTO analytics_events
      (event_id, player_id, event_name, event_data, received_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertAudit = db.prepare(`
      INSERT OR REPLACE INTO audit_logs
      (audit_id, actor_id, action, data, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertConfig = db.prepare(`
      INSERT OR REPLACE INTO config_versions
      (config_version, manifest, rollout_percent, status, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertMail = db.prepare(`
      INSERT OR REPLACE INTO mail
      (mail_id, player_id, device_id, type, title, content, attachments, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertGuild = db.prepare(`
      INSERT OR REPLACE INTO guilds
      (guild_id, guild_name, guild_data, level, funds, member_count, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFriend = db.prepare(`
      INSERT OR REPLACE INTO friends
      (device_id, friend_device_id, friend_data, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertChat = db.prepare(`
      INSERT OR REPLACE INTO chat_messages
      (message_id, channel_type, channel_id, player_id, device_id, player_name, message, payload, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertRuntimeState = db.prepare(`
      INSERT OR REPLACE INTO runtime_state
      (state_key, payload, updated_at)
      VALUES (?, ?, ?)
    `);
    const insertPlayerProfile = db.prepare(`
      INSERT OR REPLACE INTO player_profiles
      (device_id, player_name, level, power, profile_data, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertFriendGift = db.prepare(`
      INSERT OR REPLACE INTO friend_gifts
      (gift_key, gifted_on, updated_at)
      VALUES (?, ?, ?)
    `);
    const insertRun = db.prepare(`
      INSERT OR REPLACE INTO migration_runs
      (run_id, source, source_summary, started_at, finished_at, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const player of arrayValue(data.players)) {
      const playerId = stringValue(player.playerId || player.id);
      if (!playerId) continue;
      const deviceId = stringValue(player.deviceId);
      if (deviceId) deviceToPlayer.set(deviceId, playerId);
      const updatedAt = numberValue(player.lastSeen || player.updatedAt || player.createdAt, startedAt);
      insertPlayer.run(
        playerId,
        stringValue(player.guestId),
        deviceId,
        stringValue(player.token),
        jsonValue(player, {}),
        stringValue(player.riskState, "normal"),
        numberValue(player.createdAt, updatedAt),
        updatedAt,
      );
      if (player.token) {
        insertSession.run(
          stableId("session", playerId, player.token),
          playerId,
          stringValue(player.token),
          deviceId,
          null,
          updatedAt,
        );
      }
      if (player.latestSnapshot) {
        insertSave.run(
          playerId,
          deviceId,
          numberValue(player.serverSaveVersion || player.latestSnapshot.saveVersion),
          jsonValue(player.latestSnapshot, {}),
          numberValue(player.latestSnapshot.savedAt || player.latestSnapshot.clientSaveTime, updatedAt),
        );
      }
    }

    for (const save of arrayValue(data.saves)) {
      const deviceId = stringValue(save.deviceId);
      if (!deviceId) continue;
      const playerId = ensureDevicePlayer(insertPlayer, deviceToPlayer, deviceId, startedAt);
      insertSave.run(
        playerId,
        deviceId,
        numberValue(save.version),
        jsonValue(save.state, null),
        numberValue(save.timestamp, startedAt),
      );
    }

    for (const [deviceId, historyValue] of Object.entries(objectValue(data.saveHistory))) {
      const playerId = ensureDevicePlayer(insertPlayer, deviceToPlayer, deviceId, startedAt);
      const entries = Array.isArray(historyValue) ? historyValue : [historyValue];
      entries.forEach((entry, index) => {
        if (!entry || typeof entry !== "object") return;
        const createdAt = numberValue(entry.createdAt || entry.timestamp || entry.serverTime, startedAt);
        const version = numberValue(entry.saveVersion || entry.version || index + 1);
        insertSaveHistory.run(
          stableId("save_history", deviceId, version, createdAt, index),
          playerId,
          version,
          jsonValue(entry.snapshot || entry.state || entry, {}),
          createdAt,
        );
      });
    }

    const commercial = objectValue(data.commercial);
    for (const order of Object.values(objectValue(commercial.orders))) {
      if (!order || !order.orderId) continue;
      insertOrder.run(
        stringValue(order.orderId),
        stringValue(order.playerId),
        stringValue(order.productId),
        stringValue(order.provider, "sandbox"),
        stringValue(order.providerTradeNo || order.providerTransactionId),
        stringValue(order.status, "created"),
        numberValue(order.amountCents),
        stringValue(order.currency, "CNY"),
        stringValue(order.requestId),
        jsonValue(order, {}),
        numberValue(order.paidAt),
        numberValue(order.deliveredAt),
        numberValue(order.createdAt, startedAt),
        numberValue(order.updatedAt || order.createdAt, startedAt),
      );
    }

    collectOrderEvents(commercial.orderEvents).forEach((event, index) => {
      if (!event || !event.orderId) return;
      const eventId = stringValue(event.eventId) || stableId("order_event", event.orderId, index, event.createdAt);
      insertOrderEvent.run(
        eventId,
        stringValue(event.orderId),
        stringValue(event.type || event.eventType, "event"),
        jsonValue(event.data || event.payload || event, {}),
        numberValue(event.createdAt, startedAt),
      );
    });

    for (const [key, delivery] of Object.entries(objectValue(commercial.deliveries))) {
      if (!delivery || typeof delivery !== "object") continue;
      const orderId = stringValue(delivery.orderId || key);
      if (!orderId) continue;
      insertDelivery.run(
        stringValue(delivery.deliveryId || delivery.shipmentId) || stableId("delivery", orderId),
        orderId,
        stringValue(delivery.playerId),
        stringValue(delivery.productId),
        jsonValue(delivery.rewards, {}),
        jsonValue(delivery.entitlements || delivery.deliverables, {}),
        stringValue(delivery.status, "DELIVERED"),
        numberValue(delivery.deliveredAt, startedAt),
      );
    }

    for (const [playerId, entitlements] of Object.entries(objectValue(commercial.entitlements))) {
      insertEntitlements.run(
        stringValue(playerId),
        jsonValue(entitlements, {}),
        numberValue(entitlements && entitlements.updatedAt, startedAt),
      );
    }

    arrayValue(commercial.inventoryChanges).forEach((change, index) => {
      if (!change || typeof change !== "object") return;
      insertInventoryChange.run(
        stringValue(change.changeId) || stableId("inventory", change.playerId, change.orderId, index),
        stringValue(change.playerId),
        stringValue(change.source, "migration"),
        stringValue(change.orderId),
        jsonValue(change.rewards, {}),
        numberValue(change.createdAt, startedAt),
      );
    });

    for (const board of arrayValue(data.leaderboards)) {
      const leaderboardId = stringValue(board.leaderboardId);
      if (!leaderboardId) continue;
      arrayValue(board.entries).forEach((entry) => {
        if (!entry || !entry.playerId) return;
        insertLeaderboard.run(
          leaderboardId,
          stringValue(entry.playerId),
          numberValue(entry.score),
          jsonValue(entry.proof, {}),
          jsonValue(entry, {}),
          stringValue(entry.riskState, "normal"),
          numberValue(entry.submittedAt, startedAt),
        );
      });
    }

    arrayValue(commercial.analyticsEvents).forEach((event, index) => {
      if (!event || typeof event !== "object") return;
      insertAnalytics.run(
        stringValue(event.eventId) || stableId("analytics", event.playerId, event.eventName, index),
        stringValue(event.playerId),
        stringValue(event.eventName || event.name, "event"),
        jsonValue(event.data || event.eventData || event, {}),
        numberValue(event.receivedAt || event.createdAt, startedAt),
      );
    });

    arrayValue(commercial.auditLogs).forEach((audit, index) => {
      if (!audit || typeof audit !== "object") return;
      insertAudit.run(
        stringValue(audit.auditId) || stableId("audit", audit.actorId, audit.action, index, audit.createdAt),
        stringValue(audit.actorId || audit.actor || "system"),
        stringValue(audit.action, "unknown"),
        jsonValue(audit.data || audit.payload || audit, {}),
        numberValue(audit.createdAt, startedAt),
      );
    });

    insertConfig.run(
      "json_import_current",
      jsonValue({
        generatedAt: data.generatedAt || startedAt,
        summary: data.summary || {},
        files: data.source?.files || [],
      }, {}),
      100,
      "imported",
      numberValue(data.generatedAt, startedAt),
    );

    for (const mailbox of arrayValue(data.mail)) {
      const deviceId = stringValue(mailbox.deviceId);
      if (!deviceId) continue;
      const playerId = getPlayerIdForDevice(deviceToPlayer, deviceId);
      arrayValue(mailbox.mails).forEach((mail, index) => {
        if (!mail || typeof mail !== "object") return;
        const createdAt = numberValue(mail.createdAt, startedAt);
        insertMail.run(
          stringValue(mail.id || mail.mailId) || stableId("mail", deviceId, createdAt, index),
          playerId,
          deviceId,
          stringValue(mail.type, "notification"),
          stringValue(mail.title),
          stringValue(mail.content),
          jsonValue(mail.attachments, []),
          stringValue(mail.status, "unread"),
          createdAt,
          numberValue(mail.updatedAt || mail.claimedAt, createdAt),
        );
      });
    }

    for (const guild of arrayValue(data.guilds)) {
      const guildName = stringValue(guild.guildName || guild.name);
      if (!guildName) continue;
      insertGuild.run(
        stableId("guild", guildName),
        guildName,
        jsonValue(guild, {}),
        numberValue(guild.level, 1),
        numberValue(guild.funds),
        numberValue(guild.memberCount || guild.members?.length),
        numberValue(guild.updatedAt, startedAt),
      );
    }

    for (const row of arrayValue(data.friends)) {
      const deviceId = stringValue(row.deviceId);
      if (!deviceId) continue;
      arrayValue(row.friends).forEach((friend) => {
        const friendDeviceId = stringValue(friend.friendId || friend.deviceId);
        if (!friendDeviceId) return;
        const createdAt = numberValue(friend.addedAt || friend.createdAt, startedAt);
        insertFriend.run(
          deviceId,
          friendDeviceId,
          jsonValue(friend, {}),
          createdAt,
          numberValue(friend.updatedAt, createdAt),
        );
      });
    }

    insertRuntimeState.run(
      "worldBoss",
      jsonValue(data.worldBoss, {
        hp: 0,
        maxHp: 0,
        bossId: "",
        damage: {},
        session: 0,
      }),
      startedAt,
    );
    insertRuntimeState.run(
      "guildWar",
      jsonValue(data.guildWar, {
        seasons: {},
        global: { dailyAttacks: {} },
      }),
      startedAt,
    );

    for (const [deviceId, profile] of Object.entries(objectValue(data.playerProfiles))) {
      const updatedAt = numberValue(profile?.updatedAt || profile?.lastSeen, startedAt);
      insertPlayerProfile.run(
        stringValue(deviceId),
        stringValue(profile?.playerName),
        numberValue(profile?.level, 1),
        numberValue(profile?.power),
        jsonValue(profile, {}),
        updatedAt,
      );
    }

    for (const [giftKey, giftedOn] of Object.entries(objectValue(data.friendGifts))) {
      insertFriendGift.run(
        stringValue(giftKey),
        stringValue(giftedOn),
        startedAt,
      );
    }

    const social = objectValue(data.social);
    arrayValue(social.worldMessages).forEach((message, index) => {
      if (!message || typeof message !== "object") return;
      const createdAt = numberValue(message.time || message.createdAt, startedAt);
      insertChat.run(
        stableId("chat", "world", index, createdAt, message.msg || message.message),
        "world",
        "world",
        stringValue(message.playerId),
        stringValue(message.deviceId),
        stringValue(message.playerName),
        stringValue(message.msg || message.message),
        jsonValue(message, {}),
        createdAt,
      );
    });
    for (const [guildName, messages] of Object.entries(objectValue(social.guildMessages))) {
      arrayValue(messages).forEach((message, index) => {
        if (!message || typeof message !== "object") return;
        const createdAt = numberValue(message.time || message.createdAt, startedAt);
        insertChat.run(
          stableId("chat", "guild", guildName, index, createdAt, message.msg || message.message),
          "guild",
          stringValue(guildName),
          stringValue(message.playerId),
          stringValue(message.deviceId),
          stringValue(message.playerName),
          stringValue(message.msg || message.message),
          jsonValue(message, {}),
          createdAt,
        );
      });
    }

    const finishedAt = Date.now();
    insertRun.run(
      safeRunId,
      source,
      jsonValue(data.summary || {}, {}),
      startedAt,
      finishedAt,
      "applied",
    );

    db.exec("COMMIT;");
    const tableCounts = getSqliteTableCounts(db, [...CORE_TABLES, "migration_runs"]);
    return {
      runId: safeRunId,
      databasePath,
      tableCounts,
      summary: data.summary || {},
    };
  } catch (error) {
    try {
      db.exec("ROLLBACK;");
    } catch (_rollbackError) {
      // Ignore rollback failure after an earlier open/exec error.
    }
    throw error;
  } finally {
    db.close();
  }
}

function getSqliteTableCounts(db, tables = CORE_TABLES) {
  const counts = {};
  for (const table of tables) {
    try {
      const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get();
      counts[table] = numberValue(row?.count);
    } catch (_error) {
      counts[table] = null;
    }
  }
  return counts;
}

function createDatabaseBackup({ databasePath, backupDir, runId }) {
  mkdirSync(backupDir, { recursive: true });
  const hadDatabase = existsSync(databasePath);
  const backupPath = join(backupDir, `${runId}.sqlite.bak`);
  if (hadDatabase) copyFileSync(databasePath, backupPath);
  return { hadDatabase, backupPath: hadDatabase ? backupPath : "" };
}

function restoreDatabaseBackup({ databasePath, backupPath, hadDatabase }) {
  mkdirSync(dirname(databasePath), { recursive: true });
  if (hadDatabase) {
    if (!backupPath || !existsSync(backupPath)) {
      throw new Error(`backup file not found: ${backupPath}`);
    }
    copyFileSync(backupPath, databasePath);
    return { restored: true, removedDatabase: false };
  }
  if (existsSync(databasePath)) unlinkSync(databasePath);
  return { restored: true, removedDatabase: true };
}

function writeMigrationManifest({ manifestPath, manifest }) {
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
}

function findLatestMigrationManifest(backupDir) {
  if (!existsSync(backupDir)) return "";
  const files = readdirSync(backupDir)
    .filter((file) => /^migration_.+\.json$/.test(file))
    .map((file) => join(backupDir, file))
    .sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs);
  return files[0] || "";
}

module.exports = {
  CORE_TABLES,
  DEFAULT_SQLITE_FILENAME,
  createDatabaseBackup,
  findLatestMigrationManifest,
  getSqliteTableCounts,
  initializeSqliteDatabase,
  migrateSnapshotToSqlite,
  openSqliteDatabase,
  resolveDatabaseConfig,
  restoreDatabaseBackup,
  stableId,
  writeMigrationManifest,
};
