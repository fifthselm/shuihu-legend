/**
 * 水浒好汉传 - 配置加载器
 *
 * 优先从 window.ShuihuGame.config[name] 读取服务端或宿主注入的配置，
 * 否则读取 manifest，再按 manifest 中登记的路径加载配置文件。
 */

const DEFAULT_CONFIGS = [
  "heroes",
  "equipment",
  "stages",
  "pets",
  "resonance",
  "economy",
];
export const DEFAULT_CLIENT_VERSION = "1.5.6";
export const DEFAULT_CONFIG_VERSION = "v1.7.0";

const LOCAL_MANIFEST_URL = new URL("../../configs/manifest.json", import.meta.url).toString();
const FALLBACK_FILE_URLS = Object.fromEntries(
  DEFAULT_CONFIGS.map((name) => [name, new URL(`./${name}.json`, import.meta.url).toString()]),
);

let manifestPromise = null;

function getInjectedGameRoot() {
  return typeof window !== "undefined" ? window.ShuihuGame || null : null;
}

function normalizeManifest(rawManifest) {
  const files = Array.isArray(rawManifest?.files)
    ? rawManifest.files
        .filter((file) => file && typeof file.name === "string")
        .map((file) => ({
          ...file,
          stem: file.name.replace(/\.json$/i, ""),
        }))
    : [];

  return {
    ...rawManifest,
    clientVersion: rawManifest?.clientVersion || DEFAULT_CLIENT_VERSION,
    minClientVersion: rawManifest?.minClientVersion || rawManifest?.clientVersion || DEFAULT_CLIENT_VERSION,
    configVersion:
      rawManifest?.configVersion
      || rawManifest?.currentConfigVersion
      || DEFAULT_CONFIG_VERSION,
    currentConfigVersion:
      rawManifest?.currentConfigVersion
      || rawManifest?.configVersion
      || DEFAULT_CONFIG_VERSION,
    minConfigVersion:
      rawManifest?.minConfigVersion
      || rawManifest?.currentConfigVersion
      || rawManifest?.configVersion
      || DEFAULT_CONFIG_VERSION,
    files,
  };
}

function buildFallbackManifest() {
  return normalizeManifest({
    clientVersion: DEFAULT_CLIENT_VERSION,
    minClientVersion: DEFAULT_CLIENT_VERSION,
    configVersion: DEFAULT_CONFIG_VERSION,
    currentConfigVersion: DEFAULT_CONFIG_VERSION,
    minConfigVersion: DEFAULT_CONFIG_VERSION,
    files: DEFAULT_CONFIGS.map((name) => ({
      name: `${name}.json`,
      url: FALLBACK_FILE_URLS[name],
    })),
  });
}

export async function loadManifest() {
  const injectedManifest =
    getInjectedGameRoot()?.manifest ||
    getInjectedGameRoot()?.configManifest;

  if (injectedManifest) {
    return normalizeManifest(injectedManifest);
  }

  if (!manifestPromise) {
    manifestPromise = fetch(LOCAL_MANIFEST_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`加载 manifest 失败 (HTTP ${response.status})`);
        }
        return response.json();
      })
      .then(normalizeManifest)
      .catch(() => buildFallbackManifest());
  }

  return manifestPromise;
}

function assertConfigName(name, manifest) {
  const manifestNames = new Set((manifest?.files || []).map((file) => file.stem));
  const allowed = manifestNames.size > 0 ? [...manifestNames] : DEFAULT_CONFIGS;
  if (!allowed.includes(name)) {
    throw new Error(`未知的配置名称: ${name}，允许的值: ${allowed.join(", ")}`);
  }
}

function resolveConfigUrl(name, manifest) {
  const entry = manifest?.files?.find((file) => file.stem === name);
  if (entry?.url) {
    return new URL(entry.url, globalThis.location?.href || LOCAL_MANIFEST_URL).toString();
  }
  return FALLBACK_FILE_URLS[name];
}

function normalizeEconomyConfig(data) {
  if (!data || typeof data !== "object") return data;

  const resources = Array.isArray(data.resources) ? data.resources : [];
  const silverCurve = Array.isArray(data.silverCurve)
    ? data.silverCurve
    : Array.isArray(data.silver_curve)
      ? data.silver_curve.map((item) => ({
          ...item,
          basePerHour: item.base_per_hour,
          buildingBonus: item.building_bonus,
          monthlyCardBonus: item.monthly_card_bonus,
          withCardPerHour: item.with_card_per_hour,
          online8hIncome: item.online_8h_income,
          offline12hIncome: item.offline_12h_income,
        }))
      : [];
  const costItems = Array.isArray(data.costItems)
    ? data.costItems
    : Array.isArray(data.cost_items)
      ? data.cost_items.map((item) => ({
          ...item,
          levelRange: item.level_range,
        }))
      : [];

  return {
    ...data,
    resources_legacy: data.resources_legacy || resources.map((item, index) => ({
      id: item.id || `resource_${String(index + 1).padStart(2, "0")}`,
      ...item,
      mainSources: item.mainSources || item.main_sources || [],
      mainSinks: item.mainSinks || item.main_sinks || [],
      dailyEstimateNormal: item.dailyEstimateNormal || null,
      dailyEstimateHeavy: item.dailyEstimateHeavy || null,
    })),
    silver_curve: data.silver_curve || silverCurve.map((item) => ({
      ...item,
      base_per_hour: item.base_per_hour ?? item.basePerHour ?? 0,
      building_bonus: item.building_bonus ?? item.buildingBonus ?? "",
      monthly_card_bonus: item.monthly_card_bonus ?? item.monthlyCardBonus ?? "",
      with_card_per_hour: item.with_card_per_hour ?? item.withCardPerHour ?? 0,
      online_8h_income: item.online_8h_income ?? item.online8hIncome ?? 0,
      offline_12h_income: item.offline_12h_income ?? item.offline12hIncome ?? 0,
    })),
    silverCurve,
    cost_items: data.cost_items || costItems.map((item) => ({
      ...item,
      level_range: item.level_range ?? item.levelRange ?? "",
    })),
    costItems,
  };
}

function normalizeConfig(name, data) {
  if (name === "economy") {
    return normalizeEconomyConfig(data);
  }
  return data;
}

export function getManifestVersionInfo(manifest) {
  const normalizedManifest = normalizeManifest(manifest || {});
  return {
    clientVersion: normalizedManifest.clientVersion,
    minClientVersion: normalizedManifest.minClientVersion,
    configVersion: normalizedManifest.currentConfigVersion || normalizedManifest.configVersion,
    currentConfigVersion: normalizedManifest.currentConfigVersion || normalizedManifest.configVersion,
    minConfigVersion: normalizedManifest.minConfigVersion,
  };
}

export async function loadConfig(name) {
  const injectedConfig = getInjectedGameRoot()?.config?.[name];
  if (injectedConfig) {
    return normalizeConfig(name, injectedConfig);
  }

  const manifest = await loadManifest();
  assertConfigName(name, manifest);

  const response = await fetch(resolveConfigUrl(name, manifest));
  if (!response.ok) {
    throw new Error(`加载配置失败: ${name} (HTTP ${response.status})`);
  }

  return normalizeConfig(name, await response.json());
}

export async function loadConfigs(names) {
  const manifest = await loadManifest();
  const list = Array.isArray(names) ? names : (manifest.files || []).map((file) => file.stem);
  const entries = await Promise.all(
    list.map(async (name) => [name, await loadConfig(name)]),
  );
  return Object.fromEntries(entries);
}

export function loadAllConfigs() {
  return loadConfigs();
}
