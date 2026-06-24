const { existsSync, readFileSync } = require("fs");
const { join } = require("path");
const { JsonBackedRepository, clone } = require("./jsonBackedRepository.cjs");

const DEFAULT_WORLD_BOSS_STATE = { hp: 0, maxHp: 0, bossId: "", damage: {}, session: 0 };
const DEFAULT_GUILD_WAR = { seasons: {}, global: { dailyAttacks: {} } };

function mapFromRecord(value) {
  return new Map(Object.entries(value || {}));
}

function recordFromMap(value) {
  return Object.fromEntries(value || new Map());
}

function arrayValue(value, fallback = []) {
  return Array.isArray(value) ? value : clone(fallback);
}

function objectValue(value, fallback = {}) {
  return value && typeof value === "object" && !Array.isArray(value) ? { ...clone(fallback), ...value } : clone(fallback);
}

class GameDataRepository {
  constructor({ dataDir }) {
    this.dataDir = dataDir;
    this.repos = {
      players: new JsonBackedRepository({
        dataFile: join(dataDir, "players.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "players.json",
      }),
      leaderboards: new JsonBackedRepository({
        dataFile: join(dataDir, "leaderboards.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "leaderboards.json",
      }),
      saves: new JsonBackedRepository({
        dataFile: join(dataDir, "saves.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "saves.json",
      }),
      worldMessages: new JsonBackedRepository({
        dataFile: join(dataDir, "worldMessages.json"),
        fallback: [],
        fromStored: (value) => arrayValue(value),
        toStored: (value) => arrayValue(value),
        label: "worldMessages.json",
      }),
      guildMessages: new JsonBackedRepository({
        dataFile: join(dataDir, "guildMessages.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "guildMessages.json",
      }),
      worldBoss: new JsonBackedRepository({
        dataFile: join(dataDir, "worldBoss.json"),
        fallback: DEFAULT_WORLD_BOSS_STATE,
        fromStored: (value) => objectValue(value, DEFAULT_WORLD_BOSS_STATE),
        toStored: (value) => objectValue(value, DEFAULT_WORLD_BOSS_STATE),
        label: "worldBoss.json",
      }),
      guilds: new JsonBackedRepository({
        dataFile: join(dataDir, "guilds.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "guilds.json",
      }),
      friends: new JsonBackedRepository({
        dataFile: join(dataDir, "friends.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "friends.json",
      }),
      playerProfiles: new JsonBackedRepository({
        dataFile: join(dataDir, "playerProfiles.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "playerProfiles.json",
      }),
      friendGifts: new JsonBackedRepository({
        dataFile: join(dataDir, "friendGifts.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "friendGifts.json",
      }),
      mailStore: new JsonBackedRepository({
        dataFile: join(dataDir, "mailStore.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "mailStore.json",
      }),
      saveHistory: new JsonBackedRepository({
        dataFile: join(dataDir, "saveHistory.json"),
        fallback: {},
        fromStored: mapFromRecord,
        toStored: recordFromMap,
        label: "saveHistory.json",
      }),
      guildWar: new JsonBackedRepository({
        dataFile: join(dataDir, "guildWar.json"),
        fallback: DEFAULT_GUILD_WAR,
        fromStored: (value) => objectValue(value, DEFAULT_GUILD_WAR),
        toStored: (value) => objectValue(value, DEFAULT_GUILD_WAR),
        label: "guildWar.json",
      }),
    };
  }

  loadState() {
    const guildWar = this.repos.guildWar.load();
    return {
      players: this.repos.players.load(),
      leaderboards: this.repos.leaderboards.load(),
      saves: this.repos.saves.load(),
      worldMessages: this.repos.worldMessages.load(),
      guildMessages: this.repos.guildMessages.load(),
      worldBossState: this.repos.worldBoss.load(),
      guilds: this.repos.guilds.load(),
      friendsMap: this.repos.friends.load(),
      playerProfiles: this.repos.playerProfiles.load(),
      friendGifts: this.repos.friendGifts.load(),
      mailStore: this.repos.mailStore.load(),
      saveHistory: this.repos.saveHistory.load(),
      guildWarData: objectValue(guildWar.global, DEFAULT_GUILD_WAR.global),
      guildWarSeasons: objectValue(guildWar.seasons, {}),
    };
  }

  savePlayers(players) {
    return this.repos.players.save(players);
  }

  saveLeaderboards(leaderboards) {
    return this.repos.leaderboards.save(leaderboards);
  }

  saveSaves(saves) {
    return this.repos.saves.save(saves);
  }

  saveSaveHistory(saveHistory) {
    return this.repos.saveHistory.save(saveHistory);
  }

  saveGuildWar({ guildWarData, guildWarSeasons }) {
    return this.repos.guildWar.save({
      seasons: guildWarSeasons,
      global: guildWarData,
    });
  }

  saveAll(state) {
    this.repos.players.save(state.players);
    this.repos.leaderboards.save(state.leaderboards);
    this.repos.saves.save(state.saves);
    this.repos.worldMessages.save(state.worldMessages);
    this.repos.guildMessages.save(state.guildMessages);
    this.repos.worldBoss.save(state.worldBossState);
    this.repos.guilds.save(state.guilds);
    this.repos.friends.save(state.friendsMap);
    this.repos.playerProfiles.save(state.playerProfiles);
    this.repos.friendGifts.save(state.friendGifts);
    this.repos.mailStore.save(state.mailStore);
    this.repos.saveHistory.save(state.saveHistory);
    this.saveGuildWar(state);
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

  buildMigrationSnapshot({ state, commercial = {}, generatedAt = Date.now() }) {
    const summary = this.overview(state);
    return {
      generatedAt,
      source: {
        dataDir: this.dataDir,
        files: Object.entries(this.repos)
          .map(([, repo]) => repo.dataFile)
          .filter((filePath) => existsSync(filePath))
          .map((filePath) => filePath.slice(this.dataDir.length + 1).replace(/\\/g, "/"))
          .concat(existsSync(join(this.dataDir, "commercial_db.json")) ? ["commercial_db.json"] : []),
      },
      summary: {
        players: summary.players,
        saves: summary.saves,
        leaderboards: summary.leaderboards,
        guilds: summary.guilds,
        friends: summary.friends,
        playerProfiles: state.playerProfiles.size,
        friendGiftKeys: state.friendGifts.size,
        mailboxes: summary.mailboxes,
        worldMessages: summary.worldMessages,
        guildChannels: summary.guildChannels,
        commercialOrders: Object.keys(commercial.orders || {}).length,
        commercialDeliveries: Object.keys(commercial.deliveries || {}).length,
      },
      players: Array.from(state.players.entries()).map(([playerId, player]) => ({
        playerId,
        guestId: player.guestId || "",
        deviceId: player.deviceId || "",
        token: player.token || "",
        riskState: player.riskState || "normal",
        riskCount: Number(player.riskCount) || 0,
        lastSeen: Number(player.lastSeen) || 0,
        serverSaveVersion: Number(player.serverSaveVersion) || 0,
        latestSnapshot: Array.isArray(player.snapshots) && player.snapshots.length
          ? player.snapshots[player.snapshots.length - 1]
          : null,
      })),
      saves: Array.from(state.saves.entries()).map(([deviceId, save]) => ({
        deviceId,
        timestamp: Number(save.timestamp) || 0,
        version: Number(save.version) || 0,
        playerName: save.playerName || "",
        saveSize: Number(save.saveSize) || 0,
        state: save.state || null,
      })),
      leaderboards: Array.from(state.leaderboards.entries()).map(([leaderboardId, entries]) => ({
        leaderboardId,
        totalEntries: Array.isArray(entries) ? entries.length : 0,
        entries: Array.isArray(entries) ? entries : [],
      })),
      guilds: Array.from(state.guilds.entries()).map(([guildName, guild]) => ({
        guildName,
        level: Number(guild.level) || 1,
        funds: Number(guild.funds) || 0,
        memberCount: Array.isArray(guild.members) ? guild.members.length : 0,
        members: Array.isArray(guild.members) ? guild.members : [],
      })),
      friends: Array.from(state.friendsMap.entries()).map(([deviceId, items]) => ({
        deviceId,
        friends: Array.isArray(items) ? items : [],
      })),
      mail: Array.from(state.mailStore.entries()).map(([deviceId, mails]) => ({
        deviceId,
        count: Array.isArray(mails) ? mails.length : 0,
        mails: Array.isArray(mails) ? mails : [],
      })),
      social: {
        worldMessages: Array.isArray(state.worldMessages) ? state.worldMessages : [],
        guildMessages: recordFromMap(state.guildMessages),
      },
      worldBoss: state.worldBossState,
      playerProfiles: recordFromMap(state.playerProfiles),
      friendGifts: recordFromMap(state.friendGifts),
      saveHistory: recordFromMap(state.saveHistory),
      guildWar: {
        seasons: state.guildWarSeasons,
        global: state.guildWarData,
      },
      commercial,
    };
  }

  readCommercialSnapshot() {
    const filePath = join(this.dataDir, "commercial_db.json");
    if (!existsSync(filePath)) return {};
    try {
      return JSON.parse(readFileSync(filePath, "utf8"));
    } catch (error) {
      throw new Error(`failed to read commercial_db.json: ${error.message}`);
    }
  }
}

function createGameDataRepository(dataDir) {
  return new GameDataRepository({ dataDir });
}

module.exports = {
  GameDataRepository,
  createGameDataRepository,
};
