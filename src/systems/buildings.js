// 水浒好汉传 V1.5.6 — 建筑系统模块
// 9种建筑：升级消耗银两 + 即时完成 + 产出加成

const BUILDINGS = [
  { id: 'juyiting',    name: '聚义厅', effect: '好汉上阵数+1',   unlockAt: 1,  maxLv: 10, baseCost: 1000, costGrowth: 2.5, bonusType: 'slots' },
  { id: 'tiejiang',    name: '铁匠铺', effect: '全队攻击+2%/级',  unlockAt: 1,  maxLv: 10, baseCost: 500,  costGrowth: 2.2, bonusType: 'atk' },
  { id: 'jiuguan',     name: '酒馆',   effect: '挂机银两+5%/级',  unlockAt: 1,  maxLv: 10, baseCost: 800,  costGrowth: 2.3, bonusType: 'silver' },
  { id: 'xiaochang',   name: '校场',   effect: '经验收益+5%/级',  unlockAt: 10, maxLv: 10, baseCost: 800,  costGrowth: 2.3, bonusType: 'exp' },
  { id: 'zhongyitang', name: '忠义堂', effect: '羁绊槽位+1/级',   unlockAt: 15, maxLv: 5,  baseCost: 2000, costGrowth: 3,   bonusType: 'bond' },
  { id: 'yaodian',     name: '药店',   effect: '全队生命+3%/级',  unlockAt: 5,  maxLv: 10, baseCost: 600,  costGrowth: 2.2, bonusType: 'hp' },
  { id: 'majiu',       name: '马厩',   effect: '全队速度+2%/级',  unlockAt: 12, maxLv: 10, baseCost: 600,  costGrowth: 2.2, bonusType: 'speed' },
  { id: 'cangku',      name: '仓库',   effect: '离线上限+60分/级', unlockAt: 8,  maxLv: 10, baseCost: 400,  costGrowth: 2,   bonusType: 'offline' },
  { id: 'yanwuchang',  name: '演武场', effect: 'PVP攻击+3%/级',   unlockAt: 20, maxLv: 10, baseCost: 1000, costGrowth: 2.5, bonusType: 'pvp' },
];

/** 获取所有建筑定义 */
export function getBuildings() { return BUILDINGS; }

/** 获取某建筑当前等级（未建造返回0） */
export function getBuildingLevel(state, id) {
  const b = (state.buildings || []).find(b => b.id === id);
  return b ? (b.level || 1) : 0;
}

/** 获取建筑升级消耗（银两） */
export function getUpgradeCost(id, level) {
  const def = BUILDINGS.find(b => b.id === id);
  if (!def || level >= def.maxLv) return null;
  return Math.floor(def.baseCost * Math.pow(def.costGrowth, level - 1));
}

/** 升级建筑：消耗银两，即时完成，返回新state（不可变）。未建造时自动添加Lv.1 */
export function upgradeBuilding(state, id) {
  const def = BUILDINGS.find(b => b.id === id);
  if (!def) return null;
  const existing = (state.buildings || []).find(b => b.id === id);
  if (!existing) {
    // 首次建造 → 自动添加Lv.1
    const cost = def.baseCost;
    if (state.resources.silver < cost) return null;
    return {
      ...state,
      buildings: [...(state.buildings || []), { id, level: 1 }],
      resources: { ...state.resources, silver: state.resources.silver - cost },
    };
  }
  const currentLv = existing.level || 1;
  if (currentLv >= def.maxLv) return null;
  const cost = getUpgradeCost(id, currentLv);
  if (!cost || state.resources.silver < cost) return null;
  const newBuildings = state.buildings.map(b =>
    b.id === id ? { ...b, level: currentLv + 1 } : b
  );
  return {
    ...state,
    buildings: newBuildings,
    resources: { ...state.resources, silver: state.resources.silver - cost },
  };
}

/** 计算当前建筑的产出加成 */
export function calculateBuildingBonus(state) {
  const bs = state.buildings || [];
  const bonus = { atk: 0, hp: 0, speed: 0, silver: 0, exp: 0 };
  for (const b of bs) {
    const def = BUILDINGS.find(d => d.id === b.id);
    if (!def) continue;
    const lv = b.level || 1;
    switch (def.bonusType) {
      case 'atk':    bonus.atk += 2 * lv; break;
      case 'hp':     bonus.hp += 3 * lv; break;
      case 'speed':  bonus.speed += 2 * lv; break;
      case 'silver': bonus.silver += 5 * lv; break;
      case 'exp':    bonus.exp += 5 * lv; break;
    }
  }
  return bonus;
}

/** 计算完整加成（扩展版，供其他模块使用） */
export function calculateBonus(state) {
  const bs = state.buildings || [];
  const bonus = {
    teamSlots: 4, attackPct: 0, silverPct: 0, expPct: 0,
    hpPct: 0, speedPct: 0, maxOfflineMinutes: 480,
    pvpAttackPct: 0, bondSlots: 0,
    // cap兼容格式：小数形式加成值（如0.20表示+20%）
    atk: 0, hp: 0, speed: 0, silver: 0, exp: 0,
  };
  for (const b of bs) {
    const def = BUILDINGS.find(d => d.id === b.id);
    if (!def) continue;
    const lv = b.level || 1;
    switch (def.bonusType) {
      case 'slots':   bonus.teamSlots = 4 + lv; break;
      case 'atk':     bonus.attackPct += 2 * lv; bonus.atk += (2 * lv) / 100; break;
      case 'silver':  bonus.silverPct += 5 * lv; bonus.silver += (5 * lv) / 100; break;
      case 'exp':     bonus.expPct += 5 * lv; bonus.exp += (5 * lv) / 100; break;
      case 'hp':      bonus.hpPct += 3 * lv; bonus.hp += (3 * lv) / 100; break;
      case 'speed':   bonus.speedPct += 2 * lv; bonus.speed += (2 * lv) / 100; break;
      case 'offline': bonus.maxOfflineMinutes = 480 + 60 * lv; break;
      case 'pvp':     bonus.pvpAttackPct += 3 * lv; break;
      case 'bond':    bonus.bondSlots = lv; break;
    }
  }
  return bonus;
}
