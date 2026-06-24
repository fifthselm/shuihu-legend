// 水浒好汉传 V1.5.6 — 首页面板（精简版：15模块→7模块）
import { fmt } from "../components.js";
import { getPlayerPower, getCardBonus, activateMonthlyCard, activateLifetimeCard } from "../../systems/state.js";
import { getBuildings, calculateBuildingBonus } from "../../systems/buildings.js";
import { getPlans, getActivePlan } from "../../systems/trainingPlans.js";
import { renderCheckin } from "./checkin.js";
import { generateIdleReport } from "../../systems/idleReports.js";
import { getOfflineMultiplier } from "../../systems/idle.js";
import { getDailyQuests, checkQuestCompletion } from "../../systems/dailyQuests.js";
import { canRebirth, getRebirthTitle, calcRebirthReward, getRebirthBonuses, getRebirthDisplayName, getRepLevel, getRepPoints, getRepShop, REP_LEVEL_THRESHOLDS } from "../../systems/rebirth.js";
import { getStoryList, getStoryChapter, isStoryTrigger, isStoryRead } from "../../systems/story.js";
import { getVipConfig, getVipProgress, calcVipBenefits } from "../../systems/vip.js";
import { checkMilestones, getMilestones } from "../../systems/milestones.js";

function renderHomeRewardNotice(app) {
  const notice = app?._homeRewardNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<section style="margin:4px 8px;padding:8px 12px;background:rgba(15,23,42,0.72);border-left:4px solid ${tone};border-radius:8px">
    <div style="font-size:12px;color:${tone};font-weight:bold">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;line-height:1.6;margin-top:4px">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._homeRewardRetry ? `<button type="button" data-action="home-reward-retry-last" style="padding:4px 10px;background:#1f2937;color:#f8fafc;border:1px solid #334155;border-radius:6px;font-size:11px;cursor:pointer">重试刚才操作</button>` : ""}
      <button type="button" data-tab="home" style="padding:4px 10px;background:#1f2937;color:#f8fafc;border:1px solid #334155;border-radius:6px;font-size:11px;cursor:pointer">留在首页</button>
    </div>
  </section>`;
}

export function renderHome(state, app) {
  const power = getPlayerPower(state);
  const offlineMs = Date.now() - (state.idle?.lastTickAt || Date.now());
  const offlineMin = Math.max(0, Math.floor(offlineMs / 60000));
  const allBuildings = getBuildings();
  const bonus = calculateBuildingBonus(state);
  const ownedCount = allBuildings.filter(b => (state.buildings || []).some(sb => sb.id === b.id)).length;
  const totalCount = allBuildings.length;
  const cardBonus = getCardBonus(state);
  const currentStage = state.progress?.currentStageId || 1;
  const highestStage = state.progress?.highestStageCleared || 0;
  const recommendedPower = currentStage * 350 + 200;
  const idleReport = offlineMin > 0 ? generateIdleReport(offlineMin) : null;
  const offlineMul = getOfflineMultiplier(state);

  // 注入里程碑检查（保留原有 state 副作用）
  var msResult = checkMilestones(state);
  if (msResult.newlyReached.length > 0) {
    if (!state.milestones) state.milestones = { reached: [], claimed: [] };
    state.milestones.reached = msResult.allReached.slice();
  }

  const vipLevel = state.vip?.level || 0;
  const vipCfg = getVipConfig(state.vip?.totalSpent || 0);
  const rebirthTitle = getRebirthTitle(state.rebirth?.count || 0);

  const msReached = (msResult.allReached || []).length;
  const msTotal = getMilestones().length;
  const achUnlocked = Object.keys(state.achievements?.unlocked || {}).length;
  const achTotal = 12;
  const activePlan = getActivePlan(state);

  // 模块6：新剧情触发（有则显示）
  let newStoryHtml = '';
  if (isStoryTrigger(currentStage)) {
    const chapter = getStoryChapter(currentStage);
    if (chapter && !isStoryRead(state, chapter.id)) {
      newStoryHtml = `<section style="margin:4px 8px;padding:8px 12px;background:linear-gradient(135deg,#2e1a1a,#1a1a2e);border:2px solid #fbbf24;border-radius:8px;display:flex;align-items:center;justify-content:space-between">
        <span style="color:#fbbf24;font-size:12px;font-weight:bold">📖 新剧情：${chapter.title}</span>
        <button type="button" data-action="read-story" data-story-stage="${currentStage}" style="font-size:11px;padding:4px 12px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer;font-weight:bold">阅读</button>
      </section>`;
    }
  }

  return `${renderWelcomeBar(state, rebirthTitle, vipLevel, vipCfg)}
${renderStageCTA(currentStage, highestStage, recommendedPower, power)}
${renderOfflineSection(state, offlineMin, idleReport, offlineMul, cardBonus)}
${renderDailyQuestsInline(state, app)}
${ownedCount > 0 ? renderBuildingRow(ownedCount, totalCount, bonus) : ''}
${newStoryHtml}
${renderCompactFooter(msReached, msTotal, achUnlocked, achTotal, activePlan)}`;
}

// ── 模块1：欢迎栏（compact，约40px） ──
function renderWelcomeBar(state, rebirthTitle, vipLevel, vipCfg) {
  const isLifetime = state.player?.lifetimeCard;
  const isMonthly = !isLifetime && state.player?.monthlyCard && state.player?.monthlyCardExpireAt > Date.now();
  const monthlyDays = isMonthly ? Math.ceil((state.player.monthlyCardExpireAt - Date.now()) / 86400000) : 0;

  let cardHtml;
  if (isLifetime) {
    cardHtml = `<span style="color:#fbbf24;font-size:11px">💎 终身卡 · +30%</span>`;
  } else if (isMonthly) {
    cardHtml = `<span style="color:#fbbf24;font-size:11px">月卡 ${monthlyDays}天 · +50%</span>`;
  } else {
    cardHtml = `<button class="small-button" type="button" data-action="activate-monthly-card" style="font-size:10px;padding:2px 6px;border:1px solid #4ade80;color:#4ade80">开通月卡 +50%</button><button class="small-button" type="button" data-action="activate-lifetime-card" style="font-size:10px;padding:2px 6px">终身卡 +30%</button>`;
  }

  return `<section style="margin:0 8px 4px;padding:4px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #fbbf24;border-radius:8px;display:flex;align-items:center;justify-content:space-between;min-height:36px">
    <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#e2e8f0">
      <span>Lv.<strong style="color:#fbbf24">${state.player?.level || 1}</strong></span>
      <span style="color:#a78bfa">${rebirthTitle || '梁山好汉'}</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      ${cardHtml}
      ${vipLevel > 0 ? `<span style="background:#fbbf24;color:#000;font-size:10px;padding:1px 6px;border-radius:4px;font-weight:bold">VIP${vipLevel}</span>` : ''}
    </div>
  </section>`;
}

// ── 模块2：出征CTA（大字醒目） ──
function renderStageCTA(currentStage, highestStage, recommendedPower, power) {
  const canBeat = power >= recommendedPower;
  return `<section style="margin:4px 8px;padding:10px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid ${canBeat ? '#4ade80' : '#78350f'};border-radius:8px;text-align:center">
    <div style="font-size:13px;color:#e2e8f0;margin-bottom:6px">
      第 <strong style="color:#fbbf24;font-size:17px">${currentStage}</strong> 关 · 推荐战力 <strong style="color:#fbbf24">${fmt(recommendedPower)}</strong>
      ${canBeat ? '<span style="color:#4ade80;font-size:11px"> ✓ 达标</span>' : ''}
    </div>
    <button type="button" data-tab="battle" style="width:80%;padding:12px 0;background:linear-gradient(135deg,#dc2626,#b91c1c);color:#fff;border:none;border-radius:8px;font-size:20px;font-weight:800;cursor:pointer">⚔️ 出 征</button>
    <div style="font-size:11px;color:#888;margin-top:5px">最高通关：第 <strong style="color:#fbbf24">${highestStage}</strong> 关</div>
  </section>`;
}

// ── 模块3：离线收益（大字醒目） ──
function renderOfflineSection(state, offlineMin, idleReport, offlineMul, cardBonus) {
  const silverPerHr = state.idle?.silverPerHour || 920;
  const grainPerHr = state.idle?.grainPerHour || 28;
  const soulPerHr = state.idle?.soulPerHour || 0;

  // 小喽啰汇报（折叠）
  let minionHtml = '';
  if (idleReport && idleReport.narrative.length > 0) {
    const bonusSilver = idleReport.bonusSilver || 0;
    const bonusGrain = idleReport.bonusGrain || 0;
    const fragment = idleReport.fragment || 0;
    const hasBonus = bonusSilver !== 0 || bonusGrain > 0 || fragment > 0;

    minionHtml = `<details style="margin-top:8px;cursor:pointer;text-align:left">
      <summary style="font-size:11px;color:#f59e0b;padding:3px 8px;background:rgba(245,158,11,0.08);border-radius:4px;display:inline-block">📜 小喽啰汇报</summary>
      <div style="margin-top:4px">
        ${idleReport.narrative.map((n, i) => {
          const emoji = idleReport.events && idleReport.events[i] ? idleReport.events[i].emoji : '';
          return `<p style="color:#fbbf24;font-size:11px;margin:2px 0;padding:3px 6px;background:rgba(251,191,36,0.05);border-radius:4px">${emoji ? emoji + ' ' : ''}${n}</p>`;
        }).join('')}
        ${hasBonus ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed #78350f;display:flex;gap:12px;flex-wrap:wrap;font-size:11px">
          ${bonusSilver !== 0 ? `<span style="color:#fbbf24">💰 ${bonusSilver > 0 ? '+' : ''}${fmt(bonusSilver)}</span>` : ''}
          ${bonusGrain > 0 ? `<span style="color:#a78bfa">🌾 +${fmt(bonusGrain)}</span>` : ''}
          ${fragment > 0 ? `<span style="color:#f472b6">💎 +${fragment}</span>` : ''}
        </div>` : ''}
      </div>
    </details>`;
  }

  const speedupHtml = offlineMul.multiplier > 1
    ? `<div style="font-size:10px;color:#fbbf24;margin-top:1px">⚡ 离线加速 ×${offlineMul.multiplier.toFixed(1)}${offlineMul.sources.length > 0 ? ` (${offlineMul.sources.map(s => s.label).join('/')})` : ''}</div>`
    : '';

  return `<section style="margin:4px 8px;padding:10px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:8px;text-align:center">
    <div style="font-size:13px;color:#e2e8f0;margin-bottom:2px">
      离线 <strong style="color:#fbbf24;font-size:17px">${offlineMin}</strong> 分钟 · 银两 +<strong style="color:#fbbf24">${fmt(silverPerHr)}</strong>/时${cardBonus > 0 ? ` <span style="color:#fbbf24;font-size:10px">(+${cardBonus}%)</span>` : ''}
    </div>
    ${speedupHtml}
    <button type="button" data-action="claim-idle" style="width:80%;padding:12px 0;background:linear-gradient(135deg,#ca8a04,#a16207);color:#fff;border:none;border-radius:8px;font-size:18px;font-weight:800;cursor:pointer;margin:8px 0">💰 领取离线收益</button>
    <div style="font-size:11px;color:#a78bfa">粮草 +${fmt(grainPerHr)} · 将魂 +${fmt(soulPerHr)}</div>
    ${minionHtml}
  </section>`;
}

// ── 模块4：每日任务（3项内联横排） ──
function renderDailyQuestsInline(state, app) {
  const allQuests = getDailyQuests();
  const { quests, allDone, allClaimed } = checkQuestCompletion(state);
  if (allClaimed) {
    return `${renderHomeRewardNotice(app)}<section style="margin:4px 8px;padding:6px 12px;background:linear-gradient(135deg,#1a2e1a,#162e1a);border:1px solid #4ade80;border-radius:8px;text-align:center;font-size:12px;color:#4ade80">
      📋 每日任务 · 全部完成 ✅
    </section>`;
  }

  const claimableCount = Object.values(quests).filter(q => q.done && !q.claimed).length;
  const claimAllBtn = claimableCount >= 2
    ? `<button type="button" data-action="claim-all-daily-quests" style="width:100%;padding:6px;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000;border:none;border-radius:6px;font-size:12px;font-weight:bold;cursor:pointer;margin-bottom:4px">🎁 一键领取全部 (${claimableCount})</button>`
    : '';

  const items = allQuests.map(q => {
    const status = quests[q.id];
    const pct = Math.min(100, Math.round((status.progress / q.target) * 100));
    const done = status.progress >= q.target;
    const claimed = status.claimed;

    const rewardText = Object.entries(q.reward).map(([k, v]) => {
      const emoji = k === "silver" ? "💰" : k === "exp" ? "✨" : "💎";
      return `${emoji}${v}`;
    }).join(" ");

    if (claimed) {
      return `<div style="flex:1;min-width:0;padding:4px 6px;background:rgba(74,222,128,0.08);border-radius:6px;text-align:center">
        <div style="font-size:10px;color:#4ade80;font-weight:bold">${q.name} ✓</div>
      </div>`;
    }

    const barColor = done ? '#4ade80' : '#fbbf24';
    const claimBtn = done
      ? `<button type="button" data-action="claim-daily-quest" data-quest-id="${q.id}" style="margin-top:3px;font-size:10px;padding:2px 8px;background:#4ade80;color:#000;border:none;border-radius:3px;cursor:pointer;font-weight:bold">${rewardText} 领</button>`
      : '';

    return `<div style="flex:1;min-width:0;padding:4px 6px;background:rgba(255,255,255,0.03);border-radius:6px;text-align:center">
      <div style="font-size:10px;color:#e2e8f0;font-weight:bold;margin-bottom:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${q.name}</div>
      <div style="height:5px;background:#333;border-radius:3px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${barColor};border-radius:3px;transition:width 0.3s"></div>
      </div>
      <div style="font-size:9px;color:#aaa;margin-top:1px">${status.progress}/${q.target}</div>
      ${claimBtn}
    </div>`;
  }).join("");

  return `${renderHomeRewardNotice(app)}<section style="margin:4px 8px;padding:6px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:8px">
    <div style="font-size:12px;color:#f59e0b;font-weight:bold;margin-bottom:4px">📋 每日任务${allDone ? ' <span style="color:#4ade80;font-size:10px">全部达成</span>' : ''}</div>
    ${claimAllBtn}
    <div style="display:flex;gap:6px">${items}</div>
  </section>`;
}

// ── 模块5：山寨建设（1行） ──
function renderBuildingRow(ownedCount, totalCount, bonus) {
  return `<section style="margin:4px 8px;padding:6px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:8px;display:flex;align-items:center;justify-content:space-between">
    <div style="font-size:12px;color:#e2e8f0;display:flex;align-items:center;gap:8px">
      <span>🏗️ 山寨建设 · 已建 <strong style="color:#fbbf24">${ownedCount}/${totalCount}</strong></span>
      <span style="color:#888;font-size:11px">攻击+${bonus.atk}% 生命+${bonus.hp}%</span>
    </div>
    <button type="button" data-tab="buildings" style="font-size:11px;padding:3px 10px;background:#333;color:#fbbf24;border:1px solid #555;border-radius:4px;cursor:pointer">管理▶</button>
  </section>`;
}

// ── 模块7：更多（compact footer） ──
function renderCompactFooter(msReached, msTotal, achUnlocked, achTotal, activePlan) {
  const planLabel = activePlan ? `${activePlan.icon || ''} ${activePlan.name}` : '未选择';
  return `<section style="margin:4px 8px 8px;padding:6px 12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:8px;display:flex;align-items:center;justify-content:center;gap:14px;font-size:11px;color:#a78bfa">
    <button type="button" data-tab="milestones" style="background:none;border:none;color:#a78bfa;cursor:pointer;font-size:11px;padding:0">🏅 里程碑 ${msReached}/${msTotal} ▶</button>
    <span style="color:#555">|</span>
    <button type="button" data-tab="achievements" style="background:none;border:none;color:#a78bfa;cursor:pointer;font-size:11px;padding:0">🏆 成就 ${achUnlocked}/${achTotal} ▶</button>
    <span style="color:#555">|</span>
    <button type="button" data-action="switch-training-plan" style="background:none;border:none;color:#a78bfa;cursor:pointer;font-size:11px;padding:0">🎯 训练：${planLabel} ▶</button>
  </section>`;
}
