// 水浒好汉传 — 限时活动系统 (GDD Ch15 MVP)
// 3种活动模板：全服Boss暴走、节日登录礼、限时掉落UP

import { addRewards } from "./state.js";

// ---- 活动模板定义 ----
const EVENT_TEMPLATES = [
  {
    id: "boss_rampage",
    type: "boss_rampage",
    name: "全服Boss暴走",
    icon: "👹",
    desc: "Boss属性翻倍，全服累计伤害领奖！",
    durationDays: 2, // 周末2天
    schedule: "weekend", // 每周六日开始
    rewards: [
      { threshold: 5000,  reward: { silver: 500,  heroSoul: 1 }, label: "累计伤害5000" },
      { threshold: 20000, reward: { silver: 1500, heroSoul: 3 }, label: "累计伤害20000" },
      { threshold: 50000, reward: { silver: 4000, heroSoul: 8 }, label: "累计伤害50000" },
    ],
  },
  {
    id: "login_gift",
    type: "login_gift",
    name: "节日登录礼",
    icon: "🎁",
    desc: "连续7天登录，每天领取不同好礼！",
    durationDays: 7,
    schedule: "monthly_first", // 每月1日开始
    dailyRewards: [
      { day: 1, label: "第1天", reward: { silver: 300 } },
      { day: 2, label: "第2天", reward: { silver: 500, grain: 50 } },
      { day: 3, label: "第3天", reward: { silver: 800, heroSoul: 2 } },
      { day: 4, label: "第4天", reward: { silver: 1000, grain: 80 } },
      { day: 5, label: "第5天", reward: { silver: 1500, heroSoul: 3 } },
      { day: 6, label: "第6天", reward: { silver: 2000, grain: 100 } },
      { day: 7, label: "第7天", reward: { silver: 3000, heroSoul: 5, grain: 150 } },
    ],
  },
  {
    id: "drop_up",
    type: "drop_up",
    name: "限时掉落UP",
    icon: "⬆️",
    desc: "指定关卡银两/粮草掉率翻倍！",
    durationDays: 3,
    schedule: "rotating", // 每两周一轮
    boostStages: [5, 10, 15, 20, 25], // 翻倍关卡
    boostRate: 2, // 掉落翻倍
  },
];

// ---- 工具函数 ----
function dayStart(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function getDayOfWeek(ts) {
  return new Date(ts).getDay(); // 0=日, 6=六
}

function getMonthDay(ts) {
  return new Date(ts).getDate();
}

// 周六凌晨0点
function getSaturdayStart(now) {
  const d = new Date(now);
  const day = d.getDay();
  const diff = day === 6 ? 0 : (6 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  return dayStart(d.getTime());
}

// 当月1日
function getMonthFirstDay(now) {
  const d = new Date(now);
  d.setDate(1);
  return dayStart(d.getTime());
}

// 计算活动有效时间段
function getEventPeriod(tmpl, now) {
  const ts = now || Date.now();
  switch (tmpl.schedule) {
    case "weekend": {
      // 最近一个周六0点 ~ 周一0点
      const sat = getSaturdayStart(ts);
      return { start: sat, end: sat + tmpl.durationDays * 86400000 };
    }
    case "monthly_first": {
      const first = getMonthFirstDay(ts);
      return { start: first, end: first + tmpl.durationDays * 86400000 };
    }
    case "rotating": {
      // 每14天一轮，从epoch偏移算起
      const epoch = new Date("2026-01-05").getTime(); // 一个周一的0点
      const cycleMs = 14 * 86400000;
      const elapsed = ts - epoch;
      const cycleStart = epoch + Math.floor(elapsed / cycleMs) * cycleMs;
      return { start: cycleStart, end: cycleStart + tmpl.durationDays * 86400000 };
    }
    default:
      return null;
  }
}

// ---- 公开 API ----

/**
 * 获取当前活跃的活动列表
 * @param {number} [now] 当前时间戳
 * @returns {Array} 活跃活动数组
 */
export function getActiveEvents(now) {
  const ts = now || Date.now();
  return EVENT_TEMPLATES
    .map(tmpl => {
      const period = getEventPeriod(tmpl, ts);
      if (!period) return null;
      const isActive = ts >= period.start && ts < period.end;
      if (!isActive) return null;
      const remaining = Math.max(0, period.end - ts);
      return {
        id: tmpl.id,
        type: tmpl.type,
        name: tmpl.name,
        icon: tmpl.icon,
        desc: tmpl.desc,
        startAt: period.start,
        endAt: period.end,
        remaining,
        // 附带模板数据，供面板使用
        _template: tmpl,
      };
    })
    .filter(Boolean);
}

/**
 * 对于"限时掉落UP"活动，检查当前关卡是否享受掉落加成
 * @param {Object} state
 * @param {number} stageId 关卡号
 * @returns {{ active: boolean, multiplier: number }}
 */
export function getDropBoost(state, stageId) {
  const active = getActiveEvents();
  const dropEvent = active.find(e => e.type === "drop_up");
  if (!dropEvent) return { active: false, multiplier: 1 };
  const boostStages = dropEvent._template.boostStages || [];
  if (!boostStages.includes(stageId)) return { active: false, multiplier: 1 };
  return { active: true, multiplier: dropEvent._template.boostRate || 2 };
}

// ---- 活动进度与领取 ----

function getEventState(state) {
  // 用内存/state上保存的活动进展
  if (!state._events) {
    state._events = {};
  }
  return state._events;
}

/**
 * 检查活动奖励是否可领取
 * @param {Object} state
 * @param {string} eventId
 * @returns {Object|null} { reward, index, label } 或 null
 */
export function checkEventReward(state, eventId) {
  const active = getActiveEvents();
  const event = active.find(e => e.id === eventId);
  if (!event) return null; // 活动未激活

  const tmpl = event._template;
  const evState = getEventState(state);

  if (!evState[eventId]) {
    evState[eventId] = {};
  }

  switch (tmpl.type) {
    case "boss_rampage": {
      // 根据全服累计伤害来检查阈值
      // 简化：用state上保存的bossRampageDamage
      const dmg = evState[eventId].damage || 0;
      const claimed = evState[eventId].claimed || [];
      for (let i = 0; i < tmpl.rewards.length; i++) {
        const r = tmpl.rewards[i];
        if (dmg >= r.threshold && !claimed.includes(i)) {
          return { reward: r.reward, index: i, label: r.label, type: "boss_rampage" };
        }
      }
      return null;
    }
    case "login_gift": {
      const signed = evState[eventId].signedDays || [];
      const today = new Date().toISOString().slice(0, 10);
      const dayIndex = signed.length; // 已签天数 = 下一次领取的天数
      if (dayIndex >= tmpl.dailyRewards.length) return null;
      const dr = tmpl.dailyRewards[dayIndex];
      // 检查今天是否已签到
      if (signed.includes(today)) return null;
      return { reward: dr.reward, index: dayIndex, label: dr.label, type: "login_gift" };
    }
    case "drop_up": {
      // 掉落UP活动不用领取奖励，仅buff
      return null;
    }
    default:
      return null;
  }
}

/**
 * 领取活动奖励
 * @param {Object} state
 * @param {string} eventId
 * @returns {Object|null} 更新后的状态，或 null
 */
export function claimEventReward(state, eventId) {
  const check = checkEventReward(state, eventId);
  if (!check) return null;

  const evState = getEventState(state);
  if (!evState[eventId]) evState[eventId] = {};

  switch (check.type) {
    case "boss_rampage": {
      // 标记已领取
      if (!evState[eventId].claimed) evState[eventId].claimed = [];
      evState[eventId].claimed.push(check.index);
      const next = addRewards(state, check.reward);
      next._events = { ...evState };
      return next;
    }
    case "login_gift": {
      const today = new Date().toISOString().slice(0, 10);
      if (!evState[eventId].signedDays) evState[eventId].signedDays = [];
      evState[eventId].signedDays.push(today);
      const next = addRewards(state, check.reward);
      next._events = { ...evState };
      return next;
    }
    default:
      return null;
  }
}

/**
 * 累计Boss暴走伤害（供世界Boss/战斗系统调用）
 * @param {Object} state
 * @param {number} damage
 * @returns {Object} 更新后的state
 */
export function addBossRampageDamage(state, damage) {
  const evState = getEventState(state);
  if (!evState.boss_rampage) evState.boss_rampage = {};
  evState.boss_rampage.damage = (evState.boss_rampage.damage || 0) + damage;
  return { ...state, _events: { ...evState } };
}

/**
 * 获取活动倒计时文本
 * @param {number} remainingMs 
 * @returns {string}
 */
export function eventCountdownText(remainingMs) {
  if (remainingMs <= 0) return "已结束";
  const h = Math.floor(remainingMs / 3600000);
  const m = Math.floor((remainingMs % 3600000) / 60000);
  const s = Math.floor((remainingMs % 60000) / 1000);
  if (h > 24) {
    const d = Math.floor(h / 24);
    return `${d}天${h % 24}时后结束`;
  }
  if (h > 0) return `${h}时${m}分后结束`;
  if (m > 0) return `${m}分${s}秒后结束`;
  return `${s}秒后结束`;
}

/**
 * 获取Boss暴走伤害进度
 * @param {Object} state
 * @returns {number}
 */
export function getRampageDamage(state) {
  const evState = getEventState(state);
  return (evState.boss_rampage && evState.boss_rampage.damage) || 0;
}

/**
 * 获取登录礼已签天数
 * @param {Object} state
 * @returns {number}
 */
export function getLoginGiftSignedDays(state) {
  const evState = getEventState(state);
  return (evState.login_gift && evState.login_gift.signedDays ? evState.login_gift.signedDays.length : 0);
}
