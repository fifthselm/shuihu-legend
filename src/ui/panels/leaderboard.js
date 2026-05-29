// 水浒好汉传 V1.5.6 — 排行榜面板
import { fmt } from "../components.js";

export function renderLeaderboard(state, rankings) {
  if (rankings === false) {
    return `<section class="panel"><div class="panel-heading"><h2>排行榜</h2>
      <button class="text-button" type="button" data-action="refresh-leaderboard">刷新排行</button></div>
      <p class="panel-note" style="padding:24px;text-align:center;color:#f87171">排行榜需要联网查看</p></section>`;
  }
  if (!rankings || !rankings.length) {
    return `<section class="panel"><div class="panel-heading"><h2>排行榜</h2>
      <button class="text-button" type="button" data-action="refresh-leaderboard">刷新排行</button></div>
      <p class="panel-note" style="padding:24px;text-align:center">${rankings === null ? '点击刷新获取排行数据' : '暂无排行数据'}</p></section>`;
  }
  const playerName = state.player.name;
  const myRank = rankings.find(r => r.playerName === playerName);
  const top20 = rankings.slice(0, 20);
  return `<section class="panel"><div class="panel-heading"><h2>排行榜</h2>
    <button class="text-button" type="button" data-action="refresh-leaderboard">刷新排行</button></div>
    <div style="padding:8px 12px;background:#1e3a3a;margin:8px 12px;border-radius:6px;display:flex;align-items:center;gap:12px">
      <span>我的排名：</span><strong style="color:#fbbf24">${myRank ? '#' + myRank.rank : '--'}</strong>
      ${myRank ? `<span>关卡 ${myRank.highestStage || myRank.stageId || '-'} | 战力 ${fmt(myRank.power || 0)}</span>` : ''}
    </div>
    <div class="card-list">${top20.map(r => {
      const isMe = r.playerName === playerName;
      return `<article class="hero-card" style="${isMe ? 'border-left:3px solid #fbbf24;background:rgba(251,191,36,0.08);' : ''}">
        <div class="avatar" style="background:${r.rank <= 3 ? '#fbbf24' : '#374151'};color:${r.rank <= 3 ? '#000' : '#fff'}">${r.rank}</div>
        <div class="card-body">
          <div class="name-line"><strong>${r.playerName}</strong><span>#${r.rank}</span></div>
          <div class="stat-line"><span>关卡 ${r.highestStage || r.stageId || '-'}</span><span>战力 ${fmt(r.power || 0)}</span></div>
        </div></article>`;
    }).join("")}</div></section>`;
}
