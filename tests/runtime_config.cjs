const { mkdtempSync, rmSync } = require("fs");
const { join } = require("path");
const { tmpdir } = require("os");
const { resolveRuntimeConfig } = require("../server/runtimeConfig.cjs");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function main() {
  const tempRoot = mkdtempSync(join(tmpdir(), "shuihu-runtime-config-"));
  try {
    const devConfig = resolveRuntimeConfig({
      dataDir: tempRoot,
      env: {},
      port: 9001,
    });
    assert(devConfig.ready === true, "development defaults should remain bootable");
    assert(devConfig.publicOrigin === "http://localhost:9001", "development PUBLIC_ORIGIN should default to localhost");
    assert(devConfig.configChannel === "public_beta", "development CONFIG_CHANNEL should default to public_beta");
    assert(devConfig.databaseConfig.dialect === "sqlite", "development should default to sqlite");

    const prodMissing = resolveRuntimeConfig({
      dataDir: tempRoot,
      env: { NODE_ENV: "production", ADMIN_TOKEN: "admin-token", PUBLIC_ORIGIN: "https://game.example.com", JWT_SECRET: "jwt-secret" },
      port: 443,
    });
    assert(prodMissing.ready === false, "production without DATABASE_URL should be blocked");
    assert(prodMissing.errors.some((item) => item.includes("DATABASE_URL")), "missing DATABASE_URL should be reported");

    const prodInvalidOrigin = resolveRuntimeConfig({
      dataDir: tempRoot,
      env: {
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/shuihu",
        ADMIN_TOKEN: "admin-token",
        PUBLIC_ORIGIN: "notaurl",
        JWT_SECRET: "jwt-secret",
        CONFIG_CHANNEL: "public_beta",
      },
      port: 443,
    });
    assert(prodInvalidOrigin.ready === false, "invalid PUBLIC_ORIGIN should be blocked");
    assert(prodInvalidOrigin.errors.some((item) => item.includes("PUBLIC_ORIGIN")), "invalid PUBLIC_ORIGIN should be reported");

    const prodPostgresReady = resolveRuntimeConfig({
      dataDir: tempRoot,
      env: {
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/shuihu",
        ADMIN_TOKEN: "admin-token",
        PUBLIC_ORIGIN: "https://game.example.com",
        JWT_SECRET: "jwt-secret",
        CONFIG_CHANNEL: "public_beta",
      },
      port: 443,
    });
    assert(prodPostgresReady.ready === true, "postgres runtime config should be accepted once executor lands");
    assert(prodPostgresReady.databaseConfig.dialect === "postgresql", "postgres dialect should remain selected");

    process.stdout.write("[PASS] runtime config validation defaults/fail-fast\n");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

main();
