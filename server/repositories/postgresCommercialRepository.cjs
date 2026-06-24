const { existsSync } = require("fs");
const { join } = require("path");
const { spawnSync } = require("child_process");
const {
  createInitialCommercialState,
  createJsonCommercialRepository,
} = require("./commercialRepository.cjs");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class PostgresCommercialRepository {
  constructor({ databaseUrl, schemaPath, legacyDataFile }) {
    this.databaseUrl = databaseUrl;
    this.schemaPath = schemaPath;
    this.legacyDataFile = legacyDataFile;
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
      maxBuffer: 32 * 1024 * 1024,
    });
    if (result.status !== 0) {
      const detail = result.stderr || result.stdout || `worker exited with status ${result.status}`;
      throw new Error(`[postgresCommercialRepository] ${action} failed: ${detail}`);
    }
    return result.stdout ? JSON.parse(result.stdout) : null;
  }

  init() {
    this.exec("init");
    if (!this.legacyDataFile || !existsSync(this.legacyDataFile)) return;
    const current = this.load();
    if (Object.keys(current.orders || {}).length > 0) return;
    const legacyRepository = createJsonCommercialRepository({ dataFile: this.legacyDataFile });
    const legacyState = legacyRepository.load();
    if (Object.keys(legacyState.orders || {}).length === 0) return;
    this.save(legacyState);
  }

  load() {
    return this.exec("commercialLoad") || createInitialCommercialState();
  }

  save(state) {
    this.exec("commercialSave", { state: clone(state) });
    return true;
  }
}

function createPostgresCommercialRepository({ dataDir, databaseUrl, schemaPath }) {
  return new PostgresCommercialRepository({
    databaseUrl,
    schemaPath,
    legacyDataFile: join(dataDir, "commercial_db.json"),
  });
}

module.exports = {
  PostgresCommercialRepository,
  createPostgresCommercialRepository,
};
