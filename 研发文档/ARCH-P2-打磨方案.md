# 水浒好汉传 P2 细节打磨 — 架构实现方案

> 作者：高见远（架构师）  
> 版本：V1.0  
> 日期：2026-05-25  
> 基线代码：V1.5.6

---

## 1. 现状分析摘要

| 关注点 | 现状 |
|--------|------|
| 暴击系统 | `battle.js:208` 已实现暴击判定（15%概率），日志以 `【暴击】` 开头，但前端渲染无特殊样式 |
| Toast | `components.js:68-80` 每次 showToast 先移除已有 Toast，仅能显示单条 |
| 体力显示 | `render.js:81` 体力值在 `resource-pill` 中静态展示，无低体力警示 |
| Boss | `battle.js:20` 已读取 `enemy.isBoss`，但未用于主题切换 |
| Tab 切换 | `styles.css:368-370` 已定义 `.tab-panel { animation: fadeIn 0.35s ease-out; }`，但渲染函数未给面板加此类名 |
| 金币动效 | `battle.js:190-202` 资源栏有 `numberJump` 动画，但战斗结算弹窗无金币/粒子特效 |

---

## 2. 任务实现方案

### T-P2-01 暴击高亮

**目标**：战斗日志中包含 `【暴击】` 的行显示红色大字 + 金色闪烁效果。

**修改文件**：
- `src/ui/panels/battle.js` — `renderBattle()` 第 41 行 + `updateBattlePanel()` 第 156 行
- `styles.css` — 新增 CSS class 和 @keyframes

**实现细节**：

#### battle.js 修改

`renderBattle()` 第 41 行，当前代码：
```js
<div class="battle-log terminal-log" role="log">${logs.map(l => `<p>> ${l}</p>`).join("")}</div>
```
改为：
```js
<div class="battle-log terminal-log" role="log">${logs.map(l => {
  const isCrit = l.includes("【暴击】");
  return `<p class="${isCrit ? 'crit-line' : ''}">${isCrit ? '⚡ ' : ''}${l}</p>`;
}).join("")}</div>
```

`updateBattlePanel()` 第 156 行，当前代码：
```js
logEl.innerHTML = logs.map(l => `<p>> ${l}</p>`).join("");
```
改为：
```js
logEl.innerHTML = logs.map(l => {
  const isCrit = l.includes("【暴击】");
  return `<p class="${isCrit ? 'crit-line' : ''}">${isCrit ? '⚡ ' : ''}${l}</p>`;
}).join("");
```

> **注意**：需要删除 `.battle-log p::before { content: "> "; }` 的伪元素内容（因为现在改为 `⚡ ` 前缀），或保留 `> ` 前缀仅对普通行。

**备选方案（推荐）**：保留 `::before` 伪元素不动，仅在 class 层面做区分：
```js
// renderBattle
logs.map(l => `<p class="${l.includes('【暴击】') ? 'crit-line' : ''}">${l}</p>`)

// updateBattlePanel
logs.map(l => `<p class="${l.includes('【暴击】') ? 'crit-line' : ''}">${l}</p>`)
```

#### styles.css 新增

```css
/* ===== P2-01 暴击高亮 ===== */
.battle-log .crit-line {
  color: #ff4444;
  font-weight: 800;
  font-size: 14px;
  text-shadow: 0 0 8px rgba(255, 68, 68, 0.8), 0 0 16px rgba(255, 200, 50, 0.5);
  animation: critFlash 0.6s ease-in-out 3;
}

@keyframes critFlash {
  0%, 100% { color: #ff4444; text-shadow: 0 0 8px rgba(255, 68, 68, 0.8); }
  50% { color: #ffd700; text-shadow: 0 0 16px rgba(255, 215, 0, 0.9), 0 0 32px rgba(255, 200, 50, 0.6); }
}
```

**验收标准**：
- 战斗日志中出现 `【暴击】` 文本的行显示为红色粗体
- 红色与金色交替闪烁 3 次（共 1.8s），之后保持红色
- 非暴击行不受影响，仍为绿色 terminal 风格

---

### T-P2-02 Toast 修正

**目标**：多条 Toast 堆叠显示（非覆盖），每条 2.5s 自动消失。

**修改文件**：
- `src/ui/components.js` — `showToast()` 函数重构
- `styles.css` — 新增 `.toast-container` / `.toast-item` 样式

**实现细节**：

#### components.js 修改

当前 `showToast()`（第 68-80 行）存在问题：
1. 先 `querySelector('.toast-message')` 移除已有 Toast → 导致覆盖
2. 内联 style 硬编码、无容器管理

重构方案：

```js
export function showToast(app, message, duration = 2500) {
  // 确保容器存在
  let container = app.root.querySelector('.toast-stack');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-stack';
    app.root.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;

  // 插入到容器顶部（最新消息在上方）
  container.insertBefore(toast, container.firstChild);

  // 入场动画结束后启动自动移除计时
  const autoRemove = setTimeout(() => {
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove());
  }, duration);

  // 手动点击也可以关闭
  toast.addEventListener('click', () => {
    clearTimeout(autoRemove);
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove());
  });
}
```

**关键变更**：
| 项目 | 旧 | 新 |
|------|----|----|
| 容器 | 无，直接挂 root | `.toast-stack` 固定容器 |
| 多条行为 | remove 旧的再创建 | 堆叠，最新在上 |
| 持续时间 | 2000ms（默认） | 2500ms |
| 消失方式 | 内联 opacity 过渡 | CSS class `toast-exit` 动画 |
| 交互 | 无 | 点击可手动关闭 |

#### styles.css 新增

```css
/* ===== P2-02 Toast 堆叠 ===== */
.toast-stack {
  position: fixed;
  top: 60px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1100;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  max-width: calc(100vw - 32px);
}

.toast-item {
  padding: 10px 24px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.88);
  border: 1px solid rgba(212, 165, 116, 0.4);
  color: #e8c97a;
  font-size: 14px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  pointer-events: auto;
  cursor: pointer;
  animation: toastSlideIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
}

.toast-item.toast-exit {
  animation: toastSlideOut 0.3s ease-in forwards;
}

@keyframes toastSlideIn {
  from {
    opacity: 0;
    transform: translateY(-20px) scale(0.9);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes toastSlideOut {
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateY(-12px) scale(0.92);
  }
}
```

**验收标准**：
- 连续调用 3 次 `showToast` 可看到 3 条 Toast 垂直堆叠
- 每条 Toast 独立自动消失（2.5s 后）
- 点击任意 Toast 可立即关闭
- Toast 间不重叠、间距均匀（gap: 8px）
- 页面仅有一个 `.toast-stack` 容器

---

### T-P2-03 体力闪烁

**目标**：体力 < 20 时，体力值显示红色脉冲动画。

**修改文件**：
- `src/ui/render.js` — `renderResources()` 函数
- `styles.css` — 新增动画

**实现细节**：

#### render.js 修改

`renderResources()`（第 79-82 行），当前体力显示：
```js
<div class="resource-pill stamina-pill"><span>体力恢复</span><strong class="stamina-countdown" data-countdown="true">${fmt(resources.stamina)}/120</strong></div>
```

改为：
```js
<div class="resource-pill stamina-pill">
  <span>体力恢复</span>
  <strong class="stamina-countdown${(resources.stamina || 0) < 20 ? ' pulse-warn' : ''}" data-countdown="true">${fmt(resources.stamina)}/120</strong>
</div>
```

> 注意：`resources` 参数来自 `checkedState.resources`，但体力实际存储在 `state.player.stamina`。需确认数据源一致性。建议在 `renderResources` 调用处统一传入。

#### styles.css 新增

```css
/* ===== P2-03 体力闪烁 ===== */
.stamina-countdown.pulse-warn {
  animation: staminaPulse 0.8s ease-in-out infinite;
}

@keyframes staminaPulse {
  0%, 100% {
    color: #ef4444;
    text-shadow: 0 0 4px rgba(239, 68, 68, 0.5);
  }
  50% {
    color: #fca5a5;
    text-shadow: 0 0 12px rgba(239, 68, 68, 0.8);
  }
}
```

**验收标准**：
- 体力 >= 20 时无动画（正常显示）
- 体力 < 20 时，体力数值红色脉冲（0.8s 周期，持续循环）
- 体力恢复到 >= 20 后动画自动停止

---

### T-P2-04 Boss 主题

**目标**：Boss 关（`stage % 10 === 0`，即第 10/20/30... 关），战斗面板边框改为暗金/红色主题，区别于普通关卡。

**修改文件**：
- `src/ui/panels/battle.js` — `renderBattle()` 第 34 行
- `styles.css` — 新增 `.battle-panel.boss-theme` 样式

**实现细节**：

#### battle.js 修改

`renderBattle()` 中战斗面板的渲染（第 34 行），当前：
```js
return `<section class="panel battle-panel">
```
改为：
```js
const bossClass = (stage % 10 === 0) ? ' boss-theme' : '';
return `<section class="panel battle-panel${bossClass}">
```

同时在 `updateBattlePanel()` 中同步更新 class：
```js
// 在 updateBattlePanel 函数开头，第 113-115 行之后新增：
const stage = b.stage || (app.state.progress?.currentStageId || 1);
const isBossStage = stage % 10 === 0;
panel.classList.toggle('boss-theme', isBossStage);
```

#### styles.css 新增

```css
/* ===== P2-04 Boss 主题 ===== */
.battle-panel.boss-theme {
  border: 2px solid rgba(255, 68, 68, 0.6);
  border-image: linear-gradient(135deg, #8b0000, #b8860b, #8b0000) 1;
  box-shadow: 0 0 20px rgba(255, 68, 68, 0.2), 0 0 40px rgba(184, 134, 11, 0.1);
  background: linear-gradient(180deg, rgba(139, 0, 0, 0.1), var(--panel));
}

.battle-panel.boss-theme .panel-heading h2 {
  color: #ff6b6b;
  text-shadow: 0 0 10px rgba(255, 68, 68, 0.4);
}

.battle-panel.boss-theme .battle-progress span {
  background: linear-gradient(90deg, #8b0000, #ffd700);
  box-shadow: 0 0 12px rgba(255, 215, 0, 0.5);
}
```

**验收标准**：
- 第 10/20/30 关战斗面板显示暗金/红色边框（`border-image` 渐变）
- Boss 关卡标题为深红色，带发光效果
- 进度条变为暗红→金色渐变
- 普通关卡（stage % 10 ≠ 0）无变化
- `updateBattlePanel` 自动战斗中 class 正确切换

---

### T-P2-05 面板过渡

**目标**：切换 Tab 时内容区 fadeIn 过渡动画。

**现状**：`styles.css:368-370` 已定义：
```css
.tab-panel {
  animation: fadeIn 0.35s ease-out;
}
```
但 `renderTabPanel()` 直接返回面板 HTML，未包裹带 `tab-panel` class 的容器。

**修改文件**：
- `src/ui/render.js` — `renderTabPanel()` 函数
- 可选微调 `styles.css`

**实现细节**：

#### render.js 修改

`renderTabPanel()`（第 98-109 行），当前：
```js
function renderTabPanel(app, activeTab) {
  const state = app.state;
  if (activeTab === "battle") return renderBattle(state);
  if (activeTab === "heroes") return renderHeroes(state, app);
  // ...
  return renderHome(state, app);
}
```

改为：
```js
function renderTabPanel(app, activeTab) {
  const state = app.state;
  let content;
  if (activeTab === "battle") content = renderBattle(state);
  else if (activeTab === "heroes") content = renderHeroes(state, app);
  else if (activeTab === "equip") content = renderEquipment(state);
  else if (activeTab === "buildings") content = renderBuildings(state);
  else if (activeTab === "pets") content = renderPets(state);
  else if (activeTab === "bonds") content = renderBonds(state);
  else if (activeTab === "leaderboard") content = renderLeaderboard(state, app.rankings);
  else if (activeTab === "cloud") content = renderCloudSave(state, app);
  else content = renderHome(state, app);
  return `<div class="tab-panel">${content}</div>`;
}
```

> 注意：renderBattle 返回的是 `<section class="panel battle-panel">`，外层包裹 `<div class="tab-panel">` 即可触发已有动画。

#### styles.css

现有 `.tab-panel` 定义无需修改（已满足需求）：
```css
.tab-panel {
  animation: fadeIn 0.35s ease-out;
}
```

可增量添加 `will-change` 优化性能：
```css
.tab-panel {
  animation: fadeIn 0.35s ease-out;
  will-change: opacity, transform;
}
```

**验收标准**：
- 切换任意 Tab 时，内容区从下方淡入（translateY(12px) → 0 + opacity 0 → 1）
- 动画时长 0.35s，体验流畅
- `.content-stack` 保持不变，内部面板有过渡

---

### T-P2-06 金币飘散

**目标**：战斗结算弹窗中，银两数字跳动（number-jump 效果）+ 金币粒子飘散动画。

**修改文件**：
- `src/ui/panels/battle.js` — 胜利弹窗的银两行（第 75 行）+ 新增粒子逻辑
- `styles.css` — 新增粒子动画 @keyframes

**实现细节**：

#### battle.js 修改

胜利弹窗中银两奖励行（第 75 行），当前：
```js
if (result.rewards?.silver) rewards.push(`<div class="modal-reward-item"><span>💰 银两</span><strong style="color:#fbbf24">+${fmt(result.rewards.silver)}</strong></div>`);
```

改为：
```js
if (result.rewards?.silver) rewards.push(`<div class="modal-reward-item silver-reward"><span>💰 银两</span><strong class="silver-amount number-jump-inline">+${fmt(result.rewards.silver)}</strong></div>`);
```

弹窗 body 增加粒子容器：
```js
const bodyHtml = (rewards.length
  ? `<div class="modal-rewards">${rewards.join('')}</div><div class="coin-particle-container"></div>`
  : '<p style="text-align:center;color:#aaa">战斗胜利！</p>');
```

弹窗渲染后触发粒子：
```js
// showModal 之后
setTimeout(() => {
  spawnCoinParticles(app);
}, 100);
```

新增辅助函数：
```js
function spawnCoinParticles(app) {
  const container = app.root.querySelector('.coin-particle-container');
  if (!container) return;
  const count = 12;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('span');
    particle.className = 'coin-particle';
    particle.style.left = Math.random() * 80 + 10 + '%';
    particle.style.animationDelay = Math.random() * 0.4 + 's';
    particle.style.animationDuration = (1.2 + Math.random() * 0.8) + 's';
    particle.textContent = ['🪙', '💰', '✨'][Math.floor(Math.random() * 3)];
    particle.style.fontSize = (14 + Math.random() * 18) + 'px';
    fragment.appendChild(particle);
  }
  container.appendChild(fragment);
  // 粒子自动清理：动画结束后移除容器
  setTimeout(() => container.remove(), 2500);
}
```

#### styles.css 新增

```css
/* ===== P2-06 金币飘散 + 数字跳动 ===== */

/* 银两行高亮 */
.modal-reward-item.silver-reward {
  background: rgba(251, 191, 36, 0.12);
  border: 1px solid rgba(251, 191, 36, 0.25);
}

/* 银两数字跳动 */
.silver-amount.number-jump-inline {
  display: inline-block;
  animation: silverBounce 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes silverBounce {
  0% { transform: scale(1); color: #fbbf24; }
  30% { transform: scale(1.3); color: #ffd700; }
  60% { transform: scale(0.9); color: #fbbf24; }
  100% { transform: scale(1); color: #fbbf24; }
}

/* 粒子容器 */
.coin-particle-container {
  position: relative;
  height: 80px;
  overflow: hidden;
  pointer-events: none;
}

/* 粒子 */
.coin-particle {
  position: absolute;
  bottom: 0;
  animation: coinFloat 2s ease-out forwards;
  opacity: 0;
  pointer-events: none;
}

@keyframes coinFloat {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.5) rotate(0deg);
  }
  15% {
    opacity: 1;
    transform: translateY(-10px) scale(1.1) rotate(15deg);
  }
  60% {
    opacity: 0.8;
    transform: translateY(-60px) scale(1) rotate(-20deg);
  }
  100% {
    opacity: 0;
    transform: translateY(-100px) scale(0.4) rotate(45deg);
  }
}
```

**验收标准**：
- 胜利弹窗中银两数值从小到大弹性动画（0.6s）
- 银两行有金色背景高亮
- 银两下方出现 12 个金币/闪光粒子，从底部向上飘散消失
- 粒子随机分布，大小/延迟/速度各不相同
- 普通奖励行（粮草、经验等）不受影响
- 粒子在 2.5s 后自动清理 DOM

---

## 3. CSS 动效规范总表

| @keyframes 名称 | duration | easing | iteration | 用途 | 所属任务 |
|----------------|----------|--------|-----------|------|----------|
| `critFlash` | 0.6s | ease-in-out | 3 | 暴击行红金闪烁 | T-P2-01 |
| `toastSlideIn` | 0.35s | cubic-bezier(0.34, 1.56, 0.64, 1) | 1 | Toast 弹性入场 | T-P2-02 |
| `toastSlideOut` | 0.3s | ease-in | 1 | Toast 退场 | T-P2-02 |
| `staminaPulse` | 0.8s | ease-in-out | infinite | 低体力红色脉冲 | T-P2-03 |
| `fadeIn` | 0.35s | ease-out | 1 | Tab 面板过渡（已有） | T-P2-05 |
| `silverBounce` | 0.6s | cubic-bezier(0.34, 1.56, 0.64, 1) | 1 | 银两数字弹性跳动 | T-P2-06 |
| `coinFloat` | 1.2-2.0s | ease-out | 1 | 金币粒子飘散 | T-P2-06 |

**已有动画复用**：
- `fadeIn` — Tab 过渡（T-P2-05），无需新增
- `numberJump` — 资源栏数值跳动（已有）
- `slideUp` / `slideDown` — 弹窗动画（已有）

---

## 4. 任务实现顺序

推荐按依赖关系和影响范围排序：

```
第1步: T-P2-05 面板过渡 ─── 改动最小（1行），为后续验证提供视觉反馈
第2步: T-P2-01 暴击高亮 ─── 战斗核心体验，可立即结合战斗测试
第3步: T-P2-03 体力闪烁 ─── 独立功能，CSS only
第4步: T-P2-04 Boss主题    ─── 依赖 stage 计算，可结合暴击测试
第5步: T-P2-02 Toast修正   ─── 全局组件改动，影响面较大，需回归验证
第6步: T-P2-06 金币飘散    ─── 依赖战斗结算弹窗，DOM 操作较多
```

---

## 5. 文件改动清单

| 文件 | T-P2-01 | T-P2-02 | T-P2-03 | T-P2-04 | T-P2-05 | T-P2-06 |
|------|---------|---------|---------|---------|---------|---------|
| `src/ui/panels/battle.js` | modified | — | — | modified | — | modified |
| `src/ui/components.js` | — | modified | — | — | — | — |
| `src/ui/render.js` | — | — | modified | — | modified | — |
| `styles.css` | +15行 | +50行 | +15行 | +25行 | 0 | +60行 |

---

## 6. 验收矩阵

| 编号 | 验收项 | 预期结果 |
|------|--------|----------|
| AC-01 | 暴击行显示红色闪烁 | 战斗日志中 `【暴击】` 行 3 次红金闪烁后常驻红色 |
| AC-02 | 多条 Toast 堆叠 | 连续调用可看到多条 Toast，不覆盖 |
| AC-03 | Toast 2.5s 消失 | 单条 Toast 约 2.5s 后自动消失 |
| AC-04 | 体力 < 20 脉冲 | 体力不足时体力值红色循环脉冲 |
| AC-05 | 体力 >= 20 正常 | 体力恢复后动画自动停止 |
| AC-06 | Boss 关卡主题 | 第 10/20/30 关面板暗金红边框 + 标题发光 |
| AC-07 | 普通关卡不变 | 第 1-9 关面板无 boss 主题 |
| AC-08 | Tab 切换过渡 | 任意 Tab 切换内容区 fadeIn 动画 |
| AC-09 | 结算银两跳动 | 胜利弹窗中银两数字弹性跳动 |
| AC-10 | 金币粒子飘散 | 结算弹窗底部出现 12 个粒子向上飘散 |
| AC-11 | 粒子自动清理 | 粒子动画结束后 DOM 移除 |
| AC-12 | 非暴击行不变 | 普通战斗日志行仍为绿色 terminal 风格 |

---

## 附录：关键技术决策

### A. 暴击检测方式
不修改 battle 系统层，前端通过日志字符串匹配 `includes("【暴击】")` 判定。优势：零侵入、性能无影响。

### B. Toast 容器单例
使用 `querySelector('.toast-stack')` 查找或创建容器，确保全局只有一个容器。插入使用 `insertBefore`（最新在上）。

### C. 体力数据一致性
注意 `renderResources` 接收的 `resources` 可能不含体力。需要确保数据源一致。当前代码中 `resources.stamina` 的获取路径待确认（可能在 `state.resources.stamina` 或需从 `state.player.stamina` 映射）。

### D. Boss 关卡判定
`stage % 10 === 0` 的 stage 取自 `battle.stage || progress.currentStageId`。确认 battle 系统中 stage 在 boss 关卡时传入正确值即可。

### E. 粒子 DOM 清理
使用 `setTimeout(..., 2500)` 延迟移除 `.coin-particle-container`，确保粒子动画完整播放后清理，避免内存泄漏。
