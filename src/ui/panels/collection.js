// 水浒好汉传 — 装备图鉴面板 (GDD 9.1)
import { getCollectionProgress, getCollectionBonus, COLLECTION_LIST, MILESTONES, QUALITY_ORDER, EQUIP_TYPES } from "../../systems/collection.js";

const QUALITY_COLORS = {
  "凡品": "#9ca3af",
  "良品": "#4ade80",
  "精品": "#3b82f6",
  "极品": "#a855f7",
  "传说": "#f59e0b",
  "神话": "#ef4444",
  "水浒神兵": "#fbbf24",
};

export function renderCollection(state) {
  const progress = getCollectionProgress(state);
  const bonuses = getCollectionBonus(state);
  const discovered = state.collection?.discovered || [];

  // 按品质统计
  const qualityCount = {};
  for (const item of COLLECTION_LIST) {
    if (!qualityCount[item.quality]) qualityCount[item.quality] = { total: 0, collected: 0 };
    qualityCount[item.quality].total++;
    if (discovered.includes(item.id)) qualityCount[item.quality].collected++;
  }

  const hasMasterTitle = progress.pct >= 100;

  let html = `<section class="panel">
    <div class="panel-heading">
      <h2>📖 装备图鉴</h2>
      <span style="color:#fbbf24;font-size:13px">${progress.collected}/${progress.total} (${progress.pct}%)</span>
    </div>`;

  // 进度条
  html += `<div style="padding:4px 12px 8px">
    <div style="background:#333;border-radius:8px;height:16px;overflow:hidden">
      <div style="background:linear-gradient(90deg,#f59e0b,#fbbf24);height:100%;width:${progress.pct}%;border-radius:8px;transition:width 0.3s"></div>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:10px;color:#666;margin-top:2px">`;
  for (const m of MILESTONES) {
    html += `<span style="color:${progress.pct >= m.pct ? '#4ade80' : '#555'}">${m.pct}%</span>`;
  }
  html += `</div></div>`;

  // 称号状态
  html += `<div style="padding:0 12px 8px;font-size:12px">
    <span style="color:#fbbf24">称号「装备大师」</span>
    <span style="color:${hasMasterTitle ? '#4ade80' : '#555'};margin-left:4px">${hasMasterTitle ? '✓ 已解锁' : '🔒 未解锁'}</span>
  </div>`;

  // 品质分类统计
  html += `<div style="padding:0 12px 8px">
    <div style="font-size:13px;color:#f59e0b;margin-bottom:4px">品质图鉴</div>
    <div style="display:flex;flex-wrap:wrap;gap:4px">`;
  for (const q of QUALITY_ORDER) {
    const qd = qualityCount[q];
    if (!qd) continue;
    html += `<div style="background:#1a1a2e;border:1px solid ${QUALITY_COLORS[q] || '#555'};border-radius:6px;padding:4px 8px;font-size:11px;min-width:90px">
      <span style="color:${QUALITY_COLORS[q]}">${q}</span>
      <span style="color:#ccc;float:right">${qd.collected}/${qd.total}</span>
    </div>`;
  }
  html += `</div></div>`;

  // 解锁加成列表
  html += `<div style="padding:0 12px 8px">
    <div style="font-size:13px;color:#f59e0b;margin-bottom:4px">收集加成</div>`;
  for (const b of bonuses) {
    const unlocked = b.unlocked;
    const color = unlocked ? '#4ade80' : '#555';
    html += `<div style="font-size:12px;color:${color};padding:2px 0">
      <span style="margin-right:4px">${unlocked ? '✅' : '🔒'}</span>
      ${b.pct}% — ${b.desc}
      ${b.bonus.title ? `<span style="color:#fbbf24">【称号：${b.bonus.title}】</span>` : ''}
    </div>`;
  }
  html += `</div>`;

  // 装备列表网格
  html += `<div style="padding:0 12px 12px">
    <div style="font-size:13px;color:#f59e0b;margin-bottom:4px">装备图鉴</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px">`;
  for (const item of COLLECTION_LIST) {
    const isDiscovered = discovered.includes(item.id);
    const color = QUALITY_COLORS[item.quality] || '#888';
    const bg = isDiscovered ? 'rgba(26,26,46,0.9)' : 'rgba(26,26,46,0.25)';
    const tc = isDiscovered ? color : '#444';
    const border = isDiscovered ? `1px solid ${color}` : '1px solid #333';
    const opacity = isDiscovered ? '1' : '0.5';
    html += `<div style="background:${bg};border:${border};border-radius:6px;padding:6px;text-align:center;opacity:${opacity}">
      <div style="font-size:11px;color:${tc};font-weight:${isDiscovered ? '600' : '400'}">${isDiscovered ? item.type : '???'}</div>
      <div style="font-size:10px;color:${tc};opacity:0.7">${isDiscovered ? item.quality : '???'}</div>
    </div>`;
  }
  html += `</div></div>`;

  html += `</section>`;
  return html;
}
