// === 水浒好汉传 V1.5.6 统一 State 模块 ===
// 合并 systems/state.js（系统层）+ state.js（UI层），单一数据源

import { getBattlePassState } from "./battlePass.js";
import { getVipLevel } from "./vip.js";
import { normalizeCollection } from "./collection.js";
export { getPrestigeBonus } from "./prestige.js";
import { applyCap } from "./cap.js";

export const CONFIG_VERSION = "1.7.0";

// 好汉绰号映射（heroes.json 中不包含 nickname 字段，此处补全）
const HERO_NICKNAMES = {
  song_jiang: "及时雨", lu_junyi: "玉麒麟", wu_yong: "智多星",
  gongsun_sheng: "入云龙", guan_sheng: "大刀", lin_chong: "豹子头",
  qin_ming: "霹雳火", huyan_zhuo: "双鞭", hua_rong: "小李广",
  chai_jin: "小旋风", li_ying: "扑天雕", zhu_tong: "美髯公",
  lu_zhishen: "花和尚", wu_song: "行者", dong_ping: "双枪将",
  zhang_qing: "没羽箭", yang_zhi: "青面兽", xu_ning: "金枪手",
  suo_chao: "急先锋",   dai_zong: "神行太保", liu_tang: "赤发鬼",
  li_kui: "黑旋风", yan_qing: "浪子", mu_hong: "没遮拦",
  lei_heng: "插翅虎", xie_zhen: "两头蛇", xie_bao: "双尾蝎",
  shi_xiu: "拼命三郎", ruan_xiaoqi: "活阎罗", zhang_shun: "浪里白条",
  hero_024: "神机军师", hero_025: "镇三山", hero_026: "病尉迟",
  hero_027: "百胜将", hero_028: "天目将", hero_029: "圣水将",
  hero_030: "神火将", hero_031: "鼓上蚤", hero_032: "花项虎",
  hero_033: "中箭虎", hero_037: "", hero_038: "一丈青",
};

function structuredCloneSafe(v) {
  if (typeof structuredClone === "function") return structuredClone(v);
  // Fallback: loses Date objects, undefined values, and non-plain types.
  // Time fields (e.g. staminaLastTick, lastTickAt) must be re-set after clone.
  // Only safe for plain JSON-serializable state objects.
  return JSON.parse(JSON.stringify(v));
}

// ---- 默认值 ----
export const DEFAULT_STATE = Object.freeze({
  player: { id: "guest", name: "梁山新客", level: 8, monthlyCard: false, monthlyCardExpireAt: 0, lifetimeCard: false },
  progress: { currentStageId: 1, highestStageCleared: 0, unlockedStageId: 1 },
  resources: { silver: 12860, grain: 420, heroSoul: 36, stamina: 88, exp: 0 },
  team: [
    { id: "lin_chong", name: "林冲", title: "豹子头", level: 18, star: 3, power: 1860, role: "突击", combatRole: "assault", crit: 15, hp: 860, atk: 214, def: 40, speed: 14, equipped: "丈八蛇矛" },
    { id: "lu_zhishen", name: "鲁智深", title: "花和尚", level: 16, star: 3, power: 1710, role: "护卫", combatRole: "guard", crit: 15, hp: 1040, atk: 176, def: 55, speed: 10, equipped: "镔铁禅杖" },
    { id: "song_jiang", name: "宋江", title: "及时雨", level: 14, star: 2, power: 990, role: "号令", combatRole: "command", crit: 15, hp: 720, atk: 128, def: 30, speed: 16, equipped: "聚义令" },
  ],
  equipment: [
    { id: "spear_rare_01", name: "丈八蛇矛", quality: "rare", level: 12, star: 2, exp: 0, owner: "未穿戴", stat: "攻+96", fixed_affixes: [{ type: "atk", value: 96, label: "攻+96" }], random_affixes: [] },
    { id: "staff_rare_01", name: "镔铁禅杖", quality: "rare", level: 10, star: 1, exp: 0, owner: "未穿戴", stat: "HP+180", fixed_affixes: [{ type: "hp", value: 180, label: "HP+180" }], random_affixes: [] },
    { id: "token_good_01", name: "聚义令", quality: "good", level: 8, star: 0, exp: 0, owner: "未穿戴", stat: "全队攻+3%", fixed_affixes: [{ type: "team_atk_pct", value: 3, label: "全队攻+3%" }], random_affixes: [] },
    { id: "armor_good_01", name: "青布战袍", quality: "good", level: 6, star: 0, exp: 0, owner: "未穿戴", stat: "防+42", fixed_affixes: [{ type: "def", value: 42, label: "防+42" }], random_affixes: [] },
    { id: "blade_rare_02", name: "镔铁戒刀", quality: "rare", level: 1, star: 0, exp: 0, owner: "未穿戴", stat: "攻+60", fixed_affixes: [{ type: "atk", value: 60, label: "攻+60" }], random_affixes: [] },
    { id: "armor_rare_02", name: "雁翎锁子甲", quality: "rare", level: 1, star: 0, exp: 0, owner: "未穿戴", stat: "防+55", fixed_affixes: [{ type: "def", value: 55, label: "防+55" }], random_affixes: [] },
    { id: "mount_rare_01", name: "千里马", quality: "rare", level: 1, star: 0, exp: 0, owner: "未穿戴", stat: "速+8", fixed_affixes: [{ type: "spd", value: 8, label: "速+8" }], random_affixes: [] },
    { id: "item_rare_01", name: "行军丹", quality: "rare", level: 1, star: 0, exp: 0, owner: "未穿戴", stat: "HP+200", fixed_affixes: [{ type: "hp", value: 200, label: "HP+200" }], random_affixes: [] },
  ],
  achievements: { unlocked: {}, claimed: {} },
  inventory: { enhanceStone: 0, renameCard: 0, fragmentPack: 0, staminaPotion: 0, starFragments: 0, enchantStones: { atk: 0, hp: 0, spd: 0 } },
  stats: { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 },
  idle: { lastTickAt: Date.now(), offlineStartAt: Date.now(), silverPerHour: 920, grainPerHour: 28, offlineMinutes: 0, incomePerHour: { silver: 920, exp: 120, heroSoul: 0 }, modifiers: { silver: 1, exp: 1, heroSoul: 1 } },
  battle: { status: "auto", enemy: "清风寨巡哨", progress: 62, logs: ["林冲挺枪突进，刺破敌阵前锋。","鲁智深护住中军，替队伍挡下一记重斧。","敌方巡哨士气动摇，掉落银两 x120。","宋江发动义气号令，全队攻击提升 8%。"], lastBattle: null, reports: [] },
  buildings: [],
  pets: [],
  petFood: 0,
  staminaLastTick: Date.now(),
  // Sprint 3 — 碎片交换
  fragments: {},
  exchangeDaily: { date: "", count: 0 },
  exchangeHistory: [],
  // Sprint 11-A — 皮肤系统
  skins: { equipped: {}, owned: [] },
  // Sprint 12-A — 转生系统
  rebirth: { count: 0, points: 0, bonuses: { atk: 0, hp: 0, silver: 0, exp: 0 } },
  // Sprint 12-C — 剧情章节系统
  story: { read: [], currentChapter: null },
  // Sprint 13-A — VIP系统
  vip: { level: 0, totalSpent: 0 },
  // Sprint 14 — GDD系统状态扩展
  avgChoices: [],         // 已做出的AVG选择
  endingWeights: {        // 多结局权重
    recruit: 100,         // 招安
    liangshan: 100,       // 梁山不灭
    titian: 100,          // 替天行道
  },
  microDecisions: { lastTriggerAt: 0, history: [] },  // 微决策
  trainingPlan: { active: "", autoUpgrade: false, autoEnhance: false, focusHero: "" },  // 训练计划
  milestones: { reached: [], claimed: [] },  // 里程碑
  rep: { level: 1, points: 0, shopPurchases: {} },  // 聚义声望
  biography: { cleared: {}, stars: {} },  // 传记副本
  council: { lastSession: "", choices: [] },  // 议事厅
  collection: { discovered: [], progress: 0 },  // 装备图鉴
  guildWar: { season: 0, contribution: 0, dailyAttacks: 2, totalDamage: 0, rewards: [] },  // 公会战
  // Sprint 14 — 聚义声望重置系统（GDD第十八章）
  prestige: { totalValue: 0, count: 0, shopPurchases: {}, bonuses: { silver: 0, exp: 0 }, lastPrestigeAt: 0 },
});

// ---- 从 window.__HEROES_DATA__ 获取好汉数据（避免 JSON import assertion 兼容性问题） ----
const getHeroesData = () => {
  if (typeof window !== 'undefined' && window.__HEROES_DATA__) return window.__HEROES_DATA__;
  return []; // fallback for node --check
};

// ---- 从 heroes.json 随机抽取5个初始好汉（2稀有+3普通） ----
function pickInitialHeroes() {
  const allHeroes = getHeroesData() || [];
  if (!allHeroes.length) return DEFAULT_STATE.team; // 降级：返回默认阵容

  // 按稀有度分类：天罡★★★ = 稀有(star 3)，地煞★★ = 普通(star 2)
  const rare = allHeroes.filter(h => (h.rarity || "").includes("★★★"));
  const common = allHeroes.filter(h => {
    const r = h.rarity || "";
    return r.includes("★★") && !r.includes("★★★");
  });

  // Fisher-Yates 洗牌
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const pickedRare = shuffle([...rare]).slice(0, 2);
  const pickedCommon = shuffle([...common]).slice(0, 3);

  // 映射为 team 格式，与 renderHeroes / recruitHero 兼容
  function mapHero(h) {
    const baseForce = h.base_force || 400;
    const baseConst = h.base_constitution || 500;
    const baseIntel = h.base_intellect || 400;
    const baseCharisma = h.base_charisma || 500;
    // 初始好汉等级1，属性为满级的25%，随升级成长
    const lvScale = 0.25;
    const atk = Math.floor(baseForce * 0.28 * lvScale);
    const hp = Math.floor(baseConst * 0.9 * lvScale);
    const def = Math.floor(baseIntel * 0.06 * lvScale);
    const speed = Math.max(5, Math.floor(baseCharisma / 50));
    const star = (h.rarity || "").includes("★★★") ? 3 : 2;
    const power = Math.floor(atk * 3 + hp * 1.5 + 10);
    return {
      id: h.id, name: h.name, title: HERO_NICKNAMES[h.id] || "",
      level: 1, star, power, role: h.role || "战士",
      combatRole: h.combatRole || "assault", crit: h.crit || 15,
      hp, atk, def, speed, equipped: ""
    };
  }

  return [...pickedRare.map(mapHero), ...pickedCommon.map(mapHero)];
}

// ---- 核心 API ----
export function createInitialState({ now, overrides } = {}) {
  const ts = now || Date.now();
  const initialTeam = pickInitialHeroes();
  return normalizeState({ ...DEFAULT_STATE, team: initialTeam, idle: { ...DEFAULT_STATE.idle, lastTickAt: ts, offlineStartAt: ts }, staminaLastTick: ts, ...overrides });
}

export function normalizeState(state = {}) {
  const base = structuredCloneSafe(DEFAULT_STATE);
  return { ...base, ...state,
    player: { ...base.player, ...state.player },
    progress: { ...base.progress, ...state.progress },
    resources: { ...base.resources, ...state.resources },
    idle: { ...base.idle, ...state.idle, incomePerHour: { ...base.idle.incomePerHour, ...state.idle?.incomePerHour }, modifiers: { ...base.idle.modifiers, ...state.idle?.modifiers } },
    battle: { ...base.battle, ...state.battle, reports: Array.isArray(state.battle?.reports) ? state.battle.reports.slice(-20) : base.battle.reports, logs: Array.isArray(state.battle?.logs) && state.battle.logs.length ? state.battle.logs.slice(-200) : base.battle.logs },
    team: Array.isArray(state.team) && state.team.length ? state.team : base.team,
    equipment: (() => {
      const migrateFn = (e) => {
        const migrated = { ...e, star: typeof e.star === 'number' ? e.star : 0, exp: typeof e.exp === 'number' ? e.exp : 0 };
        if (!migrated.fixed_affixes && migrated.stat) {
          const numMatch = migrated.stat.match(/\d+/);
          const value = numMatch ? parseInt(numMatch[0]) : 50;
          return { ...migrated, fixed_affixes: [{ type: "atk", value, label: migrated.stat }], random_affixes: migrated.random_affixes || [] };
        }
        return migrated;
      };
      const eq = (state.equipment || base.equipment).map(migrateFn);
      if (eq.length < base.equipment.length) {
        const existingIds = new Set(eq.map(e => e.id));
        const missing = base.equipment.filter(be => !existingIds.has(be.id));
        return [...eq, ...missing];
      }
      return eq;
    })(),
    achievements: state.achievements && typeof state.achievements === "object"
      ? {
          unlocked: (state.achievements.unlocked && typeof state.achievements.unlocked === "object") ? { ...base.achievements.unlocked, ...state.achievements.unlocked } : base.achievements.unlocked,
          claimed: (state.achievements.claimed && typeof state.achievements.claimed === "object") ? { ...base.achievements.claimed, ...state.achievements.claimed } : base.achievements.claimed,
        }
      : base.achievements,
    stats: state.stats && typeof state.stats === "object"
      ? { ...base.stats, ...state.stats }
      : base.stats,
    buildings: Array.isArray(state.buildings) ? state.buildings : base.buildings,
    pets: Array.isArray(state.pets) ? state.pets : base.pets,
    petFood: typeof state.petFood === "number" ? state.petFood : base.petFood,
    // Sprint 10-B — 背包系统 inventory 兼容
    inventory: state.inventory && typeof state.inventory === "object"
      ? {
          ...base.inventory,
          enhanceStone: typeof state.inventory.enhanceStone === "number" ? state.inventory.enhanceStone : base.inventory.enhanceStone,
          renameCard: typeof state.inventory.renameCard === "number" ? state.inventory.renameCard : base.inventory.renameCard,
          fragmentPack: typeof state.inventory.fragmentPack === "number" ? state.inventory.fragmentPack : base.inventory.fragmentPack,
          staminaPotion: typeof state.inventory.staminaPotion === "number" ? state.inventory.staminaPotion : base.inventory.staminaPotion,
          starFragments: typeof state.inventory.starFragments === "number" ? state.inventory.starFragments : base.inventory.starFragments,
          enchantStones: state.inventory.enchantStones && typeof state.inventory.enchantStones === "object"
            ? { ...base.inventory.enchantStones, ...state.inventory.enchantStones }
            : base.inventory.enchantStones,
        }
      : base.inventory,
    // Sprint 3 — 碎片交换
    fragments: typeof state.fragments === "object" && !Array.isArray(state.fragments)
      ? state.fragments
      : base.fragments,
    exchangeDaily: state.exchangeDaily && typeof state.exchangeDaily === "object"
      ? { date: state.exchangeDaily.date || "", count: typeof state.exchangeDaily.count === "number" ? state.exchangeDaily.count : 0 }
      : base.exchangeDaily,
    exchangeHistory: Array.isArray(state.exchangeHistory)
      ? state.exchangeHistory.slice(-10)
      : base.exchangeHistory,
    // Sprint 9-A — 赛季战令
    battlePass: (state.battlePass && state.battlePass.seasonStartAt)
      ? state.battlePass
      : getBattlePassState(),
    // Sprint 11-A — 皮肤系统
    skins: state.skins && typeof state.skins === "object"
      ? {
          equipped: (state.skins.equipped && typeof state.skins.equipped === "object") ? { ...base.skins.equipped, ...state.skins.equipped } : base.skins.equipped,
          owned: Array.isArray(state.skins.owned) ? [...new Set(state.skins.owned)] : base.skins.owned,
        }
      : base.skins,
    // Sprint 12-A — 转生系统
    rebirth: state.rebirth && typeof state.rebirth === "object"
      ? {
          count: Math.max(0, typeof state.rebirth.count === "number" ? Math.floor(state.rebirth.count) : 0),
          points: Math.max(0, typeof state.rebirth.points === "number" ? Math.floor(state.rebirth.points) : 0),
          bonuses: state.rebirth.bonuses && typeof state.rebirth.bonuses === "object"
            ? { atk: Math.max(0, Math.floor(state.rebirth.bonuses.atk) || 0), hp: Math.max(0, Math.floor(state.rebirth.bonuses.hp) || 0), silver: Math.max(0, Math.floor(state.rebirth.bonuses.silver) || 0), exp: Math.max(0, Math.floor(state.rebirth.bonuses.exp) || 0) }
            : base.rebirth.bonuses,
        }
      : base.rebirth,
    // Sprint 12-C — 剧情章节系统
    story: state.story && typeof state.story === "object"
      ? {
          read: Array.isArray(state.story.read) ? [...new Set(state.story.read)] : [],
          currentChapter: state.story.currentChapter || null,
        }
      : base.story,
    // Sprint 13-A — VIP系统
    vip: (() => {
      const totalSpent = (state.vip && typeof state.vip.totalSpent === "number") ? Math.max(0, Math.floor(state.vip.totalSpent)) : 0;
      const level = getVipLevel(totalSpent);
      return { level, totalSpent };
    })(),
    // Sprint 14 — GDD系统状态扩展兼容
    avgChoices: Array.isArray(state.avgChoices) ? state.avgChoices : base.avgChoices,
    endingWeights: state.endingWeights && typeof state.endingWeights === "object"
      ? { ...base.endingWeights, ...state.endingWeights }
      : base.endingWeights,
    microDecisions: state.microDecisions && typeof state.microDecisions === "object"
      ? {
          lastTriggerAt: typeof state.microDecisions.lastTriggerAt === "number" ? state.microDecisions.lastTriggerAt : 0,
          history: Array.isArray(state.microDecisions.history) ? state.microDecisions.history : [],
        }
      : base.microDecisions,
    trainingPlan: state.trainingPlan && typeof state.trainingPlan === "object"
      ? {
          active: typeof state.trainingPlan.active === "string" ? state.trainingPlan.active : "",
          autoUpgrade: !!state.trainingPlan.autoUpgrade,
          autoEnhance: !!state.trainingPlan.autoEnhance,
          focusHero: typeof state.trainingPlan.focusHero === "string" ? state.trainingPlan.focusHero : "",
        }
      : base.trainingPlan,
    milestones: state.milestones && typeof state.milestones === "object"
      ? {
          reached: Array.isArray(state.milestones.reached) ? state.milestones.reached : [],
          claimed: Array.isArray(state.milestones.claimed) ? state.milestones.claimed : [],
        }
      : base.milestones,
    rep: state.rep && typeof state.rep === "object"
      ? {
          level: typeof state.rep.level === "number" ? Math.max(1, Math.floor(state.rep.level)) : 1,
          points: typeof state.rep.points === "number" ? Math.max(0, Math.floor(state.rep.points)) : 0,
          shopPurchases: state.rep.shopPurchases && typeof state.rep.shopPurchases === "object" ? state.rep.shopPurchases : {},
        }
      : base.rep,
    biography: state.biography && typeof state.biography === "object"
      ? {
          cleared: state.biography.cleared && typeof state.biography.cleared === "object" ? state.biography.cleared : {},
          stars: state.biography.stars && typeof state.biography.stars === "object" ? state.biography.stars : {},
        }
      : base.biography,
    council: state.council && typeof state.council === "object"
      ? {
          lastSession: typeof state.council.lastSession === "string" ? state.council.lastSession : "",
          choices: Array.isArray(state.council.choices) ? state.council.choices : [],
        }
      : base.council,
    guildWar: state.guildWar && typeof state.guildWar === "object"
      ? {
          season: typeof state.guildWar.season === "number" ? Math.max(0, Math.floor(state.guildWar.season)) : 0,
          contribution: typeof state.guildWar.contribution === "number" ? Math.max(0, Math.floor(state.guildWar.contribution)) : 0,
          dailyAttacks: typeof state.guildWar.dailyAttacks === "number" ? Math.max(0, Math.min(2, Math.floor(state.guildWar.dailyAttacks))) : 2,
          totalDamage: typeof state.guildWar.totalDamage === "number" ? Math.max(0, Math.floor(state.guildWar.totalDamage)) : 0,
          rewards: Array.isArray(state.guildWar.rewards) ? state.guildWar.rewards : [],
        }
      : base.guildWar,
    // Sprint 14 — 聚义声望重置系统（GDD第十八章）
    prestige: state.prestige && typeof state.prestige === "object"
      ? {
          totalValue: typeof state.prestige.totalValue === "number" ? Math.max(0, Math.floor(state.prestige.totalValue)) : 0,
          count: typeof state.prestige.count === "number" ? Math.max(0, Math.floor(state.prestige.count)) : 0,
          shopPurchases: state.prestige.shopPurchases && typeof state.prestige.shopPurchases === "object" ? { ...state.prestige.shopPurchases } : {},
          bonuses: state.prestige.bonuses && typeof state.prestige.bonuses === "object"
            ? { silver: typeof state.prestige.bonuses.silver === "number" ? state.prestige.bonuses.silver : 0, exp: typeof state.prestige.bonuses.exp === "number" ? state.prestige.bonuses.exp : 0 }
            : { silver: 0, exp: 0 },
          lastPrestigeAt: typeof state.prestige.lastPrestigeAt === "number" ? state.prestige.lastPrestigeAt : 0,
        }
      : base.prestige,
    collection: normalizeCollection(state),
  };
}

// UI 兼容：heroes = team
export function getHeroes(state) { return state.team || []; }
export function getEquipment(state) { return state.equipment || []; }
export function getBattleLogs(state) { return state.battle?.logs || []; }
export function getPlayerPower(state) {
  return (state.team || []).reduce((sum, h) => {
    // 好汉基础属性
    const baseAtk = h.atk || 0;
    const baseHp = h.hp || 0;
    const level = h.level || 1;

    // 构建加成池（从 state 中提取已知的百分比加成）
    // 建筑加成：从 buildings 计算
    const buildingAtkBonus = (state.buildings || [])
      .filter(b => b.id === 'tiejiang')
      .reduce((s, b) => s + 2 * (b.level || 1), 0) / 100;
    const buildingHpBonus = (state.buildings || [])
      .filter(b => b.id === 'yaodian')
      .reduce((s, b) => s + 3 * (b.level || 1), 0) / 100;
    const buildingBonus = Math.max(buildingAtkBonus, buildingHpBonus); // 取影响此属性的建筑加成

    // 轮回加成
    const rebirthAtk = (state.rebirth?.bonuses?.atk || 0) / 100;
    const rebirthHp = (state.rebirth?.bonuses?.hp || 0) / 100;

    // 好汉升星加成（天罡5星→6星 = +70%，此处按星级比例估算）
    const heroStarBonus = ((h.star || 1) - 1) * 0.14; // 每星约+14%，6星=+70%

    const atkBonuses = {
      heroStar: heroStarBonus,
      building: buildingAtkBonus,
      rebirth: rebirthAtk,
    };
    const hpBonuses = {
      heroStar: heroStarBonus,
      building: buildingHpBonus,
      rebirth: rebirthHp,
    };

    // 通过 cap 管道计算上限后的属性
    const cappedAtk = applyCap(baseAtk, atkBonuses, 'attack');
    const cappedHp = applyCap(baseHp, hpBonuses, 'hp');

    return sum + (h.power || cappedAtk.final * 3 + cappedHp.final * 1.5 + level * 10);
  }, 0);
}

// ---- 资源操作 ----
export function addRewards(state, reward, meta = {}) {
  const s = normalizeState(state);
  return { ...s, resources: {
    silver: s.resources.silver + (reward.silver || 0),
    grain: s.resources.grain + (reward.grain || 0),
    heroSoul: s.resources.heroSoul + (reward.heroSoul || 0),
    stamina: Math.min(120, s.resources.stamina + (reward.stamina || 0)),
    exp: s.resources.exp + (reward.exp || 0),
  }};
}

export function spendSilver(state, amount) {
  const s = normalizeState(state);
  if (s.resources.silver < amount) return null;
  return { ...s, resources: { ...s.resources, silver: s.resources.silver - amount } };
}

// ---- 体力系统 ----
export function updateStamina(state, now = Date.now()) {
  const s = normalizeState(state);
  const elapsed = Math.floor((now - (s.staminaLastTick || now)) / 1000);
  if (elapsed <= 0) return s;
  const recovered = Math.floor(elapsed / 300);
  const newStamina = Math.min(120, s.resources.stamina + recovered);
  return { ...s, resources: { ...s.resources, stamina: newStamina }, staminaLastTick: now };
}

export function consumeStamina(state, amount = 1, now = Date.now()) {
  const s = updateStamina(state, now);
  if (s.resources.stamina < amount) return null;
  return { ...s, resources: { ...s.resources, stamina: s.resources.stamina - amount } };
}

// ---- 好汉操作 ----
export function upgradeHero(state, heroId) {
  const s = normalizeState(state);
  const team = s.team.map(h => {
    if (h.id !== heroId) return h;
    const lv = h.level || 1;
    const cost = lv <= 20 ? lv * 150 : lv <= 40 ? lv * 300 : lv <= 60 ? lv * 600 : lv <= 80 ? lv * 1200 : lv * 2500;
    const newLevel = h.level + 1;
    const growth = 1.03;
    return { ...h, level: newLevel, power: Math.floor((h.power || 100) * growth), atk: Math.floor(h.atk * growth), hp: Math.floor(h.hp * growth) };
  });
  return { ...s, team };
}

// ---- 装备操作 ----
export function equipItem(state, equipId, heroId) {
  const s = normalizeState(state);
  const equip = s.equipment.map(e => e.id === equipId ? { ...e, owner: heroId } : e);
  return { ...s, equipment: equip };
}

export function unequipItem(state, equipId) {
  const s = normalizeState(state);
  const equip = s.equipment.map(e => e.id === equipId ? { ...e, owner: "未穿戴" } : e);
  return { ...s, equipment: equip };
}

// ---- 建筑操作 ----
export function upgradeBuilding(state, buildingId, cost) {
  const s = normalizeState(state);
  if (s.resources.silver < cost) return null;
  const buildings = s.buildings.map(b => b.id === buildingId ? { ...b, level: (b.level || 1) + 1 } : b);
  return { ...s, buildings, resources: { ...s.resources, silver: s.resources.silver - cost } };
}

// ---- 战斗记录 ----
export function recordBattleResult(state, battleResult) {
  const s = normalizeState(state);
  const won = battleResult.victory || battleResult.result === "win";
  const stageId = Number(battleResult.stageId ?? s.progress.currentStageId);
  const highest = won ? Math.max(s.progress.highestStageCleared, stageId) : s.progress.highestStageCleared;
  return { ...s, progress: { ...s.progress, highestStageCleared: highest, unlockedStageId: Math.max(s.progress.unlockedStageId, highest + 1), currentStageId: won ? stageId + 1 : stageId },
    battle: { ...s.battle, lastBattle: battleResult, reports: [battleResult, ...s.battle.reports].slice(0, 20) } };
}

// ---- 离线时间戳 ----
export function setIdleTimestamps(state, { lastTickAt, offlineStartAt } = {}) {
  const s = normalizeState(state);
  return { ...s, idle: { ...s.idle, lastTickAt: lastTickAt ?? s.idle.lastTickAt, offlineStartAt: offlineStartAt ?? s.idle.lastTickAt } };
}

// ---- 招募与养成 ----
export function recruitHero(state, heroConfig) {
  const s = normalizeState(state);
  const cost = heroConfig.rarity === 3 ? 5000 : heroConfig.rarity === 2 ? 2000 : 500;
  const soulCost = heroConfig.rarity === 3 ? 10 : heroConfig.rarity === 2 ? 3 : 0;
  if (s.resources.silver < cost || s.resources.heroSoul < soulCost) return null;
  const exists = s.team.find(h => h.id === heroConfig.id);
  if (exists) return null; // 已有该好汉
  const newHero = {
    id: heroConfig.id, name: heroConfig.name, title: heroConfig.nickname || "", level: 1, star: 1,
    power: Math.floor((heroConfig.baseAtk || 100) * 3 + (heroConfig.baseHp || 500) * 1.5 + 10),
    role: heroConfig.role || "战士", combatRole: heroConfig.combatRole || "assault", crit: heroConfig.crit || 15,
    hp: heroConfig.baseHp || 500, atk: heroConfig.baseAtk || 100,
    def: heroConfig.baseDef || 20, speed: heroConfig.baseSpd || 10, equipped: ""
  };
  return { ...s, team: [...s.team, newHero], resources: { ...s.resources, silver: s.resources.silver - cost, heroSoul: s.resources.heroSoul - soulCost } };
}

export function enhanceEquipment(state, equipId) {
  const s = normalizeState(state);
  const equip = s.equipment.find(e => e.id === equipId);
  if (!equip) return null;
  // 突破检查：等级达到上限时需先突破
  const bt = equip.breakthrough || { count: 0, maxLevel: 10 };
  if (equip.level >= bt.maxLevel) return { __blocked: 'breakthrough' };
  const cost = (equip.level || 1) * 200;
  if (s.resources.silver < cost) return null;
  const faccess = equip.fixed_affixes;
  const newEquip = s.equipment.map(e => {
    if (e.id !== equipId) return e;
    if (Array.isArray(faccess) && faccess.length) {
      const newValue = Math.floor(faccess[0].value * 1.1);
      const newLabel = faccess[0].label.replace(/\d+/, m => String(newValue));
      const newAffixes = [{ ...faccess[0], value: newValue, label: newLabel }];
      return { ...e, level: e.level + 1, stat: newLabel, fixed_affixes: newAffixes };
    }
    // 降级：旧格式 stat 文本处理
    return { ...e, level: e.level + 1, stat: e.stat.replace(/\d+/, m => String(Math.floor(Number(m) * 1.1))) };
  });
  return { ...s, equipment: newEquip, resources: { ...s.resources, silver: s.resources.silver - cost } };
}

export function starUpHero(state, heroId) {
  const s = normalizeState(state);
  const hero = s.team.find(h => h.id === heroId);
  if (!hero || hero.star >= 6) return null;
  const cost = hero.star <= 2 ? 1000 : hero.star <= 4 ? 5000 : 15000;
  const soulCost = hero.star <= 2 ? 5 : hero.star <= 4 ? 20 : 50;
  if (s.resources.silver < cost || s.resources.heroSoul < soulCost) return null;
  const team = s.team.map(h => h.id === heroId ? { ...h, star: h.star + 1, power: Math.floor(h.power * 1.2), atk: Math.floor(h.atk * 1.15), hp: Math.floor(h.hp * 1.15) } : h);
  return { ...s, team, resources: { ...s.resources, silver: s.resources.silver - cost, heroSoul: s.resources.heroSoul - soulCost } };
}

// ---- 建筑初始化 ----
export function addBuilding(state, id) {
  const s = normalizeState(state);
  if (s.buildings.some(b => b.id === id)) return s;
  return { ...s, buildings: [...s.buildings, { id, level: 1 }] };
}

// ---- 月卡/终身卡系统 ----
const MONTHLY_CARD_DAYS = 30;
const MONTHLY_CARD_MS = MONTHLY_CARD_DAYS * 24 * 60 * 60 * 1000;
const MONTHLY_MODIFIER = 1.5;
const LIFETIME_MODIFIER = 1.3;

export function activateMonthlyCard(state) {
  const s = normalizeState(state);
  return {
    ...s,
    player: { ...s.player, monthlyCard: true, monthlyCardExpireAt: Date.now() + MONTHLY_CARD_MS },
    idle: { ...s.idle, modifiers: { ...s.idle.modifiers, silver: MONTHLY_MODIFIER } },
  };
}

export function activateLifetimeCard(state) {
  const s = normalizeState(state);
  return {
    ...s,
    player: { ...s.player, lifetimeCard: true },
    idle: { ...s.idle, modifiers: { ...s.idle.modifiers, silver: LIFETIME_MODIFIER } },
  };
}

export function checkCardExpiry(state, now = Date.now()) {
  const s = normalizeState(state);
  if (!s.player.monthlyCard || now < s.player.monthlyCardExpireAt) return s;
  // 月卡过期，重置 modifiers.silver
  const newSilverMod = s.player.lifetimeCard ? LIFETIME_MODIFIER : 1.0;
  return {
    ...s,
    player: { ...s.player, monthlyCard: false, monthlyCardExpireAt: 0 },
    idle: { ...s.idle, modifiers: { ...s.idle.modifiers, silver: newSilverMod } },
  };
}

export function getCardBonus(state) {
  if (state.player.monthlyCard) return Math.round((MONTHLY_MODIFIER - 1) * 100);
  if (state.player.lifetimeCard) return Math.round((LIFETIME_MODIFIER - 1) * 100);
  return 0;
}

// ---- 存档序列化 ----
export function serializeState(state) {
  const s = normalizeState(state);
  return { ...s, savedAt: Date.now(), version: "1.7.0" };
}
