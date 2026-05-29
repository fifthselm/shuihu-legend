// 水浒好汉传 V1.5.6 — 签到面板
import { getCheckinState } from "../components.js";

export function renderCheckin(state) {
  const cs = getCheckinState();
  const today = new Date().toISOString().slice(0, 10);
  const isTodaySigned = cs.lastDate === today;
  const nextDay = cs.signedDays.length + 1;
  const dayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = i + 1;
    const isSigned = cs.signedDays.includes(d);
    const isToday = !isTodaySigned && d === nextDay;
    const isFuture = d > nextDay;
    const rewardSilver = d * 100;
    const rewardText = d === 7 ? `${rewardSilver}银+碎片` : `${rewardSilver}银`;
    let cls = 'checkin-day';
    if (isSigned) cls += ' checkin-signed';
    else if (isToday) cls += ' checkin-today';
    else if (isFuture) cls += ' checkin-future';
    daysHtml += `<div class="${cls}">
      <div class="checkin-day-num">${d}</div>
      <div class="checkin-day-label">${dayLabels[i]}</div>
      <div class="checkin-day-reward">${rewardText}</div>
      ${isSigned ? '<div class="checkin-mark">✓</div>' : ''}
    </div>`;
  }
  return `<section class="panel"><div class="panel-heading"><h2>每日签到</h2></div>
    <div class="checkin-calendar">${daysHtml}</div>
    ${isTodaySigned ? '<p class="checkin-done">今日已签到 ✓</p>'
      : `<button class="checkin-btn" type="button" data-action="checkin">🎁 今日签到</button>`}
  </section>`;
}
