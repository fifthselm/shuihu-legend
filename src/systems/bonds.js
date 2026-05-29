// 水浒好汉传 V1.5.6 — 羁绊链系统
// 基于GDD第二十章「好汉羁绊链网状发现系统」+ 第四章4.5节「固定羁绊」

const BONDS = [
  {
    id: 'five_tigers',
    name: '五虎上将',
    desc: '关胜、林冲、秦明、呼延灼、董平——大聚义马军五虎将',
    heroes: ['guan_sheng', 'lin_chong', 'qin_ming', 'huyan_zhuo', 'dong_ping'],
    bonus: { atk: 25, hp: 15, speed: 10, critRate: 15 },
    tier: 'legendary',
  },
  {
    id: 'infantry_five',
    name: '步军五虎',
    desc: '鲁智深、武松、李逵、刘唐、雷横——步军五大头领',
    heroes: ['lu_zhishen', 'wu_song', 'li_kui', 'liu_tang', 'lei_heng'],
    bonus: { atk: 15, hp: 25, speed: 0, critRate: 10 },
    tier: 'epic',
  },
  {
    id: 'eight_riders',
    name: '八虎骑',
    desc: '花荣、徐宁、杨志、索超、张清、朱仝、史进、穆弘——马军八骠骑',
    heroes: ['hua_rong', 'xu_ning', 'yang_zhi', 'suo_chao', 'zhang_qing', 'zhu_tong', 'shi_jin', 'mu_hong'],
    bonus: { atk: 20, hp: 10, speed: 15, critRate: 5 },
    tier: 'epic',
  },
  {
    id: 'brain_trust',
    name: '智囊团',
    desc: '吴用与公孙胜——梁山两位军师，智谋双壁',
    heroes: ['wu_yong', 'gongsun_sheng'],
    bonus: { atk: 5, hp: 5, speed: 20, critRate: 20 },
    tier: 'rare',
  },
  {
    id: 'brotherhood',
    name: '义气组',
    desc: '宋江与柴进——仗义疏财，仁义当先',
    heroes: ['song_jiang', 'chai_jin'],
    bonus: { atk: 10, hp: 15, speed: 5, critRate: 5 },
    tier: 'rare',
  },
  {
    id: 'four_kings',
    name: '梁山泊四大天王',
    desc: '宋江、卢俊义、吴用、公孙胜——梁山四巨头',
    heroes: ['song_jiang', 'lu_junyi', 'wu_yong', 'gongsun_sheng'],
    bonus: { atk: 20, hp: 20, speed: 10, critRate: 0 },
    tier: 'legendary',
  },
  {
    id: 'triple_blood',
    name: '三次元组合',
    desc: '鲁智深、武松、杨志——二龙山三杰，血性男儿',
    heroes: ['lu_zhishen', 'wu_song', 'yang_zhi'],
    bonus: { atk: 18, hp: 18, speed: 5, critRate: 8 },
    tier: 'epic',
  },
  {
    id: 'sworn_brothers',
    name: '结义兄弟',
    desc: '宋江、李逵、武松——生死相托的结义之情',
    heroes: ['song_jiang', 'li_kui', 'wu_song'],
    bonus: { atk: 15, hp: 10, speed: 8, critRate: 12 },
    tier: 'rare',
  },
  {
    id: 'water_margins_women',
    name: '水浒女将',
    desc: '孙二娘、顾大嫂、扈三娘——梁山三女杰',
    heroes: ['sun_erniang', 'gu_dasao', 'hu_sanniang'],
    bonus: { atk: 12, hp: 8, speed: 15, critRate: 20 },
    tier: 'rare',
  },
  {
    id: 'kindred_spirits',
    name: '惺惺相惜',
    desc: '林冲与鲁智深——野猪林一别，肝胆相照',
    heroes: ['lin_chong', 'lu_zhishen'],
    bonus: { atk: 15, hp: 10, speed: 5, critRate: 5 },
    tier: 'common',
  },
  {
    id: 'loyal_brothers',
    name: '忠义兄弟',
    desc: '宋江与花荣——清风寨结义，生死不弃',
    heroes: ['song_jiang', 'hua_rong'],
    bonus: { atk: 10, hp: 5, speed: 15, critRate: 10 },
    tier: 'common',
  },
  {
    id: 'mountain_alliance',
    name: '三山聚义',
    desc: '鲁智深、武松、杨志、李忠、周通——二龙山+桃花山合流',
    heroes: ['lu_zhishen', 'wu_song', 'yang_zhi', 'li_zhong', 'zhou_tong'],
    bonus: { atk: 15, hp: 20, speed: 5, critRate: 8 },
    tier: 'epic',
  },
];

/** 获取所有羁绊定义 */
export function getAllBonds() {
  return BONDS;
}

/** 获取当前已激活的羁绊（上阵好汉满足所需人数即激活） */
export function getActiveBonds(state) {
  const teamIds = new Set((state.team || []).map(h => h.id));
  return BONDS.filter(b => {
    const inTeam = b.heroes.filter(hid => teamIds.has(hid));
    return inTeam.length === b.heroes.length;
  });
}

/** 获取部分激活的羁绊（已收集但未集齐的） */
export function getPartialBonds(state) {
  const teamIds = new Set((state.team || []).map(h => h.id));
  return BONDS
    .filter(b => {
      const inTeam = b.heroes.filter(hid => teamIds.has(hid));
      return inTeam.length > 0 && inTeam.length < b.heroes.length;
    })
    .map(b => {
      const inTeam = b.heroes.filter(hid => teamIds.has(hid));
      const missing = b.heroes.filter(hid => !teamIds.has(hid));
      return { ...b, progress: inTeam.length, total: b.heroes.length, missing };
    });
}

/** 计算羁绊总加成 { atk, hp, speed, critRate } */
export function calculateBondBonus(state) {
  const active = getActiveBonds(state);
  return active.reduce(
    (total, bond) => ({
      atk: total.atk + (bond.bonus.atk || 0),
      hp: total.hp + (bond.bonus.hp || 0),
      speed: total.speed + (bond.bonus.speed || 0),
      critRate: total.critRate + (bond.bonus.critRate || 0),
    }),
    { atk: 0, hp: 0, speed: 0, critRate: 0 }
  );
}

/** 检查单个羁绊是否激活 */
export function isBondActive(state, bondId) {
  const active = getActiveBonds(state);
  return active.some(b => b.id === bondId);
}
