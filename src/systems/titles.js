// 水浒好汉传 V1.5.6 — 称号与头像框系统
// 基于GDD第二十一章「称号与头像框商业化方案」

// ---- 称号定义 ----
const TITLES = [
  {
    id: 'newcomer',
    name: '梁山新客',
    desc: '初入梁山，江湖之路刚刚起步',
    category: 'default',
    bonus: { atk: 0, hp: 0, speed: 0, critRate: 0 },
    unlockDesc: '初始拥有',
  },
  {
    id: 'greenwood_hero',
    name: '绿林好汉',
    desc: '在梁山闯出一番名堂的好汉',
    category: 'achievement',
    bonus: { atk: 1, hp: 1, speed: 0, critRate: 0 },
    unlockDesc: '通关第30关后解锁',
  },
  {
    id: 'tiangang_chief',
    name: '天罡魁首',
    desc: '天罡星之首，梁山至高荣誉',
    category: 'ranking',
    bonus: { atk: 5, hp: 5, speed: 3, critRate: 3 },
    unlockDesc: '战力排名达到天罡段位',
  },
  {
    id: 'timely_rain',
    name: '及时雨',
    desc: '宋江之号——济人贫苦，周人之急',
    category: 'paid',
    bonus: { atk: 0, hp: 0, speed: 0, critRate: 0 },
    unlockDesc: '商城购买',
  },
  {
    id: 'jade_unicorn',
    name: '玉麒麟',
    desc: '卢俊义之号——河北三绝，棍棒无双',
    category: 'paid',
    bonus: { atk: 0, hp: 0, speed: 0, critRate: 0 },
    unlockDesc: '商城购买',
  },
  {
    id: 'equip_master',
    name: '装备大师',
    desc: '拥有10件以上精良品质装备的证明',
    category: 'achievement',
    bonus: { atk: 2, hp: 2, speed: 0, critRate: 0 },
    unlockDesc: '收集10件精良装备',
  },
  {
    id: 'bond_sage',
    name: '义薄云天',
    desc: '发现全部羁绊链的好汉，义气值拉满',
    category: 'bond',
    bonus: { atk: 3, hp: 5, speed: 0, critRate: 0 },
    unlockDesc: '激活所有羁绊链',
  },
  {
    id: 'storyteller',
    name: '江湖说书人',
    desc: '阅读了所有羁绊故事，知晓梁山秘密',
    category: 'bond',
    bonus: { atk: 0, hp: 3, speed: 3, critRate: 2 },
    unlockDesc: '阅读全部羁绊故事',
  },
  {
    id: 'battle_hardened',
    name: '百战百胜',
    desc: '累计通关200次战斗的强者证明',
    category: 'achievement',
    bonus: { atk: 3, hp: 3, speed: 1, critRate: 1 },
    unlockDesc: '累计战斗胜利200次',
  },
  {
    id: 'justice',
    name: '替天行道',
    desc: '梁山聚义大旗——替天行道，除暴安良',
    category: 'event',
    bonus: { atk: 4, hp: 4, speed: 2, critRate: 2 },
    unlockDesc: '限时活动获得',
  },
  {
    id: 'leopard_head',
    name: '豹子头',
    desc: '林冲之号——八十万禁军教头，枪法第一',
    category: 'hero',
    bonus: { atk: 0, hp: 0, speed: 0, critRate: 0 },
    unlockDesc: '林冲达到6星解锁',
  },
  {
    id: 'flower_monk',
    name: '花和尚',
    desc: '鲁智深之号——禅杖开道，倒拔垂杨柳',
    category: 'hero',
    bonus: { atk: 0, hp: 0, speed: 0, critRate: 0 },
    unlockDesc: '鲁智深达到6星解锁',
  },
  {
    id: 'strategist',
    name: '神机军师',
    desc: '智谋超群，运筹帷幄的战场指挥',
    category: 'achievement',
    bonus: { atk: 1, hp: 0, speed: 5, critRate: 5 },
    unlockDesc: '拥有4位以上谋士型好汉',
  },
];

// ---- 头像框定义 ----
const FRAMES = [
  {
    id: 'default_frame',
    name: '梁山新丁',
    desc: '初入梁山的朴素边框',
    category: 'default',
    borderColor: '#6b7280',
    bgColor: '#1f2937',
    unlockDesc: '初始拥有',
  },
  {
    id: 'leopard_frame',
    name: '豹子头框',
    desc: '林冲专属——豹纹纹理边框',
    category: 'hero',
    borderColor: '#d97706',
    bgColor: '#451a03',
    unlockDesc: '拥有林冲解锁',
  },
  {
    id: 'divine_weapon',
    name: '神兵天降',
    desc: '金色光效——拥有传说品质装备',
    category: 'quality',
    borderColor: '#fbbf24',
    bgColor: '#1e1b4b',
    unlockDesc: '拥有传说品质装备',
  },
  {
    id: 'loyalty_flag',
    name: '忠义旗',
    desc: '梁山聚义专属——替天行道战旗边框',
    category: 'event',
    borderColor: '#ef4444',
    bgColor: '#450a0a',
    unlockDesc: '限时活动获得',
  },
  {
    id: 'golden_roll',
    name: '金榜题名',
    desc: '赛季排名Top10限定——金色动态边框',
    category: 'ranking',
    borderColor: '#eab308',
    bgColor: '#422006',
    unlockDesc: '赛季排行前10名',
  },
  {
    id: 'dragon_phoenix',
    name: '龙凤呈祥',
    desc: '国风祥瑞题材——龙凤盘旋边框',
    category: 'paid',
    borderColor: '#ec4899',
    bgColor: '#4c0519',
    unlockDesc: '商城购买',
  },
  {
    id: 'ink_wash',
    name: '水墨丹青',
    desc: '国风水墨——墨韵流淌的诗意边框',
    category: 'paid',
    borderColor: '#78716c',
    bgColor: '#1c1917',
    unlockDesc: '商城购买',
  },
  {
    id: 'beast_king',
    name: '万兽之王',
    desc: '宠物全图鉴解锁——群兽朝拜边框',
    category: 'achievement',
    borderColor: '#22c55e',
    bgColor: '#052e16',
    unlockDesc: '收集全部宠物解锁',
  },
  {
    id: 'lakeside_moon',
    name: '水泊明月',
    desc: '梁山夜景——明月照耀水泊的静谧边框',
    category: 'event',
    borderColor: '#a78bfa',
    bgColor: '#1e1b4b',
    unlockDesc: '中秋限时活动',
  },
];

// ---- 内部辅助 ----
function ensureState(state) {
  if (!state.titles) {
    state.titles = { owned: ['newcomer'], equipped: 'newcomer' };
  }
  if (!state.frames) {
    state.frames = { owned: ['default_frame'], equipped: 'default_frame' };
  }
  return state;
}

// ---- 称号 API ----

/** 获取所有称号定义 */
export function getAllTitles() {
  return TITLES;
}

/** 获取玩家已解锁的称号列表 */
export function getPlayerTitles(state) {
  ensureState(state);
  const owned = state.titles.owned || ['newcomer'];
  return TITLES.filter(t => owned.includes(t.id));
}

/** 获取当前佩戴的称号 */
export function getEquippedTitle(state) {
  ensureState(state);
  const tid = state.titles.equipped || 'newcomer';
  return TITLES.find(t => t.id === tid) || TITLES[0];
}

/** 佩戴称号 */
export function equipTitle(state, titleId) {
  ensureState(state);
  const title = TITLES.find(t => t.id === titleId);
  if (!title) return state;
  if (!state.titles.owned.includes(titleId)) return state;
  return {
    ...state,
    titles: { ...state.titles, equipped: titleId },
  };
}

/** 解锁称号 */
export function unlockTitle(state, titleId) {
  ensureState(state);
  if (state.titles.owned.includes(titleId)) return state;
  return {
    ...state,
    titles: { ...state.titles, owned: [...state.titles.owned, titleId] },
  };
}

/** 获取称号属性加成 */
export function getTitleBonus(state) {
  const title = getEquippedTitle(state);
  return title.bonus || { atk: 0, hp: 0, speed: 0, critRate: 0 };
}

// ---- 头像框 API ----

/** 获取所有头像框定义 */
export function getAllFrames() {
  return FRAMES;
}

/** 获取玩家已解锁的头像框列表 */
export function getPlayerFrames(state) {
  ensureState(state);
  const owned = state.frames.owned || ['default_frame'];
  return FRAMES.filter(f => owned.includes(f.id));
}

/** 获取当前佩戴的头像框 */
export function getEquippedFrame(state) {
  ensureState(state);
  const fid = state.frames.equipped || 'default_frame';
  return FRAMES.find(f => f.id === fid) || FRAMES[0];
}

/** 佩戴头像框 */
export function equipFrame(state, frameId) {
  ensureState(state);
  const frame = FRAMES.find(f => f.id === frameId);
  if (!frame) return state;
  if (!state.frames.owned.includes(frameId)) return state;
  return {
    ...state,
    frames: { ...state.frames, equipped: frameId },
  };
}

/** 解锁头像框 */
export function unlockFrame(state, frameId) {
  ensureState(state);
  if (state.frames.owned.includes(frameId)) return state;
  return {
    ...state,
    frames: { ...state.frames, owned: [...state.frames.owned, frameId] },
  };
}
