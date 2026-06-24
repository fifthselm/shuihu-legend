// 水浒好汉传 V1.5.6 — 主渲染入口（createGameApp + 框架渲染）
import { normalizeState, checkCardExpiry, updateStamina } from "../systems/state.js";
import { getRebirthDisplayName } from "../systems/rebirth.js";
import { initAnalytics, track } from "../systems/analytics.js";
import { PRIMARY_TABS, HEADER_TABS, fmt, showToast, getBadges, renderBadge } from "./components.js";
import { bindEvents } from "./bindEvents.js";
import { renderHome } from "./panels/home.js";
import { renderBattle, startAuto } from "./panels/battle.js";
import { renderHeroes } from "./panels/heroes.js";
import { renderEquipment } from "./panels/equipment.js";
import { renderBuildings } from "./panels/buildings.js";
import { renderPets } from "./panels/pets.js";
import { renderBonds } from "./panels/bonds.js";
import { renderCloudSave } from "./panels/cloud.js";
import { renderLeaderboard } from "./panels/leaderboard.js";
import { renderExchange } from "./panels/exchange.js";
import { renderFormation } from "./panels/formation.js";
import { renderPvp } from "./panels/pvp.js";
import { renderRumors } from "./panels/rumors.js";
import { renderAchievements } from "./panels/achievements.js";
import { renderMilestones } from "./panels/milestones.js";
import { renderMore } from "./panels/more.js";
import { renderDungeon } from "./panels/dungeon.js";
import { renderShop } from "./panels/shop.js";
import { renderGuild } from "./panels/guild.js";
import { renderMail } from "./panels/mail.js";
import { renderCheckin } from "./panels/checkin.js";
import { renderFriends } from "./panels/friends.js";
import { sendMail } from "../systems/mail.js";
import { renderBattlePass } from "./panels/battlePass.js";
import { renderBag } from "./panels/bag.js";
import { renderBiography } from "./panels/biography.js";
import { renderSkins } from "./panels/skins.js";
import { renderChat, setupChatInputBinding } from "./panels/chat.js";
import { renderWorldBoss } from "./panels/worldBoss.js";
import { renderCouncil } from "./panels/council.js";
import { renderCollection } from "./panels/collection.js";
import { renderTreasure } from "./panels/treasure.js";
import { renderEvents } from "./panels/events.js";
import { checkAchievements } from "../systems/achievements.js";
import { getEndingTracePanel } from "../systems/story.js";
import { renderPrestigePanel } from "./panels/prestige.js";
import { loadCachedRankings } from "../systems/network.js";

export function createGameApp(root, options = {}) {
  const cachedRankings = loadCachedRankings();
  const injectedConfigNotice = typeof window !== "undefined" ? window.ShuihuGame?.configStatusNotice || null : null;
  const app = {
    root, state: normalizeState(options.state), activeTab: "home", booted: false, autoTimer: null, staminaTimer: null,
    cloudSyncTime: null, cloudSynced: false, cloudConflict: null, cloudActionNotice: null, rankings: cachedRankings, _pendingTab: null,
    configStatusNotice: injectedConfigNotice,
    shopState: {
      loading: false,
      initialized: false,
      online: true,
      error: "",
      products: [],
      entitlements: [],
      orders: [],
      updatedAt: 0,
      currentProductId: "",
    },
    setState(next) {
      this.state = normalizeState({ ...this.state, ...next });
      this.render();
    },
    addBattleLog(line) {
      this.state = normalizeState({ ...this.state, battle: { ...this.state.battle, logs: [...(this.state.battle?.logs || []), line].slice(-100) } });
    },
    start() {
      this.booted = true;
      this.state = checkCardExpiry(normalizeState({ ...this.state, player: { ...this.state.player } }));
      this.render();
      // 自动弹出离线收益
      const offlineMs = Date.now() - (this.state.idle?.lastTickAt || Date.now());
      if (offlineMs > 60000) {
        setTimeout(() => {
          const claimBtn = this.root.querySelector('[data-action="claim-idle"]');
          if (claimBtn) claimBtn.click();
        }, 500);
      }
      if (!this._analyticsInit) { initAnalytics(); this._analyticsInit = true; }
      track("session_start", { stage: this.state.progress?.highestStageCleared });
    },
    render() {
      this.root.innerHTML = this.booted ? renderMain(this) : renderBoot(this.state);
      bindEvents(this);
      // 处理弹窗关闭后的pending tab切换
      if (this._pendingTab && !this._currentModal) {
        const tab = this._pendingTab;
        this._pendingTab = null;
        this.activeTab = tab;
        this.render();
        return;
      }
    },
    destroy() { if (this.autoTimer) clearInterval(this.autoTimer); if (this.staminaTimer) clearInterval(this.staminaTimer); },
  };
  app.render();
  return app;
}

function renderBoot(state) {
  const offlineMs = Date.now() - (state.idle?.lastTickAt || Date.now());
  const offlineMin = Math.floor(offlineMs / 60000);
  return `<main class="phone-frame boot-screen boot-screen--anim">
    <section class="brand-lockup"><div class="seal">忠</div><p class="overline">轻量 H5 原型</p><h1>水浒好汉传</h1><p class="subtitle">单机优先 · 文字战斗 · 梁山养成</p></section>
    <section class="boot-panel">
      <div class="boot-row"><span>当前存档</span><strong>${getRebirthDisplayName(state)}</strong></div>
      <div class="boot-row"><span>主线进度</span><strong>第 ${state.progress?.highestStageCleared || 0} 关</strong></div>
      <div class="boot-row"><span>离线时长</span><strong class="badge-gold">${offlineMin} 分钟</strong></div>
      <button class="primary-action" type="button" data-action="start">进入梁山</button>
    </section></main>`;
}

const HEADER_CONTEXT = {
  home: [
    { id: "buildings", icon: "🏗️", label: "建设", tab: "buildings" },
    { id: "leaderboard", icon: "📊", label: "排行", tab: "leaderboard" },
    { id: "cloud", icon: "☁️", label: "存档", tab: "cloud" }
  ],
  battle: [
    { id: "speed", icon: "⚡", label: "2x", action: "toggle-battle-speed" },
    { id: "auto", icon: "🤖", label: "自动", action: "toggle-auto-battle" }
  ],
  heroes: [
    { id: "recruit", icon: "✋", label: "招募", action: "recruit-hero" }
  ],
  equip: [
    { id: "bag-link", icon: "🎒", label: "背包", tab: "bag" }
  ],
  pets: [
    { id: "pet-dex", icon: "📖", label: "图鉴", tab: "collection" }
  ]
};

function renderMain(app) {
  const state = app.state;
  const activeTab = app.activeTab;
  const checkedState = checkCardExpiry(state);
  // 每次渲染前恢复体力（在线恢复 300秒/1点）+ 解决月卡条被裁剪
  const liveState = updateStamina(checkedState);
  // 自动战斗体力恢复自恢复检查
  if (liveState.battle?.status === "auto" || app._wasAutoStopped) {
    const stamina = liveState.player?.stamina || 0;
    if (stamina >= 1 && app._wasAutoStopped) {
      app._wasAutoStopped = false;
      setTimeout(() => {
        startAuto(app);
        showToast(app, '⚡ 体力已恢复，自动战斗继续');
      }, 500);
    }
  }
  // 检查成就
  const achResult = checkAchievements(liveState);
  if (achResult.newlyUnlocked.length > 0) {
    liveState.achievements = achResult.achievements;
    app.state = liveState;
    // 延迟显示 toast（等 DOM 渲染完成后）
    setTimeout(() => {
      if (!app._mailedAchievements) app._mailedAchievements = new Set();
      for (const ach of achResult.newlyUnlocked) {
        showToast(app, `🏆 达成成就：${ach.name}`);
        // 发送成就奖励邮件（每个成就只发一次）
        if (!app._mailedAchievements.has(ach.id)) {
          app._mailedAchievements.add(ach.id);
          sendMail({
            type: "reward",
            title: `成就达成：${ach.name}`,
            content: `${ach.desc} — 恭喜好汉达成此成就！`,
            attachments: [
              { name: "银两", type: "silver", amount: 500 },
              { name: "将魂", type: "heroSoul", amount: 3 },
            ],
          });
        }
      }
    }, 300);
  }
  app.state = liveState;
  const badges = getBadges(liveState);
  const ctx = HEADER_CONTEXT[activeTab] || [];
  const headerBtns = ctx.length > 0 
    ? ctx.map(a => `<button class="header-action-btn" type="button" ${a.tab ? `data-tab="${a.tab}"` : ''} ${a.action ? `data-action="${a.action}"` : ''}>${a.icon || ''} ${a.label || ''}</button>`).join("")
    : '';
  return `<main class="phone-frame game-screen">
    <header class="top-bar" style="display:flex;align-items:center;justify-content:space-between;padding:4px 8px">
      <div>
        <p class="overline" style="margin:0;font-size:10px;color:#888">${getRebirthDisplayName(liveState)} · Lv.${liveState.player.level}</p>
        <h1 style="margin:0;font-size:16px">第 ${liveState.progress?.currentStageId || 1} 关</h1>
      </div>
      <div style="display:flex;gap:4px">${headerBtns}</div>
    </header>
    ${renderResources(liveState.resources)}
    <section class="content-stack">${renderTabPanel(app, activeTab)}</section>
    ${renderBottomTabs(app, badges)}</main>`;
}

function renderBottomTabs(app, badges = {}) {
  const activeTab = app.activeTab;
  return `<nav class="bottom-tabs" aria-label="底部导航">${PRIMARY_TABS.map(t => `
    <button class="tab-button ${t.id===activeTab?"is-active":""}" type="button" data-tab="${t.id}" aria-label="${t.label}">
      <span style="position:relative;display:inline-block">${t.icon}${t.id === 'more' ? renderBadge(badges.more) : ''}</span>
      <strong>${t.label}</strong>
      ${t.id === 'mail' ? renderBadge(badges.mail) : ''}
    </button>`).join("")}</nav>`;
}

function renderResources(resources) {
  const items = [["银两", resources.silver], ["粮草", resources.grain], ["将魂", resources.heroSoul], ["体力", resources.stamina]];
  return `<section class="resource-bar" aria-label="资源栏">${items.map(([n, v]) => `<div class="resource-pill"><span>${n}</span><strong class="number-jump">${fmt(v)}</strong></div>`).join("")}<div class="resource-pill stamina-pill"><span>体力恢复</span><strong class="stamina-countdown${(resources.stamina || 0) < 20 ? ' pulse-warn' : ''}" data-countdown="true">${fmt(resources.stamina)}/120</strong></div></section>`;
}

function renderTabPanel(app, activeTab) {
  const state = app.state;
  let content;
  if (activeTab === "battle") content = renderBattle(state, app);
  else if (activeTab === "bag") content = renderBag(state, app);
  else if (activeTab === "heroes") content = renderHeroes(state, app);
  else if (activeTab === "equip") content = renderEquipment(state);
  else if (activeTab === "mail") content = renderMail(state, app);
  else if (activeTab === "checkin") content = renderCheckin(state, app);
  else if (activeTab === "buildings") content = renderBuildings(state);
  else if (activeTab === "pets") content = renderPets(state);
  else if (activeTab === "bonds") content = renderBonds(state);
  else if (activeTab === "leaderboard") content = renderLeaderboard(state, app.rankings, app);
  else if (activeTab === "cloud") content = renderCloudSave(state, app);
  else if (activeTab === "exchange") content = renderExchange(state, app);
  else if (activeTab === "formation") content = renderFormation(state);
  else if (activeTab === "pvp") content = renderPvp(state, app);
  else if (activeTab === "rumors") content = renderRumors(state);
  else if (activeTab === "achievements") content = renderAchievements(state, app);
  else if (activeTab === "milestones") content = renderMilestones(state, app);
  else if (activeTab === "dungeon") content = renderDungeon(state, app);
  else if (activeTab === "shop") content = renderShop(state, app);
  else if (activeTab === "guild") content = renderGuild(state, app);
  else if (activeTab === "battlepass") content = renderBattlePass(state, app);
  else if (activeTab === "friends") content = renderFriends(state, app);
  else if (activeTab === "biography") content = renderBiography(state, app);
  else if (activeTab === "skins") content = renderSkins(state);
  else if (activeTab === "chat") {
    content = renderChat(state, app);
    setTimeout(() => setupChatInputBinding(app), 0);
  }
  else if (activeTab === "worldboss") content = renderWorldBoss(state, app);
  else if (activeTab === "council") content = renderCouncil(state, app);
  else if (activeTab === "treasure") content = renderTreasure(state, app);
  else if (activeTab === "collection") content = renderCollection(state);
  else if (activeTab === "events") content = renderEvents(state, app);
  else if (activeTab === "endingTrace") content = getEndingTracePanel(state);
  else if (activeTab === "prestige") content = renderPrestigePanel(state);
  else if (activeTab === "more") content = renderMore();
  else content = renderHome(state, app);
  return `<div class="tab-panel">${content}</div>`;
}
