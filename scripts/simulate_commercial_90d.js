import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(ROOT, "configs", "monetization_90d.json");

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const productById = new Map(config.shopProducts.map((product) => [product.id, product]));
const currencyIds = new Set(config.currencies.map((currency) => currency.id));

function addResources(target, rewards = {}, multiplier = 1) {
  for (const [key, value] of Object.entries(rewards)) {
    if (!currencyIds.has(key)) {
      throw new Error(`Unknown currency in reward: ${key}`);
    }
    target[key] = (target[key] || 0) + value * multiplier;
  }
}

function stagePower(stage) {
  const model = config.progressionModel;
  return Math.round(model.stagePowerBase * Math.pow(1 + model.stagePowerGrowth, Math.max(0, stage - 1)));
}

function resourcePower(resources) {
  const weights = config.progressionModel.powerFromResources;
  return Math.round(
    (resources.silver || 0) / weights.silverPerPower
      + (resources.hero_soul || 0) / weights.heroSoulPerPower
      + (resources.wine_meat || 0) / weights.wineMeatPerPower
      + (resources.refine_stone || 0) / weights.refineStonePerPower
      + (resources.advanced_refine_stone || 0) / weights.advancedRefineStonePerPower,
  );
}

function plannedPurchases(profile) {
  const purchases = [];
  for (const plan of profile.purchasePlan || []) {
    const product = productById.get(plan.productId);
    if (!product) {
      throw new Error(`${profile.id} references missing product ${plan.productId}`);
    }
    if (plan.count > product.purchaseLimitPer90d) {
      throw new Error(`${profile.id} exceeds purchase limit for ${plan.productId}`);
    }
    for (let i = 0; i < plan.count; i += 1) {
      purchases.push({ product, day: plan.day + i * Math.max(1, product.durationDays) });
    }
  }
  return purchases;
}

function activeDailyEntitlements(purchases, day) {
  const daily = {};
  let idleSilverBonus = 0;
  for (const purchase of purchases) {
    const { product } = purchase;
    const duration = Math.max(1, product.durationDays || 1);
    if (day < purchase.day || day >= purchase.day + duration) continue;
    addResources(daily, product.entitlements.daily || {});
    idleSilverBonus += product.entitlements.multipliers?.idleSilver || 0;
  }
  return { daily, idleSilverBonus };
}

function oneTimeRewardsForDay(purchases, day) {
  const rewards = {};
  for (const purchase of purchases) {
    if (purchase.day !== day) continue;
    addResources(rewards, purchase.product.entitlements.total || {});
  }
  return rewards;
}

function milestoneRewardsForDay(purchases, previousStage, currentStage, day) {
  const rewards = {};
  for (const purchase of purchases) {
    if (day < purchase.day) continue;
    for (const milestone of purchase.product.entitlements.milestones || []) {
      if (previousStage < milestone.stage && currentStage >= milestone.stage) {
        addResources(rewards, milestone.rewards || {});
      }
    }
  }
  return rewards;
}

function simulateProfile(profile) {
  const days = config.season.days;
  const resources = Object.fromEntries(config.currencies.map((currency) => [currency.id, currency.starting || 0]));
  const purchases = plannedPurchases(profile);
  const activityMultiplier = config.resourceModel.activityMultipliers[profile.activity] || 1;
  const sinkMultiplier = config.resourceModel.sinkMultipliers[profile.activity] || 1;
  const stageStride = config.progressionModel.stageStridePerDay[profile.activity] || 1;

  let freeResourcesForPower = { ...resources };
  let paidResourcesForPower = Object.fromEntries(config.currencies.map((currency) => [currency.id, 0]));
  let stage = config.season.stageRange.start;
  let teamPower = config.progressionModel.baseTeamPower;
  let blockedDays = 0;
  let silverEarned = 0;
  let silverSpent = 0;
  let paidValue = 0;
  const warnings = [];
  const daily = [];

  for (let day = 1; day <= days; day += 1) {
    const previousStage = stage;
    const paidDaily = activeDailyEntitlements(purchases, day);
    const earned = {};
    const spent = {};

    for (const [key, value] of Object.entries(config.resourceModel.dailyBase)) {
      const idleBonus = key === "silver" ? 1 + paidDaily.idleSilverBonus : 1;
      earned[key] = Math.round(value * activityMultiplier * idleBonus);
    }
    if (day % 7 === 0) addResources(earned, config.resourceModel.weeklyEventBonus, activityMultiplier);
    if (day % 30 === 0) addResources(earned, config.resourceModel.monthlyEventBonus, activityMultiplier);
    addResources(earned, paidDaily.daily);
    const paidOneTime = oneTimeRewardsForDay(purchases, day);
    addResources(earned, paidOneTime);

    for (const [key, value] of Object.entries(config.resourceModel.dailySinks)) {
      spent[key] = Math.round(value * sinkMultiplier);
    }

    addResources(resources, earned);
    for (const [key, value] of Object.entries(spent)) {
      resources[key] = (resources[key] || 0) - value;
      if (resources[key] < 0) {
        warnings.push(`${profile.id} day ${day} negative ${key}: ${Math.round(resources[key])}`);
      }
    }

    addResources(paidResourcesForPower, paidDaily.daily);
    addResources(paidResourcesForPower, paidOneTime);
    for (const [key, value] of Object.entries(earned)) {
      freeResourcesForPower[key] = (freeResourcesForPower[key] || 0) + value;
    }

    const possibleStage = Math.min(
      profile.targetStageDay90,
      Math.floor(config.season.stageRange.start + stageStride * day),
    );
    const nextStagePower = stagePower(possibleStage);
    const freePower = config.progressionModel.baseTeamPower
      + config.progressionModel.dailyFreePower * day * activityMultiplier
      + resourcePower(freeResourcesForPower);
    const paidPower = resourcePower(paidResourcesForPower);
    teamPower = freePower + paidPower + blockedDays * config.progressionModel.catchupPowerPerBlockedDay;

    if (teamPower >= nextStagePower * config.guardrails.minPowerRatio) {
      stage = possibleStage;
    } else {
      blockedDays += 1;
    }

    const milestoneRewards = milestoneRewardsForDay(purchases, previousStage, stage, day);
    addResources(resources, milestoneRewards);
    addResources(paidResourcesForPower, milestoneRewards);

    silverEarned += earned.silver || 0;
    silverSpent += spent.silver || 0;
    paidValue += Object.values(paidDaily.daily).reduce((sum, value) => sum + value, 0);
    paidValue += Object.values(paidOneTime).reduce((sum, value) => sum + value, 0);
    paidValue += Object.values(milestoneRewards).reduce((sum, value) => sum + value, 0);

    daily.push({
      day,
      stage,
      teamPower,
      requiredPower: stagePower(stage),
      silver: Math.round(resources.silver || 0),
      paidPower,
    });
  }

  const final = daily[daily.length - 1];
  const silverFlowRatio = silverEarned / Math.max(1, silverSpent);
  const paidPowerShare = final.paidPower / Math.max(1, final.teamPower);
  const entitlementValueRatio = paidValue > 0 ? paidValue / Math.max(1, purchases.length * 100000) : 1;
  const checks = {
    resourcesNoNegative: warnings.length === 0,
    silverFlowOk:
      silverFlowRatio >= config.guardrails.minSilverFlowRatio
      && silverFlowRatio <= config.guardrails.maxSilverFlowRatio,
    powerNoBlocker: blockedDays === 0 && final.teamPower >= final.requiredPower * config.guardrails.minPowerRatio,
    paidEntitlementOk:
      paidPowerShare <= config.guardrails.maxPaidPowerShare
      && entitlementValueRatio >= config.guardrails.minPaidEntitlementValueRatio,
  };

  return {
    profile: profile.id,
    name: profile.name,
    finalStage: final.stage,
    targetStage: profile.targetStageDay90,
    teamPower: final.teamPower,
    requiredPower: final.requiredPower,
    silverEnding: Math.round(resources.silver || 0),
    silverFlowRatio: Number(silverFlowRatio.toFixed(2)),
    blockedDays,
    paidPowerShare: Number(paidPowerShare.toFixed(3)),
    entitlementValueRatio: Number(entitlementValueRatio.toFixed(2)),
    checks,
    warnings,
  };
}

function validateProducts() {
  const problems = [];
  for (const product of config.shopProducts) {
    if (!product.id || !product.type) problems.push(`Invalid product shape: ${JSON.stringify(product)}`);
    if (product.entitlements?.exclusivePower && !config.guardrails.allowExclusivePower) {
      problems.push(`${product.id} grants exclusive power`);
    }
    for (const bucket of ["daily", "total"]) {
      for (const key of Object.keys(product.entitlements?.[bucket] || {})) {
        if (!currencyIds.has(key)) problems.push(`${product.id} grants unknown currency ${key}`);
      }
    }
    for (const milestone of product.entitlements?.milestones || []) {
      for (const key of Object.keys(milestone.rewards || {})) {
        if (!currencyIds.has(key)) problems.push(`${product.id} milestone grants unknown currency ${key}`);
      }
    }
  }
  return problems;
}

const productProblems = validateProducts();
const results = config.playerProfiles.map(simulateProfile);
const failedProfiles = results.filter((result) => !Object.values(result.checks).every(Boolean));
const ok = productProblems.length === 0 && failedProfiles.length === 0;

console.log("90-day commercial beta simulation");
console.table(results.map((result) => ({
  profile: result.profile,
  stage: `${result.finalStage}/${result.targetStage}`,
  powerRatio: (result.teamPower / result.requiredPower).toFixed(2),
  silver: result.silverEnding,
  flow: result.silverFlowRatio,
  blockedDays: result.blockedDays,
  paidPowerShare: result.paidPowerShare,
  checks: Object.entries(result.checks).filter(([, pass]) => pass).length + "/4",
})));

if (productProblems.length) {
  console.error("Product config problems:");
  productProblems.forEach((problem) => console.error(`- ${problem}`));
}
for (const result of results) {
  if (result.warnings.length) {
    console.error(`${result.profile} warnings:`);
    result.warnings.slice(0, 8).forEach((warning) => console.error(`- ${warning}`));
  }
}

if (!ok) {
  console.error("FAIL: commercial 90-day validation has blockers.");
  process.exitCode = 1;
} else {
  console.log("PASS: resources, combat power, and paid entitlements have no 90-day blockers.");
}
