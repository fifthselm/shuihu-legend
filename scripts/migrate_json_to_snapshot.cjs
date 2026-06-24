const { mkdirSync, writeFileSync } = require("fs");
const { join, dirname } = require("path");
const { createGameDataRepository } = require("../server/repositories/gameDataRepository.cjs");

const ROOT = process.cwd();
const DATA_DIR = join(ROOT, "server", "data");
const OUTPUT_PATH = join(DATA_DIR, "public_beta_migration_snapshot.json");

function main() {
  const repository = createGameDataRepository(DATA_DIR);
  const state = repository.loadState();
  const commercial = repository.readCommercialSnapshot();
  const snapshot = repository.buildMigrationSnapshot({
    state,
    commercial,
    generatedAt: Date.now(),
  });

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2), "utf8");
  process.stdout.write(`migration snapshot written: ${OUTPUT_PATH}\n`);
  process.stdout.write(`players=${snapshot.summary.players} orders=${snapshot.summary.commercialOrders} guilds=${snapshot.summary.guilds}\n`);
}

main();
