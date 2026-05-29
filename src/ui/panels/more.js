// 水浒好汉传 — 更多功能面板（单页分区滚动）
import { MORE_FEATURES } from "../components.js";

const SECTIONS = [
  {
    id: "quick",
    title: "快捷入口",
    icon: "⚡",
    items: ["bag", "shop", "mail", "checkin"]
  },
  {
    id: "social",
    title: "梁山社交",
    icon: "🏰",
    items: ["guild", "friends", "chat", "council", "rumors"]
  },
  {
    id: "battle",
    title: "征战玩法",
    icon: "⚔️",
    items: ["pvp", "worldboss", "dungeon", "events"]
  },
  {
    id: "growth",
    title: "养成进阶",
    icon: "📈",
    items: ["battlepass", "achievements", "collection", "skins", "biography", "treasure"]
  },
  {
    id: "fate",
    title: "命运抉择",
    icon: "🔮",
    items: ["bonds", "formation", "prestige", "endingTrace", "exchange"]
  }
];

export function renderMore() {
  const MORE_GUIDE_KEY = 'shuihu_more_guide_v1';
  const showGuide = !localStorage.getItem(MORE_GUIDE_KEY);

  const guideBanner = showGuide ? `
<div id="more-guide-banner" style="margin-bottom:10px;padding:10px 12px;background:linear-gradient(135deg,rgba(251,191,36,0.15),rgba(251,191,36,0.05));border:1px solid #fbbf24;border-radius:8px;text-align:center;animation:pulse-border 2s ease infinite">
  <p style="color:#fbbf24;font-size:13px;margin:0 0 4px;font-weight:bold">欢迎探索梁山世界</p>
  <p style="color:#a78bfa;font-size:11px;margin:0">向下滚动发现更多功能，所有玩法一目了然</p>
  <button type="button" id="dismiss-more-guide" onclick="localStorage.setItem('shuihu_more_guide_v1','1');document.getElementById('more-guide-banner').remove()" style="margin-top:8px;font-size:10px;padding:2px 12px;background:transparent;color:#fbbf24;border:1px solid #fbbf24;border-radius:4px;cursor:pointer">知道了</button>
</div>
` : '';

  return `<section class="panel" style="padding:12px">
    ${guideBanner}
    <h3 style="color:#fbbf24;margin:0 0 10px">📋 更多功能</h3>
    ${SECTIONS.map(section => renderSection(section)).join('')}
  </section>`;
}

function renderSection(section) {
  const items = section.items.map(id => MORE_FEATURES.find(f => f.id === id)).filter(Boolean);
  if (!items.length) return '';
  return `<div style="margin-bottom:12px">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid rgba(212,165,116,0.15)">
      <span style="font-size:13px">${section.icon}</span>
      <span style="font-size:12px;color:#fbbf24;font-weight:bold">${section.title}</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      ${items.map(f => `
        <button class="more-card" type="button" data-tab="${f.id}" style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 8px;background:var(--panel);border:1px solid var(--border);border-radius:10px;text-align:center;cursor:pointer">
          <span style="font-size:26px">${f.icon}</span>
          <strong style="font-size:12px;color:#e0e0e0">${f.label}</strong>
          <span style="font-size:10px;color:#6b7280">${f.desc}</span>
        </button>
      `).join('')}
    </div>
  </div>`;
}
