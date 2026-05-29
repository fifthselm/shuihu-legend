// ============================================================
// 水浒好汉传 — 阵型系统 (Sprint 3 Phase 1)
// ============================================================

// ---- 阵型定义 ----
const FORMATIONS = [
  { id: "yizi",    name: "一字长蛇阵", unlockAt: 1,  bonus: { atk: 5,  spd: 3 },           slots: [0, 1, 2, 3] },
  { id: "erlong",  name: "二龙出水阵", unlockAt: 3,  bonus: { atk: 8,  hp: 5 },            slots: [0, 1, 2, 3] },
  { id: "simen",   name: "四门兜底阵", unlockAt: 5,  bonus: { def: 15, hp: 8 },           slots: [0, 1, 2, 3] },
  { id: "bagua",   name: "八卦阵",     unlockAt: 8,  bonus: { atk: 10, def: 10, spd: 5 },  slots: [0, 1, 2, 3] },
  { id: "tianmen", name: "天门阵",     unlockAt: 12, bonus: { atk: 15, hp: 10, spd: 8 },   slots: [0, 1, 2, 3] },
];

// ---- 默认阵型状态 ----
const DEFAULT_FORMATION_STATE = Object.freeze({
  current: "yizi",
  unlocked: ["yizi"],
  slots: {},
});

// ---- 工具：安全读取阵型状态 ----
function getFormationState(state) {
  return state && state.formation ? state.formation : { ...DEFAULT_FORMATION_STATE };
}

// ---- API ----

/** 获取所有阵型定义 */
export function getFormations() {
  return FORMATIONS;
}

/** 获取当前激活的阵型对象（含加成） */
export function getActiveFormation(state) {
  const fs = getFormationState(state);
  const formation = FORMATIONS.find(f => f.id === fs.current);
  return formation || FORMATIONS[0];
}

/** 切换阵型 */
export function setFormation(state, id) {
  const fs = getFormationState(state);
  const formation = FORMATIONS.find(f => f.id === id);
  if (!formation) return state;
  const playerLevel = state.player?.level || 1;
  if (playerLevel < formation.unlockAt) return state;
  // 保留当前 slot 分配中属于新阵型的部分
  const newSlots = {};
  for (const slotIdx of formation.slots) {
    newSlots[slotIdx] = fs.slots[slotIdx] || "";
  }
  return {
    ...state,
    formation: { ...fs, current: id, slots: newSlots },
  };
}

/** 为好汉分配阵型站位 */
export function assignSlot(state, heroId, slotIndex) {
  const fs = getFormationState(state);
  const formation = FORMATIONS.find(f => f.id === fs.current);
  if (!formation) return state;
  if (!formation.slots.includes(slotIndex)) return state;
  // 如果该好汉已分配在其他位置，先移除
  const cleaned = {};
  for (const [k, v] of Object.entries(fs.slots)) {
    if (Number(k) !== slotIndex && v !== heroId) {
      cleaned[k] = v;
    }
  }
  cleaned[slotIndex] = heroId;
  return {
    ...state,
    formation: { ...fs, slots: cleaned },
  };
}

/** 清空某个站位 */
export function clearSlot(state, slotIndex) {
  const fs = getFormationState(state);
  const formation = FORMATIONS.find(f => f.id === fs.current);
  if (!formation || !formation.slots.includes(slotIndex)) return state;
  const newSlots = { ...fs.slots };
  delete newSlots[slotIndex];
  return {
    ...state,
    formation: { ...fs, slots: newSlots },
  };
}

/** 检查阵型是否已解锁（依赖玩家等级） */
export function isFormationUnlocked(state, formationId) {
  const fs = getFormationState(state);
  const playerLevel = state.player?.level || 1;
  if (fs.unlocked && fs.unlocked.includes(formationId)) return true;
  const formation = FORMATIONS.find(f => f.id === formationId);
  if (!formation) return false;
  return playerLevel >= formation.unlockAt;
}

/** 检查并自动解锁新阵型（玩家升级时调用） */
export function checkAndUnlockFormations(state) {
  const fs = getFormationState(state);
  const playerLevel = state.player?.level || 1;
  const newUnlocked = [...(fs.unlocked || ["yizi"])];
  for (const f of FORMATIONS) {
    if (!newUnlocked.includes(f.id) && playerLevel >= f.unlockAt) {
      newUnlocked.push(f.id);
    }
  }
  if (newUnlocked.length !== (fs.unlocked || []).length) {
    return { ...state, formation: { ...fs, unlocked: newUnlocked } };
  }
  return state;
}

// ============================================================
// 战斗加成应用
// ============================================================

/**
 * 将阵型加成应用到战斗单位（站位 + 角色 + 阵型三重加成）
 * @param {Array} allies - heroToUnit 生成的战斗单位数组（含 role 字段）
 * @param {Object} state - 完整游戏状态（读取 formation.slots 和 team）
 */
export function applyFormationBonus(allies, state) {
  if (!allies || !allies.length || !state) return;

  const formation = getActiveFormation(state);
  const fs = getFormationState(state);
  const slots = fs.slots || {};
  const bonus = formation?.bonus || {};

  // 站位角色加成表（按 slot 索引和角色类型）
  const ROLE_SLOT_BONUS = {
    // 前排 (slot 0,1) — 坦克加血、战士加攻
    front: {
      "坦克": { hp: 15, def: 10 },
      "战士": { atk: 12, hp: 5 },
      "狂战": { atk: 18 },
      "突击": { atk: 10, spd: 8 },
      default: { hp: 5, atk: 5 },
    },
    // 后排 (slot 2,3) — 射手加攻、辅助加速、法师加效果
    back: {
      "射手": { atk: 15, spd: 5 },
      "辅助": { spd: 12, hp: 8 },
      "法师": { atk: 12, spd: 5 },
      default: { spd: 5, atk: 5 },
    },
  };

  // 构建 heroId → role 映射
  const team = state.team || [];
  const heroRoleMap = {};
  for (const h of team) {
    heroRoleMap[h.id] = h.role || "";
  }

  for (let i = 0; i < allies.length; i++) {
    const ally = allies[i];
    const heroId = ally.id;

    // 1. 阵型基础加成（全员）
    if (bonus.atk) ally.atk = Math.floor(ally.atk * (1 + bonus.atk / 100));
    if (bonus.hp) { ally.maxHp = Math.floor(ally.maxHp * (1 + bonus.hp / 100)); ally.hp = ally.maxHp; }
    if (bonus.def) ally.def = Math.floor(ally.def * (1 + bonus.def / 100));
    if (bonus.spd) ally.speed = Math.floor(ally.speed * (1 + bonus.spd / 100));

    // 2. 站位角色加成（好汉在哪个 slot + 什么角色）
    let slotIdx = -1;
    for (const [k, v] of Object.entries(slots)) {
      if (v === heroId) { slotIdx = Number(k); break; }
    }
    if (slotIdx >= 0) {
      const position = slotIdx <= 1 ? "front" : "back";
      const role = heroRoleMap[heroId] || "";
      const roleBonus = ROLE_SLOT_BONUS[position][role] || ROLE_SLOT_BONUS[position].default;
      if (roleBonus.atk) ally.atk = Math.floor(ally.atk * (1 + roleBonus.atk / 100));
      if (roleBonus.hp) { ally.maxHp = Math.floor(ally.maxHp * (1 + roleBonus.hp / 100)); ally.hp = ally.maxHp; }
      if (roleBonus.def) ally.def = Math.floor(ally.def * (1 + roleBonus.def / 100));
      if (roleBonus.spd) ally.speed = Math.floor(ally.speed * (1 + roleBonus.spd / 100));
    }
  }
}
