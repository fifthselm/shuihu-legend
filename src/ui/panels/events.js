// 水浒好汉传 — 限时活动面板
import {
  getActiveEvents, checkEventReward, claimEventReward,
  eventCountdownText, getRampageDamage, getLoginGiftSignedDays,
} from "../../systems/events.js";
import { saveToLocal } from "../../systems/save.js";
import { fmt, showToast } from "../components.js";

export function renderEvents(state, app) {
  const now = Date.now();
  const activeEvents = getActiveEvents(now);

  if (activeEvents.length === 0) {
    return `<section class="panel" style="padding:12px;text-align:center">
      <h3 style="color:#fbbf24;margin:0 0 12px">🎪 限时活动</h3>
      <div style="padding:40px 0">
        <p style="font-size:48px;margin:0 0 12px">🎪</p>
        <p style="color:#9ca3af;font-size:14px">当前暂无进行中的限时活动</p>
        <p style="color:#6b7280;font-size:12px">敬请期待下一轮活动</p>
      </div>
    </section>`;
  }

  let html = `<section class="panel" style="padding:12px">
    <h3 style="color:#fbbf24;margin:0 0 10px">🎪 限时活动</h3>
    <div class="events-list" style="display:flex;flex-direction:column;gap:10px">`;

  for (const event of activeEvents) {
    html += renderEventCard(state, app, event);
  }

  html += `</div></section>`;
  return html;
}

function renderEventCard(state, app, event) {
  const urgencyColor = event.remaining < 3600000 ? "#ef4444" : event.remaining < 86400000 ? "#fbbf24" : "#60a5fa";
  const bgGradient = event.type === "boss_rampage"
    ? "linear-gradient(135deg,#1a0a0a,#2a1010)"
    : event.type === "login_gift"
      ? "linear-gradient(135deg,#0a1a10,#102a20)"
      : "linear-gradient(135deg,#0a0a1a,#10102a)";
  const borderColor = event.type === "boss_rampage"
    ? "#ef4444" : event.type === "login_gift"
      ? "#4ade80" : "#60a5fa";

  let bodyHtml = "";
  switch (event.type) {
    case "boss_rampage":
      bodyHtml = renderBossRampageCard(state, event);
      break;
    case "login_gift":
      bodyHtml = renderLoginGiftCard(state, event);
      break;
    case "drop_up":
      bodyHtml = renderDropUpCard(event);
      break;
  }

  return `<div class="event-card" style="background:${bgGradient};border:2px solid ${borderColor};border-radius:12px;padding:14px;overflow:hidden">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:28px">${event.icon}</span>
        <div>
          <strong style="color:#e0e0e0;font-size:15px">${event.name}</strong>
          <p style="color:#9ca3af;font-size:11px;margin:2px 0">${event.desc}</p>
        </div>
      </div>
      <span style="font-size:12px;color:${urgencyColor};font-weight:700;white-space:nowrap">⏰ ${eventCountdownText(event.remaining)}</span>
    </div>
    ${bodyHtml}
  </div>`;
}

function renderBossRampageCard(state, event) {
  const dmg = getRampageDamage(state);
  const tmpl = event._template;
  const thresholds = tmpl.rewards || [];

  let progressHtml = `<div style="background:rgba(255,255,255,.05);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
      <span style="color:#fbbf24;font-size:13px">⚔️ 我的累计伤害：<strong>${fmt(dmg)}</strong></span>
    </div>`;

  // 伤害进度条
  const maxThreshold = thresholds.length > 0 ? thresholds[thresholds.length - 1].threshold : 50000;
  const pct = Math.min(100, Math.floor((dmg / maxThreshold) * 100));
  progressHtml += `<div style="width:100%;height:6px;background:#333;border-radius:3px;overflow:hidden;margin:6px 0">
    <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#ef4444,#fbbf24);border-radius:3px;transition:width .3s"></div>
  </div>`;

  // 奖励档位
  progressHtml += `<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:8px">`;
  const evState = state._events?.boss_rampage || {};
  const claimed = evState.claimed || [];

  for (let i = 0; i < thresholds.length; i++) {
    const t = thresholds[i];
    const reached = dmg >= t.threshold;
    const isClaimed = claimed.includes(i);
    const rewardItems = [];
    if (t.reward.silver) rewardItems.push(`银x${fmt(t.reward.silver)}`);
    if (t.reward.heroSoul) rewardItems.push(`魂x${t.reward.heroSoul}`);
    if (t.reward.grain) rewardItems.push(`粮x${fmt(t.reward.grain)}`);

    let rewardCellStyle = "";
    let rewardActionHtml = "";
    if (isClaimed) {
      rewardCellStyle = "background:rgba(74,222,128,.12);border-color:#4ade80;opacity:0.6";
      rewardActionHtml = `<span style="color:#4ade80;font-size:11px">✓ 已领</span>`;
    } else if (reached) {
      rewardCellStyle = "background:rgba(251,191,36,.12);border-color:#fbbf24";
      rewardActionHtml = `<button class="small-button" type="button" data-action="claim-event-reward" data-event-id="${event.id}" data-event-index="${i}" style="padding:2px 8px;font-size:10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>`;
    } else {
      rewardCellStyle = "background:rgba(0,0,0,.2);border-color:#333;opacity:0.5";
      rewardActionHtml = `<span style="color:#555;font-size:11px">🔒 ${fmt(t.threshold)}</span>`;
    }

    progressHtml += `<div style="flex:1;min-width:90px;border:1px solid;border-radius:8px;padding:6px 8px;text-align:center;font-size:11px;${rewardCellStyle}">
      <div style="color:#e0e0e0;margin-bottom:4px">${t.label}</div>
      <div style="color:#fbbf24;margin-bottom:4px">${rewardItems.join(" ")}</div>
      ${rewardActionHtml}
    </div>`;
  }
  progressHtml += `</div></div>`;

  return progressHtml;
}

function renderLoginGiftCard(state, event) {
  const tmpl = event._template;
  const dailyRewards = tmpl.dailyRewards || [];
  const signedDays = getLoginGiftSignedDays(state);

  let html = `<div style="background:rgba(255,255,255,.05);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;justify-content:space-between;margin-bottom:6px">
      <span style="color:#4ade80;font-size:13px">📅 已签到 <strong>${signedDays}</strong> / ${dailyRewards.length} 天</span>
    </div>
    <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:4px">`;

  const evState = state._events?.login_gift || {};
  const signedSet = new Set(evState.signedDays || []);
  const today = new Date().toISOString().slice(0, 10);
  const canSignToday = !signedSet.has(today) && signedDays < dailyRewards.length;

  for (let i = 0; i < dailyRewards.length; i++) {
    const dr = dailyRewards[i];
    const isSigned = i < signedDays;
    const isToday = i === signedDays;
    const rewardItems = [];
    if (dr.reward.silver) rewardItems.push(`银x${fmt(dr.reward.silver)}`);
    if (dr.reward.heroSoul) rewardItems.push(`魂x${dr.reward.heroSoul}`);
    if (dr.reward.grain) rewardItems.push(`粮x${fmt(dr.reward.grain)}`);

    let cellStyle;
    if (isSigned) {
      cellStyle = "background:rgba(74,222,128,.15);border-color:#4ade80";
    } else if (isToday) {
      cellStyle = "background:rgba(251,191,36,.15);border-color:#fbbf24";
    } else {
      cellStyle = "background:rgba(0,0,0,.2);border-color:#333";
    }

    html += `<div style="flex:0 0 72px;border:1px solid;border-radius:8px;padding:6px 4px;text-align:center;font-size:11px;${cellStyle}">
      <div style="color:#9ca3af;font-size:10px">${dr.label}</div>
      <div style="color:#fbbf24;font-size:10px;margin:3px 0">${rewardItems.join("<br>")}</div>
      <div style="font-size:16px;margin-top:2px">${isSigned ? "✅" : isToday && canSignToday ? "🎁" : "🔒"}</div>
    </div>`;
  }

  html += `</div>`;

  // 签到按钮
  if (canSignToday) {
    html += `<button class="primary-action" type="button" data-action="claim-event-reward" data-event-id="${event.id}" data-event-type="login_gift" style="width:100%;margin-top:8px;background:linear-gradient(135deg,#4ade80,#22c55e);border:none;border-radius:8px;padding:10px;font-size:14px;font-weight:700;color:#000;cursor:pointer">
      🎁 今日签到领奖
    </button>`;
  } else if (signedDays >= dailyRewards.length) {
    html += `<div style="text-align:center;padding:8px;margin-top:8px;background:rgba(74,222,128,.1);border-radius:8px;color:#4ade80;font-size:13px">🎉 已全部签到完毕！</div>`;
  } else if (signedSet.has(today)) {
    html += `<div style="text-align:center;padding:8px;margin-top:8px;background:rgba(74,222,128,.1);border-radius:8px;color:#4ade80;font-size:13px">✅ 今日已签到，明天再来！</div>`;
  }

  html += `</div>`;
  return html;
}

function renderDropUpCard(event) {
  const tmpl = event._template;
  const boostStages = tmpl.boostStages || [];
  const boostRate = tmpl.boostRate || 2;

  return `<div style="background:rgba(96,165,250,.08);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
      <span style="font-size:20px">⬆️</span>
      <span style="color:#60a5fa;font-size:13px">掉落倍率 <strong style="font-size:18px">x${boostRate}</strong></span>
    </div>
    <p style="color:#9ca3af;font-size:12px;margin:4px 0">活动期间以下关卡银两、粮草掉落翻倍：</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
      ${boostStages.map(s => `<span style="background:rgba(96,165,250,.15);border:1px solid #60a5fa;border-radius:6px;padding:4px 10px;font-size:13px;color:#60a5fa;font-weight:700">第${s}关</span>`).join("")}
    </div>
  </div>`;
}

// 领取活动奖励（由 bindEvents 调用）
export function handleClaimEventReward(app, eventId, eventIndex) {
  const result = claimEventReward(app.state, eventId);
  if (!result) {
    showToast(app, "暂无可领取的奖励");
    return;
  }
  const check = checkEventReward(app.state, eventId);
  app.state = result;
  saveToLocal(app.state);
  showToast(app, `🎉 活动奖励已领取！`);
  app.render();
}
