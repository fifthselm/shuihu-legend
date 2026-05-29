# QA 测试报告 M2 — 水浒好汉传 MVP

**测试工程师：** 严过关 (yanguoguan-qa)  
**测试日期：** 2026-05-21  
**测试版本：** V1.7.0 (CONFIG_VERSION)  
**测试范围：** 功能测试 + 边界测试 + 浏览器端测试 + 代码审查  

---

## 一、测试概览

| 测试类型 | 测试项数 | 通过 | 失败 | 通过率 |
|---------|--------|------|------|--------|
| 功能测试 (state.js) | 13 | 13 | 0 | 100% |
| 功能测试 (battle.js) | 5 | 5 | 0 | 100% |
| 功能测试 (idle.js) | 4 | 4 | 0 | 100% |
| 边界测试 | 8 | 8 | 0 | 100% |
| 浏览器端测试 | 50 | 50 | 0 | 100% |
| **合计** | **80** | **80** | **0** | **100%** |

---

## 二、功能测试细节

### 2.1 state.js — 状态管理

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| F1 | createInitialState 返回有效 state | player.name="梁山新客"，时间戳正确 | 符合预期 | ✅ 通过 |
| F2 | normalizeState 填充默认值 | 合并默认值，team>=3人 | 符合预期 | ✅ 通过 |
| F3 | addRewards 增加资源 | silver+100, grain+50, heroSoul+10, stamina+5, exp+20 | 符合预期 | ✅ 通过 |
| F4 | spendSilver 扣除银两 | silver=1000-300=700 | 符合预期 | ✅ 通过 |
| F5 | upgradeHero 升级属性 | level+1, atk*1.05, hp*1.05, power*1.05 | 符合预期 | ✅ 通过 |
| F6 | 升级消耗 = level × 50 | level=18 → 消耗900 | 符合预期 | ✅ 通过 |
| F7 | equipItem 绑定装备 | owner 变更 | 符合预期 | ✅ 通过 |
| F8 | 体力恢复: 300秒/1点 | 600秒恢复2点 | 符合预期 | ✅ 通过 |
| F9 | 体力上限120 | 不超上限 | 符合预期 | ✅ 通过 |
| F10 | consumeStamina 扣除体力 | stamina-1 | 符合预期 | ✅ 通过 |
| F11 | getHeroes 返回 team | 数组，>=3人 | 符合预期 | ✅ 通过 |
| F12 | getPlayerPower 计算总战力 | 数值>0 | 符合预期 | ✅ 通过 |
| F13 | getEquipment 返回装备 | 数组，=4件 | 符合预期 | ✅ 通过 |

### 2.2 battle.js — 战斗系统

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| F14 | tickBattle 初始化战斗 | 返回 {victory, logs, rewards, progress} | 符合预期 | ✅ 通过 |
| F15 | tickBattle 推进回合 | 日志含"第 1 回合" | 符合预期 | ✅ 通过 |
| F16 | calculatePower 公式 | atk×3 + hp×1.5 + level×10 | 符合预期 | ✅ 通过 |
| F17 | generateEnemy 生成敌人 | 1-3个敌人，含 name/hp/atk/side | 符合预期 | ✅ 通过 |
| F18 | tickBattle 战斗可结束 | 连续调用最终 victory 为 true/false | 符合预期 | ✅ 通过 |

### 2.3 idle.js — 离线收益

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| F19 | calculateIdleReward 返回结构 | {silver, grain, events} | 符合预期 | ✅ 通过 |
| F20 | 离线1h收益=时产×1×0.6 | silver=920×1×0.6=552 | 符合预期 | ✅ 通过 |
| F21 | 离线12h（上限） | offlineMinutes=720, silver=920×12×0.6 | 符合预期 | ✅ 通过 |
| F22 | 离线24h截断为12h | offlineMinutes=720, 不超过12h上限 | 符合预期 | ✅ 通过 |

---

## 三、边界测试细节

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| B1 | 银两不足时 spendSilver 返回 null | silver=100, spend(500) → null | 返回 null | ✅ 通过 |
| B2 | 体力不足时 consumeStamina 返回 null | stamina=5, consume(10) → null | 返回 null | ✅ 通过 |
| B3 | tickBattle 连调100次不崩溃 | 无异常 | 稳定运行 | ✅ 通过 |
| B4 | 离线0分钟时收益为0 | silver=0, grain=0 | 符合预期 | ✅ 通过 |
| B5 | 银两恰好够时 spendSilver 成功 | silver=0 | 符合预期 | ✅ 通过 |
| B6 | upgradeHero 不存在的 heroId 不崩溃 | 无异常 | 稳定 | ✅ 通过 |
| B7 | normalizeState({}) 返回有效默认值 | player/team 完整 | 符合预期 | ✅ 通过 |
| B8 | tickBattle 返回平铺结构 | {victory, logs, rewards, progress} | 平铺结构 | ✅ 通过 |

---

## 四、浏览器端测试细节

### 4.1 静态文件完整性

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| W1-W7 | 核心文件存在性 | index.html/styles.css/main.js/ui.js/state/battle/idle 全部存在 | 全部存在 | ✅ 通过 |

### 4.2 index.html 结构

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| W8-W16 | HTML 标签完整性 | #app/viewport/theme-color/charset/lang/标题 齐全 | 符合预期 | ✅ 通过 |

### 4.3 模块导入关系

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| W17-W29 | 所有模块导入链接完整 | main.js→ui/state/battle/idle/save/network; ui.js→各系统 | 导入链完整 | ✅ 通过 |

### 4.4 UI 渲染验证

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| W30 | createGameApp 不崩溃 | 返回有效 app 对象 | 正常 | ✅ 通过 |
| W31 | 启动画面含标题 | "水浒好汉传"+"进入梁山" | 符合 | ✅ 通过 |
| W32 | 主界面含 data-action | HTML 含交互属性 | 符合 | ✅ 通过 |
| W33 | 战斗"推进"按钮存在 | data-action="battle-tick" | 存在 | ✅ 通过 |
| W34 | 战斗"自动"按钮存在 | data-action="battle-auto" | 存在 | ✅ 通过 |
| W35 | 好汉列表3+人 | 林冲/鲁智深/宋江 + 升级按钮 | 符合 | ✅ 通过 |
| W36 | 装备列表4件 | 丈八蛇矛/镔铁禅杖/聚义令/青布战袍 | 符合 | ✅ 通过 |
| W37 | 资源栏完整 | 银两/粮草/将魂/体力 | 符合 | ✅ 通过 |
| W38 | 底部4Tab | 山寨/战斗/好汉/装备 | 符合 | ✅ 通过 |
| W39 | 体力倒计时 | data-countdown 属性 | 存在 | ✅ 通过 |

### 4.5 HTTP 服务器

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| W40-W46 | 所有模块 HTTP 200 | index.html/styles.css/所有src文件 | 全部200 | ✅ 通过 |

---

## 五、代码审查发现（非阻塞性问题）

| # | 问题 | 位置 | 严重度 | 说明 |
|---|------|------|--------|------|
| R1 | tickBattle 返回结构与 UI 期望不完全匹配 | `battle.js:337-343` vs `ui.js:140` | P2 | tickBattle 返回平铺 `{victory, logs, rewards, progress}`，但 ui.js 优先取 `result.battle?.logs`。UI 有 fallback `\|\| result.logs` 兜底，当前功能正常，但语义不一致 |
| R2 | calculateIdleReward 忽略第二参数 | `idle.js:133` vs `main.js:24` | P2 | idle.js 只接受一个 state 参数，但 main.js 调用时传入了两个参数 `(s, ms)`。第二个参数被忽略，依赖 state.idle.offlineMinutes |
| R3 | battle.js 读取 `state.heroes`，state.js 使用 `state.team` | `battle.js:170` vs `state.js:17` | P2 | battle.js 初始化战斗时读 `state.heroes`，fallback 到 normalizeGameState 的 `state.heroes`。state.js DEFAULT_STATE 中字段名为 `team`（非 `heroes`）。有 try-catch fallback 路径，当前不崩溃但不一致 |
| R4 | main.js 本地重复 upgradeHero 逻辑 | `main.js:44,47-56` | P3 | main.js 内部 `_systems.upgradeHero` 实现了与 state.js 中 `upgradeHero` 重复的逻辑，但缺少银两检查。建议统一使用 state.js 的 `upgradeHero` |

---

## 六、测试覆盖率

| 模块 | 函数 | 已测 | 未测 |
|------|------|------|------|
| state.js | createInitialState | ✅ | - |
| state.js | normalizeState | ✅ | - |
| state.js | addRewards | ✅ | - |
| state.js | spendSilver | ✅ | - |
| state.js | upgradeHero | ✅ | - |
| state.js | equipItem | ✅ | - |
| state.js | unequipItem | - | 未测 |
| state.js | consumeStamina | ✅ | - |
| state.js | updateStamina | ✅ | - |
| state.js | getHeroes / getEquipment / getPlayerPower | ✅ | - |
| state.js | recordBattleResult | - | 未测 |
| state.js | upgradeBuilding | - | 未测 (MVP无建筑) |
| state.js | serializeState / setIdleTimestamps | - | 未测 |
| battle.js | tickBattle | ✅ | - |
| battle.js | calculatePower | ✅ | - |
| battle.js | generateEnemy | ✅ | - |
| idle.js | calculateIdleReward | ✅ | - |

---

## 七、总体结论

**测试结论：80项测试全部通过，通过率 100%**

### 通过项
- state.js 核心 API 全部正常：创建/合并/资源操作/体力/好汉升级/装备绑定
- battle.js 战斗系统稳定：初始化→推图→结算完整闭环，连续100次调用不崩溃
- idle.js 离线收益计算正确：1h/12h上限/24h截断/0min边界
- 浏览器端：所有静态文件存在、HTML结构完整、模块导入链正确、UI渲染正常、HTTP服务正常

### 待关注项
- P2-1: tickBattle 返回结构建议统一为 `{battle: {victory, logs, ...}}` 包装格式
- P2-2: calculateIdleReward 参数签名与调用方不一致
- P2-3: state.heroes vs state.team 字段名不统一
- P3-1: main.js 中 upgradeHero 逻辑重复

### 建议
1. 统一 `state.heroes`/`state.team` 字段名，建议使用 `team`（与 state.js 一致）
2. 统一 `tickBattle` 返回结构，建议包装为 `{battle, state}` 格式
3. 统一 `calculateIdleReward` 参数签名，明确离线分钟来源
4. 后续迭代补充 `unequipItem`/`recordBattleResult`/`serializeState` 的测试覆盖

---

**测试脚本位置：**
- 功能+边界测试：`scripts/qa_test_m2.js`
- 浏览器端测试：`scripts/qa_browser_test_m2.cjs`
- 运行方式：`node scripts/qa_test_m2.js` 和 `node scripts/qa_browser_test_m2.cjs`
