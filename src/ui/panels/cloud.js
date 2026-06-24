import { getAccount, getSaveLog } from "../../systems/account.js";
import { buildSaveSummary } from "../../systems/network.js";

function formatSize(size) {
  if (!size) return "";
  return size > 1024 ? `${Math.round(size / 1024)}KB` : `${size}B`;
}

function formatDate(value) {
  if (!value) return "未记录";
  try {
    return new Date(value).toLocaleString("zh-CN");
  } catch (_error) {
    return "未记录";
  }
}

function summaryLine(label, value, emphasize = false) {
  return `<div class="cloud-summary-line">
    <span>${label}</span>
    <strong${emphasize ? ' class="is-emphasis"' : ""}>${value ?? "-"}</strong>
  </div>`;
}

function renderSummaryBlock(title, summary, fallbackTime = 0) {
  const resolved = {
    stageId: summary?.stageId ?? summary?.highestStageCleared ?? "-",
    level: summary?.level ?? "-",
    power: summary?.power ?? "-",
    silver: summary?.silver ?? "-",
    heroCount: summary?.heroCount ?? "-",
    updatedAt: summary?.updatedAt ?? fallbackTime ?? 0,
    saveVersion: summary?.saveVersion ?? "-",
  };

  return `<article class="cloud-summary-block">
    <h3>${title}</h3>
    ${summaryLine("章节", resolved.stageId, true)}
    ${summaryLine("等级", resolved.level)}
    ${summaryLine("战力", resolved.power)}
    ${summaryLine("银两", resolved.silver)}
    ${summaryLine("好汉数", resolved.heroCount)}
    ${summaryLine("版本", resolved.saveVersion)}
    ${summaryLine("时间", formatDate(resolved.updatedAt))}
  </article>`;
}

function renderConflictCard(app) {
  const conflict = app.cloudConflict;
  if (!conflict) return "";
  return `<article class="cloud-conflict-card">
    <div class="cloud-conflict-card__header">
      <div>
        <p class="cloud-conflict-card__eyebrow">云存档冲突</p>
        <h3>发现服务端与本地进度不一致</h3>
      </div>
      <span class="cloud-status-chip cloud-status-chip--warning">待处理</span>
    </div>
    <p class="cloud-conflict-card__desc">本地上传被服务端拒绝，请先确认要保留哪一份存档。</p>
    <div class="cloud-conflict-grid">
      ${renderSummaryBlock("本地存档", conflict.localSummary)}
      ${renderSummaryBlock("云端存档", conflict.serverSummary)}
    </div>
    <div class="cloud-conflict-actions">
      <button class="text-button" type="button" data-action="cloud-conflict-review">查看差异</button>
      <button class="text-button" type="button" data-action="cloud-conflict-resolve-local">保留本地并重试上传</button>
      <button class="text-button" type="button" data-action="cloud-conflict-load-server">加载云端覆盖本地</button>
    </div>
  </article>`;
}

function renderNotice(app) {
  const notice = app.cloudActionNotice;
  if (!notice) return "";
  const statusClass = notice.type === "success"
    ? "cloud-status-chip--success"
    : notice.type === "warning"
      ? "cloud-status-chip--warning"
      : "cloud-status-chip--error";

  return `<article class="cloud-feedback-card">
    <div class="cloud-feedback-card__header">
      <strong>${notice.title || "云存档状态"}</strong>
      <span class="cloud-status-chip ${statusClass}">${notice.type === "success" ? "已完成" : notice.type === "warning" ? "处理中" : "失败"}</span>
    </div>
    <p>${notice.message || ""}</p>
  </article>`;
}

export function renderCloudSave(state, app) {
  const account = getAccount();
  const saveLog = getSaveLog();
  const localSummary = buildSaveSummary(state, {
    label: "local",
    updatedAt: Date.now(),
  });

  return `<section class="panel">
    <div class="panel-heading"><h2>云存档管理</h2></div>
    <article class="summary-card" style="margin-bottom:12px">
      <div class="name-line"><strong>账号</strong><span>${account.guestId}</span></div>
      <p style="color:#aaa;font-size:12px;margin:4px 0">设备 ID: ${account.deviceId.slice(0, 16)}...</p>
      <p style="color:#aaa;font-size:12px">玩家: ${account.playerName}</p>
    </article>
    ${renderNotice(app)}
    ${renderConflictCard(app)}
    <div class="cloud-current-grid">
      ${renderSummaryBlock("当前本地摘要", localSummary)}
    </div>
    <div style="display:flex;gap:8px;margin:12px 0">
      <button class="text-button" type="button" data-action="cloud-sync" style="background:#d4a574;color:#000;flex:1">上传存档</button>
      <button class="text-button" type="button" data-action="cloud-download" style="background:#4ade80;color:#000;flex:1">下载存档</button>
    </div>
    <div class="panel-heading"><h2>存储记录</h2></div>
    ${saveLog.length === 0 ? '<p style="color:#666;text-align:center;padding:20px">暂无存储记录</p>' :
      `<div class="card-list">${saveLog.slice(0, 10).map((log) => `
        <article class="equip-card" style="flex-direction:column;align-items:flex-start;padding:8px 12px">
          <div class="name-line"><strong>${log.type === "cloud_upload" ? "上传" : log.type === "cloud_download" ? "下载" : "本地"}</strong><span style="color:#${log.success ? "4ade80" : "ef4444"}">${log.success ? "成功" : "失败"}</span></div>
          <p style="color:#999;font-size:11px;margin:2px 0">${formatDate(log.time)}${log.size ? ` 路 ${formatSize(log.size)}` : ""}${log.msg ? ` 路 ${log.msg}` : ""}</p>
        </article>`).join("")}</div>`}
    <div style="display:flex;gap:8px;margin-top:12px">
      <button class="text-button" type="button" data-action="export-save" style="background:#60a5fa;color:#000;flex:1">导出存档</button>
      <button class="text-button" type="button" data-action="import-save" style="background:#fbbf24;color:#000;flex:1">导入存档</button>
    </div>
  </section>`;
}
