# 《水浒好汉传》Sprint 3 架构审查与任务分解

**文档版本：** V1.0  
**创建日期：** 2026-05-25  
**创建者：** 高见远（架构师）  
**输入文档：** PM-Sprint3-方案.md、state.js、battle.js、equipment.js、home.js、equipment.json、idle.js  
**适用范围：** Sprint 3 技术实施方案

---

## 一、装备数据模型改造影响评估

### 1.1 现状分析

当前装备实例结构（`state.equipment[]`）：
```javascript
{ id: "spear_rare_01", name: "丈八蛇矛", quality: "rare", level: 12, owner: "未穿戴", stat: "攻击 +96" }
```

`stat` 是纯文本字符串，强化时用正则 `e.stat.replace(/\d+/, ...)` 提取数值×1.1。

### 1.2 改造方案

**策略：渐进式改造，向后兼容。**

```javascript
// 新装备实例结构
{
  id: "spear_rare_01",
  name: "丈八蛇矛",
  quality: "rare",    // 对应 equipment.json 的 quality 字段
  level: 12,
  owner: "未穿戴",
  // 保留 stat 作为显示文本（自动从 affixes 计算，向后兼容旧存档）
  stat: "攻击 +96",                     // [保留] 显示用
  fixed_affixes: [                     // [新增] 固定词缀
    { type: "攻击", value: 96 }
  ],
  random_affixes: [                    // [新增] 随机词缀（洗炼操作对象）
    { type: "武力加成", value: 32 },
    { type: "暴击率", value: 3 },
    { type: "格挡率", value: 2 }
  ],
  refineCount: 0                       // [新增] 洗炼次数
}
```

**兼容策略：**
- 新装备生成时同时写入 `stat` 文本和 `fixed_affixes`/`random_affixes` 结构化数据
- 旧存档加载时（仅有 `stat` 无 `affixes` 字段），通过 `normalizeState()` 自动迁移：
  - `stat` → 解析为 `fixed_affixes: [{ type: 提取, value: 提取 }]`
  - `random_affixes: []`（旧装备无随机词缀，先给空数组）
- 渲染层优先从 `random_affixes` 读取，缺失时回退到解析 `stat`

### 1.3 影响面详细分析

| 文件 | 函数/位置 | 当前行为 | 改造内容 | 行数估计 | 风险 |
|------|-----------|----------|----------|:---:|:---:|
| `state.js:41-46` | `DEFAULT_STATE.equipment` | 初始装备用 `stat` 字符串 | 增加 `fixed_affixes`/`random_affixes`，保留 `stat` | +3行 | 低 |
| `state.js:110-124` | `normalizeState()` | 仅做 `Array.isArray` 浅校验 | 新增装备迁移逻辑：无 `random_affixes` 则初始化为 `[]`，无 `fixed_affixes` 则从 `stat` 反向解析 | +15行 | **中** |
| `state.js:233-241` | `enhanceEquipment()` | 正则提取 `stat` 数值×1.1 | 改为同时更新 `fixed_affixes[0].value × 1.1` + 重新生成 `stat` 文本 | 重写8行 | **中** |
| `state.js:181-191` | `equipItem()` / `unequipItem()` | 仅修改 `owner` 字段 | 无需改动（`{...e, owner}` 已保留其他字段） | 0行 | 无 |
| `state.js` → 新增 | `refineEquipment()` | （不存在） | 新增洗炼函数：选1条 `random_affixe` → 随机替换 → 返回新旧对比 | +35行 | **高** |
| `equipment.js:19-28` | `renderEquipment()` | 读 `e.stat` 渲染+强化预览 | 读 `e.stat`（保留），新增随机词缀列表渲染 | +15行 | 低 |
| `bindEvents.js:158` | 装备穿戴弹窗 | 显示 `equip.stat` | 无需改动（仍读 `equip.stat` 文本） | 0行 | 无 |
| `bindEvents.js:110-116` | 强化按钮处理 | 调用 `enhanceEquipment()` | 无需改动（底层适配） | 0行 | 无 |

**改造总行数估算：约 70 行（修改 40 + 新增 30）**

### 1.4 风险缓解措施

1. **向后兼容测试：** 改造后加载 sprint2 旧存档，验证 `stat` 显示不变、强化功能正常
2. **渐进式上线：** 先改造数据模型（仅 `normalizeState` 迁移），上测试环境运行1天无回归再做洗炼
3. **特性开关：** 洗炼功能初始不暴露，通过 `state.featureFlags.refine = true` 控制UI入口

---

## 二、四系统任务分解

### 2.1 阵型系统

| 任务ID | 内容 | 优先级 | 依赖 | 可并行 | 文件 | 估时 |
|--------|------|:---:|------|:---:|------|:---:|
| FM-01 | `state.js` 新增 `formation` 字段 + `normalizeState` 适配 | P0 | 无 | ✅ 可并行 | `state.js` | 0.5d |
| FM-02 | 新建 `formation.js`：5阵型定义 + 加成计算 + `applyFormationBonus(state)` | P0 | FM-01 | — | `formation.js`（新） | 1d |
| FM-03 | `battle.js` 的 `tickBattle()` / `heroToUnit()` 接入阵型加成 | P0 | FM-01, FM-02 | — | `battle.js` | 0.5d |
| FM-04 | 新建 `formation.js` UI面板（阵型选择 + 站位配置） | P0 | FM-01, FM-02 | ✅ 可与FM-03并行 | `formation.js`（新） | 1d |
| FM-05 | `render.js` 底部导航 `PRIMARY_TABS` 添加阵型入口 | P0 | FM-04 | — | `render.js`, `components.js` | 0.1d |
| FM-06 | 聚义厅等级驱动阵型解锁逻辑 | P0 | FM-01, FM-02 | ✅ 可并行 | `formation.js` | 0.3d |
| FM-07 | 二龙出水阵 + 四门兜底阵（状态 + UI） | P1 | FM-01~05 | — | 同FM-02, FM-04 | 0.5d |
| FM-08 | 八卦阵（状态 + UI） | P1 | FM-02 | — | 同FM-02, FM-04 | 0.3d |
| FM-09 | 拖拽换位交互（视觉反馈） | P1 | FM-04 | — | `formation.js` UI | 0.5d |
| FM-10 | 阵型推荐（阵容分析） | P1 | FM-02 | ✅ 可并行 | `formation.js` | 0.3d |

**阵型 P0 合计：3.4 人日 | P0+P1 合计：5 人日**

### 2.2 装备洗炼

| 任务ID | 内容 | 优先级 | 依赖 | 可并行 | 文件 | 估时 |
|--------|------|:---:|------|:---:|------|:---:|
| REF-01 | 装备数据模型改造（`DEFAULT_STATE` + `normalizeState` 迁移逻辑） | P0 | 无 | — | `state.js` | 0.8d |
| REF-02 | `enhanceEquipment` 适配新数据模型 | P0 | REF-01 | — | `state.js` | 0.3d |
| REF-03 | `renderEquipment` UI适配（展示随机词缀列表） | P0 | REF-01 | ✅ 可与REF-02并行 | `equipment.js` | 0.5d |
| REF-04 | 新建 `reforge.js`：洗炼逻辑（品质池→选词缀→随机替换→新旧对比） | P0 | REF-01 | — | `reforge.js`（新） | 1d |
| REF-05 | 装备面板添加洗炼按钮 + 洗炼弹窗（对比UI） | P0 | REF-03, REF-04 | — | `equipment.js` | 0.8d |
| REF-06 | 银两不足时洗炼按钮置灰 + 提示 | P0 | REF-05 | — | `equipment.js` | 0.2d |
| REF-07 | 洗炼历史记录（最近5次） | P1 | REF-04, REF-05 | — | `reforge.js` + UI | 0.5d |
| REF-08 | 洗炼动画（光效 + 数值跳动） | P1 | REF-05 | — | `equipment.js` CSS | 0.5d |
| REF-09 | 装备详情"可洗炼"标记 | P1 | REF-03 | — | `equipment.js` | 0.2d |

**装备洗炼 P0 合计：3.6 人日 | P0+P1 合计：4.8 人日**

### 2.3 离线小喽啰汇报

| 任务ID | 内容 | 优先级 | 依赖 | 可并行 | 文件 | 估时 |
|--------|------|:---:|------|:---:|------|:---:|
| MIN-01 | 新建 `minion_events.json`（5类事件模板，每种≥3条） | P0 | 无 | ✅ 可并行 | `minion_events.json`（新） | 0.3d |
| MIN-02 | 新建 `idleReports.js`：`generateMinionReport(state, idleResult)` | P0 | MIN-01 | — | `idleReports.js`（新） | 0.5d |
| MIN-03 | `idle.js` 的 `calculateIdleReward()` 集成小喽啰事件数据 | P0 | MIN-01, MIN-02 | — | `idle.js` | 0.3d |
| MIN-04 | UI 汇报弹窗（叙事层 + 事件列表 + 收益汇总） | P0 | MIN-02 | — | `home.js` / 新增弹窗 | 0.8d |
| MIN-05 | 额外收益入账（银两/粮草/碎片） | P0 | MIN-03 | ✅ 可与MIN-04并行 | `bindEvents.js` | 0.3d |
| MIN-06 | 事件模板配置化读取 | P1 | MIN-01 | — | `idleReports.js` | 0.2d |
| MIN-07 | 每条类型≥5条模板扩展 | P1 | MIN-01 | ✅ 可并行 | `minion_events.json` | 0.3d |
| MIN-08 | 小喽啰像素头像 + 简单动画 | P1 | MIN-04 | — | CSS + 资源 | 0.5d |

**小喽啰 P0 合计：2.2 人日 | P0+P1 合计：3.2 人日**

### 2.4 碎片交换

| 任务ID | 内容 | 优先级 | 依赖 | 可并行 | 文件 | 估时 |
|--------|------|:---:|------|:---:|------|:---:|
| EXC-01 | `state.js` 新增 `fragments`/`exchangeHistory`/`exchangeDailyCount` 字段 | P0 | 无 | ✅ 可并行 | `state.js` | 0.3d |
| EXC-02 | 新建 `exchange.js`：NPC交换请求生成 + 接受/拒绝逻辑 | P0 | EXC-01 | — | `exchange.js`（新） | 0.8d |
| EXC-03 | 新建 `exchange.js` UI面板（请求展示 + 碎片背包 + 交换记录） | P0 | EXC-01, EXC-02 | — | `exchange.js`（新） | 0.8d |
| EXC-04 | 每日上限3次 + 冷却2小时"打探江湖消息" | P0 | EXC-02 | ✅ 可与EXC-03并行 | `exchange.js` | 0.3d |
| EXC-05 | `render.js` 底部导航添加交换入口 | P0 | EXC-03 | — | `render.js`, `components.js` | 0.1d |
| EXC-06 | NPC名池扩展≥30个名字 | P1 | EXC-02 | ✅ 可并行 | `exchange.js` | 0.2d |
| EXC-07 | 交换记录历史（最近10条）+ UI | P1 | EXC-02, EXC-03 | — | `exchange.js` | 0.3d |
| EXC-08 | Toast通知 + 拒绝反馈语 | P1 | EXC-02 | ✅ 可并行 | `exchange.js` + `components.js` | 0.3d |

**碎片交换 P0 合计：2.3 人日 | P0+P1 合计：3.1 人日**

### 2.5 Sprint 3 总计

| 系统 | P0 估时 | P1 估时 | 合计 | 风险 |
|------|:---:|:---:|:---:|:---:|
| 阵型系统 | 3.4d | 1.6d | 5.0d | 中 |
| 装备洗炼 | 3.6d | 1.2d | 4.8d | **高** |
| 离线小喽啰 | 2.2d | 1.0d | 3.2d | 低 |
| 碎片交换 | 2.3d | 0.8d | 3.1d | 中 |
| **合计** | **11.5d** | **4.6d** | **16.1d** | — |

> 以上为纯开发估时，×1.3 系数 ≈ **21 人日**，与 PM 方案的 16.5~20.5 人日接近。

---

## 三、State 扩展方案

### 3.1 新增字段总览

```javascript
// === Sprint 3 State 扩展 ===
{
  // ---- 阵型系统 ----
  formation: {
    current: "一字长蛇阵",              // 当前激活阵型ID
    unlocked: ["一字长蛇阵"],          // 已解锁阵型列表
    slots: {                           // 站位分配（key: heroId）
      front: ["lin_chong", "lu_zhishen"],  // 前排好汉ID
      back:  ["song_jiang", ""]            // 后排好汉ID（空位="")
    }
  },

  // ---- 碎片交换 ----
  fragments: {                         // 好汉碎片背包
    "hua_rong": 15,
    "song_jiang": 22
  },
  exchangeHistory: [                   // 交换记录（最近10条）
    {
      date: "2026-05-24",
      npcName: "李都头",
      give: { heroId: "hua_rong", count: 8 },
      receive: { heroId: "song_jiang", count: 8 },
      accepted: true
    }
  ],
  exchangeDailyCount: 0,               // 今日已接受次数
  exchangeDailyDate: "",               // 重置日期(YYYY-MM-DD)
  exchangePendingOffer: null,           // 待处理的交换请求（登录弹窗用）

  // ---- 装备洗炼 ----
  // （无新增顶层字段，改造成 equipment[] 内字段）
  // equipment[].fixed_affixes[]
  // equipment[].random_affixes[]
  // equipment[].refineCount
  refineHistory: [                     // [可选] 洗炼历史（最近5条）
    // { time: 1700000000000, equipId: "spear_rare_01", oldAffix: {...}, newAffix: {...}, kept: true }
  ],

  // ---- 离线小喽啰 ----
  idle: {
    // ... 现有字段 ...
    minionPending: false,              // 是否有未领取的小喽啰收益
    minionExtraRewards: null,          // 待领取的额外收益
    minionEvents: []                   // 离线小喽啰事件记录
  }
}
```

### 3.2 DEFAULT_STATE 更新

```javascript
export const DEFAULT_STATE = Object.freeze({
  // ... 现有字段保持不变 ...
  
  // Sprint 3 新增
  formation: {
    current: "一字长蛇阵",
    unlocked: ["一字长蛇阵"],
    slots: { front: [], back: [] }
  },
  fragments: {},
  exchangeHistory: [],
  exchangeDailyCount: 0,
  exchangeDailyDate: "",
  exchangePendingOffer: null,
  refineHistory: [],
  
  // idle 扩展（在已有 idle 对象内）
  // idle.minionPending 在 normalize 中动态初始化
});
```

### 3.3 normalizeState 兼容处理

```javascript
export function normalizeState(state = {}) {
  const base = structuredCloneSafe(DEFAULT_STATE);
  const s = { ...base, ...state,
    // ... 现有嵌套合并逻辑 ...
    
    // === Sprint 3 新增 ===
    
    // 阵型
    formation: state.formation 
      ? { ...base.formation, ...state.formation, slots: { ...base.formation.slots, ...state.formation.slots } }
      : base.formation,
    
    // 碎片
    fragments: typeof state.fragments === "object" && !Array.isArray(state.fragments)
      ? state.fragments
      : base.fragments,
    exchangeHistory: Array.isArray(state.exchangeHistory)
      ? state.exchangeHistory.slice(-10)
      : base.exchangeHistory,
    exchangeDailyCount: typeof state.exchangeDailyCount === "number"
      ? state.exchangeDailyCount
      : base.exchangeDailyCount,
    exchangeDailyDate: state.exchangeDailyDate || base.exchangeDailyDate,
    exchangePendingOffer: state.exchangePendingOffer || null,
    
    // 洗炼历史
    refineHistory: Array.isArray(state.refineHistory)
      ? state.refineHistory.slice(-5)
      : base.refineHistory,
    
    // 装备兼容迁移
    equipment: (Array.isArray(state.equipment) ? state.equipment : base.equipment)
      .map(migrateEquipment),
  };
  
  // idle 扩展
  s.idle = {
    ...s.idle,
    minionPending: s.idle.minionPending ?? false,
    minionExtraRewards: s.idle.minionExtraRewards || null,
    minionEvents: Array.isArray(s.idle.minionEvents) ? s.idle.minionEvents : [],
  };
  
  return s;
}

// 装备实例迁移函数
function migrateEquipment(e) {
  // 已有结构化数据，直接返回
  if (Array.isArray(e.fixed_affixes)) return e;
  
  // 旧格式迁移：从 stat 文本解析
  const fixed_affixes = [];
  const statText = e.stat || "";
  const match = statText.match(/^(.+?)\s*\+(\d+)/);
  if (match) {
    fixed_affixes.push({ type: match[1], value: parseInt(match[2]) });
  }
  
  return {
    ...e,
    fixed_affixes,
    random_affixes: Array.isArray(e.random_affixes) ? e.random_affixes : [],
    refineCount: e.refineCount || 0,
  };
}
```

### 3.4 新增 API 清单

| 函数 | 所属文件 | 签名 | 职责 |
|------|----------|------|------|
| `applyFormationBonus(state)` | `formation.js` | state → {frontBonus, backBonus} | 计算阵型加成 |
| `switchFormation(state, formationId)` | `formation.js` | state × id → new state | 切换阵型 |
| `setFormationSlot(state, heroId, position)` | `formation.js` | state × heroId × "front"\|"back" → new state | 站位分配 |
| `refineEquipment(state, equipId)` | `state.js` | state × equipId → {newState, oldAffix, newAffix} | 洗炼 |
| `applyRefineResult(state, equipId, kept)` | `state.js` | state × equipId × boolean → new state | 确认/放弃洗炼 |
| `generateMinionReport(state, idleResult)` | `idleReports.js` | state × idleResult → {narrative, events, extraRewards} | 生成小喽啰汇报 |
| `claimMinionRewards(state)` | `state.js` | state → new state | 领取小喽啰额外收益 |
| `generateNPCExchange(state)` | `exchange.js` | state → ExchangeOffer | 生成NPC交换请求 |
| `acceptExchange(state, offerId)` | `state.js` | state × offerId → new state | 接受交换 |
| `rejectExchange(state, offerId)` | `state.js` | state × offerId → new state | 拒绝交换 |
| `resetExchangeDaily(state, today)` | `state.js` | state × date → new state | 跨天重置交换次数 |

---

## 四、实现顺序建议

### 4.1 推荐执行顺序

```
Phase 0: 基础设施（0.5d）
├── REF-01 装备数据模型改造（normalizeState 迁移逻辑）
└── 回归测试：强化/穿戴/卸下功能不受影响

Phase 1: 阵型系统（3.4d）
├── FM-01 state 新增 formation 字段
├── FM-02 formation.js 核心逻辑
├── FM-03 battle.js 接入阵型加成  ──┐ 可并行
├── FM-04 formation.js UI 面板    ──┤
├── FM-05 底部导航入口             ──┘
└── FM-06 阵型解锁逻辑

Phase 2: 装备洗炼（2.8d，REF-01 已完成）
├── REF-02 enhanceEquipment 适配新模型
├── REF-03 renderEquipment UI 适配 ──┐ 可并行
├── REF-04 reforge.js 洗炼逻辑    ──┤
├── REF-05 洗炼UI（弹窗+按钮）    ──┘
└── REF-06 银两不足提示

Phase 3: 离线小喽啰（2.2d）
├── MIN-01 minion_events.json
├── MIN-02 idleReports.js 核心 ──┐ 可并行
├── MIN-03 idle.js 集成          ──┤
├── MIN-04 UI 汇报弹窗          ──┤
└── MIN-05 额外收益入账         ──┘

Phase 4: 碎片交换（2.3d）
├── EXC-01 state 新增 fragments 字段
├── EXC-02 exchange.js 核心逻辑
├── EXC-03 exchange.js UI 面板 ──┐ 可并行
├── EXC-04 每日上限+冷却        ──┤
└── EXC-05 底部导航入口         ──┘

Phase 5: P1 冲刺（4.6d）
├── FM-07~10 阵型 P1
├── REF-07~09 洗炼 P1
├── MIN-06~08 小喽啰 P1
└── EXC-06~08 交换 P1
```

### 4.2 推理依据

1. **Phase 0 优先改造数据模型**：所有后续功能（REF-02~05）依赖新的 `random_affixes` 字段，这是最大阻塞点，必须第一个完成
2. **阵型优先于洗炼**：阵型不涉及数据模型重构，独立性强，可并行推进；洗炼必须在 REF-01 后启动
3. **小喽啰和碎片交换可并行**：两者无数据模型依赖，可在阵型/洗炼开发期间并行启动
4. **P1 统一最后冲刺**：P0 交付后评估质量，P1 的动画/扩展/细节在稳定基础上追加

### 4.3 风险节点

| 节点 | 风险 | 缓解措施 |
|------|------|----------|
| REF-01 数据模型迁移 | 旧存档解析失败导致数据丢失 | 迁移逻辑加入 try-catch + 保留原始 `stat` 字段做降级显示 |
| FM-03 战斗引擎改动 | `heroToUnit` 修改影响战斗平衡 | 仅加成乘法（atk × bonus），不改伤害公式其他部分 |
| EXC-04 每日重置逻辑 | 跨天判断时间精度问题 | 用 `new Date().toDateString()` 比较日期，不依赖毫秒 |

---

## 五、16个PM决策点技术拍板

### 5.1 阵型系统（4个）

| 编号 | PM问题 | 架构拍板 | 理由 |
|------|--------|----------|------|
| **D-FM-01** | 阵型是否影响攻击目标逻辑？ | **MVP 不改变攻击目标**。`heroToUnit()` 仅在 `atk/def/hp` 上应用加成系数，不修改 `side`/目标选择逻辑 | 攻击目标逻辑涉及敌方AI和防线概念，MVP 不应引入。P2 引入"盾卫"技能再考虑 |
| **D-FM-02** | 不足4人阵型效果是否打折？ | **不额外惩罚**。阵型加成按实际站位应用，空位不影响已上阵好汉的加成 | 简化代码，`applyFormationBonus` 直接遍历 `slots.front/back` 并过滤空位 |
| **D-FM-03** | 好汉前后排是否固定？ | **完全自由分配**。`slots.front/back` 存 `heroId[]`，玩家可将任意好汉放任意位。`recommendSlot(heroId)` 函数根据 hero.role 返回推荐位（护卫→前，输出→后） | 给玩家战术自由度，推荐位仅做UI提示不强制 |
| **D-FM-04** | 阵型切换是否消耗资源？ | **MVP 完全免费**。`switchFormation()` 直接更新 `formation.current`，无资源校验 | P2 可引入"变阵令"，但 MVP 阶段减少摩擦 |

### 5.2 装备洗炼（4个）

| 编号 | PM问题 | 架构拍板 | 理由 |
|------|--------|----------|------|
| **D-REF-01** | 洗炼是否能洗出更差词缀？ | **允许，但玩家可选保留/替换**。`refineEquipment()` 返回 `{oldAffix, newAffix}`，不自动应用。玩家点击"替换"才调用 `applyRefineResult(state, equipId, kept=true)` | 这是赌博感的核心，"确定替换"两步确认保证不会误操作 |
| **D-REF-02** | 洗炼是否有概率失败？ | **MVP 无失败机制**。洗炼 100% 成功替换，随机性仅体现在"新词缀类型和数值" | 失败机制需要额外的UI状态（"洗炼失败，装备未变化"），增加复杂度但体验差。银两消耗本身就是成本 |
| **D-REF-03** | 装备数据模型改造谁负责？ | **架构师负责 `normalizeState` 迁移逻辑 + 测试用例，实现者只需在新生成装备时写入结构化字段** | 已在第一节完成影响评估，迁移函数可作为公共工具给各开发者使用 |
| **D-REF-04** | 洗炼数值范围是否从 `equipment.json` 读取？ | **是**。洗炼池定义在 `reforge.js` 内按 quality 创建映射表（参考 `equipment.json` 的 quality→`random_affix_count`），数值范围从 `equipment.json.affixes` 读取 | 策划只需改 JSON 即可调参 |

### 5.3 离线小喽啰（4个）

| 编号 | PM问题 | 架构拍板 | 理由 |
|------|--------|----------|------|
| **D-MIN-01** | 汇报弹窗是否需要"跳过"按钮？ | **保留"收下"按钮，0.5秒后才可点击**。实现：按钮初始 `disabled`，`setTimeout(() => btn.disabled=false, 500)` | 不强制阅读但鼓励浏览，0.5秒足够扫一眼第一条叙事 |
| **D-MIN-02** | 额外收益量如何确定？ | **挂机银两的 2%~5%**。`generateMinionReport()` 取 `idleResult.silver × (0.02 + Math.random() * 0.03)` | 微量收益避免经济通胀，主要价值在叙事趣味 |
| **D-MIN-03** | 事件模板是否配置化？ | **是，新建 `src/config/minion_events.json`**，结构与 `idle.js` 的 `EVENT_POOL` 一致但用JSON | 策划增删模板无需改代码，P1 必做 |
| **D-MIN-04** | `generateMinionReport()` 放哪？ | **放 `idle.js`**，与 `calculateIdleReward()` 在同一文件。理由：两者逻辑紧耦合（report 依赖 idleResult），分开反而增加调用链复杂度 | PM 建议与架构判断一致 |

### 5.4 碎片交换（4个）

| 编号 | PM问题 | 架构拍板 | 理由 |
|------|--------|----------|------|
| **D-EXC-01** | 无碎片时面板如何展示？ | **展示引导文案："暂无可交换碎片，推图可获得好汉碎片"** + 隐藏"打探江湖消息"按钮 | 空状态引导是标准UI模式，不隐藏面板保持入口可见 |
| **D-EXC-02** | NPC 请求的碎片策略？ | **优先请求玩家碎片≥5的冗余类型**。算法：`playerFragments` 按 count 降序排列→取 top 3 → 随机选1个作为 NPC 请求目标 | 提高玩家接受意愿，同时NPC提供的碎片为玩家没有或最少的类型 |
| **D-EXC-03** | `fragments` 初始值？ | **新玩家 `fragments = {}`**（空背包）。碎片来源：推图BOSS掉落、离线巡逻、签到奖励（P1补充产出） | Sprint 3 需要确认有至少1种碎片产出途径，否则交换系统成空壳 |
| **D-EXC-04** | 是否支持跨品质交换？ | **MVP 不允许**。品质校验在 `generateNPCExchange()` 中通过 `heroes.json` 的 `rarity` 字段判断（★★★→天罡，★★→地煞），天罡只↔天罡 | 保持简洁，GDD 已有规定，不额外增加复杂度 |

---

## 六、技术决策总结

### 6.1 关键设计原则

1. **渐进式改造 > 大爆炸重构**：装备数据模型保留 `stat` 文本作显示字段 + 新增 `affixes[]` 作结构化数据，两套并存逐步过渡
2. **数据模型向后兼容**：`normalizeState()` 加入迁移函数，旧存档自动转换不丢数据
3. **新功能独立模块**：每个系统新建独立文件（`formation.js`/`reforge.js`/`idleReports.js`/`exchange.js`），不污染现有代码
4. **UI 新建独立面板**：`formation.js`/`exchange.js` 面板新建，不修改已有面板的渲染逻辑
5. **战斗引擎最小侵入**：`heroToUnit()` 仅乘加成系数，不改战斗核心算法

### 6.2 技术债标记

| 编号 | 内容 | 为什么是技术债 | 计划解决 Sprint |
|------|------|------|:---:|
| TD-S3-01 | 装备 `stat` 文本与 `affixes[]` 双轨并行 | 渲染时数据来源不统一，后期需统一为 affixes 驱动 | Sprint 4 |
| TD-S3-02 | `heroToUnit` 不接收 formation 参数，需从 state 隐式读取 | 函数式纯度差，单元测试困难 | Sprint 4 |
| TD-S3-03 | 碎片交换为NPC模拟，非真实P2P | P2 需重构为真实网络交换 | Sprint 6+ |
| TD-S3-04 | minion_events.json 为P1，初期硬编码在 idleReports.js | 策划调参需改代码 | Sprint 3 P1 即解决 |
| TD-S3-05 | PRIMARY_TABS 增至 8 项，移动端底栏拥挤 | 需要分组或滑动 | Sprint 4 |

---

> **文档结束** | 归档至 `研发文档/ARCH-Sprint3-任务分解.md`  
> **下一步：** Team-lead 审阅后分配 Phase 0~5 具体开发者任务
