# 《水浒好汉传》MVP 多 Agent 开发组织方案

**版本**: V1.0  
**目标版本**: V1.5.6 MVP  
**适用阶段**: 正式研发启动到首轮真机闭环  
**主控角色**: 主 Agent / Tech Lead

---

## 1. 组织目标

本方案不是把一个大需求拆成若干“功能点”，而是把项目组织成一支可持续运转的虚拟研发团队。  
目标有三件事：

1. 让多人并行开发时仍然维持单一版本口径、单一主链和单一验收标准。
2. 让每个 Agent 都有明确边界，避免重复施工和相互覆盖。
3. 让主 Agent 每天能看见真实进展，而不是只看到“很忙”。

---

## 2. 团队编制

### 2.1 主 Agent

**角色定位**: 项目主控 / 技术负责人 / 集成负责人

**职责**
- 维护 V1.5.6 MVP 范围，不允许需求偷偷膨胀到 V2.0
- 维护唯一任务板、优先级和依赖关系
- 分配 Agent ownership，避免同文件多人并改
- 审查跨模块接口、状态模型、配置口径、服务端边界
- 合并各线产出，做最终集成与回归
- 跟踪 blocker、返工、范围漂移和质量风险

**主 Agent 不亲自包办的事**
- 不自己吞掉全部功能实现
- 不在没有 ownership 的情况下和子 Agent 抢同一块代码
- 不把“测试、产品、联调”降级成开发完成后的附属动作

### 2.2 产品经理角色

**定位**: 范围守门员 + 体验验收负责人

**职责**
- 锁定 V1.5.6 MVP 功能边界
- 维护体验主链优先级：启动、挂机、战斗、领奖、存档、继续游戏
- 管理需求口径、UI 口径、文案口径
- 审核“看起来完成但用户不可用”的伪完成项
- 组织 Playtest 与体验结论回流

### 2.3 测试负责人角色

**定位**: 真机与回归质量负责人

**职责**
- 维护冒烟、回归、真机、弱网、断网、跨设备测试清单
- 将线上风险前置成测试用例
- 追踪 bug 生命周期与复测结论
- 输出版本准入结论

---

## 3. 多 Agent 分层

建议把团队分成 4 条主线，主 Agent 只做主控与集成。

### A. 客户端线
- A1 启动与存档 Agent
- A2 状态与核心循环 Agent
- A3 UI/交互与移动端适配 Agent
- A4 配置接入与客户端数据口径 Agent

### B. 服务端与联网线
- B1 认证与会话 Agent
- B2 云存档与同步 Agent
- B3 排行榜/轻社交接口 Agent
- B4 服务端可信边界与接口治理 Agent

### C. 产品与设计线
- C1 产品经理 Agent
- C2 UI 流程与体验验收 Agent
- C3 发布范围与版本口径 Agent

### D. 质量保障线
- D1 QA 冒烟与回归 Agent
- D2 真机/弱网/多设备验证 Agent
- D3 数据与埋点验收 Agent

---

## 4. Ownership 规则

### 4.1 文件 ownership

同一时段内，每个核心文件只能有一个主责 Agent。

| 模块 | 主责线 |
|------|--------|
| `src/main.js` | A1 |
| `src/systems/saveBootstrap.js` | A1 |
| `src/systems/save.js` | A1 |
| `src/systems/state.js` | A2 |
| `src/systems/battle.js` | A2 |
| `src/systems/combat.js` | A2 |
| `src/ui/render.js` | A3 |
| `src/ui/bindEvents.js` | A3 |
| `src/ui/panels/*` | A3 |
| `src/config/loader.js` / `src/config/*` | A4 |
| `server/index.cjs` | B1/B2/B4 按接口区块切分 |
| `configs/manifest.json` / `server/manifest.json` | A4 + B4 联合评审 |
| `tests/*` | D1/D2 |
| `研发文档/*` | C1/C2/D1 按文档归属维护 |

### 4.2 ownership 冲突处理

- 同一文件如果必须多人参与，由主 Agent 先拆区块，再允许并行
- 未声明 ownership，不允许直接改核心文件
- 发现他人已改动时，优先兼容，不允许回滚别人的改动

---

## 5. 首轮开发包

当前项目不适合按“菜单式功能开发”推进，应该按主链收口推进。首轮开发包如下：

### 开发包 M1: 启动与存档主链

**目标**
- 打开游戏
- 解析本地/云存档
- 进入主界面
- 正常退出再进入
- 云同步不破链

**完成定义**
- 本地启动、云启动、无存档新开局三种路径可跑
- 存档不会出现双主链冲突
- 存档失败时有降级与提示

### 开发包 M2: 核心玩法闭环

**目标**
- 主界面
- 挂机收益
- 推关战斗
- 奖励入账
- 状态保存

**完成定义**
- 前 30 关可闭环
- 战斗、奖励、资源、进度互相一致
- 不出现“UI 显示完成但状态未落地”

### 开发包 M3: 轻联网最小可上线集

**目标**
- 游客登录
- 云存档
- 排行榜
- 邮件/活动基础入口
- 最小风控

**完成定义**
- 弱网下不阻塞核心单机玩法
- 联网功能失败时不拖垮单机主循环
- 服务端不裸信任关键写接口

---

## 6. 每个 Agent 的 TODO 模板

每个 Agent 只允许维护自己的 TODO，格式统一如下：

```md
## Agent 名称
- Ownership:
- P0:
- P1:
- Blockers:
- 需要谁配合:
- 验收方式:
```

---

## 7. 主 Agent 监控机制

### 7.1 每日必看 8 个字段

1. `owner`: 任务归属是否明确
2. `status`: `todo / doing / blocked / review / done`
3. `branch_or_scope`: 本轮改动范围
4. `dependency`: 依赖谁
5. `risk`: 当前最大风险一句话
6. `evidence`: 代码、截图、测试结果、日志
7. `acceptance`: 是否满足验收条件
8. `rollback_impact`: 失败回退会影响哪里

### 7.2 每日站会格式

每个 Agent 只汇报 5 句：

1. 昨天完成了什么
2. 今天只做什么
3. 现在被什么阻塞
4. 风险最高的点是什么
5. 需要主 Agent 拍板什么

### 7.3 红灯规则

出现以下任一项，主 Agent 必须介入：

- 同一模块连续两天无可验证产出
- 任务状态是 `doing`，但没有代码/测试/截图证据
- 接口和客户端字段命名已经分叉
- 存档、奖励、排行榜三条链任何一条没有回归结果
- 真机问题被口头确认但没有复现路径和截图
- UI 已完成但交互路径仍未闭环
- 文档口径、配置口径、代码口径不一致

---

## 8. 看板设计

统一看板列建议：

1. `Backlog`
2. `Ready`
3. `Doing`
4. `Blocked`
5. `Review`
6. `QA`
7. `Done`

每张卡片必须带：
- 模块
- 优先级
- owner
- 依赖
- 验收标准
- 风险等级

---

## 9. 版本节奏

### 周节奏建议

**周一**
- PM 冻结本周目标
- 主 Agent 重新排依赖
- QA 更新本周验收矩阵

**周二到周四**
- 各 Agent 并行开发
- 主 Agent 每天做一次中午检查和晚上集成检查

**周五**
- 只允许收口，不新增需求
- 走一轮冒烟、回归、真机检查
- 输出周结论：可继续 / 返工 / 冻结

---

## 10. 当前启动建议

当前项目建议立即启动以下角色：

1. 主 Agent
2. 产品经理 Agent
3. 测试负责人 Agent
4. A1 启动与存档 Agent
5. A2 状态与核心循环 Agent
6. A3 UI/交互与移动端适配 Agent
7. B2 云存档与同步 Agent
8. B4 服务端可信边界 Agent

第一周只盯三件事：

1. 单一存档主链彻底收口
2. 核心玩法闭环跑通
3. 真机与弱网首轮验证成体系

---

## 11. 主 Agent 的工作方式

主 Agent 每天只做四类事：

1. 看依赖有没有堵住
2. 看主链有没有分叉
3. 看完成项有没有证据
4. 看风险有没有提前暴露

只要主 Agent 开始替每个 Agent 写代码，组织就会退化回单人开发。  
只要主 Agent 不看验收证据，团队就会退化成“所有人都很忙”。

---

## 12. 正式编成表

### 12.1 主控层

| 角色 | 定位 | 主要输出 |
|------|------|----------|
| 主 Agent | Tech Lead / 集成负责人 | 排期、ownership、依赖图、风险清单、集成结论 |
| 产品经理 Agent | 范围与体验负责人 | MVP 范围板、体验验收口径、Go/No-Go 建议 |
| 测试负责人 Agent | 质量准入负责人 | 回归矩阵、真机报告、阻断项清单 |

### 12.2 客户端线

| Agent | Ownership | 主要目标 |
|------|-----------|----------|
| App Shell Agent | `src/main.js`, `src/ui/render.js`, `src/ui/panels/home.js`, `src/ui/panels/more.js`, `src/ui/panels/cloud.js` 展示层 | 收口启动链、主导航、主面板装配 |
| Save & Sync Agent | `src/systems/saveBootstrap.js`, `src/systems/save.js`, `src/systems/network.js`, `src/ui/panels/cloud.js` 行为层 | 收口单一存档体系、云同步与冲突决策 |
| Battle Loop Agent | `src/systems/battle.js`, `src/systems/combat.js`, `src/ui/panels/battle.js`, `bindEvents` 中 battle 区块 | 收口核心玩法主循环 |
| Interaction Agent | `src/ui/bindEvents.js` 非 battle 区块, `src/ui/panels/heroes.js`, `equipment.js`, `formation.js`, `bag.js`, `mail.js` | 收口主交互动作与高频面板 |
| Config & Version Agent | `src/config/loader.js`, `configs/*`, `src/config/*`, 版本常量 | 收口配置读取主链与版本口径 |

### 12.3 服务端与联网线

| Agent | Ownership | 主要目标 |
|------|-----------|----------|
| 认证与会话 Agent | `server/index.cjs` 认证区块, `src/systems/network.js` 登录链, `src/systems/save.js` 认证元数据 | 收口游客身份与设备绑定 |
| 云存档与冲突处理 Agent | `server/index.cjs` 存档区块, `src/systems/network.js`, `src/systems/save.js` | 收口唯一云存档主链 |
| 排行榜与轻校验 Agent | `server/index.cjs` 排行榜区块, `src/systems/network.js` 榜单提交 | 建立最小可信分数边界 |
| 离线收益校验 Agent | 文档接口定义 + 服务端新增 verify 区块 | 落地离线收益 verify 主链 |
| 契约与回归基建 Agent | `server/manifest.json`, `configs/manifest.json`, `tests/*` | 收口版本门禁、接口契约和回归证据 |

### 12.4 产品与 QA 线

| Agent | Ownership | 主要目标 |
|------|-----------|----------|
| 版本范围 Agent | `研发文档/*`, `发布说明`, `UI流程图` | 锁定 V1.5.6 范围，清理 V2.0 残留 |
| 移动体验收口 Agent | 真机体验路径、UI 流程、9:16 适配 | 保证手机端“能用且顺手” |
| 存档与轻联网验收 Agent | 启动链、云存档、冲突场景、断网场景 | 守住最容易翻车的链路 |
| 排行榜与付费收口 Agent | 榜单、付费入口、断网禁用、发货幂等 | 守住商业化与可信展示边界 |
| 数据埋点与 Playtest Agent | 埋点字典、Alpha 漏斗、体验看板 | 让 Playtest 有数据闭环 |
| 发布验收与回滚 Agent | staging、灰度、监控、回滚 | 守住上线动作本身 |

---

## 13. 首轮派工

### 13.1 第一周只做三条主链

1. 单一存档主链
2. 核心玩法主循环
3. 真机与弱网准入

### 13.2 各 Agent 首批 TODO

#### 客户端线

`App Shell Agent`
- P0: 统一 `boot -> resolveStartupSave -> createGameApp -> start` 时序与失败回退
- P0: 把主导航/主面板定义沉成表驱动，不再继续堆 `if/else`
- P1: 收口首页、战斗页、更多页的移动端首屏优先级

`Save & Sync Agent`
- P0: 定义唯一存档模型，修正 `team/heroes` 口径失真
- P0: 修正 `profile.power` 来源
- P0: 固化“本地/云/新档”启动仲裁与超时策略
- P1: 收敛 `saveToLocal / debouncedSave / flushSave / notifyStateChange`

`Battle Loop Agent`
- P0: 修正战斗链路中的 `player.stamina / resources.stamina` 混用
- P0: 给 `doBattleTick -> tickBattle -> reward -> apply -> save` 建单向数据流
- P0: 明确自动战斗暂停、失败退关、剧情插入的优先级与保存时机
- P1: 降低整页重渲染带来的移动端压力

`Interaction Agent`
- P0: 将 `bindEvents.js` 至少拆成 `battle / progression / roster / equip / social / save-cloud`
- P0: 清查所有“直接改 `app.state` + 手动 `saveToLocal`”路径
- P1: 统一 `data-action` 命名与参数协议
- P1: 补高频面板移动端交互基线

`Config & Version Agent`
- P0: 收敛 `1.5.6 / v1.7.0 / v1.7.0-mvp` 版本常量来源
- P0: 让 `main.js` 不再绕开 `loader.js + manifest`
- P1: 统一 `configs/` 与 `src/config/` 唯一读源

#### 服务端与联网线

`认证与会话 Agent`
- P0: 定义 guest session 持久化与设备绑定规则
- P0: 明确游客转正式账号迁移规则
- P1: 补 token 失效和换设备状态机

`云存档与冲突处理 Agent`
- P0: 决定旧 `/api/save*` 是迁移层还是继续开放
- P0: 把云存档核心状态真正持久化
- P0: 按文档补冲突判定与可选合并
- P1: 补多设备切换与回滚快照策略

`排行榜与轻校验 Agent`
- P0: 补 `configVersion/stageId/teamHash/battleSeed/proof` 最小校验
- P0: 排行榜持久化
- P0: 清理客户端旧排行榜调用
- P1: 补 suspicious/review/restricted 状态

`离线收益校验 Agent`
- P0: 落地 `POST /api/reward/offline/verify`
- P0: 对齐客户端离线收益输入字段与服务端上限公式
- P1: 补异常收益分级处理

`契约与回归基建 Agent`
- P0: 让 `X-Client-Version / X-Config-Version` 门禁真正生效
- P0: 补服务重启后云态/榜单 persistence 回归
- P0: 补冲突存档、离线收益校验回归
- P1: 统一 manifest 生成源

#### 产品与 QA 线

`版本范围 Agent`
- P0: 冻结唯一 MVP 范围，屏蔽所有不在版入口
- P0: 清理 V2.0 残留按钮、空入口、假入口

`移动体验收口 Agent`
- P0: 建立 Android 低端机 + iPhone 真机准入门
- P0: 验收首屏、登录、前 10 关、离线收益、云同步、排行榜
- P1: 形成固定真机截图/录像清单

`存档与轻联网验收 Agent`
- P0: 验收“先拉云存档，再冲突决策，再进游戏”
- P0: 验证断网 30 分钟、双设备交替、改本地时间等高危场景

`排行榜与付费收口 Agent`
- P0: 验证断网禁用、服务端校验、幂等、补发
- P1: 建立支付取消/重连/重复回调的异常清单

`数据埋点与 Playtest Agent`
- P1: 建立 `app_start -> enter_game -> 前3关 -> 离线领取 -> 第30关 -> 付费入口` 漏斗
- P1: 校验断网补传和关键参数完整性

`发布验收与回滚 Agent`
- P0: staging 前完成云存档冲突复现、恢复和回滚演练
- P1: 建立客服最小查档/查单/回滚申请流程

---

## 14. 主 Agent 监控面板

### 14.1 每天最该看的字段

- 版本范围变更数
- P0/P1 缺陷数、24 小时未处理数
- 真机通过率，按机型和链路拆分
- 首屏可操作时长 P50/P95
- 离线启动时长
- 云存档同步成功率、冲突数、未解决冲突数
- 排行榜提交成功率、拒绝率
- 支付创建成功率、验单成功率、补发成功率
- 自动化主链通过率
- 埋点漏斗完整率
- staging 构建版本与 manifest/configVersion 一致性
- 回滚演练状态

### 14.2 红色预警

- 首屏 4G P95 > 5 秒
- 离线启动 > 3 秒且连续两天不降
- 云存档同步错误率 > 1%
- 登录失败率 > 5%
- 支付成功但未发货出现 1 例
- 真机关键链路任一项无最新证据
- 自动化全绿但真机弱网/冲突未过
- 同一功能出现多个入口、多个配置源、多个版本号口径

### 14.3 主 Agent 如何判断团队在“假忙”

出现以下信号时，默认团队没有真正收口：

1. 任务很多在动，但启动主链、存档主链、支付发货、排行榜校验一直没真正关闭
2. 汇报里全是代码量、接口数、页面数，没有真机录像、复现单、耗时数据、埋点证据
3. 自动化很绿，但弱网、双设备冲突、后台切回、长挂机没人持续复测
4. 版本范围开始膨胀，V2.0 残留入口混入主流程
5. 说不清“当前唯一可信入口是哪几个、旧入口何时下线”
