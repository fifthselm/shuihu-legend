// === 水浒好汉传 V1.7.0 — VIP 10级系统 ===
// 累计消费银两晋升，到达门槛自动升级

const VIP_CONFIG = [
  { level: 0,  threshold: 0,       label: "平民",     benefits: {} },
  { level: 1,  threshold: 10000,   label: "VIP1·义士", benefits: { powerPct: 5, desc: "战力+5%" } },
  { level: 2,  threshold: 30000,   label: "VIP2·头领", benefits: { offlineIncomePct: 15, desc: "离线收益+15%" } },
  { level: 3,  threshold: 80000,   label: "VIP3·寨主", benefits: { dailyStamina: 20, desc: "每日体力+20" } },
  { level: 4,  threshold: 200000,  label: "VIP4·统领", benefits: { battleSilverPct: 10, desc: "战斗银两+10%" } },
  { level: 5,  threshold: 500000,  label: "VIP5·豪杰", benefits: { heroExpPct: 20, desc: "好汉经验+20%" } },
  { level: 6,  threshold: 1000000, label: "VIP6·梁山", benefits: { rebirthPointPct: 30, desc: "转生点+30%" } },
  { level: 7,  threshold: 2000000, label: "VIP7·天罡", benefits: { enhanceCostDiscount: 15, desc: "装备强化费用-15%" } },
  { level: 8,  threshold: 4000000, label: "VIP8·地煞", benefits: { reforgeExtraAttr: true, desc: "洗炼额外属性" } },
  { level: 9,  threshold: 8000000, label: "VIP9·星主", benefits: { allStatsPct: 8, desc: "全属性+8%" } },
  { level: 10, threshold: 15000000,label: "VIP10·天尊",benefits: { exclusiveTitle: true, avatarFrame: true, desc: "专属称号+头像框" } },
];

/** 根据累计消费获取当前VIP等级 */
export function getVipLevel(totalSpent) {
  let level = 0;
  for (const cfg of VIP_CONFIG) {
    if (totalSpent >= cfg.threshold) level = cfg.level;
  }
  return level;
}

/** 根据累计消费获取VIP配置信息 */
export function getVipConfig(totalSpent) {
  const level = getVipLevel(totalSpent);
  return VIP_CONFIG.find(c => c.level === level) || VIP_CONFIG[0];
}

/** 计算当前VIP等级的所有累积收益 */
export function calcVipBenefits(level) {
  const result = {
    powerPct: 0,
    offlineIncomePct: 0,
    dailyStamina: 0,
    battleSilverPct: 0,
    heroExpPct: 0,
    rebirthPointPct: 0,
    enhanceCostDiscount: 0,
    reforgeExtraAttr: false,
    allStatsPct: 0,
    exclusiveTitle: false,
    avatarFrame: false,
    desc: "",
  };
  for (let lv = 1; lv <= level; lv++) {
    const cfg = VIP_CONFIG.find(c => c.level === lv);
    if (!cfg) continue;
    const b = cfg.benefits;
    if (b.powerPct) result.powerPct += b.powerPct;
    if (b.offlineIncomePct) result.offlineIncomePct += b.offlineIncomePct;
    if (b.dailyStamina) result.dailyStamina += b.dailyStamina;
    if (b.battleSilverPct) result.battleSilverPct += b.battleSilverPct;
    if (b.heroExpPct) result.heroExpPct += b.heroExpPct;
    if (b.rebirthPointPct) result.rebirthPointPct += b.rebirthPointPct;
    if (b.enhanceCostDiscount) result.enhanceCostDiscount = Math.max(result.enhanceCostDiscount, b.enhanceCostDiscount);
    if (b.reforgeExtraAttr) result.reforgeExtraAttr = true;
    if (b.allStatsPct) result.allStatsPct += b.allStatsPct;
    if (b.exclusiveTitle) result.exclusiveTitle = true;
    if (b.avatarFrame) result.avatarFrame = true;
  }
  result.desc = VIP_CONFIG.find(c => c.level === level)?.benefits.desc || "";
  return result;
}

/** 累加VIP消费经验（银两消费），返回新state（自动计算VIP等级） */
export function addVipExp(state, amount) {
  if (!amount || amount <= 0) return state;
  const totalSpent = (state.vip?.totalSpent || 0) + amount;
  const newLevel = getVipLevel(totalSpent);
  const oldLevel = state.vip?.level || 0;
  return {
    ...state,
    vip: { level: newLevel, totalSpent },
    _vipLevelUp: newLevel > oldLevel ? { from: oldLevel, to: newLevel } : null,
  };
}

/** 获取VIP升级进度 */
export function getVipProgress(totalSpent) {
  const currentLevel = getVipLevel(totalSpent);
  const currentCfg = VIP_CONFIG.find(c => c.level === currentLevel) || VIP_CONFIG[0];
  const nextCfg = VIP_CONFIG.find(c => c.level === currentLevel + 1);

  if (!nextCfg) {
    // 已满级
    return { currentLevel, nextLevel: null, currentThreshold: currentCfg.threshold, nextThreshold: currentCfg.threshold, progress: 100, label: VIP_CONFIG[10].label, maxed: true };
  }

  const range = nextCfg.threshold - currentCfg.threshold;
  const progress = totalSpent > currentCfg.threshold ? Math.min(100, Math.round((totalSpent - currentCfg.threshold) / range * 100)) : 0;

  return {
    currentLevel,
    nextLevel: currentLevel + 1,
    currentThreshold: currentCfg.threshold,
    nextThreshold: nextCfg.threshold,
    progress,
    label: currentCfg.label,
    nextLabel: nextCfg.label,
    maxed: false,
  };
}

export { VIP_CONFIG };
