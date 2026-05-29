// ============================================================
// 水浒好汉传 — 离线小喽啰汇报系统
// ============================================================

// ============================================================
// 工具函数
// ============================================================

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 加权随机选择 */
function weightedPick(items) {
  const total = items.reduce((s, i) => s + i[0], 0);
  let r = Math.random() * total;
  for (const [weight, value] of items) {
    r -= weight;
    if (r <= 0) return value;
  }
  return items[items.length - 1][1];
}

// ============================================================
// 6 类事件模板（每类 10 条具体文案）
// ============================================================

const EVENT_TYPES = {
  // ---- 采集类 ----
  gathering: {
    label: "采集",
    emoji: "🌿",
    weight: 30,
    templates: [
      "小喽啰在山脚下采到一筐野果，卖了{银两}银两。",
      "几个喽啰在水泊边采到不少菱角，换了{银两}银两。",
      "采药队在密林中发现一片灵芝，药铺掌柜出价{银两}银两收购。",
      "喽啰们摘了满满三筐山枣，集市上卖了{银两}银两。",
      "后山的桃林结了果子，喽啰们挑去镇上卖了{银两}银两。",
      "几个机灵的喽啰挖到了一窝山参，换来{银两}银两。",
      "小喽啰采了一筐蘑菇，在集市上换了{银两}银两。",
      "采药队在后山峭壁上采到一株何首乌，药铺出价{银两}银两。",
      "喽啰们在芦苇荡里摸到不少鸟蛋，换了{银两}银两。",
      "几个喽啰上山砍柴时发现一片野蜂蜜，卖了{银两}银两。",
    ],
    type: "silver",
    range: [12, 45],
  },

  // ---- 巡逻类 ----
  patrol: {
    label: "巡逻",
    emoji: "🔍",
    weight: 25,
    templates: [
      "巡山的弟兄发现一处废弃矿洞，捡到{银两}银两。",
      "巡逻队在野猪林赶走一伙毛贼，缴获{银两}银两。",
      "巡夜的喽啰抓住了两个偷粮的鼠贼，追回{粮草}粮草。",
      "巡逻时在山涧中发现一袋遗落的银钱，合计{银两}银两。",
      "巡山弟兄在断金亭下挖出一坛陈年银锭，价值{银两}银两。",
      "夜里巡逻的喽啰截获了一个私盐贩子，没收{银两}银两。",
      "巡防的兄弟在关卡收到过路客商的孝敬，共{银两}银两。",
      "巡山的喽啰在金沙滩发现一箱漂来的货物，值{银两}银两。",
      "巡逻队在后山抓住一个鬼祟之人，搜出{银两}银两。",
      "巡夜的弟兄在粮仓附近赶跑了偷粮的老鼠，保住了{粮草}粮草。",
    ],
    type: "silver",
    range: [15, 55],
    // 约30%概率产出粮草
    grainChance: 0.3,
    grainRange: [6, 18],
  },

  // ---- 打探类 ----
  scouting: {
    label: "打探",
    emoji: "👁️",
    weight: 20,
    templates: [
      "探子回报，祝家庄近日戒备松懈，可趁机行事。赏银{银两}两。",
      "去东平府打探的弟兄带回消息，官府近日无暇顾及梁山。赏{银两}银两。",
      "派往江州的探子密报，蔡九知府正在筹备生辰纲。军师赏{银两}银两。",
      "安插在曾头市的眼线传来密信，史文恭近日身体抱恙。奖{银两}银两。",
      "探得高唐州知府殷天锡贪墨军饷，山寨可趁机招兵。获{银两}银两。",
      "从大名府归来的细作汇报，梁中书正在搜罗奇珍异宝。赏{银两}银两。",
      "派往东京城的探子飞鸽传书，高俅近日闭门不出。赏{银两}银两。",
      "潜入华州的细作密报，贺太守搜刮民脂，囤了大量钱财。赏{银两}银两。",
      "去蓟州打探的兄弟带回消息，辽兵近日调动频繁。军师赏{银两}银两。",
      "安插在济州府的线人回报，新任知府即将赴任。赏{银两}银两。",
    ],
    type: "silver",
    range: [20, 70],
  },

  // ---- 趣闻类 ----
  anecdote: {
    label: "趣闻",
    emoji: "😂",
    weight: 20,
    templates: [
      "李逵在酒馆喝醉了，砸坏三张桌子，赔了{银两}银两。",
      "时迁半夜溜进厨房偷吃，被厨子追了半个山寨。罚{银两}银两。",
      "武松在后山练拳，不小心打坏了一棵百年松树，赔了{银两}银两。",
      "鲁智深一时兴起倒拔垂杨柳，压坏了菜地。菜农获赔{银两}银两。",
      "燕青在集镇上卖唱，竟然赚了{银两}银两回来。",
      "几个喽啰在酒馆赌钱赢了{银两}银两，孝敬了山寨。",
      "张顺在水泊里摸鱼，意外捞上来一个钱袋，内有{银两}银两。",
      "公孙胜炼丹时意外炸了丹炉，碎片崩了李逵一脸灰。赔了{银两}银两。",
      "吴用跟人下棋连赢十局，对手恼羞成怒掀了棋盘，赔了{银两}银两。",
      "花荣在后山射箭，一箭射穿了王矮虎晾晒的新衣。赔了{银两}银两。",
    ],
    type: "anecdote",
    range: [10, 50],
    // 前5条为负面（赔钱），后5条为正面（赚钱）
    lossCount: 5,
  },

  // ---- 稀有类 ----
  rare: {
    label: "稀有",
    emoji: "⭐",
    weight: 8,
    templates: [
      "武松打虎的传闻引来了游方商人，获得{碎片}枚好汉碎片。",
      "一名云游道士路过山寨，留下{碎片}枚好汉碎片作为卦资。",
      "在藏兵洞深处发现了前人遗留的宝箱，内有{碎片}枚好汉碎片。",
      "公孙胜做法祈雨成功，天降祥瑞，获得{碎片}枚好汉碎片。",
      "戴宗日行八百里带回一件宝贝，原来是{碎片}枚好汉碎片。",
      "聚义厅后的古井中浮出一块石碑，刻有好汉机缘，获得{碎片}枚好汉碎片。",
      "朱贵在山下酒店偶遇高人，以酒换得机缘，获得{碎片}枚好汉碎片。",
      "梁山后山的石碣突然发光，公孙胜作法解读，获得{碎片}枚好汉碎片。",
      "宋江梦遇九天玄女，醒来枕边多了{碎片}枚好汉碎片。",
      "阮小七在水泊深处打捞到一块刻有符文的石板，内藏{碎片}枚好汉碎片。",
    ],
    type: "fragment",
    fragmentRange: [1, 3],
  },

  // ---- 将令类 ----
  order: {
    label: "将令",
    emoji: "📋",
    weight: 15,
    templates: [
      "林冲命喽啰操练枪法，众喽啰在演武场捡到{银两}银两。",
      "宋江令喽啰下山采购，途中遇到富商打赏{银两}银两。",
      "卢俊义命喽啰修缮寨墙，挖地基时挖出{银两}银两。",
      "吴用派喽啰下山采买纸墨，书肆老板多找了{银两}银两。",
      "关胜命喽啰操练刀马，在山道边拾得{银两}银两。",
      "呼延灼令喽啰牧马，马群踩翻一块石板露出{银两}银两。",
      "秦明命喽啰打造兵器，铁匠铺的废料中翻出{银两}银两。",
      "花荣令喽啰巡哨，在箭靶后方的草丛里发现{银两}银两。",
      "柴进命喽啰整理库房，在旧箱底翻出{银两}银两。",
      "李应令喽啰清点庄田收成，意外多出{银两}银两进账。",
    ],
    type: "silver",
    range: [18, 60],
  },
};

// ============================================================
// 事件生成
// ============================================================

/** 根据权重随机选择事件类型 */
function pickType() {
  const entries = Object.entries(EVENT_TYPES).map(
    ([key, cfg]) => [cfg.weight, key]
  );
  return weightedPick(entries);
}

/** 根据离线时长确定事件数量 */
function eventCount(offlineMinutes) {
  const hours = Math.max(0, offlineMinutes / 60);

  if (hours >= 12) return 5;
  if (hours >= 8) return Math.random() < 0.4 ? 5 : Math.random() < 0.5 ? 4 : 3;
  if (hours >= 4) return Math.random() < 0.5 ? 3 : 2;
  if (hours >= 2) return Math.random() < 0.6 ? 2 : 1;
  if (hours >= 0.5) return Math.random() < 0.5 ? 2 : 1;
  return 0;
}

/** 时间缩放因子 */
function timeFactor(offlineMinutes) {
  const hours = offlineMinutes / 60;
  return Math.max(1, Math.min(4, Math.floor(hours / 2)));
}

/** 生成单条事件 */
function generateOne(offlineMinutes) {
  const typeKey = pickType();
  const cfg = EVENT_TYPES[typeKey];
  const tpl = cfg.templates[Math.floor(Math.random() * cfg.templates.length)];
  const tplIdx = cfg.templates.indexOf(tpl);
  const tf = timeFactor(offlineMinutes);

  let silver = 0;
  let grain = 0;
  let fragment = 0;

  switch (cfg.type) {
    case "silver": {
      silver = randInt(cfg.range[0], cfg.range[1]) * tf;
      // 巡逻类有概率产出粮草
      if (cfg.grainChance && Math.random() < cfg.grainChance) {
        grain = randInt(cfg.grainRange[0], cfg.grainRange[1]) * tf;
        // 粮草模板中的 {银两} 实际为粮草，使用对应数值
        // 这里的模板是"追回{粮草}粮草"，保持 {银两} → silver, {粮草} → grain
      }
      break;
    }
    case "anecdote": {
      const isLoss = tplIdx < cfg.lossCount;
      const amount = randInt(cfg.range[0], cfg.range[1]) * tf;
      silver = isLoss ? -amount : amount;
      break;
    }
    case "fragment": {
      fragment = randInt(cfg.fragmentRange[0], cfg.fragmentRange[1]);
      break;
    }
  }

  // 填充模板（显示时银两用绝对值）
  const text = tpl
    .replace(/\{银两\}/g, String(Math.abs(silver)))
    .replace(/\{粮草\}/g, String(grain))
    .replace(/\{碎片\}/g, String(fragment));

  return { type: typeKey, label: cfg.label, emoji: cfg.emoji, text, silver, grain, fragment };
}

// ============================================================
// 公开 API
// ============================================================

/**
 * 生成离线小喽啰汇报
 *
 * @param {number} offlineMinutes - 离线分钟数
 * @returns {{ narrative: string[], bonusSilver: number, bonusGrain: number, fragment: number, events: Array<{type: string, emoji: string}> }}
 */
export function generateIdleReport(offlineMinutes) {
  const minutes = Math.min(Math.max(0, Number(offlineMinutes) || 0), 12 * 60);
  const count = eventCount(minutes);
  const narrative = [];
  const events = [];
  let bonusSilver = 0;
  let bonusGrain = 0;
  let fragment = 0;

  for (let i = 0; i < count; i++) {
    const evt = generateOne(minutes);
    narrative.push(evt.text);
    events.push({ type: evt.type, emoji: evt.emoji });
    bonusSilver += evt.silver;
    bonusGrain += evt.grain;
    fragment += evt.fragment;
  }

  return { narrative, events, bonusSilver, bonusGrain, fragment };
}

// ============================================================
// 导出到全局命名空间
// ============================================================

if (typeof window !== "undefined") {
  window.ShuihuGame = window.ShuihuGame || {};
  window.ShuihuGame.generateIdleReport = generateIdleReport;
}
