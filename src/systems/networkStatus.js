import { checkConnection, networkClient } from "./network.js";

let statusBar = null;
let recovering = false;

function ensureStatusBar() {
  if (statusBar) return statusBar;
  statusBar = document.createElement("div");
  statusBar.className = "network-status-bar network-status-bar--hidden";
  statusBar.innerHTML = '<span class="network-status-bar__text"></span>';
  document.body.appendChild(statusBar);
  return statusBar;
}

function setStatus(state, text) {
  const bar = ensureStatusBar();
  bar.className = `network-status-bar network-status-bar--${state}`;
  const textEl = bar.querySelector(".network-status-bar__text");
  if (textEl) textEl.textContent = text;

  const oldRetry = bar.querySelector(".network-status-bar__retry");
  if (oldRetry) oldRetry.remove();

  if (state !== "online" && state !== "hidden") {
    const retryBtn = document.createElement("button");
    retryBtn.className = "network-status-bar__retry";
    retryBtn.textContent = "重试";
    retryBtn.addEventListener("click", () => checkAndUpdate());
    bar.appendChild(retryBtn);
  }

  if (state === "online") {
    setTimeout(() => {
      bar.classList.add("network-status-bar--hidden");
    }, 3000);
  }
}

async function checkAndUpdate() {
  try {
    const result = await checkConnection();
    const connected = typeof result === "boolean" ? result : !!result?.connected;
    const ms = typeof result === "object" && result ? (result.latencyMs || 0) : 0;

    if (connected) {
      if (!recovering) {
        recovering = true;
        try {
          const recovery = await networkClient.recoverAfterReconnect();
          if ((recovery.flushed || 0) > 0 || (recovery.recoveredOrders || 0) > 0) {
            setStatus(
              "online",
              `在线 - 已补传 ${recovery.flushed || 0} 条操作${(recovery.recoveredOrders || 0) > 0 ? `，恢复 ${recovery.recoveredOrders} 笔订单` : ""}`,
            );
            return statusBar;
          }
        } finally {
          recovering = false;
        }
      }

      if (ms > 2000) {
        setStatus("slow", `弱网 (${ms}ms)`);
      } else {
        setStatus("online", "在线");
      }
    } else {
      setStatus("offline", "离线 - 游戏可继续，存档保存本地");
    }
  } catch (_error) {
    setStatus("offline", "离线 - 游戏可继续，存档保存本地");
  }
  return statusBar;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => checkAndUpdate());
  window.addEventListener("offline", () => setStatus("offline", "离线 - 游戏可继续，存档保存本地"));
}

export function initNetworkStatus() {
  return checkAndUpdate();
}

export function showNetworkStatus(state, text) {
  setStatus(state, text);
}
