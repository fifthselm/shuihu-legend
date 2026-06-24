const { existsSync, readFileSync } = require("fs");
const { join, resolve } = require("path");
const { createGameDataRepository } = require("../server/repositories/gameDataRepository.cjs");
const {
  createDatabaseBackup,
  findLatestMigrationManifest,
  getSqliteTableCounts,
  initializeSqliteDatabase,
  migrateSnapshotToSqlite,
  openSqliteDatabase,
  resolveDatabaseConfig,
  restoreDatabaseBackup,
  writeMigrationManifest,
} = require("../server/repositories/databaseRuntime.cjs");

const ROOT = process.cwd();

function usage() {
  return [
    "Usage:",
    "  node scripts/migrate_json_to_database.cjs [--data-dir server/data] [--database server/data/public_beta.sqlite]",
    "  node scripts/migrate_json_to_database.cjs --init-only",
    "  node scripts/migrate_json_to_database.cjs --rollback <manifest.json>",
    "  node scripts/migrate_json_to_database.cjs --rollback-latest",
    "",
    "Options:",
    "  --json              Print machine-readable JSON only.",
    "  --no-backup         Skip backup manifest creation for repeat/idempotency checks.",
    "  --schema <path>     Override schema path.",
    "  --backup-dir <dir>  Override migration manifest/backup directory.",
    "  --database-url <u>  Override DATABASE_URL for this run.",
  ].join("\n");
}

function parseArgs(argv) {
  const options = {
    backupDir: "",
    database: "",
    databaseUrl: "",
    dataDir: join(ROOT, "server", "data"),
    initOnly: false,
    json: false,
    noBackup: false,
    rollback: "",
    rollbackLatest: false,
    schema: join(ROOT, "server", "schema.sql"),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--no-backup") {
      options.noBackup = true;
    } else if (arg === "--init-only") {
      options.initOnly = true;
    } else if (arg === "--rollback-latest") {
      options.rollbackLatest = true;
    } else if (arg === "--rollback") {
      options.rollback = argv[index + 1] || "latest";
      index += 1;
    } else if (arg === "--data-dir") {
      options.dataDir = resolve(argv[index + 1]);
      index += 1;
    } else if (arg === "--database") {
      options.database = resolve(argv[index + 1]);
      index += 1;
    } else if (arg === "--database-url") {
      options.databaseUrl = argv[index + 1] || "";
      index += 1;
    } else if (arg === "--schema") {
      options.schema = resolve(argv[index + 1]);
      index += 1;
    } else if (arg === "--backup-dir") {
      options.backupDir = resolve(argv[index + 1]);
      index += 1;
    } else {
      throw new Error(`unknown argument: ${arg}\n${usage()}`);
    }
  }

  options.dataDir = resolve(options.dataDir);
  options.backupDir = options.backupDir || join(options.dataDir, "migrations");
  return options;
}

function resolveSqliteTarget(options) {
  const env = { ...process.env };
  if (options.databaseUrl) env.DATABASE_URL = options.databaseUrl;
  if (options.database) env.DATABASE_URL = `sqlite:${options.database}`;
  const config = resolveDatabaseConfig({ dataDir: options.dataDir, env });
  if (!config.ready) {
    throw new Error(config.reason || "database config is not ready");
  }
  if (config.dialect !== "sqlite") {
    throw new Error("JSON migration currently executes locally against SQLite. Export the generated schema for PostgreSQL rollout.");
  }
  return config.databasePath;
}

function emit(options, payload, humanLines = []) {
  if (options.json) {
    process.stdout.write(`${JSON.stringify(payload)}\n`);
    return;
  }
  for (const line of humanLines) process.stdout.write(`${line}\n`);
}

function readManifest(manifestPath) {
  if (!manifestPath || !existsSync(manifestPath)) {
    throw new Error(`migration manifest not found: ${manifestPath}`);
  }
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function runRollback(options) {
  const manifestPath = options.rollbackLatest || options.rollback === "latest"
    ? findLatestMigrationManifest(options.backupDir)
    : resolve(options.rollback);
  const manifest = readManifest(manifestPath);
  const result = restoreDatabaseBackup({
    databasePath: manifest.databasePath,
    backupPath: manifest.backup?.backupPath || "",
    hadDatabase: !!manifest.backup?.hadDatabase,
  });
  emit(options, {
    ok: true,
    action: "rollback",
    manifestPath,
    databasePath: manifest.databasePath,
    ...result,
  }, [
    `rollback complete: ${manifestPath}`,
    `database=${manifest.databasePath}`,
    result.removedDatabase ? "database removed because it did not exist before migration" : "database restored from backup",
  ]);
}

function tableCounts(databasePath) {
  const db = openSqliteDatabase(databasePath);
  try {
    return getSqliteTableCounts(db);
  } finally {
    db.close();
  }
}

function runInitOnly(options) {
  const databasePath = resolveSqliteTarget(options);
  initializeSqliteDatabase({ databasePath, schemaPath: options.schema });
  const counts = tableCounts(databasePath);
  emit(options, {
    ok: true,
    action: "init",
    databasePath,
    tableCounts: counts,
  }, [
    `database initialized: ${databasePath}`,
    `tables=${Object.keys(counts).filter((key) => counts[key] !== null).length}`,
  ]);
}

function runMigration(options) {
  const databasePath = resolveSqliteTarget(options);
  const repository = createGameDataRepository(options.dataDir);
  const state = repository.loadState();
  const commercial = repository.readCommercialSnapshot();
  const startedAt = Date.now();
  const runId = `run_${startedAt}_${Math.random().toString(16).slice(2)}`;
  const snapshot = repository.buildMigrationSnapshot({
    state,
    commercial,
    generatedAt: startedAt,
  });

  const backup = options.noBackup
    ? { hadDatabase: existsSync(databasePath), backupPath: "" }
    : createDatabaseBackup({ databasePath, backupDir: options.backupDir, runId });
  const result = migrateSnapshotToSqlite({
    databasePath,
    schemaPath: options.schema,
    snapshot,
    runId,
    source: "server/data-json",
    startedAt,
  });

  const manifestPath = options.noBackup ? "" : join(options.backupDir, `migration_${runId}.json`);
  const manifest = {
    runId,
    databasePath,
    schemaPath: options.schema,
    dataDir: options.dataDir,
    backup,
    result,
    createdAt: Date.now(),
  };
  if (!options.noBackup) writeMigrationManifest({ manifestPath, manifest });

  emit(options, {
    ok: true,
    action: "migrate",
    manifestPath,
    ...manifest,
  }, [
    `migration applied: ${databasePath}`,
    manifestPath ? `manifest=${manifestPath}` : "manifest skipped (--no-backup)",
    `players=${result.tableCounts.players} saves=${result.tableCounts.saves} orders=${result.tableCounts.orders}`,
    `mail=${result.tableCounts.mail} guilds=${result.tableCounts.guilds} friends=${result.tableCounts.friends}`,
  ]);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  if (options.rollback || options.rollbackLatest) {
    runRollback(options);
    return;
  }
  if (options.initOnly) {
    runInitOnly(options);
    return;
  }
  runMigration(options);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
