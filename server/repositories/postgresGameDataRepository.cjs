const { existsSync } = require("fs");
const { join } = require("path");
const { spawnSync } = require("child_process");
const { createGameDataRepository } = require("./gameDataRepository.cjs");

function serializeMap(mapValue, mapper = (value) => value) {
  return [...(mapValue || new Map()).entries()].map(([key, value]) => [key, mapper(value)]);
}

function deserializeMap(entries = []) {
  return new Map(entries || []);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class PostgresGameDataRepository {
  constructor({ dataDir, databaseUrl, schemaPath }) {
    this.dataDir = dataDir;
    this.databaseUrl = databaseUrl;
    this.schemaPath = schemaPath;
    this.workerPath = join(__dirname, "postgresWorker.cjs");
  }

  exec(action, payload = {}) {
    const result = spawnSync(process.execPath, [this.workerPath], {
      input: JSON.stringify({
        action,
        databaseUrl: this.databaseUrl,
        schemaPath: this.schemaPath,
        payload,
      }),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.status !== 0) {
      const detail = result.stderr || result.stdout || `worker exited with status ${result.status}`;
      throw new Error(`[postgresGameDataRepository] ${action} failed: ${detail}`);
    }
    return result.stdout ? JSON.parse(result.stdout) : null;
  }

  ensureReady() {
    this.exec("init");
    this.seedFromLegacyJsonIfNeeded();
  }

  seedFromLegacyJsonIfNeeded() {
    const legacyRepository = createGameDataRepository(this.dataDir);
    const current = this.loadState();
    const summary = legacyRepository.overview(current);
    const hasCurrentData = summary.players > 0
      || summary.saves > 0
      || summary.leaderboards > 0
      || summary.guilds > 0
      || summary.friends > 0
      || summary.mailboxes > 0
      || summary.worldMessages > 0
      || summary.guildChannels > 0
      || summary.saveHistoryDevices > 0;
    if (hasCurrentData) return;

    const legacyState = legacyRepository.loadState();
    const legacySummary = legacyRepository.overview(legacyState);
    const hasLegacyData = legacySummary.players > 0
      || legacySummary.saves > 0
      || legacySummary.leaderboards > 0
      || legacySummary.guilds > 0
      || legacySummary.friends > 0
      || legacySummary.mailboxes > 0
      || legacySummary.worldMessages > 0
      || legacySummary.guildChannels > 0
      || legacySummary.saveHistoryDevices > 0
      || legacyState.playerProfiles.size > 0
      || legacyState.friendGifts.size > 0;
    if (!hasLegacyData) return;
    this.saveAll(legacyState);
  }

  loadState() {
    this.exec("init");
    const data = this.exec("gameLoad") || {};
    return {
      players: deserializeMap((data.players || []).map((player) => [player.playerId, player])),
      leaderboards: deserializeMap((data.leaderboards || []).map((row) => [row.leaderboardId, row.entries || []])),
      saves: deserializeMap(data.saves || []),
      worldMessages: data.worldMessages || [],
      guildMessages: deserializeMap(data.guildMessages || []),
      guilds: deserializeMap(data.guilds || []),
      friendsMap: deserializeMap(data.friendsMap || []),
      mailStore: deserializeMap(data.mailStore || []),
      saveHistory: deserializeMap(data.saveHistory || []),
      worldBossState: data.worldBossState || { hp: 0, maxHp: 0, bossId: "", damage: {}, session: 0 },
      playerProfiles: deserializeMap(data.playerProfiles || []),
      friendGifts: deserializeMap(data.friendGifts || []),
      guildWarData: data.guildWarData || { dailyAttacks: {} },
      guildWarSeasons: data.guildWarSeasons || {},
    };
  }

  overview(state) {
    return createGameDataRepository(this.dataDir).overview(state);
  }

  toSerializableState(state) {
    return {
      players: [...(state.players || new Map()).values()].map((player) => clone(player)),
      leaderboards: [...(state.leaderboards || new Map()).entries()].map(([leaderboardId, entries]) => ({
        leaderboardId,
        entries: clone(entries || []),
      })),
      saves: serializeMap(state.saves, clone),
      worldMessages: clone(state.worldMessages || []),
      guildMessages: serializeMap(state.guildMessages, clone),
      guilds: serializeMap(state.guilds, clone),
      friendsMap: serializeMap(state.friendsMap, clone),
      mailStore: serializeMap(state.mailStore, clone),
      saveHistory: serializeMap(state.saveHistory, clone),
      worldBossState: clone(state.worldBossState || {}),
      playerProfiles: serializeMap(state.playerProfiles, clone),
      friendGifts: serializeMap(state.friendGifts, clone),
      guildWarData: clone(state.guildWarData || {}),
      guildWarSeasons: clone(state.guildWarSeasons || {}),
    };
  }

  saveAll(state) {
    this.ensureReady();
    this.exec("gameSaveAll", { state: this.toSerializableState(state) });
    return true;
  }

  savePlayers(players) {
    const current = this.loadState();
    current.players = players;
    return this.saveAll(current);
  }

  saveLeaderboards(leaderboards) {
    const current = this.loadState();
    current.leaderboards = leaderboards;
    return this.saveAll(current);
  }

  saveSaves(saves) {
    const current = this.loadState();
    current.saves = saves;
    return this.saveAll(current);
  }

  saveSaveHistory(saveHistory) {
    const current = this.loadState();
    current.saveHistory = saveHistory;
    return this.saveAll(current);
  }

  saveAuxiliaryState(state) {
    const current = this.loadState();
    current.worldBossState = state.worldBossState;
    current.playerProfiles = state.playerProfiles;
    current.friendGifts = state.friendGifts;
    current.guildWarData = state.guildWarData;
    current.guildWarSeasons = state.guildWarSeasons;
    return this.saveAll(current);
  }
}

function createPostgresGameDataRepository({ dataDir, databaseUrl, schemaPath }) {
  return new PostgresGameDataRepository({
    dataDir,
    databaseUrl,
    schemaPath,
  });
}

module.exports = {
  PostgresGameDataRepository,
  createPostgresGameDataRepository,
};
