const { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } = require("fs");
const { dirname } = require("path");

const COMMERCIAL_DB_VERSION = 1;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createInitialCommercialState() {
  return {
    version: COMMERCIAL_DB_VERSION,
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

class JsonCommercialRepository {
  constructor({ dataFile }) {
    this.dataFile = dataFile;
  }

  init() {
    if (!existsSync(dirname(this.dataFile))) {
      mkdirSync(dirname(this.dataFile), { recursive: true });
    }
  }

  load() {
    try {
      if (!existsSync(this.dataFile)) return createInitialCommercialState();
      const parsed = JSON.parse(readFileSync(this.dataFile, "utf8"));
      return {
        ...createInitialCommercialState(),
        ...parsed,
        orders: parsed.orders || {},
        orderEvents: Array.isArray(parsed.orderEvents) ? parsed.orderEvents : [],
        deliveries: parsed.deliveries || {},
        entitlements: parsed.entitlements || {},
        inventoryChanges: Array.isArray(parsed.inventoryChanges) ? parsed.inventoryChanges : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        analyticsEvents: Array.isArray(parsed.analyticsEvents) ? parsed.analyticsEvents : [],
        configVersions: parsed.configVersions || {},
      };
    } catch (error) {
      console.error("[jsonCommercialRepository] load failed:", error.message);
      return createInitialCommercialState();
    }
  }

  save(state) {
    try {
      this.init();
      const tmpPath = `${this.dataFile}.tmp`;
      writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
      renameSync(tmpPath, this.dataFile);
      return true;
    } catch (error) {
      console.error("[jsonCommercialRepository] save failed:", error.message);
      return false;
    }
  }
}

function createJsonCommercialRepository({ dataFile }) {
  return new JsonCommercialRepository({ dataFile });
}

module.exports = {
  COMMERCIAL_DB_VERSION,
  JsonCommercialRepository,
  createInitialCommercialState,
  createJsonCommercialRepository,
};
