// 水浒好汉传 V1.8.0 — 装备合成系统
// 3件同品质装备 → 1件下一品质装备

import { normalizeState, getEquipment } from "./state.js";

// 品质链：凡品→良品→精良→稀有→传说
const QUALITY_ORDER = ['common', 'good', 'rare', 'epic', 'legend'];

// 品质银两系数
const QUALITY_COEFFICIENT = {
  common: 1,
  good: 2,
  rare: 3,
  epic: 5,
  legend: 8,
};

// 品质中文映射（扩展 QUALITY_TEXT）
const FUSION_QUALITY_TEXT = {
  common: '凡品',
  good: '良品',
  rare: '精良',
  epic: '稀有',
  legend: '传说',
};

// 各品质装备池（用于合成结果生成）
// 同一品质内不同装备名，保证合成结果多样性
const EQUIP_POOLS = {
  good: [
    { id: 'fuse_good_01', name: '铁脊矛', stat_type: 'atk', base_value: 40, label: '攻+40' },
    { id: 'fuse_good_02', name: '枣木槊', stat_type: 'atk', base_value: 38, label: '攻+38' },
    { id: 'fuse_good_03', name: '水磨禅杖', stat_type: 'hp', base_value: 120, label: 'HP+120' },
    { id: 'fuse_good_04', name: '熟铜甲', stat_type: 'def', base_value: 40, label: '防+40' },
    { id: 'fuse_good_05', name: '快靴', stat_type: 'spd', base_value: 5, label: '速+5' },
  ],
  rare: [
    { id: 'fuse_rare_01', name: '蟠龙枪', stat_type: 'atk', base_value: 80, label: '攻+80' },
    { id: 'fuse_rare_02', name: '韦陀杵', stat_type: 'hp', base_value: 220, label: 'HP+220' },
    { id: 'fuse_rare_03', name: '混铁甲', stat_type: 'def', base_value: 65, label: '防+65' },
    { id: 'fuse_rare_04', name: '黄骠马', stat_type: 'spd', base_value: 9, label: '速+9' },
    { id: 'fuse_rare_05', name: '金创药', stat_type: 'hp', base_value: 250, label: 'HP+250' },
  ],
  epic: [
    { id: 'fuse_epic_01', name: '方天画戟', stat_type: 'atk', base_value: 140, label: '攻+140' },
    { id: 'fuse_epic_02', name: '九环锡杖', stat_type: 'hp', base_value: 380, label: 'HP+380' },
    { id: 'fuse_epic_03', name: '麒麟金甲', stat_type: 'def', base_value: 100, label: '防+100' },
    { id: 'fuse_epic_04', name: '赤兔马', stat_type: 'spd', base_value: 14, label: '速+14' },
    { id: 'fuse_epic_05', name: '八宝玲珑塔', stat_type: 'team_atk_pct', base_value: 7, label: '全队攻+7%' },
  ],
  legend: [
    { id: 'fuse_legend_01', name: '青龙偃月刀', stat_type: 'atk', base_value: 220, label: '攻+220' },
    { id: 'fuse_legend_02', name: '九霄龙吟枪', stat_type: 'atk', base_value: 210, label: '攻+210' },
    { id: 'fuse_legend_03', name: '天罡宝甲', stat_type: 'def', base_value: 160, label: '防+160' },
    { id: 'fuse_legend_04', name: '紫金冠', stat_type: 'hp', base_value: 580, label: 'HP+580' },
    { id: 'fuse_legend_05', name: '八卦阵图', stat_type: 'team_atk_pct', base_value: 10, label: '全队攻+10%' },
  ],
};

// 合成ID序列号，确保唯一
let _fuseSerial = 0;

function generateFuseId(quality) {
  _fuseSerial++;
  return `fuse_${Date.now().toString(36)}_${_fuseSerial}`;
}

export function getQualityText(quality) {
  return FUSION_QUALITY_TEXT[quality] || quality;
}

export function getQualityOrder() {
  return [...QUALITY_ORDER];
}

/**
 * 检查装备列表中哪些品质组可以合成
 * @param {Array} equipment - 装备列表
 * @returns {{ fusable: boolean, groups: Array }}
 */
export function canFuse(equipment) {
  if (!Array.isArray(equipment)) return { fusable: false, groups: [] };

  // 按品质分组
  const groups = {};
  for (const equip of equipment) {
    const q = equip.quality;
    if (!QUALITY_ORDER.includes(q)) continue;
    // 传说品质已达上限，不可再合成
    if (q === 'legend') continue;
    if (!groups[q]) groups[q] = [];
    groups[q].push(equip);
  }

  // 筛选出 ≥3 件的品质组
  const fusableGroups = [];
  for (const [quality, equips] of Object.entries(groups)) {
    if (equips.length >= 3) {
      const qIdx = QUALITY_ORDER.indexOf(quality);
      const targetQuality = QUALITY_ORDER[qIdx + 1];
      fusableGroups.push({
        quality,
        targetQuality,
        equips,
        count: equips.length,
      });
    }
  }

  return { fusable: fusableGroups.length > 0, groups: fusableGroups };
}

/**
 * 计算合成费用
 * @param {string} quality - 装备品质
 * @returns {number} 银两消耗
 */
export function getFuseCost(quality) {
  const coeff = QUALITY_COEFFICIENT[quality] || 1;
  return coeff * 500;
}

/**
 * 预览合成结果（不修改状态）
 * @param {Array} equips - 3件同品质装备
 * @returns {{ success: boolean, cost?: number, targetQuality?: string, materials?: Array, result?: Object, error?: string }}
 */
export function previewFuse(equips) {
  if (!Array.isArray(equips) || equips.length !== 3) {
    return { success: false, error: '需要3件同品质装备' };
  }

  const quality = equips[0].quality;
  if (!equips.every(e => e.quality === quality)) {
    return { success: false, error: '装备品质必须相同' };
  }

  const qIdx = QUALITY_ORDER.indexOf(quality);
  if (qIdx < 0 || qIdx >= QUALITY_ORDER.length - 1) {
    return { success: false, error: '该品质已达上限，无法合成' };
  }

  const targetQuality = QUALITY_ORDER[qIdx + 1];
  const cost = getFuseCost(quality);

  const pool = EQUIP_POOLS[targetQuality];
  if (!pool || pool.length === 0) {
    return { success: false, error: '目标品质无可用装备模板' };
  }

  // 从池中随机选取，尽量避免与材料同名
  const inputNames = new Set(equips.map(e => e.name));
  const candidates = pool.filter(p => !inputNames.has(p.name));
  const usePool = candidates.length > 0 ? candidates : pool;
  const picked = usePool[Math.floor(Math.random() * usePool.length)];

  return {
    success: true,
    cost,
    targetQuality,
    materials: equips.map(e => ({ id: e.id, name: e.name, quality: e.quality })),
    result: {
      name: picked.name,
      quality: targetQuality,
      level: 1,
      owner: '未穿戴',
      stat: picked.label,
      fixed_affixes: [{ type: picked.stat_type, value: picked.base_value, label: picked.label }],
      random_affixes: [],
    },
  };
}

/**
 * 执行合成操作，消耗3件装备生成1件新装备
 * @param {Object} state - 游戏状态
 * @param {Array} equipIds - 3个装备ID
 * @returns {{ success: boolean, newState?: Object, newEquip?: Object, consumedNames?: Array, cost?: number, error?: string }}
 */
export function applyFuse(state, equipIds) {
  if (!Array.isArray(equipIds) || equipIds.length !== 3) {
    return { success: false, error: '需要选择3件装备' };
  }

  const s = normalizeState(state);
  const equipment = getEquipment(s);

  // 验证装备存在且未被穿戴
  const equips = equipment.filter(e => equipIds.includes(e.id));
  if (equips.length !== 3) {
    return { success: false, error: '选中的装备不存在' };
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

  const cost = getFuseCost(quality);
  if (s.resources.silver < cost) {
    return { success: false, error: '银两不足' };
  }

  const preview = previewFuse(equips);
  if (!preview.success) {
    return { success: false, error: preview.error };
  }

  // 生成新装备
  const newEquip = {
    ...preview.result,
    id: generateFuseId(preview.targetQuality),
    owner: '未穿戴',
  };

  // 移除3件材料，添加1件结果
  const consumedNames = equips.map(e => e.name);
  const newEquipList = equipment.filter(e => !equipIds.includes(e.id));
  newEquipList.push(newEquip);

  const newState = {
    ...s,
    equipment: newEquipList,
    resources: { ...s.resources, silver: s.resources.silver - cost },
  };

  return {
    success: true,
    newState,
    newEquip,
    consumedNames,
    cost,
  };
}
