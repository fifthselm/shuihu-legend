import {
  getActiveEvents,
  checkEventReward,
  claimEventReward,
  eventCountdownText,
  getRampageDamage,
  getLoginGiftSignedDays,
} from "../../systems/events.js";
import { saveToLocal } from "../../systems/save.js";
import { fmt, showToast } from "../components.js";

function renderStatusNotice(app) {
  const notices = [app.configStatusNotice, app._eventsNotice].filter(Boolean);
  if (!notices.length) return "";
  return notices.map((notice) => {
    const tone = notice.type === "warning" ? "#fbbf24" : notice.type === "error" ? "#f87171" : "#60a5fa";
    const buttons = [];
    if (notice.retryAction) {
      buttons.push(`<button class="text-button" type="button" data-action="${notice.retryAction}" style="padding:6px 12px;font-size:11px">重试刚才操作</button>`);
    }
    if (notice.dismissible !== false) {
      buttons.push(`<button class="text-button" type="button" data-action="${notice.action || "dismiss-events-notice"}" style="padding:6px 12px;font-size:11px">知道了</button>`);
    }
    return `<div class="summary-card" style="margin:0 0 10px;padding:10px 12px;border-left:4px solid ${tone}">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start">
        <div>
          <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${buttons.join("")}</div>
      </div>
    </div>`;
  }).join("");
}

export function renderEvents(state, app) {
  const activeEvents = getActiveEvents(Date.now());

  if (activeEvents.length === 0) {
    return `<section class="panel" style="padding:12px;text-align:center">
      <h3 style="color:#fbbf24;margin:0 0 12px">限时活动</h3>
      ${renderStatusNotice(app)}
      <div style="padding:40px 0">
        <p style="font-size:48px;margin:0 0 12px">🎪</p>
        <p style="color:#9ca3af;font-size:14px">当前暂无进行中的限时活动</p>
        <p style="color:#6b7280;font-size:12px">如果刚发生过配置切换，请以下方提示为准</p>
      </div>
    </section>`;
  }

  let html = `<section class="panel" style="padding:12px">
    <h3 style="color:#fbbf24;margin:0 0 10px">限时活动</h3>
    ${renderStatusNotice(app)}
    <div class="events-list" style="display:flex;flex-direction:column;gap:10px">`;

  for (const event of activeEvents) {
    html += renderEventCard(state, event);
  }

  html += `</div></section>`;
  return html;
}

function renderEventCard(state, event) {
  const urgencyColor = event.remaining < 3600000 ? "#ef4444" : event.remaining < 86400000 ? "#fbbf24" : "#60a5fa";
  const bgGradient = event.type === "boss_rampage"
    ? "linear-gradient(135deg,#1a0a0a,#2a1010)"
    : event.type === "login_gift"
      ? "linear-gradient(135deg,#0a1a10,#102a20)"
      : "linear-gradient(135deg,#0a0a1a,#10102a)";
  const borderColor = event.type === "boss_rampage"
    ? "#ef4444"
    : event.type === "login_gift"
      ? "#4ade80"
      : "#60a5fa";

  let bodyHtml = "";
  if (event.type === "boss_rampage") bodyHtml = renderBossRampageCard(state, event);
  else if (event.type === "login_gift") bodyHtml = renderLoginGiftCard(state, event);
  else if (event.type === "drop_up") bodyHtml = renderDropUpCard(event);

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
  const damage = getRampageDamage(state);
  const thresholds = event._template.rewards || [];
  const maxThreshold = thresholds.length > 0 ? thresholds[thresholds.length - 1].threshold : 50000;
  const pct = Math.min(100, Math.floor((damage / maxThreshold) * 100));
  const eventState = state._events?.boss_rampage || {};
  const claimed = eventState.claimed || [];

  return `<div style="background:rgba(255,255,255,.05);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
      <span style="color:#fbbf24;font-size:13px">我的累计伤害：<strong>${fmt(damage)}</strong></span>
    </div>
    <div style="width:100%;height:6px;background:#333;border-radius:3px;overflow:hidden;margin:6px 0">
      <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#ef4444,#fbbf24);border-radius:3px;transition:width .3s"></div>
    </div>
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:8px">
      ${thresholds.map((threshold, index) => {
        const reached = damage >= threshold.threshold;
        const isClaimed = claimed.includes(index);
        const rewardItems = [];
        if (threshold.reward.silver) rewardItems.push(`银两 ${fmt(threshold.reward.silver)}`);
        if (threshold.reward.heroSoul) rewardItems.push(`将魂 ${threshold.reward.heroSoul}`);
        if (threshold.reward.grain) rewardItems.push(`粮草 ${fmt(threshold.reward.grain)}`);

        let style = "";
        let actionHtml = "";
        if (isClaimed) {
          style = "background:rgba(74,222,128,.12);border-color:#4ade80;opacity:0.6";
          actionHtml = `<span style="color:#4ade80;font-size:11px">已领取</span>`;
        } else if (reached) {
          style = "background:rgba(251,191,36,.12);border-color:#fbbf24";
          actionHtml = `<button class="small-button" type="button" data-action="claim-event-reward" data-event-id="${event.id}" style="padding:2px 8px;font-size:10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>`;
        } else {
          style = "background:rgba(0,0,0,.2);border-color:#333;opacity:0.5";
          actionHtml = `<span style="color:#555;font-size:11px">解锁 ${fmt(threshold.threshold)}</span>`;
        }

        return `<div style="flex:1;min-width:90px;border:1px solid;border-radius:8px;padding:6px 8px;text-align:center;font-size:11px;${style}">
          <div style="color:#e0e0e0;margin-bottom:4px">${threshold.label}</div>
          <div style="color:#fbbf24;margin-bottom:4px">${rewardItems.join(" ")}</div>
          ${actionHtml}
        </div>`;
      }).join("")}
    </div>
  </div>`;
}

function renderLoginGiftCard(state, event) {
  const dailyRewards = event._template.dailyRewards || [];
  const signedDays = getLoginGiftSignedDays(state);
  const eventState = state._events?.login_gift || {};
  const signedSet = new Set(eventState.signedDays || []);
  const today = new Date().toISOString().slice(0, 10);
  const canSignToday = !signedSet.has(today) && signedDays < dailyRewards.length;

  let html = `<div style="background:rgba(255,255,255,.05);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;justify-content:space-between;margin-bottom:6px">
      <span style="color:#4ade80;font-size:13px">已签到 <strong>${signedDays}</strong> / ${dailyRewards.length} 天</span>
    </div>
    <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:4px">`;

  for (let index = 0; index < dailyRewards.length; index += 1) {
    const reward = dailyRewards[index];
    const isSigned = index < signedDays;
    const isToday = index === signedDays;
    const rewardItems = [];
    if (reward.reward.silver) rewardItems.push(`银两 ${fmt(reward.reward.silver)}`);
    if (reward.reward.heroSoul) rewardItems.push(`将魂 ${reward.reward.heroSoul}`);
    if (reward.reward.grain) rewardItems.push(`粮草 ${fmt(reward.reward.grain)}`);

    let cellStyle = "background:rgba(0,0,0,.2);border-color:#333";
    if (isSigned) cellStyle = "background:rgba(74,222,128,.15);border-color:#4ade80";
    else if (isToday) cellStyle = "background:rgba(251,191,36,.15);border-color:#fbbf24";

    html += `<div style="flex:0 0 72px;border:1px solid;border-radius:8px;padding:6px 4px;text-align:center;font-size:11px;${cellStyle}">
      <div style="color:#9ca3af;font-size:10px">${reward.label}</div>
      <div style="color:#fbbf24;font-size:10px;margin:3px 0">${rewardItems.join("<br>")}</div>
      <div style="font-size:16px;margin-top:2px">${isSigned ? "✓" : isToday && canSignToday ? "🎁" : "🔒"}</div>
    </div>`;
  }

  html += `</div>`;
  if (canSignToday) {
    html += `<button class="primary-action" type="button" data-action="claim-event-reward" data-event-id="${event.id}" style="width:100%;margin-top:8px;background:linear-gradient(135deg,#4ade80,#22c55e);border:none;border-radius:8px;padding:10px;font-size:14px;font-weight:700;color:#000;cursor:pointer">今日签到领奖</button>`;
  } else if (signedDays >= dailyRewards.length) {
    html += `<div style="text-align:center;padding:8px;margin-top:8px;background:rgba(74,222,128,.1);border-radius:8px;color:#4ade80;font-size:13px">已完成全部签到</div>`;
  } else if (signedSet.has(today)) {
    html += `<div style="text-align:center;padding:8px;margin-top:8px;background:rgba(74,222,128,.1);border-radius:8px;color:#4ade80;font-size:13px">今日已签到，明天再来</div>`;
  }

  html += `</div>`;
  return html;
}

function renderDropUpCard(event) {
  const boostStages = event._template.boostStages || [];
  const boostRate = event._template.boostRate || 2;
  return `<div style="background:rgba(96,165,250,.08);border-radius:8px;padding:10px;margin:6px 0">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
      <span style="font-size:20px">📈</span>
      <span style="color:#60a5fa;font-size:13px">掉落倍率 <strong style="font-size:18px">x${boostRate}</strong></span>
    </div>
    <p style="color:#9ca3af;font-size:12px;margin:4px 0">活动期间以下关卡银两、粮草掉落翻倍：</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
      ${boostStages.map((stageId) => `<span style="background:rgba(96,165,250,.15);border:1px solid #60a5fa;border-radius:6px;padding:4px 10px;font-size:13px;color:#60a5fa;font-weight:700">第 ${stageId} 关</span>`).join("")}
    </div>
  </div>`;
}

export function handleClaimEventReward(app, eventId) {
  const activeEvent = getActiveEvents(Date.now()).find((item) => item.id === eventId);
  if (!activeEvent) {
    app._eventsRetry = { action: "claim-event-reward", eventId };
    app._eventsNotice = {
      type: "warning",
      title: "活动状态已变化",
      message: "当前活动可能已经结束，或配置已切换，请以最新活动列表为准。",
      retryAction: "events-retry-last",
    };
    app.render();
    showToast(app, "活动状态已变化，请刷新后重试");
    return;
  }

  const rewardInfo = checkEventReward(app.state, eventId);
  const result = claimEventReward(app.state, eventId);
  if (!result) {
    app._eventsRetry = { action: "claim-event-reward", eventId };
    app._eventsNotice = {
      type: "warning",
      title: "暂时无法领取",
      message: "当前奖励条件未满足，或今天已经领取过该活动奖励。",
      retryAction: "events-retry-last",
    };
    app.render();
    showToast(app, "暂无可领取的活动奖励");
    return;
  }

  app.state = result;
  saveToLocal(app.state);
  app._eventsRetry = null;
  app._eventsNotice = {
    type: "success",
    title: "活动奖励已领取",
    message: rewardInfo?.label ? `已完成 ${rewardInfo.label} 的奖励领取。` : "奖励已发放到当前存档。",
  };
  app.render();
  showToast(app, "活动奖励已领取");
}
