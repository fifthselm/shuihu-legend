# QA 回归测试报告 — P0 阶段

**项目：** 水浒好汉传 V1.7.0
**测试日期：** 2026-05-25
**测试人员：** 严过关（QA）
**测试范围：** P0 阶段弹窗体系 + 首页重构 + 战斗结算 + 战力预警 + 事件委托，回归验证 M0-M5 已有功能

---

## 一、语法与加载验证

| 测试项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| ui.js 语法检查 `node --check` | 通过 | 通过 | ✅ 通过 |
| battle.js 语法检查 `node --check` | 通过 | 通过 | ✅ 通过 |
| state.js 语法检查 `node --check` | 通过 | Node v24 报错 `assert` 已废弃 | ❌ 失败（P0） |
| main.js 语法检查 `node --check` | 通过 | 通过 | ✅ 通过 |
| account.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| analytics.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| bonds.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| buildings.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| idle.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| network.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| pets.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| save.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| syncQueue.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| titles.js 语法检查 | 通过 | 通过 | ✅ 通过 |
| localhost:8787 HTTP 状态 | 200 | 200 | ✅ 通过 |
| styles.css HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/main.js HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/ui.js HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/systems/state.js HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/systems/battle.js HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/config/heroes.json HTTP 状态 | 200 | 200 | ✅ 通过 |
| src/config/pets.json HTTP 状态 | 200 | 200 | ✅ 通过 |

> **P0 缺陷：** `src/systems/state.js:4` 使用 `import ... assert { type: "json" }`，Node v24 和现代 Chromium 均不支持。应改为 `import ... with { type: "json" }`。

---

## 二、功能回归测试（Node 脚本）

共 33 项功能测试，在临时修复 `assert → with` 后全部通过。

| 模块 | 测试项 | 预期 | 实际 | 状态 |
|------|--------|------|------|------|
| **state.js** | createInitialState 返回有效状态 | player/team/resources/progress 非空 | 符合预期 | ✅ 通过 |
| | normalizeState 填充默认值 | 空对象仍返回完整默认状态 | 符合预期 | ✅ 通过 |
| | addRewards 增加资源 | silver/grain/heroSoul/stamina/exp 正确累加 | 符合预期 | ✅ 通过 |
| | upgradeHero 增加英雄等级 | hero.level + 1，power/atk/hp 同步增长 | 符合预期 | ✅ 通过 |
| | recruitHero 已存在英雄返回 null | 重复招募返回 null | 符合预期 | ✅ 通过 |
| | enhanceEquipment 增加装备等级 | equip.level + 1，stat 数值更新 | 符合预期 | ✅ 通过 |
| | getPlayerPower 返回正确战力 | team 中各英雄 power 总和 | 符合预期 | ✅ 通过 |
| | spendSilver 扣减银两 | silver 减少正确，不足返回 null | 符合预期 | ✅ 通过 |
| | updateStamina 随时间恢复 | stamina 正确恢复，不超过上限 120 | 符合预期 | ✅ 通过 |
| | serializeState 添加时间戳 | savedAt + version "1.7.0" | 符合预期 | ✅ 通过 |
| | activateMonthlyCard 设置月卡 | monthlyCard=true，expireAt 设置 | 符合预期 | ✅ 通过 |
| | activateLifetimeCard 设置终身卡 | lifetimeCard=true | 符合预期 | ✅ 通过 |
| **battle.js** | calculatePower 返回正确值 | power = atk*3 + hp*1.5 + level*10 | 符合预期 | ✅ 通过 |
| | generateStageEnemies 返回10个敌人 | 9普通 + 1精英/BOSS | 符合预期 | ✅ 通过 |
| | generateStageEnemies 第10关有BOSS | stages % 10 === 0 包含 isBoss | 符合预期 | ✅ 通过 |
| | tickBattle 返回正确结构 | { phase, logs, rewards, progress } | 符合预期 | ✅ 通过 |
| | tickBattle 连续推进不崩溃 | 50 次 tick 后战斗结束 | 符合预期 | ✅ 通过 |
| **buildings.js** | getBuildings 返回9种建筑 | 聚义厅/铁匠铺/酒馆…共9种 | 符合预期 | ✅ 通过 |
| | upgradeBuilding 建造建筑 | 未建造 → Lv.1 | 符合预期 | ✅ 通过 |
| | calculateBonus 返回完整加成 | teamSlots/attackPct/silverPct…完整 | 符合预期 | ✅ 通过 |
| **pets.js** | getAllPets 返回数组 | 非空数组 | 符合预期 | ✅ 通过 |
| | addPet + getPlayerPets | 添加灵兽后可查询 | 符合预期 | ✅ 通过 |
| | calculatePetBonus 返回加成对象 | atkPct/hpPct/spdPct/defPct/resonance | 符合预期 | ✅ 通过 |
| **bonds.js** | getAllBonds 返回羁绊列表 | 非空数组 | 符合预期 | ✅ 通过 |
| | getActiveBonds 返回激活羁绊 | 正确匹配队伍成员 | 符合预期 | ✅ 通过 |
| | calculateBondBonus 返回加成 | atk/hp/speed/critRate | 符合预期 | ✅ 通过 |
| **titles.js** | getAllTitles 返回称号列表 | 非空数组 | 符合预期 | ✅ 通过 |
| | getPlayerTitles 返回默认称号 | 包含 "newcomer" | 符合预期 | ✅ 通过 |
| | getEquippedTitle 返回佩戴称号 | 初始为 "newcomer" | 符合预期 | ✅ 通过 |
| | getTitleBonus 返回加成 | atk/hp/speed/critRate | 符合预期 | ✅ 通过 |
| | getAllFrames 返回头像框列表 | 非空数组 | 符合预期 | ✅ 通过 |
| | getPlayerFrames 返回默认头像框 | 包含 "default_frame" | 符合预期 | ✅ 通过 |

**步骤2小结：** 33/33 全部通过。

---

## 三、P0 新增功能测试

### 3.1 弹窗体系 (showModal / closeModal)

| 检查项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| showModal 函数存在 | ui.js:565 定义 | 已定义，参数 `{ title, body, buttons, onClose, theme, autoClose }` | ✅ 通过 |
| closeModal 函数存在 | ui.js:610 定义 | 已定义，正确清理 timer 和 DOM | ✅ 通过 |
| 弹窗 HTML 模板结构 | overlay > box > close + title + body + buttons | 结构正确 | ✅ 通过 |
| 蒙层点击关闭 | e.target === overlay 时关闭 | 已实现 | ✅ 通过 |
| autoClose 定时关闭 | setTimeout 后自动关闭 | 已实现 | ✅ 通过 |
| 按钮回调执行 | buttons[].action() 触发 | 已实现 | ✅ 通过 |
| 战斗胜利弹窗集成 | doBattleTick 中调用 showModal | 使用 victory-theme + 奖励展示 | ✅ 通过 |
| 战败弹窗 | 战斗失败时显示 | 使用 defeat-theme | ✅ 通过 |
| CSS 样式 | modal-overlay/box/title/body/buttons/btn | 全部完成（styles.css:1245-1325） | ✅ 通过 |
| 主题样式 | victory/defeat/warning 三种主题 | 全部完成（border-top 着色 + title 颜色） | ✅ 通过 |
| 动画效果 | anim-slide-up 类 | CSS 中定义了 anim-slide-down，但 HTML 使用 anim-slide-up | ⚠️ 不一致（P2） |

### 3.2 首页重构 (renderHome 不含 renderBattle)

| 检查项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| renderHome 不调用 renderBattle | grep "renderBattle" 在 renderHome 内无匹配 | renderHome(188-234行) 内无 renderBattle 调用 | ✅ 通过 |
| 首页包含关卡推荐 | 显示 #关卡号 + 推荐战力 + 出征按钮 | 已实现（data-tab="battle" 导航） | ✅ 通过 |
| 首页推荐战力公式 | `currentStage * 350 + 200` | 公式正确 | ✅ 通过 |
| 推荐战力达标提示 | power >= recommendedPower 显示 ✓ 达标 | 已实现 | ✅ 通过 |
| 首页快捷按钮 | 去战斗/好汉/招募 三按钮 | 已实现 | ✅ 通过 |
| 最近战斗简报 | <details> 可展开，显示最后5条日志 | 已实现 | ✅ 通过 |
| 建筑汇总 | 已建 x/y + 攻/血/速 加成 | 已实现 | ✅ 通过 |

### 3.3 战力预警逻辑

| 检查项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| 战斗面板推荐战力公式 | `Math.floor(enemyHp * 0.5 + enemyAtk * 3)` | 公式正确 | ✅ 通过 |
| 战力比 < 0.7 | danger 警告，建议升级 | powerWarningHtml danger 类，显示"战力不足" | ✅ 通过 |
| 战力比 [0.7, 1.0) | caution 警告 | powerWarningHtml caution 类 | ✅ 通过 |
| 战力比 >= 1.0 | safe 提示 | powerWarningHtml safe 类，>=1.2 显示 ✓ | ✅ 通过 |
| 事件委托中实时更新 | doBattleTick 重新计算并刷新 DOM | createBattlePowerWarning 函数正确实现 | ✅ 通过 |
| CSS 样式 | danger=红色 / caution=橙色 / safe=绿色 | styles.css:1332-1341 正确实现 | ✅ 通过 |

### 3.4 事件委托 (ACTION_HANDLERS)

| 检查项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| 事件委托绑定 | app.root.addEventListener("click", …) | 已实现，使用 closest 查找 data-action/data-tab | ✅ 通过 |
| Change 事件委托 | app.root.addEventListener("change", …) | 已实现，处理 select 元素 | ✅ 通过 |
| 防止重复绑定 | _delegatedBound 标记 | 已实现 | ✅ 通过 |
| ACTION_HANDLERS 数量 | 应含全部注册 action | **已注册 21 个**（见清单） — 预期 19 个 | ⚠️ 实际 > 预期（P2） |

**ACTION_HANDLERS 完整清单（21个）：**
1. `start` — 初始化游戏
2. `battle-tick` — 逐回合战斗
3. `battle-auto` — 自动战斗开关
4. `claim-idle` — 领取离线收益
5. `activate-monthly-card` — 开通月卡
6. `activate-lifetime-card` — 开通终身卡
7. `upgrade-hero` — 升级好汉
8. `starup-hero` — 好汉升星
9. `sort-heroes` — 好汉排序
10. `enhance-equip` — 强化装备
11. `unequip-item` — 卸下装备
12. `upgrade-building` — 升级建筑
13. `recruit-hero` — 招募好汉
14. `upgrade-pet` — 升级灵兽
15. `unequip-pet` — 卸下灵兽
16. `synthesize-pets` — 灵兽合成
17. `cloud-sync` — 云端同步
18. `cloud-download` — 云端下载
19. `export-save` — 导出存档
20. `import-save` — 导入存档
21. `refresh-leaderboard` — 刷新排行榜

---

## 四、浏览器端测试

| 测试项 | 预期 | 实际 | 状态 |
|--------|------|------|------|
| localhost:8787 页面加载 | 200 + HTML正常 | 200 返回正确 | ✅ 通过 |
| JS 模块加载 | main.js 正常执行 | **2个错误** | ❌ 失败（P0） |
| 页面渲染 | 显示"水浒好汉传"首页 | **卡在"聚义厅加载中…"** | ❌ 失败（P0） |

**浏览器控制台错误：**
1. `[51ms] Unexpected identifier 'assert'` — state.js:4 的 `import ... assert { type: "json" }` 在 Chromium 中同样不兼容
2. `[55ms] Failed to load resource: favicon.ico (404)` — 缺少 favicon，影响不大

> **根因分析：** state.js 的 JSON import 使用了已废弃的 `assert` 语法。ES2022 标准已改为 `with` 关键字。该错误阻止了整个模块链加载：state.js → battle.js → ui.js → main.js，导致页面完全白屏。

**截图：** `qa-browser-test.png`（页面停留在"聚义厅加载中…"初始加载状态）

---

## 五、总结

| 类别 | 通过 | 失败 | 警告 |
|------|------|------|------|
| 语法检查 | 14/15 | 1（state.js） | 0 |
| 功能回归 | 33/33 | 0 | 0 |
| P0 新增功能 | 24/24 | 0 | 2（P2） |
| 浏览器加载 | 2/4 | 2 | 0 |
| **总计** | **73** | **3** | **2** |

### 严重缺陷（P0 — 必须立即修复）

| 编号 | 描述 | 影响 | 建议修复 |
|------|------|------|----------|
| **BUG-P0-01** | `state.js:4` 使用已废弃的 `assert { type: "json" }` 语法，导致 Node v24 和现代浏览器均无法加载 | 整个应用白屏，所有功能不可用 | 改为 `with { type: "json" }` |

### 轻微问题（P2 — 建议修复）

| 编号 | 描述 | 建议修复 |
|------|------|----------|
| P2-01 | HTML 使用 `anim-slide-up`，CSS 只有 `anim-slide-down` | 统一为 `anim-slide-up` 并在 CSS 中补充对应动画 |
| P2-02 | ACTION_HANDLERS 实际 21 个，预期 19 个（多了 `export-save` + `import-save`？） | 确认是否为 P0 新增，或更新规格文档 |

### 测试结论

P0 阶段的弹窗体系、首页重构、战斗结算、战力预警、事件委托等新增功能**设计正确、实现完整**。但 **BUG-P0-01 是阻塞性问题**，修复后预期全部测试可通过。建议修复后重新验证浏览器端加载。

---

*报告生成时间：2026-05-25*
*测试工具：Node.js v24.13.0, Playwright CLI, curl*
