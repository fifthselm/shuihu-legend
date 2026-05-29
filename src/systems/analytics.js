// 水浒好汉传 — 埋点系统（本地缓冲+批量上报）
const BUFFER_KEY = "shuihu_analytics_v1";
const MAX_BUFFER = 100;
const FLUSH_INTERVAL = 60000; // 60秒批量上报
const BASE_URL = "/api/analytics";

let buffer = [];
let timer = null;

function loadBuffer() {
  try { const raw = localStorage.getItem(BUFFER_KEY); buffer = raw ? JSON.parse(raw) : []; } catch { buffer = []; }
}
function saveBuffer() {
  try { localStorage.setItem(BUFFER_KEY, JSON.stringify(buffer.slice(-MAX_BUFFER))); } catch {}
}

export function initAnalytics() {
  loadBuffer();
  if (!timer) timer = setInterval(flush, FLUSH_INTERVAL);
  window.addEventListener("beforeunload", () => { saveBuffer(); flush(true); });
}

export function track(event, data = {}) {
  const entry = { event, data, ts: Date.now(), sessionId: _sessionId() };
  buffer.push(entry);
  if (buffer.length >= MAX_BUFFER) saveBuffer();
  // 关键事件立即上报
  if (event === "tutorial_complete" || event === "first_purchase" || event === "battle_boss_defeat") {
    flush();
  }
}

export async function flush(immediate = false) {
  if (buffer.length === 0) return;
  const batch = [...buffer];
  try {
    await fetch(BASE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: batch }) });
    buffer = buffer.filter(e => !batch.includes(e));
    saveBuffer();
  } catch { if (immediate) saveBuffer(); }
}

export function getMetrics() {
  const events = {};
  buffer.forEach(e => { events[e.event] = (events[e.event] || 0) + 1; });
  return { total: buffer.length, events, sessionId: _sessionId() };
}

let _sid = null;
function _sessionId() { if (!_sid) _sid = "s_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8); return _sid; }
