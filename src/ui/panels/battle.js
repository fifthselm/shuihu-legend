// 水浒好汉传 V1.5.6 — 战斗面板
import { fmt, showToast, showModal, closeModal, showTutorialModal, getTutorialState } from "../components.js";
import { normalizeState, updateStamina, consumeStamina, getPlayerPower, getBattleLogs } from "../../systems/state.js";
import { tickBattle } from "../../systems/battle.js";
import { saveToLocal, debouncedSave, flushSave } from "../../systems/save.js";
import { addBattleProgress } from "../../systems/dailyQuests.js";
import { addEnchantStone, ENCHANT_STONE_TYPES } from "../../systems/enchant.js";
import { getStoryChapter, isStoryTrigger, isStoryRead, markStoryRead, applyStoryReward } from "../../systems/story.js";
import { shouldTrigger, triggerEvent, applyChoice } from "../../systems/microDecisions.js";
import { triggerAvgChoice, applyAvgChoice, checkEnding, getEndingResult, getChapterForStage } from "../../systems/story.js";

let _prevSilver = 0;
let _killFlashedId = "";
const TICK_FAST = 1000;
const TICK_SPEED = { 1: 1000, 2: 500, 4: 250 };
const TICK_PAUSE = 2000;

function getCurrentStamina(state) {
  return Number(state?.resources?.stamina || 0);
}

function getSpeedTick(app) {
  const s = app._battleSpeed || 1;
  return TICK_SPEED[s] || TICK_FAST;
}

function getSpeedLabel(app) {
  const s = app._battleSpeed || 1;
  return s > 1 ? ` ⚡${s}x` : '';
}

export function toggleSpeed(app) {
  const current = app._battleSpeed || 1;
  if (current === 1) app._battleSpeed = 2;
  else if (current === 2) app._battleSpeed = 4;
  else app._battleSpeed = 1;
  updateBattlePanel(app);
}

export function renderBattle(state, _app) {
  const app = _app || {};
  const b = state.battle || {};
  const logs = getBattleLogs(state);
  const autoClass = b.status === "auto" ? "is-active" : "";
  const wave = (b.wave ?? 0) + 1;
  const total = b.totalWaves || 10;
  const stage = b.stage || (state.progress?.currentStageId || 1);
  const enemy = b.waves?.[b.wave ?? 0];
  const enemyName = enemy?.name || "待战";
  const isBoss = enemy?.isBoss;
  const playerPower = getPlayerPower(state);
  const enemyHp = enemy?.hp || 200;
  const enemyAtk = enemy?.atk || 30;
  const recommendedPower = Math.floor(enemyHp * 0.5 + enemyAtk * 3);
  const powerRatio = playerPower / (recommendedPower || 1);
  let powerWarningHtml = '';
  if (powerRatio < 0.7) {
    powerWarningHtml = `<div class="power-warning danger">⚡ 推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)} — <strong>战力不足，建议升级</strong></div>`;
  } else if (powerRatio < 1.0) {
    powerWarningHtml = `<div class="power-warning caution">推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)}</div>`;
  } else {
    powerWarningHtml = `<div class="power-warning safe">推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)} ${powerRatio >= 1.2 ? '✓' : ''}</div>`;
  }
  const speed = app._battleSpeed || 1;
  const bossClass = (stage % 10 === 0) ? ' boss-theme' : '';
  const prevStage = Math.max(1, stage - 1);
  const stamina = getCurrentStamina(app.state);
  return `<section class="panel battle-panel${bossClass}">
    ${powerWarningHtml}
    <div class="panel-heading"><div><h2>${isBoss ? '👑 ' : ''}${enemyName}</h2><p>第${stage}关 · ${wave}/${total}波 ${b.status === "auto" ? "⚡自动" : ""}${getSpeedLabel(app)}</p></div></div>
    <div class="battle-actions" style="display:flex;justify-content:center;align-items:center;gap:6px;margin:6px 0;flex-wrap:wrap">
      <button class="text-button" type="button" data-action="stage-prev" style="font-size:11px;padding:4px 10px">◀ 第${prevStage}关</button>
      <button class="toggle-switch ${autoClass}" type="button" data-action="battle-auto">自动</button>
      <button class="speed-button" type="button" data-action="battle-speed">${speed}x</button>
      <button class="text-button" type="button" data-action="battle-tick" style="font-size:11px;padding:4px 10px;background:#d4a574;color:#000">⚔️</button>
      <button class="text-button" type="button" data-action="stage-next" style="font-size:11px;padding:4px 10px">第${stage+1}关 ▶</button>
      <div style="display:flex;align-items:center;gap:2px;font-size:10px;color:#888">
        <span>跳转</span>
        <input type="number" id="stage-jump-input" value="${stage}" min="1" max="${state.progress?.highestStageCleared || 100}" style="width:50px;background:#1a1a2e;border:1px solid #555;color:#fbbf24;font-size:11px;padding:2px 4px;border-radius:4px;text-align:center">
        <button class="small-button" type="button" data-action="stage-jump" style="font-size:10px;padding:2px 6px">GO</button>
      </div>
    </div>
    ${stamina <= 0 ? `<div style="text-align:center;color:#ef4444;font-size:11px;margin:2px 0">⚡ 体力不足，无法战斗</div>` : ''}
    <div class="battle-progress" aria-label="战斗进度"><span class="progress-bar" style="width:${Math.max(0, Math.min(100, b.progress || 0))}%"></span></div>
    <div class="battle-log terminal-log" role="log">${logs.map(l => `<p class="${l.includes('【暴击】') ? 'crit-line' : ''}">${l}</p>`).join("")}</div>
    ${b._combat?.phase === "done" || b.status === "done" ? 
      `<div style="text-align:center;margin-top:6px">
        <button class="small-button" type="button" data-action="show-battle-report" style="font-size:11px;padding:4px 12px">查看完整战报</button>
      </div>` : ''}</section>`;
}

export function doBattleTick(app, isAuto) {
  const currentStage = app.state.battle?.stage || app.state.progress?.currentStageId || 1;
  if (currentStage >= 1 && currentStage <= 3) {
    const ts = getTutorialState();
    if (!ts.completed.includes(currentStage) && !app._currentModal) {
      showTutorialModal(app, currentStage);
    }
  }
  const s = updateStamina(app.state);
  const consumed = consumeStamina(s, 1);
  if (!consumed) {
    if (isAuto) { stopAuto(app); app._wasAutoStopped = true; app.render(); }
    else { app.addBattleLog("体力不足，请稍后再战。"); updateBattlePanel(app); }
    return false;
  }
  let result;
  try {
    result = tickBattle(consumed);
  } catch (e) {
    console.error("tickBattle error:", e);
    app.addBattleLog("战斗引擎异常，请刷新页面。");
    updateBattlePanel(app);
    return false;
  }
  const newState = normalizeState(consumed);
  if (result.rewards) {
    newState.resources.silver = (newState.resources.silver || 0) + (result.rewards.silver || 0);
    // 处理附魔石掉落
    if (result.rewards.enchantStones && Object.keys(result.rewards.enchantStones).length > 0) {
      for (const [stoneType, count] of Object.entries(result.rewards.enchantStones)) {
        newState = addEnchantStone(newState, stoneType, count);
        const stoneName = ENCHANT_STONE_TYPES[stoneType]?.name || stoneType;
        app.addBattleLog(`获得${stoneName} x${count}！`);
      }
    }
    // 装备掉落处理
    if (result.rewards.equipment && result.rewards.equipment.length > 0) {
      newState.equipment = [...(newState.equipment || []), ...result.rewards.equipment];
      for (const eq of result.rewards.equipment) {
        app.addBattleLog(`获得装备：${eq.name}！`);
      }
    }
  }
  if (result.stageResult === "stage_clear" && result.newStage) {
    newState.progress = { ...newState.progress, currentStageId: result.newStage, highestStageCleared: Math.max(newState.progress?.highestStageCleared || 0, result.newStage - 1) };
  }
  // 剧情章节触发检查
  let storyChapter = null;
  if (result.stageResult === "stage_clear" && result.newStage && isStoryTrigger(result.newStage)) {
    const chapter = getStoryChapter(result.newStage);
    if (chapter && !isStoryRead(newState, chapter.id)) {
      storyChapter = chapter;
    }
  }
  // AVG战斗选择触发（第2-8章通关时）
  let avgChoice = null;
  if (result.stageResult === "stage_clear" && result.newStage) {
    const ch = getChapterForStage(result.newStage - 1);
    if (ch >= 2 && ch <= 8 && !isAuto) {
      const ac = triggerAvgChoice(newState, ch);
      if (ac) avgChoice = ac;
    }
  }
  // 统计追踪
  const stats = { ...(newState.stats || {}), totalWins: newState.stats?.totalWins || 0, totalSilverEarned: newState.stats?.totalSilverEarned || 0, totalRecruits: newState.stats?.totalRecruits || 0 };
  if (result.victory === true) {
    stats.totalWins += 1;
  }
  if (result.rewards?.silver) {
    stats.totalSilverEarned += result.rewards.silver;
  }
  newState.stats = stats;
  // 应用剧情奖励
  if (storyChapter) {
    newState = applyStoryReward(newState, result.newStage);
    newState = markStoryRead(newState, storyChapter.id);
  }
  app.state = newState;
  debouncedSave(app.state);

  // 每日任务进度累计
  const didKill = result.victory !== false || result.phase === "done";
  const silverGained = result.rewards?.silver || 0;
  addBattleProgress(didKill, silverGained);

  const battleDone = result.phase === "done";

  if (battleDone) {
    if (avgChoice) {
      // AVG选择弹窗
      if (isAuto) stopAuto(app);
      showAvgChoiceModal(app, avgChoice);
    } else if (storyChapter) {
      // 剧情触发：停止自动，显示剧情弹窗
      if (isAuto) stopAuto(app);
      showStoryModal(app, storyChapter, result.newStage);
    } else if (isAuto) {
      // 自动模式：胜利→toast，失败→停止自动+提示回退
      if (result.victory !== false) {
        const silver = result.rewards?.silver || 0;
        const msg = result.stageResult === "stage_clear"
          ? `🎉 第${result.newStage - 1}关通关！+${fmt(silver)}银两`
          : `🏆 击败！+${fmt(silver)}银两`;
        showToast(app, msg);
      } else {
        stopAuto(app);
        const prev = Math.max(1, (app.state.battle?.stage || 1) - 1);
        showToast(app, `💔 第${app.state.battle?.stage || '?'}关战败！退回第${prev}关挂机`);
        // 自动退回上一关
        app.state.progress = { ...app.state.progress, currentStageId: prev };
        app.state.battle = {};
        flushSave(app.state);
      }
    } else {
      // 手工模式：胜利后触发微决策
      if (result.victory !== false) {
        if (shouldTrigger(app.state)) {
          const md = triggerEvent(app.state);
          app.state = md.state;
          flushSave(app.state);
          showMicroDecisionModal(app, md.event);
        } else {
          showToast(app, `🏆 击败！+${fmt(result.rewards?.silver || 0)}银两`);
        }
      } else {
        const prev = Math.max(1, (app.state.battle?.stage || 1) - 1);
        showToast(app, `💔 战败！可回第${prev}关挂机`);
      }
    }
  }
  // 战斗面板始终局部更新，不做全页面刷新
  updateBattlePanel(app);
  updateResourceBar(app);
  return battleDone;
}

export function updateBattlePanel(app) {
  const panel = app.root.querySelector(".battle-panel");
  if (!panel) return;
  const b = app.state.battle || {};
  const stage = b.stage || (app.state.progress?.currentStageId || 1);
  panel.classList.toggle('boss-theme', stage % 10 === 0);
  const wave = (b.wave ?? 0) + 1;
  const total = b.totalWaves || 10;
  const enemy = b.waves?.[b.wave ?? 0];
  const enemyName = enemy?.name || "待战";
  const isBoss = enemy?.isBoss;
  const combat = b._combat;
  const isFighting = combat?.phase === "fighting";
  const playerPower = getPlayerPower(app.state);
  const enemyHp = enemy?.hp || 200;
  const enemyAtk = enemy?.atk || 30;
  const recommendedPower = Math.floor(enemyHp * 0.5 + enemyAtk * 3);
  const powerRatio = playerPower / (recommendedPower || 1);

  // ===== S11-D 击杀特效：敌人HP归0时红色闪烁 =====
  const killId = `${stage}_${b.wave ?? 0}`;
  const isEnemyDead = combat?.phase === "done" && combat?.enemy?.hp <= 0 && combat?.victory !== false;
  if (isEnemyDead && _killFlashedId !== killId) {
    _killFlashedId = killId;
    panel.classList.add('kill-flash');
    const onKillEnd = () => { panel.classList.remove('kill-flash'); panel.removeEventListener('animationend', onKillEnd); };
    panel.addEventListener('animationend', onKillEnd);
    setTimeout(() => panel.classList.remove('kill-flash'), 1000);
  }

  // ===== S11-D 低血量检测：我方好汉HP<20%时暗红脉冲 =====
  let lowHpDetected = false;
  if (combat?.allies) {
    for (const ally of combat.allies) {
      if (ally.hp > 0 && ally.maxHp > 0 && ally.hp / ally.maxHp < 0.2) {
        lowHpDetected = true;
        break;
      }
    }
  }
  panel.classList.toggle('low-hp', lowHpDetected);

  const pwEl = panel.querySelector(".power-warning");
  if (pwEl) {
    if (powerRatio < 0.7) {
      pwEl.className = 'power-warning danger';
      pwEl.innerHTML = `⚡ 推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)} — <strong>战力不足，建议升级</strong>`;
    } else if (powerRatio < 1.0) {
      pwEl.className = 'power-warning caution';
      pwEl.innerHTML = `推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)}`;
    } else {
      pwEl.className = 'power-warning safe';
      pwEl.innerHTML = `推荐战力: ${fmt(recommendedPower)} | 我方战力: ${fmt(playerPower)} ${powerRatio >= 1.2 ? '✓' : ''}`;
    }
  }
  const headingEl = panel.querySelector(".panel-heading");
  if (headingEl) {
    const speed = app._battleSpeed || 1;
    headingEl.innerHTML = `<div><h2>${isBoss ? '👑 ' : ''}${enemyName}</h2><p>第${stage}关 · ${wave}/${total}波 ${b.status==="auto"?'⚡自动':''}${isFighting?' · 第'+(combat?.currentRound||0)+'回合':''}${getSpeedLabel(app)}</p></div>`;
  }
  const bar = panel.querySelector(".progress-bar");
  if (bar) {
    const pct = isFighting ? Math.floor((combat?.currentRound||0) / (combat?.maxRounds||12) * 100) : Math.round(wave / total * 100);
    bar.style.width = Math.min(99, pct) + "%";
  }

  // ===== S11-D 战斗日志渲染：暴击计数 + 连击检测 + 特效类名 =====
  const logEl = panel.querySelector(".terminal-log");
  if (logEl) {
    const logs = (b._combat?.logs || b.logs || []).slice(-60);
    let streakCount = 0;
    const rendered = [];
    for (const l of logs) {
      if (l.includes('【暴击】')) {
        streakCount++;
        rendered.push(`<p class="crit-line crit-pop">${l}</p>`);
        if (streakCount === 3) {
          rendered.push('<p class="combo-pop">🔥 连击！</p>');
        }
      } else {
        streakCount = 0;
        rendered.push(`<p class="normal-hit">${l}</p>`);
      }
    }
    logEl.innerHTML = rendered.join("");
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function scheduleAuto(app) {
  if (!app._autoActive) return;
  const fightDone = doBattleTick(app, true);
  if (!fightDone) {
    app._nextTick = setTimeout(() => scheduleAuto(app), getSpeedTick(app));
  } else {
    app._nextTick = setTimeout(() => scheduleAuto(app), TICK_PAUSE);
  }
}

export function startAuto(app) {
  // 只清理旧定时器，不改 battle.status
  if (app._nextTick) { clearTimeout(app._nextTick); app._nextTick = null; }
  app._autoActive = true;
  app._nextTick = setTimeout(() => scheduleAuto(app), 300);
}

export function stopAuto(app) {
  if (app._bossTimer) { clearInterval(app._bossTimer); app._bossTimer = null; }
  app._autoActive = false;
  if (app._nextTick) { clearTimeout(app._nextTick); app._nextTick = null; }
  if (app.state.battle) app.state.battle.status = "pause";
  flushSave(app.state);
  const btn = app.root.querySelector("[data-action='battle-auto']");
  if (btn) btn.classList.remove("is-active");
}

export function updateResourceBar(app) {
  const bar = app.root.querySelector(".resource-bar");
  if (!bar) return;
  const r = app.state.resources || {};
  const newSilver = r.silver || 0;
  const silverChanged = newSilver !== _prevSilver;
  _prevSilver = newSilver;
  bar.innerHTML = `<span class="res-item${silverChanged ? ' number-jump' : ''}"><span class="res-icon">💰</span>${fmt(r.silver)}</span>
    <span class="res-item"><span class="res-icon">⚡</span>${getCurrentStamina(app.state)}</span>`;
  if (silverChanged) {
    const el = bar.querySelector('.res-item.number-jump');
    if (el) {
      const onEnd = () => { el.classList.remove('number-jump'); el.removeEventListener('animationend', onEnd); };
      el.addEventListener('animationend', onEnd);
      setTimeout(() => el.classList.remove('number-jump'), 500);
    }
  }
}

/** 显示剧情章节弹窗 */
export function showStoryModal(app, chapter, stageNum) {
  const narrativeHtml = chapter.narrative.map(line =>
    `<p class="story-line">${line}</p>`
  ).join('');

  const rewardHtml = [];
  if (chapter.reward.silver) {
    rewardHtml.push(`<div class="modal-reward-item"><span>💰 银两</span><strong style="color:#fbbf24">+${fmt(chapter.reward.silver)}</strong></div>`);
  }
  if (chapter.reward.items) {
    for (const item of chapter.reward.items) {
      rewardHtml.push(`<div class="modal-reward-item"><span>🎁</span><strong style="color:#a78bfa">${item}</strong></div>`);
    }
  }

  const bodyHtml = `
    <div class="story-modal narrative-panel">
      <div class="story-title">📖 ${chapter.title}</div>
      <div class="story-text">${narrativeHtml}</div>
      ${rewardHtml.length ? `<div class="modal-rewards" style="margin-top:12px">${rewardHtml.join('')}</div>` : ''}
    </div>`;

  showModal(app, {
    title: `📜 剧情章节 · 第${stageNum}关`,
    theme: 'story',
    body: bodyHtml,
    buttons: [{ text: '继续征程', class: 'primary-action', action: () => { app.render(); } }],
  });
}

/** 显示微决策弹窗 */
function showMicroDecisionModal(app, event) {
  const choiceLabels = ['A', 'B', 'C'];
  const buttons = choiceLabels.map(function(key) {
    var choice = event.choices[key];
    if (!choice) return null;
    return {
      text: choice.text,
      class: key === 'A' ? 'primary-action' : '',
      action: function() {
        var result = applyChoice(app.state, event.id, key);
        if (result) {
          var msg = result.__microMsg || '';
          delete result.__microMsg;
          app.state = result;
          saveToLocal(app.state);
          if (msg) showToast(app, msg);
          app.render();
        }
      },
    };
  }).filter(Boolean);

  showModal(app, {
    title: '🎭 ' + event.name,
    body: '<div class="micro-decision"><p class="micro-desc" style="line-height:1.8">'
      + event.desc + '</p><p class="micro-type" style="color:#a78bfa;font-size:12px;margin-top:8px">'
      + event.type + '</p></div>',
    buttons: buttons,
    theme: 'micro',
  });
}

/** 显示AVG选择弹窗 */
function showAvgChoiceModal(app, avgData) {
  const buttons = avgData.options.map(function(opt) {
    return {
      text: opt.label,
      class: 'primary-action',
      action: function() {
        var result = applyAvgChoice(app.state, opt.id);
        if (result) {
          app.state = result;
          saveToLocal(app.state);
          showToast(app, '选择已记录，影响最终结局');
          // 第8章通关后检查结局
          if (avgData._chapter === 8) {
            var ending = checkEnding(app.state);
            if (ending) {
              var er = getEndingResult(app.state);
              setTimeout(function() {
                showModal(app, {
                  title: '📖 ' + er.title,
                  body: '<div style="text-align:center;line-height:2"><p style="font-size:18px;color:#fbbf24">' + er.name + '</p><p>' + er.desc + '</p></div>',
                  buttons: [{ text: '继续征程', class: 'primary-action', action: function() { app.render(); } }],
                  theme: 'victory',
                });
              }, 500);
            }
          }
          app.render();
        }
      },
    };
  });

  showModal(app, {
    title: '⚔️ ' + avgData.title,
    body: '<div style="line-height:1.8;padding:8px"><p style="color:#e0e0e0">'
      + avgData.desc + '</p></div>',
    buttons: buttons,
    theme: 'micro',
  });
}
