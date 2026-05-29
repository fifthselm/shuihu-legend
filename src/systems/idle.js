// ============================================================
// 水浒好汉传 — 离线收益系统
// ============================================================

import { normalizeState as normalizeGameState } from "./state.js";
import { getBuildingLevel } from "./buildings.js";
import { applyCap } from "./cap.js";

// ============================================================
// 离线事件池（5种类型, 每种多个模板）
// ============================================================

const EVENT_POOL = {
  boss_encounter: {
    label: "BOSS遭遇",
    templates: [
      "探子急报: {boss} 率领一队人马在 {location} 设伏, 已有 {count} 名过路客商遭劫!",
      "前方哨探来报: {location} 附近出现了 {boss}, 此人武艺高强, 弟兄们需多加小心!",
      "营帐外来了一名江湖人士, 声称在 {location} 遇到了 {boss}, 愿为梁山带路剿灭此贼。",
    ],
    data: {
      boss: ["镇关西", "蒋门神", "西门庆", "高衙内", "陆谦", "牛二", "董超", "薛霸"],
      location: ["十字坡", "景阳冈", "野猪林", "快活林", "浔阳江", "清风山", "二龙山", "桃花山", "白虎岭"],
      count: ["三五", "十余", "数十", "近百"],
    },
  },

  rare_loot: {
    label: "稀有掉落",
    templates: [
      "巡逻的弟兄在 {location} 发现了一个隐秘山洞, 里面藏有 {item}!",
      "一名蒙面侠客路过山寨, 留下 {item} 作为投名状。",
      "打扫战场时, 从敌将身上搜出了 {item}, 当真是意外之喜!",
      "探宝队在 {location} 挖掘地基时, 意外出土了 {item}。",
    ],
    data: {
      location: ["后山密林", "断金亭旧址", "聚义厅地基", "水泊浅滩", "南山坡", "藏兵洞"],
      item: ["一对镔铁双刀", "一件金丝软甲", "一册失传拳谱", "三枚霹雳弹", "五两金叶子", "一张藏宝图", "一壶百草美酒", "一件雁翎金甲"],
    },
  },

  hero_anecdote: {
    label: "好汉趣闻",
    templates: [
      "{hero} 闲来在 {place} 指点弟兄们武艺, 众人受益匪浅, 士气大振!",
      "营中传闻: {hero} 昨夜在 {place} 三碗不过岗, 醉后打了一套拳, 围观者无不叫好。",
      "今日份笑谈: {hero} 与 {hero2} 在 {place} 比试酒量, 结果双双醉倒, 被喽啰抬回营帐。",
      "{hero} 在山下救了一名被欺压的百姓, 百姓感激涕零, 逢人便夸梁山好汉义薄云天。",
    ],
    data: {
      hero: ["林冲", "鲁智深", "宋江", "武松", "李逵", "杨志", "花荣", "燕青", "卢俊义", "吴用"],
      hero2: ["李逵", "鲁智深", "武松", "林冲", "燕青", "杨志", "花荣", "宋江"],
      place: ["演武场", "聚义厅", "忠义堂前", "水泊岸边", "后山松林", "杏黄旗下"],
    },
  },

  building_upgrade: {
    label: "建筑升级",
    templates: [
      "{building} 扩建完工! 山寨规模进一步扩大, 吸引更多江湖豪杰前来投奔。",
      "工匠们连日赶工, {building} 修缮一新。吴用军师称此举可提升山寨防御三成。",
      "戴宗从江州带回消息: 可用 {resource} 换取 {building} 的升级图纸, 是否派人前往?",
    ],
    data: {
      building: ["聚义厅", "忠义堂", "演武场", "粮仓", "兵器库", "马厩", "瞭望塔", "水寨大门"],
      resource: ["三百两白银", "五百石粮草", "一百两黄金", "一批铁矿石"],
    },
  },

  march_report: {
    label: "行军见闻",
    templates: [
      "行军途中, 队伍经过 {location}, 此地 {description}。弟兄们稍作休整, 补充了干粮和饮水。",
      "斥候带回情报: {location} 的官府近日 {activity}, 对我梁山威胁不大, 可暂不予理会。",
      "途经 {location} 时, 遇到一伙流民, 其中几人自愿加入梁山。队伍新增了数名新兵。",
      "前方道路因 {weather} 变得泥泞难行, 行军速度放缓。探路队已前去寻找捷径。",
    ],
    data: {
      location: ["黄泥岗", "蜈蚣岭", "飞云浦", "鸳鸯楼", "翠屏山", "独龙冈", "曾头市", "东平府"],
      description: ["山清水秀, 百姓安居", "地势险要, 易守难攻", "商贾云集, 繁华热闹", "荒凉偏僻, 人烟稀少"],
      activity: ["征收新税", "招募乡勇", "加固城防", "押运生辰纲"],
      weather: ["连日大雨", "狂风骤起", "大雾弥漫", "风雪交加"],
    },
  },
};

// ============================================================
// 事件生成
// ============================================================

/** 随机选择一个事件类型 */
function pickEventType() {
  const types = Object.keys(EVENT_POOL);
  return types[Math.floor(Math.random() * types.length)];
}

/** 填充模板中的占位符 */
function fillTemplate(template, data) {
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    const pool = data[key];
    if (Array.isArray(pool) && pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return `{${key}}`;
  });
}

/** 生成一条随机事件 */
function generateEvent() {
  const type = pickEventType();
  const config = EVENT_POOL[type];
  const template = config.templates[Math.floor(Math.random() * config.templates.length)];
  const text = fillTemplate(template, config.data);
  return {
    type,
    label: config.label,
    text,
  };
}

// ============================================================
// 离线收益加速
// ============================================================

/**
 * 计算综合离线收益加速倍率
 *
 * 规则：
 *   - 月卡用户（未过期）：×1.5
 *   - 终身卡用户：×2.0（终身卡与月卡互斥，终身卡优先）
 *   - 建筑"仓库"升级：每级+10%离线收益
 *   - VIP等级（基于累计充值/消费）：每级+5%
 *
 * @param {object} state - 游戏状态
 * @returns {{ multiplier: number, sources: {label:string, value:number}[], breakdown: string }}
 */
export function getOfflineMultiplier(state) {
  const sources = [];
  let multiplier = 1.0;

  // 终身卡优先 → ×2.0
  if (state.player?.lifetimeCard) {
    multiplier = 2.0;
    sources.push({ label: '终身卡', value: 2.0 });
  }
  // 月卡未过期 → ×1.5
  else if (state.player?.monthlyCard && state.player?.monthlyCardExpireAt > Date.now()) {
    multiplier = 1.5;
    sources.push({ label: '月卡', value: 1.5 });
  }

  // 建筑"仓库"：每级+10%
  const warehouseLevel = getBuildingLevel(state, 'cangku');
  if (warehouseLevel > 0) {
    const bonus = warehouseLevel * 0.1;
    multiplier += bonus;
    sources.push({ label: `仓库Lv${warehouseLevel}`, value: bonus });
  }

  // VIP等级：每级+5%
  const vipLevel = state.player?.vipLevel || 0;
  if (vipLevel > 0) {
    const bonus = vipLevel * 0.05;
    multiplier += bonus;
    sources.push({ label: `VIP Lv${vipLevel}`, value: bonus });
  }

  const breakdown = sources.map(s => s.label).join('+');

  return {
    multiplier: Math.round(multiplier * 100) / 100,
    sources,
    breakdown,
  };
}

// ============================================================
// 离线收益计算
// ============================================================

/**
 * 计算离线收益
 *
 * @param {object} state - 游戏状态
 * @returns {{ silver: number, grain: number, offlineMinutes: number, events: object[], multiplier: number }}
 *   - silver: 离线产出的银两
 *   - grain: 离线产出的粮草
 *   - offlineMinutes: 实际计算的离线分钟数（上限12小时）
 *   - events: 离线期间触发的随机事件列表
 *   - multiplier: 应用的离线加速倍率
 */
export function calculateIdleReward(state) {
  const current = normalizeGameState(state);
  const idle = current.idle || {};

  // 离线时长（分钟）
  const rawMinutes = Number(idle.offlineMinutes) || 0;
  // 最大累积12小时
  const cappedMinutes = Math.min(rawMinutes, 12 * 60);
  const offlineHours = cappedMinutes / 60;

  // 每小时产出
  const silverPerHour = Number(idle.silverPerHour) || 0;
  const grainPerHour = Number(idle.grainPerHour) || 0;

  // 获取离线加速倍率
  const { multiplier } = getOfflineMultiplier(current);

  // cap管道：计算挂机银两/经验加成上限
  // 构建加成池
  const buildingSilver = (current.buildings || [])
    .filter(b => b.id === 'jiuguan')
    .reduce((s, b) => s + 5 * (b.level || 1), 0) / 100;
  const rebirthSilver = (current.rebirth?.bonuses?.silver || 0) / 100;
  const idleBonuses = {
    building: buildingSilver,
    rebirth: rebirthSilver,
  };

  // 通过cap管道计算加成后的时产
  const cappedSilverRate = applyCap(silverPerHour, idleBonuses, 'attack');
  const cappedSilver = cappedSilverRate.final;

  // 离线收益 = 时产 × 小时数 × 0.6 × 加速倍率
  const silver = Math.floor(cappedSilver * offlineHours * 0.6 * multiplier);
  const grain = Math.floor(grainPerHour * offlineHours * 0.6 * multiplier);

  // 根据离线时长随机触发事件
  const events = [];
  // 每离线约2小时有机会触发一次"小喽啰汇报"事件
  const maxEventChances = Math.min(Math.floor(offlineHours / 2), 4);
  for (let i = 0; i < maxEventChances; i++) {
    if (Math.random() < 0.55) {
      events.push(generateEvent());
    }
  }

  return {
    silver,
    grain,
    offlineMinutes: cappedMinutes,
    events,
    multiplier,
  };
}

// ============================================================
// 导出到全局命名空间
// ============================================================

if (typeof window !== "undefined") {
  window.ShuihuGame = window.ShuihuGame || {};
  window.ShuihuGame.calculateIdleReward = calculateIdleReward;
  window.ShuihuGame.getOfflineMultiplier = getOfflineMultiplier;
}
