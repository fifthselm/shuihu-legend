const { resolveDatabaseConfig } = require("./repositories/databaseRuntime.cjs");

const CONFIG_CHANNEL_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function readString(env, key, fallback = "") {
  const raw = env && Object.prototype.hasOwnProperty.call(env, key) ? env[key] : fallback;
  return String(raw == null ? fallback : raw).trim();
}

function parsePort(value, fallback = 8787) {
  const next = Number(value);
  if (!Number.isInteger(next) || next <= 0 || next > 65535) return fallback;
  return next;
}

function collectPrefixedEnv(env, prefix) {
  const keys = Object.keys(env || {}).filter((key) => key.startsWith(prefix));
  return {
    prefix,
    keys: keys.sort(),
    configured: keys.length > 0,
  };
}

function validatePublicOrigin(rawValue, errors) {
  if (!rawValue) return "";
  try {
    const parsed = new URL(rawValue);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      errors.push("PUBLIC_ORIGIN must start with http:// or https://");
      return "";
    }
    return parsed.origin;
  } catch (_error) {
    errors.push("PUBLIC_ORIGIN must be a valid absolute URL");
    return "";
  }
}

function resolveRuntimeConfig({ dataDir, env = process.env, port } = {}) {
  const resolvedPort = parsePort(port || env.PORT, 8787);
  const nodeEnv = readString(env, "NODE_ENV", "development").toLowerCase() || "development";
  const errors = [];
  const warnings = [];
  const databaseConfig = resolveDatabaseConfig({ dataDir, env });

  if (!databaseConfig.ready) {
    errors.push(databaseConfig.reason || "DATABASE_URL is not ready");
  }

  const adminToken = readString(env, "ADMIN_TOKEN", "");
  if (nodeEnv === "production" && !adminToken) {
    errors.push("ADMIN_TOKEN is required in production.");
  } else if (!adminToken) {
    warnings.push("ADMIN_TOKEN is not configured; admin routes are open inside this process.");
  }

  const rawPublicOrigin = readString(env, "PUBLIC_ORIGIN", "");
  let publicOrigin = validatePublicOrigin(rawPublicOrigin, errors);
  if (!publicOrigin) {
    if (rawPublicOrigin) {
      publicOrigin = "";
    } else if (nodeEnv === "production") {
      errors.push("PUBLIC_ORIGIN is required in production.");
    } else {
      publicOrigin = `http://localhost:${resolvedPort}`;
      warnings.push(`PUBLIC_ORIGIN is not configured; defaulting to ${publicOrigin}.`);
    }
  }

  const configChannel = readString(env, "CONFIG_CHANNEL", "public_beta").toLowerCase();
  if (!CONFIG_CHANNEL_PATTERN.test(configChannel)) {
    errors.push("CONFIG_CHANNEL must match /^[a-z0-9][a-z0-9_-]{0,63}$/.");
  } else if (!readString(env, "CONFIG_CHANNEL", "")) {
    warnings.push(`CONFIG_CHANNEL is not configured; defaulting to ${configChannel}.`);
  }

  const jwtSecret = readString(env, "JWT_SECRET", "");
  if (nodeEnv === "production" && !jwtSecret) {
    errors.push("JWT_SECRET is required in production.");
  } else if (!jwtSecret) {
    warnings.push("JWT_SECRET is not configured; guest token auth remains non-JWT.");
  }

  const wechatEnv = collectPrefixedEnv(env, "PAY_WECHAT_");
  const alipayEnv = collectPrefixedEnv(env, "PAY_ALIPAY_");
  if (nodeEnv === "production" && !wechatEnv.configured && !alipayEnv.configured) {
    warnings.push("PAY_WECHAT_* / PAY_ALIPAY_* are not configured; only sandbox payment flow is available.");
  }

  return {
    ready: errors.length === 0,
    env,
    port: resolvedPort,
    nodeEnv,
    adminToken,
    publicOrigin,
    configChannel,
    jwtSecretConfigured: !!jwtSecret,
    paymentProviders: {
      wechat: wechatEnv,
      alipay: alipayEnv,
    },
    databaseConfig,
    errors,
    warnings,
  };
}

function summarizeRuntimeConfig(runtimeConfig) {
  return {
    ready: !!runtimeConfig?.ready,
    nodeEnv: runtimeConfig?.nodeEnv || "development",
    port: runtimeConfig?.port || 8787,
    publicOrigin: runtimeConfig?.publicOrigin || "",
    configChannel: runtimeConfig?.configChannel || "",
    adminTokenConfigured: !!runtimeConfig?.adminToken,
    jwtSecretConfigured: !!runtimeConfig?.jwtSecretConfigured,
    database: {
      dialect: runtimeConfig?.databaseConfig?.dialect || "",
      ready: !!runtimeConfig?.databaseConfig?.ready,
      databasePath: runtimeConfig?.databaseConfig?.databasePath || "",
      reason: runtimeConfig?.databaseConfig?.reason || "",
    },
    payments: {
      wechatConfigured: !!runtimeConfig?.paymentProviders?.wechat?.configured,
      alipayConfigured: !!runtimeConfig?.paymentProviders?.alipay?.configured,
      wechatKeys: runtimeConfig?.paymentProviders?.wechat?.keys || [],
      alipayKeys: runtimeConfig?.paymentProviders?.alipay?.keys || [],
    },
    warnings: runtimeConfig?.warnings || [],
    errors: runtimeConfig?.errors || [],
  };
}

module.exports = {
  resolveRuntimeConfig,
  summarizeRuntimeConfig,
};
