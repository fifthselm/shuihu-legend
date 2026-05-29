// 水浒好汉传 V1.5.6 — 好友面板
import { fmt, showToast, showModal, closeModal } from "../components.js";
import {
  getLocalFriends, saveLocalFriends,
  getGiftRecords, canGiftToday, markGifted,
  apiFriendSearch, apiFriendAdd, apiFriendList, apiFriendGift,
  apiFriendRemove, apiFriendDefense,
  calcPower, formatOnlineStatus, FRIENDS_MAX, GIFT_STAMINA, getTodayKey,
} from "../../systems/friends.js";
import { addRewards } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

export function renderFriends(state, app) {
  app._friends = app._friends || { friendList: null, loading: false, error: null };

  const friends = app._friends.friendList;
  const loading = app._friends.loading;
  const error = app._friends.error;
  const friendCount = Array.isArray(friends) ? friends.length : 0;

  if (loading) {
    return `<section class="panel"><div class="panel-heading"><h2>👥 好友</h2></div>
      <p style="padding:32px;text-align:center;color:#888">加载中...</p></section>`;
  }

  if (error) {
    return `<section class="panel"><div class="panel-heading"><h2>👥 好友</h2></div>
      <p style="padding:24px;text-align:center;color:#f87171">加载失败：${error}</p>
      <div style="text-align:center;padding-bottom:16px">
        <button class="primary-action" type="button" data-action="refresh-friends">重新加载</button>
      </div></section>`;
  }

  // 搜索框 + 添加按钮
  const searchHtml = `<div style="padding:8px 12px;display:flex;gap:8px">
    <input id="friend-search-input" type="text" placeholder="输入好友 deviceId 搜索..."
      style="flex:1;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:13px;box-sizing:border-box" />
    <button class="primary-action" type="button" data-action="friend-search" style="white-space:nowrap">🔍 搜索</button>
  </div>`;

  // 好友列表为空
  if (!friends || friendCount === 0) {
    return `<section class="panel"><div class="panel-heading"><h2>👥 好友</h2></div>
      ${searchHtml}
      <div style="padding:24px;text-align:center">
        <p style="color:#888;margin-bottom:12px">暂无好友</p>
        <p style="color:#666;font-size:12px">通过 deviceId 搜索并添加好友吧</p>
        <p style="color:#666;font-size:12px">好友上限：${FRIENDS_MAX}人</p>
      </div></section>`;
  }

  // 渲染好友列表
  const friendListHtml = friends.map((f, i) => {
    const status = formatOnlineStatus(f);
    const statusColor = status.cls === "online" ? "#4ade80" : status.cls === "away" ? "#fbbf24" : "#888";
    const power = f.power || calcPower(f);
    const canGift = canGiftToday(f.friendId || f.deviceId);
    const giftBtn = canGift
      ? `<button class="text-button" type="button" data-action="friend-gift" data-friend-id="${f.friendId || f.deviceId}"
          style="color:#4ade80;font-size:11px;padding:2px 8px">🎁 赠体力+${GIFT_STAMINA}</button>`
      : `<span style="color:#666;font-size:11px">已赠送</span>`;

    return `<article class="hero-card" style="margin-bottom:6px;padding:8px 12px">
      <div class="avatar" style="background:#374151;color:#fff;font-size:11px;min-width:28px;text-align:center">${i + 1}</div>
      <div class="card-body">
        <div class="name-line">
          <strong>${f.playerName || f.name || f.friendId || f.deviceId}</strong>
          <span style="color:${statusColor};font-size:11px;margin-left:6px">${status.text}</span>
        </div>
        <div class="stat-line">
          <span>Lv.${f.level || 1}</span>
          <span style="margin-left:10px">战力 ${fmt(power)}</span>
          ${giftBtn}
          <button class="text-button" type="button" data-action="friend-remove" data-friend-id="${f.friendId || f.deviceId}"
            style="color:#f87171;font-size:11px;padding:2px 8px;margin-left:4px">删除</button>
        </div>
      </div></article>`;
  }).join("");

  return `<section class="panel">
    <div class="panel-heading">
      <h2>👥 好友（${friendCount}/${FRIENDS_MAX}）</h2>
      <button class="text-button" type="button" data-action="refresh-friends" style="font-size:11px">刷新</button>
    </div>
    ${searchHtml}
    <div style="padding:4px 12px">${friendListHtml}</div>
  </section>`;
}

// === 设备ID获取 ===
function getDeviceId() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_account_v1") || "{}").deviceId || "guest";
  } catch {
    return "guest";
  }
}

// === 事件处理函数 ===

/** 搜索好友 */
export async function handleFriendSearch(app) {
  const input = document.getElementById("friend-search-input");
  if (!input) return;
  const q = input.value.trim();
  if (!q) { showToast(app, "请输入好友 deviceId"); return; }

  showToast(app, "正在搜索...");
  try {
    const res = await apiFriendSearch(q);
    const players = res.data?.players || [];
    if (players.length === 0) {
      showToast(app, "未找到该玩家");
      return;
    }
    // 显示搜索结果弹窗
    showSearchResults(app, players);
  } catch (e) {
    showToast(app, "搜索失败：" + e.message);
  }
}

/** 显示搜索结果弹窗 */
function showSearchResults(app, players) {
  const listHtml = players.map(p => {
    const power = calcPower(p);
    return `<article class="hero-card" style="margin-bottom:6px;padding:8px 12px">
      <div class="avatar" style="background:#374151;color:#fff;font-size:11px;min-width:28px;text-align:center">?</div>
      <div class="card-body">
        <div class="name-line"><strong>${p.playerName || p.deviceId}</strong></div>
        <div class="stat-line">
          <span>Lv.${p.level || 1}</span>
          <span style="margin-left:10px">战力 ${fmt(power)}</span>
        </div>
        <button class="primary-action" type="button" data-action="friend-add-inner" data-friend-id="${p.deviceId}" style="font-size:11px;padding:4px 12px;margin-top:4px">➕ 添加好友</button>
      </div></article>`;
  }).join("");

  showModal(app, {
    title: "搜索结果",
    body: `<div style="padding:8px 0;max-height:300px;overflow-y:auto">${listHtml}</div>`,
    buttons: [{ text: "关闭", class: "text-button", action: () => { closeModal(app); } }],
  });

  // 为弹窗中的添加按钮绑定事件
  setTimeout(() => {
    const addBtns = app.root.querySelectorAll("[data-action='friend-add-inner']");
    addBtns.forEach(btn => {
      btn.addEventListener("click", async () => {
        const friendId = btn.dataset.friendId;
        await handleFriendAdd(app, friendId);
        closeModal(app);
      });
    });
  }, 50);
}

/** 添加好友 */
export async function handleFriendAdd(app, friendId) {
  try {
    const res = await apiFriendAdd(friendId);
    // 刷新列表
    await refreshFriendList(app);
    showToast(app, "好友添加成功！");
  } catch (e) {
    showToast(app, "添加失败：" + e.message);
  }
}

/** 赠送体力 */
export async function handleFriendGift(app, friendId) {
  if (!canGiftToday(friendId)) {
    showToast(app, "今天已经赠送过了");
    return;
  }
  try {
    const res = await apiFriendGift(friendId);
    markGifted(friendId);
    showToast(app, `赠送成功！好友获得 +${GIFT_STAMINA} 体力`);
    app.render();
  } catch (e) {
    showToast(app, "赠送失败：" + e.message);
  }
}

/** 删除好友 */
export async function handleFriendRemove(app, friendId) {
  try {
    await apiFriendRemove(friendId);
    await refreshFriendList(app);
    showToast(app, "已删除好友");
  } catch (e) {
    showToast(app, "删除失败：" + e.message);
  }
}

/** 刷新好友列表 */
export async function handleRefreshFriends(app) {
  app._friends = app._friends || {};
  app._friends.loading = true;
  app._friends.error = null;
  try {
    await refreshFriendList(app);
  } catch (e) {
    app._friends.loading = false;
    app._friends.error = e.message;
  }
  app.render();
}

/** 内部刷新列表 */
async function refreshFriendList(app) {
  const res = await apiFriendList();
  app._friends.friendList = res.data?.friends || res.data || [];
  app._friends.loading = false;
  app._friends.error = null;
}
