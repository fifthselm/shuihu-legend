// 水浒好汉传 — 账号系统（设备ID + 云端存档记录）
const ACCOUNT_KEY = "shuihu_account_v1";
const SAVE_LOG_KEY = "shuihu_save_log_v1";

let _account = null;

export function getAccount() {
  if (_account) return _account;
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    _account = raw ? JSON.parse(raw) : null;
  } catch { _account = null; }
  if (!_account) {
    _account = {
      deviceId: "dev_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8),
      guestId: "guest_" + Date.now().toString(36),
      createdAt: Date.now(),
      playerName: "梁山新客",
    };
    saveAccount();
  }
  return _account;
}

export function updateAccountName(name) {
  const acc = getAccount();
  acc.playerName = name;
  saveAccount();
}

function saveAccount() {
  try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(_account)); } catch {}
}

// ---- 存档记录日志 ----
export function getSaveLog() {
  try { return JSON.parse(localStorage.getItem(SAVE_LOG_KEY) || "[]"); } catch { return []; }
}

export function addSaveLog(entry) {
  const log = getSaveLog();
  log.unshift({ ...entry, id: "log_" + Date.now(), time: Date.now() });
  const trimmed = log.slice(0, 50);
  try { localStorage.setItem(SAVE_LOG_KEY, JSON.stringify(trimmed)); } catch {}
  return trimmed;
}

export function getLastSaveLog() {
  const log = getSaveLog();
  return log.length > 0 ? log[0] : null;
}
