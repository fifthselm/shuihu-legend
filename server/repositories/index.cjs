const { CommercialStore } = require("../commercial_store.cjs");
const { createJsonCommercialRepository } = require("./commercialRepository.cjs");
const { createGameDataRepository } = require("./gameDataRepository.cjs");
const { resolveDatabaseConfig } = require("./databaseRuntime.cjs");
const { createPostgresCommercialRepository } = require("./postgresCommercialRepository.cjs");
const { createPostgresGameDataRepository } = require("./postgresGameDataRepository.cjs");
const { createSqliteCommercialRepository } = require("./sqliteCommercialRepository.cjs");
const { createSqliteGameDataRepository } = require("./sqliteGameDataRepository.cjs");
const { join } = require("path");

function createServerRepositories({ dataDir, rootDir, env = process.env, databaseConfig } = {}) {
  const resolvedDatabaseConfig = databaseConfig || resolveDatabaseConfig({ dataDir, env });
  const schemaPath = join(rootDir, "server", "schema.sql");
  let commercialRepository = createJsonCommercialRepository({ dataFile: join(dataDir, "commercial_db.json") });
  let gameDataRepository = createGameDataRepository(dataDir);
  let commercialRepositoryMode = "json";
  let gameDataRepositoryMode = "json";

  if (resolvedDatabaseConfig.dialect === "sqlite" && resolvedDatabaseConfig.databasePath) {
    commercialRepository = createSqliteCommercialRepository({
      dataDir,
      databasePath: resolvedDatabaseConfig.databasePath,
      schemaPath,
    });
    gameDataRepository = createSqliteGameDataRepository({
      dataDir,
      databasePath: resolvedDatabaseConfig.databasePath,
      schemaPath,
    });
    commercialRepositoryMode = "sqlite";
    gameDataRepositoryMode = "sqlite";
  } else if (resolvedDatabaseConfig.dialect === "postgresql" && resolvedDatabaseConfig.databaseUrl) {
    commercialRepository = createPostgresCommercialRepository({
      dataDir,
      databaseUrl: resolvedDatabaseConfig.databaseUrl,
      schemaPath,
    });
    gameDataRepository = createPostgresGameDataRepository({
      dataDir,
      databaseUrl: resolvedDatabaseConfig.databaseUrl,
      schemaPath,
    });
    commercialRepositoryMode = "postgresql";
    gameDataRepositoryMode = "postgresql";
  }

  return {
    databaseConfig: resolvedDatabaseConfig,
    commercialRepositoryMode,
    gameDataRepositoryMode,
    gameDataRepository,
    commercialStore: new CommercialStore({ dataDir, rootDir, repository: commercialRepository }),
  };
}

module.exports = {
  createServerRepositories,
};
