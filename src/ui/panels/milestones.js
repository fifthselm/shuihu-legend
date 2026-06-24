import { getMilestones, checkMilestones } from "../../systems/milestones.js";
import { fmt } from "../components.js";

function renderMilestoneNotice(app) {
  const notice = app._milestoneNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:8px 0;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._milestoneRetry ? `<button class="text-button" type="button" data-action="milestone-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="milestones" style="padding:6px 12px">留在里程碑页</button>
    </div>
  </div>`;
}

function renderReward(reward = {}) {
  const items = [];
  if (reward.silver) items.push(`银两 x${fmt(reward.silver)}`);
  if (reward.heroSoul) items.push(`将魂 x${reward.heroSoul}`);
  if (reward.gems) items.push(`玉石 x${reward.gems}`);
  return items.join(" / ") || "无额外奖励";
}

export function renderMilestones(state, app) {
  const check = checkMilestones(state);
  if (!state.milestones) state.milestones = { reached: [], claimed: [] };
  if ((check.allReached || []).length > 0) {
    state.milestones.reached = check.allReached.slice();
  }
  const milestones = getMilestones();
  const claimed = state.milestones?.claimed || [];

  return `<section class="panel">
    <div class="panel-heading">
      <h2>里程碑</h2>
      <span style="color:#fbbf24;font-size:13px">${(check.allReached || []).length}/${milestones.length}</span>
    </div>
    ${renderMilestoneNotice(app)}
    <div class="card-list">${milestones.map((milestone) => {
      const isReached = (check.allReached || []).includes(milestone.id);
      const isClaimed = claimed.includes(milestone.id);
      const actionHtml = isClaimed
        ? `<span style="color:#4ade80;font-size:11px">已领取</span>`
        : isReached
          ? `<button class="small-button" type="button" data-action="claim-milestone" data-milestone-id="${milestone.id}" style="font-size:11px;padding:3px 10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer">领取</button>`
          : `<span style="color:#555;font-size:11px">未达成</span>`;
      return `<article class="hero-card" style="${isReached ? "border-left:3px solid #fbbf24;" : "opacity:0.72;"}">
        <div class="card-body">
          <div class="name-line"><strong>${milestone.title}</strong><span>${actionHtml}</span></div>
          <div class="stat-line" style="display:flex;gap:12px;flex-wrap:wrap">
            <span>${milestone.desc}</span>
            <span style="color:#fbbf24">${renderReward(milestone.reward)}</span>
          </div>
        </div>
      </article>`;
    }).join("")}</div>
  </section>`;
}
