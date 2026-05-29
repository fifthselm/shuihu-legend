// 水浒好汉传 V1.5.6 — 通用组件、常量与工具函数
import { normalizeState } from "../systems/state.js";
import { saveToLocal } from "../systems/save.js";

export const PRIMARY_TABS = [
  { id: "home", label: "山寨", icon: "🏠" },
  { id: "battle", label: "战斗", icon: "⚔️" },
  { id: "heroes", label: "好汉", icon: "👤" },
  { id: "equip", label: "装备", icon: "🛡️" },
  { id: "pets", label: "灵兽", icon: "🐉" },
  { id: "more", label: "更多", icon: "📋" },
];
export const HEADER_TABS = [
  { id: "buildings", label: "建设", icon: "🏗️" },
  { id: "leaderboard", label: "排行", icon: "🏆" },
  { id: "cloud", label: "存档", icon: "☁️" },
];
// 更多页面：所有低频功能集中在此
export const MORE_FEATURES = [
  { id: "bonds", label: "羁绊链", icon: "🔗", desc: "好汉组合加成" },
  { id: "formation", label: "阵型", icon: "⚔️", desc: "站位策略配置" },
  { id: "pvp", label: "竞技场", icon: "🏟️", desc: "玩家对战" },
  { id: "exchange", label: "碎片交换", icon: "🔄", desc: "NPC碎片交易" },
  { id: "shop", label: "商城", icon: "🛒", desc: "道具购买" },
  { id: "dungeon", label: "活动副本", icon: "🏯", desc: "每日/每周挑战" },
  { id: "achievements", label: "成就", icon: "🏆", desc: "里程碑奖励" },
  { id: "guild", label: "梁山公会", icon: "🏰", desc: "兄弟齐聚" },
  { id: "rumors", label: "江湖传闻", icon: "📜", desc: "每日八卦" },
  { id: "bag", label: "背包", icon: "🎒", desc: "道具管理" },
  { id: "mail", label: "邮件", icon: "✉️", desc: "收件箱" },
  { id: "friends", label: "好友", icon: "👥", desc: "好友列表" },
  { id: "battlepass", label: "战令", icon: "🎫", desc: "赛季奖励" },
  { id: "skins", label: "外观", icon: "🎨", desc: "皮肤换装" },
  { id: "chat", label: "聊天", icon: "💬", desc: "世界/公会" },
  { id: "worldboss", label: "世界Boss", icon: "👹", desc: "全服围剿" },
  { id: "biography", label: "传记", icon: "📖", desc: "英雄副本" },
  { id: "council", label: "议事厅", icon: "🏛️", desc: "梁山议事" },
  { id: "treasure", label: "宝箱", icon: "📦", desc: "水浒宝箱" },
  { id: "collection", label: "图鉴", icon: "📖", desc: "装备收集" },
  { id: "events", label: "活动", icon: "🎪", desc: "限时活动" },
  { id: "endingTrace", label: "结局追溯", icon: "🔮", desc: "命运抉择" },
  { id: "prestige", label: "聚义堂", icon: "🏛️", desc: "声望重置" },
  { id: "checkin", label: "签到", icon: "📅", desc: "每日签到" },
];
export const QUALITY_TEXT = { rare: "精良", good: "良品", common: "凡品" };

/**
 * 计算全局红点状态
 * @param {object} state - 游戏状态
 * @returns {object} { mail: number, quest: number, achievement: number, milestone: number, more: number }
 */
export function getBadges(state) {
  const badges = {};
  // 新邮件
  try {
    const inbox = state.mail?.inbox || [];
    const unread = inbox.filter(m => !m.read).length;
    if (unread > 0) badges.mail = unread;
  } catch(e) {}
  
  // 可领每日任务
  try {
    if (state.dailyQuests) {
      let claimable = 0;
      const quests = state.dailyQuests;
      for (const key of Object.keys(quests)) {
        const q = quests[key];
        if (q && q.progress >= q.target && !q.claimed) claimable++;
      }
      if (claimable > 0) badges.quest = claimable;
    }
  } catch(e) {}
  
  // 可领成就
  try {
    const unlocked = Object.keys(state.achievements?.unlocked || {}).length;
    const claimed = Object.keys(state.achievements?.claimed || {}).length;
    if (unlocked > claimed) badges.achievement = unlocked - claimed;
  } catch(e) {}

  // 可领里程碑
  try {
    const reached = state.milestones?.reached || [];
    const claimed = state.milestones?.claimed || [];
    const unclaimed = reached.filter(id => !claimed.includes(id));
    if (unclaimed.length > 0) badges.milestone = unclaimed.length;
  } catch(e) {}

  // 汇总
  badges.more = Object.values(badges).reduce((a, b) => a + (b || 0), 0);
  return badges;
}

export function renderBadge(count) {
  if (!count || count <= 0) return '';
  const text = count > 99 ? '99+' : String(count);
  return `<span class="badge-dot">${text}</span>`;
}

// 签到状态管理
export function getCheckinState() {
  try { return JSON.parse(localStorage.getItem('shuihu_checkin_v1') || '{"lastDate":"","signedDays":[]}'); }
  catch { return { lastDate: '', signedDays: [] }; }
}
export function saveCheckinState(cs) { localStorage.setItem('shuihu_checkin_v1', JSON.stringify(cs)); }

// 新手引导状态管理
export function getTutorialState() {
  try { return JSON.parse(localStorage.getItem('shuihu_tutorial_v1') || '{"completed":[]}'); }
  catch { return { completed: [] }; }
}
export function markTutorialComplete(stage) {
  const ts = getTutorialState();
  if (!ts.completed.includes(stage)) { ts.completed.push(stage); localStorage.setItem('shuihu_tutorial_v1', JSON.stringify(ts)); }
}

// 招募池
// RECRUIT_POOL — 从 heroes.json 动态读取，随机抽取12人作为招募池
let _recruitPool = null;
export function getRecruitPool() {
  if (_recruitPool) return _recruitPool;
  try {
    // 浏览器环境通过 fetch 加载
    const heroes = window.__HEROES_DATA__;
    if (heroes && Array.isArray(heroes)) {
      _recruitPool = heroes.filter(h => h.id).slice(0, 40).sort(() => Math.random() - 0.5).slice(0, 12).map(h => ({
        id: h.id, name: h.name, nickname: h.nickname || '', rarity: h.rarity || 1,
        role: h.role || '战士', baseAtk: h.base_force || 100, baseHp: h.base_constitution || 500,
        baseDef: h.base_defense || 20, baseSpd: h.base_speed || 10,
      }));
    }
  } catch {}
  // 降级：使用硬编码12人
  return _recruitPool || RECRUIT_POOL_FALLBACK;
}

const RECRUIT_POOL_FALLBACK = [
  { id: 'wu_song', name: '武松', nickname: '行者', rarity: 2, role: '突击', baseAtk: 220, baseHp: 680, baseDef: 35, baseSpd: 16 },
  { id: 'li_kui', name: '李逵', nickname: '黑旋风', rarity: 2, role: '狂战', baseAtk: 260, baseHp: 720, baseDef: 25, baseSpd: 8 },
  { id: 'wu_yong', name: '吴用', nickname: '智多星', rarity: 3, role: '辅助', baseAtk: 120, baseHp: 420, baseDef: 20, baseSpd: 14 },
  { id: 'lu_junyi', name: '卢俊义', nickname: '玉麒麟', rarity: 3, role: '战士', baseAtk: 280, baseHp: 750, baseDef: 45, baseSpd: 18 },
  { id: 'hua_rong', name: '花荣', nickname: '小李广', rarity: 2, role: '射手', baseAtk: 240, baseHp: 520, baseDef: 22, baseSpd: 17 },
  { id: 'yang_zhi', name: '杨志', nickname: '青面兽', rarity: 2, role: '坦克', baseAtk: 180, baseHp: 800, baseDef: 50, baseSpd: 11 },
  { id: 'ruan_xiaoqi', name: '阮小七', nickname: '活阎罗', rarity: 2, role: '水战', baseAtk: 200, baseHp: 620, baseDef: 30, baseSpd: 15 },
  { id: 'zhang_shun', name: '张顺', nickname: '浪里白条', rarity: 2, role: '水战', baseAtk: 210, baseHp: 590, baseDef: 28, baseSpd: 17 },
  { id: 'dai_zong', name: '戴宗', nickname: '神行太保', rarity: 2, role: '辅助', baseAtk: 150, baseHp: 500, baseDef: 22, baseSpd: 22 },
  { id: 'yan_qing', name: '燕青', nickname: '浪子', rarity: 2, role: '敏捷', baseAtk: 230, baseHp: 550, baseDef: 32, baseSpd: 20 },
  { id: 'liu_tang', name: '刘唐', nickname: '赤发鬼', rarity: 1, role: '狂战', baseAtk: 250, baseHp: 650, baseDef: 20, baseSpd: 9 },
  { id: 'lei_heng', name: '雷横', nickname: '插翅虎', rarity: 1, role: '战士', baseAtk: 190, baseHp: 600, baseDef: 35, baseSpd: 12 },
];

// 新手引导步骤（GDD 10A.4）
export const TUTORIAL_STEPS = {
  1: {
    title: '洪太尉误走妖魔',
    body: `<div style="text-align:center;font-size:14px;line-height:2">
      <p style="color:#fbbf24;margin:0 0 10px">嘉祐三年 · 江西龙虎山</p>
      <p style="color:#e2e8f0;margin:0">洪太尉推开伏魔殿石门，</p>
      <p style="color:#e2e8f0;margin:0">一百零八道黑气冲天而起……</p>
      <p style="color:#a78bfa;margin:10px 0 0;font-size:13px">天罡地煞降临凡间，你的水浒传奇自此开始！</p>
      <p style="color:#4ade80;margin:8px 0 0;font-size:12px">点击 <strong>出征</strong> 按钮，踏上征战之路</p>
    </div>`,
  },
  2: {
    title: '教学战斗 · 初阵',
    body: `<div style="text-align:center;font-size:14px;line-height:2">
      <p style="color:#fbbf24;margin:0 0 6px">⚔️ 第一场战斗</p>
      <p style="color:#e2e8f0;margin:0">点击 <span style="color:#4ade80;font-weight:700">自动</span> 按钮，</p>
      <p style="color:#e2e8f0;margin:0">让好汉自动战斗，省心省力！</p>
      <p style="color:#60a5fa;margin:10px 0 0">打开 <span style="color:#fbbf24;font-weight:700">1x / 2x</span> 切换战斗速度，</p>
      <p style="color:#60a5fa;margin:0">加速推图效率翻倍！</p>
    </div>`,
  },
  3: {
    title: '养成引导 · 提升战力',
    body: `<div style="text-align:center;font-size:14px;line-height:2">
      <p style="color:#fbbf24;margin:0 0 6px">💰 银两到账！</p>
      <p style="color:#e2e8f0;margin:0">战斗获得银两后，</p>
      <p style="color:#e2e8f0;margin:0">去 <span style="color:#60a5fa;font-weight:700">好汉</span> 面板升级你的好汉，</p>
      <p style="color:#e2e8f0;margin:0">提升战力迎接更强挑战！</p>
      <p style="color:#888;margin:10px 0 0;font-size:12px">银两不足时，点击 <strong>领取离线收益</strong> 获取挂机奖励</p>
    </div>`,
  },
};

export function showTutorialModal(app, stage) {
  const t = TUTORIAL_STEPS[stage];
  if (!t) return;
  showModal(app, {
    title: `📖 ${t.title}`,
    body: t.body,
    buttons: [{ text: '知道了', class: 'primary-action', action: () => { markTutorialComplete(stage); } }],
    onClose: () => { markTutorialComplete(stage); },
    theme: 'tutorial',
  });
}

export function fmt(v) { return new Intl.NumberFormat("zh-CN").format(v || 0); }

export function showToast(app, message, duration = 2500) {
  let container = app.root.querySelector('.toast-stack');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-stack';
    app.root.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;
  container.insertBefore(toast, container.firstChild);
  const autoRemove = setTimeout(() => {
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove());
  }, duration);
  toast.addEventListener('click', () => {
    clearTimeout(autoRemove);
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove());
  });
}

export function showCloudSaveDialog(app, cloudState) {
  const existing = app.root.querySelector('.cloud-dialog-overlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.className = 'cloud-dialog-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.75);display:flex;justify-content:center;align-items:center;z-index:999';
  overlay.innerHTML = `<div style="background:linear-gradient(135deg,#1a1a2e,#16213e);border:2px solid #fbbf24;border-radius:12px;padding:28px 32px;max-width:320px;text-align:center">
    <h3 style="color:#fbbf24;margin:0 0 8px;font-size:18px">云端存档可用</h3>
    <p style="color:#ccc;font-size:13px;margin:0 0 20px;line-height:1.5">检测到云端有更新的存档，<br>是否加载云端数据？</p>
    <div style="display:flex;gap:10px;justify-content:center">
      <button class="text-button cloud-load-btn" style="background:#fbbf24;color:#000;border:none;padding:10px 24px;border-radius:8px;font-size:14px;cursor:pointer">加载云端</button>
      <button class="text-button cloud-skip-btn" style="background:#333;color:#fff;border:1px solid #555;padding:10px 24px;border-radius:8px;font-size:14px;cursor:pointer">使用本地</button>
    </div>
  </div>`;
  app.root.appendChild(overlay);
  overlay.querySelector('.cloud-load-btn').addEventListener('click', () => {
    overlay.remove();
    try {
      const nextState = normalizeState(cloudState);
      app.state = nextState;
      saveToLocal(nextState);
      app.cloudSynced = true;
      app.cloudSyncTime = Date.now();
      showToast(app, '已加载云端存档');
    } catch (e) {
      app.addBattleLog('云端存档加载失败，使用本地存档。');
    }
    app.start();
  });
  overlay.querySelector('.cloud-skip-btn').addEventListener('click', () => {
    overlay.remove();
    app.start();
  });
}

export function showModal(app, { title, body, buttons = [], onClose, theme, autoClose = 0 } = {}) {
  closeModal(app);
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      if (onClose) onClose();
      closeModal(app);
    }
  });

  const box = document.createElement('div');
  const themeClass = theme ? `${theme}-theme` : '';
  box.className = `modal-box anim-slide-up ${themeClass}`;
  box.innerHTML = `
    <button class="modal-close" type="button" data-modal-close="true">✕</button>
    <h2 class="modal-title">${title}</h2>
    <div class="modal-body">${body}</div>
    ${buttons.length ? `<div class="modal-buttons">${buttons.map(b => 
      `<button class="modal-btn ${b.class || ''}" type="button" data-modal-action="${b.text}">${b.text}</button>`
    ).join('')}</div>` : ''}`;

  box.querySelector('[data-modal-close]')?.addEventListener('click', () => {
    if (onClose) onClose();
    closeModal(app);
  });

  buttons.forEach(b => {
    box.querySelector(`[data-modal-action="${b.text}"]`)?.addEventListener('click', () => {
      closeModal(app);
      if (b.action) b.action();
    });
  });

  overlay.appendChild(box);
  app.root.appendChild(overlay);
  app._currentModal = overlay;

  if (autoClose > 0) {
    app._modalTimer = setTimeout(() => {
      closeModal(app);
    }, autoClose);
  }
}

export function closeModal(app) {
  if (app._modalTimer) { clearTimeout(app._modalTimer); app._modalTimer = null; }
  if (app._currentModal) {
    app._currentModal.remove();
    app._currentModal = null;
  }
}

// P2-06 金币飘散特效
export function scatterCoins(container) {
  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:950;overflow:hidden';
  for (let i = 0; i < 12; i++) {
    const coin = document.createElement('span');
    coin.className = 'coin-particle';
    coin.textContent = '🪙';
    const angle = Math.random() * Math.PI * 2;
    const distance = 60 + Math.random() * 140;
    coin.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
    coin.style.setProperty('--dy', Math.sin(angle) * distance - 40 + 'px');
    coin.style.left = (40 + Math.random() * 20) + '%';
    coin.style.top = (50 + Math.random() * 10) + '%';
    coin.style.animationDelay = Math.random() * 0.3 + 's';
    coin.style.animationDuration = (1.2 + Math.random() * 0.8) + 's';
    wrapper.appendChild(coin);
  }
  container.appendChild(wrapper);
  setTimeout(() => wrapper.remove(), 2500);
}

/**
 * 显示飘字动画
 * @param {HTMLElement} container - 飘字的容器元素（通常 app.root）
 * @param {string} text - 飘字文本，如"+1200"
 * @param {object} options - { color, x, y, size }
 */
export function showFloatText(container, text, options = {}) {
  const el = document.createElement('span');
  el.className = 'float-text';
  el.textContent = text;
  el.style.cssText = `
    position: fixed;
    pointer-events: none;
    z-index: 1000;
    color: ${options.color || '#fbbf24'};
    font-size: ${options.size || '18px'};
    font-weight: 800;
    left: ${options.x || '50%'};
    top: ${options.y || '40%'};
    transform: translate(-50%, 0);
    text-shadow: 0 0 8px ${options.color || '#fbbf24'};
    animation: float-up 1.2s ease-out forwards;
  `;
  (container || document.body).appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1500);
}

/**
 * 渲染空状态占位
 * @param {string} icon - emoji图标
 * @param {string} title - 标题
 * @param {string} hint - 引导文案
 * @param {object} action - { label, tab } 点击跳转
 */
export function renderEmptyState(icon, title, hint, action) {
  return `<div class="empty-state" style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 20px;text-align:center;color:#555">
    <span style="font-size:48px;margin-bottom:12px;opacity:0.5">${icon}</span>
    <p style="font-size:14px;color:#888;margin:0 0 4px">${title}</p>
    <p style="font-size:11px;color:#555;margin:0 0 12px">${hint}</p>
    ${action ? `<button class="small-button" type="button" data-tab="${action.tab}" style="padding:6px 16px;background:#333;color:#fbbf24;border:1px solid #555;border-radius:6px;cursor:pointer;font-size:12px">${action.label}</button>` : ''}
  </div>`;
}
