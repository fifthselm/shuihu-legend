const { clone } = require("./jsonBackedRepository.cjs");
const { createGameDataRepository } = require("./gameDataRepository.cjs");
const { initializeSqliteDatabase, openSqliteDatabase, stableId } = require("./databaseRuntime.cjs");

const DEFAULT_WORLD_BOSS_STATE = { hp: 0, maxHp: 0, bossId: "", damage: {}, session: 0 };
const DEFAULT_GUILD_WAR = { seasons: {}, global: { dailyAttacks: {} } };

function arrayValue(value, fallback = []) {
  return Array.isArray(value) ? value : clone(fallback);
}

function objectValue(value, fallback = {}) {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...clone(fallback), ...value } : clone(fallback);
}

function parseJson(value, fallback) {
  if (value == null || value === "") return clone(fallback);
  try {
    return JSON.parse(value);
  } catch (_error) {
    return clone(fallback);
  }
}

function numberValue(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function deriveDeviceKey(playerId, deviceId, deviceByPlayerId) {
  if (deviceId) return deviceId;
  if (deviceByPlayerId.get(playerId)) return deviceByPlayerId.get(playerId);
  if (typeof playerId === "string" && playerId.startsWith("device:")) return playerId.slice("device:".length);
  return playerId || "default";
}

class SqliteGameDataRepository {
  constructor({ dataDir, databasePath, schemaPath }) {
    this.dataDir = dataDir;
    this.databasePath = databasePath;
    this.schemaPath = schemaPath;
    this.ready = false;
  }

  ensureReady() {
    if (this.ready) return;
    initializeSqliteDatabase({ databasePath: this.databasePath, schemaPath: this.schemaPath });
    this.applyCompatibilityMigrations();
    this.ready = true;
    this.seedFromLegacyJsonIfNeeded();
  }

  applyCompatibilityMigrations() {
    const db = openSqliteDatabase(this.databasePath);
    try {
      const playerColumns = db.prepare("PRAGMA table_info(players)").all();
      if (!playerColumns.some((column) => column.name === "payload")) {
        db.exec("ALTER TABLE players ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
      }
      const leaderboardColumns = db.prepare("PRAGMA table_info(leaderboards)").all();
      if (!leaderboardColumns.some((column) => column.name === "payload")) {
        db.exec("ALTER TABLE leaderboards ADD COLUMN payload JSONB NOT NULL DEFAULT '{}';");
      }
    } finally {
      db.close();
    }
  }

  seedFromLegacyJsonIfNeeded() {
    const db = openSqliteDatabase(this.databasePath);
    let shouldSeedCore = false;
    let shouldSeedAuxiliary = false;
    try {
      const total = [
        "players",
        "saves",
        "save_history",
        "leaderboards",
        "mail",
        "guilds",
        "friends",
        "chat_messages",
      ].reduce((sum, table) => {
        const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get();
        return sum + numberValue(row?.count);
      }, 0);
      const playerPayloadStats = db.prepare(`
        SELECT COUNT(*) AS total, SUM(CASE WHEN payload IS NOT NULL AND payload != '{}' THEN 1 ELSE 0 END) AS hydrated
        FROM players
      `).get();
      const leaderboardPayloadStats = db.prepare(`
        SELECT COUNT(*) AS total, SUM(CASE WHEN payload IS NOT NULL AND payload != '{}' THEN 1 ELSE 0 END) AS hydrated
        FROM leaderboards
      `).get();
      const runtimeStateCount = numberValue(db.prepare("SELECT COUNT(*) AS count FROM runtime_state").get()?.count);
      const playerProfileCount = numberValue(db.prepare("SELECT COUNT(*) AS count FROM player_profiles").get()?.count);
      const friendGiftCount = numberValue(db.prepare("SELECT COUNT(*) AS count FROM friend_gifts").get()?.count);

      shouldSeedCore = total === 0
        || (numberValue(playerPayloadStats?.total) > 0 && numberValue(playerPayloadStats?.hydrated) === 0)
        || (numberValue(leaderboardPayloadStats?.total) > 0 && numberValue(leaderboardPayloadStats?.hydrated) === 0);
      shouldSeedAuxiliary = runtimeStateCount < 2 || playerProfileCount === 0 || friendGiftCount === 0;
    } finally {
      db.close();
    }

    const legacyRepository = createGameDataRepository(this.dataDir);
    const legacyState = legacyRepository.loadState();
    const summary = legacyRepository.overview(legacyState);
    const hasLegacyCoreData = !(
      summary.players === 0
      && summary.saves === 0
      && summary.leaderboards === 0
      && summary.guilds === 0
      && summary.friends === 0
      && summary.mailboxes === 0
      && summary.worldMessages === 0
      && summary.guildChannels === 0
      && summary.saveHistoryDevices === 0
    );
    const hasLegacyAuxiliaryData = legacyState.playerProfiles.size > 0
      || legacyState.friendGifts.size > 0
      || !!legacyState.worldBossState?.bossId
      || numberValue(legacyState.worldBossState?.hp) > 0
      || numberValue(legacyState.worldBossState?.maxHp) > 0
      || numberValue(legacyState.worldBossState?.session) > 0
      || Object.keys(legacyState.worldBossState?.damage || {}).length > 0
      || Object.keys(legacyState.guildWarSeasons || {}).length > 0
      || Object.keys(legacyState.guildWarData?.dailyAttacks || {}).length > 0;

    if (shouldSeedCore && hasLegacyCoreData) {
      this.saveAll(legacyState);
      return;
    }
    if (!shouldSeedAuxiliary || !hasLegacyAuxiliaryData) {
      return;
    }
    this.saveAuxiliaryState(legacyState);
  }

  loadAuxiliaryState(db) {
    const runtimeState = new Map();
    const runtimeRows = db.prepare(`
      SELECT state_key, payload
      FROM runtime_state
    `).all();
    for (const row of runtimeRows) {
      runtimeState.set(row.state_key, parseJson(row.payload, {}));
    }

    const playerProfiles = new Map();
    const playerProfileRows = db.prepare(`
      SELECT device_id, player_name, level, power, profile_data, updated_at
      FROM player_profiles
    `).all();
    for (const row of playerProfileRows) {
      const payload = parseJson(row.profile_data, {});
      playerProfiles.set(row.device_id, {
        ...payload,
        deviceId: payload.deviceId || row.device_id,
        playerName: payload.playerName ?? row.player_name ?? "",
        level: numberValue(payload.level, row.level || 1),
        power: numberValue(payload.power, row.power),
        lastSeen: numberValue(payload.lastSeen, row.updated_at),
        updatedAt: numberValue(payload.updatedAt, row.updated_at),
      });
    }

    const friendGifts = new Map();
    const friendGiftRows = db.prepare(`
      SELECT gift_key, gifted_on
      FROM friend_gifts
    `).all();
    for (const row of friendGiftRows) {
      friendGifts.set(row.gift_key, row.gifted_on || "");
    }

    const guildWar = objectValue(runtimeState.get("guildWar"), DEFAULT_GUILD_WAR);
    return {
      worldBossState: objectValue(runtimeState.get("worldBoss"), DEFAULT_WORLD_BOSS_STATE),
      playerProfiles,
      friendGifts,
      guildWarData: objectValue(guildWar.global, DEFAULT_GUILD_WAR.global),
      guildWarSeasons: objectValue(guildWar.seasons, {}),
    };
  }

  writeRuntimeStateRow(db, stateKey, payload, updatedAt = Date.now()) {
    db.prepare(`
      INSERT OR REPLACE INTO runtime_state
      (state_key, payload, updated_at)
      VALUES (?, ?, ?)
    `).run(stateKey, JSON.stringify(payload), numberValue(updatedAt, Date.now()));
  }

  writeAuxiliaryState(db, state) {
    db.exec("DELETE FROM runtime_state;");
    this.writeRuntimeStateRow(
      db,
      "worldBoss",
      objectValue(state.worldBossState, DEFAULT_WORLD_BOSS_STATE),
      state.worldBossState?.updatedAt || state.worldBossState?.lastUpdatedAt || Date.now(),
    );
    this.writeRuntimeStateRow(
      db,
      "guildWar",
      {
        seasons: objectValue(state.guildWarSeasons, {}),
        global: objectValue(state.guildWarData, DEFAULT_GUILD_WAR.global),
      },
      Date.now(),
    );

    db.exec("DELETE FROM player_profiles;");
    const insertProfile = db.prepare(`
      INSERT INTO player_profiles
      (device_id, player_name, level, power, profile_data, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const [deviceId, profile] of state.playerProfiles || new Map()) {
      const updatedAt = numberValue(profile?.updatedAt || profile?.lastSeen, Date.now());
      insertProfile.run(
        deviceId,
        profile?.playerName || "",
        numberValue(profile?.level, 1),
        numberValue(profile?.power),
        JSON.stringify(profile || {}),
        updatedAt,
      );
    }

    db.exec("DELETE FROM friend_gifts;");
    const insertGift = db.prepare(`
      INSERT INTO friend_gifts
      (gift_key, gifted_on, updated_at)
      VALUES (?, ?, ?)
    `);
    for (const [giftKey, giftedOn] of state.friendGifts || new Map()) {
      insertGift.run(
        giftKey,
        String(giftedOn || ""),
        Date.now(),
      );
    }
  }

  saveAuxiliaryState(state) {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writeAuxiliaryState(db, state);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveAuxiliaryState failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  loadState() {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      const players = new Map();
      const deviceByPlayerId = new Map();
      const sessionByPlayerId = new Map();

      const sessions = db.prepare(`
        SELECT session_id, player_id, token_hash, device_id, created_at
        FROM auth_sessions
        ORDER BY created_at DESC, session_id DESC
      `).all();
      for (const row of sessions) {
        if (!sessionByPlayerId.has(row.player_id)) {
          sessionByPlayerId.set(row.player_id, row);
        }
      }

      const playerRows = db.prepare(`
        SELECT player_id, guest_id, device_id, token_hash, payload, risk_state, created_at, updated_at
        FROM players
      `).all();
      for (const row of playerRows) {
        const payload = parseJson(row.payload, {});
        const session = sessionByPlayerId.get(row.player_id);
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
        players.set(player.playerId, player);
        if (player.deviceId) deviceByPlayerId.set(player.playerId, player.deviceId);
      }

      const saves = new Map();
      const saveRows = db.prepare(`
        SELECT player_id, device_id, server_save_version, latest_snapshot, updated_at
        FROM saves
      `).all();
      for (const row of saveRows) {
        const payload = parseJson(row.latest_snapshot, {});
        const deviceId = deriveDeviceKey(row.player_id, row.device_id, deviceByPlayerId);
        const saveData = payload && typeof payload === "object" && ("state" in payload || "timestamp" in payload || "version" in payload)
          ? payload
          : {
            state: payload,
            timestamp: numberValue(row.updated_at),
            version: numberValue(row.server_save_version),
            serverTime: numberValue(row.updated_at),
            playerName: "",
            saveSize: 0,
          };
        saves.set(deviceId, saveData);
      }

      const saveHistory = new Map();
      const historyRows = db.prepare(`
        SELECT save_history_id, player_id, save_version, snapshot, created_at
        FROM save_history
        ORDER BY created_at DESC, save_history_id DESC
      `).all();
      for (const row of historyRows) {
        const deviceId = deriveDeviceKey(row.player_id, "", deviceByPlayerId);
        const payload = parseJson(row.snapshot, {});
        const item = payload && typeof payload === "object"
          ? payload
          : { snapshot: payload, version: numberValue(row.save_version), createdAt: numberValue(row.created_at) };
        if (!saveHistory.has(deviceId)) saveHistory.set(deviceId, []);
        saveHistory.get(deviceId).push(item);
      }

      const leaderboards = new Map();
      const leaderboardRows = db.prepare(`
        SELECT leaderboard_id, player_id, score, proof, payload, risk_state, submitted_at
        FROM leaderboards
        ORDER BY submitted_at DESC
      `).all();
      for (const row of leaderboardRows) {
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
        if (!leaderboards.has(leaderboardId)) leaderboards.set(leaderboardId, []);
        leaderboards.get(leaderboardId).push(entry);
      }
      for (const [leaderboardId, entries] of leaderboards.entries()) {
        leaderboards.set(leaderboardId, entries.sort((left, right) => right.score - left.score).slice(0, 100));
      }

      const mailStore = new Map();
      const mailRows = db.prepare(`
        SELECT mail_id, player_id, device_id, type, title, content, attachments, status, created_at, updated_at
        FROM mail
        ORDER BY created_at DESC, mail_id DESC
      `).all();
      for (const row of mailRows) {
        const deviceId = row.device_id || "default";
        if (!mailStore.has(deviceId)) mailStore.set(deviceId, []);
        mailStore.get(deviceId).push({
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

      const guilds = new Map();
      const guildRows = db.prepare(`
        SELECT guild_name, guild_data
        FROM guilds
      `).all();
      for (const row of guildRows) {
        guilds.set(row.guild_name, parseJson(row.guild_data, {}));
      }

      const friendsMap = new Map();
      const friendRows = db.prepare(`
        SELECT device_id, friend_device_id, friend_data
        FROM friends
        ORDER BY created_at ASC
      `).all();
      for (const row of friendRows) {
        if (!friendsMap.has(row.device_id)) friendsMap.set(row.device_id, []);
        const payload = parseJson(row.friend_data, {});
        friendsMap.get(row.device_id).push({
          ...payload,
          friendId: payload.friendId || row.friend_device_id,
        });
      }

      const worldMessages = [];
      const guildMessages = new Map();
      const chatRows = db.prepare(`
        SELECT channel_type, channel_id, payload, created_at
        FROM chat_messages
        ORDER BY created_at ASC, message_id ASC
      `).all();
      for (const row of chatRows) {
        const payload = parseJson(row.payload, {});
        if (row.channel_type === "world") {
          worldMessages.push(payload);
          continue;
        }
        const guildName = row.channel_id || "default";
        if (!guildMessages.has(guildName)) guildMessages.set(guildName, []);
        guildMessages.get(guildName).push(payload);
      }

      return {
        players,
        leaderboards,
        saves,
        worldMessages,
        guildMessages,
        guilds,
        friendsMap,
        mailStore,
        saveHistory,
        ...this.loadAuxiliaryState(db),
      };
    } finally {
      db.close();
    }
  }

  getPlayerIdForDevice(deviceId, players) {
    for (const player of players.values()) {
      if (player.deviceId === deviceId) return player.playerId;
    }
    return `device:${deviceId}`;
  }

  writePlayers(db, players) {
    db.exec("DELETE FROM auth_sessions;");
    db.exec("DELETE FROM players;");
    const insertPlayer = db.prepare(`
      INSERT INTO players
      (player_id, guest_id, device_id, token_hash, payload, risk_state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSession = db.prepare(`
      INSERT INTO auth_sessions
      (session_id, player_id, token_hash, device_id, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const rows = [...players.values()].sort((left, right) => numberValue(left.lastSeen) - numberValue(right.lastSeen));
    for (const player of rows) {
      const createdAt = numberValue(player.createdAt, player.lastSeen || Date.now());
      const updatedAt = numberValue(player.updatedAt, player.lastSeen || createdAt);
      insertPlayer.run(
        player.playerId,
        player.guestId || "",
        player.deviceId || "",
        player.token || "",
        JSON.stringify(player),
        player.riskState || "normal",
        createdAt,
        updatedAt,
      );
      if (player.token) {
        insertSession.run(
          stableId("session", player.playerId, player.token),
          player.playerId,
          player.token,
          player.deviceId || "",
          null,
          updatedAt,
        );
      }
    }
  }

  writeSaves(db, saves, players) {
    db.exec("DELETE FROM saves;");
    const insertSave = db.prepare(`
      INSERT INTO saves
      (player_id, device_id, server_save_version, latest_snapshot, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const [deviceId, saveData] of saves.entries()) {
      const updatedAt = numberValue(saveData.serverTime || saveData.timestamp, Date.now());
      insertSave.run(
        this.getPlayerIdForDevice(deviceId, players),
        deviceId,
        numberValue(saveData.version),
        JSON.stringify(saveData),
        updatedAt,
      );
    }
  }

  writeSaveHistory(db, saveHistory, players) {
    db.exec("DELETE FROM save_history;");
    const insertHistory = db.prepare(`
      INSERT INTO save_history
      (save_history_id, player_id, save_version, snapshot, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const [deviceId, items] of saveHistory.entries()) {
      const playerId = this.getPlayerIdForDevice(deviceId, players);
      arrayValue(items).forEach((item, index) => {
        const createdAt = numberValue(item.serverTime || item.timestamp || item.createdAt, Date.now());
        const version = numberValue(item.saveVersion || item.version, index + 1);
        insertHistory.run(
          stableId("save_history_runtime", playerId, deviceId, createdAt, index),
          playerId,
          version,
          JSON.stringify(item),
          createdAt,
        );
      });
    }
  }

  writeLeaderboards(db, leaderboards) {
    db.exec("DELETE FROM leaderboards;");
    const insertLeaderboard = db.prepare(`
      INSERT INTO leaderboards
      (leaderboard_id, player_id, score, proof, payload, risk_state, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [leaderboardId, entries] of leaderboards.entries()) {
      arrayValue(entries).forEach((entry) => {
        insertLeaderboard.run(
          leaderboardId,
          entry.playerId,
          numberValue(entry.score),
          JSON.stringify(entry.proof || {}),
          JSON.stringify({ ...entry, leaderboardId }),
          entry.riskState || "normal",
          numberValue(entry.submittedAt, Date.now()),
        );
      });
    }
  }

  writeMail(db, mailStore, players) {
    db.exec("DELETE FROM mail;");
    const insertMail = db.prepare(`
      INSERT INTO mail
      (mail_id, player_id, device_id, type, title, content, attachments, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [deviceId, mails] of mailStore.entries()) {
      const playerId = this.getPlayerIdForDevice(deviceId, players);
      arrayValue(mails).forEach((mail, index) => {
        const createdAt = numberValue(mail.createdAt, Date.now());
        const mailId = mail.id || stableId("mail_runtime", deviceId, createdAt, index);
        insertMail.run(
          mailId,
          playerId,
          deviceId,
          mail.type || "notification",
          mail.title || "",
          mail.content || "",
          JSON.stringify(mail.attachments || []),
          mail.status || "unread",
          createdAt,
          numberValue(mail.updatedAt || mail.claimedAt, createdAt),
        );
      });
    }
  }

  writeGuilds(db, guilds) {
    db.exec("DELETE FROM guilds;");
    const insertGuild = db.prepare(`
      INSERT INTO guilds
      (guild_id, guild_name, guild_data, level, funds, member_count, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [guildName, guild] of guilds.entries()) {
      insertGuild.run(
        stableId("guild_runtime", guildName),
        guildName,
        JSON.stringify(guild),
        numberValue(guild.level, 1),
        numberValue(guild.funds),
        arrayValue(guild.members).length,
        numberValue(guild.updatedAt, Date.now()),
      );
    }
  }

  writeFriends(db, friendsMap) {
    db.exec("DELETE FROM friends;");
    const insertFriend = db.prepare(`
      INSERT INTO friends
      (device_id, friend_device_id, friend_data, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const [deviceId, friends] of friendsMap.entries()) {
      arrayValue(friends).forEach((friend, index) => {
        const createdAt = numberValue(friend.addedAt || friend.createdAt, Date.now());
        const friendId = friend.friendId || friend.deviceId || stableId("friend_runtime", deviceId, index);
        insertFriend.run(
          deviceId,
          friendId,
          JSON.stringify(friend),
          createdAt,
          numberValue(friend.updatedAt, createdAt),
        );
      });
    }
  }

  writeChat(db, worldMessages, guildMessages) {
    db.exec("DELETE FROM chat_messages;");
    const insertChat = db.prepare(`
      INSERT INTO chat_messages
      (message_id, channel_type, channel_id, player_id, device_id, player_name, message, payload, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    arrayValue(worldMessages).forEach((message, index) => {
      const createdAt = numberValue(message.time || message.createdAt, Date.now());
      insertChat.run(
        stableId("chat_runtime", "world", createdAt, index),
        "world",
        "world",
        message.playerId || "",
        message.deviceId || "",
        message.playerName || "",
        message.msg || message.message || "",
        JSON.stringify(message),
        createdAt,
      );
    });
    for (const [guildName, messages] of guildMessages.entries()) {
      arrayValue(messages).forEach((message, index) => {
        const createdAt = numberValue(message.time || message.createdAt, Date.now());
        insertChat.run(
          stableId("chat_runtime", guildName, createdAt, index),
          "guild",
          guildName,
          message.playerId || "",
          message.deviceId || "",
          message.playerName || "",
          message.msg || message.message || "",
          JSON.stringify(message),
          createdAt,
        );
      });
    }
  }

  savePlayers(players) {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writePlayers(db, players);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] savePlayers failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  saveLeaderboards(leaderboards) {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writeLeaderboards(db, leaderboards);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveLeaderboards failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  saveSaves(saves) {
    this.ensureReady();
    const players = this.loadState().players;
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writeSaves(db, saves, players);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveSaves failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  saveSaveHistory(saveHistory) {
    this.ensureReady();
    const players = this.loadState().players;
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writeSaveHistory(db, saveHistory, players);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveSaveHistory failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  saveGuildWar({ guildWarData, guildWarSeasons }) {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writeRuntimeStateRow(db, "guildWar", {
        seasons: objectValue(guildWarSeasons, {}),
        global: objectValue(guildWarData, DEFAULT_GUILD_WAR.global),
      });
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveGuildWar failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  saveAll(state) {
    this.ensureReady();
    const db = openSqliteDatabase(this.databasePath);
    try {
      db.exec("BEGIN IMMEDIATE;");
      this.writePlayers(db, state.players);
      this.writeLeaderboards(db, state.leaderboards);
      this.writeSaves(db, state.saves, state.players);
      this.writeSaveHistory(db, state.saveHistory, state.players);
      this.writeMail(db, state.mailStore, state.players);
      this.writeGuilds(db, state.guilds);
      this.writeFriends(db, state.friendsMap);
      this.writeChat(db, state.worldMessages, state.guildMessages);
      this.writeAuxiliaryState(db, state);
      db.exec("COMMIT;");
      return true;
    } catch (error) {
      try { db.exec("ROLLBACK;"); } catch (_rollbackError) {}
      console.error("[sqliteGameDataRepository] saveAll failed:", error.message);
      return false;
    } finally {
      db.close();
    }
  }

  overview(state) {
    return {
      players: state.players.size,
      saves: state.saves.size,
      leaderboards: state.leaderboards.size,
      guilds: state.guilds.size,
      friends: state.friendsMap.size,
      mailboxes: state.mailStore.size,
      worldMessages: state.worldMessages.length,
      guildChannels: state.guildMessages.size,
      saveHistoryDevices: state.saveHistory.size,
      guildWarSeasons: Object.keys(state.guildWarSeasons || {}).length,
      playerProfiles: state.playerProfiles?.size || 0,
      friendGiftKeys: state.friendGifts?.size || 0,
    };
  }
}

function createSqliteGameDataRepository({ dataDir, databasePath, schemaPath }) {
  return new SqliteGameDataRepository({ dataDir, databasePath, schemaPath });
}

module.exports = {
  SqliteGameDataRepository,
  createSqliteGameDataRepository,
};
