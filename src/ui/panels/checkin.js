import { getCheckinState } from "../components.js";

function renderCheckinNotice(app) {
  const notice = app?._checkinNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:0 0 10px;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
  </div>`;
}

export function renderCheckin(state, app) {
  const cs = getCheckinState();
  const today = new Date().toISOString().slice(0, 10);
  const isTodaySigned = cs.lastDate === today;
  const nextDay = cs.signedDays.length + 1;
  const dayLabels = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  let daysHtml = "";

  for (let i = 0; i < 7; i += 1) {
    const day = i + 1;
    const isSigned = cs.signedDays.includes(day);
    const isToday = !isTodaySigned && day === nextDay;
    const isFuture = day > nextDay;
    const rewardSilver = day * 100;
    const rewardText = day === 7 ? `${rewardSilver}银 + 碎片包` : `${rewardSilver}银`;
    let cls = "checkin-day";
    if (isSigned) cls += " checkin-signed";
    else if (isToday) cls += " checkin-today";
    else if (isFuture) cls += " checkin-future";

    daysHtml += `<div class="${cls}">
      <div class="checkin-day-num">${day}</div>
      <div class="checkin-day-label">${dayLabels[i]}</div>
      <div class="checkin-day-reward">${rewardText}</div>
      ${isSigned ? '<div class="checkin-mark">✓</div>' : ""}
    </div>`;
  }

  return `<section class="panel"><div class="panel-heading"><h2>每日签到</h2></div>
    ${renderCheckinNotice(app)}
    <div class="checkin-calendar">${daysHtml}</div>
    ${isTodaySigned ? '<p class="checkin-done">今日已签到 ✓</p>'
      : '<button class="checkin-btn" type="button" data-action="checkin">🎁 今日签到</button>'}
  </section>`;
}
