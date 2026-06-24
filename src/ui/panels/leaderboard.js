import { fmt } from "../components.js";

function normalizeLeaderboardState(rankings) {
  if (Array.isArray(rankings)) {
    return {
      items: rankings,
      updatedAt: 0,
      source: "legacy",
      stale: false,
      offline: false,
      error: "",
    };
  }
  if (rankings && typeof rankings === "object") {
    return {
      items: Array.isArray(rankings.items) ? rankings.items : [],
      updatedAt: Number(rankings.updatedAt) || 0,
      source: rankings.source || "server",
      stale: !!rankings.stale,
      offline: !!rankings.offline,
      error: rankings.error || "",
    };
  }
  return {
    items: [],
    updatedAt: 0,
    source: "empty",
    stale: false,
    offline: false,
    error: "",
  };
}

function formatUpdatedAt(value) {
  if (!value) return "未同步";
  try {
    return new Date(value).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "未同步";
  }
}

function buildHeaderState(leaderboard) {
  if (leaderboard.offline) {
    return {
      tone: "#f97316",
      label: "离线缓存",
      message: leaderboard.items.length
        ? `当前展示离线缓存，最后更新于 ${formatUpdatedAt(leaderboard.updatedAt)}`
        : "当前离线，且本地没有可用榜单缓存。",
    };
  }
  if (leaderboard.stale) {
    return {
      tone: "#fbbf24",
      label: "缓存榜单",
      message: leaderboard.items.length
        ? `实时拉取失败，已回退到最近一次缓存：${formatUpdatedAt(leaderboard.updatedAt)}`
        : "实时拉取失败，当前没有可用缓存。",
    };
  }
  return {
    tone: "#4ade80",
    label: "实时榜单",
    message: leaderboard.items.length
      ? `最近更新：${formatUpdatedAt(leaderboard.updatedAt)}`
      : "点击刷新获取排行榜数据。",
  };
}

function renderHeader(leaderboard) {
  const meta = buildHeaderState(leaderboard);
  return `<article class="summary-card" style="margin:8px 12px;padding:10px 12px">
    <div class="name-line">
      <strong>${meta.label}</strong>
      <span style="color:${meta.tone}">${leaderboard.items.length} 人</span>
    </div>
    <p style="margin:6px 0 0;color:#9ca3af;font-size:12px">${meta.message}</p>
  </article>`;
}

function renderNotice(app, leaderboard) {
  const notice = app._leaderboardNotice;
  if (!notice && !leaderboard.error) return "";

  const tone = notice?.type === "error" ? "#f87171" : notice?.type === "warning" ? "#fbbf24" : "#60a5fa";
  const title = notice?.title || (leaderboard.error ? "排行榜暂时不可用" : "");
  const message = notice?.message || (leaderboard.error ? "请稍后刷新重试。" : "");

  return `<div class="summary-card" style="margin:8px 12px 0;padding:10px 12px;border-left:4px solid ${tone}">
    <div style="font-size:12px;color:${tone};font-weight:700">${title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      <button class="text-button" type="button" data-action="refresh-leaderboard" style="padding:6px 12px">刷新排行榜</button>
      ${app._leaderboardRetry ? `<button class="text-button" type="button" data-action="leaderboard-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
    </div>
  </div>`;
}

export function renderLeaderboard(state, rankings, app) {
  const leaderboard = normalizeLeaderboardState(rankings);
  const list = leaderboard.items;

  if (!list.length) {
    const emptyMessage = leaderboard.offline
      ? "当前离线且没有可用缓存，恢复网络后再试。"
      : leaderboard.stale || leaderboard.error
        ? "当前无法获取实时排行榜，请稍后刷新重试。"
        : "点击刷新获取排行榜数据。";

    return `<section class="panel">
      <div class="panel-heading">
        <h2>排行榜</h2>
        <button class="text-button" type="button" data-action="refresh-leaderboard">刷新排行榜</button>
      </div>
      ${renderHeader(leaderboard)}
      ${renderNotice(app, leaderboard)}
      <p class="panel-note" style="padding:24px;text-align:center;color:${leaderboard.error ? "#f87171" : "#9ca3af"}">${emptyMessage}</p>
    </section>`;
  }

  const playerName = state.player.name;
  const myRank = list.find((row) => row.playerName === playerName);
  const top20 = list.slice(0, 20);

  return `<section class="panel">
    <div class="panel-heading">
      <h2>排行榜</h2>
      <button class="text-button" type="button" data-action="refresh-leaderboard">刷新排行榜</button>
    </div>
    ${renderHeader(leaderboard)}
    ${renderNotice(app, leaderboard)}
    <div style="padding:8px 12px;background:#1e3a3a;margin:8px 12px;border-radius:6px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <span>我的排名：</span><strong style="color:#fbbf24">${myRank ? `#${myRank.rank}` : "--"}</strong>
      ${myRank
        ? `<span>关卡 ${myRank.highestStage || myRank.stageId || "-"} | 战力 ${fmt(myRank.power || 0)}</span>`
        : '<span style="color:#94a3b8">当前未上榜</span>'}
    </div>
    <div class="card-list">${top20.map((row) => {
      const isMe = row.playerName === playerName;
      return `<article class="hero-card" style="${isMe ? "border-left:3px solid #fbbf24;background:rgba(251,191,36,0.08);" : ""}">
        <div class="avatar" style="background:${row.rank <= 3 ? "#fbbf24" : "#374151"};color:${row.rank <= 3 ? "#000" : "#fff"}">${row.rank}</div>
        <div class="card-body">
          <div class="name-line"><strong>${row.playerName}</strong><span>#${row.rank}</span></div>
          <div class="stat-line"><span>关卡 ${row.highestStage || row.stageId || "-"}</span><span>战力 ${fmt(row.power || 0)}</span></div>
        </div>
      </article>`;
    }).join("")}</div>
  </section>`;
}
