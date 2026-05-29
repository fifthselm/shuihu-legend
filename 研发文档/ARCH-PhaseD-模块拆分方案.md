# 《水浒好汉传》Phase D：ui.js 模块化拆分架构方案

**版本：** V1.0  
**作者：** 高见远（架构师）  
**日期：** 2026-05-25  
**输入：** `src/ui.js`（1275行）+ `研发文档/ARCH-架构设计与任务分解-V1.5.6.md` + `src/main.js`

---

## 一、当前 ui.js 结构分析

### 1.1 整体概览

ui.js 共 **1275 行**，包含 1 个导出函数 (`createGameApp`) 和 25 个内部函数/变量。按职责分为 5 大类：

| 类别 | 函数数 | 行数范围 | 说明 |
|------|--------|----------|------|
| 常量/配置 | 3 个常量 + 1 个 RECRUIT_POOL | 14-58 | 模板数据 |
| 模块级状态 | 3 个变量 + 4 个 helper | 30-48 | 排序状态/签到/引导 |
| 渲染函数 | 15 个 | 60-567 | 全部面板 + 启动画面 |
| 组件/工具 | 5 个 | 570-671 | Toast/Modal/Dialog/fmt |
| 事件绑定 | 1 个主函数 + 8 个内部函数 + 1 个映射表 | 674-1275 | 委托事件 + 自动战斗 |

### 1.2 所有函数/变量清单（按行号）

| 名称 | 行号 | 类型 | 所属逻辑模块 | 外部依赖（import） |
|------|------|------|-------------|-------------------|
| `PRIMARY_TABS` | 14-21 | 常量数组 | 导航 | 无 |
| `HEADER_TABS` | 22-26 | 常量数组 | 导航 | 无 |
| `QUALITY_TEXT` | 27 | 常量对象 | 装备 | 无 |
| `_heroSortBy` | 30 | 变量 | 好汉排序 | 无 |
| `_heroSortDir` | 31 | 变量 | 好汉排序 | 无 |
| `_prevSilver` | 33 | 变量 | 资源动画 | 无 |
| `getCheckinState()` | 35-38 | 工具函数 | 签到 | localStorage |
| `saveCheckinState(cs)` | 39 | 工具函数 | 签到 | localStorage |
| `getTutorialState()` | 41-44 | 工具函数 | 新手引导 | localStorage |
| `markTutorialComplete(stage)` | 45-48 | 工具函数 | 新手引导 | localStorage |
| `RECRUIT_POOL` | 51-58 | 常量数组 | 招募 | 无 |
| `createGameApp(root, options)` | 60-81 | **导出函数** | 应用入口 | 全部 import |
| `renderBoot(state)` | 84-95 | 渲染函数 | 启动画面 | 无 |
| `renderMain(app)` | 98-116 | 渲染函数 | 主框架 | HEADER_TABS, renderResources, renderCardBar, renderTabPanel, renderBottomTabs |
| `renderBottomTabs(app)` | 119-123 | 渲染函数 | 导航 | PRIMARY_TABS |
| `renderResources(resources)` | 125-128 | 渲染函数 | 资源栏 | fmt |
| `renderCardBar(state)` | 130-142 | 渲染函数 | 月卡栏 | getCardBonus |
| `renderTabPanel(app, activeTab)` | 144-155 | 路由函数 | 面板路由 | 全部 panel 渲染函数 |
| `renderCloudSave(state, app)` | 158-185 | 渲染函数 | 云存档面板 | getAccount, getSaveLog |
| `renderHome(state, app)` | 188-235 | 渲染函数 | 首页面板 | getPlayerPower, getBuildings, calculateBuildingBonus, getCardBonus, fmt, renderCheckin |
| `renderBattle(state)` | 238-269 | 渲染函数 | 战斗面板 | getBattleLogs, getPlayerPower, fmt |
| `renderHeroes(state, app)` | 272-322 | 渲染函数 | 好汉面板 | getHeroes, getEquipment, getEquippedFrame, getEquippedTitle, calculateBondBonus, getActiveBonds, _heroSortBy, _heroSortDir, fmt |
| `renderBuildings(state)` | 325-339 | 渲染函数 | 建筑面板 | getBuildings, getBuildingLevel, getUpgradeCost, calculateBuildingBonus, fmt |
| `renderEquipment(state)` | 342-373 | 渲染函数 | 装备面板 | getEquipment, getHeroes, QUALITY_TEXT, fmt |
| `renderPets(state)` | 376-418 | 渲染函数 | 灵兽面板 | getAllPets, getPlayerPets, calculatePetBonus, getHeroes, QUALITY_COLORS, renderSynthesizeCandidates |
| `renderSynthesizeCandidates(playerPets)` | 420-436 | 渲染辅助 | 灵兽合成 | QUALITY_COLORS |
| `renderBonds(state)` | 439-502 | 渲染函数 | 羁绊面板 | getAllBonds, getActiveBonds, getPartialBonds, calculateBondBonus |
| `renderCheckin(state)` | 505-535 | 渲染函数 | 签到面板 | getCheckinState |
| `renderLeaderboard(state, rankings)` | 538-567 | 渲染函数 | 排行榜面板 | fmt |
| `showToast(app, message, duration)` | 570-582 | 工具函数 | 通用组件 | DOM API |
| `showCloudSaveDialog(app, cloudState)` | 584-617 | 工具函数 | 云存档 | normalizeState, saveToLocal, showToast |
| `showModal(app, options)` | 620-663 | 工具函数 | 通用组件 | DOM API |
| `closeModal(app)` | 665-671 | 工具函数 | 通用组件 | DOM API |
| `bindEvents(app)` | 674-1273 | 事件绑定 | 事件系统 | 全部 ACTION_HANDLERS + DOM API |
| `showTutorialModal(app, stage)` | 676-691 | 内部函数 | 新手引导 | showModal, markTutorialComplete |
| `doBattleTick(app, isAuto)` | 694-763 | 内部函数 | 战斗逻辑 | updateStamina, consumeStamina, tickBattle, saveToLocal, showModal, fmt, updateBattlePanel, updateResourceBar, showTutorialModal, getTutorialState |
| `updateBattlePanel(app)` | 766-813 | 内部函数 | 战斗面板局部更新 | getPlayerPower, getBattleLogs, fmt, DOM API |
| `updateResourceBar(app)` | 816-833 | 内部函数 | 资源栏局部更新 | _prevSilver, fmt |
| `scheduleAuto(app)` | 839-847 | 内部函数 | 自动战斗调度 | doBattleTick |
| `startAuto(app)` | 849-854 | 内部函数 | 自动战斗 | stopAuto |
| `stopAuto(app)` | 855-861 | 内部函数 | 自动战斗 | DOM API |
| `ACTION_HANDLERS` | 864-1207 | 对象映射 | 事件处理 | 全部系统模块 + 组件函数 |
| `fmt(v)` | 1275 | 工具函数 | 通用 | Intl API |

### 1.3 导入依赖分析

```
ui.js imports:
├── systems/state.js     → 21 个函数（最重）
├── systems/battle.js    → 3 个函数
├── systems/idle.js      → 1 个函数
├── systems/save.js      → 2 个函数
├── systems/network.js   → 3 个函数
├── systems/buildings.js → 5 个函数
├── systems/bonds.js     → 4 个函数
├── systems/titles.js    → 4 个函数
├── systems/pets.js      → 10 个函数
├── systems/analytics.js → 2 个函数
└── systems/account.js   → 3 个函数
```

**问题：** 58 个 import，所有面板共享同一个 import 群，拆分后每个面板只需它用到的 2-5 个。

---

## 二、拆分方案

### 2.1 目录结构

```
src/ui/
├── render.js          # 主渲染入口（createGameApp + 框架渲染）
├── components.js      # 通用组件 + 常量 + 工具函数
├── bindEvents.js      # 事件委托 + ACTION_HANDLERS
└── panels/
    ├── home.js        # 首页
    ├── battle.js      # 战斗（含 auto 逻辑）
    ├── heroes.js      # 好汉
    ├── equipment.js   # 装备
    ├── buildings.js   # 建筑
    ├── pets.js        # 灵兽
    ├── bonds.js       # 羁绊
    ├── cloud.js       # 云存档
    ├── leaderboard.js # 排行榜
    └── checkin.js     # 每日签到
```

### 2.2 各文件详细设计

---

#### 2.2.1 `src/ui/components.js` —— 通用组件与常量（~150 行）

**职责：** 所有面板共享的常量、工具函数、弹窗组件、localStorage helper。

**包含：**
- `PRIMARY_TABS` (L14-21)
- `HEADER_TABS` (L22-26)
- `QUALITY_TEXT` (L27)
- `RECRUIT_POOL` (L51-58)
- `getCheckinState()` (L35-38)
- `saveCheckinState()` (L39)
- `getTutorialState()` (L41-44)
- `markTutorialComplete()` (L45-48)
- `fmt()` (L1275)
- `showToast()` (L570-582)
- `showModal()` (L620-663)
- `closeModal()` (L665-671)
- `showCloudSaveDialog()` (L584-617) — 从 bindEvents 内部提取
- `showTutorialModal()` (L676-691) — 从 bindEvents 内部提取

**导出的公共 API：**

```js
// 常量
export { PRIMARY_TABS, HEADER_TABS, QUALITY_TEXT, RECRUIT_POOL };

// 工具函数
export { fmt, getCheckinState, saveCheckinState, getTutorialState, markTutorialComplete };

// 弹窗组件
export { showToast, showModal, closeModal, showCloudSaveDialog, showTutorialModal };
```

**import 依赖：**

```js
import { normalizeState } from "../systems/state.js";
import { saveToLocal } from "../systems/save.js";
// markupTutorialComplete 需要 localStorage（浏览器内置）
```

**注意：** `showCloudSaveDialog` 内部调用 `normalizeState` 和 `saveToLocal`（network.js 相关），这是它仅有的系统依赖。

---

#### 2.2.2 `src/ui/render.js` —— 主渲染入口（~180 行）

**职责：** 应用实例创建 + 框架渲染（启动画面、主框架、资源栏、月卡栏、底部Tab、面板路由）。

**包含：**
- `createGameApp()` (L60-81) — 唯一 export
- `renderBoot()` (L84-95) — 内部，不导出
- `renderMain()` (L98-116) — 内部，不导出
- `renderBottomTabs()` (L119-123) — 内部，不导出
- `renderResources()` (L125-128) — 内部，不导出
- `renderCardBar()` (L130-142) — 内部，不导出
- `renderTabPanel()` (L144-155) — 内部，不导出（但依赖所有面板）

**导出的公共 API：**

```js
export { createGameApp };
```

**import 依赖：**

```js
// 组件
import { PRIMARY_TABS, HEADER_TABS, fmt } from "./components.js";
import { bindEvents } from "./bindEvents.js";

// 所有面板渲染函数
import { renderHome } from "./panels/home.js";
import { renderBattle } from "./panels/battle.js";
import { renderHeroes } from "./panels/heroes.js";
import { renderEquipment } from "./panels/equipment.js";
import { renderBuildings } from "./panels/buildings.js";
import { renderPets } from "./panels/pets.js";
import { renderBonds } from "./panels/bonds.js";
import { renderCloudSave } from "./panels/cloud.js";
import { renderLeaderboard } from "./panels/leaderboard.js";
import { renderCheckin } from "./panels/checkin.js";

// 系统模块
import { normalizeState, checkCardExpiry, getCardBonus, updateStamina } from "../systems/state.js";
import { initAnalytics, track } from "../systems/analytics.js";
```

**`renderTabPanel` 路由表更新：**

```js
function renderTabPanel(app, activeTab) {
  const state = app.state;
  if (activeTab === "battle") return renderBattle(state);
  if (activeTab === "heroes") return renderHeroes(state, app);
  if (activeTab === "equip") return renderEquipment(state);
  if (activeTab === "buildings") return renderBuildings(state);
  if (activeTab === "pets") return renderPets(state);
  if (activeTab === "bonds") return renderBonds(state);
  if (activeTab === "leaderboard") return renderLeaderboard(state, app.rankings);
  if (activeTab === "cloud") return renderCloudSave(state, app);
  return renderHome(state, app);
}
```

**`createGameApp` 的关键修改：**

```js
export function createGameApp(root, options = {}) {
  const app = {
    // ... 属性不变
    render() {
      this.root.innerHTML = this.booted ? renderMain(this) : renderBoot(this.state);
      bindEvents(this);  // ← 从 import 引入
    },
    // ... 其余不变
  };
  app.render();
  return app;
}
```

---

#### 2.2.3 `src/ui/bindEvents.js` —— 事件系统（~550 行）

**职责：** 事件委托绑定 + ACTION_HANDLERS 映射表 + 自动战斗控制流程。

**包含：**
- `bindEvents()` (L674-1273) — 唯一 export
- `ACTION_HANDLERS` (L864-1207) — 全部 20 个 handler
- `updateResourceBar()` (L816-833) — 资源栏局部更新（被 doBattleTick 调用）

**不再包含（已移出）：**
- ~~`showTutorialModal()`~~ → `components.js`
- ~~`showCloudSaveDialog()`~~ → `components.js`
- ~~`doBattleTick()`~~ → `panels/battle.js`
- ~~`updateBattlePanel()`~~ → `panels/battle.js`
- ~~`scheduleAuto()`~~ → `panels/battle.js`
- ~~`startAuto()`~~ → `panels/battle.js`
- ~~`stopAuto()`~~ → `panels/battle.js`

**导出的公共 API：**

```js
export { bindEvents };
```

**import 依赖：**

```js
// 组件
import { showToast, showModal, closeModal, showCloudSaveDialog, showTutorialModal, fmt,
         getCheckinState, saveCheckinState, getTutorialState, markTutorialComplete, RECRUIT_POOL }
  from "./components.js";

// 战斗面板逻辑（被 ACTION_HANDLERS 调用）
import { doBattleTick, startAuto, stopAuto } from "./panels/battle.js";

// 好汉排序（被 ACTION_HANDLERS['sort-heroes'] 调用）
import { setHeroSort } from "./panels/heroes.js";

// 系统模块
import { addRewards, spendSilver, consumeStamina, getHeroes, getEquipment, getPlayerPower,
         getBattleLogs, upgradeHero, equipItem, unequipItem, recruitHero, enhanceEquipment,
         starUpHero, activateMonthlyCard, activateLifetimeCard }
  from "../systems/state.js";
import { tickBattle } from "../systems/battle.js";
import { calculateIdleReward } from "../systems/idle.js";
import { saveToLocal, loadFromLocal } from "../systems/save.js";
import { uploadSave, downloadSave, getRankings } from "../systems/network.js";
import { upgradeBuilding } from "../systems/buildings.js";
import { getAllPets, getPlayerPets, upgradePet, synthesizePets, equipPet, unequipPet }
  from "../systems/pets.js";
import { track } from "../systems/analytics.js";
import { getAccount, getSaveLog, addSaveLog } from "../systems/account.js";
```

**`bindEvents` 内部修改要点：**
- `ACTION_HANDLERS['start']` 中 `showCloudSaveDialog` 改为从 `components.js` import
- `ACTION_HANDLERS['sort-heroes']` 调用改为 `setHeroSort(app, btn.dataset.sortBy, btn.dataset.sortDir)`
- `ACTION_HANDLERS['battle-tick']` 调用 `doBattleTick(app, false)`
- `ACTION_HANDLERS['battle-auto']` 调用 `startAuto(app)` / `stopAuto(app)`

---

#### 2.2.4 `src/ui/panels/battle.js` —— 战斗面板（~180 行）

**职责：** 战斗面板渲染 + 逐回合战斗逻辑 + 自动推图控制。

**包含：**
- `renderBattle()` (L238-269) — export
- `doBattleTick()` (L694-763) — export（被 bindEvents 调用）
- `updateBattlePanel()` (L766-813) — export（被 auto 循环调用）
- `startAuto()` (L849-854) — export
- `stopAuto()` (L855-861) — export
- `scheduleAuto()` (L839-847) — 内部，不导出

**导出的公共 API：**

```js
export { renderBattle, doBattleTick, updateBattlePanel, startAuto, stopAuto };
```

**import 依赖：**

```js
// 组件
import { fmt, showToast, showModal, closeModal, showTutorialModal, getTutorialState } from "../components.js";

// 系统模块
import { normalizeState, updateStamina, consumeStamina, getPlayerPower, getBattleLogs } from "../../systems/state.js";
import { tickBattle } from "../../systems/battle.js";
import { saveToLocal } from "../../systems/save.js";
```

**模块级状态：**

```js
let _prevSilver = 0;        // 银两追踪（数值跳动动画）
const TICK_FAST = 700;      // 战斗中 tick 间隔
const TICK_PAUSE = 2500;    // 战斗后暂停间隔
```

---

#### 2.2.5 `src/ui/panels/home.js` —— 首页面板（~50 行）

**职责：** 首页渲染（精简版 Sprint 2 P0）。

**包含：**
- `renderHome()` (L188-235) — 唯一 export

**导出的公共 API：**

```js
export { renderHome };
```

**import 依赖：**

```js
import { fmt, renderCheckin } from "../components.js";  // renderCheckin 可能也在 home 中使用
// 等一下——renderCheckin 在 panels/checkin.js 中
// renderHome 调用 renderCheckin(state)
import { renderCheckin } from "./checkin.js";
import { getPlayerPower, getCardBonus } from "../../systems/state.js";
import { getBuildings, calculateBuildingBonus } from "../../systems/buildings.js";
```

---

#### 2.2.6 `src/ui/panels/heroes.js` —— 好汉面板（~60 行）

**职责：** 好汉面板渲染 + 排序逻辑 + 排序状态管理。

**包含：**
- `renderHeroes()` (L272-322) — export
- `_heroSortBy` — 模块级变量
- `_heroSortDir` — 模块级变量
- `setHeroSort(app, by, dir)` — export（被 bindEvents 调用）

**导出的公共 API：**

```js
export { renderHeroes, setHeroSort };
```

**import 依赖：**

```js
import { fmt, QUALITY_TEXT } from "../components.js";
import { getHeroes, getEquipment } from "../../systems/state.js";
import { calculateBondBonus, getActiveBonds } from "../../systems/bonds.js";
import { getEquippedTitle, getEquippedFrame } from "../../systems/titles.js";
```

**排序状态暴露：**

```js
let _heroSortBy = 'power';
let _heroSortDir = 'desc';

export function setHeroSort(app, by, dir) {
  _heroSortBy = by;
  _heroSortDir = dir;
  app.render();
}
```

---

#### 2.2.7 `src/ui/panels/equipment.js` —— 装备面板（~35 行）

**职责：** 装备面板渲染（增强版 Sprint 2 P1）。

**包含：**
- `renderEquipment()` (L342-373) — 唯一 export

**导出的公共 API：**

```js
export { renderEquipment };
```

**import 依赖：**

```js
import { fmt, QUALITY_TEXT } from "../components.js";
import { getEquipment, getHeroes } from "../../systems/state.js";
```

---

#### 2.2.8 `src/ui/panels/buildings.js` —— 建筑面板（~25 行）

**职责：** 建筑面板渲染。

**包含：**
- `renderBuildings()` (L325-339) — 唯一 export

**导出的公共 API：**

```js
export { renderBuildings };
```

**import 依赖：**

```js
import { fmt } from "../components.js";
import { getBuildings, getBuildingLevel, getUpgradeCost, calculateBuildingBonus } from "../../systems/buildings.js";
```

---

#### 2.2.9 `src/ui/panels/pets.js` —— 灵兽面板（~60 行）

**职责：** 灵兽面板渲染 + 合成预览。

**包含：**
- `renderPets()` (L376-418) — export
- `renderSynthesizeCandidates()` (L420-436) — 内部，不导出

**导出的公共 API：**

```js
export { renderPets };
```

**import 依赖：**

```js
import { fmt } from "../components.js";
import { getHeroes } from "../../systems/state.js";
import { getAllPets, getPlayerPets, calculatePetBonus, QUALITY_COLORS } from "../../systems/pets.js";
```

---

#### 2.2.10 `src/ui/panels/bonds.js` —— 羁绊面板（~65 行）

**职责：** 羁绊面板渲染（可折叠 Sprint 2 P1）。

**包含：**
- `renderBonds()` (L439-502) — 唯一 export

**导出的公共 API：**

```js
export { renderBonds };
```

**import 依赖：**

```js
import { getAllBonds, getActiveBonds, getPartialBonds, calculateBondBonus } from "../../systems/bonds.js";
```

---

#### 2.2.11 `src/ui/panels/cloud.js` —— 云存档面板（~30 行）

**职责：** 云存档管理面板。

**包含：**
- `renderCloudSave()` (L158-185) — 唯一 export

**导出的公共 API：**

```js
export { renderCloudSave };
```

**import 依赖：**

```js
import { getAccount, getSaveLog } from "../../systems/account.js";
```

---

#### 2.2.12 `src/ui/panels/leaderboard.js` —— 排行榜面板（~30 行）

**职责：** 排行榜面板（含网络状态处理）。

**包含：**
- `renderLeaderboard()` (L538-567) — 唯一 export

**导出的公共 API：**

```js
export { renderLeaderboard };
```

**import 依赖：**

```js
import { fmt } from "../components.js";
```

---

#### 2.2.13 `src/ui/panels/checkin.js` —— 签到面板（~35 行）

**职责：** 每日签到面板渲染。

**包含：**
- `renderCheckin()` (L505-535) — 唯一 export

**导出的公共 API：**

```js
export { renderCheckin };
```

**import 依赖：**

```js
import { getCheckinState } from "../components.js";
```

---

### 2.3 main.js 交互影响

`render.js` 中的 `createGameApp` 不再需要 `systems/` 层面的参数注入。原来的 `createGameApp` 签名不变，但内部 render() 不再调用一个巨大的内联 bindEvents 函数，而是调用 import 的 `bindEvents`。

`main.js` 本身只需要改一行 import 路径（如果不保留 `src/ui.js` 作为 re-export 入口）。

---

## 三、依赖图

```mermaid
graph TB
    subgraph "入口层"
        MAIN["main.js<br/>import { createGameApp }"]
    end

    subgraph "UI 框架层"
        RENDER["render.js<br/>createGameApp + renderMain<br/>+ renderTabPanel + renderBoot"]
        EVENTS["bindEvents.js<br/>bindEvents + ACTION_HANDLERS"]
        COMP["components.js<br/>fmt / showToast / showModal / closeModal<br/>PRIMARY_TABS / HEADER_TABS / QUALITY_TEXT<br/>RECRUIT_POOL / getCheckinState / ..."]
    end

    subgraph "面板层"
        HOME["panels/home.js<br/>renderHome"]
        BATTLE["panels/battle.js<br/>renderBattle / doBattleTick<br/>startAuto / stopAuto<br/>updateBattlePanel"]
        HEROES["panels/heroes.js<br/>renderHeroes / setHeroSort"]
        EQUIP["panels/equipment.js<br/>renderEquipment"]
        BUILD["panels/buildings.js<br/>renderBuildings"]
        PETS["panels/pets.js<br/>renderPets"]
        BONDS["panels/bonds.js<br/>renderBonds"]
        CLOUD["panels/cloud.js<br/>renderCloudSave"]
        LB["panels/leaderboard.js<br/>renderLeaderboard"]
        CHECKIN["panels/checkin.js<br/>renderCheckin"]
    end

    subgraph "系统层"
        STATE["systems/state.js"]
        BATTLE_SYS["systems/battle.js"]
        IDLE["systems/idle.js"]
        SAVE["systems/save.js"]
        NET["systems/network.js"]
        BUILD_SYS["systems/buildings.js"]
        BOND_SYS["systems/bonds.js"]
        TITLES["systems/titles.js"]
        PETS_SYS["systems/pets.js"]
        ANALYTICS["systems/analytics.js"]
        ACCOUNT["systems/account.js"]
    end

    MAIN --> RENDER
    RENDER --> COMP
    RENDER --> EVENTS
    RENDER --> HOME
    RENDER --> BATTLE
    RENDER --> HEROES
    RENDER --> EQUIP
    RENDER --> BUILD
    RENDER --> PETS
    RENDER --> BONDS
    RENDER --> CLOUD
    RENDER --> LB
    RENDER --> CHECKIN
    RENDER --> STATE
    RENDER --> ANALYTICS

    EVENTS --> COMP
    EVENTS --> BATTLE
    EVENTS --> HEROES
    EVENTS --> STATE
    EVENTS --> BATTLE_SYS
    EVENTS --> IDLE
    EVENTS --> SAVE
    EVENTS --> NET
    EVENTS --> BUILD_SYS
    EVENTS --> PETS_SYS
    EVENTS --> ANALYTICS
    EVENTS --> ACCOUNT

    BATTLE --> COMP
    BATTLE --> STATE
    BATTLE --> BATTLE_SYS
    BATTLE --> SAVE

    HOME --> COMP
    HOME --> CHECKIN
    HOME --> STATE
    HOME --> BUILD_SYS

    HEROES --> COMP
    HEROES --> STATE
    HEROES --> BOND_SYS
    HEROES --> TITLES

    EQUIP --> COMP
    EQUIP --> STATE

    BUILD --> COMP
    BUILD --> BUILD_SYS

    PETS --> COMP
    PETS --> STATE
    PETS --> PETS_SYS

    BONDS --> BOND_SYS

    CLOUD --> ACCOUNT

    LB --> COMP

    CHECKIN --> COMP

    style MAIN fill:#fbbf24,stroke:#000
    style RENDER fill:#3b82f6,stroke:#000,color:#fff
    style EVENTS fill:#ef4444,stroke:#000,color:#fff
    style COMP fill:#10b981,stroke:#000,color:#fff
    style BATTLE fill:#8b5cf6,stroke:#000,color:#fff
```

**依赖关系总结：**

| 层次 | 文件 | 被谁依赖 | 依赖谁 |
|------|------|----------|--------|
| 入口 | main.js | — | render.js |
| 框架 | render.js | main.js | components.js + bindEvents.js + 全部面板 + state.js + analytics.js |
| 框架 | components.js | render.js + bindEvents.js + 全部面板 | state.js + save.js |
| 框架 | bindEvents.js | render.js | components.js + battle.js + heroes.js + 全部系统 |
| 面板 | battle.js | render.js + bindEvents.js | components.js + state.js + battle.js系统 + save.js |
| 面板 | heroes.js | render.js + bindEvents.js | components.js + state.js + bonds系统 + titles系统 |
| 面板 | home.js | render.js | components.js + checkin.js + state.js + buildings系统 |
| 面板 | 其余 7 面板 | render.js | components.js + 各自的系统模块 |

**关键发现：**
- `render.js` → `bindEvents.js` → `battle.js` 形成依赖链，但**无循环依赖**
- `bindEvents.js` → `heroes.js`（单向）
- `components.js` 处于最底层，无业务依赖
- 没有一个面板依赖另一个面板（除 home → checkin）

---

## 四、main.js 修改

当前 `main.js` 唯一的 ui 导入：

```js
import { createGameApp } from "./ui.js";
```

### 方案一：保留 `src/ui.js` 作为 re-export 入口（推荐）

新 `src/ui.js`（仅 1 行）：

```js
export { createGameApp } from "./ui/render.js";
```

`main.js` **无需修改**，外部 API 不变。

### 方案二：直接导入 render.js

修改 `main.js` 第一行：

```js
// 旧
import { createGameApp } from "./ui.js";
// 新
import { createGameApp } from "./ui/render.js";
```

**推荐方案一**，因为：
1. 对外部调用者（main.js / window.ShuihuGame）零影响
2. 如果未来有测试文件直接 import ui.js，不会断裂
3. 可以作为公共 API 集中导出点，后续可扩展

---

## 五、任务分解（按实现顺序）

| 步骤 | 任务 ID | 描述 | 文件操作 | 预计行数变化 | 前置依赖 |
|------|---------|------|----------|-------------|----------|
| ① | D1 | 创建目录结构 + components.js | 新建 `src/ui/`、`src/ui/panels/`<br/>新建 `src/ui/components.js`<br/>从 ui.js 提取常量/工具函数 | +150 行 | 无 |
| ② | D2 | 拆分 panels/checkin.js | 新建 `panels/checkin.js`<br/>从 ui.js 移除 renderCheckin | +35 行 | D1 |
| ③ | D3 | 拆分 panels/leaderboard.js | 新建 `panels/leaderboard.js`<br/>从 ui.js 移除 renderLeaderboard | +30 行 | D1 |
| ④ | D4 | 拆分 panels/cloud.js | 新建 `panels/cloud.js`<br/>从 ui.js 移除 renderCloudSave | +30 行 | D1 |
| ⑤ | D5 | 拆分 panels/bonds.js | 新建 `panels/bonds.js`<br/>从 ui.js 移除 renderBonds | +65 行 | D1 |
| ⑥ | D6 | 拆分 panels/buildings.js | 新建 `panels/buildings.js`<br/>从 ui.js 移除 renderBuildings | +25 行 | D1 |
| ⑦ | D7 | 拆分 panels/pets.js | 新建 `panels/pets.js`<br/>从 ui.js 移除 renderPets + renderSynthesizeCandidates | +60 行 | D1 |
| ⑧ | D8 | 拆分 panels/equipment.js | 新建 `panels/equipment.js`<br/>从 ui.js 移除 renderEquipment | +35 行 | D1 |
| ⑨ | D9 | 拆分 panels/heroes.js | 新建 `panels/heroes.js`<br/>从 ui.js 移除 renderHeroes + _heroSortBy/Dir + setHeroSort | +60 行 | D1 |
| ⑩ | D10 | 拆分 panels/battle.js | 新建 `panels/battle.js`<br/>从 ui.js 移除 renderBattle + doBattleTick + updateBattlePanel + startAuto + stopAuto + scheduleAuto | +180 行 | D1 |
| ⑪ | D11 | 拆分 bindEvents.js | 新建 `src/ui/bindEvents.js`<br/>从 ui.js 移除 bindEvents + ACTION_HANDLERS + updateResourceBar<br/>修改 import 为面板模块 | +550 行 | D1,D9,D10 |
| ⑫ | D12 | 拆分 render.js | 新建 `src/ui/render.js`<br/>从 ui.js 移除 createGameApp + renderBoot + renderMain + renderBottomTabs + renderResources + renderCardBar + renderTabPanel<br/>import 全部面板 render 函数 | +180 行 | D1-D11 |
| ⑬ | D13 | 修改 ui.js 为 re-export | 编辑 `src/ui.js` 替换为 1 行 re-export | -1274 行 | D1-D12 |
| ⑭ | D14 | 功能验证 | ① 启动画面显示正常<br/>② 全部 10 个面板可切换<br/>③ 战斗 tick/auto 正常<br/>④ 签到/羁绊折叠/装备穿戴/灵兽合成正常<br/>⑤ 云存档上传/下载正常<br/>⑥ 排行榜加载正常 | — | D13 |

**推荐执行策略：** 按 D1→D2→…→D14 顺序执行。每完成一个面板拆分后立即在浏览器中验证该面板渲染正常，避免最后一次性验证时问题堆积。

---

## 六、风险评估

### 6.1 循环依赖风险 ⚠️ 中等

| 风险点 | 详情 | 缓解措施 |
|--------|------|----------|
| render.js → bindEvents.js → battle.js → render.js | **已验证不成立**：battle.js 不需要 import render.js。updateBattlePanel 只操作 DOM（通过 app.root.querySelector），不调用任何 render.js 的函数。 | 严格约束：面板模块只渲染 HTML 字符串，不 import render.js |
| render.js → bindEvents.js → heroes.js → render.js | **已规避**：heroes.js 中的 setHeroSort 直接调用 `app.render()`，不 import render.js | app 实例作为参数传入，避免模块级循环 |
| components.js → state.js → components.js | **不成立**：components.js 只依赖 normalizeState + saveToLocal（单向） | 已确认 components.js 不导入任何面板 |

**结论：当前设计方案无循环依赖。**

### 6.2 缺失导出风险 ⚠️ 低

| 风险点 | 详情 | 缓解措施 |
|--------|------|----------|
| `showCloudSaveDialog` 原先定义在 ui.js 模块作用域，ACTION_HANDLERS['start'] 通过闭包访问 | 拆分后需显式 export/import | 从 components.js 导出，bindEvents.js 中 import |
| `_heroSortBy` / `_heroSortDir` 原先在 ui.js 模块作用域 | 拆分后 bindEvents 的 sort-heroes handler 无法直接访问 | 通过 `setHeroSort()` 封装，不直接暴露变量 |
| `_prevSilver` 原先在 ui.js 模块作用域 | 拆分后 updateResourceBar（在 bindEvents.js）无法直接访问 | 移至 bindEvents.js 模块作用域（仅此文件使用） |
| `showTutorialModal` 原先在 bindEvents 闭包内，doBattleTick 通过闭包访问 | 拆分后 doBattleTick 在 battle.js，需要显式 import | 移至 components.js 统一导出 |

**每个跨模块引用都已在 2.2 节各文件 import 声明中明确标注。**

### 6.3 测试断裂风险 ⚠️ 低

| 风险点 | 详情 | 缓解措施 |
|--------|------|----------|
| 现有 window.ShuihuGame 全局变量 | main.js 创建 app 后挂载到 window.ShuihuGame.ui，拆分后 app 对象不变 | createGameApp 返回值结构不变 |
| 直接 import ui.js 的测试/工具脚本 | 如果存在其他文件 import 了 ui.js 中的内部函数 | **方案一（re-export）保留 `src/ui.js` 文件，对外 API 不变** |

### 6.4 性能风险 ⚠️ 极低

拆分从 1 个文件变为 14 个文件，ES modules 是静态 import，浏览器可以在解析阶段建立完整的模块依赖图，运行时无额外开销。

### 6.5 运行时状态一致性 ⚠️ 低

拆分后模块级状态（`_heroSortBy`、`_heroSortDir`）变成多个文件各自维护，需确保：
- `_heroSortBy` / `_heroSortDir` → 仅在 `heroes.js` 中定义，通过 `setHeroSort` 修改
- `_prevSilver` → 仅在 `bindEvents.js` 中定义
- 签到/引导状态 → localStorage 驱动，无需模块级变量

---

## 七、附录

### A. 拆分前后代码量对比

| 指标 | 拆分前 | 拆分后 |
|------|--------|--------|
| 文件数 | 1 | 14（含 ui.js re-export） |
| 单文件最大行数 | 1275 | ~550（bindEvents.js） |
| 单文件最小行数 | — | ~25（checkin.js） |
| 每个面板平均行数 | — | ~55 |
| 总行数（含 import 声明） | 1275 | ~1480（+15% 因跨文件 import） |
| import 语句总数 | 12 | ~45（分散到各文件） |

### B. 关键接口契约

```js
// render.js → 外部
export function createGameApp(root, options) → app对象

// 面板 → render.js
export function renderHome(state, app)        → HTML string
export function renderBattle(state)           → HTML string
export function renderHeroes(state, app)      → HTML string
export function renderEquipment(state)         → HTML string
export function renderBuildings(state)         → HTML string
export function renderPets(state)              → HTML string
export function renderBonds(state)             → HTML string
export function renderCloudSave(state, app)    → HTML string
export function renderLeaderboard(state, rankings) → HTML string
export function renderCheckin(state)           → HTML string

// 战斗逻 → bindEvents.js
export function doBattleTick(app, isAuto)     → boolean (battleDone)
export function startAuto(app)                → void
export function stopAuto(app)                 → void
export function updateBattlePanel(app)        → void

// heroes → bindEvents.js
export function setHeroSort(app, by, dir)     → void

// components.js → 全部
export { fmt, showToast, showModal, closeModal, showCloudSaveDialog, showTutorialModal,
         PRIMARY_TABS, HEADER_TABS, QUALITY_TEXT, RECRUIT_POOL,
         getCheckinState, saveCheckinState, getTutorialState, markTutorialComplete }
```
