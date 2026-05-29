// 水浒好汉传 — 里程碑系统 (GDD Ch3.6)
// 5类里程碑：关卡、战力、收集、经济、声望，整数节点触发

const MILESTONES = [
  // 关卡类 (stage)
  { id: "stage_10", type: "stage", trigger: 10, title: "初出茅庐", desc: "通关第10关", reward: { silver: 5000, heroSoul: 5 } },
  { id: "stage_50", type: "stage", trigger: 50, title: "一方豪强", desc: "通关第50关", reward: { silver: 20000, gems: 3 } },
  { id: "stage_100", type: "stage", trigger: 100, title: "威震江湖", desc: "通关第100关", reward: { silver: 50000, gems: 10 } },
  // 战力类 (power)
  { id: "power_1000", type: "power", trigger: 1000, title: "初具战力", desc: "总战力达1000" },
  { id: "power_10000", type: "power", trigger: 10000, title: "战力雄厚", desc: "总战力达10000" },
  // 收集类 (collect)
  { id: "hero_10", type: "collect", trigger: 10, title: "小聚义", desc: "收集10位好汉" },
  { id: "hero_30", type: "collect", trigger: 30, title: "群英会", desc: "收集30位好汉" },
  // 经济类 (silver)
  { id: "silver_10k", type: "silver", trigger: 10000, title: "家财万贯", desc: "累计获得1万银两" },
  { id: "silver_100k", type: "silver", trigger: 100000, title: "富甲一方", desc: "累计获得10万银两" },
  // 声望类 (rep)
  { id: "rep_3", type: "rep", trigger: 3, title: "梁山新秀", desc: "声望达到Lv3" },
];

export function getMilestones() {
  return MILESTONES;
}

function getPlayerPower(state) {
  return (state.team || []).reduce(function (sum, h) {
    return sum + (h.power || h.atk * 3 + h.hp * 1.5 + (h.level || 1) * 10);
  }, 0);
}

export function checkMilestones(state) {
  var stage = state.progress && state.progress.highestStageCleared || 0;
  var power = getPlayerPower(state);
  var heroCount = (state.team || []).length;
  var totalSilver = (state.stats && state.stats.totalSilverEarned) || (state.resources && state.resources.silver) || 0;
  var repLevel = (state.rep && state.rep.level) || 1;

  var reached = (state.milestones && state.milestones.reached) || [];
  var claimed = (state.milestones && state.milestones.claimed) || [];
  var newlyReached = [];

  for (var i = 0; i < MILESTONES.length; i++) {
    var m = MILESTONES[i];
    if (reached.indexOf(m.id) >= 0) continue;
    var value;
    switch (m.type) {
      case "stage": value = stage; break;
      case "power": value = power; break;
      case "collect": value = heroCount; break;
      case "silver": value = totalSilver; break;
      case "rep": value = repLevel; break;
      default: value = 0;
    }
    if (value >= m.trigger) {
      newlyReached.push(m.id);
    }
  }

  var allReached = reached.concat(newlyReached);
  var unclaimed = [];
  for (var j = 0; j < allReached.length; j++) {
    if (claimed.indexOf(allReached[j]) < 0) {
      unclaimed.push(allReached[j]);
    }
  }

  return { newlyReached: newlyReached, allReached: allReached, unclaimed: unclaimed };
}

export function claimMilestone(state, id) {
  var ms = MILESTONES.filter(function (m) { return m.id === id; })[0];
  if (!ms) return { error: "not_found" };
  var reached = (state.milestones && state.milestones.reached) || [];
  var claimed = (state.milestones && state.milestones.claimed) || [];
  if (reached.indexOf(id) < 0) return { error: "not_reached" };
  if (claimed.indexOf(id) >= 0) return { error: "already_claimed" };

  var newClaimed = claimed.concat([id]);
  state.milestones = { reached: reached.slice(), claimed: newClaimed };

  // Apply rewards
  if (ms.reward) {
    if (ms.reward.silver) {
      state.resources.silver = (state.resources.silver || 0) + ms.reward.silver;
    }
    if (ms.reward.heroSoul) {
      state.resources.heroSoul = (state.resources.heroSoul || 0) + ms.reward.heroSoul;
    }
    if (ms.reward.gems) {
      state.resources.gems = (state.resources.gems || 0) + ms.reward.gems;
    }
  }

  return { milestone: ms, reward: ms.reward || {} };
}
