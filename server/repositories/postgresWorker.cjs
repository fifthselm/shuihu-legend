const { readFileSync } = require("fs");
const { Client } = require("pg");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function parseJson(value, fallback) {
  if (value == null || value === "") return clone(fallback);
  try {
    return typeof value === "string" ? JSON.parse(value) : value;
  } catch (_error) {
    return clone(fallback);
  }
}

function numberValue(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function arrayValue(value) {
  return Array.isArray(value) ? value : [];
}

async function withClient(databaseUrl, fn) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function initializeSchema(client, schemaPath) {
  const schema = readFileSync(schemaPath, "utf8");
  await client.query(schema);
}

function createInitialCommercialState() {
  return {
    version: 1,
    orders: {},
    orderEvents: [],
    deliveries: {},
    entitlements: {},
    inventoryChanges: [],
    auditLogs: [],
    analyticsEvents: [],
    configVersions: {},
  };
}

async function commercialLoad(client) {
  const state = createInitialCommercialState();

  const orders = await client.query(`
    SELECT order_id, player_id, product_id, provider, provider_trade_no, status, amount_cents, currency, request_id, payload, paid_at, delivered_at, created_at, updated_at
    FROM orders
  `);
  for (const row of orders.rows) {
    const payload = parseJson(row.payload, {});
    state.orders[row.order_id] = {
      ...payload,
      orderId: row.order_id,
      playerId: row.player_id,
      productId: row.product_id,
      provider: row.provider,
      providerTradeNo: row.provider_trade_no || "",
      status: row.status,
      amountCents: numberValue(row.amount_cents),
      currency: row.currency || "CNY",
      requestId: row.request_id || "",
      paidAt: numberValue(row.paid_at),
      deliveredAt: numberValue(row.delivered_at),
      createdAt: numberValue(row.created_at),
      updatedAt: numberValue(row.updated_at),
    };
  }

  const orderEvents = await client.query(`
    SELECT event_id, order_id, event_type, event_data, created_at
    FROM order_events
    ORDER BY created_at ASC, event_id ASC
  `);
  state.orderEvents = orderEvents.rows.map((row) => ({
    eventId: row.event_id,
    orderId: row.order_id,
    type: row.event_type,
    data: parseJson(row.event_data, {}),
    createdAt: numberValue(row.created_at),
  }));

  const deliveries = await client.query(`
    SELECT delivery_id, order_id, player_id, product_id, rewards, entitlements, status, delivered_at
    FROM deliveries
  `);
  for (const row of deliveries.rows) {
    state.deliveries[row.order_id] = {
      deliveryId: row.delivery_id,
      orderId: row.order_id,
      playerId: row.player_id,
      productId: row.product_id,
      rewards: parseJson(row.rewards, {}),
      entitlements: parseJson(row.entitlements, {}),
      status: row.status || "DELIVERED",
      deliveredAt: numberValue(row.delivered_at),
    };
  }

  const entitlementRows = await client.query(`
    SELECT player_id, entitlements, updated_at
    FROM player_entitlements
  `);
  for (const row of entitlementRows.rows) {
    state.entitlements[row.player_id] = {
      ...parseJson(row.entitlements, {}),
      playerId: row.player_id,
      updatedAt: numberValue(row.updated_at),
    };
  }

  const inventoryRows = await client.query(`
    SELECT change_id, player_id, source, order_id, rewards, created_at
    FROM inventory_changes
    ORDER BY created_at ASC, change_id ASC
  `);
  state.inventoryChanges = inventoryRows.rows.map((row) => ({
    changeId: row.change_id,
    playerId: row.player_id,
    source: row.source,
    orderId: row.order_id || "",
    rewards: parseJson(row.rewards, {}),
    createdAt: numberValue(row.created_at),
  }));

  const auditRows = await client.query(`
    SELECT audit_id, actor_id, action, data, created_at
    FROM audit_logs
    ORDER BY created_at ASC, audit_id ASC
  `);
  state.auditLogs = auditRows.rows.map((row) => ({
    auditId: row.audit_id,
    actorId: row.actor_id,
    action: row.action,
    data: parseJson(row.data, {}),
    createdAt: numberValue(row.created_at),
  }));

  const analyticsRows = await client.query(`
    SELECT event_id, player_id, event_name, event_data, received_at
    FROM analytics_events
    ORDER BY received_at ASC, event_id ASC
  `);
  state.analyticsEvents = analyticsRows.rows.map((row) => ({
    eventId: row.event_id,
    playerId: row.player_id || "",
    eventName: row.event_name,
    data: parseJson(row.event_data, {}),
    receivedAt: numberValue(row.received_at),
  }));

  const configRows = await client.query(`
    SELECT config_version, manifest, rollout_percent, status, created_at
    FROM config_versions
  `);
  for (const row of configRows.rows) {
    state.configVersions[row.config_version] = {
      configVersion: row.config_version,
      manifest: parseJson(row.manifest, {}),
      rolloutPercent: numberValue(row.rollout_percent),
      status: row.status || "",
      createdAt: numberValue(row.created_at),
    };
  }

  return state;
}

async function commercialSave(client, state) {
  await client.query("BEGIN");
  try {
    await client.query(`
      TRUNCATE TABLE
        order_events, deliveries, inventory_changes, player_entitlements,
        analytics_events, audit_logs, config_versions, orders
      RESTART IDENTITY CASCADE
    `);

    for (const order of Object.values(state.orders || {}).sort((a, b) => numberValue(a.createdAt) - numberValue(b.createdAt))) {
      await client.query(`
        INSERT INTO orders
        (order_id, player_id, product_id, provider, provider_trade_no, status, amount_cents, currency, request_id, payload, paid_at, delivered_at, created_at, updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14)
      `, [
        order.orderId, order.playerId, order.productId, order.provider, order.providerTradeNo || "", order.status,
        numberValue(order.amountCents), order.currency || "CNY", order.requestId || "", JSON.stringify(order),
        numberValue(order.paidAt), numberValue(order.deliveredAt), numberValue(order.createdAt), numberValue(order.updatedAt),
      ]);
    }

    for (const event of state.orderEvents || []) {
      await client.query(`
        INSERT INTO order_events (event_id, order_id, event_type, event_data, created_at)
        VALUES ($1,$2,$3,$4::jsonb,$5)
      `, [event.eventId, event.orderId, event.type || "", JSON.stringify(event.data || {}), numberValue(event.createdAt)]);
    }

    for (const delivery of Object.values(state.deliveries || {})) {
      await client.query(`
        INSERT INTO deliveries (delivery_id, order_id, player_id, product_id, rewards, entitlements, status, delivered_at)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8)
      `, [
        delivery.deliveryId, delivery.orderId, delivery.playerId, delivery.productId,
        JSON.stringify(delivery.rewards || {}), JSON.stringify(delivery.entitlements || {}),
        delivery.status || "DELIVERED", numberValue(delivery.deliveredAt),
      ]);
    }

    for (const entitlement of Object.values(state.entitlements || {})) {
      await client.query(`
        INSERT INTO player_entitlements (player_id, entitlements, updated_at)
        VALUES ($1,$2::jsonb,$3)
      `, [entitlement.playerId, JSON.stringify(entitlement), numberValue(entitlement.updatedAt)]);
    }

    for (const change of state.inventoryChanges || []) {
      await client.query(`
        INSERT INTO inventory_changes (change_id, player_id, source, order_id, rewards, created_at)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6)
      `, [change.changeId, change.playerId, change.source || "", change.orderId || "", JSON.stringify(change.rewards || {}), numberValue(change.createdAt)]);
    }

    for (const audit of state.auditLogs || []) {
      await client.query(`
        INSERT INTO audit_logs (audit_id, actor_id, action, data, created_at)
        VALUES ($1,$2,$3,$4::jsonb,$5)
      `, [audit.auditId, audit.actorId || "system", audit.action || "", JSON.stringify(audit.data || {}), numberValue(audit.createdAt)]);
    }

    for (const event of state.analyticsEvents || []) {
      await client.query(`
        INSERT INTO analytics_events (event_id, player_id, event_name, event_data, received_at)
        VALUES ($1,$2,$3,$4::jsonb,$5)
      `, [event.eventId, event.playerId || "", event.eventName || "", JSON.stringify(event.data || {}), numberValue(event.receivedAt)]);
    }

    for (const config of Object.values(state.configVersions || {})) {
      await client.query(`
        INSERT INTO config_versions (config_version, manifest, rollout_percent, status, created_at)
        VALUES ($1,$2::jsonb,$3,$4,$5)
      `, [
        config.configVersion || config.version || "",
        JSON.stringify(config.manifest || config.payload || {}),
        numberValue(config.rolloutPercent),
        config.status || "",
        numberValue(config.createdAt),
      ]);
    }

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function gameLoad(client) {
  const players = [];
  const sessions = new Map();
  const sessionRows = await client.query(`
    SELECT session_id, player_id, token_hash, device_id, created_at
    FROM auth_sessions
    ORDER BY created_at DESC, session_id DESC
  `);
  for (const row of sessionRows.rows) {
    if (!sessions.has(row.player_id)) sessions.set(row.player_id, row);
  }

  const playerRows = await client.query(`
    SELECT player_id, guest_id, device_id, token_hash, payload, risk_state, created_at, updated_at
    FROM players
  `);
  const deviceByPlayerId = new Map();
  for (const row of playerRows.rows) {
    const payload = parseJson(row.payload, {});
    const session = sessions.get(row.player_id);
    const player = {
      ...payload,
      playerId: payload.playerId || row.player_id,
      guestId: payload.guestId ?? row.guest_id ?? "",
      deviceId: payload.deviceId ?? row.device_id ?? "",
      token: payload.token ?? session?.token_hash ?? row.token_hash ?? "",
      riskState: payload.riskState ?? row.risk_state ?? "normal",
      riskCount: numberValue(payload.riskCount),
      riskFlags: arrayValue(payload.riskFlags),
      lastRiskAt: numberValue(payload.lastRiskAt),
      lastSeen: numberValue(payload.lastSeen, row.updated_at),
      serverSaveVersion: numberValue(payload.serverSaveVersion),
      snapshots: arrayValue(payload.snapshots),
      createdAt: numberValue(payload.createdAt, row.created_at),
      updatedAt: numberValue(payload.updatedAt, row.updated_at),
    };
    players.push(player);
    if (player.deviceId) deviceByPlayerId.set(player.playerId, player.deviceId);
  }

  const deriveDeviceKey = (playerId, deviceId) => deviceId || deviceByPlayerId.get(playerId) || (String(playerId || "").startsWith("device:") ? String(playerId).slice(7) : playerId || "default");

  const saves = [];
  const saveRows = await client.query(`
    SELECT player_id, device_id, server_save_version, latest_snapshot, updated_at
    FROM saves
  `);
  for (const row of saveRows.rows) {
    const payload = parseJson(row.latest_snapshot, {});
    const deviceId = deriveDeviceKey(row.player_id, row.device_id);
    const saveData = payload && typeof payload === "object" && ("state" in payload || "timestamp" in payload || "version" in payload)
      ? payload
      : { state: payload, timestamp: numberValue(row.updated_at), version: numberValue(row.server_save_version), serverTime: numberValue(row.updated_at), playerName: "", saveSize: 0 };
    saves.push([deviceId, saveData]);
  }

  const saveHistoryMap = new Map();
  const historyRows = await client.query(`
    SELECT save_history_id, player_id, save_version, snapshot, created_at
    FROM save_history
    ORDER BY created_at DESC, save_history_id DESC
  `);
  for (const row of historyRows.rows) {
    const deviceId = deriveDeviceKey(row.player_id, "");
    if (!saveHistoryMap.has(deviceId)) saveHistoryMap.set(deviceId, []);
    const payload = parseJson(row.snapshot, {});
    saveHistoryMap.get(deviceId).push(payload && typeof payload === "object" ? payload : {
      snapshot: payload,
      version: numberValue(row.save_version),
      createdAt: numberValue(row.created_at),
    });
  }

  const leaderboardMap = new Map();
  const leaderboardRows = await client.query(`
    SELECT leaderboard_id, player_id, score, proof, payload, risk_state, submitted_at
    FROM leaderboards
    ORDER BY submitted_at DESC
  `);
  for (const row of leaderboardRows.rows) {
    const payload = parseJson(row.payload, {});
    const entry = {
      ...payload,
      playerId: payload.playerId || row.player_id,
      score: numberValue(payload.score, row.score),
      proof: payload.proof ?? parseJson(row.proof, {}),
      riskState: payload.riskState ?? row.risk_state ?? "normal",
      submittedAt: numberValue(payload.submittedAt, row.submitted_at),
    };
    const leaderboardId = payload.leaderboardId || row.leaderboard_id;
    if (!leaderboardMap.has(leaderboardId)) leaderboardMap.set(leaderboardId, []);
    leaderboardMap.get(leaderboardId).push(entry);
  }
  const leaderboards = [...leaderboardMap.entries()].map(([leaderboardId, entries]) => ({
    leaderboardId,
    entries: entries.sort((a, b) => b.score - a.score).slice(0, 100),
  }));

  const mailMap = new Map();
  const mailRows = await client.query(`
    SELECT mail_id, player_id, device_id, type, title, content, attachments, status, created_at, updated_at
    FROM mail
    ORDER BY created_at DESC, mail_id DESC
  `);
  for (const row of mailRows.rows) {
    const deviceId = row.device_id || "default";
    if (!mailMap.has(deviceId)) mailMap.set(deviceId, []);
    mailMap.get(deviceId).push({
      id: row.mail_id,
      playerId: row.player_id || "",
      type: row.type || "notification",
      title: row.title || "",
      content: row.content || "",
      attachments: parseJson(row.attachments, []),
      status: row.status || "unread",
      createdAt: numberValue(row.created_at),
      updatedAt: numberValue(row.updated_at),
    });
  }

  const guildRows = await client.query(`SELECT guild_name, guild_data FROM guilds`);
  const guilds = guildRows.rows.map((row) => [row.guild_name, parseJson(row.guild_data, {})]);

  const friendMap = new Map();
  const friendRows = await client.query(`
    SELECT device_id, friend_device_id, friend_data
    FROM friends
    ORDER BY created_at ASC
  `);
  for (const row of friendRows.rows) {
    if (!friendMap.has(row.device_id)) friendMap.set(row.device_id, []);
    const payload = parseJson(row.friend_data, {});
    friendMap.get(row.device_id).push({
      ...payload,
      friendId: payload.friendId || row.friend_device_id,
    });
  }

  const worldMessages = [];
  const guildMessagesMap = new Map();
  const chatRows = await client.query(`
    SELECT channel_type, channel_id, payload
    FROM chat_messages
    ORDER BY created_at ASC, message_id ASC
  `);
  for (const row of chatRows.rows) {
    const payload = parseJson(row.payload, {});
    if (row.channel_type === "world") {
      worldMessages.push(payload);
    } else {
      const guildName = row.channel_id || "default";
      if (!guildMessagesMap.has(guildName)) guildMessagesMap.set(guildName, []);
      guildMessagesMap.get(guildName).push(payload);
    }
  }

  const runtimeRows = await client.query(`SELECT state_key, payload FROM runtime_state`);
  const runtimeState = new Map(runtimeRows.rows.map((row) => [row.state_key, parseJson(row.payload, {})]));

  const profileRows = await client.query(`
    SELECT device_id, player_name, level, power, profile_data, updated_at
    FROM player_profiles
  `);
  const playerProfiles = profileRows.rows.map((row) => [row.device_id, {
    ...parseJson(row.profile_data, {}),
    deviceId: row.device_id,
    playerName: row.player_name || "",
    level: numberValue(row.level, 1),
    power: numberValue(row.power),
    lastSeen: numberValue(row.updated_at),
    updatedAt: numberValue(row.updated_at),
  }]);

  const giftRows = await client.query(`SELECT gift_key, gifted_on FROM friend_gifts`);
  const friendGifts = giftRows.rows.map((row) => [row.gift_key, row.gifted_on || ""]);

  const guildWar = parseJson(runtimeState.get("guildWar"), { seasons: {}, global: { dailyAttacks: {} } });

  return {
    players,
    leaderboards,
    saves,
    worldMessages,
    guildMessages: [...guildMessagesMap.entries()],
    guilds,
    friendsMap: [...friendMap.entries()],
    mailStore: [...mailMap.entries()],
    saveHistory: [...saveHistoryMap.entries()],
    worldBossState: parseJson(runtimeState.get("worldBoss"), { hp: 0, maxHp: 0, bossId: "", damage: {}, session: 0 }),
    playerProfiles,
    friendGifts,
    guildWarData: guildWar.global || { dailyAttacks: {} },
    guildWarSeasons: guildWar.seasons || {},
  };
}

async function gameSaveAll(client, state) {
  await client.query("BEGIN");
  try {
    await client.query(`
      TRUNCATE TABLE
        auth_sessions, players, saves, save_history, leaderboards, mail, guilds,
        friends, chat_messages, runtime_state, player_profiles, friend_gifts
      RESTART IDENTITY CASCADE
    `);

    for (const player of state.players || []) {
      const createdAt = numberValue(player.createdAt, player.lastSeen || Date.now());
      const updatedAt = numberValue(player.updatedAt, player.lastSeen || createdAt);
      await client.query(`
        INSERT INTO players (player_id, guest_id, device_id, token_hash, payload, risk_state, created_at, updated_at)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)
      `, [player.playerId, player.guestId || "", player.deviceId || "", player.token || "", JSON.stringify(player), player.riskState || "normal", createdAt, updatedAt]);
      if (player.token) {
        await client.query(`
          INSERT INTO auth_sessions (session_id, player_id, token_hash, device_id, expires_at, created_at)
          VALUES ($1,$2,$3,$4,$5,$6)
        `, [`session_${player.playerId}_${createdAt}`, player.playerId, player.token, player.deviceId || "", null, updatedAt]);
      }
    }

    const playerIdByDevice = new Map((state.players || []).map((player) => [player.deviceId, player.playerId]));
    const getPlayerIdForDevice = (deviceId) => playerIdByDevice.get(deviceId) || `device:${deviceId}`;

    for (const [deviceId, saveData] of state.saves || []) {
      const updatedAt = numberValue(saveData.serverTime || saveData.timestamp, Date.now());
      await client.query(`
        INSERT INTO saves (player_id, device_id, server_save_version, latest_snapshot, updated_at)
        VALUES ($1,$2,$3,$4::jsonb,$5)
      `, [getPlayerIdForDevice(deviceId), deviceId, numberValue(saveData.version), JSON.stringify(saveData), updatedAt]);
    }

    for (const [deviceId, items] of state.saveHistory || []) {
      const playerId = getPlayerIdForDevice(deviceId);
      for (const [index, item] of arrayValue(items).entries()) {
        const createdAt = numberValue(item.serverTime || item.timestamp || item.createdAt, Date.now());
        const version = numberValue(item.saveVersion || item.version, index + 1);
        await client.query(`
          INSERT INTO save_history (save_history_id, player_id, save_version, snapshot, created_at)
          VALUES ($1,$2,$3,$4::jsonb,$5)
        `, [`save_history_runtime_${playerId}_${createdAt}_${index}`, playerId, version, JSON.stringify(item), createdAt]);
      }
    }

    for (const board of state.leaderboards || []) {
      for (const entry of board.entries || []) {
        await client.query(`
          INSERT INTO leaderboards (leaderboard_id, player_id, score, proof, payload, risk_state, submitted_at)
          VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7)
        `, [
          board.leaderboardId,
          entry.playerId,
          numberValue(entry.score),
          JSON.stringify(entry.proof || {}),
          JSON.stringify({ ...entry, leaderboardId: board.leaderboardId }),
          entry.riskState || "normal",
          numberValue(entry.submittedAt, Date.now()),
        ]);
      }
    }

    for (const [deviceId, mails] of state.mailStore || []) {
      const playerId = getPlayerIdForDevice(deviceId);
      for (const [index, mail] of arrayValue(mails).entries()) {
        const createdAt = numberValue(mail.createdAt, Date.now());
        const mailId = mail.id || `mail_runtime_${deviceId}_${createdAt}_${index}`;
        await client.query(`
          INSERT INTO mail (mail_id, player_id, device_id, type, title, content, attachments, status, created_at, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)
        `, [
          mailId, playerId, deviceId, mail.type || "notification", mail.title || "", mail.content || "",
          JSON.stringify(mail.attachments || []), mail.status || "unread", createdAt, numberValue(mail.updatedAt || mail.claimedAt, createdAt),
        ]);
      }
    }

    for (const [guildName, guild] of state.guilds || []) {
      await client.query(`
        INSERT INTO guilds (guild_id, guild_name, guild_data, level, funds, member_count, updated_at)
        VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7)
      `, [`guild_runtime_${guildName}`, guildName, JSON.stringify(guild), numberValue(guild.level, 1), numberValue(guild.funds), arrayValue(guild.members).length, numberValue(guild.updatedAt, Date.now())]);
    }

    for (const [deviceId, friends] of state.friendsMap || []) {
      for (const [index, friend] of arrayValue(friends).entries()) {
        const createdAt = numberValue(friend.addedAt || friend.createdAt, Date.now());
        const friendId = friend.friendId || friend.deviceId || `friend_runtime_${deviceId}_${index}`;
        await client.query(`
          INSERT INTO friends (device_id, friend_device_id, friend_data, created_at, updated_at)
          VALUES ($1,$2,$3::jsonb,$4,$5)
        `, [deviceId, friendId, JSON.stringify(friend), createdAt, numberValue(friend.updatedAt, createdAt)]);
      }
    }

    for (const [index, message] of arrayValue(state.worldMessages).entries()) {
      const createdAt = numberValue(message.time || message.createdAt, Date.now());
      await client.query(`
        INSERT INTO chat_messages (message_id, channel_type, channel_id, player_id, device_id, player_name, message, payload, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
      `, [`chat_runtime_world_${createdAt}_${index}`, "world", "world", message.playerId || "", message.deviceId || "", message.playerName || "", message.msg || message.message || "", JSON.stringify(message), createdAt]);
    }

    for (const [guildName, messages] of state.guildMessages || []) {
      for (const [index, message] of arrayValue(messages).entries()) {
        const createdAt = numberValue(message.time || message.createdAt, Date.now());
        await client.query(`
          INSERT INTO chat_messages (message_id, channel_type, channel_id, player_id, device_id, player_name, message, payload, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
        `, [`chat_runtime_${guildName}_${createdAt}_${index}`, "guild", guildName, message.playerId || "", message.deviceId || "", message.playerName || "", message.msg || message.message || "", JSON.stringify(message), createdAt]);
      }
    }

    await client.query(`INSERT INTO runtime_state (state_key, payload, updated_at) VALUES ($1,$2::jsonb,$3)`, ["worldBoss", JSON.stringify(state.worldBossState || { hp: 0, maxHp: 0, bossId: "", damage: {}, session: 0 }), Date.now()]);
    await client.query(`INSERT INTO runtime_state (state_key, payload, updated_at) VALUES ($1,$2::jsonb,$3)`, ["guildWar", JSON.stringify({ seasons: state.guildWarSeasons || {}, global: state.guildWarData || { dailyAttacks: {} } }), Date.now()]);

    for (const [deviceId, profile] of state.playerProfiles || []) {
      const updatedAt = numberValue(profile.updatedAt || profile.lastSeen, Date.now());
      await client.query(`
        INSERT INTO player_profiles (device_id, player_name, level, power, profile_data, updated_at)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6)
      `, [deviceId, profile.playerName || "", numberValue(profile.level, 1), numberValue(profile.power), JSON.stringify(profile), updatedAt]);
    }

    for (const [giftKey, giftedOn] of state.friendGifts || []) {
      await client.query(`
        INSERT INTO friend_gifts (gift_key, gifted_on, updated_at)
        VALUES ($1,$2,$3)
      `, [giftKey, String(giftedOn || ""), Date.now()]);
    }

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function main() {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const { action, databaseUrl, schemaPath, payload = {} } = input;
  const result = await withClient(databaseUrl, async (client) => {
    await initializeSchema(client, schemaPath);
    if (action === "init") return { ok: true };
    if (action === "commercialLoad") return commercialLoad(client);
    if (action === "commercialSave") return commercialSave(client, payload.state || {});
    if (action === "gameLoad") return gameLoad(client);
    if (action === "gameSaveAll") return gameSaveAll(client, payload.state || {});
    throw new Error(`unsupported action: ${action}`);
  });
  process.stdout.write(JSON.stringify(result == null ? null : result));
}

main().catch((error) => {
  process.stderr.write(error.stack || error.message || String(error));
  process.exit(1);
});
