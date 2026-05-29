// 水浒好汉传 — PVP 竞技场面板
import { fmt, showToast } from "../components.js";
import { getHeroes, addRewards } from "../../systems/state.js";
import { setDefense, getDefense, findMatch, startBattle } from "../../systems/pvp.js";
import { saveToLocal } from "../../systems/save.js";

export function renderPvp(state, app) {
  app._pvptab = app._pvptab || "defense";
  const subTab = app._pvptab;
  const heroes = getHeroes(state);

  return `<section class="panel pvp-panel">
    <div class="pvp-tabs">
      <button class="pvp-tab ${subTab === "defense" ? "is-active" : ""}" type="button" data-action="pvp-tab" data-pvptab="defense">🛡️ 防守阵容</button>
      <button class="pvp-tab ${subTab === "match" ? "is-active" : ""}" type="button" data-action="pvp-tab" data-pvptab="match">⚔️ 匹配对战</button>
    </div>
    <div class="pvp-content">${subTab === "defense" ? renderDefenseTab(state, app) : renderMatchTab(state, app)}</div>
  </section>`;
}

// ========== 防守阵容面板 ==========
function renderDefenseTab(state, app) {
  app._pvp = app._pvp || {};
  app._pvp.defenseSelected = app._pvp.defenseSelected || [];
  app._pvp.currentDefense = app._pvp.currentDefense || null;
  const selected = app._pvp.defenseSelected;
  const current = app._pvp.currentDefense;
  const heroes = getHeroes(state);

  // 从 state.team 选 4 个
  const heroListHtml = heroes.length === 0
    ? '<p style="color:#888;text-align:center;padding:16px">尚无好汉，请先招募。</p>'
    : heroes.map(h => {
        const isSelected = selected.includes(h.id);
        let powerHtml = '';
        if (h.power >= 2000) powerHtml = '<span class="power-high">战力 ' + fmt(h.power) + '</span>';
        else if (h.power >= 800) powerHtml = '<span class="power-mid">战力 ' + fmt(h.power) + '</span>';
        else powerHtml = '<span class="power-low">战力 ' + fmt(h.power) + '</span>';
        return `<article class="hero-card pvp-hero-card ${isSelected ? 'pvp-selected' : ''}" data-action="toggle-defense-hero" data-hero-id="${h.id}">
          <div class="avatar">${h.name.slice(0,1)}</div>
          <div class="card-body">
            <div class="name-line"><strong>${h.name}</strong><span>${h.title || ''}</span></div>
            <p>Lv.${h.level} · ${h.role || ''} · ${'★'.repeat(h.star||1)}</p>
            <div class="stat-line">${powerHtml}<span>攻 ${h.atk}</span><span>防 ${h.def||0}</span></div>
          </div>
          <div class="pvp-check">${isSelected ? '✅' : '⬜'}</div>
        </article>`;
      }).join('');

  // 当前防守阵容
  let currentDefenseHtml = '';
  if (current && current.team) {
    const defHeroes = current.team.map(id => {
      const h = heroes.find(hh => hh.id === id);
      return h ? `${h.name}（Lv.${h.level} ${h.role}）` : id;
    }).join('、');
    currentDefenseHtml = `<div class="pvp-current-defense">
      <p style="color:#fbbf24;font-weight:700">当前防守阵容：</p>
      <p style="color:#ccc;font-size:13px">${defHeroes || '未设置'}</p>
      ${current.power ? `<p style="color:#888;font-size:12px">防守战力：${fmt(current.power)}</p>` : ''}
    </div>`;
  } else {
    currentDefenseHtml = `<div class="pvp-current-defense">
      <p style="color:#888;font-size:13px">尚未设置防守阵容</p>
    </div>`;
  }

  return `<div class="pvp-defense-panel">
    <p style="color:#ccc;font-size:13px;padding:8px 12px 0">选择 4 个好汉组成防守阵容（已选 ${selected.length}/4）</p>
    <div class="card-list">${heroListHtml}</div>
    ${currentDefenseHtml}
    <div style="padding:12px;display:flex;gap:8px">
      <button class="primary-action" type="button" data-action="save-defense" ${selected.length !== 4 ? 'disabled' : ''} style="flex:1">保存防守阵容</button>
      <button class="text-button" type="button" data-action="refresh-defense" style="flex:0">刷新</button>
    </div>
  </div>`;
}

// ========== 匹配对战面板 ==========
function renderMatchTab(state, app) {
  app._pvp = app._pvp || {};
  const opponent = app._pvp.opponent;
  const battleLog = app._pvp.battleLog || [];
  const battleResult = app._pvp.battleResult;
  const heroes = getHeroes(state);

  let opponentHtml = '';
  if (opponent) {
    const defHeroNames = (opponent.team || []).map(h => {
      if (typeof h === 'string') return h;
      return h.name || h.id || '';
    }).filter(Boolean).join('、') || '未知';

    let powerHtml = '';
    if (opponent.power >= 2000) powerHtml = '<span class="power-high">' + fmt(opponent.power) + '</span>';
    else if (opponent.power >= 800) powerHtml = '<span class="power-mid">' + fmt(opponent.power) + '</span>';
    else powerHtml = '<span class="power-low">' + fmt(opponent.power) + '</span>';

    opponentHtml = `<div class="pvp-opponent-card">
      <div class="pvp-opponent-header">
        <strong style="font-size:16px">${opponent.name || opponent.playerId || '对手'}</strong>
        <span>战力 ${powerHtml}</span>
      </div>
      <p style="color:#ccc;font-size:13px;margin:8px 0">防守阵容：${defHeroNames}</p>
      <button class="primary-action" type="button" data-action="start-pvp-battle" style="margin-top:8px">⚔️ 挑战</button>
    </div>`;
  }

  let resultHtml = '';
  if (battleResult) {
    const isWin = battleResult.winner === 'attacker' || battleResult.victory;
    const emoji = isWin ? '🏆' : '💔';
    const text = isWin ? '大获全胜！' : '战败…';
    const theme = isWin ? 'victory' : 'defeat';
    const rewards = battleResult.rewards || {};
    resultHtml = `<div class="pvp-result pvp-${theme}">
      <p style="font-size:24px;text-align:center;margin:8px 0">${emoji}</p>
      <p style="font-size:18px;text-align:center;font-weight:700;color:${isWin ? '#4ade80' : '#f87171'}">${text}</p>
      ${rewards.silver ? `<p style="text-align:center;color:#fbbf24">+${fmt(rewards.silver)} 银两</p>` : ''}
      ${rewards.prestige ? `<p style="text-align:center;color:#a78bfa">+${rewards.prestige} 威望</p>` : ''}
      ${rewards.heroSoul ? `<p style="text-align:center;color:#60a5fa">+${rewards.heroSoul} 将魂</p>` : ''}
    </div>`;
  }

  const logHtml = battleLog.length
    ? `<div class="battle-log terminal-log" role="log" style="max-height:200px;overflow-y:auto;margin-top:8px">${battleLog.map(l => `<p class="${l.includes('【暴击】') ? 'crit-line' : ''}">${l}</p>`).join("")}</div>`
    : '';

  // 我的进攻阵容预览
  const attackPreview = heroes.slice(0, 4).map(h => `${h.name} Lv.${h.level}`).join('、');

  return `<div class="pvp-match-panel">
    <p style="color:#888;font-size:13px;padding:8px 12px 0">进攻阵容：${attackPreview || '暂无好汉'}</p>
    <div style="padding:12px;display:flex;gap:8px">
      <button class="primary-action" type="button" data-action="find-match" style="flex:1">🔍 寻找对手</button>
    </div>
    ${opponentHtml}
    ${resultHtml}
    ${logHtml}
  </div>`;
}

// ========== 局部更新函数 ==========
export function updatePvpPanel(app) {
  const panel = app.root.querySelector(".pvp-panel");
  if (!panel) return;
  const contentEl = panel.querySelector(".pvp-content");
  const subTab = app._pvptab || "defense";
  if (contentEl) {
    contentEl.innerHTML = subTab === "defense"
      ? renderDefenseTab(app.state, app)
      : renderMatchTab(app.state, app);
  }
  // 更新 tab 高亮
  panel.querySelectorAll(".pvp-tab").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.pvptab === subTab);
  });
  // 更新按钮禁用态
  const saveBtn = panel.querySelector("[data-action='save-defense']");
  if (saveBtn) {
    const selected = app._pvp?.defenseSelected || [];
    saveBtn.disabled = selected.length !== 4;
  }
}

// ========== 事件处理 ==========
export async function handleSaveDefense(app) {
  const selected = app._pvp?.defenseSelected || [];
  if (selected.length !== 4) {
    showToast(app, "请选择 4 个好汉组成防守阵容");
    return;
  }
  try {
    const result = await setDefense(selected);
    app._pvp.currentDefense = {
      team: selected,
      power: getHeroes(app.state).filter(h => selected.includes(h.id)).reduce((s, h) => s + (h.power || 0), 0),
    };
    showToast(app, "防守阵容已保存！");
    updatePvpPanel(app);
  } catch (e) {
    showToast(app, "保存失败：" + (e.message || "网络错误"));
  }
}

export async function handleFindMatch(app) {
  try {
    const result = await findMatch();
    if (result && result.opponents && result.opponents.length) {
      // 取第一个对手
      const opp = result.opponents[0];
      app._pvp.opponent = {
        playerId: opp.playerId || opp.id,
        name: opp.name || "无名好汉",
        power: opp.power || 0,
        team: opp.team || [],
      };
      app._pvp.battleLog = [];
      app._pvp.battleResult = null;
      showToast(app, `找到对手：${app._pvp.opponent.name}`);
    } else if (result && result.opponent) {
      // 单个对手
      app._pvp.opponent = {
        playerId: result.opponent.playerId || result.opponent.id,
        name: result.opponent.name || "无名好汉",
        power: result.opponent.power || 0,
        team: result.opponent.team || [],
      };
      app._pvp.battleLog = [];
      app._pvp.battleResult = null;
      showToast(app, `找到对手：${app._pvp.opponent.name}`);
    } else {
      showToast(app, "暂无可用对手，请稍后再试");
    }
    updatePvpPanel(app);
  } catch (e) {
    showToast(app, "匹配失败：" + (e.message || "网络错误"));
  }
}

export async function handleStartPvpBattle(app) {
  const opponent = app._pvp?.opponent;
  if (!opponent) {
    showToast(app, "请先寻找对手");
    return;
  }
  const heroes = getHeroes(app.state);
  const attacker = heroes.slice(0, 4).map(h => ({
    id: h.id, name: h.name, hp: h.hp, atk: h.atk, def: h.def || 0, speed: h.speed || 10, level: h.level, role: h.role,
  }));
  try {
    const result = await startBattle(attacker, opponent.playerId);
    const logs = result.logs || [];
    const isWin = result.winner === 'attacker';
    app._pvp.battleLog = logs;
    app._pvp.battleResult = {
      winner: result.winner,
      victory: isWin,
      rewards: result.rewards || {},
    };
    // 发放奖励
    if (result.rewards) {
      let next = addRewards(app.state, result.rewards);
      app.state = next;
      saveToLocal(app.state);
    }
    if (isWin) {
      showToast(app, "战斗胜利！");
    } else {
      showToast(app, "战斗失败…再试一次吧");
    }
    updatePvpPanel(app);
  } catch (e) {
    showToast(app, "对战失败：" + (e.message || "网络错误"));
  }
}

export async function handleRefreshDefense(app) {
  try {
    const result = await getDefense();
    if (result && result.team) {
      app._pvp.currentDefense = {
        team: result.team,
        power: result.power || 0,
      };
      app._pvp.defenseSelected = [...result.team];
      showToast(app, "防守阵容已刷新");
    } else {
      app._pvp.currentDefense = null;
      showToast(app, "暂无防守阵容");
    }
    updatePvpPanel(app);
  } catch (e) {
    showToast(app, "刷新失败：" + (e.message || "网络错误"));
  }
}
