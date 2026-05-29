// 水浒好汉传 V1.5.6 — 聊天面板
import { apiChatWorld, apiChatSendWorld, apiChatGuild, apiChatSendGuild, getCachedWorld, getCachedGuild, MSG_MAX_LEN } from "../../systems/chat.js";

export function renderChat(state, app) {
  const channel = app._chatChannel || "world";
  const guildName = state.guild?.name || "";
  const cachedMessages = channel === "world" ? getCachedWorld() : getCachedGuild(guildName);
  const inputVal = app._chatInput || "";

  // 频道切换
  const worldActive = channel === "world" ? "is-active" : "";
  const guildActive = channel === "guild" ? "is-active" : "";

  // 消息列表 HTML
  let msgListHtml = "";
  if (cachedMessages.length === 0) {
    msgListHtml = `<div class="chat-empty">
      <span style="font-size:28px;display:block;margin-bottom:6px">💬</span>
      <p style="color:#666;font-size:13px">暂无消息，来发第一条吧</p>
    </div>`;
  } else {
    msgListHtml = cachedMessages.map(m => {
      const timeStr = m.time ? new Date(m.time).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
      return `<div class="chat-msg">
        <span class="chat-msg-name">${escapeHtml(m.playerName || "梁山好汉")}</span>
        <span class="chat-msg-text">${escapeHtml(m.msg || "")}</span>
        <span class="chat-msg-time">${timeStr}</span>
      </div>`;
    }).join("");
  }

  // 频道提示
  const channelHint = channel === "world" ? "世界频道 · 所有玩家可见" : guildName ? `${guildName} · 公会频道` : "请先加入公会";

  return `<section class="panel chat-panel" style="display:flex;flex-direction:column;height:100%">
    <div class="panel-heading">
      <h2>💬 聊天</h2>
    </div>
    <div class="chat-channel-tabs" style="display:flex;gap:4px;padding:4px 12px;border-bottom:1px solid var(--border,#333)">
      <button class="chat-channel-btn ${worldActive}" type="button" data-action="chat-channel" data-channel="world" style="flex:1;padding:6px 0;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;background:${worldActive ? 'rgba(251,191,36,.15)' : 'transparent'};color:${worldActive ? '#fbbf24' : '#888'};border:1px solid ${worldActive ? '#fbbf24' : 'transparent'}">🌍 世界</button>
      <button class="chat-channel-btn ${guildActive}" type="button" data-action="chat-channel" data-channel="guild" style="flex:1;padding:6px 0;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;background:${guildActive ? 'rgba(251,191,36,.15)' : 'transparent'};color:${guildActive ? '#fbbf24' : '#888'};border:1px solid ${guildActive ? '#fbbf24' : 'transparent'}">🏰 公会</button>
    </div>
    <div class="chat-hint" style="padding:4px 12px;font-size:10px;color:#666">${channelHint}</div>
    <div class="chat-msg-list" id="chat-msg-list" style="flex:1;overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px">${msgListHtml}</div>
    <div class="chat-input-bar" style="display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--border,#333)">
      <input type="text" class="chat-input" id="chat-input" placeholder="输入消息...（限${MSG_MAX_LEN}字）" maxlength="${MSG_MAX_LEN}" value="${escapeHtml(inputVal)}" style="flex:1;padding:6px 10px;border:1px solid #444;border-radius:6px;background:#1a1a2e;color:#e2e8f0;font-size:13px;outline:none" />
      <button class="chat-send-btn" type="button" data-action="chat-send" style="padding:6px 16px;border:none;border-radius:6px;background:#fbbf24;color:#000;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap">发送</button>
    </div>
  </section>`;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// === 事件处理 ===

export function handleChatChannel(app, channel) {
  app._chatChannel = channel;
  if (channel === "world") {
    apiChatWorld().then(() => app.render());
  } else {
    const guildName = app.state.guild?.name || "";
    if (guildName) {
      apiChatGuild(guildName).then(() => app.render());
    } else {
      app.render();
    }
  }
}

export async function handleChatSend(app) {
  const input = app.root.querySelector("#chat-input");
  const msg = input ? input.value.trim() : (app._chatInput || "").trim();
  if (!msg) return;

  const channel = app._chatChannel || "world";

  try {
    if (channel === "world") {
      await apiChatSendWorld(msg);
    } else {
      const guildName = app.state.guild?.name || "";
      if (!guildName) {
        app.addBattleLog("请先加入公会后才能使用公会频道。");
        return;
      }
      await apiChatSendGuild(guildName, msg);
    }
    app._chatInput = "";
  } catch (e) {
    app._chatInput = msg;
    app.addBattleLog(`发送失败：${e.message}`);
  }

  app.render();
  // 自动滚底
  setTimeout(() => {
    const list = app.root.querySelector("#chat-msg-list");
    if (list) list.scrollTop = list.scrollHeight;
  }, 50);
}

// 绑定输入框实时值
export function setupChatInputBinding(app) {
  setTimeout(() => {
    const input = app.root.querySelector("#chat-input");
    if (input) {
      input.addEventListener("input", () => {
        app._chatInput = input.value;
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleChatSend(app);
        }
      });
      input.focus();
      // 自动滚底
      const list = app.root.querySelector("#chat-msg-list");
      if (list) list.scrollTop = list.scrollHeight;
    }
  }, 100);
}
