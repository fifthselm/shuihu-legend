// 水浒好汉传 — 聚义堂声望面板
import { canPrestige, calculatePrestigeValue, getPrestigeBonus, getPrestigeShopItems, canBuyPrestigeItem, canRecallChoice } from "../../systems/prestige.js";
import { DEFAULT_STATE } from "../../systems/state.js";
import { fmt } from "../components.js";

/**
 * 渲染聚义堂面板
 * @param {object} state - 游戏状态
 * @returns {string} HTML字符串
 */
export function renderPrestigePanel(state) {
  const prestige = state.prestige || DEFAULT_STATE.prestige;
  const totalValue = prestige.totalValue || 0;
  const count = prestige.count || 0;
  const bonus = getPrestigeBonus(state);
  const canDo = canPrestige(state);
  const valueIfPrestige = canDo ? calculatePrestigeValue(state) : 0;
  const shopItems = getPrestigeShopItems();
  const canRecall = canRecallChoice(state);

  // 状态提示
  let statusHtml = "";
  if (!canDo) {
    const stage = state.progress?.highestStageCleared || 0;
    const level = state.player?.level || 1;
    if (stage < 40 || level < 30) {
      statusHtml = `<div class="prestige-locked" style="padding:10px;background:rgba(148,163,184,.08);border:1px dashed var(--border);border-radius:8px;text-align:center;margin-bottom:10px">
        <p style="color:#9ca3af;margin:0;font-size:12px">🔒 聚义尚未解锁</p>
        <p style="color:#6b7280;margin:4px 0 0;font-size:11px">需通关第4章（当前：${stage}关）且等级≥30（当前：${level}）</p>
      </div>`;
    } else if (totalValue >= 400) {
      statusHtml = `<div class="prestige-capped" style="padding:10px;background:rgba(250,204,21,.1);border:1px solid rgba(250,204,21,.25);border-radius:8px;text-align:center;margin-bottom:10px">
        <p style="color:#facc15;margin:0;font-size:12px">🏆 聚义值已达上限（400点）</p>
        <p style="color:#9ca3af;margin:4px 0 0;font-size:11px">可继续在聚义堂商店消费</p>
      </div>`;
    } else if (prestige.lastPrestigeAt) {
      statusHtml = `<div class="prestige-cooldown" style="padding:10px;background:rgba(148,163,184,.08);border:1px dashed var(--border);border-radius:8px;text-align:center;margin-bottom:10px">
        <p style="color:#9ca3af;margin:0;font-size:12px">⏳ 聚义冷却中</p>
        <p style="color:#6b7280;margin:4px 0 0;font-size:11px">需通关至第3章才能再次聚义（当前：${stage}关）</p>
      </div>`;
    }
  }

  return `<section class="panel prestige-panel" style="padding:12px;color:#e2e8f0">
    <h3 style="color:#fbbf24;margin:0 0 8px;font-size:16px;display:flex;align-items:center;gap:6px">
      <span>🏛️</span>聚义堂
      <span style="font-size:11px;color:#9ca3af;font-weight:normal">第${count||0}次聚义</span>
    </h3>

    ${statusHtml}

    <!-- 聚义值概览 -->
    <div class="prestige-overview" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px;text-align:center">
        <span style="font-size:11px;color:#9ca3af;display:block">当前聚义值</span>
        <strong style="font-size:20px;color:#fbbf24">${fmt(totalValue)}</strong>
        <span style="font-size:10px;color:#6b7280;display:block">上限400</span>
      </div>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px;text-align:center">
        <span style="font-size:11px;color:#9ca3af;display:block">聚义次数</span>
        <strong style="font-size:20px;color:#60a5fa">${count}</strong>
        <span style="font-size:10px;color:#6b7280;display:block">累计聚义</span>
      </div>
    </div>

    <!-- 加成效果 -->
    <div style="margin-bottom:10px">
      <p style="color:#9ca3af;font-size:11px;margin:0 0 4px">📊 聚义加成效果</p>
      <div style="background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px;display:flex;gap:12px;font-size:12px">
        <span>💰 银两收益 <strong style="color:#4ade80">+${bonus.silver.toFixed(1)}%</strong></span>
        <span>✨ 经验收益 <strong style="color:#60a5fa">+${bonus.exp.toFixed(1)}%</strong></span>
      </div>
    </div>

    <!-- 聚义按钮（含本次可获得信息） -->
    ${canDo ? `
    <div style="margin-bottom:12px">
      <div style="background:linear-gradient(135deg,rgba(251,191,36,.15),rgba(250,204,21,.08));border:2px solid #fbbf24;border-radius:10px;padding:12px;text-align:center">
        <p style="color:#fbbf24;margin:0;font-size:13px;font-weight:bold">🔥 可执行聚义</p>
        <p style="color:#e2e8f0;margin:6px 0;font-size:12px">本次可获得 <strong style="color:#facc15">+${valueIfPrestige}</strong> 聚义值</p>
        <button class="prestige-execute-btn" type="button" data-action="prestige-open-confirm" style="display:inline-block;padding:10px 36px;background:linear-gradient(135deg,#b45309,#d97706);color:#fff;border:2px solid #fbbf24;border-radius:8px;font-size:14px;font-weight:bold;cursor:pointer;letter-spacing:1px">
          ⚡ 聚义重置
        </button>
        <p style="color:#6b7280;margin:6px 0 0;font-size:10px">重置章节进度，保留好汉/装备/建筑/pets</p>
      </div>
    </div>` : ""}

    <!-- 聚义回溯 -->
    ${canRecall ? `
    <div style="margin-bottom:10px">
      <button type="button" data-action="prestige-recall-choice" style="width:100%;padding:8px;background:rgba(139,92,246,.15);border:1px solid rgba(139,92,246,.3);border-radius:8px;color:#c4b5fd;font-size:12px;cursor:pointer">
        ⏪ 回溯AVG选择（消耗50聚义值）
      </button>
    </div>` : ""}

    <!-- 聚义堂商店 -->
    <div>
      <p style="color:#9ca3af;font-size:11px;margin:0 0 4px">🏪 聚义堂商店</p>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${shopItems.map(item => {
          const canBuy = canBuyPrestigeItem(state, item.id);
          const purchased = prestige.shopPurchases?.[item.id] || 0;
          const isMaxed = item.maxBuy > 0 && purchased >= item.maxBuy;
          let btnHtml = "";
          if (isMaxed) {
            btnHtml = `<span style="padding:5px 12px;background:#374151;color:#6b7280;border:none;border-radius:6px;font-size:11px">已购买</span>`;
          } else if (canBuy) {
            btnHtml = `<button type="button" data-action="prestige-buy-item" data-item-id="${item.id}" style="padding:5px 12px;background:#b45309;color:#fff;border:1px solid #d97706;border-radius:6px;font-size:11px;cursor:pointer;font-weight:bold">${item.cost} 购买</button>`;
          } else {
            btnHtml = `<span style="padding:5px 12px;background:#374151;color:#6b7280;border:1px solid #4b5563;border-radius:6px;font-size:11px">${item.cost} 不足</span>`;
          }
          return `<div style="display:flex;align-items:center;justify-content:space-between;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 10px">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:18px">${item.icon}</span>
              <div>
                <strong style="font-size:12px;color:#e2e8f0;display:block">${item.name}</strong>
                <span style="font-size:10px;color:#6b7280">${item.desc}${item.maxBuy > 0 ? ' (限购' + item.maxBuy + '次)' : ''}</span>
              </div>
            </div>
            ${btnHtml}
          </div>`;
        }).join("")}
      </div>
    </div>
  </section>`;
}
