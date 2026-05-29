// 水浒好汉传 — 梁山议事厅面板
import { fmt } from "../components.js";
import { generateCouncilEvent, resolveCouncilEvent, getCouncilHistory, COUNCIL_TEMPLATES } from "../../systems/council.js";
import { normalizeState } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

// 英雄头像字母映射
const HERO_AVATARS = {
  lin_chong: "林", lu_zhishen: "鲁", song_jiang: "宋", wu_song: "武",
  li_kui: "李", hua_rong: "花", wu_yong: "吴", lu_junyi: "卢",
  guan_sheng: "关", qin_ming: "秦", huyan_zhuo: "呼", dong_ping: "董",
  liu_tang: "刘", lei_heng: "雷", xu_ning: "徐", yang_zhi: "杨",
  suo_chao: "索", zhang_qing: "张", zhu_tong: "朱", shi_jin: "史",
  mu_hong: "穆", gongsun_sheng: "公", chai_jin: "柴", yan_qing: "燕",
  dai_zong: "戴", ruan_xiaoqi: "阮", zhang_shun: "张顺", shi_xiu: "石",
};

function heroAvatar(heroId) {
  return HERO_AVATARS[heroId] || "?";
}

export function renderCouncil(state, app) {
  // 初始化副状态
  app._councilEvent = app._councilEvent || null;
  app._councilResult = app._councilResult || null;
  app._councilShowHistory = app._councilShowHistory || false;

  // 如果有活跃事件且未选择，显示议事场景
  if (app._councilEvent && !app._councilResult) {
    return renderCouncilScene(app._councilEvent, app);
  }

  // 如果已选择，显示结果
  if (app._councilResult) {
    return renderCouncilResult(app._councilEvent, app._councilResult, state, app);
  }

  // 主面板
  return renderMainPanel(state, app);
}

function renderMainPanel(state, app) {
  const history = getCouncilHistory(state);
  const team = state.team || [];

  return `<section class="panel council-panel">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <span style="font-size:28px">🏛️</span>
      <div>
        <h3 style="color:#fbbf24;margin:0">梁山议事厅</h3>
        <p style="color:#888;font-size:12px;margin:0">聚义大厅 — 商讨山寨大事</p>
      </div>
    </div>

    <p style="color:#9ca3af;font-size:12px;margin:0 0 12px;line-height:1.5">
      梁山好汉齐聚议事厅，共商山寨大事。此处可触发军议、宴席、争执、举荐等事件，
      更有机会探寻未激活的羁绊线索。
    </p>

    <button class="council-start-btn" type="button" data-action="council-start"
      style="display:block;width:100%;padding:14px;margin-bottom:14px;background:linear-gradient(135deg,#fbbf24,#d97706);border:none;border-radius:10px;color:#1a1a2e;font-size:15px;font-weight:bold;cursor:pointer">
      ⚜️ 开始议事（随机事件）
    </button>

    ${team.length < 2 ? `<p style="color:#f59e0b;font-size:12px;text-align:center">需要至少2名好汉方可议事</p>` : ""}

    ${history.length > 0 ? renderHistorySection(state, app) : ""}
  </section>`;
}

function renderCouncilScene(eventData, app) {
  const { text, type, heroA, heroB, choices } = eventData;

  const eventColors = {
    "军议": "#ef4444", "宴席": "#f59e0b", "争执": "#8b5cf6",
    "举荐": "#10b981", "羁绊": "#ec4899",
  };
  const color = eventColors[type] || "#fbbf24";

  return `<section class="panel council-panel">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <span style="font-size:22px">🏛️</span>
      <span style="background:${color};color:#fff;padding:2px 10px;border-radius:10px;font-size:11px;font-weight:bold">${type}</span>
    </div>

    <!-- 对话气泡 -->
    <div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:16px">
      ${heroA ? `<div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#fbbf24,#d97706);display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:bold;color:#1a1a2e;flex-shrink:0">${heroAvatar(heroA)}</div>` : ""}
      <div style="flex:1;background:linear-gradient(135deg,rgba(255,255,255,.06),rgba(255,255,255,.02));border:1px solid var(--border);border-radius:12px;padding:12px 14px;position:relative;font-size:13px;color:#e2e8f0;line-height:1.6">
        ${text}
      </div>
      ${heroB ? `<div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#8b5cf6,#6d28d9);display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:bold;color:#e2e8f0;flex-shrink:0">${heroAvatar(heroB)}</div>` : ""}
    </div>

    <!-- 选项按钮 -->
    <div style="display:flex;flex-direction:column;gap:8px">
      <p style="color:#888;font-size:11px;margin:0">—— 寨主定夺 ——</p>
      ${(choices || []).map((c, i) => {
        const choiceStyles = [
          "background:rgba(59,130,246,.12);border-color:#3b82f6;color:#60a5fa;",
          "background:rgba(245,158,11,.12);border-color:#f59e0b;color:#fbbf24;",
          "background:rgba(16,185,129,.12);border-color:#10b981;color:#34d399;",
        ];
        return `<button class="council-choice" type="button" data-action="council-choose"
          data-event-id="${type}" data-choice-id="${c.id}"
          style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;${choiceStyles[i % 3]}"
          onmouseover="this.style.filter='brightness(1.3)'" onmouseout="this.style.filter='brightness(1)'">
          ${c.label}
        </button>`;
      }).join("")}
    </div>
  </section>`;
}

function renderCouncilResult(eventData, result, state, app) {
  const changes = result.changes || [];

  return `<section class="panel council-panel">
    <div style="text-align:center;padding:20px 0">
      <div style="font-size:36px;margin-bottom:8px">✅</div>
      <h4 style="color:#fbbf24;margin:0 0 4px">寨主圣明！</h4>
      <p style="color:#e2e8f0;font-size:14px;margin:0 0 16px">${result.text}</p>

      ${changes.length > 0 ? `
        <div style="background:rgba(255,255,255,.05);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:16px">
          ${changes.map(c => `
            <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px">
              <span style="color:#888">${c.label}</span>
              <span style="color:#fbbf24;font-weight:bold">${c.value}</span>
            </div>`).join("")}
        </div>` : ""}

      <button class="council-continue" type="button" data-action="council-continue"
        style="padding:10px 32px;background:linear-gradient(135deg,#fbbf24,#d97706);border:none;border-radius:8px;color:#1a1a2e;font-size:14px;font-weight:bold;cursor:pointer">
        继续议事
      </button>
      <button class="council-back" type="button" data-action="council-back"
        style="display:block;width:100%;max-width:200px;margin:8px auto 0;padding:8px;background:transparent;border:1px solid var(--border);border-radius:8px;color:#888;font-size:12px;cursor:pointer">
        返回议事厅
      </button>
    </div>
  </section>`;
}

function renderHistorySection(state, app) {
  const history = getCouncilHistory(state);

  return `<div style="border-top:1px solid var(--border);padding-top:10px;margin-top:4px">
    <button class="council-history-toggle" type="button" data-action="council-toggle-history"
      style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:8px 0;background:none;border:none;color:#fbbf24;font-size:13px;cursor:pointer">
      <span>📋 议事记录（最近${history.length}次）</span>
      <span style="font-size:11px;color:#888">${app._councilShowHistory ? "收起 ▲" : "展开 ▼"}</span>
    </button>
    ${app._councilShowHistory ? renderHistoryList(history) : ""}
  </div>`;
}

function renderHistoryList(history) {
  return `<div style="margin-top:6px;display:flex;flex-direction:column;gap:6px">
    ${history.map(h => {
      const time = new Date(h.time);
      const timeStr = `${time.getMonth() + 1}/${time.getDate()} ${time.getHours()}:${String(time.getMinutes()).padStart(2, "0")}`;
      return `<div style="background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:11px">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span style="color:#f59e0b">[${h.eventType}]</span>
          <span style="color:#6b7280">${timeStr}</span>
        </div>
        <p style="color:#9ca3af;margin:0 0 4px;line-height:1.4">${h.text}</p>
        <div style="color:#fbbf24;font-size:10px">→ ${h.choice}</div>
        ${h.changes && h.changes.length > 0 ? `<div style="display:flex;gap:8px;margin-top:3px;flex-wrap:wrap">
          ${h.changes.map(c => `<span style="color:#888">${c.label}${c.value}</span>`).join("")}
        </div>` : ""}
      </div>`;
    }).join("")}
  </div>`;
}

// ========== 事件处理函数（供 bindEvents.js 调用） ==========

export function handleCouncilStart(app) {
  const event = generateCouncilEvent(app.state);
  if (!event) {
    app._councilEvent = null;
    app._councilResult = null;
    app.render();
    return;
  }
  app._councilEvent = event;
  app._councilResult = null;
  app.render();
}

export function handleCouncilChoose(app, btn) {
  const eventId = btn.dataset.eventId;
  const choiceId = btn.dataset.choiceId;
  const eventData = app._councilEvent;
  if (!eventData) return;

  const { newState, result } = resolveCouncilEvent(app.state, eventId, choiceId, eventData);
  app.state = normalizeState({ ...app.state, ...newState });
  app._councilResult = result;
  saveToLocal(app.state);
  app.render();
}

export function handleCouncilContinue(app) {
  // 重置事件，重新生成新事件
  app._councilEvent = null;
  app._councilResult = null;
  handleCouncilStart(app);
}

export function handleCouncilBack(app) {
  app._councilEvent = null;
  app._councilResult = null;
  app.render();
}

export function handleCouncilToggleHistory(app) {
  app._councilShowHistory = !app._councilShowHistory;
  app.render();
}
