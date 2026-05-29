// 水浒好汉传 — 成就面板
import { getAchievements } from "../../systems/achievements.js";

const CATEGORY_LABELS = {
  combat: "战斗类",
  growth: "养成类",
  collect: "收集类",
  resource: "资源类",
};

export function renderAchievements(state, app) {
  const all = getAchievements();
  const unlocked = state.achievements?.unlocked || {};
  const claimed = state.achievements?.claimed || {};
  const unlockedCount = Object.keys(unlocked).length;
  const totalCount = all.length;

  // 按分类分组
  const groups = {};
  for (const ach of all) {
    if (!groups[ach.category]) groups[ach.category] = [];
    groups[ach.category].push(ach);
  }

  let html = `<section class="panel">
    <div class="panel-heading">
      <h2>🏆 成就</h2>
      <span style="color:#fbbf24;font-size:13px">${unlockedCount}/${totalCount}</span>
    </div>
  </section>`;

  for (const [cat, items] of Object.entries(groups)) {
    const catLabel = CATEGORY_LABELS[cat] || cat;
    html += `<section class="panel" style="margin-top:8px">
      <div class="panel-heading" style="font-size:13px;color:#f59e0b">${catLabel}</div>`;

    for (const ach of items) {
      const isUnlocked = !!unlocked[ach.id];
      const isClaimed = !!claimed[ach.id];
      let statusHtml, actionHtml;
      if (isClaimed) {
        statusHtml = `<span style="color:#4ade80;font-size:11px">✓ 已领取</span>`;
        actionHtml = "";
      } else if (isUnlocked) {
        statusHtml = `<span style="color:#fbbf24;font-size:11px">可领取</span>`;
        actionHtml = `<button class="small-button" type="button" data-action="claim-achievement" data-achievement-id="${ach.id}" style="font-size:11px;padding:3px 10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>`;
      } else {
        statusHtml = `<span style="color:#555;font-size:11px">未达成</span>`;
        actionHtml = `<span style="color:#555;font-size:11px">🔒</span>`;
      }

      html += `<div class="achievement-item" style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
        <span style="font-size:20px">${ach.icon}</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;font-weight:bold;color:#e2e8f0">${ach.name}</div>
          <div style="font-size:10px;color:#888">${ach.desc}</div>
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
