import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const WORKBOOK_PATH = path.join(ROOT, "水浒好汉传-数值平衡表V1.7.xlsx");
const OUTPUT_DIR = path.join(ROOT, "src", "config");

const SCHEMA_VERSION = "1.7.0";
const CONFIG_VERSION = `v${SCHEMA_VERSION}`;
const CLIENT_VERSION = "1.5.6";
const CONFIG_FILES = [
  "heroes.json",
  "equipment.json",
  "stages.json",
  "pets.json",
  "resonance.json",
  "economy.json",
];
const MANIFEST_PATHS = [
  path.join(ROOT, "configs", "manifest.json"),
  path.join(ROOT, "server", "manifest.json"),
];

// 好汉 ID 拼音对照表（含36天罡）
const HERO_ID_MAP = {
  宋江: "song_jiang", 卢俊义: "lu_junyi", 吴用: "wu_yong",
  公孙胜: "gongsun_sheng", 关胜: "guan_sheng", 林冲: "lin_chong",
  秦明: "qin_ming", 呼延灼: "huyan_zhuo", 花荣: "hua_rong",
  柴进: "chai_jin", 李应: "li_ying", 朱仝: "zhu_tong",
  鲁智深: "lu_zhishen", 武松: "wu_song", 董平: "dong_ping",
  张清: "zhang_qing", 杨志: "yang_zhi", 徐宁: "xu_ning",
  索超: "suo_chao", 戴宗: "dai_zong", 刘唐: "liu_tang",
  李逵: "li_kui", 史进: "shi_jin", 穆弘: "mu_hong",
  雷横: "lei_heng", 李俊: "li_jun", 阮小二: "ruan_xiaoer",
  张横: "zhang_heng", 阮小五: "ruan_xiaowu", 张顺: "zhang_shun",
  阮小七: "ruan_xiaoqi", 杨雄: "yang_xiong", 石秀: "shi_xiu",
  解珍: "xie_zhen", 解宝: "xie_bao", 燕青: "yan_qing",
};

function toNumber(val, fallback = 0) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const str = String(val ?? "").replace(/,/g, "");
  const match = str.match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : fallback;
}

function readSheet(workbook, name) {
  const sheet = workbook.Sheets[name];
  if (!sheet) throw new Error(`缺少 Sheet: ${name}`);
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: false });
}

/**
 * 从 rows 数组中查找表头行，返回以表头为 key 的对象数组。
 * 表头之后的行中，全部为空的跳过；分类标题行（只有第一列有值，其余为空）也跳过。
 */
function rowsFromHeader(rows, headerKeyword) {
  const headerIdx = rows.findIndex((row) => row != null && row.some((c) => c === headerKeyword));
  if (headerIdx < 0) throw new Error(`未找到表头关键字: ${headerKeyword}`);
  const header = rows[headerIdx].map((c) => (c == null ? "" : String(c).trim()));
  return rows
    .slice(headerIdx + 1)
    .filter((row) => row != null && row.some((c) => c !== null && c !== ""))
    .filter((row) => {
      // 排除分类标题行（如「猛兽类（12只）」）
      const nonNull = row.filter((c) => c !== null && c !== "");
      return nonNull.length > 1;
    })
    .map((row) => {
      const obj = {};
      header.forEach((key, i) => { obj[key] = row[i] ?? null; });
      return obj;
    });
}

function heroId(name, index) {
  if (name && HERO_ID_MAP[name]) return HERO_ID_MAP[name];
  return `hero_${String(index).padStart(3, "0")}`;
}

function saveJSON(filename, data) {
  const wrapped = {
    schema_version: SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    ...data,
  };
  const text = JSON.stringify(wrapped, null, 2) + "\n";
  fs.writeFileSync(path.join(OUTPUT_DIR, filename), text, "utf8");
  console.log(`  ✓ ${filename} (${Buffer.byteLength(text)} bytes)`);
}

function toRangeObject(value) {
  const match = String(value ?? "").match(/(-?\d[\d,]*)(?:\s*[~\-]\s*(-?\d[\d,]*))?/);
  if (!match) return null;
  const min = toNumber(match[1], NaN);
  const max = toNumber(match[2] ?? match[1], NaN);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min, max };
}

function createConfigFileEntry(name) {
  const filePath = path.join(OUTPUT_DIR, name);
  const content = fs.readFileSync(filePath);
  return {
    name,
    url: `/src/config/${name}`,
    hash: crypto.createHash("sha256").update(content).digest("hex"),
    size: content.byteLength,
  };
}

function writeManifest() {
  const generatedAt = Date.now();
  const manifest = {
    clientVersion: CLIENT_VERSION,
    minClientVersion: CLIENT_VERSION,
    configVersion: CONFIG_VERSION,
    currentConfigVersion: CONFIG_VERSION,
    minConfigVersion: CONFIG_VERSION,
    generatedAt,
    generatedAtIso: new Date(generatedAt).toISOString(),
    sourceWorkbook: path.basename(WORKBOOK_PATH),
    files: CONFIG_FILES.map(createConfigFileEntry),
    gray: { channel: "dev", rolloutPercent: 100 },
  };
  const text = JSON.stringify(manifest, null, 2) + "\n";
  for (const manifestPath of MANIFEST_PATHS) {
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, text, "utf8");
    console.log(`  ✓ ${path.relative(ROOT, manifestPath)} (${Buffer.byteLength(text)} bytes)`);
  }
}

function withEconomyCompat(resources, silver_curve, cost_items) {
  return {
    resources,
    silver_curve,
    cost_items,
    resources_legacy: resources.map((item, index) => ({
      id: `resource_${String(index + 1).padStart(2, "0")}`,
      ...item,
      mainSources: item.main_sources,
      mainSinks: item.main_sinks,
      dailyEstimateNormal: toRangeObject(item.daily_estimate_normal),
      dailyEstimateHeavy: toRangeObject(item.daily_estimate_heavy),
    })),
    silverCurve: silver_curve.map((item) => ({
      ...item,
      basePerHour: item.base_per_hour,
      buildingBonus: item.building_bonus,
      monthlyCardBonus: item.monthly_card_bonus,
      withCardPerHour: item.with_card_per_hour,
      online8hIncome: item.online_8h_income,
      offline12hIncome: item.offline_12h_income,
    })),
    costItems: cost_items.map((item) => ({
      ...item,
      levelRange: item.level_range,
    })),
  };
}

// ─── 好汉属性 ──────────────────────────────────────────
function exportHeroes(workbook) {
  const rows = rowsFromHeader(readSheet(workbook, "好汉属性数值"), "序号");
  const heroes = rows
    .filter((r) => Number.isFinite(toNumber(r["序号"], NaN)) && r["好汉"])
    .map((r) => {
      const order = toNumber(r["序号"]);
      const name = r["好汉"];
      return {
        id: heroId(name, order),
        order,
        name,
        rarity: r["星级"],
        role: r["定位"],
        base_force: toNumber(r["初始武力"]),
        base_constitution: toNumber(r["初始体质"]),
        base_intellect: toNumber(r["初始智谋"]),
        base_charisma: toNumber(r["初始魅力"]),
      };
    });
  saveJSON("heroes.json", { heroes });
}

// ─── 装备数值 ──────────────────────────────────────────
function exportEquipment(workbook) {
  const allRows = readSheet(workbook, "装备数值区间");

  // 装备品质表 — 只取已知的 7 种品质
  const KNOWN_QUALITIES = ["凡品", "良品", "精品", "极品", "传说", "神话", "水浒神兵"];
  const equipRows = rowsFromHeader(allRows, "品质")
    .filter((r) => KNOWN_QUALITIES.includes(r["品质"]));
  const equipment = equipRows.map((r) => ({
    quality: r["品质"],
    color: r["颜色"],
    min_level: toNumber(r["最低等级解锁"]),
    fixed_affix_count: toNumber(r["固定属性条数"]),
    random_affix_count: toNumber(r["随机词条数"]),
    stat_min: toNumber(r["基础属性下限"]),
    stat_max: toNumber(r["基础属性上限"]),
    max_enhance_multiplier: String(r["满级强化倍率"] ?? ""),
    star_cap: toNumber(r["升星上限"]),
    max_full_estimate: String(r["满星+满强化属性（估算）"] ?? ""),
    drop_source: r["掉落来源"],
  }));

  // 随机词条表
  const affixHeaderIdx = allRows.findIndex((row) => row != null && row.includes("词条类型"));
  let affixes = [];
  if (affixHeaderIdx >= 0) {
    const affixHeader = allRows[affixHeaderIdx].map((c) => (c == null ? "" : String(c).trim()));
    affixes = allRows.slice(affixHeaderIdx + 1)
      .filter((row) => row != null && row.some((c) => c !== null && c !== ""))
      .map((row) => {
        const obj = {};
        affixHeader.forEach((key, i) => { obj[key] = row[i] ?? null; });
        return {
          type: obj["词条类型"],
          min_value: obj["最小值（基础品质）"],
          max_value: obj["最大值（神话品质）"],
          category: obj["词条分类"],
          note: obj["备注"] || "",
        };
      });
  }

  saveJSON("equipment.json", { equipment, affixes });
}

// ─── 关卡难度 ──────────────────────────────────────────
function exportStages(workbook) {
  const rows = rowsFromHeader(readSheet(workbook, "关卡难度曲线"), "关卡区间");
  const stages = rows.map((r, i) => ({
    id: `stage_range_${String(i + 1).padStart(2, "0")}`,
    range: r["关卡区间"],
    chapter: r["章节"],
    recommended_power: toNumber(r["推荐战力"]),
    enemy_avg_power: toNumber(r["敌方均战力"]),
    type: r["关卡类型"],
    normal_drop_quality: r["普通掉落品质"],
    boss_drop_quality: r["BOSS掉落品质"],
    clear_reward_note: r["通关奖励说明"],
  }));
  saveJSON("stages.json", { stages });
}

// ─── 灵兽图鉴 ──────────────────────────────────────────
function exportPets(workbook) {
  const rows = rowsFromHeader(readSheet(workbook, "灵兽图鉴"), "序号");
  const pets = rows
    .filter((r) => Number.isFinite(toNumber(r["序号"], NaN)) && r["宠物名"])
    .map((r) => ({
      id: `pet_${String(toNumber(r["序号"])).padStart(3, "0")}`,
      order: toNumber(r["序号"]),
      name: r["宠物名"],
      quality: r["品质"],
      type: r["类型"],
      lore: r["来源典故"],
      stat_tendency: r["基础属性倾向"],
      acquisition: r["获取途径"],
      related_hero: r["好汉关联"] || "",
      quality_multiplier: String(r["品质倍率"] ?? ""),
    }));
  saveJSON("pets.json", { pets });
}

// ─── 兽魂共鸣 ──────────────────────────────────────────
function exportResonance(workbook) {
  const rows = rowsFromHeader(readSheet(workbook, "兽魂共鸣"), "序号");
  const resonance = rows
    .filter((r) => Number.isFinite(toNumber(r["序号"], NaN)) && r["共鸣名"])
    .map((r) => ({
      id: `resonance_${String(toNumber(r["序号"])).padStart(2, "0")}`,
      order: toNumber(r["序号"]),
      name: r["共鸣名"],
      type: r["类型"],
      condition: r["触发条件"],
      effect: r["效果"],
      note: r["设计备注"],
    }));
  saveJSON("resonance.json", { resonance });
}

// ─── 经济数据 ──────────────────────────────────────────
function exportEconomy(workbook) {
  const allRows = readSheet(workbook, "经济平衡表");

  // 资源类型 — 只取已知的 8 种资源
  const KNOWN_RESOURCES = ["银两", "将魂", "酒肉", "洗炼石", "高级洗炼石", "套装洗炼石", "突破丹", "威望"];
  const resourceRows = rowsFromHeader(allRows, "资源名");
  const resources = resourceRows
    .filter((r) => KNOWN_RESOURCES.includes(r["资源名"]))
    .map((r) => ({
      name: r["资源名"],
      type: r["类型"],
      main_sources: String(r["主要产出"] ?? "").split("/").filter(Boolean),
      main_sinks: String(r["主要消耗"] ?? "").split("/").filter(Boolean),
      daily_estimate_normal: r["每日产出估算（普通玩家）"],
      daily_estimate_heavy: r["每日产出估算（重度玩家）"],
      scarcity: r["稀缺程度"],
      note: r["备注"] || "",
    }));

  // 挂机银两曲线
  const silverHeaderIdx = allRows.findIndex((row) => row != null && row.includes("基础挂机/小时"));
  let silver_curve = [];
  if (silverHeaderIdx >= 0) {
    const header = allRows[silverHeaderIdx].map((c) => (c == null ? "" : String(c).trim()));
    silver_curve = allRows.slice(silverHeaderIdx + 1)
      .filter((row) => row != null && toNumber(row[0], -1) > 0)
      .map((row) => {
        const obj = {};
        header.forEach((key, i) => { obj[key] = row[i] ?? null; });
        return {
          player_level: toNumber(obj["玩家等级"]),
          base_per_hour: toNumber(obj["基础挂机/小时"]),
          building_bonus: obj["建筑加成(+%)"],
          monthly_card_bonus: obj["月卡加成(+%)"],
          with_card_per_hour: toNumber(obj["月卡玩家/小时"]),
          online_8h_income: toNumber(obj["8小时在线收入"]),
          offline_12h_income: toNumber(obj["12小时离线收入(×0.6)"]),
        };
      });
  }

  // 主要消耗项
  const costHeaderIdx = allRows.findIndex((row) => row != null && row.includes("消耗项目"));
  let cost_items = [];
  if (costHeaderIdx >= 0) {
    const header = allRows[costHeaderIdx].map((c) => (c == null ? "" : String(c).trim()));
    cost_items = allRows.slice(costHeaderIdx + 1)
      .filter((row) => row != null && row[0] != null)
      .map((row) => {
        const obj = {};
        header.forEach((key, i) => { obj[key] = row[i] ?? null; });
        return {
          item: obj["消耗项目"],
          level_range: obj["等级区间"],
          cost: obj["单次消耗（银两）"],
          note: obj["备注"] || "",
        };
      });
  }

  saveJSON("economy.json", withEconomyCompat(resources, silver_curve, cost_items));
}

// ─── 主流程 ────────────────────────────────────────────
function main() {
  if (!fs.existsSync(WORKBOOK_PATH)) {
    throw new Error(`Excel 文件不存在: ${WORKBOOK_PATH}`);
  }
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log("读取 Excel:", path.basename(WORKBOOK_PATH));
  const workbook = XLSX.readFile(WORKBOOK_PATH);

  console.log("\n导出配置到 src/config/ :");
  exportHeroes(workbook);
  exportEquipment(workbook);
  exportStages(workbook);
  exportPets(workbook);
  exportResonance(workbook);
  exportEconomy(workbook);
  writeManifest();

  console.log("\n✅ 全部导出完成");
}

main();
