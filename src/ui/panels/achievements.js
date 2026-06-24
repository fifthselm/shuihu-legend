import { getAchievements } from "../../systems/achievements.js";

const CATEGORY_LABELS = {
  combat: "战斗类",
  growth: "养成类",
  collect: "收集类",
  resource: "资源类",
};

function renderAchievementNotice(app) {
  const notice = app._achievementNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:8px 0;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._achievementRetry ? `<button class="text-button" type="button" data-action="achievement-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="achievements" style="padding:6px 12px">留在成就页</button>
    </div>
  </div>`;
}

export function renderAchievements(state, app) {
  const all = getAchievements();
  const unlocked = state.achievements?.unlocked || {};
  const claimed = state.achievements?.claimed || {};
  const unlockedCount = Object.keys(unlocked).length;
  const totalCount = all.length;
  const groups = {};
  for (const achievement of all) {
    if (!groups[achievement.category]) groups[achievement.category] = [];
    groups[achievement.category].push(achievement);
  }

  let html = `<section class="panel">
    <div class="panel-heading">
      <h2>成就</h2>
      <span style="color:#fbbf24;font-size:13px">${unlockedCount}/${totalCount}</span>
    </div>
    ${renderAchievementNotice(app)}
  </section>`;

  for (const [category, items] of Object.entries(groups)) {
    html += `<section class="panel" style="margin-top:8px">
      <div class="panel-heading" style="font-size:13px;color:#f59e0b">${CATEGORY_LABELS[category] || category}</div>`;
    for (const achievement of items) {
      const isUnlocked = !!unlocked[achievement.id];
      const isClaimed = !!claimed[achievement.id];
      const statusHtml = isClaimed
        ? `<span style="color:#4ade80;font-size:11px">已领取</span>`
        : isUnlocked
          ? `<span style="color:#fbbf24;font-size:11px">可领取</span>`
          : `<span style="color:#555;font-size:11px">未达成</span>`;
      const actionHtml = isClaimed
        ? ""
        : isUnlocked
          ? `<button class="small-button" type="button" data-action="claim-achievement" data-achievement-id="${achievement.id}" style="font-size:11px;padding:3px 10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>`
          : `<span style="color:#555;font-size:11px">🔒</span>`;

      html += `<div class="achievement-item" style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
        <span style="font-size:20px">${achievement.icon}</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;font-weight:bold;color:#e2e8f0">${achievement.name}</div>
          <div style="font-size:10px;color:#888">${achievement.desc}</div>
        </div>
        <div style="flex-shrink:0;text-align:right">
          ${statusHtml}
          ${actionHtml}
        </div>
      </div>`;
    }
    html += `</section>`;
  }

  return html;
}
