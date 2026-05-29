# ARCH-Sprint14-GDD深度系统任务分解

> V1.0 | 2026-05-26 | gao-s14（架构师）
> 输入：PM-Sprint14-GDD对照方案.md + 完整代码库审查

---

## 一、代码基审计结论

### 审查文件及其关键发现

| 文件 | 当前规模 | 关键发现 |
|------|----------|----------|
| `state.js` | ~130行(默认值段) | `rebirth` 字段仅有 `{count,points,bonuses}`，无聚义/声望/商店；无 `sessionDecisions`/`trainingPlan`/`milestones`/`storyChoices`/`endingWeights`/`assemblyHall`/`council`/`prestige` 等字段 |
| `story.js` | 199行 | 纯固定叙述 `STORY_CHAPTERS{1..10}`，仅 `getStoryChapter/markStoryRead/applyStoryReward`，无分支选择/权重/多结局 |
| `battle.js` | 459行 | `tickBattle→advanceRound→finishFight` 流程，通关条件 `wave>=9` 进入下一关，`isBoss`/`isMilestone` 标注存在可复用 |
| `rebirth.js` | 227行 | 50关转生：`canRebirth/calcRebirthReward/doRebirth/BONUS_TYPES/upgradeBonus`，无第4章准入、无聚义值、无商店、无三层声望 |
| `guild.js` | ~130行 | 公会CRUD+Boss计算（`BOSS_CONFIG`/`calcBossHP`），无城墙/宣战/双阵容/周循环 |
| `ui/bindEvents.js` | 1317行 | 单一函数 `bindEvents(app)` 管理所有事件，已有 `rebirth`/`story`/`guild` 事件绑定 |

### 并行度评分

- **可3人并行**的系统：聚义声望(独立)、好汉传记(独立)、议事厅(独立)
- **需1人串行**的系统：AVG选择+多结局(同文件)+微决策+训练计划+里程碑(共享state.js)
- **后置依赖**的系统：公会战(联网成熟后)、限时活动(运营期)

---

## 二、10个系统技术方案

### P0-1：装备合成系统 `equipFusion.js`

**改动范围**：新建1个文件 + 改2个文件 + 改1个面板，预估总行数 ≈180行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **新建** | `src/systems/equipFusion.js` | ~90行 | 核心逻辑：`getFusionGroups(equipment[])->{quality:equip[]}` / `canFusion(group)->bool` / `doFusion(state,group)->newState` / 品质映射common→good→rare→epic→legendary / `FUSION_COST[quality]`银两消耗表 |
| 改动 | `src/ui/panels/equipment.js` | +40行 | 在装备面板底部新增「合成」tab区域，渲染：每组同品质装备列表 + 合成按钮 + 预览下一品质产物 |
| 改动 | `src/ui/bindEvents.js` | +15行 | 新增 `handleEquipFusionPreview/Confirm` 事件处理器，调用 `equipFusion.js` |
| 改动 | `src/systems/state.js` | +5行 | 可选：DEFAULT_STATE 中新增 `equipmentFusion: { history: [] }` 记录合成历史 |

**配方规则**：
```
common×3 + 500银 → good随机×1
good×3   + 2000银 → rare随机×1
rare×3   + 5000银 → epic随机×1
epic×3   + 15000银 → legendary随机×1
```

**依赖**：无（仅读 `state.equipment` 数组和 `state.resources.silver`）
**并行度**：独立开发，可与 P0-3/P1-7/P1-8 并行

---

### P0-2：梁山聚义声望系统（改造 rebirth.js）

**改动范围**：改造1个文件 + 改1个面板 + 改1个事件文件，预估总行数 ≈300行（净增+150行）

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **改造** | `src/systems/rebirth.js` | +120行（改写） | **(a)** 准入条件：`REBIRTH_STAGE_MIN=50` → 改为第4章 `STAGE_4 = 20`（根据故事触发点 `story.js:STORY_TRIGGER_STAGES[3]=15`，第4章完结后即第20关后解锁聚义）；**(b)** 新增 `prestige` 声望系统：`prestigeLevel(1-10)`，聚义值=章节数×10；**(c)** 被动加成：`getPrestigeBonus(state)->{silverPct,grainPct,atkPct}`(+0.5%/聚义值)；**(d)** 聚义商店：`PRESTIGE_SHOP`(10项物品，消耗声望点)；**(e)** 三层声望：聚义→轮回→飞升，每层10级递增奖励；**(f)** 保留原有 `rebirth.count/points/bonuses` 向后兼容 |
| 改动 | `src/ui/panels/rebirth.js` | +60行 | 改造面板：聚义值展示 + 声望等级进度条 + 聚义商店子面板 + 三层声望Tab切换 |
| 改动 | `src/ui/bindEvents.js` | +15行 | 新增 `handlePrestigeShopBuy/handleRebirthConfirm`(含聚义值计算) |
| 改动 | `src/systems/state.js` | +10行 | `rebirth` 扩展：`prestige: { level:0, points:0, shopPurchased:[] }` |

**State schema 扩展**（向后兼容）：
```js
rebirth: {
  count: 0,          // 原有字段保留
  points: 0,         // 原有字段保留
  bonuses: { atk:0, hp:0, silver:0, exp:0 },  // 原有字段保留
  prestige: {        // 新增
    level: 0,        // 声望等级 1-10
    points: 0,       // 当前声望点余额
    shopPurchased: [], // 已购物品id列表
  },
},
```

**依赖**：章节系统(已有 `progress.currentStageId`)；无其他系统依赖
**风险**：需确保 `rebirth.js` 原有 `doRebirth/canRebirth/upgradeBonus` 三个API签名不变
**并行度**：独立开发，修改范围仅 `rebirth.js`+其面板+state

---

### P0-3：文字AVG战斗选择系统（改造 story.js + battle.js）

**改动范围**：改造2个文件 + 改1个事件文件，预估总行数 ≈520行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **改造** | `src/systems/story.js` | +350行（重写后半） | **(a)** `AVG_CHOICES`：8章×14选择点，每个含2-3选项(data: {label,consequence,endingWeight[3],rewards})；**(b)** 触发判定 `shouldTriggerChoice(state,stageNum)->bool`：BOSS关（stage%10==0）30%概率，特殊关卡(8,16,24,32,40)100%；**(c)** 好汉存在性检测 `heroExists(state,heroId)->bool`（用于"派林冲替死"等条件选项）；**(d)** 选择执行 `applyChoice(state,choice)->newState`：更新结局权重+即时奖励；**(e)** 后果追溯 `getChoiceHistory(state)->[]`；**(f)** 保留原有 `getStoryChapter/markStoryRead` API |
| 改动 | `src/systems/battle.js` | +40行 | 在 `finishFight()` 中，当 `victory && enemy.isBoss` 时调用 `story.shouldTriggerChoice()`，若触发则返回 `AVG_CHOICE_TRIGGER` 标记 |
| 改动 | `src/ui/bindEvents.js` | +25行 | 新增 `handleAvgChoice/applayChoiceResult/renderChoicePanel` 事件；改造 `doBattleTick` 返回值的处理，识别 `AVG_CHOICE_TRIGGER` → 暂停自动战斗，弹窗显示选项 |
| 改动 | `src/systems/state.js` | +8行 | 新增：`story: { ..., choices: [], endingWeights: {domination:0, guardian:0, tragedy:0} }` |

**调用链**：
```
battle.tickBattle → advanceRound → finishFight(victory=true, isBoss=true)
  → story.shouldTriggerChoice(state, stage) → 若触发
  → 返回 { phase:"done", stageResult:"avg_choice", choices: [...] }
  → bindEvents 中拦截，弹出 AVG 选择面板
  → 玩家选择 → story.applyChoice → 更新结局权重 + 发放奖励 → 继续推图
```

**State schema 扩展**：
```js
story: {
  read: [],           // 原有字段保留
  currentChapter: null, // 原有字段保留
  choices: [],        // 新增：已做选择的记录 [{stage,choiceId,label,timestamp}]
  endingWeights: {    // 新增：3种结局权重累计
    domination: 0,    // 称霸结局
    guardian: 0,      // 守护结局
    tragedy: 0,       // 悲剧结局
  },
},
```

**依赖**：聚义回溯(`rebirth.prestige`)，但MVP可用 `story.choices[]` 本地回溯替代
**并行度**：依赖P0-2聚义声望（若需要聚义回溯，否则可独立先行）
**注意**：team-lead任务描述中"在battle.js的doBattleTick中接入"——实际入口是 `tickBattle`(已导出)，无 `doBattleTick` 函数；需在 `finishFight` 末尾（`return`前）拦截

---

### P0-4：Session微决策系统 `microDecisions.js`

**改动范围**：新建1个文件 + 改1个文件，预估总行数 ≈230行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **新建** | `src/systems/microDecisions.js` | ~140行 | **(a)** `EVENT_TEMPLATES`：12种事件(江湖救济/山贼伏击/隐士传功/黑店陷阱/衙门悬赏/豪绅宴请/药商兜售/马贩交易/奇遇洞穴/暗器高手/酒肆斗殴/林间偶遇)，每种含name/desc/3选项data；**(b)** `TRIGGER_RULES`：4种触发规则——每5关(15%概率)/离线归来/每日首次(100%)/建筑升级；**(c)** `shouldTrigger(state,triggerType)->bool` 判定函数；**(d)** `rollEvent(state)->event` 随机选取；**(e)** `applyMicroDecision(state,choice)->newState`；**(f)** 60秒超时兜底逻辑 `getFallbackOption(event)->1`(选最安全选项) |
| 改动 | `src/systems/battle.js` | +30行 | 在 `finishFight()` 通关时（`wave>=9 → newStage`）加入15%概率触发微决策，新增返回值 `stageResult:"micro_decision"` 标记 |
| 改动 | `src/systems/state.js` | +8行 | 新增 `sessionDecisions: { lastTriggerStage:0, todayFirstDone:false, history:[] }` |

**State schema 扩展**：
```js
sessionDecisions: {
  lastTriggerStage: 0,     // 上回触发关卡号（防连发）
  todayFirstDone: false,   // 每日首次是否已触发
  sessionSinceOffline: 0,  // 本次在线经历的关数
  history: [],             // 决策记录 [{eventId,choice,result}]
},
```

**依赖**：战斗系统(已有)、资源系统(已有 `addRewards/spendSilver`)
**并行度**：与P0-1/P0-3并行，但battle.js改动需协调（P0-3和P0-4都改 `finishFight` 返回值）
**风险点**：battle.js 同一函数被两个系统改造，必须协调合并顺序（建议P0-4在P0-3之后）

---

### P1-5：训练计划系统 `trainingPlans.js`

**改动范围**：新建1个文件 + 改2个文件，预估总行数 ≈260行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **新建** | `src/systems/trainingPlans.js` | ~140行 | **(a)** `PLAN_TYPES`：6种策略(速推/囤积/均衡/只升级/只强化/智能)；**(b)** 解锁条件：`canActivate(state)->bool`（建筑聚义厅≥Lv.3）；**(c)** `planTick(state)`：每N秒自动执行一轮——检查6项可逆操作：①升级最低等级好汉 ②强化最低品质装备 ③自动升建筑 ④自动抽卡(有将魂时) ⑤自动扫荡(有体力时) ⑥收菜；**(d)** `PLAN_BLACKLIST`：7项不可逆操作(分解/洗练/转生/改名/踢人/删好友/卖装备)；**(e)** 消耗计算 `getPlanCost(state,planType)->resources` |
| 改动 | `src/ui/panels/home.js` | +60行 | 在主页新增训练计划面板区域：当前计划显示 + 6种计划选择器 + 激活/暂停按钮 + 执行日志 |
| 改动 | `src/ui/bindEvents.js` | +20行 | 新增 `handlePlanSelect/handlePlanToggle/handlePlanTick` 事件 |
| 改动 | `src/systems/state.js` | +8行 | 新增 `trainingPlan: { active:null, level:0, lastTick:0, logs:[], stats:{} }` |

**State schema 扩展**：
```js
trainingPlan: {
  active: null,           // 当前激活的计划ID，null为未激活
  level: 0,              // 计划效率等级(随使用时间提升)
  lastTick: 0,           // 上次tick时间戳
  logs: [],              // 最近10条执行日志
},
```

**依赖**：好汉系统(已有 `getHeroes/upgradeHero`)、装备系统(已有 `getEquipment/enhanceEquipment`)、建筑系统(已有 `getBuildings/upgradeBuilding`)、资源系统(已有)
**并行度**：可与P0-4微决策并行(state.js字段独立)

---

### P1-6：多结局判定系统（扩展 story.js）

**改动范围**：改造1个文件 + 改1个文件，预估总行数 ≈180行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **改造** | `src/systems/story.js` | +120行 | **(a)** `ENDING_DEFINITIONS`：3种结局——①霸业结局(dominationWeight≥7触发) ②守护结局(guardianWeight≥7触发) ③悲剧结局(tragedyWeight≥7触发)；**(b)** `calcFinalEnding(state)->endingId`：通关第8章后，取最大权重值；**(c)** `ENDING_CUTSCENES`：每种结局专用end画面文本；**(d)** `applyEndingReward(state,endingId)->state`：结局专属奖励；**(e)** 14选择点权重表：每个选择累加对应结局+1~3 |
| 改动 | `src/systems/battle.js` | +15行 | 在 `finishFight()` 中检测 `stage==45`(第8章通关) → 调用 `story.calcFinalEnding()` 触发结局判定 |
| 改动 | `src/systems/state.js` | +3行 | `story.endingWeights`(已在P0-3中新增，此处不需额外改动) |

**与P0-3的关系**：同一 `story.js` 文件，强耦合——P1-6必须在P0-3完成后在同一代码域继续开发。建议同一工程师负责。

**依赖**：P0-3 AVG战斗选择（权重数据来源）
**并行度**：串行在P0-3后

---

### P1-7：好汉传记副本系统 `biography.js`

**改动范围**：新建2个文件 + 改2个文件，预估总行数 ≈400行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **新建** | `src/systems/biography.js` | ~180行 | **(a)** `BIOGRAPHY_DUNGEONS`：先做8个——林冲/鲁智深/武松/宋江/卢俊义/李逵/吴用/花荣传记，每个含3波敌人+专属机制(如林冲关敌方全体着火每回合-5%HP)；**(b)** 解锁条件 `canEnter(state,heroId)->bool`：拥有该好汉 && 好汉等级≥30；**(c)** `generateBioEnemies(heroId,wave)->enemy[]`：根据传记配置生成敌人；**(d)** `BIO_REWARDS`：首通奖励(专属宠物×1+碎片×30)；**(e)** `checkBioCleared(state,heroId)->bool` |
| **新建** | `src/ui/panels/biography.js` | ~150行 | 传记面板：好汉列表(已拥有/未拥有) + 传记详情(故事文本/敌人预览/奖励预览) + 出征按钮 + 进度追踪。复用 `battle.js` 的 `tickBattle` 引擎 |
| 改动 | `src/ui/bindEvents.js` | +25行 | 新增 `handleBioSelect/handleBioStart/handleBioTick`——复用战斗引擎但限制单人出战(`team.slice(0,1)`) |
| 改动 | `src/systems/state.js` | +5行 | 新增 `biography: { cleared: [], pets: [] }` |

**State schema 扩展**：
```js
biography: {
  cleared: [],    // 已通关的英雄ID列表
},
```

**依赖**：宠物系统(已有 `pets.js`)、战斗引擎(已有 `battle.js tickBattle`)、好汉系统(已有)
**并行度**：完全独立，文件全新，不与其他系统冲突

---

### P1-8：梁山议事厅系统 `council.js`

**改动范围**：新建2个文件 + 改2个文件，预估总行数 ≈280行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **新建** | `src/systems/council.js` | ~150行 | **(a)** `DIALOG_TEMPLATES`：5种对话模板——闲聊(15%)/争执(30%)/切磋(20%)/仗义疏财(10%)/特殊条件(100%触发)，共40条MVP对话(5模板×8组+4特殊触发)；**(b)** `VARIABLE_POOL`：参数化变量 `{hero1,hero2,place,item,emotion,...}` 注入模板；**(c)** `TRIGGER_CONDITIONS`：每日1~2次(远程在线≥10分钟后触发)；**(d)** `DIALOG_RESULTS`：每模板对应结果(羁绊+1~3/好汉好感度+5~15/获得资源)；**(e)** `SPECIAL_TRIGGERS`：4种特殊条件——①林冲+高俅都在队内 ②武松+西门庆 ③宋江+李逵 ④顾大嫂+孙新 |
| **新建** | `src/ui/panels/council.js` | ~90行 | 议事厅面板：忠义堂背景 + 对话气泡(带角色头像) + 玩家回应选项 + 羁绊发现提示 |
| 改动 | `src/ui/bindEvents.js` | +20行 | 新增 `handleCouncilDialog/handleCouncilReply` 事件 |
| 改动 | `src/systems/state.js` | +5行 | 新增 `assemblyHall: { unlocked:false, dialogsSeen:[], todayCount:0, lastDialogAt:0 }` |

**State schema 扩展**：
```js
assemblyHall: {
  unlocked: false,        // 是否已解锁（建筑忠义堂Lv.5）
  dialogsSeen: [],        // 已看过的对话ID（防重复）
  todayCount: 0,          // 今日已触发次数（上限2）
  lastDialogAt: 0,        // 上次触发时间戳
},
```

**依赖**：羁绊系统(已有 `bonds.js`)、好汉系统(已有)、建筑系统(已有)
**并行度**：完全独立，与P0-1/P0-2/P1-7均可并行

---

### P2-9：里程碑事件系统

**改动范围**：改动2个文件 + 新建1个面板，预估总行数 ≈160行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| 改动 | `src/systems/battle.js` | +30行 | 在 `finishFight()` 中：`stage % 5 === 0` 时已有 `isMilestone` 标记——在此处扩展调用 `milestones.trigger(state, stage)`；（注意：battle.js 第388行已有关卡里程碑奖励逻辑，需在现有基础上扩展） |
| 改动 | `src/systems/idle.js` | +30行 | 战力/收集/建筑里程碑检测：`checkPowerMilestone(state)/checkCollectMilestone(state)/checkBuildingMilestone(state)` |
| **新建** | `src/ui/panels/milestones.js` | ~60行 | 里程碑弹窗：锦旗动画 + 成就标题 + 奖励展示 + 「匿名公告」勾选 |
| 改动 | `src/ui/bindEvents.js` | +15行 | 新增 `handleMilestonePopup/handleMilestoneShare` |
| 改动 | `src/systems/state.js` | +5行 | 新增 `milestones: { triggered:[], lastPopupAt:0, anonymous:true }` |

**State schema 扩展**：
```js
milestones: {
  triggered: [],       // 已触发的里程碑ID列表
  lastPopupAt: 0,      // 上次弹窗时间戳
  anonymous: true,     // 是否匿名全服公告
},
```

**依赖**：battle.js/idle.js(已有)、全服公告(可选，MVP可跳过)
**串行原因**：battle.js 已有 P0-3/P0-4/P1-6 改动，此处是第4个改动同文件的系统——必须最后改

---

### P2-10：公会战系统（扩展 guild.js）

**改动范围**：改造1个文件 + 改1个面板 + 服务端，预估总行数 ≈350行

| 操作 | 文件 | 行数 | 关键细节 |
|------|------|------|----------|
| **改造** | `src/systems/guild.js` | +150行 | **(a)** `WAR_CONFIG`：周五12:00~周日24:00，匹配规则(公会等级±1)；**(b)** `WALL_SYSTEM`：3层城墙(前墙/内城/主城)，每层HP+守将；**(c)** `ATTACK_TEAM/DEFENSE_TEAM`：双阵容设置；**(d)** `doWarAttack(state,targetWall)->result`：一次攻城结算；**(e)** `WAR_SCORE` 积分规则(按Hp%×难度系数)；**(f)** 周结算 `resolveWeeklyWar(state)->rankings` |
| 改动 | `src/ui/panels/guild.js` | +100行 | 公会战子面板：城墙3D视图 + 守将信息 + 攻击/防守阵容选择器 + 积分排行榜 + 战报 |
| 改动 | `src/ui/bindEvents.js` | +25行 | 新增 `handleWarAttack/handleWarSetTeam/handleWarView` |
| 改动 | `src/systems/state.js` | +5行 | 扩展 `guild` 字段：`war: { phase, walls, attackTeam:[], defenseTeam:[], score }` |

**State schema 扩展**（位于 `guild` 内）：
```js
guild: {
  // ...原有字段
  war: {
    phase: "idle",          // idle|match|attacking|settled
    opponent: null,         // 对手公会ID
    walls: [],              // 三墙状态 [{name,hp,maxHp,guard}]
    attackTeam: [],         // 攻击阵容（好汉ID数组）
    defenseTeam: [],        // 防守阵容
    score: 0,
    attacksLeft: 10,        // 本周剩余攻击次数
    contributions: {},      // 成员积分贡献
  },
},
```

**依赖**：公会系统(已有 `guild.js`)、PVP阵容(已有)、联网服务端 `server/index.cjs`
**并行度**：P2优先级，可在所有P0/P1完成后独立开发

---

## 三、State Schema 完整扩展方案

### 统一扩展节点（建议在Week 1集中完成）

```js
// state.js DEFAULT_STATE 新增字段（一次性扩展）
const DEFAULT_STATE_V2 = Object.freeze({
  // ========== 原有字段保留 ==========
  player: { ... },
  progress: { ... },
  resources: { ... },
  team: [ ... ],
  equipment: [ ... ],
  achievements: { ... },
  inventory: { ... },
  stats: { ... },
  idle: { ... },
  battle: { ... },
  buildings: [],
  pets: [],
  petFood: 0,
  staminaLastTick: Date.now(),
  fragments: {},
  exchangeDaily: { date: "", count: 0 },
  exchangeHistory: [],
  skins: { equipped: {}, owned: [] },
  vip: { level: 0, totalSpent: 0 },

  // ========== Sprint 14 新增字段 ==========

  // P0-2：聚义声望（扩展 rebirth）
  rebirth: {
    count: 0,
    points: 0,
    bonuses: { atk: 0, hp: 0, silver: 0, exp: 0 },
    prestige: { level: 0, points: 0, shopPurchased: [] },  // 新增
  },

  // P0-3 + P1-6：AVG选择 + 多结局（扩展 story）
  story: {
    read: [],
    currentChapter: null,
    choices: [],                                    // 新增
    endingWeights: { domination: 0, guardian: 0, tragedy: 0 },  // 新增
  },

  // P0-4：Session微决策（新增）
  sessionDecisions: {
    lastTriggerStage: 0,
    todayFirstDone: false,
    sessionSinceOffline: 0,
    history: [],
  },

  // P1-5：训练计划（新增）
  trainingPlan: {
    active: null,
    level: 0,
    lastTick: 0,
    logs: [],
  },

  // P1-7：好汉传记副本（新增）
  biography: {
    cleared: [],
  },

  // P1-8：梁山议事厅（新增）
  assemblyHall: {
    unlocked: false,
    dialogsSeen: [],
    todayCount: 0,
    lastDialogAt: 0,
  },

  // P2-9：里程碑事件（新增）
  milestones: {
    triggered: [],
    lastPopupAt: 0,
    anonymous: true,
  },

  // P2-10：公会战（扩展 guild，动态初始化）
  // guild.war 字段在 guild.js 的 createGuild 中初始化
});
```

### 迁移策略

1. **向后兼容**：所有新增字段使用默认值，已有存档的 `loadFromLocal` 不会丢失数据
2. **`normalizeState` 合并**：在 `state.js` 的 `normalizeState()` 中增加对新字段的默认值合并逻辑
3. **测试要点**：覆盖空存档(新玩家)、旧存档迁移、新增+删除字段边界情况

---

## 四、battle.js 改动叠加分析（关键协调点）

`battle.js` 的 `finishFight()` 函数是4个系统(微决策/AVG选择/多结局/里程碑)的注入点，必须有序叠加：

```
finishFight(victory, state)  ← 当前状态
  │
  ├─ [P0-4微决策] 新增：通关后15%概率触发
  │    return { ..., stageResult: "micro_decision", microEvent }
  │
  ├─ [P0-3 AVG选择] 新增：BOSS战胜后30%/100%触发
  │    return { ..., stageResult: "avg_choice", choices }
  │
  ├─ [P1-6 多结局] 新增：stage==45触发结局判定
  │    return { ..., stageResult: "ending", endingId }
  │
  ├─ [P2-9 里程碑] 扩展：stage%5==0 增加弹窗触发
  │    return { ..., stageResult: "milestone", milestoneData }
  │
  └─ [原有] 关卡推进 / 波次推进逻辑不变
```

**推荐叠加顺序**：微决策 → AVG选择 → 多结局 → 里程碑（由早到晚，互不覆盖，用优先级链判定）

**合并方案**（单个 `stageResult` 字段，优先级：ending > avg_choice > milestone > micro_decision > 原有逻辑）：
```js
// finishFight 伪代码
if (victory && stage === 45) stageResult = "ending";
else if (victory && isBoss && shouldTriggerChoice()) stageResult = "avg_choice";
else if (victory && stage%5===0 && shouldTriggerMilestone()) stageResult = "milestone";
else if (victory && wave>=9 && shouldTriggerMicro()) stageResult = "micro_decision";
```

---

## 五、4轮执行计划

### 第1轮（State 基础 + P0 核心循环）

| 工程师 | 任务 | 预估 | 依赖 |
|--------|------|------|------|
| **A** | State.js 集中扩展（第3章 全部 6 个系统字段）+ normalizeState 迁移逻辑 | 1天 | 无 |
| **B** | P0-2 聚义声望（改造 rebirth.js + 面板） | 2天 | A(State) |
| **C** | P0-1 装备合成（新建 equipFusion.js + equipment panel） | 1.5天 | 无(State栏位可选) |

**里程碑交付**：State v2 schema 固化 + 聚义声望可玩 + 装备合成可玩
**风险**：A 任务先完成 State 后 B 才能开始——建议 A 半天完成后 B/C 立即开工

### 第2轮（P0 AVG + P0微决策）

| 工程师 | 任务 | 预估 | 依赖 |
|--------|------|------|------|
| **A** | P0-4 微决策（新建 microDecisions.js + battle.js改动） | 2天 | 第1轮State |
| **B** | P0-3 AVG选择（改造 story.js + battle.js 协调注入）+ P1-6 多结局（紧随） | 3天 | 第1轮聚义(可选) |
| **C** | P1-7 好汉传记副本（新建 biography.js + panel） | 2天 | 无(全新文件) |

**关键协调**：A和B都改 `battle.js` 的 `finishFight()`——B先行（AVG选择在boss战胜后触发，优先级高于微决策），A在B的改动基础上叠加

### 第3轮（P1 中长期留存 + P1 独立模块）

| 工程师 | 任务 | 预估 | 依赖 |
|--------|------|------|------|
| **A** | P1-5 训练计划（新建 trainingPlans.js + home panel） | 2天 | 第1轮State |
| **B** | P1-8 梁山议事厅（新建 council.js + panel） | 2天 | 第1轮State + 好汉系统 |
| **C** | P2-9 里程碑事件（battle.js/idle.js改动 + milestone panel） | 1.5天 | 第2轮battle.js最终版 |

**注意**：C 需要等第2轮的 battle.js 改动全部完成后再改（避免合并冲突）

### 第4轮（P2 联网 + 整合）

| 工程师 | 任务 | 预估 | 依赖 |
|--------|------|------|------|
| **A** | P2-10 公会战（扩展 guild.js + server） | 3天 | 公会系统+联网成熟 |
| **B** | 集成测试 + UI polish（6个新面板统一风格） | 2天 | 前3轮全部完成 |
| **C** | 平衡性调优（12种微决策奖励/6种训练效率/14选择点权重） | 1.5天 | 前3轮全部完成 |

---

## 六、风险与建议

### 高风险项

| 风险 | 等级 | 缓解措施 |
|------|------|----------|
| `battle.js` 被4个系统同时改造 | 高 | 第1轮不改battle.js，第2轮串行注入，确立 stageResult 优先级链 |
| `story.js` 重写可能破坏原有10章剧情 | 中 | 保留 `getStoryChapter/markStoryRead` 函数签名不变，新选择引擎作为附加模块 |
| `rebirth.js` 改造破坏原有转生逻辑 | 中 | prestige 作为 rebirth 子字段，原 `doRebirth/canRebirth` 入出口签名不变 |
| 多人并行导致 bindEvents.js 合并冲突 | 中 | 每个系统的事件处理器用独立函数名（如 `handleFusion*`/`handleAvg*`），在 `bindEvents` 末尾追加绑定 |

### 架构建议

1. **battle.js 的 stageResult 扩展模式**：建议用一个 `stageResultHandlers` Map，各系统注册自己的处理器，避免 if-else 金字塔：
   ```js
   const RESULT_HANDLERS = {
     ending: endingHandler,
     avg_choice: avgChoiceHandler,
     milestone: milestoneHandler,
     micro_decision: microHandler,
   };
   ```

2. **microDecisions.js 的可扩展事件模板**：12种事件配置化（JSON/数组），方便后续增加新事件类型

3. **所有新面板统一生命周期**：`render → mount → bindEvents → unmount`，与现有 `ui/panels/*.js` 模式保持一致

---

## 七、预估总工时

| 系统 | 新建文件 | 改造文件 | 预估工时 |
|------|----------|----------|----------|
| P0-1 装备合成 | 1 | 2 | 1.5天 |
| P0-2 聚义声望 | 0 | 3(重改) | 2天 |
| P0-3 AVG战斗选择 | 0 | 3(含battle协调) | 2.5天 |
| P0-4 微决策 | 1 | 2 | 2天 |
| P1-5 训练计划 | 1 | 2 | 2天 |
| P1-6 多结局 | 0 | 1(紧随P0-3) | 1天 |
| P1-7 好汉传记 | 2 | 2 | 2天 |
| P1-8 梁山议事厅 | 2 | 2 | 2天 |
| P2-9 里程碑 | 0 | 3 | 1.5天 |
| P2-10 公会战 | 0 | 3(+server) | 3天 |
| **合计** | **7新建** | **23改动** | **≈19.5天·人** |
| 3人并行折算 | | | **≈7天(1.5周)** |

---

> 文档结束。请 team-lead 确认后分派任务。
