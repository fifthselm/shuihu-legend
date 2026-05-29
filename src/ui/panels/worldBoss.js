import { getBossList, getDailyAttempts, getDamageRankReward, getNextResetTime, countdownText, getScoreboardKey } from "../../systems/worldBoss.js";
import { fmt } from "../components.js";

export function renderWorldBoss(state, app) {
  const bosses = getBossList();
  const maxAttempts = getDailyAttempts();
  const today = getScoreboardKey();
  if (app._bossDate !== today) { app._bossAttempts = 0; app._bossDate = today; app._bossDamage = {}; }
  const attempts = app._bossAttempts || 0;
  const remaining = maxAttempts - attempts;
  const resetTime = getNextResetTime();
  const totalDmg = Object.values(app._bossDamage || {}).reduce((s,v)=>s+v,0);

  // 正在进行的战斗 — 实时显示回合推进
  const combat = app._bossCombat;
  const combatHtml = combat ? renderActiveCombat(combat) : '';

  // 已结算的战斗结果
  const result = app._bossResult;
  const resultHtml = result ? renderCombatResult(result, totalDmg) : '';

  return `<section class="panel" style="padding:12px">
    <h3 style="color:#fbbf24;margin:0 0 4px">👹 世界Boss</h3>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <span style="font-size:12px;color:#9ca3af">⏰ ${countdownText(resetTime - Date.now())}</span>
      <span style="font-size:12px;color:#fbbf24">剩余挑战: <strong>${remaining}/${maxAttempts}</strong> · 总伤害: <strong>${fmt(totalDmg)}</strong></span>
    </div>
    ${combat ? combatHtml : (result ? resultHtml : renderBossSelector(bosses, app, remaining))}
  </section>`;
}

function renderBossSelector(bosses, app, remaining) {
  return `<div class="boss-list" style="display:flex;flex-direction:column;gap:8px">
    ${bosses.map(b => {
      const myDmg = (app._bossDamage||{})[b.id] || 0;
      return `<div class="boss-card" style="background:linear-gradient(135deg,#1a1a2e,#1e0a0a);border:2px solid #ef4444;border-radius:10px;padding:12px;display:flex;align-items:center;gap:10px">
        <span style="font-size:36px">${b.icon}</span>
        <div style="flex:1">
          <strong style="color:#ef4444">${b.name}</strong>
          <p style="font-size:11px;color:#9ca3af;margin:2px 0">${b.desc} · 带2名护卫 · 20回合上限</p>
          <p style="font-size:11px;color:#fbbf24">我的伤害: ${fmt(myDmg)}</p>
        </div>
        ${remaining > 0 ? `<button class="small-button" type="button" data-action="boss-attack" data-boss-id="${b.id}" style="background:#ef4444;color:#fff;padding:8px 12px">挑战</button>` : `<span style="font-size:11px;color:#666">次数已用完</span>`}
      </div>`;
    }).join("")}
  </div>`;
}

function renderActiveCombat(combat) {
  const round = combat.currentRound || 0;
  const maxRounds = combat.maxRounds || 20;
  const progressPct = Math.min(99, Math.round(round / maxRounds * 100));
  const aAlive = combat.allies.filter(u => u.hp > 0).length;
  const bAlive = combat.enemies.filter(u => u.hp > 0).length;
  const bossUnit = combat.enemies.find(e => e.isBoss);
  const bossHpPct = bossUnit ? Math.round(bossUnit.hp / bossUnit.maxHp * 100) : 0;

  return `<div class="boss-combat-active" style="border:2px solid #ef4444;border-radius:10px;padding:10px;background:rgba(15,10,10,.5)">
    <div class="name-line" style="margin-bottom:4px">
      <strong style="color:#ef4444;font-size:14px">⚔️ ${combat.bossName} · 第${round}/${maxRounds}回合</strong>
      <span style="font-size:11px;color:#9ca3af">🚶我方${aAlive} vs 👹敌方${bAlive}</span>
    </div>
    <div class="battle-progress" style="margin:4px 0"><span class="progress-bar" style="width:${progressPct}%"></span></div>
    ${bossUnit ? `<div style="font-size:11px;color:#ef4444;margin:2px 0">Boss HP: ${bossHpPct}%</div>` : ''}
    <div class="battle-log terminal-log" role="log" style="max-height:220px;overflow-y:auto;margin-top:6px;font-size:11px">
      ${(combat.logs||[]).slice(-30).map(l => {
        const isCrit = l.includes("【暴击】") || l.includes("💥");
        const isKill = l.includes("💀") || l.includes("全灭");
        const isSumm = l.startsWith("——");
        const cls = isCrit ? "crit-line" : isKill ? "kill-line" : isSumm ? "summ-line" : "";
        return `<p class="${cls}" style="margin:0;line-height:1.4">> ${l}</p>`;
      }).join("")}
    </div>
    ${combat.phase === "fighting" ? `<p style="font-size:10px;color:#fbbf24;text-align:center;margin-top:4px">⏳ 战斗中...</p>` : ''}
  </div>`;
}

function renderCombatResult(result, totalDmg) {
  return `<div class="boss-battle-result" style="padding:12px;background:rgba(0,0,0,.3);border:2px solid ${result.victory?'#4ade80':'#ef4444'};border-radius:10px">
    <div class="name-line" style="margin-bottom:6px">
      <strong style="font-size:15px;color:${result.victory?'#4ade80':'#ef4444'}">${result.victory ? '🏆 大获全胜！' : '💔 惜败'}</strong>
      <span style="font-size:11px;color:#9ca3af">${result.rounds}回合</span>
    </div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#fbbf24;margin-bottom:8px">
      <span>⚔️ 伤害: <strong>${fmt(result.dmg)}</strong></span>
      <span>💰 银两: <strong>+${fmt(result.silver)}</strong></span>
      <span>📊 累计: <strong>${fmt(totalDmg)}</strong></span>
    </div>
    <button class="small-button" type="button" data-action="close-boss-result" style="background:#d4a574;color:#000">返回</button>
  </div>`;
}
