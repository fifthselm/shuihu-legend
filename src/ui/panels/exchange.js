// 水浒好汉传 V1.7.0 — 碎片交换面板
import {
  generateNPCExchange,
  acceptExchange,
  rejectExchange,
  getDailyRemaining,
  getExchangeHistory,
  getHeroName,
} from "../../systems/exchange.js";
import { fmt } from "../components.js";

export function renderExchange(state, app) {
  const remaining = getDailyRemaining(state);
  const history = getExchangeHistory(state);
  const currentOffer = state.exchangePendingOffer || null;
  const fragments = state.fragments || {};

  // 碎片背包卡片
  const fragEntries = Object.entries(fragments).sort((a, b) => b[1] - a[1]);
  const fragList = fragEntries.length === 0
    ? `<p style="color:#666;text-align:center;padding:16px">暂无可交换碎片，推图可获得好汉碎片</p>`
    : `<div class="card-list" style="max-height:180px;overflow-y:auto">${fragEntries.map(([heroId, count]) => `
      <article class="equip-card" style="flex-direction:row;align-items:center;justify-content:space-between;padding:6px 12px">
        <span class="name-line"><strong>${getHeroName(heroId)}</strong></span>
        <span style="color:#fbbf24;font-size:14px">x${count}</span>
      </article>`).join("")}</div>`;

  // NPC交换请求卡片
  let offerCard = "";
  if (currentOffer) {
    offerCard = renderExchangeOffer(currentOffer, remaining);
  }

  // 交换记录
  const historyList = history.length === 0
    ? `<p style="color:#666;text-align:center;padding:12px">暂无交换记录</p>`
    : `<div class="card-list">${[...history].reverse().slice(0, 10).map(rec => `
      <article class="equip-card" style="flex-direction:column;align-items:flex-start;padding:8px 12px">
        <div class="name-line">
          <strong>${rec.npcName}</strong>
          <span style="color:${rec.accepted ? '#4ade80' : '#ef4444'}">${rec.accepted ? '达成' : '拒绝'}</span>
        </div>
        <p style="color:#999;font-size:11px;margin:2px 0">
          给出: ${getHeroName(rec.give.heroId)} x${rec.give.count} → 
          获得: ${getHeroName(rec.receive.heroId)} x${rec.receive.count}
        </p>
      </article>`).join("")}</div>`;

  return `<section class="panel">
    <div class="panel-heading"><h2>🔄 碎片交换</h2></div>
    
    <!-- 每日次数 -->
    <article class="summary-card" style="margin-bottom:12px">
      <div class="name-line">
        <strong>今日剩余交换次数</strong>
        <span style="color:#fbbf24;font-size:18px">${remaining}/3</span>
      </div>
    </article>

    <!-- NPC交换请求 -->
    ${offerCard}

    <!-- 打探江湖消息按钮 -->
    <div style="text-align:center;margin:12px 0">
      <button class="text-button" type="button" data-action="generate-exchange" 
        style="background:#d4a574;color:#000;padding:10px 32px"
        ${remaining <= 0 ? 'disabled style="background:#555;color:#888;cursor:not-allowed" title="今日交换次数已用完"' : ''}>
        🔍 打探江湖消息
      </button>
      ${remaining <= 0 ? '<p style="color:#666;font-size:11px;margin-top:4px">今日交换次数已用完，明日再来</p>' : ''}
    </div>

    <!-- 碎片背包 -->
    <div class="panel-heading"><h2>🎒 碎片背包</h2></div>
    ${fragList}

    <!-- 交换记录（可折叠） -->
    <details class="exchange-history-details" style="margin-top:16px;border:1px solid #374151;border-radius:6px;background:#1a1a2e">
      <summary style="padding:10px 12px;cursor:pointer;font-weight:600;color:#fbbf24;font-size:14px;display:flex;align-items:center;gap:6px">
        <span>📋 交换记录</span>
        <span style="color:#666;font-size:11px;font-weight:400">（最近${history.length}条）</span>
      </summary>
      <div style="padding:0 12px 8px">${historyList}</div>
    </details>
  </section>`;
}

function renderExchangeOffer(offer, remaining) {
  if (remaining <= 0) return "";

  return `<article class="summary-card" style="margin-bottom:12px;border:2px solid #fbbf24;background:linear-gradient(135deg,#2d1f0e,#1a1a2e)">
    <div class="name-line" style="margin-bottom:8px">
      <strong style="color:#fbbf24;font-size:16px">${offer.npcName}</strong>
      <span style="color:#aaa;font-size:11px">想要与你交换碎片</span>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:16px;padding:8px 0">
      <div style="text-align:center;flex:1">
        <p style="color:#999;font-size:11px">你给出</p>
        <p style="color:#ef4444;font-size:14px"><strong>${getHeroName(offer.requestFragment)}</strong> x${offer.requestCount}</p>
        ${offer.requestCount > 0 ? `<p style="color:#666;font-size:10px">库存: x${offer.requestCount}</p>` : ''}
      </div>
      <span style="color:#fbbf24;font-size:20px">⇄</span>
      <div style="text-align:center;flex:1">
        <p style="color:#999;font-size:11px">你获得</p>
        <p style="color:#4ade80;font-size:14px"><strong>${getHeroName(offer.offerFragment)}</strong> x${offer.offerCount}</p>
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:center;margin-top:8px">
      <button class="text-button" type="button" data-action="accept-exchange" data-offer-id="${offer.id}"
        style="background:#4ade80;color:#000">✓ 接受交换</button>
      <button class="text-button" type="button" data-action="reject-exchange" data-offer-id="${offer.id}"
        style="background:#333;color:#ccc;border:1px solid #555">✗ 拒绝</button>
    </div>
  </article>`;
}
