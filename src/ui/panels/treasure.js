import {
  openChest,
  continueChest,
  stopChest,
  getFreeCount,
  getCostSilver,
  getHistory,
  getQualityName,
  getQualityColor,
} from "../../systems/treasure.js";
import { showToast, fmt } from "../components.js";

function renderTreasureNotice(app) {
  const notice = app?._treasureNotice;
  if (!notice) return "";
  const tone = notice.type === "error" ? "#f87171" : notice.type === "warning" ? "#fbbf24" : "#4ade80";
  return `<div class="summary-card" style="margin-bottom:12px;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app?._treasureRetry ? `<button class="text-button" type="button" data-action="treasure-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-tab="treasure" style="padding:6px 12px">留在宝箱页</button>
    </div>
  </div>`;
}

export function renderTreasure(state, app) {
  const session = app._chestSession;
  const freeCount = getFreeCount();
  const cost = getCostSilver();

  if (session && session.active) {
    return renderChestActive(session, app);
  }

  const history = getHistory();
  const historyHtml = history.length > 0 ? renderHistory(history) : "";

  return `<section class="panel" style="padding:12px">
    <div class="panel-heading"><h2>🎁 水浒宝箱</h2></div>
    ${renderTreasureNotice(app)}
    <article class="summary-card" style="margin-bottom:12px;text-align:center">
      <div style="font-size:64px;line-height:1;margin-bottom:8px">🎁</div>
      <p style="color:#fbbf24;font-size:18px;font-weight:700;margin:4px 0">梁山宝箱</p>
      <p style="color:#888;font-size:12px;margin:4px 0">每层品质递增，继续深入可能获得更好的装备。</p>
      <div class="resource-pill" style="display:inline-block;margin:4px 8px">
        <span>消耗</span><strong style="color:#fbbf24">💰 ${fmt(cost)} 银两</strong>
      </div>
      <div class="resource-pill" style="display:inline-block;margin:4px 8px">
        <span>今日免费</span><strong style="color:${freeCount > 0 ? "#4ade80" : "#888"}">${freeCount}/1</strong>
      </div>
      <div style="margin-top:12px">
        <button class="primary-action" type="button" data-action="treasure-open" style="padding:10px 32px;font-size:15px">
          ${freeCount > 0 ? "🎁 免费开启" : `💰 开启宝箱（${fmt(cost)}银两）`}
        </button>
      </div>
    </article>
    ${renderRateInfo()}
    ${historyHtml}
  </section>`;
}

function renderChestActive(session, app) {
  const { currentLayer, currentLayerName, currentItem, rewards, canContinue, lost } = session;

  if (lost) {
    return `<section class="panel" style="padding:12px">
      <div class="panel-heading"><h2>🎁 水浒宝箱 | 隐藏宝箱</h2></div>
      ${renderTreasureNotice(app)}
      <article class="summary-card" style="margin-bottom:12px;text-align:center;border:2px solid #ef4444;background:linear-gradient(135deg,#2d1a1a,#1a0a0a)">
        <div style="font-size:48px;margin-bottom:8px">💥</div>
        <h3 style="color:#ef4444;margin:8px 0">宝箱陷阱</h3>
        <p style="color:#f87171;font-size:14px;margin:8px 0;line-height:1.6">
          贪心的代价是之前拿到的奖励全部清空。
        </p>
        <p style="color:#888;font-size:11px;margin:4px 0">你失去了 ${session.lostRewards?.length || 0} 件装备</p>
        <div style="margin-top:16px">
          <button class="text-button" type="button" data-action="treasure-close" style="background:#ef4444;color:#fff;padding:8px 24px">接受结果</button>
        </div>
      </article>
    </section>`;
  }

  const qualityColor = getQualityColor(currentItem.quality);
  const qualityName = getQualityName(currentItem.quality);
  const layers = [
    { key: "outer", label: "外层", opened: true },
    { key: "middle", label: "中层", opened: ["outer", "middle", "inner", "hidden"].includes(currentLayer) && currentLayer !== "outer" },
    { key: "inner", label: "内层", opened: ["inner", "hidden"].includes(currentLayer) },
    { key: "hidden", label: "隐藏", opened: currentLayer === "hidden", hidden: true },
  ];

  const progressBar = `<div style="display:flex;gap:4px;margin-bottom:12px">
    ${layers.map((layer) => `<div style="flex:1;text-align:center;padding:6px 2px;border-radius:6px;font-size:11px;background:${layer.opened ? (layer.hidden ? "rgba(239,68,68,.2)" : "rgba(251,191,36,.15)") : "rgba(255,255,255,.05)"};border:1px solid ${layer.opened ? (layer.hidden ? "#ef4444" : "#fbbf24") : "#333"};color:${layer.opened ? (layer.hidden ? "#ef4444" : "#fbbf24") : "#555"}">
      ${layer.opened ? "✓" : "🔒"} ${layer.label}
    </div>`).join("")}
  </div>`;

  const rewardList = `<div style="margin-bottom:12px">
    <p style="color:#888;font-size:11px;margin:4px 0">已获得奖励：</p>
    <div style="display:flex;flex-wrap:wrap;gap:4px">
      ${rewards.map((reward) => {
        const rewardColor = getQualityColor(reward.quality);
        return `<span style="display:inline-block;padding:2px 8px;border-radius:4px;border:1px solid ${rewardColor};color:${rewardColor};font-size:11px">${reward.name}</span>`;
      }).join("")}
    </div>
  </div>`;

  const hiddenWarning = canContinue && layerAfter(currentLayer) === "hidden"
    ? `<div style="background:rgba(239,68,68,.1);border:2px solid #ef4444;border-radius:8px;padding:10px;margin-bottom:12px;text-align:center">
        <p style="color:#ef4444;font-size:13px;font-weight:700;margin:0">⚠️ 下一层是隐藏宝箱</p>
        <p style="color:#f87171;font-size:11px;margin:4px 0 0">有机会直接失去全部奖励。</p>
      </div>`
    : "";

  const itemDetail = `<article class="summary-card" style="margin-bottom:12px;border-left:4px solid ${qualityColor}">
    <div class="name-line">
      <strong style="color:${qualityColor}">${qualityName}装备</strong>
      <span style="color:#888;font-size:11px">${currentLayerName}</span>
    </div>
    <div style="display:flex;align-items:center;gap:12px;margin-top:8px">
      <span style="font-size:40px">${getItemIcon(currentItem.quality)}</span>
      <div style="flex:1">
        <p style="font-size:16px;font-weight:700;color:#eee;margin:0">${currentItem.name}</p>
        <p style="font-size:13px;color:${qualityColor};margin:4px 0">${currentItem.stat}</p>
        <p style="font-size:11px;color:#666;margin:0">${currentItem.type || "装备"} | Lv.${currentItem.level}</p>
      </div>
    </div>
  </article>`;

  return `<section class="panel" style="padding:12px">
    <div class="panel-heading"><h2>🎁 水浒宝箱 | ${currentLayerName}</h2></div>
    ${renderTreasureNotice(app)}
    ${progressBar}
    ${rewardList}
    ${itemDetail}
    ${hiddenWarning}
    <div style="display:flex;gap:8px">
      ${canContinue ? `<button class="text-button" type="button" data-action="treasure-continue" style="flex:1;background:#fbbf24;color:#000;padding:10px;font-size:14px;font-weight:700">继续开下一层</button>` : ""}
      <button class="text-button" type="button" data-action="treasure-stop" style="flex:1;background:#4ade80;color:#000;padding:10px;font-size:14px;font-weight:700">拿走奖励</button>
    </div>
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
        <p style="color:#888;margin:2px 0 0">传说40% / 神话5% / 空箱55%</p>
      </div>
    </div>
  </article>`;
}

function renderHistory(history) {
  const items = history.slice(0, 3);
  return `<article class="summary-card" style="margin-bottom:12px">
    <p style="color:#fbbf24;font-size:13px;font-weight:700;margin:0 0 6px">🕒 最近开箱记录</p>
    ${items.map((item, index) => {
      if (item.result === "lost_all") {
        return `<div style="padding:6px 0;border-bottom:${index < items.length - 1 ? "1px solid #222" : "none"}">
          <span style="color:#ef4444;font-size:11px">✗ ${item.date}</span>
          <span style="color:#888;font-size:11px;margin-left:8px">隐藏层失去全部奖励（${item.rewards?.length || 0}件）</span>
        </div>`;
      }
      return `<div style="padding:6px 0;border-bottom:${index < items.length - 1 ? "1px solid #222" : "none"}">
        <span style="color:#4ade80;font-size:11px">✓ ${item.date}</span>
        <span style="color:#888;font-size:11px;margin-left:8px">停在${layerLabel(item.layers)} | ${item.rewards?.map((reward) => reward.name).join("、") || "无"}</span>
      </div>`;
    }).join("")}
  </article>`;
}

function layerLabel(layer) {
  return { outer: "外层", middle: "中层", inner: "内层", hidden: "隐藏" }[layer] || layer;
}

function layerAfter(currentLayer) {
  if (currentLayer === "outer") return "middle";
  if (currentLayer === "middle") return "inner";
  if (currentLayer === "inner") return "hidden";
  return null;
}

function getItemIcon(quality) {
  return { common: "🗡️", good: "⚔️", rare: "🔮", epic: "💎", legend: "👑", mythic: "✨" }[quality] || "🗡️";
}

export function handleTreasureOpen(app) {
  const state = app.state;
  const freeCount = getFreeCount();
  const cost = getCostSilver();

  if (freeCount <= 0 && state.resources.silver < cost) {
    app._treasureNotice = {
      type: "warning",
      title: "暂时无法开启宝箱",
      message: `银两不足，开启宝箱需要 ${fmt(cost)} 银两。`,
    };
    app._treasureRetry = { action: "open" };
    showToast(app, "银两不足");
    app.render();
    return;
  }

  const result = openChest(state);
  if (!result.success) {
    app._treasureNotice = {
      type: "warning",
      title: "宝箱开启失败",
      message: result.error || "请稍后重试。",
    };
    app._treasureRetry = { action: "open" };
    showToast(app, result.error || "开启失败");
    app.render();
    return;
  }

  app._treasureNotice = {
    type: "success",
    title: result.freeUsed ? "免费宝箱已开启" : "宝箱已开启",
    message: result.freeUsed ? "今日免费次数已使用，已进入外层宝箱。" : `已消耗 ${fmt(cost)} 银两，进入外层宝箱。`,
  };
  app._treasureRetry = null;
  if (result.freeUsed) showToast(app, "免费开启外层宝箱");
  else showToast(app, `消耗 ${fmt(cost)} 银两，开启宝箱`);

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
    app._treasureNotice = {
      type: "warning",
      title: "暂时无法继续开箱",
      message: result.error || "当前无法继续深入。",
    };
    app._treasureRetry = { action: "continue" };
    showToast(app, result.error || "无法继续");
    app.render();
    return;
  }

  if (result.lost) {
    app._treasureNotice = {
      type: "error",
      title: "触发隐藏陷阱",
      message: "隐藏宝箱是空箱，之前拿到的奖励全部失去了。",
    };
    app._treasureRetry = null;
    showToast(app, "隐藏宝箱翻车，奖励清空");
    app._chestSession = {
      active: true,
      lost: true,
      lostRewards: result.lostRewards,
    };
    app.render();
    return;
  }

  app._treasureNotice = {
    type: "success",
    title: `${result.layerName}已开启`,
    message: `获得 ${result.item.name}，可以继续冒险，也可以现在收手。`,
  };
  app._treasureRetry = null;
  showToast(app, `获得 ${result.item.name}`);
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
    app._treasureNotice = {
      type: "success",
      title: "宝箱奖励已收下",
      message: `已带走 ${rewards.length} 件奖励，可去背包或装备页查看。`,
    };
    app._treasureRetry = null;
    showToast(app, `获得 ${rewards.length} 件奖励`);
    app.addBattleLog(`宝箱获得：${rewards.map((reward) => reward.name).join("、")}`);
  } else {
    app._treasureNotice = {
      type: "warning",
      title: "当前没有可带走的奖励",
      message: "这次开箱已经失去全部奖励，返回后可以重新开始。",
    };
    app._treasureRetry = { action: "open" };
  }

  app._chestSession = null;
  app.render();
}

export function handleTreasureClose(app) {
  app._chestSession = null;
  app.render();
}
