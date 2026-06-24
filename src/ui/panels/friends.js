import { fmt, showToast, showModal, closeModal } from "../components.js";
import {
  getLocalFriends,
  saveLocalFriends,
  canGiftToday,
  markGifted,
  apiFriendSearch,
  apiFriendAdd,
  apiFriendList,
  apiFriendGift,
  apiFriendRemove,
  calcPower,
  formatOnlineStatus,
  FRIENDS_MAX,
  GIFT_STAMINA,
} from "../../systems/friends.js";

function ensureFriendsState(app) {
  app._friends = app._friends || { friendList: null, loading: false, error: null };
  if (!Array.isArray(app._friends.friendList)) {
    const cached = getLocalFriends();
    if (cached.length) {
      app._friends.friendList = cached;
    }
  }
}

function clearFriendsNotice(app) {
  app._friendsNotice = null;
  app._friendsRetry = null;
}

function setFriendsNotice(app, type, title, message, retry = null) {
  app._friendsNotice = { type, title, message, updatedAt: Date.now() };
  app._friendsRetry = retry;
}

function renderFriendsNotice(app) {
  const notice = app._friendsNotice;
  if (!notice) return "";
  const accent = notice.type === "error" ? "#f87171" : notice.type === "success" ? "#4ade80" : "#fbbf24";
  return `<div class="summary-card" style="margin:8px 12px 0;padding:10px 12px;border-left:4px solid ${accent}">
    <div style="font-size:12px;color:${accent};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._friendsRetry ? `<button class="text-button" type="button" data-action="friend-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-action="refresh-friends" style="padding:6px 12px">刷新列表</button>
    </div>
  </div>`;
}

function renderSearchBox() {
  return `<div style="padding:8px 12px;display:flex;gap:8px">
    <input id="friend-search-input" type="text" placeholder="输入好友 deviceId 搜索..."
      style="flex:1;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:13px;box-sizing:border-box" />
    <button class="primary-action" type="button" data-action="friend-search" style="white-space:nowrap">搜索</button>
  </div>`;
}

export function renderFriends(state, app) {
  ensureFriendsState(app);
  const friends = Array.isArray(app._friends.friendList) ? app._friends.friendList : [];
  const loading = !!app._friends.loading;
  const error = app._friends.error;

  if (loading) {
    return `<section class="panel">
      <div class="panel-heading"><h2>好友</h2></div>
      ${renderFriendsNotice(app)}
      <p style="padding:32px;text-align:center;color:#888">加载中...</p>
    </section>`;
  }

  if (error) {
    return `<section class="panel">
      <div class="panel-heading"><h2>好友</h2></div>
      ${renderFriendsNotice(app)}
      <p style="padding:24px;text-align:center;color:#f87171">加载失败：${error}</p>
      <div style="text-align:center;padding-bottom:16px">
        <button class="primary-action" type="button" data-action="refresh-friends">重新加载</button>
      </div>
    </section>`;
  }

  const listHtml = friends.length
    ? friends.map((friend, index) => {
        const status = formatOnlineStatus(friend);
        const statusColor = status.cls === "online" ? "#4ade80" : status.cls === "away" ? "#fbbf24" : "#94a3b8";
        const friendId = friend.friendId || friend.deviceId;
        const giftButton = canGiftToday(friendId)
          ? `<button class="text-button" type="button" data-action="friend-gift" data-friend-id="${friendId}" style="font-size:11px;padding:2px 8px;color:#4ade80">赠送体力 +${GIFT_STAMINA}</button>`
          : `<span style="font-size:11px;color:#64748b">今日已赠送</span>`;
        return `<article class="hero-card" style="margin-bottom:6px;padding:8px 12px">
          <div class="avatar" style="background:#374151;color:#fff;font-size:11px;min-width:28px;text-align:center">${index + 1}</div>
          <div class="card-body">
            <div class="name-line">
              <strong>${friend.playerName || friend.name || friendId}</strong>
              <span style="margin-left:6px;font-size:11px;color:${statusColor}">${status.text}</span>
            </div>
            <div class="stat-line" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
              <span>Lv.${friend.level || 1}</span>
              <span>战力 ${fmt(friend.power || calcPower(friend))}</span>
              ${giftButton}
              <button class="text-button" type="button" data-action="friend-remove" data-friend-id="${friendId}" style="font-size:11px;padding:2px 8px;color:#f87171">删除</button>
            </div>
          </div>
        </article>`;
      }).join("")
    : `<div style="padding:24px;text-align:center">
        <p style="color:#888;margin-bottom:12px">暂无好友</p>
        <p style="color:#666;font-size:12px">通过 deviceId 搜索并添加好友吧</p>
        <p style="color:#666;font-size:12px">好友上限：${FRIENDS_MAX}</p>
      </div>`;

  return `<section class="panel">
    <div class="panel-heading">
      <h2>好友（${friends.length}/${FRIENDS_MAX}）</h2>
      <button class="text-button" type="button" data-action="refresh-friends" style="font-size:11px">刷新</button>
    </div>
    ${renderFriendsNotice(app)}
    ${renderSearchBox()}
    <div style="padding:4px 12px">${listHtml}</div>
  </section>`;
}

function showSearchResults(app, players) {
  const body = players.map((player) => {
    const power = calcPower(player);
    return `<article class="hero-card" style="margin-bottom:6px;padding:8px 12px">
      <div class="card-body">
        <div class="name-line"><strong>${player.playerName || player.deviceId}</strong></div>
        <div class="stat-line" style="display:flex;gap:10px;flex-wrap:wrap">
          <span>Lv.${player.level || 1}</span>
          <span>战力 ${fmt(power)}</span>
        </div>
        <button class="primary-action" type="button" data-action="friend-add-inner" data-friend-id="${player.deviceId}" style="font-size:11px;padding:4px 12px;margin-top:6px">添加好友</button>
      </div>
    </article>`;
  }).join("");

  showModal(app, {
    title: "搜索结果",
    body: `<div style="padding:8px 0;max-height:300px;overflow-y:auto">${body}</div>`,
    buttons: [{ text: "关闭", class: "text-button", action: () => closeModal(app) }],
  });

  setTimeout(() => {
    const addButtons = app.root.querySelectorAll("[data-action='friend-add-inner']");
    addButtons.forEach((button) => {
      button.addEventListener("click", async () => {
        await handleFriendAdd(app, button.dataset.friendId);
        closeModal(app);
      });
    });
  }, 50);
}

export async function handleFriendSearch(app) {
  const input = document.getElementById("friend-search-input");
  if (!input) return;
  const q = input.value.trim();
  if (!q) {
    showToast(app, "请输入好友 deviceId");
    return;
  }

  showToast(app, "搜索中...");
  try {
    const result = await apiFriendSearch(q);
    const players = result.data?.players || [];
    if (!players.length) {
      setFriendsNotice(app, "warning", "没有找到玩家", `未找到 deviceId 为 ${q} 的玩家。`, { action: "search", q });
      app.render();
      return;
    }
    clearFriendsNotice(app);
    app.render();
    showSearchResults(app, players);
  } catch (error) {
    setFriendsNotice(app, "error", "好友搜索失败", error.message || "请稍后重试。", { action: "search", q });
    app.render();
    showToast(app, `搜索失败：${error.message}`);
  }
}

export async function handleFriendAdd(app, friendId) {
  try {
    await apiFriendAdd(friendId);
    await refreshFriendList(app);
    clearFriendsNotice(app);
    app.render();
    showToast(app, "好友添加成功");
  } catch (error) {
    setFriendsNotice(app, "error", "添加好友失败", error.message || "请稍后重试。", { action: "add", friendId });
    app.render();
    showToast(app, `添加失败：${error.message}`);
  }
}

export async function handleFriendGift(app, friendId) {
  if (!canGiftToday(friendId)) {
    showToast(app, "今天已经赠送过了");
    return;
  }
  try {
    await apiFriendGift(friendId);
    markGifted(friendId);
    clearFriendsNotice(app);
    app.render();
    showToast(app, `赠送成功，好友获得 +${GIFT_STAMINA} 体力`);
  } catch (error) {
    setFriendsNotice(app, "error", "赠送体力失败", error.message || "请稍后重试。", { action: "gift", friendId });
    app.render();
    showToast(app, `赠送失败：${error.message}`);
  }
}

export async function handleFriendRemove(app, friendId) {
  try {
    await apiFriendRemove(friendId);
    await refreshFriendList(app);
    clearFriendsNotice(app);
    app.render();
    showToast(app, "好友已删除");
  } catch (error) {
    setFriendsNotice(app, "error", "删除好友失败", error.message || "请稍后重试。", { action: "remove", friendId });
    app.render();
    showToast(app, `删除失败：${error.message}`);
  }
}

export async function handleRefreshFriends(app) {
  ensureFriendsState(app);
  app._friends.loading = true;
  app._friends.error = null;
  app.render();

  try {
    await refreshFriendList(app);
    clearFriendsNotice(app);
  } catch (error) {
    const cached = getLocalFriends();
    app._friends.loading = false;
    if (cached.length) {
      app._friends.friendList = cached;
      app._friends.error = null;
      setFriendsNotice(app, "warning", "好友列表刷新失败", `已回退到本地缓存。${error.message || ""}`, { action: "refresh" });
    } else {
      app._friends.error = error.message || "请稍后重试。";
      setFriendsNotice(app, "error", "好友列表刷新失败", error.message || "请稍后重试。", { action: "refresh" });
    }
  }
  app.render();
}

async function refreshFriendList(app) {
  const result = await apiFriendList();
  const list = result.data?.friends || result.data || [];
  app._friends.friendList = Array.isArray(list) ? list : [];
  if (Array.isArray(list)) {
    saveLocalFriends(list);
  }
  app._friends.loading = false;
  app._friends.error = null;
}

export async function handleRetryFriendAction(app) {
  const retry = app._friendsRetry;
  if (!retry?.action) {
    showToast(app, "当前没有可重试的好友操作");
    return;
  }
  if (retry.action === "search") {
    const input = document.getElementById("friend-search-input");
    if (input && retry.q) input.value = retry.q;
    await handleFriendSearch(app);
    return;
  }
  if (retry.action === "add") {
    await handleFriendAdd(app, retry.friendId);
    return;
  }
  if (retry.action === "gift") {
    await handleFriendGift(app, retry.friendId);
    return;
  }
  if (retry.action === "remove") {
    await handleFriendRemove(app, retry.friendId);
    return;
  }
  if (retry.action === "refresh") {
    await handleRefreshFriends(app);
  }
}
