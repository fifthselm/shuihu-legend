// === 水浒好汉传 — 英雄传记副本系统 ===
// GDD Ch19.7A — 每位好汉拥有专属副本（3关），首次通关获得大量专属碎片+银两
// 最终目标48个副本，当前实现8个核心好汉。

const BIO_DUNGEONS = [
  {
    id: "song_jiang", heroId: "song_jiang", name: "及时雨·宋江", stages: [
      { stage: 1, name: "怒杀阎婆惜", enemies: [{ name: "阎婆惜", hp: 300, atk: 25 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "浔阳楼题反诗", enemies: [{ name: "黄文炳", hp: 500, atk: 35 }], reward: { silver: 800 } },
      { stage: 3, name: "梁山聚义", enemies: [{ name: "济州守将", hp: 800, atk: 45, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "lin_chong", heroId: "lin_chong", name: "豹子头·林冲", stages: [
      { stage: 1, name: "误入白虎堂", enemies: [{ name: "高衙内", hp: 350, atk: 28 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "风雪山神庙", enemies: [{ name: "陆谦", hp: 550, atk: 38 }], reward: { silver: 800 } },
      { stage: 3, name: "火并王伦", enemies: [{ name: "王伦", hp: 850, atk: 48, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "lu_zhishen", heroId: "lu_zhishen", name: "花和尚·鲁智深", stages: [
      { stage: 1, name: "拳打镇关西", enemies: [{ name: "镇关西", hp: 320, atk: 26 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "大闹五台山", enemies: [{ name: "崔道成", hp: 520, atk: 36 }], reward: { silver: 800 } },
      { stage: 3, name: "倒拔垂杨柳", enemies: [{ name: "生铁佛", hp: 820, atk: 46, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "wu_song", heroId: "wu_song", name: "行者·武松", stages: [
      { stage: 1, name: "斗杀西门庆", enemies: [{ name: "西门庆", hp: 380, atk: 30 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "醉打蒋门神", enemies: [{ name: "蒋门神", hp: 580, atk: 40 }], reward: { silver: 800 } },
      { stage: 3, name: "景阳冈打虎", enemies: [{ name: "景阳冈猛虎", hp: 880, atk: 50, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "li_kui", heroId: "li_kui", name: "黑旋风·李逵", stages: [
      { stage: 1, name: "真假李逵", enemies: [{ name: "李鬼", hp: 310, atk: 27 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "沂岭杀四虎", enemies: [{ name: "曹太公", hp: 510, atk: 37 }], reward: { silver: 800 } },
      { stage: 3, name: "劫法场", enemies: [{ name: "沂水县都头", hp: 810, atk: 47, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "hua_rong", heroId: "hua_rong", name: "小李广·花荣", stages: [
      { stage: 1, name: "大闹清风寨", enemies: [{ name: "刘高", hp: 340, atk: 29 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "箭射秦明", enemies: [{ name: "黄信", hp: 540, atk: 39 }], reward: { silver: 800 } },
      { stage: 3, name: "梁山射雁", enemies: [{ name: "秦明", hp: 840, atk: 49, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "wu_yong", heroId: "wu_yong", name: "智多星·吴用", stages: [
      { stage: 1, name: "智取生辰纲", enemies: [{ name: "杨志", hp: 330, atk: 28 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "说三阮撞筹", enemies: [{ name: "何涛", hp: 530, atk: 38 }], reward: { silver: 800 } },
      { stage: 3, name: "布九宫八卦阵", enemies: [{ name: "蔡京爪牙", hp: 830, atk: 48, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
  {
    id: "lu_junyi", heroId: "lu_junyi", name: "玉麒麟·卢俊义", stages: [
      { stage: 1, name: "身陷大名府", enemies: [{ name: "李固", hp: 360, atk: 31 }], reward: { silver: 500, fragments: 3 } },
      { stage: 2, name: "活捉史文恭", enemies: [{ name: "贾氏", hp: 560, atk: 41 }], reward: { silver: 800 } },
      { stage: 3, name: "征讨曾头市", enemies: [{ name: "史文恭", hp: 900, atk: 52, isElite: true }], reward: { silver: 1500, fragments: 5 } },
    ],
  },
];

// ---- 公开 API ----

/** 获取全部8个副本列表 */
export function getBioList() {
  return BIO_DUNGEONS.map(d => ({
    id: d.id,
    heroId: d.heroId,
    name: d.name,
    totalStages: d.stages.length,
  }));
}

/** 获取某个副本的角色ID */
export function getBioHeroId(bioId) {
  const dungeon = BIO_DUNGEONS.find(d => d.id === bioId);
  return dungeon ? dungeon.heroId : null;
}

/**
 * 获取传记副本进度
 * @returns {{ clearedStages: number[], stars: { [stageNum: number]: number }, total: number }}
 */
export function getBioProgress(state, bioId) {
  const dungeon = BIO_DUNGEONS.find(d => d.id === bioId);
  if (!dungeon) return { clearedStages: [], stars: {}, total: 0 };

  const bio = state.biography || { cleared: {}, stars: {} };
  const stars = bio.stars?.[bioId] || {};
  const clearedStages = dungeon.stages
    .filter(s => bio.cleared?.[`${bioId}_${s.stage}`])
    .map(s => s.stage);

  return { clearedStages, stars, total: dungeon.stages.length };
}

/**
 * 生成战斗数据（提供给 runTurnBasedBattle 使用）
 * @returns {{ bioId, stage, allies, enemies, stageName, reward } | null}
 */
export function startBioBattle(state, bioId, stage) {
  const dungeon = BIO_DUNGEONS.find(d => d.id === bioId);
  if (!dungeon) return null;

  const stageData = dungeon.stages.find(s => s.stage === stage);
  if (!stageData) return null;

  const allies = (state.team || []).map(h => ({
    id: h.id,
    name: h.name,
    hp: h.hp || 200,
    atk: h.atk || 30,
    def: h.def || 10,
    speed: h.speed || 10,
    level: h.level || 1,
  }));

  const enemies = stageData.enemies.map((e, i) => ({
    id: e.id || `${bioId}_enemy_${i}`,
    name: e.name,
    hp: e.hp || 200,
    atk: e.atk || 30,
    def: e.def || 10,
    speed: e.speed || 10,
    level: e.level || 1,
    isElite: e.isElite || false,
  }));

  return { bioId, stage, allies, enemies, stageName: stageData.name, reward: stageData.reward };
}

/**
 * 通关记录（同时发放首次通关奖励）
 * @returns 新的 state 对象
 */
export function clearBioStage(state, bioId, stage, stars) {
  const dungeon = BIO_DUNGEONS.find(d => d.id === bioId);
  if (!dungeon) return state;

  const stageData = dungeon.stages.find(s => s.stage === stage);
  if (!stageData) return state;

  const clearedKey = `${bioId}_${stage}`;
  const isFirstClear = !(state.biography?.cleared?.[clearedKey]);

  // 更新传记状态
  let nextState = {
    ...state,
    biography: {
      cleared: { ...(state.biography?.cleared || {}), [clearedKey]: true },
      stars: {
        ...(state.biography?.stars || {}),
        [bioId]: {
          ...((state.biography?.stars || {})[bioId] || {}),
          [stage]: Math.max(((state.biography?.stars || {})[bioId] || {})[stage] || 0, stars),
        },
      },
    },
  };

  // 首次通关：发放奖励
  if (isFirstClear && stageData.reward) {
    // 银两奖励
    if (stageData.reward.silver) {
      nextState = {
        ...nextState,
        resources: {
          ...nextState.resources,
          silver: nextState.resources.silver + stageData.reward.silver,
        },
      };
    }

    // 专属碎片奖励
    if (stageData.reward.fragments) {
      const heroId = dungeon.heroId;
      nextState = {
        ...nextState,
        fragments: {
          ...nextState.fragments,
          [heroId]: (nextState.fragments[heroId] || 0) + stageData.reward.fragments,
        },
      };
    }
  }

  return nextState;
}

/**
 * 获取某副本全部首次通关奖励汇总
 * @returns {{ silver: number, fragments: number, heroId: string }}
 */
export function getBioRewards(bioId) {
  const dungeon = BIO_DUNGEONS.find(d => d.id === bioId);
  if (!dungeon) return { silver: 0, fragments: 0, heroId: null };

  const total = dungeon.stages.reduce(
    (acc, s) => ({
      silver: acc.silver + (s.reward?.silver || 0),
      fragments: acc.fragments + (s.reward?.fragments || 0),
    }),
    { silver: 0, fragments: 0 }
  );

  return { ...total, heroId: dungeon.heroId };
}

/**
 * 检查某关是否已通关
 */
export function isBioStageCleared(state, bioId, stage) {
  const clearedKey = `${bioId}_${stage}`;
  return !!(state.biography?.cleared?.[clearedKey]);
}

/**
 * 根据剩余HP百分比计算星级
 * @param {number} hpPercent — 0~1 的剩余HP百分比
 * @returns {number} 1~3 星
 */
export function calcBioStars(hpPercent) {
  if (hpPercent >= 0.7) return 3;
  if (hpPercent >= 0.4) return 2;
  return 1;
}
