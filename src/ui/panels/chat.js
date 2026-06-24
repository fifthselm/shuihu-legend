import { apiChatWorld, apiChatSendWorld, apiChatGuild, apiChatSendGuild, getCachedWorld, getCachedGuild, MSG_MAX_LEN } from "../../systems/chat.js";

function buildNoticeHtml(notice) {
  if (!notice) return "";
  const tone = notice.type === "error" ? "#ef4444" : "#fbbf24";
  const textTone = notice.type === "error" ? "#fca5a5" : "#fcd34d";
  const actions = [];
  if (notice.canRetry) {
    actions.push(`<button class="text-button" type="button" data-action="chat-retry-send" style="padding:6px 12px;background:#1f2937;color:#f8fafc">重试发送</button>`);
  }
  if (notice.canRefresh) {
    actions.push(`<button class="text-button" type="button" data-action="chat-refresh-channel" style="padding:6px 12px">刷新频道</button>`);
  }

  return `<div class="summary-card" style="margin:8px 12px 0;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${textTone};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.5">${notice.message}</div>
    ${actions.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${actions.join("")}</div>` : ""}
  </div>`;
}

function renderMessages(messages = []) {
  if (!messages.length) {
    return `<div class="chat-empty">
      <span style="font-size:28px;display:block;margin-bottom:6px">...</span>
      <p style="color:#666;font-size:13px">暂无消息，来发第一条吧</p>
    </div>`;
  }

  return messages.map((m) => {
    const timeStr = m.time ? new Date(m.time).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
    return `<div class="chat-msg">
      <span class="chat-msg-name">${escapeHtml(m.playerName || "梁山好汉")}</span>
      <span class="chat-msg-text">${escapeHtml(m.msg || "")}</span>
      <span class="chat-msg-time">${timeStr}</span>
    </div>`;
  }).join("");
}

function getChannelHint(channel, guildName, notice) {
  if (notice?.source === "cache") {
    return channel === "world" ? "世界频道 · 当前显示本地缓存" : guildName ? `${guildName} · 当前显示本地缓存` : "请先加入公会";
  }
  return channel === "world" ? "世界频道 · 所有玩家可见" : guildName ? `${guildName} · 公会频道` : "请先加入公会";
}

export function renderChat(state, app) {
  const channel = app._chatChannel || "world";
  const guildName = state.guild?.name || "";
  const cachedMessages = channel === "world" ? getCachedWorld() : getCachedGuild(guildName);
  const inputVal = app._chatInput || "";
  const notice = app._chatNotice || null;

  const worldActive = channel === "world" ? "is-active" : "";
  const guildActive = channel === "guild" ? "is-active" : "";
  const channelHint = getChannelHint(channel, guildName, notice);

  return `<section class="panel chat-panel" style="display:flex;flex-direction:column;height:100%">
    <div class="panel-heading">
      <h2>聊天</h2>
    </div>
    <div class="chat-channel-tabs" style="display:flex;gap:4px;padding:4px 12px;border-bottom:1px solid var(--border,#333)">
      <button class="chat-channel-btn ${worldActive}" type="button" data-action="chat-channel" data-channel="world" style="flex:1;padding:6px 0;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;background:${worldActive ? "rgba(251,191,36,.15)" : "transparent"};color:${worldActive ? "#fbbf24" : "#888"};border:1px solid ${worldActive ? "#fbbf24" : "transparent"}">世界</button>
      <button class="chat-channel-btn ${guildActive}" type="button" data-action="chat-channel" data-channel="guild" style="flex:1;padding:6px 0;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;background:${guildActive ? "rgba(251,191,36,.15)" : "transparent"};color:${guildActive ? "#fbbf24" : "#888"};border:1px solid ${guildActive ? "#fbbf24" : "transparent"}">公会</button>
    </div>
    <div class="chat-hint" style="padding:4px 12px;font-size:10px;color:#666">${channelHint}</div>
    ${buildNoticeHtml(notice)}
    <div class="chat-msg-list" id="chat-msg-list" style="flex:1;overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px">${renderMessages(cachedMessages)}</div>
    <div class="chat-input-bar" style="display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--border,#333)">
      <input type="text" class="chat-input" id="chat-input" placeholder="输入消息...（限${MSG_MAX_LEN}字）" maxlength="${MSG_MAX_LEN}" value="${escapeHtml(inputVal)}" style="flex:1;padding:6px 10px;border:1px solid #444;border-radius:6px;background:#1a1a2e;color:#e2e8f0;font-size:13px;outline:none" />
      <button class="chat-send-btn" type="button" data-action="chat-send" style="padding:6px 16px;border:none;border-radius:6px;background:#fbbf24;color:#000;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap">发送</button>
    </div>
  </section>`;
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function refreshChannel(app, { silent = false } = {}) {
  const channel = app._chatChannel || "world";
  const guildName = app.state.guild?.name || "";

  try {
    if (channel === "world") {
      await apiChatWorld();
    } else {
      if (!guildName) {
        app._chatNotice = {
          type: "error",
          title: "无法加载",
          message: "当前还没有加入公会，公会频道不可用。",
          canRetry: false,
          canRefresh: false,
        };
        app.render();
        return;
      }
      await apiChatGuild(guildName);
    }
    app._chatNotice = null;
    if (!silent) app.render();
  } catch (error) {
    const hasCache = channel === "world" ? getCachedWorld().length > 0 : getCachedGuild(guildName).length > 0;
    app._chatNotice = {
      type: "warning",
      title: hasCache ? "刷新失败，已回退缓存" : "频道加载失败",
      message: hasCache ? `当前展示最近一次缓存消息。${error.message || "请稍后重试。"}` : (error.message || "请稍后重试。"),
      canRetry: false,
      canRefresh: true,
      source: hasCache ? "cache" : "error",
    };
    if (!silent) app.render();
  }
}

export function handleChatChannel(app, channel) {
  app._chatChannel = channel;
  app._chatNotice = null;
  refreshChannel(app);
}

export async function handleChatSend(app) {
  const input = app.root.querySelector("#chat-input");
  const msg = input ? input.value.trim() : (app._chatInput || "").trim();
  if (!msg) return;

  const channel = app._chatChannel || "world";
  const guildName = app.state.guild?.name || "";

  try {
    if (channel === "world") {
      await apiChatSendWorld(msg);
    } else {
      if (!guildName) {
        app._chatNotice = {
          type: "error",
          title: "无法发送",
          message: "当前还没有加入公会，公会频道不可用。",
          canRetry: false,
          canRefresh: false,
        };
        app.render();
        return;
      }
      await apiChatSendGuild(guildName, msg);
    }
    app._chatInput = "";
    app._chatRetryPayload = null;
    app._chatNotice = null;
  } catch (error) {
    app._chatInput = msg;
    app._chatRetryPayload = {
      msg,
      channel,
      guildName,
    };
    app._chatNotice = {
      type: "error",
      title: "发送失败",
      message: `消息已保留在输入框中。${error.message || "请稍后重试。"}`,
      canRetry: true,
      canRefresh: true,
    };
  }

  app.render();
  setTimeout(() => {
    const list = app.root.querySelector("#chat-msg-list");
    if (list) list.scrollTop = list.scrollHeight;
  }, 50);
}

export async function retryChatSend(app) {
  const payload = app._chatRetryPayload;
  if (!payload?.msg) return;
  app._chatChannel = payload.channel || "world";
  app._chatInput = payload.msg;
  await handleChatSend(app);
}

export function refreshChatChannel(app) {
  refreshChannel(app);
}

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
      const list = app.root.querySelector("#chat-msg-list");
      if (list) list.scrollTop = list.scrollHeight;
    }
  }, 100);
}
