// 水浒好汉传 — 英雄传记副本面板
import { fmt } from "../components.js";
import { runTurnBasedBattle } from "../../systems/combat.js";
import {
  getBioList, getBioProgress, startBioBattle, clearBioStage,
  getBioRewards, calcBioStars, isBioStageCleared, getBioHeroId,
} from "../../systems/biography.js";
import { addRewards } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

// 英雄头像字母映射
const HERO_AVATARS = {
  song_jiang: "宋", lin_chong: "林", lu_zhishen: "鲁", wu_song: "武",
  li_kui: "李", hua_rong: "花", wu_yong: "吴", lu_junyi: "卢",
};

export function renderBiography(state, app) {
  // 初始化副状态
  app._bioSelected = app._bioSelected || null;
  app._bioCombat = app._bioCombat || null;

  const list = getBioList();
  const combat = app._bioCombat;

  // 战斗结果展示
  if (combat && !combat.resolved) {
    return renderCombatResult(state, app, combat);
  }

  // 关卡列表视图
  if (app._bioSelected) {
    return renderStageList(state, app);
  }

  // 主列表视图：8个英雄卡片
  return `<section class="panel biography-panel">
    <h3 style="color:#fbbf24;margin:0 0 10px">📖 英雄传记</h3>
    <p style="color:#888;font-size:12px;margin:0 0 12px">挑战好汉专属副本，获得大量专属碎片与银两</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      ${list.map(bio => renderHeroCard(state, bio)).join("")}
    </div>
  </section>`;
}

// ========== 英雄卡片 ==========
function renderHeroCard(state, bio) {
  const progress = getBioProgress(state, bio.id);
  const clearedCount = progress.clearedStages.length;
  const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);
  const maxStars = progress.total * 3;
  const pct = progress.total > 0 ? Math.floor((clearedCount / progress.total) * 100) : 0;
  const allCleared = clearedCount >= progress.total;
  const avatar = HERO_AVATARS[bio.heroId] || "?";
  const graded = totalStars === maxStars ? "全3星" : `${totalStars}/${maxStars}⭐`;

  return `<button class="bio-hero-card" type="button" data-action="bio-select-hero" data-bio-id="${bio.id}"
    style="display:flex;align-items:center;gap:10px;padding:12px;background:linear-gradient(135deg,${allCleared?'#1a2e1a':'#1a1a2e'},${allCleared?'#132613':'#16213e'});border:1px solid ${allCleared?'#4ade80':'#78350f'};border-radius:10px;cursor:pointer;text-align:left">
    <div style="width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#fbbf24,#d97706);display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:bold;color:#1a1a2e;flex-shrink:0">${avatar}</div>
    <div style="flex:1;min-width:0">
      <div style="font-size:13px;color:#e2e8f0;font-weight:bold;line-height:1.3">${bio.name}</div>
      <div style="font-size:11px;color:#888;margin-top:2px">进度 ${clearedCount}/${progress.total} · ${graded}</div>
      <div style="height:4px;background:#333;border-radius:2px;margin-top:4px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${allCleared ? '#4ade80' : '#fbbf24'};border-radius:2px"></div>
      </div>
    </div>
    <span style="font-size:null;color:#888">${allCleared ? '✅' : '▶'}</span>
  </button>`;
}

// ========== 关卡列表 ==========
function renderStageList(state, app) {
  const bioId = app._bioSelected;
  const list = getBioList();
  const bio = list.find(d => d.id === bioId);
  if (!bio) { app._bioSelected = null; return renderBiography(state, app); }

  const progress = getBioProgress(state, bioId);
  const rewards = getBioRewards(bioId);

  return `<section class="panel bio-stage-panel">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <button type="button" data-action="bio-back-to-list" style="background:none;border:none;color:#fbbf24;font-size:18px;cursor:pointer;padding:0">←</button>
      <h3 style="color:#fbbf24;margin:0;font-size:16px">${bio.name}</h3>
    </div>
    <div style="padding:10px;background:linear-gradient(135deg,#1a1a2e,#16213e);border:1px solid #78350f;border-radius:8px;margin-bottom:12px;font-size:12px;color:#aaa">
      <p style="margin:0 0 4px;color:#fbbf24;font-weight:bold">🗃️ 副本奖励汇总（全部首次通关）</p>
      <span style="color:#fbbf24">💰${fmt(rewards.silver)} 银两</span>
      <span style="color:#f472b6;margin-left:10px">💎${rewards.fragments} 专属碎片</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px">
      ${renderBioStages(state, app, bioId, progress)}
    </div>
  </section>`;
}

// ========== 各关卡渲染 ==========
function renderBioStages(state, app, bioId, progress) {
  const bio = getBioList().find(d => d.id === bioId);
  if (!bio) return "";

  // 从原始数据获取关卡详情（需要导入 BIO_DUNGEONS 或者用回调）
  const battleData = startBioBattle(state, bioId, 1);
  if (!battleData) return '<p style="color:#888;text-align:center;padding:16px">关卡数据异常</p>';

  // 获取所有关卡信息 — 通过 startBioBattle 逐一获取
  const allStages = [];
  for (let i = 1; i <= progress.total; i++) {
    const bd = startBioBattle(state, bioId, i);
    if (bd) {
      allStages.push({
        stage: i,
        name: bd.stageName,
        enemies: bd.enemies,
        reward: bd.reward,
        cleared: progress.clearedStages.includes(i),
        prevCleared: i === 1 || progress.clearedStages.includes(i - 1),
        stars: progress.stars[i] || 0,
      });
    }
  }

  return allStages.map(s => renderSingleStage(s, bioId)).join("");
}

function renderSingleStage(s, bioId) {
  const enemyNames = s.enemies.map(e => {
    const eliteTag = e.isElite ? ' 👑' : '';
    return `${e.name}${eliteTag} (HP:${e.hp} ATK:${e.atk})`;
  }).join(", ");

  const rewardStr = [];
  if (s.reward?.silver) rewardStr.push(`💰${fmt(s.reward.silver)}`);
  if (s.reward?.fragments) rewardStr.push(`💎碎片x${s.reward.fragments}`);

  const starsHtml = s.cleared
    ? `<div style="font-size:14px;color:#fbbf24">${"⭐".repeat(s.stars)}${"☆".repeat(3 - s.stars)}</div>`
    : `<div style="font-size:12px;color:#888">未通关</div>`;

  const locked = !s.prevCleared;
  const cardStyle = locked
    ? "opacity:0.5;pointer-events:none"
    : s.cleared
      ? "border-color:#4ade80"
      : "";

  const btnText = locked ? "🔒 未解锁" : s.cleared ? "已通关" : "⚔️ 挑战";
  const btnDisabled = locked || s.cleared ? "disabled" : "";
  const btnStyle = locked
    ? "background:#333;color:#666"
    : s.cleared
      ? "background:#1a3a1a;color:#4ade80"
      : "background:#fbbf24;color:#000";

  return `<article class="bio-stage-card" style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:2px solid ${s.cleared ? '#4ade80' : s.prevCleared ? '#78350f' : '#444'};border-radius:10px;padding:14px;${cardStyle}">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
      <div>
        <strong style="font-size:14px;color:#e2e8f0">第${s.stage}关：${s.name}</strong>
      </div>
      ${starsHtml}
    </div>
    <div style="font-size:12px;color:#888;margin-bottom:6px">
      <span>👤 敌人：${enemyNames}</span>
    </div>
    <div style="font-size:12px;color:#aaa;margin-bottom:8px">
      <span>🎁 首次通关：${rewardStr.join(" ") || "无奖励"}</span>
    </div>
    <div style="text-align:right">
      <button type="button" data-action="bio-challenge" data-bio-id="${bioId}" data-bio-stage="${s.stage}"
        style="padding:6px 18px;border:none;border-radius:6px;cursor:pointer;font-size:13px;font-weight:bold;${btnStyle}"
        ${btnDisabled}>${btnText}</button>
    </div>
  </article>`;
}

// ========== 战斗结果展示 ==========
function renderCombatResult(state, app, combat) {
  const result = combat.result;
  const isVictory = result && result.victory;
  const bioId = combat.bioId;
  const stage = combat.stage;

  // 计算星级
  let stars = 0;
  if (isVictory && combat.alliesMaxHp > 0) {
    const aliveHp = (state.team || []).reduce((sum, h) => sum + (h.hp || 0), 0);
    const maxHp = combat.alliesMaxHp;
    const hpPct = Math.max(0, aliveHp / maxHp);
    stars = calcBioStars(hpPct);
  }

  const logHtml = (result && result.logs)
    ? result.logs.slice(-10).map(l => `<p style="color:#fbbf24;font-size:12px;margin:3px 0">${l}</p>`).join("")
    : "";

  const rewardInfo = combat.reward
    ? [
        combat.reward.silver ? `<span style="color:#fbbf24">💰 +${fmt(combat.reward.silver)} 银两</span>` : "",
        combat.reward.fragments ? `<span style="color:#f472b6">💎 +${combat.reward.fragments} 专属碎片</span>` : "",
      ].filter(Boolean).join(" ")
    : "";

  return `<section class="bio-combat-result" style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:2px solid ${isVictory ? '#4ade80' : '#ef4444'};border-radius:12px;padding:16px">
    <div style="text-align:center;margin-bottom:12px">
      <p style="font-size:20px;color:${isVictory ? '#4ade80' : '#ef4444'};font-weight:bold;margin:0">
        ${isVictory ? "🎉 挑战成功" : "💔 挑战失败"}
      </p>
      ${isVictory ? `<div style="font-size:24px;margin-top:6px">${"⭐".repeat(stars)}${"☆".repeat(3 - stars)}</div>` : ""}
      <p style="font-size:13px;color:#888;margin:4px 0 0">${combat.stageName || ""}</p>
    </div>
    <div class="combat-logs" style="max-height:200px;overflow-y:auto;padding:8px;background:rgba(0,0,0,0.2);border-radius:8px;margin-bottom:10px">
      ${logHtml || '<p style="color:#888;text-align:center;font-size:12px">战斗结束</p>'}
    </div>
    ${isVictory && rewardInfo ? `<div style="margin-top:8px;padding:10px 0;border-top:1px dashed #78350f;font-size:13px;text-align:center">${rewardInfo}</div>` : ""}
    <div style="margin-top:12px;text-align:center">
      <button type="button" data-action="bio-close-combat" style="padding:8px 24px;background:#fbbf24;color:#000;border:none;border-radius:8px;cursor:pointer;font-size:14px;font-weight:bold">返回关卡列表</button>
    </div>
  </section>`;
}

// ========== 事件处理函数（供 bindEvents.js 调用） ==========

/** 选择英雄进入关卡列表 */
export function handleBioSelectHero(app, btn) {
  const bioId = btn.dataset.bioId;
  if (bioId) {
    app._bioSelected = bioId;
    app.render();
  }
}

/** 返回英雄列表 */
export function handleBioBackToList(app) {
  app._bioSelected = null;
  app._bioCombat = null;
  app.render();
}

/** 挑战关卡 */
export function handleBioChallenge(app, btn) {
  const bioId = btn.dataset.bioId;
  const stage = Number(btn.dataset.bioStage);
  if (!bioId || !stage) return;

  const state = app.state;
  const battleData = startBioBattle(state, bioId, stage);
  if (!battleData) {
    app.addBattleLog("无法启动战斗：副本数据异常");
    return;
  }

  // 执行回合制战斗
  const result = runTurnBasedBattle(battleData.allies, battleData.enemies);

  // 计算队友满血总量（用于星级评定）
  const alliesMaxHp = (state.team || []).reduce((sum, h) => sum + (h.hp || 0), 0);

  // 如果胜利：记录通关 + 发放奖励
  if (result.victory) {
    // 计算星级
    const aliveHp = (state.team || []).reduce((sum, h) => sum + (h.hp || 0), 0);
    const hpPct = Math.max(0, aliveHp / (alliesMaxHp || 1));
    const stars = calcBioStars(hpPct);

    // 清关并获取奖励
    const nextState = clearBioStage(state, bioId, stage, stars);
    app.setState(nextState);

    // 首次通关日志
    if (!isBioStageCleared(state, bioId, stage)) {
      if (battleData.reward?.silver) {
        app.addBattleLog(`传记副本 ${battleData.stageName} 首次通关！获得银两 x${fmt(battleData.reward.silver)}${battleData.reward.fragments ? `、专属碎片 x${battleData.reward.fragments}` : ""}`);
      }
    }

    saveToLocal(app.state);
  }

  // 存储战斗结果供渲染
  app._bioCombat = {
    result,
    bioId,
    stage,
    stageName: battleData.stageName,
    reward: battleData.reward,
    alliesMaxHp,
    resolved: false,
  };

  app.render();
}

/** 关闭战斗结果 */
export function handleBioCloseCombat(app) {
  app._bioCombat = null;
  app.render();
}
