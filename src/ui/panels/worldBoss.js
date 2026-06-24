import { getBossList, getDailyAttempts, getNextResetTime, countdownText, getScoreboardKey } from "../../systems/worldBoss.js";
import { fmt } from "../components.js";

function renderWorldBossNotice(app) {
  const notice = app?._worldBossNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin:0 0 10px;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app?._worldBossRetry ? `<button class="text-button" type="button" data-action="worldboss-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="worldboss" style="padding:6px 12px">留在世界 Boss</button>
    </div>
  </div>`;
}

export function renderWorldBoss(state, app) {
  const bosses = getBossList();
  const maxAttempts = getDailyAttempts();
  const today = getScoreboardKey();
  if (app._bossDate !== today) {
    app._bossAttempts = 0;
    app._bossDate = today;
    app._bossDamage = {};
  }

  const attempts = app._bossAttempts || 0;
  const remaining = maxAttempts - attempts;
  const resetTime = getNextResetTime();
  const totalDmg = Object.values(app._bossDamage || {}).reduce((sum, value) => sum + value, 0);

  const combat = app._bossCombat;
  const result = app._bossResult;

  return `<section class="panel" style="padding:12px">
    <h3 style="color:#fbbf24;margin:0 0 4px">👹 世界 Boss</h3>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <span style="font-size:12px;color:#9ca3af">⏰ ${countdownText(resetTime - Date.now())}</span>
      <span style="font-size:12px;color:#fbbf24">剩余挑战: <strong>${remaining}/${maxAttempts}</strong> | 总伤害 <strong>${fmt(totalDmg)}</strong></span>
    </div>
    ${renderWorldBossNotice(app)}
    ${combat ? renderActiveCombat(combat) : (result ? renderCombatResult(result, totalDmg) : renderBossSelector(bosses, app, remaining))}
  </section>`;
}

function renderBossSelector(bosses, app, remaining) {
  return `<div class="boss-list" style="display:flex;flex-direction:column;gap:8px">
    ${bosses.map((boss) => {
      const myDmg = (app._bossDamage || {})[boss.id] || 0;
      return `<div class="boss-card" style="background:linear-gradient(135deg,#1a1a2e,#1e0a0a);border:2px solid #ef4444;border-radius:10px;padding:12px;display:flex;align-items:center;gap:10px">
        <span style="font-size:36px">${boss.icon}</span>
        <div style="flex:1">
          <strong style="color:#ef4444">${boss.name}</strong>
          <p style="font-size:11px;color:#9ca3af;margin:2px 0">${boss.desc} | 护卫 2 名 | 20 回合上限</p>
          <p style="font-size:11px;color:#fbbf24">我的伤害: ${fmt(myDmg)}</p>
        </div>
        ${remaining > 0
          ? `<button class="small-button" type="button" data-action="boss-attack" data-boss-id="${boss.id}" style="background:#ef4444;color:#fff;padding:8px 12px">挑战</button>`
          : `<span style="font-size:11px;color:#666">次数已用完</span>`}
      </div>`;
    }).join("")}
  </div>`;
}

function renderActiveCombat(combat) {
  const round = combat.currentRound || 0;
  const maxRounds = combat.maxRounds || 20;
  const progressPct = Math.min(99, Math.round((round / maxRounds) * 100));
  const alliesAlive = combat.allies.filter((unit) => unit.hp > 0).length;
  const enemiesAlive = combat.enemies.filter((unit) => unit.hp > 0).length;
  const bossUnit = combat.enemies.find((unit) => unit.isBoss);
  const bossHpPct = bossUnit ? Math.round((bossUnit.hp / bossUnit.maxHp) * 100) : 0;

  return `<div class="boss-combat-active" style="border:2px solid #ef4444;border-radius:10px;padding:10px;background:rgba(15,10,10,.5)">
    <div class="name-line" style="margin-bottom:4px">
      <strong style="color:#ef4444;font-size:14px">⚔️ ${combat.bossName} | 第 ${round}/${maxRounds} 回合</strong>
      <span style="font-size:11px;color:#9ca3af">我方${alliesAlive} vs 敌方${enemiesAlive}</span>
    </div>
    <div class="battle-progress" style="margin:4px 0"><span class="progress-bar" style="width:${progressPct}%"></span></div>
    ${bossUnit ? `<div style="font-size:11px;color:#ef4444;margin:2px 0">Boss HP: ${bossHpPct}%</div>` : ""}
    <div class="battle-log terminal-log" role="log" style="max-height:220px;overflow-y:auto;margin-top:6px;font-size:11px">
      ${(combat.logs || []).slice(-30).map((line) => `<p style="margin:0;line-height:1.4">> ${line}</p>`).join("")}
    </div>
    ${combat.phase === "fighting" ? `<p style="font-size:10px;color:#fbbf24;text-align:center;margin-top:4px">⏳ 战斗进行中...</p>` : ""}
  </div>`;
}

function renderCombatResult(result, totalDmg) {
  return `<div class="boss-battle-result" style="padding:12px;background:rgba(0,0,0,.3);border:2px solid ${result.victory ? "#4ade80" : "#ef4444"};border-radius:10px">
    <div class="name-line" style="margin-bottom:6px">
      <strong style="font-size:15px;color:${result.victory ? "#4ade80" : "#ef4444"}">${result.victory ? "🏆 大获全胜" : "💥 惜败"}</strong>
      <span style="font-size:11px;color:#9ca3af">${result.rounds} 回合</span>
    </div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#fbbf24;margin-bottom:8px">
      <span>⚔️ 伤害: <strong>${fmt(result.dmg)}</strong></span>
      <span>💰 银两: <strong>+${fmt(result.silver)}</strong></span>
      <span>📊 累计: <strong>${fmt(totalDmg)}</strong></span>
    </div>
    <button class="small-button" type="button" data-action="close-boss-result" style="background:#d4a574;color:#000">返回</button>
  </div>`;
}
