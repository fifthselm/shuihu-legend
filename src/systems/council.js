// 水浒好汉传 — 梁山议事厅系统
// GDD Ch20.3A：5种对话模板 + 羁绊发现联动

import { getPartialBonds, getAllBonds } from "./bonds.js";

const LOCATIONS = [
  "曾头市", "东平府", "东昌府", "大名府", "高唐州",
  "青州", "华州", "登州", "江州", "沂州",
];
const REASONS = [
  "出兵时机", "粮草分配", "降将处置", "寨规修改",
  "头领座次", "招安之议", "分金赏罚", "攻城方略",
];
const ROLES = [
  "先锋", "粮草督办", "水军统领", "军校教头",
  "步军都头", "马军骁将", "探事头领", "文案掌书",
];
const MEMORIES = [
  "少年相识", "战场生死", "酒肆偶遇", "山神庙风雪",
  "野猪林搭救", "祝家庄并肩", "曾头市血战", "江州劫法场",
];

const STANCES = {
  agree: [
    "{heroB}拍案而起：「正合我意！末将愿为先锋！」",
    "{heroB}点头赞同：「此计稳妥，某家附议。」",
    "{heroB}微微一笑：「寨主明见，此事宜早不宜迟。」",
  ],
  disagree: [
    "{heroB}皱眉摇头：「此去凶险，恐中埋伏。」",
    "{heroB}抱拳道：「末将以为当从长计议。」",
    "{heroB}叹道：「敌众我寡，不可冒进。」",
  ],
  neutral: [
    "{heroB}沉吟不语，似在盘算利害。",
    "{heroB}把玩着酒碗，未置可否。",
    "{heroB}望向窗外：「先探明虚实再议。」",
  ],
};

// 5种议事模板
const COUNCIL_EVENTS = [
  { id: "strategy", type: "军议", template: "{heroA}提议攻打{location}，{heroB}{stance}" },
  { id: "feast", type: "宴席", template: "聚义厅设宴，{heroA}与{heroB}把酒言欢" },
  { id: "dispute", type: "争执", template: "{heroA}与{heroB}因{reason}争执不下" },
  { id: "praise", type: "举荐", template: "{heroA}向寨主举荐{heroB}担任{role}" },
  { id: "bond_hint", type: "羁绊", template: "{heroA}提及与{heroB}的{memory}，羁绊加深" },
];

// 议事选项
const CHOICES = {
  strategy: [
    { id: "strategy_a", label: "采纳建议", effect: { silver: 200, reputation: 10 } },
    { id: "strategy_b", label: "暂缓出兵", effect: { grain: 30, reputation: 5 } },
    { id: "strategy_c", label: "另行商议", effect: { heroSoul: 3, bondProgress: 1 } },
  ],
  feast: [
    { id: "feast_a", label: "大摆宴席", effect: { silver: -150, reputation: 15, bondProgress: 2 } },
    { id: "feast_b", label: "小酌几杯", effect: { silver: -50, reputation: 5, bondProgress: 1 } },
    { id: "feast_c", label: "心意已到即可", effect: { reputation: 2 } },
  ],
  dispute: [
    { id: "dispute_a", label: "支持{heroA}", effect: { silver: 100, bondProgress: 2 } },
    { id: "dispute_b", label: "支持{heroB}", effect: { grain: 20, bondProgress: 2 } },
    { id: "dispute_c", label: "劝和调解", effect: { reputation: 8, bondProgress: 1 } },
  ],
  praise: [
    { id: "praise_a", label: "欣然应允", effect: { silver: 100, heroSoul: 2, reputation: 10 } },
    { id: "praise_b", label: "考察后再议", effect: { reputation: 3 } },
    { id: "praise_c", label: "婉言谢绝", effect: { silver: -50, reputation: -2 } },
  ],
  bond_hint: [
    { id: "bond_a", label: "细细追问往事", effect: { bondProgress: 3, reputation: 5 } },
    { id: "bond_b", label: "感慨良多", effect: { bondProgress: 2, reputation: 3 } },
    { id: "bond_c", label: "点到即止", effect: { bondProgress: 1 } },
  ],
};

/** 从好汉池中随机取一个 */
function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 从好汉池中随机取两个不同 */
function pickTwo(arr) {
  if (arr.length < 2) return [arr[0] || null, null];
  const a = pickOne(arr);
  let b = pickOne(arr);
  let tries = 0;
  while (b === a && tries < 50) { b = pickOne(arr); tries++; }
  return [a, b === a ? null : b];
}

/** 填充模板变量 */
function fillTemplate(template, vars) {
  let result = template;
  for (const [k, v] of Object.entries(vars)) {
    result = result.replaceAll(`{${k}}`, v || "???");
  }
  return result;
}

/**
 * 生成议事事件
 * 优先触发羁绊提示（有未激活羁绊时30%概率），否则从其他4种中随机
 * @returns {{ id, type, text, heroA, heroB, bondId?, choices }}
 */
export function generateCouncilEvent(state) {
  const heroes = (state.team || []).map(h => ({ id: h.id, name: h.name }));
  if (heroes.length < 2) return null;

  // 获取未激活但部分拥有的羁绊
  const partialBonds = getPartialBonds(state);
  const hasPartialBond = partialBonds.length > 0;

  // 30%概率触发羁绊提示事件
  if (hasPartialBond && Math.random() < 0.3) {
    return generateBondHintEvent(heroes, partialBonds);
  }

  // 从 strategy/feast/dispute/praise 中随机
  const eventTypes = ["strategy", "feast", "dispute", "praise"];
  const type = pickOne(eventTypes);
  return generateGenericEvent(heroes, type);
}

function generateBondHintEvent(heroes, partialBonds) {
  const bond = pickOne(partialBonds);
  const bondDef = getAllBonds().find(b => b.id === bond.id);
  const bondHeroIds = bondDef ? bondDef.heroes : [];

  // 从已拥有的 hero 和缺失的 hero 中各选一个
  const ownedInBond = bondHeroIds.filter(id => heroes.some(h => h.id === id));
  const missingInBond = bondHeroIds.filter(id => !heroes.some(h => h.id === id));

  if (ownedInBond.length === 0 || missingInBond.length === 0) return null;

  const heroAId = pickOne(ownedInBond);
  const heroBId = pickOne(missingInBond);
  const heroA = heroes.find(h => h.id === heroAId);
  const heroBName = bondDef ? bondDef.heroes.find(hid => hiddenName(hid)) : heroBId;

  const memory = pickOne(MEMORIES);
  const template = COUNCIL_EVENTS.find(e => e.id === "bond_hint");
  const text = fillTemplate(template.template, {
    heroA: heroA ? heroA.name : heroAId,
    heroB: getHeroDisplayName(heroBId),
    memory,
  });

  const choices = CHOICES["bond_hint"].map(c => ({
    ...c,
    label: fillTemplate(c.label, {
      heroA: heroA ? heroA.name : heroAId,
      heroB: getHeroDisplayName(heroBId),
    }),
  }));

  return {
    id: "bond_hint",
    type: "羁绊",
    text,
    heroA: heroAId,
    heroB: heroBId,
    bondId: bond.id,
    memory,
    choices,
  };
}

function generateGenericEvent(heroes, type) {
  const [heroA, heroB] = pickTwo(heroes);
  const template = COUNCIL_EVENTS.find(e => e.id === type);
  if (!template) return null;

  let text;
  if (type === "strategy") {
    const location = pickOne(LOCATIONS);
    const stanceType = pickOne(["agree", "disagree", "neutral"]);
    const stanceText = fillTemplate(pickOne(STANCES[stanceType]), {
      heroB: heroB ? heroB.name : "一位头领",
    });
    text = fillTemplate(template.template, {
      heroA: heroA ? heroA.name : heroAId(heroA),
      location,
      heroB: heroB ? heroB.name : "一位头领",
      stance: stanceText,
    });
  } else if (type === "dispute") {
    const reason = pickOne(REASONS);
    text = fillTemplate(template.template, {
      heroA: heroA ? heroA.name : heroAId(heroA),
      heroB: heroB ? heroB.name : "一位头领",
      reason,
    });
  } else if (type === "praise") {
    const role = pickOne(ROLES);
    text = fillTemplate(template.template, {
      heroA: heroA ? heroA.name : heroAId(heroA),
      heroB: heroB ? heroB.name : "一位头领",
      role,
    });
  } else {
    // feast
    text = fillTemplate(template.template, {
      heroA: heroA ? heroA.name : heroAId(heroA),
      heroB: heroB ? heroB.name : "一位头领",
    });
  }

  const choices = CHOICES[type].map(c => ({
    ...c,
    label: fillTemplate(c.label, {
      heroA: heroA ? heroA.name : heroAId(heroA),
      heroB: heroB ? heroB.name : "一位头领",
    }),
  }));

  return {
    id: type,
    type: template.type,
    text,
    heroA: heroAId(heroA),
    heroB: heroBId(heroB),
    bondId: null,
    choices,
  };
}

function heroAId(hero) { return hero ? hero.id : ""; }
function heroBId(hero) { return hero ? hero.id : ""; }

// 英雄 ID → 名字（防御性，对不认识的 id 给一个显示名）
const HERO_ID_TO_NAME = {
  guan_sheng: "关胜", lin_chong: "林冲", qin_ming: "秦明", huyan_zhuo: "呼延灼",
  dong_ping: "董平", lu_zhishen: "鲁智深", wu_song: "武松", li_kui: "李逵",
  liu_tang: "刘唐", lei_heng: "雷横", hua_rong: "花荣", xu_ning: "徐宁",
  yang_zhi: "杨志", suo_chao: "索超", zhang_qing: "张清", zhu_tong: "朱仝",
  shi_jin: "史进", mu_hong: "穆弘", wu_yong: "吴用", gongsun_sheng: "公孙胜",
  song_jiang: "宋江", chai_jin: "柴进", lu_junyi: "卢俊义", sun_erniang: "孙二娘",
  gu_dasao: "顾大嫂", hu_sanniang: "扈三娘", li_zhong: "李忠", zhou_tong: "周通",
  yan_qing: "燕青", dai_zong: "戴宗", shi_xiu: "石秀", ruan_xiaoqi: "阮小七",
  zhang_shun: "张顺", xie_zhen: "解珍", xie_bao: "解宝",
};

function getHeroDisplayName(heroId) {
  return HERO_ID_TO_NAME[heroId] || heroId;
}

function hiddenName(heroId) {
  return HERO_ID_TO_NAME[heroId] || heroId;
}

/**
 * 处理议事选择，返回 { newState, result }
 */
export function resolveCouncilEvent(state, eventId, choiceId, eventData) {
  if (!eventData) return { newState: state, result: null };

  const choice = (eventData.choices || []).find(c => c.id === choiceId);
  if (!choice) return { newState: state, result: null };

  const eff = choice.effect || {};
  let newState = { ...state };
  const result = { text: choice.label, changes: [] };

  // 资源变动
  if (eff.silver) {
    const amount = eff.silver;
    newState.resources = { ...newState.resources, silver: Math.max(0, newState.resources.silver + amount) };
    result.changes.push({ label: "银两", value: amount >= 0 ? `+${amount}` : `${amount}` });
  }
  if (eff.grain) {
    newState.resources = { ...newState.resources, grain: Math.max(0, newState.resources.grain + eff.grain) };
    result.changes.push({ label: "粮草", value: `+${eff.grain}` });
  }
  if (eff.heroSoul) {
    newState.resources = { ...newState.resources, heroSoul: Math.max(0, newState.resources.heroSoul + eff.heroSoul) };
    result.changes.push({ label: "将魂", value: `+${eff.heroSoul}` });
  }

  // 声望变动
  if (eff.reputation) {
    newState.rep = { ...newState.rep, points: Math.max(0, newState.rep.points + eff.reputation) };
    result.changes.push({ label: "声望", value: eff.reputation >= 0 ? `+${eff.reputation}` : `${eff.reputation}` });
  }

  // 羁绊进度（记录到 council.choices 中）
  if (eff.bondProgress && eventData.bondId) {
    const council = { ...newState.council };
    council.bondProgress = council.bondProgress || {};
    council.bondProgress[eventData.bondId] = (council.bondProgress[eventData.bondId] || 0) + eff.bondProgress;
    council.choices = council.choices || [];
    newState.council = council;
    result.changes.push({ label: `${eventData.bondId}羁绊`, value: `+${eff.bondProgress}进度` });
  }

  // 记录历史
  const council = { ...(newState.council || {}) };
  council.choices = [...(council.choices || []), {
    time: Date.now(),
    eventType: eventData.type,
    text: eventData.text,
    choice: choice.label,
    changes: result.changes,
  }];
  newState.council = council;

  return { newState, result };
}

/**
 * 获取最近议事历史（最多5条）
 */
export function getCouncilHistory(state) {
  const council = state.council || {};
  const choices = council.choices || [];
  return choices.slice(-5).reverse();
}

export { COUNCIL_EVENTS as COUNCIL_TEMPLATES };
