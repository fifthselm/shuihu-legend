// 水浒好汉传 V1.5.6 — 云存档面板
import { getAccount, getSaveLog } from "../../systems/account.js";

export function renderCloudSave(state, app) {
  const account = getAccount();
  const saveLog = getSaveLog();
  const lastLocal = saveLog[0];
  return `<section class="panel">
    <div class="panel-heading"><h2>📡 云存档管理</h2></div>
    <article class="summary-card" style="margin-bottom:12px">
      <div class="name-line"><strong>账号</strong><span>${account.guestId}</span></div>
      <p style="color:#aaa;font-size:12px;margin:4px 0">设备ID: ${account.deviceId.slice(0,16)}...</p>
      <p style="color:#aaa;font-size:12px">玩家: ${account.playerName}</p>
    </article>
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <button class="text-button" type="button" data-action="cloud-sync" style="background:#d4a574;color:#000;flex:1">☁️ 上传存档</button>
      <button class="text-button" type="button" data-action="cloud-download" style="background:#4ade80;color:#000;flex:1">⬇️ 下载存档</button>
    </div>
    <div class="panel-heading"><h2>📋 存储记录</h2></div>
    ${saveLog.length === 0 ? '<p style="color:#666;text-align:center;padding:20px">暂无存储记录</p>' : 
    `<div class="card-list">${saveLog.slice(0, 10).map(log => `
      <article class="equip-card" style="flex-direction:column;align-items:flex-start;padding:8px 12px">
        <div class="name-line"><strong>${log.type === 'cloud_upload' ? '☁️ 上传' : log.type === 'cloud_download' ? '⬇️ 下载' : '💾 本地'}</strong><span style="color:#${log.success?'4ade80':'ef4444'}">${log.success?'成功':'失败'}</span></div>
        <p style="color:#999;font-size:11px;margin:2px 0">${new Date(log.time).toLocaleString('zh-CN')} · ${log.size ? (log.size > 1024 ? Math.round(log.size/1024)+'KB' : log.size+'B') : ''}${log.msg ? ' · '+log.msg : ''}</p>
      </article>`).join("")}</div>`}
    <div style="display:flex;gap:8px;margin-top:12px">
      <button class="text-button" type="button" data-action="export-save" style="background:#60a5fa;color:#000;flex:1">📤 导出存档</button>
      <button class="text-button" type="button" data-action="import-save" style="background:#fbbf24;color:#000;flex:1">📥 导入存档</button>
    </div>
  </section>`;
}
