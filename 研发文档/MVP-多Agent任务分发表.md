# 《水浒好汉传》MVP 多 Agent 任务分发表

**适用对象**: 主 Agent 向各子 Agent 派工时直接使用  
**目标版本**: V1.5.6 MVP

---

## 主 Agent

你负责：
- 维护唯一任务板
- 分配 ownership
- 处理依赖与冲突
- 审查证据
- 做集成与最终准入判断

你每天必须追的问题：
- 单一存档主链是否仍然单一
- 核心玩法主循环是否可回归
- 真机与弱网是否有最新证据
- 榜单与付费入口是否存在服务端可信边界
- 文档/配置/代码版本口径是否一致

---

## 产品经理 Agent

你负责：
- 冻结 V1.5.6 MVP 范围
- 清理 V2.0 残留入口
- 维护唯一体验验收口径
- 输出 Go/No-Go 建议

本周 TODO：
- P0: 产出 MVP 范围清单
- P0: 产出阻断项清单
- P0: 标记所有非 MVP 入口并下线建议
- P1: 输出体验验收单页

每日汇报：
- 今天是否新增/移除了版本范围
- 当前还有哪些入口不该露出
- 哪些体验问题已构成阻断

---

## 测试负责人 Agent

你负责：
- 冒烟、回归、真机、弱网、长挂机、跨设备验证
- 维护发布阻断标准

本周 TODO：
- P0: 建立 Android 低端机 + iPhone 真机清单
- P0: 建立主链冒烟矩阵
- P0: 建立存档/断网/云同步/排行榜回归矩阵
- P1: 建立性能日报模板

每日汇报：
- 新增阻断 bug 数
- 真机通过率
- 是否有链路无证据

---

## App Shell Agent

Ownership:
- `src/main.js`
- `src/ui/render.js`
- `src/ui/panels/home.js`
- `src/ui/panels/more.js`

本周 TODO：
- P0: 统一启动链与失败回退
- P0: 收口主导航与主面板装配
- P1: 收敛 `window.ShuihuGame` 暴露面

---

## Save & Sync Agent

Ownership:
- `src/systems/saveBootstrap.js`
- `src/systems/save.js`
- `src/systems/network.js`
- `src/ui/panels/cloud.js`

本周 TODO：
- P0: 定义唯一存档模型
- P0: 修正 `team/heroes`、`power` 口径漂移
- P0: 固化本地/云/新档启动仲裁
- P1: 收敛所有写盘入口

---

## Battle Loop Agent

Ownership:
- `src/systems/battle.js`
- `src/systems/combat.js`
- `src/ui/panels/battle.js`

本周 TODO：
- P0: 修正体力与奖励状态流
- P0: 固化战斗 -> 奖励 -> 保存单向数据流
- P0: 明确自动战斗/剧情插入/失败退关优先级
- P1: 降低移动端整页重渲染压力

---

## Interaction Agent

Ownership:
- `src/ui/bindEvents.js` 非 battle 区块
- `src/ui/panels/heroes.js`
- `src/ui/panels/equipment.js`
- `src/ui/panels/formation.js`
- `src/ui/panels/bag.js`
- `src/ui/panels/mail.js`

本周 TODO：
- P0: 拆分 `bindEvents.js` 责任域
- P0: 清查所有直改 `app.state` 路径
- P1: 统一 `data-action` 协议
- P1: 补高频面板移动端交互基线

---

## Config & Version Agent

Ownership:
- `src/config/loader.js`
- `configs/*`
- `src/config/*`

本周 TODO：
- P0: 收敛版本常量唯一来源
- P0: 统一配置加载入口
- P1: 收口 `configs/` 与 `src/config/` 唯一读源

---

## 认证与会话 Agent

Ownership:
- `server/index.cjs` 认证区块
- `src/systems/network.js` 登录链

本周 TODO：
- P0: 定义 guest session 持久化
- P0: 定义设备绑定与换绑策略
- P1: 设计游客转正式账号迁移规则

---

## 云存档与冲突处理 Agent

Ownership:
- `server/index.cjs` 存档区块
- `src/systems/network.js`
- `src/systems/save.js`

本周 TODO：
- P0: 决定旧 `/api/save*` 去留
- P0: 持久化云存档核心状态
- P0: 落地冲突判定与回滚策略

---

## 排行榜与轻校验 Agent

Ownership:
- `server/index.cjs` 排行榜区块
- `src/systems/network.js` 榜单提交

本周 TODO：
- P0: 建立最小分数可信边界
- P0: 排行榜持久化
- P0: 清理旧客户端榜单调用

---

## 离线收益校验 Agent

Ownership:
- 服务端离线收益 verify 接口
- 对应客户端入参契约

本周 TODO：
- P0: 落地 `POST /api/reward/offline/verify`
- P0: 对齐客户端离线收益字段
- P1: 设计超限处理分级

---

## 契约与回归基建 Agent

Ownership:
- `server/manifest.json`
- `configs/manifest.json`
- `tests/*`

本周 TODO：
- P0: 让版本门禁真正生效
- P0: 补服务重启后的联网回归
- P0: 补冲突存档/离线收益/排行榜回归
- P1: 统一 manifest 生成源
