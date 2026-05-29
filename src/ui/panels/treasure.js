// 水浒好汉传 V1.8.5 — 宝箱面板 (GDD 9.2)
import { openChest, continueChest, stopChest, getFreeCount, getCostSilver, getHistory, getQualityName, getQualityColor } from "../../systems/treasure.js";
import { showToast, fmt } from "../components.js";

export function renderTreasure(state, app) {
  const session = app._chestSession;
  const freeCount = getFreeCount();
  const cost = getCostSilver();

  if (session && session.active) {
    return renderChestActive(session, state, app);
  }

  const history = getHistory();
  const historyHtml = history.length > 0 ? renderHistory(history) : "";

  return `<section class="panel" style="padding:12px">
    <div class="panel-heading"><h2>📦 水浒宝箱</h2></div>

    <article class="summary-card" style="margin-bottom:12px;text-align:center">
      <div style="font-size:64px;line-height:1;margin-bottom:8px">📦</div>
      <p style="color:#fbbf24;font-size:18px;font-weight:700;margin:4px 0">梁山宝箱</p>
      <p style="color:#888;font-size:12px;margin:4px 0">
        每层品质递增，继续深入可能获得更好的装备！
      </p>
      <div class="resource-pill" style="display:inline-block;margin:4px 8px">
        <span>消耗</span><strong style="color:#fbbf24">💰 ${fmt(cost)} 银两</strong>
      </div>
      <div class="resource-pill" style="display:inline-block;margin:4px 8px">
        <span>今日免费</span><strong style="color:${freeCount > 0 ? '#4ade80' : '#888'}">${freeCount}/${1}</strong>
      </div>
      <div style="margin-top:12px">
        <button class="primary-action" type="button" data-action="treasure-open"
          style="padding:10px 32px;font-size:15px">
          ${freeCount > 0 ? '🎁 免费开启' : `💰 开启宝箱（${fmt(cost)}银两）`}
        </button>
      </div>
    </article>

    ${renderRateInfo()}
    ${historyHtml}
  </section>`;
}

function renderChestActive(session, state, app) {
  const { currentLayer, currentLayerName, currentItem, rewards, canContinue, lost } = session;

  // 失去全部奖励
  if (lost) {
    return `<section class="panel" style="padding:12px">
      <div class="panel-heading"><h2>📦 水浒宝箱 — 隐藏宝箱</h2></div>
      <article class="summary-card" style="margin-bottom:12px;text-align:center;border:2px solid #ef4444;background:linear-gradient(135deg,#2d1a1a,#1a0a0a)">
        <div style="font-size:48px;margin-bottom:8px">💀</div>
        <h3 style="color:#ef4444;margin:8px 0">宝箱陷阱！</h3>
        <p style="color:#f87171;font-size:14px;margin:8px 0;line-height:1.6">
          贪心的代价——<strong>隐藏宝箱内空空如也，之前获得的所有装备化为乌有！</strong>
        </p>
        <p style="color:#888;font-size:11px;margin:4px 0">你失去了 ${session.lostRewards?.length || 0} 件装备</p>
        <div style="margin-top:16px">
          <button class="text-button" type="button" data-action="treasure-close"
            style="background:#ef4444;color:#fff;padding:8px 24px">😞 吸取教训</button>
        </div>
      </article>
    </section>`;
  }

  const qc = getQualityColor(currentItem.quality);
  const qn = getQualityName(currentItem.quality);

  // 层进度指示器
  const layers = [
    { key:"outer", label:"外层", opened: true },
    { key:"middle", label:"中层", opened: ["outer","middle","inner","hidden"].indexOf(currentLayer) >= 1 },
    { key:"inner", label:"内层", opened: ["outer","middle","inner","hidden"].indexOf(currentLayer) >= 2 },
    { key:"hidden", label:"隐藏", opened: currentLayer === "hidden", hidden: true },
  ];

  const progressBar = `<div style="display:flex;gap:4px;margin-bottom:12px">
    ${layers.map(l => `<div style="flex:1;text-align:center;padding:6px 2px;border-radius:6px;font-size:11px;
      background:${l.opened ? (l.hidden ? 'rgba(239,68,68,.2)' : 'rgba(251,191,36,.15)') : 'rgba(255,255,255,.05)'};
      border:1px solid ${l.opened ? (l.hidden ? '#ef4444' : '#fbbf24') : '#333'};
      color:${l.opened ? (l.hidden ? '#ef4444' : '#fbbf24') : '#555'}">
      ${l.opened ? '✅' : '🔒'} ${l.label}
    </div>`).join("")}
  </div>`;

  // 预览奖励列表
  const rewardList = `<div style="margin-bottom:12px">
    <p style="color:#888;font-size:11px;margin:4px 0">已获得奖励：</p>
    <div style="display:flex;flex-wrap:wrap;gap:4px">
      ${rewards.map(r => {
        const rc = getQualityColor(r.quality);
        return `<span style="display:inline-block;padding:2px 8px;border-radius:4px;border:1px solid ${rc};color:${rc};font-size:11px">${r.name}</span>`;
      }).join("")}
    </div>
  </div>`;

  // 隐藏层警告
  const hiddenWarning = canContinue && layerAfter(currentLayer) === "hidden" ? `
    <div style="background:rgba(239,68,68,.1);border:2px solid #ef4444;border-radius:8px;padding:10px;margin-bottom:12px;text-align:center">
      <p style="color:#ef4444;font-size:13px;font-weight:700;margin:0">⚠️ 下一层是隐藏宝箱！</p>
      <p style="color:#f87171;font-size:11px;margin:4px 0 0">50%概率失去全部奖励！</p>
    </div>
  ` : "";

  // 物品详情
  const itemDetail = `<article class="summary-card" style="margin-bottom:12px;border-left:4px solid ${qc}">
    <div class="name-line">
      <strong style="color:${qc}">${qn}装备</strong>
      <span style="color:#888;font-size:11px">${currentLayerName}</span>
    </div>
    <div style="display:flex;align-items:center;gap:12px;margin-top:8px">
      <span style="font-size:40px">${getItemIcon(currentItem.quality)}</span>
      <div style="flex:1">
        <p style="font-size:16px;font-weight:700;color:#eee;margin:0">${currentItem.name}</p>
        <p style="font-size:13px;color:${qc};margin:4px 0">${currentItem.stat}</p>
        <p style="font-size:11px;color:#666;margin:0">${currentItem.type || '装备'} · Lv.${currentItem.level}</p>
      </div>
    </div>
  </article>`;

  // 按钮
  const buttons = `<div style="display:flex;gap:8px">
    ${canContinue ? `<button class="text-button" type="button" data-action="treasure-continue"
      style="flex:1;background:#fbbf24;color:#000;padding:10px;font-size:14px;font-weight:700">
      🔽 继续开下一层
    </button>` : ""}
    <button class="text-button" type="button" data-action="treasure-stop"
      style="flex:1;background:#4ade80;color:#000;padding:10px;font-size:14px;font-weight:700">
      ✋ 拿走奖励
    </button>
  </div>`;

  return `<section class="panel" style="padding:12px">
    <div class="panel-heading"><h2>📦 水浒宝箱 — ${currentLayerName}</h2></div>
    ${progressBar}
    ${rewardList}
    ${itemDetail}
    ${hiddenWarning}
    ${buttons}
  </section>`;
}

function renderRateInfo() {
  return `<article class="summary-card" style="margin-bottom:12px">
    <p style="color:#fbbf24;font-size:13px;font-weight:700;margin:0 0 6px">📊 各层品质概率</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px">
      <div style="background:rgba(107,114,128,.1);border-radius:6px;padding:6px 8px">
        <strong style="color:#6b7280">外层</strong>
        <p style="color:#888;margin:2px 0 0">凡品90% / 良品10%</p>
      </div>
      <div style="background:rgba(59,130,246,.1);border-radius:6px;padding:6px 8px">
        <strong style="color:#3b82f6">中层</strong>
        <p style="color:#888;margin:2px 0 0">良品70% / 精品30%</p>
      </div>
      <div style="background:rgba(168,85,247,.1);border-radius:6px;padding:6px 8px">
        <strong style="color:#a855f7">内层</strong>
        <p style="color:#888;margin:2px 0 0">精品50% / 极品35% / 传说15%</p>
      </div>
      <div style="background:rgba(239,68,68,.1);border-radius:6px;padding:6px 8px">
        <strong style="color:#ef4444">隐藏</strong>
        <p style="color:#888;margin:2px 0 0">传说40% / 神话5% / 空55%</p>
      </div>
    </div>
  </article>`;
}

function renderHistory(history) {
  const items = history.slice(0, 3);
  return `<article class="summary-card" style="margin-bottom:12px">
    <p style="color:#fbbf24;font-size:13px;font-weight:700;margin:0 0 6px">🕐 最近开箱记录</p>
    ${items.map((h, idx) => {
      if (h.result === "lost_all") {
        return `<div style="padding:6px 0;border-bottom:${idx<items.length-1?'1px solid #222':'none'}">
          <span style="color:#ef4444;font-size:11px">❌ ${h.date}</span>
          <span style="color:#888;font-size:11px;margin-left:8px">隐藏层失去全部奖励（${h.rewards?.length||0}件）</span>
        </div>`;
      }
      return `<div style="padding:6px 0;border-bottom:${idx<items.length-1?'1px solid #222':'none'}">
        <span style="color:#4ade80;font-size:11px">✅ ${h.date}</span>
        <span style="color:#888;font-size:11px;margin-left:8px">停在${layerLabel(h.layers)} · ${h.rewards?.map(r => r.name).join("、") || "无"}</span>
      </div>`;
    }).join("")}
    ${history.length === 0 ? '<p style="color:#555;font-size:11px;text-align:center;margin:8px 0">暂无记录</p>' : ""}
  </article>`;
}

function layerLabel(layer) {
  return { outer:"外层", middle:"中层", inner:"内层", hidden:"隐藏" }[layer] || layer;
}

function layerAfter(currentLayer) {
  if (currentLayer === "outer") return "middle";
  if (currentLayer === "middle") return "inner";
  if (currentLayer === "inner") return "hidden";
  return null;
}

function getItemIcon(quality) {
  return { common:"🗡️", good:"⚔️", rare:"🔮", epic:"💎", legend:"👑", mythic:"🌟" }[quality] || "🗡️";
}

// ---- action handlers (imported by bindEvents) ----
export function handleTreasureOpen(app) {
  const state = app.state;
  const freeCount = getFreeCount();
  const cost = getCostSilver();

  if (freeCount <= 0 && state.resources.silver < cost) {
    showToast(app, "银两不足！需要3000银两");
    return;
  }

  const result = openChest(state);
  if (!result.success) {
    showToast(app, result.error || "开启失败");
    return;
  }

  if (result.freeUsed) {
    showToast(app, "🎁 免费开启外层宝箱！");
  } else {
    showToast(app, `消耗 ${fmt(cost)} 银两，开启外层宝箱！`);
  }

  app.setState(result.newState);
  app._chestSession = {
    active: true,
    currentLayer: result.layer,
    currentLayerName: result.layerName,
    currentItem: result.item,
    rewards: result.rewards,
    canContinue: result.canContinue,
  };
  app.state = result.newState;
  app.render();
}

export function handleTreasureContinue(app) {
  const session = app._chestSession;
  if (!session || !session.active) return;

  const result = continueChest(app.state, session.currentLayer, session.rewards);
  if (!result.success) {
    showToast(app, result.error || "无法继续");
    return;
  }

  if (result.lost) {
    showToast(app, "💀 隐藏宝箱空空如也！所有装备化为乌有...");
    app._chestSession = {
      active: true,
      lost: true,
      lostRewards: result.lostRewards,
    };
    app.render();
    return;
  }

  showToast(app, `开启${result.layerName}，获得 ${result.item.name}！`);
  app._chestSession = {
    active: true,
    currentLayer: result.layer,
    currentLayerName: result.layerName,
    currentItem: result.item,
    rewards: result.rewards,
    canContinue: result.canContinue,
  };
  app.render();
}

export function handleTreasureStop(app) {
  const session = app._chestSession;
  if (!session || !session.active) return;

  const rewards = session.lost ? [] : (session.rewards || [session.currentItem].filter(Boolean));

  if (rewards.length > 0) {
    const newState = stopChest(app.state, rewards);
    app.setState(newState);
    showToast(app, `✅ 获得 ${rewards.length} 件装备！`);
    app.addBattleLog(`宝箱获得：${rewards.map(r => r.name).join("、")}`);
  }

  app._chestSession = null;
  app.render();
}

export function handleTreasureClose(app) {
  app._chestSession = null;
  app.render();
}
