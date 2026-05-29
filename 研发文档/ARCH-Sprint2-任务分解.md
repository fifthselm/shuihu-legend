# 《水浒好汉传》Sprint 2 架构审查与任务分解

**文档版本：** V1.0  
**创建日期：** 2026-05-25  
**创建者：** 高见远（架构师）  
**输入：** PM-完善方案-Sprint2.md / ARCH-架构设计与任务分解-V1.5.6.md / ui.js(983行) / styles.css(1171行) / battle.js(317行)  
**约束：** 只改 `src/ui.js` 和 `styles.css`，系统层不动

---

## 一、架构审查意见

### 1.1 ui.js 结构问题

| 问题 | 位置 | 严重度 | 说明 |
|------|------|--------|------|
| **单体巨型文件** | 全文件 983 行 | 🔴 P0 | 所有渲染函数（10个面板）+ 事件绑定（460行）+ Toast/对话框 = 一个文件。每增加一个面板就会增加 50-200 行，Sprint 2 完成后预计超过 1300 行，不可维护 |
| **renderHome 职责过重** | L167-219 | 🔴 P0 | 函数渲染了 7 个 section（关卡推荐→战力/离线→挂机→建筑→快速操作→存档→战斗面板），在末尾拼接 `renderBattle(state)`（L218），将战斗面板嵌入首页 |
| **无弹窗/模态框体系** | 全局 | 🔴 P0 | showToast（L474-486）用内联 style + `position:fixed` 临时方案；showCloudSaveDialog（L488-521）用相同模式。无统一的 overlay 创建/销毁机制 |
| **事件绑定无委托** | L524-981 | 🟡 P1 | 每个按钮独立 `querySelector` 绑定，页面重渲染后需重新绑定全部事件。虽然 bindEvents 在每次 render 后调用，但效率低且容易漏绑 |
| **数据流方向不清** | 全局 | 🟡 P1 | 部分函数在渲染 HTML 时同时做了数据查询（如 L244 `getHeroes(state).sort()`），部分事件处理中直接修改 app.state 再调 app.setState()。没有明确的 render(state) → event → dispatch(action) → setState → render 单向循环 |
| **硬编码数据** | L30-36 | 🟢 P2 | RECRUIT_POOL 是 6 个好汉的硬编码数组，未从 heroes.json 读取 |

### 1.2 函数组织问题

```
当前 ui.js 函数列表（按出现顺序）：
  renderMain / renderBottomTabs / renderResources / renderCardBar
  renderTabPanel → 分发到 8 个面板渲染函数
  renderCloudSave / renderHome / renderBattle / renderHeroes
  renderBuildings / renderEquipment / renderPets / renderSynthesizeCandidates
  renderBonds / renderLeaderboard / showToast / showCloudSaveDialog
  bindEvents(460行，包含 20+ 个事件处理器 + updateBattlePanel/updateResourceBar/scheduleAuto/startAuto/stopAuto)
  fmt
```

- 面板渲染函数按面板分拆，命名一致 `renderXxx`，这点合理
- **但 bindEvents 把所有事件揉在一起**（战斗/装备/好汉/建筑/宠物/存档/排行），任何面板的事件修改都需要在 460 行函数中定位
- 缺少 `renderModal` / `renderOverlay` 等通用组件函数

### 1.3 事件绑定模式

```js
// 当前模式：每个页面重渲染后，对所有按钮重新绑定
app.root.querySelectorAll("[data-action='upgrade-hero']").forEach(btn => {
  btn.addEventListener("click", () => { ... });
});
```

**问题：**
- 每个操作独立绑定，无委托（delegation）
- 如果一个面板有 50 个按钮，就要遍历 50 次
- 事件处理器闭包引用了当时的 app 引用，虽然当前 `app` 是全局变量所以没问题，但架构上不干净

**改进建议：** Sprint 2 条件下受限于"不改动系统层+不拆模块"约束，建议在 bindEvents 内对 `.content-stack` 做**事件委托**，减少 `querySelectorAll` 调用次数：

```js
// 入口委托（Mock，非最终实现）
app.root.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  // 分发到 actionMap[action](app, btn)
});
```

### 1.4 性能问题

| 问题 | 影响 | Sprint 2 是否处理 |
|------|------|------------------|
| 全量重渲染（每次操作后 `app.render()` 重建整个 DOM） | 960+ 行 HTML 重新生成 + innerHTML 替换，移动端可能有感知闪烁 | 否（需架构重构） |
| 好汉面板 108 个好汉全部渲染 | 目前仅 28 个 ≈ 无影响，108 个时需虚拟滚动 | 否（留 Sprint 3） |
| 无 DOM diff | 全量替换导致所有 CSS 动画重新触发 | 否 |
| 自动推图每秒 1 次局部更新（updateBattlePanel + updateResourceBar） | 已优化 ✓，不重绘全文 | 保持 |

### 1.5 架构改进建议摘要

1. **立即执行（本次 Sprint 2）：**
   - 建立统一的弹窗/overlay 系统（`showModal(title, bodyHtml, buttons[])` 函数）
   - 重构 bindEvents 为委托模式
   - renderHome 删除嵌入的战斗面板

2. **延后执行（Sprint 3）：**
   - ui.js 拆分为 `src/ui/` 目录（per ARCH-V1.5.6 Phase D）
   - 引入简单的事件总线或 action 分发器
   - 装备强化的 stat 计算从硬编码 `×1.1` 改为配置驱动

---

## 二、实现方案

### 2.1 弹窗/模态框体系（P0 依赖）

**方案：** 新建通用函数 `showModal(app, config)`（在 ui.js 内），不新建文件。

```js
// 概念签名（具体实现见任务 T-P0-BASE）
showModal(app, {
  type: "slide-up",       // slide-up | center | toast
  theme: "victory",        // victory | defeat | warning | default
  title: "关卡通关！",
  body: "<div>奖励HTML</div>",
  buttons: [
    { text: "继续征讨", action: "continue", primary: true },
    { text: "回山寨", action: "home" }
  ],
  autoClose: 3000,         // 0 = 不自动关闭
  onAction: (action) => { ... }
});
```

**CSS 方案：**
- Overlay 层：`position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:900`
- 弹窗容器：`position:fixed; bottom:0; left:0; right:0; z-index:901`
- 滑入动画：`@keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }`
- 时长：300ms `cubic-bezier(0.4, 0, 0.2, 1)`
- victory 主题：金色边框 `#fbbf24`
- defeat 主题：红色边框 `#ef4444`
- warning 主题：橙色边框 `#fb923c`

### 2.2 P0-01 首页重构方案

**核心操作：**
1. 删除 `renderHome` 末尾的 `${renderBattle(state)}`（L218）
2. 合并"总战力" + "离线时间" → 双列卡片，增加离线收益预估
3. "快速操作"文字板块 → 3 个图标快捷入口（`data-tab` 跳转）
4. "山寨建筑"section → 只显示最近 2 个建筑 + "全部管理"按钮
5. "存档信息" → 删除，移至头部"存档"标签
6. 新增"最近战斗简报"折叠区（读取最近 1 条 `state.battle.reports`）

**CSS 新增：**
- `.home-shortcuts` — 3 列图标网格
- `.home-battle-brief` — 折叠简报卡片（可展开）
- `.home-building-preview` — 缩略建筑卡片

### 2.3 P0-02 战斗结算弹窗方案

**数据来源：** `tickBattle()` 返回 `{ phase, victory, rewards, stageResult, wave, totalWaves, newStage }`

**触发条件：**
```js
// 在 doBattleTick 中判断
if (result.phase === "done") {
  if (result.stageResult === "stage_clear") {
    showModal(app, { type: "slide-up", theme: "victory", ... });
  } else if (result.stageResult === "continue") {
    // 波次过渡：日志分隔线，非弹窗
  } else if (result.victory === false) {
    showModal(app, { type: "slide-up", theme: "defeat", ... });
  }
}
```

**波次过渡效果：** 战斗日志区插入分隔线 `<div class="battle-divider">—— 第 X/10 波通过，敌方增援正在赶来 ——</div>`，不弹窗。

### 2.4 P0-03 战力预警方案

**触发时机：** `data-action="battle-tick"` 点击后，`doBattleTick` 执行前

**逻辑：**
```js
const myPower = getPlayerPower(app.state);
const recommendedPower = currentStage * 350 + 200;
if (myPower < recommendedPower * 0.5) {
  showModal({ theme: "warning", title: "战力差距过大", ... });
  return; // 不进入战斗
} else if (myPower < recommendedPower * 0.7) {
  showModal({ theme: "warning", title: "推荐战力不足", ... });
  // 用户确认后才继续
}
```

### 2.5 P1-01 好汉面板增强方案

**变更范围：** `renderHeroes()` 函数

**新增：**
- 排序/筛选栏（HTML select 或按钮组，不新建组件）
- 展开详情区：四维属性（攻/智/体/魅）+ 技能描述 + 装备槽展示
- 数据来源：`heroes.json` 的 `skills` / `wis` / `con` / `cha` 字段

### 2.6 P1-02 装备穿戴弹窗方案

**变更范围：** `renderEquipment()` 的装备操作区 + bindEvents 中的装备穿戴事件

**方案：**
- 删除 `<select class="equip-select">` 下拉框
- 改为 `<button data-action="equip-select" data-equip-id="${e.id}">穿戴</button>`
- 点击后调用 `showModal` 弹出底部装备选择器（模拟 P0 的弹窗体系）
- 选择器内展示好汉列表（每行：头像+名称+装备槽状态），点击即穿戴

### 2.7 P1-03 数值跳变动画方案

**问题根因：** CSS 已定义 `.number-animate { animation: numberJump 0.4s ease-out; }`，但 JS 从未添加/移除该 class

**方案：**
- 在 `app.setState()` 调用前后，比较资源值变化
- 在 `updateResourceBar()` 中，将变化的数值 `<strong>` 添加 class `number-animate`
- 400ms 后自动移除（animationend 事件或 setTimeout）

### 2.8 其他 P1/P2 方案

| 任务 | 方案 |
|------|------|
| P1-04 羁绊折叠 | 在 `renderBonds()` 内按激活/部分/未激活分组，默认折叠后两组，用 `<details>` 或 CSS class 控制展开 |
| P1-05 建筑去重 | 修改首页 `renderHome` 中建筑 section 为概览模式（仅显示加成汇总） |
| P1-06 资源栏增强 | `renderResources()` 支持体力倒计时 + 战力实时显示 |
| F-04 每日签到 | 新的 `renderCheckIn()` 渲染函数 + `data-action="check-in"` 事件绑定 |
| F-05 新手引导 | 新的 `showTutorial(app, step)` 函数，遮罩层 + 高亮目标 + 引导文字 |

---

## 三、任务分解

> 任务编排原则：P0 优先，建立基础设施后 P1/P2 可并行。

### 前置任务：基础设施

| ID | 任务 | 文件 | 涉及函数 | 前置 | 预估行数 | 验收标准 |
|----|------|------|----------|------|----------|----------|
| **T-P0-BASE** | **建立弹窗体系 `showModal()`** | ui.js + styles.css | 新增 `showModal(app, config)` + CSS `.modal-overlay` `.modal-slide-up` `.modal-victory` `.modal-defeat` `.modal-warning` + `@keyframes slideUp/slideDown` | 无 | +120 JS +60 CSS | `showModal()` 可创建/销毁 overlay → 弹出滑入动画 → 按钮回调正确 → autoClose 生效 |

---

### Phase 1：P0 任务（阻塞体验，必须完成）

| ID | 任务 | 文件 | 涉及函数 | 前置 | 预估行数 | 验收标准 |
|----|------|------|----------|------|----------|----------|
| **T-P0-01** | **首页重构** | ui.js + styles.css | 修改 `renderHome()`：删除战斗面板嵌入/合并战力离线卡片/图标快捷入口/建筑概览/存档信息移除/新增战斗简报折叠；新增 CSS `.home-shortcuts` `.home-battle-brief` `.home-building-summary` | T-P0-BASE | ~80 重写 JS +50 CSS | 首页 ≤1.5 屏；核心操作首屏可见；战斗面板不出现在首页 |
| **T-P0-02** | **战斗结算弹窗** | ui.js + styles.css | 修改 `doBattleTick()` 内的 phase==='done' 分支：调用 `showModal` 展示胜利/失败/波次过渡；CSS 新增 `.battle-divider` | T-P0-BASE | +40 JS +30 CSS | 波次通关弹 3s 自动关闭；失败弹窗不自动关闭；弹窗有滑入动画 |
| **T-P0-03** | **战力预警** | ui.js | 修改 `doBattleTick()` 入口：战力检查 → `showModal` 警告弹窗；自动模式跳过检查 | T-P0-BASE | +30 JS | 战力<50%弹警告且阻断；<70%弹确认；弹窗含我方/推荐战力对比 |
| **T-P0-04** | **事件委托重构** | ui.js | 修改 `bindEvents()`：用事件委托替代逐个 `querySelectorAll`；提取事件处理函数映射表 | 无（可与 P0-01 并行） | ~100 重写 JS | 所有现有事件正常工作；点击无响应区域不报错 |

### Phase 2：P1 任务（提升体验，尽量完成）

| ID | 任务 | 文件 | 涉及函数 | 前置 | 预估行数 | 验收标准 |
|----|------|------|----------|------|----------|----------|
| **T-P1-01** | **好汉面板增强** | ui.js + styles.css | 修改 `renderHeroes()`：排序/筛选栏 + 展开详情（四维+技能+装备槽）；新CSS `.hero-detail-expanded` `.sort-filter-bar` | 无 | +80 JS +40 CSS | 排序/筛选可用；展开后四维+技能可见 |
| **T-P1-02** | **装备穿戴弹窗** | ui.js + styles.css | 修改 `renderEquipment()` 删除 `<select>` 改为穿戴按钮；bindEvents 新增 `equip-select` → `showModal` 好汉选择器；CSS `.equip-selector-item` | T-P0-BASE | +50 JS +30 CSS | 穿戴 ≤2 次点击；底部弹窗展示好汉列表；穿戴后有日志反馈 |
| **T-P1-03** | **数值跳变动画** | ui.js | 修改 `updateResourceBar()` 和 `app.setState()` 调用点：比较新旧值 → 添加 `.number-animate` class → animationend 移除 | T-P0-01 | +30 JS | 升级/穿戴/领取收益后数值跳变；动画 400ms |
| **T-P1-04** | **羁绊面板折叠** | ui.js + styles.css | 修改 `renderBonds()`：分组渲染（激活/部分/未激活）+ 折叠展开逻辑；CSS `.bond-group-toggle` | 无 | +40 JS +20 CSS | 默认显示 ≤6 个羁绊；折叠区有展开/折叠切换 |
| **T-P1-05** | **建筑首页去重** | ui.js | 修改 `renderHome()` 中的建筑 section → 概览模式 | T-P0-01 | -30 删减 JS | 首页不展示单个建筑升级按钮；仅显示"已建 X/9 · 总加成" |
| **T-P1-06** | **资源栏增强** | ui.js + styles.css | 修改 `renderResources()`：5 项布局 + 体力倒计时 + 战力实时；CSS `.resource-bar-enhanced` | 无 | +30 JS +15 CSS | 体力倒计时每秒更新；战力实时变化 |
| **T-P1-07** | **每日签到系统** | ui.js + styles.css | 新增 `renderCheckIn(state)` + bindEvents 签到事件；CSS `.checkin-calendar` | T-P0-BASE | +60 JS +50 CSS | 7 天日历可见；签到后日期标记金色 ✓；连续天数正确 |
| **T-P1-08** | **新手引导** | ui.js + styles.css | 新增 `showTutorial(app, step)` + 遮罩/高亮/引导文字逻辑；CSS `.tutorial-overlay` `.tutorial-spotlight` `.tutorial-bubble` | T-P0-BASE + T-P0-02 | +80 JS +60 CSS | 前 3 关各弹 1 条引导；遮罩不阻断操作；点击其他地方可跳过 |

### Phase 3：P2 任务（锦上添花）

| ID | 任务 | 文件 | 涉及函数 | 前置 | 预估行数 | 验收标准 |
|----|------|------|----------|------|----------|----------|
| **T-P2-01** | 战斗日志暴击高亮 | ui.js + styles.css | 修改 `renderBattle` + `updateBattlePanel`：日志中暴击行红色加粗；CSS `.log-crit` | 无 | +10 JS +10 CSS | 暴击日志红色显示 |
| **T-P2-02** | Toast 位置修正 | ui.js + styles.css | 修改 `showToast()`：用 CSS `.toast-container` 替代内联 style；使用 `safe-area-inset-bottom` | 无 | ~15 JS +15 CSS | Toast 在安全区域内显示 |
| **T-P2-03** | 体力不足红色闪烁 | ui.js + styles.css | 修改 `renderResources()`：体力≤5 时添加 `.stamina-low` class；`@keyframes staminaBlink` | T-P1-06 | +10 JS +15 CSS | 体力≤5 时数字红色闪烁 |
| **T-P2-04** | Boss 关卡暗红主题 | ui.js + styles.css | 修改 `renderBattle`：Boss 波添加 `.boss-wave` class；CSS 暗红背景 + 大号血条 | 无 | +15 JS +25 CSS | Boss 关卡背景变红 |
| **T-P2-05** | 面板切换过渡动画 | styles.css | 新增 `@keyframes slideInLeft/slideOutLeft`；修改 `.content-stack` 子节点动画 | 无 | +30 CSS | Tab 切换有滑入/滑出效果 |
| **T-P2-06** | 离线收益金币飘散 | ui.js + styles.css | 修改 `claim-idle` 事件：生成 6 个 ✨ 粒子飞向资源栏；CSS `@keyframes coinFly` | 无 | +30 JS +30 CSS | 领取后粒子动画可见 |

### 依赖关系图

```
T-P0-BASE（弹窗体系）
  ├── T-P0-01（首页重构） ─── T-P0-04（事件委托）[可并行]
  ├── T-P0-02（战斗结算）
  ├── T-P0-03（战力预警）
  ├── T-P1-02（装备穿戴弹窗）
  ├── T-P1-07（每日签到）
  └── T-P1-08（新手引导）

T-P0-01 ─── T-P1-03（数值动画）
       ├── T-P1-05（建筑去重）

无依赖可并行：
  ├── T-P1-01（好汉增强）
  ├── T-P1-04（羁绊折叠）
  ├── T-P1-06（资源栏增强）
  ├── T-P2-01 ~ T-P2-06（P2 各项均可并行）
```

---

## 四、共享约定

### 4.1 CSS 变量命名

Sprint 2 新增以下 CSS 变量（追加到 `:root`）：

```css
/* 弹窗相关 */
--modal-overlay-bg: rgba(0, 0, 0, 0.65);
--modal-bg: /* 继承 --bg */;
--modal-radius: 16px 16px 0 0;
--modal-victory-border: #fbbf24;
--modal-defeat-border: #ef4444;
--modal-warning-border: #fb923c;

/* 动画时长 */
--anim-fast: 200ms;
--anim-normal: 300ms;
--anim-slow: 400ms;
--anim-ease-smooth: cubic-bezier(0.4, 0, 0.2, 1);
```

### 4.2 动效 class 命名

统一前缀 `anim-`，语义化命名：

| Class | 用途 | 动画 |
|-------|------|------|
| `.anim-slide-up` | 弹窗从底部滑入 | translateY(100%)→0, 300ms |
| `.anim-slide-down` | 弹窗滑出消失 | translateY(0)→100%, 300ms |
| `.anim-fade-in` | 元素淡入 | opacity 0→1, 300ms |
| `.anim-number-jump` | 数值跳变 | scale 1→1.12→1, color 变金, 400ms |
| `.anim-blink` | 警告闪烁 | opacity 交替, 1s 循环 |
| `.anim-shake` | Boss 震动 | translateX ±3px, 3次, 300ms |
| `.anim-particle` | 粒子飞散 | translate + opacity 变化, 600ms |

### 4.3 事件绑定模式

**Sprint 2 采用事件委托 + action 映射表：**

```js
// ui.js bindEvents 内的 actionMap
const ACTION_HANDLERS = {
  "battle-tick": (app, btn) => { /* ... */ },
  "battle-auto": (app, btn) => { /* ... */ },
  "claim-idle": (app, btn) => { /* ... */ },
  "upgrade-hero": (app, btn) => { /* ... */ },
  // ...
};

// 委托入口（挂载到 .phone-frame 或 #app）
app.root.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const handler = ACTION_HANDLERS[btn.dataset.action];
  if (handler) handler(app, btn);
});
```

**change 事件单独委托**（如装备选择器）：
```js
app.root.addEventListener("change", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  // 处理 select 变更
});
```

### 4.4 data-* 属性约定

| 属性 | 用途 | 示例 |
|------|------|------|
| `data-action` | 标识可交互元素 | `data-action="equip-select"` |
| `data-hero-id` | 好汉 ID | `data-hero-id="song_jiang"` |
| `data-equip-id` | 装备 ID | `data-equip-id="eq_001"` |
| `data-building-id` | 建筑 ID | `data-building-id="tiejiang"` |
| `data-tab` | Tab 切换 | `data-tab="heroes"` |
| `data-modal` | 弹窗按钮回调标识 | `data-modal="continue"` |
| `data-tutorial-step` | 引导步骤 | `data-tutorial-step="1"` |

---

## 五、风险提示

### 5.1 ui.js 单文件膨胀风险

| 风险 | 当前 | Sprint 2 预估 | 缓解措施 |
|------|------|--------------|----------|
| 文件行数 | 983 行 | 1200-1400 行 | 事件委托减少 100+ 行重复绑定代码；删除 renderHome 的冗余 section 可减 30 行 |
| 函数数量 | ~25 个 | ~30 个 | 新函数用统一前缀（`showModal` / `renderXxx` / `handleXxx`）避免命名冲突 |
| 可读性 | 中 | 低 | **强烈建议 Sprint 2 结束后立即做 Phase D 模块拆分**（按 ARCH-V1.5.6 的 D1-D5 计划） |
| Git 合并冲突 | 低 | 高 | P0 任务全部改 `renderHome` 和 `bindEvents`，多人协作时必须分工明确 |

**底线：** Sprint 2 交付后 ui.js 不超过 1400 行。超过此线则必须在 Sprint 2 内做模块拆分。

### 5.2 CSS 冲突风险

| 风险 | 说明 | 缓解措施 |
|------|------|----------|
| **弹窗 overlay z-index 冲突** | `showToast` z-index:1000，新弹窗 z-index:900，如果同时出现 toast 会盖住弹窗 | 统一 z-index 层级：overlay=900, modal=901, toast=1000 |
| **`.number-animate` 已存在** | styles.css L331 已有 `.number-animate` 定义但从未使用，本次启用时可能与其他 `.resource-pill strong` 样式冲突 | 仅对 `.resource-pill .number-animate` 生效，已有的动画 keyframes 保持不变 |
| **`.anim-*` 前缀冲突** | 已存在 `@keyframes fadeIn`（无前缀），Sprint 2 新增 `.anim-fade-in`（有前缀） | 两个并存不冲突；长期建议统一使用 `.anim-` 前缀 |
| **战斗面板样式冲突** | `renderHome` 删除嵌入的 `renderBattle` 后，如果战斗面板的 CSS 依赖首页的某些父级选择器，可能出现布局错乱 | 战斗面板现有 `.battle-panel` class 独立，不依赖首页父级 |
| **移动端安全区** | Toast 新增 `safe-area-inset-bottom` 后，在无刘海设备上可能产生多余间距 | 使用 `max(80px, calc(80px + env(safe-area-inset-bottom, 0px)))` 兜底 |

### 5.3 数据兼容性风险

| 风险 | 说明 | 缓解措施 |
|------|------|----------|
| **heroes.json 字段缺失** | P1-01 好汉详情需要 `skills` / `wis` / `con` / `cha` 字段，如果 heroes.json 中这些字段缺失会报错 | 渲染时做 `hero.skills || []` / `hero.wis || 0` 兜底 |
| **state.battle.reports 为空** | P0-01 首页战斗简报折叠依赖 `state.battle.reports`，首次游戏时为空 | 显示"暂无战斗记录"占位 |
| **签到数据字段** | F-04 需要 `state.player.checkInDays`，当前 state 无此字段 | 在 `systems/state.js` 的 `normalizeState` 中添加默认值 `checkInDays: 0`；但系统层不修改的约束下，可在 ui.js 初始化时兜底 |

### 5.4 性能风险

| 风险 | 说明 | 缓解措施 |
|------|------|----------|
| **事件委托误触发** | 弹窗内点击"继续"按钮时，如果 overlay 层也有 click 事件委托，可能触发两次 | overlay 层用 `e.stopPropagation()` 或 `e.target === e.currentTarget` 判断 |
| **animationend 未触发** | T-P1-03 数值跳变依赖 `animationend` 事件，如果动画被中断（页面重渲染），class 可能残留 | 增加 `setTimeout` 兜底清理，300ms 后强制移除 class |
| **新手引导遮罩性能** | T-P1-08 用 `box-shadow` 实现高亮镂空效果，低端机型可能有性能问题 | 用 `border` + 半透明 `outline` 替代 `box-shadow` 方案 |

---

## 附录A：代码审查清单

Sprint 2 开发完成后逐项验证：

- [ ] `showModal()` 可同时支持胜利/失败/警告/确认 4 种主题
- [ ] 弹窗滑入动画 300ms，自动关闭如期执行
- [ ] 首页 `renderHome` 不再调用 `renderBattle`
- [ ] 事件委托正确处理所有现有 `data-action`
- [ ] 数值跳变动画在资源变化时触发，400ms 后恢复
- [ ] 好汉面板排序/筛选功能正常，四维属性+技能正确显示
- [ ] 装备穿戴弹窗 2 次点击内完成穿戴
- [ ] 羁绊面板折叠/展开正常工作
- [ ] 每日签到 7 天日历交互正确，断签逻辑正确
- [ ] 新手引导遮罩可被点击跳过
- [ ] 所有 Toast 在安全区域内显示
- [ ] 体力 ≤ 5 时数字红色闪烁
- [ ] Boss 关卡暗红主题正常切换
- [ ] 无 Console 报错
- [ ] 无 CSS 变量覆盖导致样式异常

---

## 附录B：预估总工时

| 阶段 | 任务数 | 预估 JS 行数 | 预估 CSS 行数 | 预估工时 |
|------|--------|-------------|--------------|----------|
| 基础设施 | 1 | +120 | +60 | 0.5 天 |
| P0（核心体验） | 4 | +250 重写 | +80 | 2 天 |
| P1（体验提升） | 8 | +380 | +230 | 3.5 天 |
| P2（锦上添花） | 6 | +110 | +125 | 1.5 天 |
| **合计** | **19** | **~860** | **~495** | **约 7.5 天** |

> 注：工时按 1 人日 = 8 小时估算。预估总行数包含改写、删减、新增的净变化。

---

> **文档结束** | 下一阶段：团队 Lead 分配任务到开发者
