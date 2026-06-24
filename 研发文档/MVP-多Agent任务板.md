# 《水浒好汉传》MVP 多 Agent 任务板

**版本**: V1.0  
**适用阶段**: V1.5.6 MVP 第一轮开发  
**维护者**: 主 Agent

---

## 1. 看板字段定义

| 字段 | 含义 |
|------|------|
| ID | 唯一任务编号 |
| Lane | 所属主线 |
| Agent | 负责人 |
| Priority | `P0 / P1 / P2` |
| Status | `Backlog / Ready / Doing / Blocked / Review / QA / Done` |
| Ownership | 文件或模块边界 |
| DependsOn | 前置依赖 |
| Deliverable | 交付物 |
| Evidence | 代码 / 测试 / 截图 / 文档 |
| Risk | 当前风险 |

---

## 2. 本周主目标

1. 单一存档体系收口
2. 核心玩法主循环闭环
3. 轻联网最小可信边界建立
4. 真机与弱网首轮验证

---

## 3. 团队任务

| ID | Lane | Agent | Priority | Status | Ownership | DependsOn | Deliverable | Evidence | Risk |
|----|------|-------|----------|--------|-----------|-----------|-------------|----------|------|
| A1-01 | 客户端 | 启动与存档 Agent | P0 | Ready | `src/main.js`, `src/systems/saveBootstrap.js`, `src/systems/save.js` | - | 启动存档主链统一 | 启动路径测试 | 本地/云存档冲突 |
| A2-01 | 客户端 | 状态与核心循环 Agent | P0 | Ready | `src/systems/state.js`, `src/systems/battle.js`, `src/systems/combat.js` | - | 主循环闭环 | 推关与奖励验证 | 状态与 UI 不一致 |
| A3-01 | 客户端 | UI/移动端 Agent | P0 | Ready | `src/ui/render.js`, `src/ui/bindEvents.js`, `src/ui/panels/*` | A2-01 | 9:16 主界面与战斗体验收口 | 真机截图 | 小屏溢出与触控问题 |
| A4-01 | 客户端 | 配置接入 Agent | P1 | Backlog | `src/config/loader.js`, `src/config/*`, `configs/*` | - | 配置读取主链统一 | 配置加载验证 | 配置口径漂移 |
| B1-01 | 服务端 | 认证与会话 Agent | P0 | Ready | `server/index.cjs` 认证区块 | - | 游客登录与设备身份一致性 | 接口验收 | 假 token / 设备串用 |
| B2-01 | 服务端 | 云存档与同步 Agent | P0 | Ready | `server/index.cjs` 存档区块, `src/systems/network.js` | A1-01 | 云存档同步闭环 | 接口回归 | 存档冲突/丢档 |
| B3-01 | 服务端 | 排行榜与轻社交 Agent | P1 | Backlog | `server/index.cjs` 排行榜/邮件/聊天区块 | B1-01 | 排行榜与基础联网可用 | 接口测试 | 写接口边界松散 |
| B4-01 | 服务端 | 接口治理与可信边界 Agent | P0 | Ready | `server/index.cjs`, `tests/acceptance_regression.cjs` | B1-01, B2-01 | 入参校验、限流、白名单、分层 | 回归脚本 | 服务端假收口 |
| C1-01 | 产品 | 产品经理 Agent | P0 | Ready | `研发文档/*`, `水浒好汉传-V1.5.6-发布说明.md` | - | MVP 范围板与验收口径 | 文档更新 | 范围漂移 |
| C2-01 | 产品 | UI/体验验收 Agent | P1 | Backlog | `水浒好汉传-UI流程图.html`, UI 面板路径 | A3-01 | 核心路径体验验收 | 流程图+清单 | 功能有了但不好用 |
| D1-01 | QA | QA 回归 Agent | P0 | Ready | `tests/*`, `scripts/*`, `研发文档/10-QA测试用例与验收清单.md` | A1-01, A2-01, B2-01 | 冒烟+回归矩阵 | 测试结果 | 无统一准入 |
| D2-01 | QA | 真机/弱网 Agent | P0 | Ready | 真机执行路径, QA 文档 | A3-01, B2-01 | 真机、弱网、切后台验证 | 视频/截图 | 桌面可跑但手机翻车 |
| D3-01 | QA/数据 | 埋点验收 Agent | P1 | Backlog | `src/systems/analytics.js`, `研发文档/09-埋点与Playtest数据字典.md` | A2-01 | 关键漏斗埋点校验 | 事件清单 | 研发完成后无数据 |

---

## 4. 每日站会视图

每个 Agent 每天更新一行：

| Agent | Yesterday | Today | Blocker | Evidence | Need Decision |
|-------|-----------|-------|---------|----------|---------------|
| 示例 | 完成启动链读取本地信封 | 接云存档冲突决策 | 缺服务端 latest 接口字段确认 | 测试日志 | 是否接受旧接口兼容期 |

---

## 5. 本周红线

- 存档链不允许同时出现两套真主链
- UI 完成不能代替主链完成
- 服务端“能返回 200”不等于可上线
- 真机未验证前，不允许标记移动端完成
- 没有证据的 `Done` 一律退回 `Doing`
