// 水浒好汉传 V1.8.0 — 装备熔炼系统
// 垃圾装备回收：3件同品质→1件同品质 / 5件同品质→1件高一级品质(80%)

import { normalizeState, getEquipment } from "./state.js";

// 品质链
const QUALITY_ORDER = ['common', 'good', 'rare', 'epic', 'legend'];

// 品质银两系数
const QUALITY_COEFFICIENT = {
  common: 1,
  good: 2,
  rare: 3,
  epic: 5,
  legend: 8,
};

// 品质中文映射
const SMELT_QUALITY_TEXT = {
  common: '凡品',
  good: '良品',
  rare: '精良',
  epic: '稀有',
  legend: '传说',
};

// 各品质装备池（熔炼产出模板）
const EQUIP_POOLS = {
  common: [
    { id: 'smelt_common_01', name: '粗铁刀', stat_type: 'atk', base_value: 15, label: '攻+15' },
    { id: 'smelt_common_02', name: '木盾牌', stat_type: 'def', base_value: 12, label: '防+12' },
    { id: 'smelt_common_03', name: '布衫', stat_type: 'hp', base_value: 30, label: 'HP+30' },
    { id: 'smelt_common_04', name: '草鞋', stat_type: 'spd', base_value: 2, label: '速+2' },
    { id: 'smelt_common_05', name: '铁枪', stat_type: 'atk', base_value: 18, label: '攻+18' },
  ],
  good: [
    { id: 'smelt_good_01', name: '铁脊矛', stat_type: 'atk', base_value: 40, label: '攻+40' },
    { id: 'smelt_good_02', name: '枣木槊', stat_type: 'atk', base_value: 38, label: '攻+38' },
    { id: 'smelt_good_03', name: '水磨禅杖', stat_type: 'hp', base_value: 120, label: 'HP+120' },
    { id: 'smelt_good_04', name: '熟铜甲', stat_type: 'def', base_value: 40, label: '防+40' },
    { id: 'smelt_good_05', name: '快靴', stat_type: 'spd', base_value: 5, label: '速+5' },
  ],
  rare: [
    { id: 'smelt_rare_01', name: '蟠龙枪', stat_type: 'atk', base_value: 80, label: '攻+80' },
    { id: 'smelt_rare_02', name: '韦陀杵', stat_type: 'hp', base_value: 220, label: 'HP+220' },
    { id: 'smelt_rare_03', name: '混铁甲', stat_type: 'def', base_value: 65, label: '防+65' },
    { id: 'smelt_rare_04', name: '黄骠马', stat_type: 'spd', base_value: 9, label: '速+9' },
    { id: 'smelt_rare_05', name: '金创药', stat_type: 'hp', base_value: 250, label: 'HP+250' },
  ],
  epic: [
    { id: 'smelt_epic_01', name: '方天画戟', stat_type: 'atk', base_value: 140, label: '攻+140' },
    { id: 'smelt_epic_02', name: '九环锡杖', stat_type: 'hp', base_value: 380, label: 'HP+380' },
    { id: 'smelt_epic_03', name: '麒麟金甲', stat_type: 'def', base_value: 100, label: '防+100' },
    { id: 'smelt_epic_04', name: '赤兔马', stat_type: 'spd', base_value: 14, label: '速+14' },
    { id: 'smelt_epic_05', name: '八宝玲珑塔', stat_type: 'team_atk_pct', base_value: 7, label: '全队攻+7%' },
  ],
  legend: [
    { id: 'smelt_legend_01', name: '青龙偃月刀', stat_type: 'atk', base_value: 220, label: '攻+220' },
    { id: 'smelt_legend_02', name: '九霄龙吟枪', stat_type: 'atk', base_value: 210, label: '攻+210' },
    { id: 'smelt_legend_03', name: '天罡宝甲', stat_type: 'def', base_value: 160, label: '防+160' },
    { id: 'smelt_legend_04', name: '紫金冠', stat_type: 'hp', base_value: 580, label: 'HP+580' },
    { id: 'smelt_legend_05', name: '八卦阵图', stat_type: 'team_atk_pct', base_value: 10, label: '全队攻+10%' },
  ],
};

// 熔炼ID序列号
let _smeltSerial = 0;

function generateSmeltId(quality) {
  _smeltSerial++;
  return `smelt_${Date.now().toString(36)}_${_smeltSerial}`;
}

export function getSmeltQualityText(quality) {
  return SMELT_QUALITY_TEXT[quality] || quality;
}

/**
 * 获取熔炼费用
 * @param {string} quality - 装备品质
 * @param {string} mode - 'same' 或 'upgrade'
 * @returns {number}
 */
export function getSmeltCost(quality) {
  const coeff = QUALITY_COEFFICIENT[quality] || 1;
  return coeff * 200;
}

/**
 * 检查装备是否可熔炼，返回按品质分组的可熔炼信息
 * @param {Array} equipment - 装备列表
 * @returns {{ smeltable: boolean, sameGroups: Array, upgradeGroups: Array }}
 */
export function canSmelt(equipment) {
  if (!Array.isArray(equipment)) return { smeltable: false, sameGroups: [], upgradeGroups: [] };

  const groups = {};
  for (const equip of equipment) {
    const q = equip.quality;
    if (!QUALITY_ORDER.includes(q)) continue;
    if (!groups[q]) groups[q] = [];
    groups[q].push(equip);
  }

  const sameGroups = [];
  const upgradeGroups = [];

  for (const [quality, equips] of Object.entries(groups)) {
    if (equips.length >= 3) {
      sameGroups.push({
        quality,
        equips,
        count: equips.length,
        smeltCount: Math.floor(equips.length / 3),
      });
    }
    // 升级熔炼需要5件且不能是最高品质
    if (equips.length >= 5 && quality !== 'legend') {
      const qIdx = QUALITY_ORDER.indexOf(quality);
      upgradeGroups.push({
        quality,
        targetQuality: QUALITY_ORDER[qIdx + 1],
        equips,
        count: equips.length,
        smeltCount: Math.floor(equips.length / 5),
      });
    }
  }

  return {
    smeltable: sameGroups.length > 0 || upgradeGroups.length > 0,
    sameGroups,
    upgradeGroups,
  };
}

/**
 * 从装备池中随机选取结果装备
 * @param {string} quality - 目标品质
 * @param {Array} inputEquips - 输入装备列表（用于避免同名）
 * @returns {Object} 装备模板
 */
function pickResultEquip(quality, inputEquips) {
  const pool = EQUIP_POOLS[quality] || [];
  const inputNames = new Set(inputEquips.map(e => e.name));
  const candidates = pool.filter(p => !inputNames.has(p.name));
  const usePool = candidates.length > 0 ? candidates : pool;
  return usePool[Math.floor(Math.random() * usePool.length)];
}

/**
 * 计算返还经验值总和
 * @param {Array} equips - 装备列表
 * @returns {number}
 */
function calcExpReturn(equips) {
  let total = 0;
  for (const e of equips) {
    if (typeof e.exp === 'number') total += e.exp;
  }
  return total;
}

/**
 * 预览熔炼结果（自动根据数量判断模式：3件=same, 5件=upgrade）
 * @param {Array} equips - 装备列表
 * @returns {{ success: boolean, mode?: string, cost?: number, result?: Object, successRate?: number, materials?: Array, error?: string }}
 */
export function previewSmelt(equips) {
  if (!Array.isArray(equips)) {
    return { success: false, error: '参数错误' };
  }

  const count = equips.length;
  let mode;
  if (count === 3) mode = 'same';
  else if (count === 5) mode = 'upgrade';
  else return { success: false, error: '请选择3件（同品质回收）或5件（升级熔炼）装备' };

  const quality = equips[0].quality;
  if (!equips.every(e => e.quality === quality)) {
    return { success: false, error: '装备品质必须相同' };
  }

  const cost = getSmeltCost(quality);
  const inputNames = equips.map(e => e.name);

  if (mode === 'same') {
    const qIdx = QUALITY_ORDER.indexOf(quality);
    if (qIdx < 0) return { success: false, error: '未知品质' };

    const pool = EQUIP_POOLS[quality];
    if (!pool || pool.length === 0) {
      return { success: false, error: '该品质无可用装备模板' };
    }

    const inputNamesSet = new Set(inputNames);
    const candidates = pool.filter(p => !inputNamesSet.has(p.name));
    const usePool = candidates.length > 0 ? candidates : pool;
    const pickCount = Math.min(3, usePool.length);
    const pickedSamples = [];
    const shuffled = [...usePool].sort(() => Math.random() - 0.5);
    for (let i = 0; i < pickCount; i++) {
      pickedSamples.push(shuffled[i]);
    }

    return {
      success: true,
      mode: 'same',
      cost,
      successRate: 100,
      materials: equips.map(e => ({ id: e.id, name: e.name, quality: e.quality })),
      resultSamples: pickedSamples.map(p => ({
        name: p.name,
        quality,
        level: 1,
        owner: '未穿戴',
        stat: p.label,
        fixed_affixes: [{ type: p.stat_type, value: p.base_value, label: p.label }],
        random_affixes: [],
      })),
    };
  } else {
    // upgrade mode
    const qIdx = QUALITY_ORDER.indexOf(quality);
    if (qIdx < 0 || qIdx >= QUALITY_ORDER.length - 1) {
      return { success: false, error: '该品质已达上限，无法升级熔炼' };
    }

    const targetQuality = QUALITY_ORDER[qIdx + 1];
    const pool = EQUIP_POOLS[targetQuality];
    if (!pool || pool.length === 0) {
      return { success: false, error: '目标品质无可用装备模板' };
    }

    const inputNamesSet = new Set(inputNames);
    const candidates = pool.filter(p => !inputNamesSet.has(p.name));
    const usePool = candidates.length > 0 ? candidates : pool;
    const pickCount = Math.min(3, usePool.length);
    const pickedSamples = [];
    const shuffled = [...usePool].sort(() => Math.random() - 0.5);
    for (let i = 0; i < pickCount; i++) {
      pickedSamples.push(shuffled[i]);
    }

    return {
      success: true,
      mode: 'upgrade',
      cost,
      successRate: 80,
      materials: equips.map(e => ({ id: e.id, name: e.name, quality: e.quality })),
      targetQuality,
      resultSamples: pickedSamples.map(p => ({
        name: p.name,
        quality: targetQuality,
        level: 1,
        owner: '未穿戴',
        stat: p.label,
        fixed_affixes: [{ type: p.stat_type, value: p.base_value, label: p.label }],
        random_affixes: [],
      })),
    };
  }
}

/**
 * 执行熔炼操作
 * @param {Object} state - 游戏状态
 * @param {Array} equipIds - 装备ID列表（3件或5件）
 * @returns {{ success: boolean, newState?: Object, newEquip?: Object, consumedNames?: Array, cost?: number, mode?: string, returnedItems?: Array, error?: string }}
 */
export function executeSmelt(state, equipIds) {
  if (!Array.isArray(equipIds) || (equipIds.length !== 3 && equipIds.length !== 5)) {
    return { success: false, error: '请选择3件或5件装备' };
  }

  const s = normalizeState(state);
  const equipment = getEquipment(s);
  const mode = equipIds.length === 3 ? 'same' : 'upgrade';

  // 验证装备存在且未被穿戴
  const equips = equipment.filter(e => equipIds.includes(e.id));
  if (equips.length !== equipIds.length) {
    return { success: false, error: '部分选中装备不存在' };
  }

  // 检查是否有装备已穿戴
  const wornEquip = equips.find(e => e.owner && e.owner !== '未穿戴');
  if (wornEquip) {
    return { success: false, error: `「${wornEquip.name}」已穿戴，请先卸下` };
  }

  const quality = equips[0].quality;
  if (!equips.every(e => e.quality === quality)) {
    return { success: false, error: '装备品质必须相同' };
  }

  const cost = getSmeltCost(quality);
  if (s.resources.silver < cost) {
    return { success: false, error: '银两不足' };
  }

  const preview = previewSmelt(equips);
  if (!preview.success) {
    return { success: false, error: preview.error };
  }

  // 消耗银两
  let newState = {
    ...s,
    resources: { ...s.resources, silver: s.resources.silver - cost },
  };

  // 返还经验值
  const expReturn = calcExpReturn(equips);
  if (expReturn > 0) {
    newState.resources = { ...newState.resources, exp: (newState.resources.exp || 0) + expReturn };
  }

  // 从装备列表移除熔炼材料
  const remainingEquip = equipment.filter(e => !equipIds.includes(e.id));
  const consumedNames = equips.map(e => e.name);

  if (mode === 'same') {
    // 3件同品质 → 1件随机同品质（100%成功）
    const picked = pickResultEquip(quality, equips);
    const newEquip = {
      id: generateSmeltId(quality),
      name: picked.name,
      quality,
      level: 1,
      owner: '未穿戴',
      stat: picked.label,
      fixed_affixes: [{ type: picked.stat_type, value: picked.base_value, label: picked.label }],
      random_affixes: [],
    };
    remainingEquip.push(newEquip);
    newState = { ...newState, equipment: remainingEquip };

    return {
      success: true,
      mode: 'same',
      newState,
      newEquip,
      consumedNames,
      cost,
      expReturn,
    };
  } else {
    // 5件同品质 → 1件高一级品质（80%成功率）
    const roll = Math.random() * 100;
    const success = roll < 80;

    if (success) {
      const qIdx = QUALITY_ORDER.indexOf(quality);
      const targetQuality = QUALITY_ORDER[qIdx + 1];
      const picked = pickResultEquip(targetQuality, equips);
      const newEquip = {
        id: generateSmeltId(targetQuality),
        name: picked.name,
        quality: targetQuality,
        level: 1,
        owner: '未穿戴',
        stat: picked.label,
        fixed_affixes: [{ type: picked.stat_type, value: picked.base_value, label: picked.label }],
        random_affixes: [],
      };
      remainingEquip.push(newEquip);
      newState = { ...newState, equipment: remainingEquip };

      return {
        success: true,
        mode: 'upgrade',
        upgradeSuccess: true,
        newState,
        newEquip,
        consumedNames,
        cost,
        expReturn,
      };
    } else {
      // 失败：返还随机3件
      const shuffled = [...equips].sort(() => Math.random() - 0.5);
      const returned = shuffled.slice(0, 3);
      const returnedIds = new Set(returned.map(e => e.id));
      // 只有被消耗的（未返还的2件）从装备列表移除
      const keptEquipment = equipment.filter(e => !equipIds.includes(e.id) || returnedIds.has(e.id));
      newState = { ...newState, equipment: keptEquipment };

      return {
        success: true,
        mode: 'upgrade',
        upgradeSuccess: false,
        newState,
        consumedNames,
        returnedNames: returned.map(e => e.name),
        cost,
        expReturn,
      };
    }
  }
}
