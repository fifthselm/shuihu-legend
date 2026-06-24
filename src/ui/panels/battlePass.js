import {
  getBattlePassState,
  saveBattlePassState,
  getLevelProgress,
  claimBattlePassReward,
  activatePremium,
  getFreeRewards,
  getPaidRewards,
  getSeasonRemaining,
  formatCountdown,
  MAX_LEVEL,
  EXP_SOURCES,
} from "../../systems/battlePass.js";
import { saveToLocal } from "../../systems/save.js";
import { fmt, showToast } from "../components.js";

function renderBattlePassNotice(app) {
  const notice = app._battlePassNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:8px 0;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._battlePassRetry ? `<button class="text-button" type="button" data-action="battlepass-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="battlepass" style="padding:6px 12px">留在战令页</button>
    </div>
  </div>`;
}

export function renderBattlePass(state, app) {
  const bp = state.battlePass || getBattlePassState();
  if (!state.battlePass) {
    state.battlePass = bp;
  }

  const remaining = getSeasonRemaining(bp);
  const progress = getLevelProgress(bp);
  const isMax = bp.level >= MAX_LEVEL;
  const freeRewards = getFreeRewards();
  const paidRewards = getPaidRewards();
  const allRewardLevels = [...new Set([...freeRewards.map((item) => item.level), ...paidRewards.map((item) => item.level)])].sort((a, b) => a - b);

  let html = `<section class="panel">
    <div class="panel-heading">
      <h2>赛季战令</h2>
      <span style="color:#fbbf24;font-size:13px">Lv.${bp.level}/${MAX_LEVEL}</span>
    </div>
    ${renderBattlePassNotice(app)}
    <div style="padding:8px 0;font-size:13px;color:#9ca3af">
      <span>赛季倒计时：</span><strong style="color:${remaining < 86400000 ? "#ef4444" : "#fbbf24"}">${formatCountdown(remaining)}</strong>
    </div>
    <div style="background:var(--card-bg,#1e1e2e);border-radius:8px;padding:12px;margin:8px 0">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span style="font-size:12px;color:#9ca3af">经验进度</span>
        <span style="font-size:12px;color:#fbbf24">${fmt(bp.exp)} 经验</span>
      </div>
      ${renderProgressBar(progress)}
      <div style="display:flex;justify-content:space-between;margin-top:4px">
        <span style="font-size:11px;color:#6b7280">${isMax ? "已满级" : `${fmt(progress.current)}/${fmt(progress.required)}`}</span>
        ${!isMax ? `<span style="font-size:11px;color:#6b7280">Lv.${progress.level} -> Lv.${progress.level + 1}</span>` : ""}
      </div>
    </div>`;

  html += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;font-size:11px;color:#6b7280">
    <span>战斗 +${EXP_SOURCES.battle}</span><span>|</span>
    <span>升级好汉 +${EXP_SOURCES.upgradeHero}</span><span>|</span>
    <span>每日任务 +${EXP_SOURCES.dailyQuest}</span><span>|</span>
    <span>PVP 胜利 +${EXP_SOURCES.pvpWin}</span>
  </div>`;

  if (!bp.paid) {
    html += `<button class="primary-action" type="button" data-action="activate-battlepass-premium" style="width:100%;margin:8px 0;background:linear-gradient(135deg,#f59e0b,#d97706);border:none;border-radius:8px;padding:10px;font-size:14px;font-weight:700;color:#000;cursor:pointer">开启付费战令，解锁付费奖励</button>`;
  } else {
    html += `<div style="text-align:center;padding:8px;margin:8px 0;background:rgba(245,158,11,.12);border-radius:8px;color:#f59e0b;font-size:13px">付费战令已激活</div>`;
  }

  html += `<div style="margin-top:12px">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;font-weight:700;text-align:center;margin-bottom:4px">
      <span style="color:var(--text,#ccc)">免费奖励</span>
      <span style="color:#f59e0b">付费奖励</span>
    </div>`;

  for (const level of allRewardLevels) {
    const freeReward = freeRewards.find((item) => item.level === level);
    const paidReward = paidRewards.find((item) => item.level === level);
    const isUnlocked = bp.level >= level;
    const isClaimedFree = bp.claimedFree.includes(level);
    const isClaimedPaid = bp.claimedPaid.includes(level);
    const opacity = isUnlocked ? "" : "opacity:0.4";
    html += `<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid var(--border,#333)">
      <div style="${opacity}">${renderRewardCell(freeReward, isUnlocked, isClaimedFree, level, "free")}</div>
      <div style="text-align:center;font-size:11px;color:${isUnlocked ? "#fbbf24" : "#555"}">
        <div>${isUnlocked ? "已解锁" : "未解锁"}</div>
        <div>Lv.${level}</div>
      </div>
      <div style="${bp.paid ? opacity : "opacity:0.25"}">${renderRewardCell(paidReward, isUnlocked && bp.paid, isClaimedPaid, level, "paid")}</div>
    </div>`;
  }

  html += `</div></section>`;
  return html;
}

function renderProgressBar(progress) {
  return `<div style="width:100%;height:8px;background:var(--border,#333);border-radius:4px;overflow:hidden">
    <div style="width:${progress.progress || 0}%;height:100%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:4px;transition:width 0.3s"></div>
  </div>`;
}

function renderRewardCell(reward, isUnlocked, isClaimed, level, track) {
  if (!reward) return '<span style="color:#555;font-size:11px">-</span>';
  const items = [];
  if (reward.silver) items.push(`银两 x${fmt(reward.silver)}`);
  if (reward.grain) items.push(`粮草 x${fmt(reward.grain)}`);
  if (reward.heroSoul) items.push(`将魂 x${reward.heroSoul}`);
  if (reward.fragmentPack) items.push(`碎片包 x${reward.fragmentPack}`);
  if (reward.limitedEquip) items.push(`<span style="color:#c084fc">${reward.limitedEquip}</span>`);
  if (reward.limitedFrame) items.push(`<span style="color:#c084fc">${reward.limitedFrame}</span>`);
  if (reward.limitedTitle) items.push(`<span style="color:#c084fc">${reward.limitedTitle}</span>`);

  if (isClaimed) {
    return `<div style="font-size:11px;line-height:1.4;text-decoration:line-through;color:#4ade80">${items.join("<br>")}</div>`;
  }
  if (isUnlocked) {
    return `<div style="font-size:11px;line-height:1.4">${items.join("<br>")}
      <button class="small-button" type="button" data-action="claim-battlepass-reward" data-bp-level="${level}" data-bp-track="${track}" style="margin-top:4px;padding:2px 8px;font-size:10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>
    </div>`;
  }
  return `<div style="font-size:11px;line-height:1.4;color:#555">${items.join("<br>")}</div>`;
}

export function handleClaimBattlePassReward(app, level, track) {
  const bp = app.state.battlePass;
  if (!bp) {
    app._battlePassNotice = { type: "error", title: "战令状态缺失", message: "当前没有可用的战令状态，请稍后重试。" };
    app._battlePassRetry = { action: "claim", level, track };
    app.render();
    return;
  }
  const result = claimBattlePassReward(bp, level, track);
  if (!result) {
    app._battlePassNotice = {
      type: "warning",
      title: "暂时无法领取战令奖励",
      message: `请先确认 Lv.${level} 奖励是否已解锁、是否已领取，或付费战令是否已激活。`,
    };
    app._battlePassRetry = { action: "claim", level, track };
    app.render();
    showToast(app, "战令奖励暂时无法领取");
    return;
  }

  app.state.battlePass = result.newBp;
  saveBattlePassState(result.newBp);
  const reward = result.reward;
  if (reward.silver) app.state.resources.silver += reward.silver;
  if (reward.grain) app.state.resources.grain += reward.grain;
  if (reward.heroSoul) app.state.resources.heroSoul += reward.heroSoul;
  if (reward.fragmentPack) {
    if (!app.state.inventory) app.state.inventory = {};
    app.state.inventory.fragmentPack = (app.state.inventory.fragmentPack || 0) + reward.fragmentPack;
  }

  saveToLocal(app.state);
  app._battlePassNotice = {
    type: "success",
    title: "战令奖励已领取",
    message: `已领取 Lv.${level} ${track === "paid" ? "付费" : "免费"}奖励。`,
  };
  app._battlePassRetry = null;
  showToast(app, "战令奖励已领取");
  app.render();
}

export function handleActivatePremium(app) {
  const bp = app.state.battlePass;
  if (!bp) {
    app._battlePassNotice = { type: "error", title: "战令状态缺失", message: "当前没有可用的战令状态，请稍后重试。" };
    app._battlePassRetry = { action: "activate-premium" };
    app.render();
    return;
  }
  if (bp.paid) {
    app._battlePassNotice = { type: "warning", title: "付费战令已激活", message: "当前赛季付费战令已经生效，无需重复开启。" };
    app._battlePassRetry = null;
    app.render();
    return;
  }
  app.state.battlePass = activatePremium(bp);
  saveBattlePassState(app.state.battlePass);
  saveToLocal(app.state);
  app._battlePassNotice = { type: "success", title: "付费战令已激活", message: "后续可直接领取已解锁的付费档奖励。" };
  app._battlePassRetry = null;
  showToast(app, "付费战令已激活");
  app.render();
}
