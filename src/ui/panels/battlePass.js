// 水浒好汉传 V1.5.6 — 赛季战令面板
import {
  getBattlePassState, saveBattlePassState, getLevelProgress,
  addBattlePassExp, claimBattlePassReward, activatePremium,
  getFreeRewards, getPaidRewards, getSeasonRemaining, formatCountdown,
  MAX_LEVEL, EXP_SOURCES,
} from "../../systems/battlePass.js";
import { saveToLocal } from "../../systems/save.js";
import { fmt, showToast } from "../components.js";

export function renderBattlePass(state, app) {
  let bp = state.battlePass || getBattlePassState();
  if (!state.battlePass) {
    state.battlePass = bp;
  }

  const remaining = getSeasonRemaining(bp);
  const progress = getLevelProgress(bp);
  const isMax = bp.level >= MAX_LEVEL;

  const freeRewards = getFreeRewards();
  const paidRewards = getPaidRewards();
  const allRewardLevels = [...new Set([...freeRewards.map(r => r.level), ...paidRewards.map(r => r.level)])].sort((a, b) => a - b);

  let html = `<section class="panel">
    <div class="panel-heading">
      <h2>🎫 赛季战令</h2>
      <span style="color:#fbbf24;font-size:13px">Lv.${bp.level}/${MAX_LEVEL}</span>
    </div>
    <div style="padding:8px 0;font-size:13px;color:#9ca3af">
      <span>赛季倒计时：</span><strong style="color:${remaining < 86400000 ? '#ef4444' : '#fbbf24'}">${formatCountdown(remaining)}</strong>
    </div>
    <div style="background:var(--card-bg,#1e1e2e);border-radius:8px;padding:12px;margin:8px 0">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span style="font-size:12px;color:#9ca3af">经验进度</span>
        <span style="font-size:12px;color:#fbbf24">${fmt(bp.exp)} 经验</span>
      </div>
      ${renderProgressBar(progress)}
      <div style="display:flex;justify-content:space-between;margin-top:4px">
        <span style="font-size:11px;color:#6b7280">${isMax ? '已满级' : `${fmt(progress.current)}/${fmt(progress.required)}`}</span>
        ${!isMax ? `<span style="font-size:11px;color:#6b7280">Lv.${progress.level} → Lv.${progress.level + 1}</span>` : ''}
      </div>
    </div>`;

  // 经验来源说明
  html += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;font-size:11px;color:#6b7280">
    <span>战斗+${EXP_SOURCES.battle}</span><span>|</span>
    <span>升级好汉+${EXP_SOURCES.upgradeHero}</span><span>|</span>
    <span>每日任务+${EXP_SOURCES.dailyQuest}</span><span>|</span>
    <span>PVP胜利+${EXP_SOURCES.pvpWin}</span>
  </div>`;

  // 付费战令激活按钮
  if (!bp.paid) {
    html += `<button class="primary-action" type="button" data-action="activate-battlepass-premium" style="width:100%;margin:8px 0;background:linear-gradient(135deg,#f59e0b,#d97706);border:none;border-radius:8px;padding:10px;font-size:14px;font-weight:700;color:#000;cursor:pointer">
      🔥 开通付费战令 · 双倍奖励
    </button>`;
  } else {
    html += `<div style="text-align:center;padding:8px;margin:8px 0;background:rgba(245,158,11,.12);border-radius:8px;color:#f59e0b;font-size:13px">
      ⭐ 付费战令已激活
    </div>`;
  }

  // 奖励路线 — 双轨对比
  html += `<div style="margin-top:12px">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;font-weight:700;text-align:center;margin-bottom:4px">
      <span style="color:var(--text,#ccc)">🆓 免费奖励</span>
      <span style="color:#f59e0b">🔥 付费奖励</span>
    </div>`;

  for (const lv of allRewardLevels) {
    const fr = freeRewards.find(r => r.level === lv);
    const pr = paidRewards.find(r => r.level === lv);
    const isUnlocked = bp.level >= lv;
    const isClaimedFree = bp.claimedFree.includes(lv);
    const isClaimedPaid = bp.claimedPaid.includes(lv);
    const opacity = isUnlocked ? '' : 'opacity:0.4';

    html += `<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid var(--border,#333)">
      <div style="${opacity}">${renderRewardCell(fr, isUnlocked, isClaimedFree, lv, "free")}</div>
      <div style="text-align:center;font-size:11px;color:${isUnlocked ? '#fbbf24' : '#555'}">
        <div>${isUnlocked ? '🔓' : '🔒'}</div>
        <div>Lv.${lv}</div>
      </div>
      <div style="${bp.paid ? opacity : 'opacity:0.25'}">${renderRewardCell(pr, isUnlocked && bp.paid, isClaimedPaid, lv, "paid")}</div>
    </div>`;
  }

  html += `</div></section>`;
  return html;
}

function renderProgressBar(progress) {
  const pct = progress.progress || 0;
  return `<div style="width:100%;height:8px;background:var(--border,#333);border-radius:4px;overflow:hidden">
    <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:4px;transition:width 0.3s"></div>
  </div>`;
}

function renderRewardCell(reward, isUnlocked, isClaimed, level, track) {
  if (!reward) return '<span style="color:#555;font-size:11px">—</span>';

  if (isClaimed) {
    let items = [];
    if (reward.silver) items.push(`银两×${fmt(reward.silver)}`);
    if (reward.grain) items.push(`粮草×${fmt(reward.grain)}`);
    if (reward.heroSoul) items.push(`将魂×${reward.heroSoul}`);
    if (reward.fragmentPack) items.push(`碎片包×${reward.fragmentPack}`);
    if (reward.limitedEquip) items.push(reward.limitedEquip);
    if (reward.limitedFrame) items.push(reward.limitedFrame);
    if (reward.limitedTitle) items.push(reward.limitedTitle);
    return `<div style="font-size:11px;line-height:1.4;text-decoration:line-through;color:#4ade80">${items.join("<br>")}</div>`;
  }

  if (isUnlocked) {
    let items = [];
    if (reward.silver) items.push(`银两×${fmt(reward.silver)}`);
    if (reward.grain) items.push(`粮草×${fmt(reward.grain)}`);
    if (reward.heroSoul) items.push(`将魂×${reward.heroSoul}`);
    if (reward.fragmentPack) items.push(`碎片包×${reward.fragmentPack}`);
    if (reward.limitedEquip) items.push(`<span style="color:#c084fc">${reward.limitedEquip}</span>`);
    if (reward.limitedFrame) items.push(`<span style="color:#c084fc">${reward.limitedFrame}</span>`);
    if (reward.limitedTitle) items.push(`<span style="color:#c084fc">${reward.limitedTitle}</span>`);
    return `<div style="font-size:11px;line-height:1.4">${items.join("<br>")}
      <button class="small-button" type="button" data-action="claim-battlepass-reward" data-bp-level="${level}" data-bp-track="${track}" style="margin-top:4px;padding:2px 8px;font-size:10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>
    </div>`;
  }

  let items = [];
  if (reward.silver) items.push(`银两×${fmt(reward.silver)}`);
  if (reward.grain) items.push(`粮草×${fmt(reward.grain)}`);
  if (reward.heroSoul) items.push(`将魂×${reward.heroSoul}`);
  if (reward.fragmentPack) items.push(`碎片包×${reward.fragmentPack}`);
  if (reward.limitedEquip) items.push(`<span style="color:#c084fc">${reward.limitedEquip}</span>`);
  if (reward.limitedFrame) items.push(`<span style="color:#c084fc">${reward.limitedFrame}</span>`);
  if (reward.limitedTitle) items.push(`<span style="color:#c084fc">${reward.limitedTitle}</span>`);
  return `<div style="font-size:11px;line-height:1.4;color:#555">${items.join("<br>")}</div>`;
}

// 领取战令奖励（由 bindEvents 调用）
export function handleClaimBattlePassReward(app, level, track) {
  const bp = app.state.battlePass;
  if (!bp) return;
  const result = claimBattlePassReward(bp, level, track);
  if (!result) return;
  app.state.battlePass = result.newBp;
  saveBattlePassState(result.newBp);

  // 发放实际奖励
  const r = result.reward;
  if (r.silver) app.state.resources.silver += r.silver;
  if (r.grain) app.state.resources.grain += r.grain;
  if (r.heroSoul) app.state.resources.heroSoul += r.heroSoul;
  if (r.fragmentPack) {
    if (!app.state.inventory) app.state.inventory = {};
    app.state.inventory.fragmentPack = (app.state.inventory.fragmentPack || 0) + r.fragmentPack;
  }

  saveToLocal(app.state);
  showToast(app, `已领取 Lv.${level} ${track === "paid" ? "付费" : "免费"}奖励！`);
  app.render();
}

// 激活付费战令
export function handleActivatePremium(app) {
  const bp = app.state.battlePass;
  if (!bp || bp.paid) return;
  app.state.battlePass = activatePremium(bp);
  saveBattlePassState(app.state.battlePass);
  saveToLocal(app.state);
  showToast(app, "付费战令已激活！双倍奖励等你拿！");
  app.render();
}
