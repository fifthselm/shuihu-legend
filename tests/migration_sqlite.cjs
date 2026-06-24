const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require("fs");
const { tmpdir } = require("os");
const { join } = require("path");
const { spawnSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");

const ROOT = process.cwd();
const SCRIPT = join(ROOT, "scripts", "migrate_json_to_database.cjs");

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2), "utf8");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runNode(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
  });
  if (result.status !== 0) {
    throw new Error(`command failed: node ${args.join(" ")}\nstdout=${result.stdout}\nstderr=${result.stderr}`);
  }
  return result.stdout.trim();
}

function runJson(args) {
  const output = runNode([...args, "--json"]);
  return JSON.parse(output.split(/\r?\n/).filter(Boolean).at(-1));
}

function withDb(databasePath, fn) {
  const db = new DatabaseSync(databasePath);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

function countTable(databasePath, table) {
  return withDb(databasePath, (db) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count);
}

function tableExists(databasePath, table) {
  return withDb(databasePath, (db) => !!db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table));
}

function createFixtureData(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  writeJson(join(dataDir, "players.json"), {
    player_a: {
      playerId: "player_a",
      guestId: "guest_a",
      deviceId: "device_a",
      token: "secret-token",
      riskState: "normal",
      lastSeen: 1700000000000,
      serverSaveVersion: 2,
      snapshots: [
        {
          saveVersion: 2,
          summary: { level: 8, stageId: "stage_008", power: 1200 },
          snapshot: { wallet: { silver: 1000 } },
          savedAt: 1700000000000,
        },
      ],
    },
  });
  writeJson(join(dataDir, "saves.json"), {
    device_a: {
      state: { silver: 999, stageId: "stage_008" },
      timestamp: 1700000000100,
      version: 2,
      playerName: "QA",
      saveSize: 128,
    },
  });
  writeJson(join(dataDir, "saveHistory.json"), {
    device_a: [
      {
        state: { silver: 500 },
        timestamp: 1699999999000,
        version: 1,
        playerName: "QA",
      },
    ],
  });
  writeJson(join(dataDir, "leaderboards.json"), {
    board_a: [
      {
        playerId: "player_a",
        score: 12345,
        stageId: "stage_008",
        teamHash: "fixture_team_hash",
        battleSeed: "fixture_seed",
        proof: { turns: 10 },
        submittedAt: 1700000000200,
      },
    ],
  });
  writeJson(join(dataDir, "guilds.json"), {
    "梁山测试会": {
      name: "梁山测试会",
      level: 3,
      funds: 880,
      members: [{ deviceId: "device_a", playerName: "QA" }],
    },
  });
  writeJson(join(dataDir, "friends.json"), {
    device_a: [{ friendId: "device_b", addedAt: 1700000000300 }],
  });
  writeJson(join(dataDir, "mailStore.json"), {
    device_a: [
      {
        id: "mail_a",
        type: "reward",
        title: "迁移测试",
        content: "发放测试附件",
        attachments: [{ type: "silver", amount: 100 }],
        status: "unread",
        createdAt: 1700000000400,
      },
    ],
  });
  writeJson(join(dataDir, "worldMessages.json"), [
    { playerName: "QA", msg: "world hello", time: 1700000000500 },
  ]);
  writeJson(join(dataDir, "guildMessages.json"), {
    "梁山测试会": [{ playerName: "QA", msg: "guild hello", time: 1700000000600 }],
  });
  writeJson(join(dataDir, "friendGifts.json"), {
    "device_a_device_b": "2026-06-16",
  });
  writeJson(join(dataDir, "playerProfiles.json"), {
    device_a: {
      deviceId: "device_a",
      playerName: "QA",
      level: 8,
      power: 1200,
      lastSeen: 1700000000000,
    },
    device_b: {
      deviceId: "device_b",
      playerName: "QB",
      level: 4,
      power: 640,
      lastSeen: 1700000000010,
    },
  });
  writeJson(join(dataDir, "worldBoss.json"), {
    hp: 95,
    maxHp: 100,
    bossId: "boss_a",
    damage: { device_a: 5 },
    session: 1,
  });
  writeJson(join(dataDir, "guildWar.json"), {
    seasons: {
      "2026-06-13": {
        key: "2026-06-13",
        pairings: { guild_a: "guild_b", guild_b: "guild_a" },
        scores: { guild_a: 120, guild_b: 80 },
        memberDamages: { "guild_a:device_a": 120 },
        dailyAttacks: { "device_a:2026-06-13": 1 },
        startedAt: 1700000001000,
      },
    },
    global: {
      dailyAttacks: { "device_a:2026-06-13": 1 },
    },
  });
  writeJson(join(dataDir, "commercial_db.json"), {
    version: 1,
    orders: {
      order_a: {
        orderId: "order_a",
        playerId: "player_a",
        deviceId: "device_a",
        productId: "monthly_card_30d",
        productName: "月卡",
        provider: "wechat_h5",
        providerTradeNo: "wx_trade_a",
        requestId: "idem_a",
        status: "delivered",
        amountCents: 1800,
        currency: "CNY",
        createdAt: 1700000000700,
        updatedAt: 1700000000800,
        paidAt: 1700000000750,
        deliveredAt: 1700000000800,
        rewards: { tiangang: 240 },
        entitlements: { monthlyCardDays: 30 },
      },
    },
    orderEvents: [
      { eventId: "event_a", orderId: "order_a", type: "created", data: { productId: "monthly_card_30d" }, createdAt: 1700000000700 },
      { eventId: "event_b", orderId: "order_a", type: "delivered", data: { deliveryId: "delivery_a" }, createdAt: 1700000000800 },
    ],
    deliveries: {
      order_a: {
        deliveryId: "delivery_a",
        orderId: "order_a",
        playerId: "player_a",
        productId: "monthly_card_30d",
        rewards: { tiangang: 240 },
        entitlements: { monthlyCardDays: 30 },
        status: "DELIVERED",
        deliveredAt: 1700000000800,
      },
    },
    entitlements: {
      player_a: {
        playerId: "player_a",
        monthlyCardExpireAt: 1702592000000,
        wallet: { tiangang: 240 },
        updatedAt: 1700000000800,
      },
    },
    inventoryChanges: [
      { changeId: "inv_a", playerId: "player_a", source: "payment", orderId: "order_a", rewards: { tiangang: 240 }, createdAt: 1700000000800 },
    ],
    auditLogs: [
      { auditId: "audit_a", action: "order.deliver", actorId: "wechat_h5.notify", data: { orderId: "order_a" }, createdAt: 1700000000800 },
    ],
    analyticsEvents: [
      { eventId: "analytics_a", playerId: "player_a", eventName: "migration.fixture", data: { ok: true }, receivedAt: 1700000000900 },
    ],
    configVersions: {},
  });
}

function main() {
  const tempRoot = mkdtempSync(join(tmpdir(), "shuihu-migration-"));
  const dataDir = join(tempRoot, "data");
  const backupDir = join(tempRoot, "migrations");
  const databasePath = join(tempRoot, "public_beta.sqlite");
  const initOnlyDatabasePath = join(tempRoot, "init_only.sqlite");

  try {
    createFixtureData(dataDir);

    withDb(databasePath, (db) => {
      db.exec("CREATE TABLE rollback_marker (id TEXT PRIMARY KEY);");
      db.prepare("INSERT INTO rollback_marker (id) VALUES (?)").run("before-migration");
    });

    const first = runJson([
      SCRIPT,
      "--data-dir", dataDir,
      "--database", databasePath,
      "--backup-dir", backupDir,
    ]);
    assert(first.ok === true, "first migration should succeed");
    assert(first.manifestPath, "migration should write rollback manifest");

    const expectedCounts = {
      players: 1,
      auth_sessions: 1,
      saves: 1,
      save_history: 1,
      orders: 1,
      order_events: 2,
      deliveries: 1,
      player_entitlements: 1,
      inventory_changes: 1,
      leaderboards: 1,
      analytics_events: 1,
      audit_logs: 1,
      config_versions: 1,
      mail: 1,
      guilds: 1,
      friends: 1,
      runtime_state: 2,
      player_profiles: 2,
      friend_gifts: 1,
      chat_messages: 2,
    };
    for (const [table, count] of Object.entries(expectedCounts)) {
      assert(countTable(databasePath, table) === count, `${table} count should be ${count}`);
    }

    const player = withDb(databasePath, (db) => db.prepare("SELECT token_hash, payload FROM players WHERE player_id = ?").get("player_a"));
    const playerPayload = JSON.parse(player.payload);
    assert(player.token_hash === "secret-token", "player token should be preserved for runtime auth compatibility");
    assert(playerPayload.token === "secret-token", "player payload should retain full player runtime state");

    const leaderboard = withDb(databasePath, (db) => db.prepare("SELECT payload FROM leaderboards WHERE leaderboard_id = ? AND player_id = ?").get("board_a", "player_a"));
    const leaderboardPayload = JSON.parse(leaderboard.payload);
    assert(leaderboardPayload.stageId === "stage_008", "leaderboard payload should retain stageId");

    const worldBoss = withDb(databasePath, (db) => db.prepare("SELECT payload FROM runtime_state WHERE state_key = ?").get("worldBoss"));
    const worldBossPayload = JSON.parse(worldBoss.payload);
    assert(worldBossPayload.damage.device_a === 5, "world boss payload should retain damage totals");

    const guildWar = withDb(databasePath, (db) => db.prepare("SELECT payload FROM runtime_state WHERE state_key = ?").get("guildWar"));
    const guildWarPayload = JSON.parse(guildWar.payload);
    assert(guildWarPayload.seasons["2026-06-13"].scores.guild_a === 120, "guild war payload should retain season scores");

    const playerProfile = withDb(databasePath, (db) => db.prepare("SELECT profile_data FROM player_profiles WHERE device_id = ?").get("device_a"));
    const playerProfilePayload = JSON.parse(playerProfile.profile_data);
    assert(playerProfilePayload.playerName === "QA", "player profile payload should be migrated");

    const friendGift = withDb(databasePath, (db) => db.prepare("SELECT gifted_on FROM friend_gifts WHERE gift_key = ?").get("device_a_device_b"));
    assert(friendGift.gifted_on === "2026-06-16", "friend gift records should be migrated");

    const second = runJson([
      SCRIPT,
      "--data-dir", dataDir,
      "--database", databasePath,
      "--backup-dir", backupDir,
      "--no-backup",
    ]);
    assert(second.ok === true, "repeat migration should succeed");
    for (const [table, count] of Object.entries(expectedCounts)) {
      assert(countTable(databasePath, table) === count, `${table} count should remain ${count} after repeat migration`);
    }

    const rollback = runJson([
      SCRIPT,
      "--data-dir", dataDir,
      "--backup-dir", backupDir,
      "--rollback", first.manifestPath,
    ]);
    assert(rollback.ok === true, "rollback should succeed");
    const marker = withDb(databasePath, (db) => db.prepare("SELECT id FROM rollback_marker").get());
    assert(marker.id === "before-migration", "rollback should restore previous database file");
    assert(tableExists(databasePath, "players") === false, "rollback should remove migrated schema from restored marker database");

    const initOnly = runJson([
      SCRIPT,
      "--data-dir", dataDir,
      "--database", initOnlyDatabasePath,
      "--backup-dir", backupDir,
      "--init-only",
    ]);
    assert(initOnly.ok === true, "init-only should succeed");
    for (const table of Object.keys(expectedCounts)) {
      assert(tableExists(initOnlyDatabasePath, table), `init-only should create ${table}`);
    }

    process.stdout.write("[PASS] sqlite migration init/migrate/idempotency/rollback\n");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

main();
