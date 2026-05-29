# 《水浒好汉传》V1.5.6 架构设计与任务分解

**版本：** V1.0  
**创建：** 2026-05-21 齐活林（主理人直接输出，Agent网络故障降级）  
**输入：** PRD-增量-V1.5.6.md + 04-模块拆分 + 01-技术方案 + 已有代码

---

## 一、实现方案

**零依赖ES Modules 完全够用**。当前技术栈：
- 前端：裸 ES Modules（无 Vite/Webpack）
- 后端：Express + cors（已有）
- 存储：IndexedDB + localStorage + 服务端内存Map
- 配置：JSON 静态文件

M3前不需要引入任何新框架。原因：14个模块中UI渲染简单（文字为主），无复杂动画/物理/3D需求。

---

## 二、文件变更清单

### 废弃
| 文件 | 原因 |
|------|------|
| `src/state.js` | 被 `src/systems/state.js` 统一替代 |

### 新建
| 文件 | 职责 |
|------|------|
| `src/ui/render.js` | 主渲染入口（从 ui.js 抽取） |
| `src/ui/battlePanel.js` | 战斗面板渲染+事件 |
| `src/ui/heroPanel.js` | 好汉面板渲染+事件 |
| `src/ui/equipPanel.js` | 装备面板渲染+事件 |
| `src/ui/homePanel.js` | 首页渲染+事件 |
| `src/ui/components.js` | 通用组件（资源栏/Tab/Toast） |

### 修改
| 文件 | 变更 |
|------|------|
| `src/main.js` | import改为`systems/state.js`；注册tickBattle/idleReward |
| `src/ui.js` | 改为re-export入口；import新面板 |
| `src/systems/state.js` | 增强（添加stamina/建筑/好汉升级等state操作） |
| `src/systems/battle.js` | 无功能改动（已完备） |
| `src/systems/idle.js` | 无功能改动（已完备） |
| `server/index.cjs` | 无改动（静态托管已加） |

---

## 三、数据流架构

```mermaid
graph TD
    A[Config JSONs] --> B[config/loader.js]
    B --> C[systems/state.js]
    C --> D[systems/battle.js]
    C --> E[systems/idle.js]
    C --> F[systems/save.js]
    D --> G[ui/battlePanel.js]
    E --> H[ui/homePanel.js]
    F --> I[localStorage/IndexedDB]
    G --> J[ui/render.js]
    H --> J
    J --> K[index.html #app]
```

---

## 四、程序调用流程序列图

```mermaid
sequenceDiagram
    participant User
    participant Main
    participant Config
    participant State
    participant Battle
    participant Idle
    participant Save
    participant UI

    User->>Main: 打开页面
    Main->>Config: loadConfigs(all)
    Config-->>Main: 6 JSON configs
    Main->>Save: loadFromLocal()
    Save-->>Main: saved state | null
    Main->>State: normalizeGameState()
    State-->>Main: unified state
    Main->>UI: renderBoot(state)
    UI-->>User: 启动画面

    User->>UI: 点击"进入梁山"
    UI->>Main: start()
    Main->>UI: renderMain(state)
    UI-->>User: 主界面

    User->>UI: 点击"推进"
    UI->>Battle: tickBattle(state)
    Battle-->>UI: {victory, logs, rewards}
    UI->>State: applyRewards(state, rewards)
    UI->>Save: saveToLocal(state)
    UI-->>User: 战斗日志+结算

    User->>UI: 点击"领取离线收益"
    UI->>Idle: calculateIdleReward(state, ms)
    Idle-->>UI: {silver, grain, events}
    UI->>Save: saveToLocal(state)
    UI-->>User: 离线收益弹窗
```

---

## 五、任务列表（按实现顺序）

### Phase A：统一State（前置依赖）

| ID | 任务 | 文件 | 复杂度 | 依赖 |
|----|------|------|--------|------|
| A1 | 增强`systems/state.js`：添加UI层需要的字段映射（stamina/建筑/好汉升级/装备穿戴等操作函数） | `src/systems/state.js` | ⭐⭐⭐ | 无 |
| A2 | 修改`main.js`：import全部改用`systems/state.js`，废弃`state.js`依赖 | `src/main.js` | ⭐ | A1 |
| A3 | 修改`ui.js`：删除对`src/state.js`的import，全部改用`systems/state.js` | `src/ui.js` | ⭐⭐ | A1 |
| A4 | 删除`src/state.js`，验证全功能无回归 | — | ⭐ | A2,A3 |

### Phase B：M1 战斗+离线闭环

| ID | 任务 | 文件 | 复杂度 | 依赖 |
|----|------|------|--------|------|
| B1 | 战斗面板接入真实`tickBattle()`：替换Mock进度条和硬编码日志 | `src/ui.js`（renderBattle/bindEvents） | ⭐⭐ | A3 |
| B2 | 自动推图模式：每2秒tick一次，遇失败暂停 | `src/ui.js` | ⭐⭐ | B1 |
| B3 | 离线收益接入真实`calculateIdleReward()`：替换硬编码数值 | `src/ui.js`（renderHome/bindEvents） | ⭐ | A3 |
| B4 | 体力系统：消耗/恢复/离线恢复计算 | `src/systems/state.js` + `src/ui.js` | ⭐⭐ | A1,B1 |
| B5 | 前30关闭环验证：配置驱动关卡名/敌人/掉落 | `src/ui.js` + `src/config/stages.json` | ⭐ | B1,B2 |

### Phase C：M2 核心养成

| ID | 任务 | 文件 | 复杂度 | 依赖 |
|----|------|------|--------|------|
| C1 | 好汉从`heroes.json`加载，替换硬编码3人 | `src/ui.js` | ⭐⭐ | A3 |
| C2 | 好汉升级（消耗银两）| `src/systems/state.js` + `src/ui.js` | ⭐⭐ | C1 |
| C3 | 装备从`equipment.json`加载，替换硬编码 | `src/ui.js` | ⭐ | A3 |
| C4 | 装备穿戴/卸下逻辑 | `src/systems/state.js` + `src/ui.js` | ⭐⭐ | C3 |
| C5 | 建筑系统：9种建筑升级+即时完成+产出加成 | `src/systems/state.js` + `src/ui.js` | ⭐⭐⭐ | A3 |
| C6 | 装备强化：消耗强化石+银两 | `src/systems/state.js` + `src/ui.js` | ⭐⭐ | C3,C4 |

### Phase D：模块化拆分

| ID | 任务 | 文件 | 复杂度 | 依赖 |
|----|------|------|--------|------|
| D1 | 抽取`src/ui/render.js`主渲染入口 | 新建 | ⭐⭐ | B5 |
| D2 | 抽取`src/ui/battlePanel.js` | 新建 | ⭐ | B5 |
| D3 | 抽取`src/ui/heroPanel.js` | 新建 | ⭐ | C2 |
| D4 | 抽取`src/ui/homePanel.js` | 新建 | ⭐ | B3 |
| D5 | `ui.js`改为re-export | `src/ui.js` | ⭐ | D1-D4 |

---

## 六、共享知识约定

### State字段（统一后）
```
state.player.name/stage/level/power
state.progress.currentStageId/highestStageId
state.resources.silver/grain/heroSoul/stamina
state.team.heroes[]/equipment[]
state.idle.silverPerHour/grainPerHour/lastOnlineAt
state.battle.status/enemy/progress/logs[]
```

### 系统函数签名
```
tickBattle(state) → { state, battle: { victory, logs[], rewards, progress } }
generateEnemy(stageNum) → { name, maxHp, atk, def, speed }
calculatePower(hero) → number
calculateIdleReward(state, offlineMs) → { silver, grain, events[] }
saveToLocal(state) / loadFromLocal() → state
```

### UI事件命名
```
data-action="battle-tick"     → 推进一步战斗
data-action="battle-auto"     → 切换自动模式
data-action="claim-idle"      → 领取离线收益
data-action="upgrade-hero"    → 升级好汉
data-action="equip-item"      → 穿戴装备
data-action="building-upgrade" → 升级建筑
```

---

## 七、待明确事项

无。所有决策已在PRD阶段拍板，本架构文档可直接进入开发。
