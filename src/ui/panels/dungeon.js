// 水浒好汉传 — 活动副本面板
import { fmt } from "../components.js";
import { challengeDailyDungeon, challengeWeeklyBoss, claimWeeklyBossReward, getDailyDungeonStatus, getWeeklyBossStatus, DAILY_DUNGEONS } from "../../systems/dungeon.js";
import { addRewards, getHeroes } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

export function renderDungeon(state, app) {
  const playerLevel = state.player?.level || 1;
  const team = getHeroes(state);
  const dailyList = getDailyDungeonStatus(playerLevel);
  const bossStatus = getWeeklyBossStatus(playerLevel);

  // 副Tab切换
  app._dungeonTab = app._dungeonTab || "daily";

  return `<section class="panel dungeon-panel">
    <div class="dungeon-tabs" style="display:flex;gap:4px;margin-bottom:10px">
      <button class="dungeon-tab ${app._dungeonTab === 'daily' ? 'is-active' : ''}" type="button" data-action="dungeon-tab" data-dungeontab="daily" style="flex:1;padding:8px;background:${app._dungeonTab==='daily'?'#fbbf24':'#1a1a2e'};color:${app._dungeonTab==='daily'?'#000':'#e2e8f0'};border:1px solid #78350f;border-radius:8px;cursor:pointer;font-size:13px;font-weight:bold">📅 每日副本</button>
      <button class="dungeon-tab ${app._dungeonTab === 'boss' ? 'is-active' : ''}" type="button" data-action="dungeon-tab" data-dungeontab="boss" style="flex:1;padding:8px;background:${app._dungeonTab==='boss'?'#fbbf24':'#1a1a2e'};color:${app._dungeonTab==='boss'?'#000':'#e2e8f0'};border:1px solid #78350f;border-radius:8px;cursor:pointer;font-size:13px;font-weight:bold">🐉 每周Boss</button>
    </div>
    <div class="dungeon-content">${app._dungeonTab === "daily" ? renderDailyTab(state, app, dailyList, team) : renderBossTab(state, app, bossStatus, team)}</div>
  </section>`;
}

// ========== 每日副本面板 ==========
function renderDailyTab(state, app, dailyList, team) {
  if (!dailyList.length) {
    return `<p style="color:#888;text-align:center;padding:16px">副本数据加载中...</p>`;
  }

  const hasActiveCombat = app._dungeonCombat && !app._dungeonCombat.resolved;

  if (hasActiveCombat) {
    return renderCombatResult(app);
  }

  const items = dailyList.map(dg => {
    const btnDisabled = dg.completed ? "disabled" : "";
    const btnStyle = dg.completed
      ? "background:#555;color:#888"
      : `background:${dg.difficulty === "困难" ? "#dc2626" : dg.difficulty === "普通" ? "#d97706" : "#16a34a"};color:#fff`;
    const btnText = dg.completed ? "已完成" : "挑战";
    const rewardHtml = [
      dg.reward.silver ? `<span style="color:#fbbf24">💰${fmt(dg.reward.silver)}</span>` : "",
      dg.reward.exp ? `<span style="color:#60a5fa">✨${fmt(dg.reward.exp)}</span>` : "",
      dg.reward.fragments ? `<span style="color:#f472b6">💎${dg.reward.fragments}碎片</span>` : "",
    ].filter(Boolean).join(" ");

    return `<article class="dungeon-card" style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:10px;padding:14px;margin-bottom:10px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div>
          <span style="font-size:16px;margin-right:6px">${dg.difficultyEmoji}</span>
          <strong style="font-size:15px;color:#e2e8f0">${dg.name}</strong>
          <span style="font-size:11px;color:#888;margin-left:8px">[${dg.difficulty}]</span>
        </div>
        <span style="font-size:12px;color:#888">${team.length}人出战</span>
      </div>
      <p style="color:#888;font-size:12px;margin-bottom:8px">${dg.desc}</p>
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;gap:8px;font-size:12px">${rewardHtml}</div>
        <button class="dungeon-challenge-btn" type="button" data-action="challenge-daily" data-dungeon-id="${dg.id}"
          style="padding:6px 18px;border:none;border-radius:6px;cursor:pointer;font-size:13px;font-weight:bold;${btnStyle}"
          ${btnDisabled}>${btnText}</button>
      </div>
    </article>`;
  }).join("");

  return `<div class="daily-dungeon-list">${items}</div>`;
}

// ========== 战斗结果展示 ==========
function renderCombatResult(app) {
  const combat = app._dungeonCombat;
  if (!combat) {
    app._dungeonCombat = null;
    return `<p style="color:#888;text-align:center;padding:16px">战斗数据丢失，请重新挑战。</p>`;
  }

  const result = combat.result;
  const dungeonName = combat.dungeonName || "";
  const isVictory = result && result.victory;

  const logHtml = (result && result.logs)
    ? result.logs.slice(-10).map(l => `<p style="color:#fbbf24;font-size:12px;margin:3px 0">${l}</p>`).join("")
    : "";

  const rewardHtml = (isVictory && combat.reward)
    ? `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #78350f;display:flex;gap:14px;flex-wrap:wrap;font-size:13px">
        ${combat.reward.silver ? `<span style="color:#fbbf24">💰 +${fmt(combat.reward.silver)} 银两</span>` : ""}
        ${combat.reward.exp ? `<span style="color:#60a5fa">✨ +${fmt(combat.reward.exp)} 经验</span>` : ""}
        ${combat.reward.fragments ? `<span style="color:#f472b6">💎 +${combat.reward.fragments} 碎片</span>` : ""}
        ${combat.reward.heroSoul ? `<span style="color:#a78bfa">👻 +${combat.reward.heroSoul} 将魂</span>` : ""}
      </div>`
    : "";

  return `<section class="dungeon-combat-result" style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:2px solid ${isVictory ? '#4ade80' : '#ef4444'};border-radius:12px;padding:16px;margin-bottom:10px">
    <div style="text-align:center;margin-bottom:12px">
      <p style="font-size:20px;color:${isVictory ? '#4ade80' : '#ef4444'};font-weight:bold;margin:0 0 4px">
        ${isVictory ? "🎉 挑战成功" : "💔 挑战失败"}
      </p>
      <p style="font-size:13px;color:#888;margin:0">${dungeonName}</p>
    </div>
    <div class="combat-logs" style="max-height:200px;overflow-y:auto;padding:8px;background:rgba(0,0,0,0.2);border-radius:8px;margin-bottom:10px">
      ${logHtml || '<p style="color:#888;text-align:center;font-size:12px">战斗结束</p>'}
    </div>
    ${rewardHtml}
    <div style="margin-top:12px;text-align:center">
      <button type="button" data-action="close-dungeon-combat" style="padding:8px 24px;background:#fbbf24;color:#000;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold">返回副本列表</button>
    </div>
  </section>`;
}

// ========== 每周Boss面板 ==========
function renderBossTab(state, app, bossStatus, team) {
  if (!bossStatus) {
    return `<p style="color:#888;text-align:center;padding:16px">本周暂无Boss活动</p>`;
  }

  const hasActiveCombat = app._dungeonBossCombat && !app._dungeonBossCombat.resolved;

  if (hasActiveCombat) {
    const combat = app._dungeonBossCombat;
    const result = combat.result;
    const isVictory = result && result.victory;

    const logHtml = (result && result.logs)
      ? result.logs.slice(-10).map(l => `<p style="color:#fbbf24;font-size:12px;margin:3px 0">${l}</p>`).join("")
      : "";

    const bossInfoHtml = combat.bossResult
      ? `<div style="margin-top:8px;font-size:12px;color:#aaa">
          <p>你的击杀: ${combat.bossResult.playerKills}/${combat.bossResult.targetKills ? combat.bossResult.targetKills : '?'} 次</p>
          <p>全服进度: ${fmt(combat.bossResult.totalKills || 0)}/${fmt(combat.bossResult.targetKills || 0)}</p>
        </div>`
      : "";

    return `<section class="dungeon-combat-result" style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:2px solid ${isVictory ? '#4ade80' : '#ef4444'};border-radius:12px;padding:16px;margin-bottom:10px">
      <div style="text-align:center;margin-bottom:12px">
        <p style="font-size:20px;color:${isVictory ? '#4ade80' : '#ef4444'};font-weight:bold;margin:0 0 4px">
          ${isVictory ? "🎉 击杀成功" : "💔 挑战失败"}
        </p>
        <p style="font-size:13px;color:#888;margin:0">${combat.bossName || ''}</p>
      </div>
      ${bossInfoHtml}
      <div class="combat-logs" style="max-height:200px;overflow-y:auto;padding:8px;background:rgba(0,0,0,0.2);border-radius:8px;margin:10px 0">
        ${logHtml || '<p style="color:#888;text-align:center;font-size:12px">战斗结束</p>'}
      </div>
      <div style="text-align:center">
        <button type="button" data-action="close-boss-combat" style="padding:8px 24px;background:#fbbf24;color:#000;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold">返回</button>
      </div>
    </section>`;
  }

  const isCompleted = bossStatus.completed;
  const playerCanFight = bossStatus.playerRemaining > 0;
  const canClaim = isCompleted && !bossStatus.claimed && bossStatus.playerKills > 0;

  return `<div class="weekly-boss-section">
    <div class="boss-header" style="text-align:center;margin-bottom:14px;padding:16px;background:linear-gradient(135deg,#1a1a2e,#2e1a1a);border:2px solid #ef4444;border-radius:12px">
      <p style="font-size:28px;margin:0 0 6px">${bossStatus.bossEmoji}</p>
      <p style="font-size:18px;color:#fbbf24;font-weight:bold;margin:0 0 4px">${bossStatus.bossName}</p>
      <p style="font-size:13px;color:#ef4444;margin:0">${bossStatus.bossTitle}</p>
    </div>

    <div class="boss-progress" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:#888;margin-bottom:4px">
        <span>全服讨伐进度</span>
        <span>${fmt(bossStatus.totalKills)} / ${fmt(bossStatus.targetKills)}</span>
      </div>
      <div style="height:12px;background:#333;border-radius:6px;overflow:hidden">
        <div style="height:100%;width:${bossStatus.progressPct}%;background:${isCompleted ? '#4ade80' : 'linear-gradient(90deg,#ef4444,#fbbf24)'};border-radius:6px;transition:width 0.3s"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#aaa;margin-top:4px">
        <span>我的击杀: ${bossStatus.playerKills}次</span>
        <span>${isCompleted ? '✅ Boss已击败' : `还需 ${fmt(bossStatus.targetKills - bossStatus.totalKills)} 次`}</span>
      </div>
    </div>

    <div style="margin-bottom:14px;padding:12px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:10px">
      <p style="font-size:13px;color:#fbbf24;font-weight:bold;margin:0 0 4px">🏆 全员奖励</p>
      <p style="font-size:12px;color:#888;margin:0">击败 Boss 后所有参与讨伐的玩家均可获得：</p>
      <div style="display:flex;gap:12px;margin-top:6px;font-size:12px">
        <span style="color:#fbbf24">💰5000+</span>
        <span style="color:#60a5fa">✨300+</span>
        <span style="color:#a78bfa">👻5</span>
      </div>
    </div>

    <div style="display:flex;gap:8px">
      ${playerCanFight && !isCompleted ? `<button class="dungeon-boss-btn" type="button" data-action="challenge-boss"
        style="flex:1;padding:10px;background:#ef4444;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold">
        ⚔️ 讨伐Boss (剩余${bossStatus.playerRemaining}次)
      </button>` : ""}
      ${canClaim ? `<button class="dungeon-boss-claim-btn" type="button" data-action="claim-boss-reward"
        style="flex:1;padding:10px;background:#fbbf24;color:#000;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold">
        🎁 领取全员奖励
      </button>` : ""}
      ${bossStatus.claimed ? `<div style="flex:1;padding:10px;background:#555;color:#888;border-radius:8px;text-align:center;font-size:13px">奖励已领取 ✅</div>` : ""}
    </div>
    ${isCompleted && !playerCanFight && !canClaim && !bossStatus.claimed ? `<p style="color:#888;text-align:center;font-size:12px;margin-top:8px">Boss已被击败，你已达到本周最大挑战次数。参与即可领取全员奖励。</p>` : ""}
  </div>`;
}

// ========== 处理每日副本挑战（供 bindEvents.js 调用） ==========
export function handleChallengeDaily(app, dungeonId) {
  const state = app.state;
  const result = challengeDailyDungeon(state, dungeonId);

  if (result.error) {
    app.addBattleLog(result.error);
    return;
  }

  // 存储战斗结果供渲染使用
  app._dungeonCombat = {
    result,
    dungeonName: result.dungeonName,
    reward: result.reward,
    resolved: false,
  };

  // 如果胜利，发放奖励
  if (result.victory && result.reward) {
    const next = addRewards(state, {
      silver: result.reward.silver || 0,
      exp: result.reward.exp || 0,
    });
    // 处理碎片（通过 fragments 字段）
    if (result.reward.fragments) {
      if (!next.fragments) next.fragments = {};
      next.fragments.hero = next.fragments.hero || {};
      next.fragments.hero.generic = (next.fragments.hero.generic || 0) + result.reward.fragments;
    }
    app.setState(next);
    saveToLocal(app.state);
  }

  app.render();
}

// ========== 处理每周Boss挑战（供 bindEvents.js 调用） ==========
export function handleChallengeBoss(app) {
  const state = app.state;
  const result = challengeWeeklyBoss(state);

  if (result.error) {
    app.addBattleLog(result.error);
    return;
  }

  app._dungeonBossCombat = {
    result,
    bossName: result.bossName,
    bossResult: result,
    resolved: false,
  };

  app.render();
}

// ========== 处理每周Boss奖励领取（供 bindEvents.js 调用） ==========
export function handleClaimBossReward(app) {
  const playerLevel = app.state.player?.level || 1;
  const result = claimWeeklyBossReward(playerLevel);

  if (result.error) {
    app.addBattleLog(result.error);
    return;
  }

  if (result.reward) {
    const next = addRewards(app.state, result.reward);
    app.setState(next);
    saveToLocal(app.state);
    app.addBattleLog(`领取 ${result.bossName} 全员奖励！银两x${fmt(result.reward.silver)}、经验x${fmt(result.reward.exp)}、将魂x${result.reward.heroSoul}`);
  }

  app.render();
}
