/**
 * 水浒好汉传 - 配置加载器
 *
 * 使用方式：
 *   import { loadConfig } from './src/config/loader.js';
 *   const heroes = await loadConfig('heroes');
 *
 * 优先从 window.ShuihuGame.config[name] 读取（服务端注入），
 * 否则 fetch 加载对应的 JSON 文件。
 */

const CONFIG_BASE = (() => {
  // 尝试自动检测 base URL
  if (typeof document !== "undefined" && document.currentScript) {
    const scriptSrc = document.currentScript.src;
    const idx = scriptSrc.lastIndexOf("/");
    if (idx >= 0) return scriptSrc.substring(0, idx);
  }
  return "./src/config";
})();

const VALID_CONFIGS = [
  "heroes",
  "equipment",
  "stages",
  "pets",
  "resonance",
  "economy",
];

/**
 * 加载指定名称的配置文件
 * @param {string} name - 配置名称（heroes/equipment/stages/pets/resonance/economy）
 * @returns {Promise<object>} 配置数据
 */
export function loadConfig(name) {
  if (!VALID_CONFIGS.includes(name)) {
    return Promise.reject(new Error(`未知的配置名称: ${name}，允许的值: ${VALID_CONFIGS.join(", ")}`));
  }

  // 优先从服务端注入的全局对象读取
  if (
    typeof window !== "undefined" &&
    window.ShuihuGame &&
    window.ShuihuGame.config &&
    window.ShuihuGame.config[name]
  ) {
    return Promise.resolve(window.ShuihuGame.config[name]);
  }

  // 否则 fetch JSON 文件
  const url = `${CONFIG_BASE}/${name}.json`;
  return fetch(url)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`加载配置失败: ${name} (HTTP ${response.status})`);
      }
      return response.json();
    });
}

/**
 * 批量加载多个配置
 * @param {string[]} names - 配置名称数组
 * @returns {Promise<object>} { heroes, equipment, ... }
 */
export function loadConfigs(names) {
  const list = Array.isArray(names) ? names : VALID_CONFIGS;
  const promises = list.map((name) =>
    loadConfig(name).then((data) => [name, data])
  );
  return Promise.all(promises).then((entries) => Object.fromEntries(entries));
}

/**
 * 加载所有配置
 * @returns {Promise<object>} 包含所有配置的对象
 */
export function loadAllConfigs() {
  return loadConfigs(VALID_CONFIGS);
}
