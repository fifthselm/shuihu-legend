# 水浒好汉传 Sprint 3 — QA 回归测试报告

**测试人员：** 严过关 (yan-s3)  
**测试日期：** 2026-05-25  
**测试范围：** Sprint 3 全量回归（阵型 / 装备洗炼 / 离线小喽啰 / 碎片交换 + 装备数据迁移）  

---

## 1. 全文件语法检查

> 对所有 `src/systems/*.js` + `src/ui/**/*.js` + `src/main.js` 执行 `node --check`

| # | 文件 | 结果 |
|---|------|------|
| 1 | `src/main.js` | PASS |
| 2 | `src/ui.js` | PASS |
| 3 | `src/ui/bindEvents.js` | PASS |
| 4 | `src/ui/components.js` | PASS |
| 5 | `src/ui/render.js` | PASS |
| 6 | `src/config/loader.js` | PASS |
| 7 | `src/systems/account.js` | PASS |
| 8 | `src/systems/analytics.js` | PASS |
| 9 | `src/systems/battle.js` | PASS |
| 10 | `src/systems/bonds.js` | PASS |
| 11 | `src/systems/buildings.js` | PASS |
| 12 | `src/systems/exchange.js` | PASS |
| 13 | `src/systems/formation.js` | PASS |
| 14 | `src/systems/idle.js` | PASS |
| 15 | `src/systems/idleReports.js` | PASS |
| 16 | `src/systems/network.js` | PASS |
| 17 | `src/systems/pets.js` | PASS |
| 18 | `src/systems/reforge.js` | PASS |
| 19 | `src/systems/save.js` | PASS |
| 20 | `src/systems/state.js` | PASS |
| 21 | `src/systems/syncQueue.js` | PASS |
| 22 | `src/systems/titles.js` | PASS |
| 23 | `src/ui/panels/battle.js` | PASS |
| 24 | `src/ui/panels/bonds.js` | PASS |
| 25 | `src/ui/panels/buildings.js` | PASS |
| 26 | `src/ui/panels/checkin.js` | PASS |
| 27 | `src/ui/panels/cloud.js` | PASS |
| 28 | `src/ui/panels/equipment.js` | PASS |
| 29 | `src/ui/panels/exchange.js` | PASS |
| 30 | `src/ui/panels/formation.js` | PASS |
| 31 | `src/ui/panels/heroes.js` | PASS |
| 32 | `src/ui/panels/home.js` | PASS |
| 33 | `src/ui/panels/leaderboard.js` | PASS |
| 34 | `src/ui/panels/pets.js` | PASS |

**结论：34/34 PASS，无语法错误。**

---

## 2. 新模块导出验证

### 2.1 `formation.js` — 阵型系统

| 导出函数 | 状态 |
|----------|------|
| `getFormations()` | 存在，返回 5 个阵型定义 |
| `getActiveFormation(state)` | 存在 |
| `setFormation(state, id)` | 存在 |
| `assignSlot(state, heroId, slotIndex)` | 存在 |
| `clearSlot(state, slotIndex)` | 存在 |
| `isFormationUnlocked(state, formationId)` | 存在 |
| `checkAndUnlockFormations(state)` | 存在 |
| `applyFormationBonus(allies, formation)` | 存在 |

**导出函数：8/8 存在。**

### 2.2 `reforge.js` — 装备洗炼

| 导出函数 | 状态 |
|----------|------|
| `previewReforge(equip)` | 存在，返回 `{oldAffixes, newAffixes}` |
| `applyReforge(state, equipId, newAffixes?)` | 存在 |
| `getReforgeCost(equip)` | 存在 |

**导出函数：3/3 存在。**

### 2.3 `idleReports.js` — 离线小喽啰汇报

| 导出函数 | 状态 |
|----------|------|
| `generateIdleReport(offlineMinutes)` | 存在，返回 `{narrative, bonusSilver, bonusGrain, fragment}` |

**导出函数：1/1 存在。**

### 2.4 `exchange.js` — 碎片交换

| 导出函数 | 状态 |
|----------|------|
| `generateNPCExchange(playerState)` | 存在 |
| `acceptExchange(state, exchange)` | 存在 |
| `rejectExchange(state, exchange)` | 存在 |
| `getDailyRemaining(state)` | 存在 |
| `getExchangeHistory(state)` | 存在 |
| `getHeroName(heroId)` | 存在 |
| `resetExchangeDaily(state)` | 存在 |

**导出函数：7/7 存在。**

---

## 3. 关键功能冒烟测试

> 执行 53 项自动化断言，全部通过。

### 3.1 阵型系统 (`formation.js`) — 10/10 PASS

- `getFormations()` 返回数组，包含 5 个阵型（一字长蛇、二龙出水、四门兜底、八卦、天门）
- 默认阵型为 `yizi`（一字长蛇阵）
- 等级不够时（Lv8）无法切换到八卦阵（需 Lv10）
- 高等级（Lv15）自动解锁所有 5 个阵型
- `applyFormationBonus` 正确应用百分比加成（攻+5% → 100→105）

### 3.2 装备洗炼 (`reforge.js`) — 10/10 PASS

- `previewReforge` 返回旧词缀和新词缀数组
- rare 品质 / Lv10 装备洗炼费用 = `3 × 10 × 80 = 2400` 银两（正确）
- `applyReforge` 执行后 random_affixes 替换，refineCount=1
- 银两不足时 `applyReforge` 返回 null（安全保护）

### 3.3 离线小喽啰 (`idleReports.js`) — 11/11 PASS

- `generateIdleReport(60)` 返回有效 `{narrative, bonusSilver, bonusGrain, fragment}`
- 叙事文本非空字符串，长度合理（≥10 字符）
- 短离线（5分钟）正常处理
- 长离线（720分钟）事件数 ≤5
- 零离线时间返回空 narrative

### 3.4 碎片交换 (`exchange.js`) — 10/10 PASS

- `generateNPCExchange` 返回完整交换请求（id / npcName / requestFragment / offerFragment / requestCount）
- `getDailyRemaining` 初始为 3
- 接受交换后 daily.count=1
- 达到上限后不再增加
- 拒绝交换正确记录历史

### 3.5 装备数据迁移 — 12/12 PASS

- 旧格式 `{stat: "攻+42"}` 装备经 `normalizeState` 后自动迁移为 `fixed_affixes: [{type:"atk", value:42, label:"攻+42"}]`
- 旧格式 `{stat: "防+18"}` 正确提取数值 18
- 旧格式 `{stat: "攻+30"}` 正确提取数值 30
- 已有 `fixed_affixes` 的装备不被重复迁移（保持 HP+80 不变）
- `random_affixes` 默认为空数组

---

## 4. HTTP 静态资源完整性检查

> 项目为纯前端 H5 应用，无 server.js，所有资源为静态文件。

### 4.1 前端文件清单（46 个非 node_modules 文件）

| 类别 | 数量 | 说明 |
|------|------|------|
| JS 系统模块 (`src/systems/`) | 15 | 含 4 个 Sprint 3 新模块 |
| JS UI 面板 (`src/ui/panels/`) | 12 | 含 formation / exchange 新面板 |
| JS UI 核心 (`src/ui/`) | 4 | render, bindEvents, components |
| JSON 配置 (`src/config/`) | 6 | heroes, stages, economy, equipment, pets, resonance |
| 入口文件 | 2 | `index.html`, `styles.css` |
| 配置根目 | 5 | `configs/`, `package.json`, `package-lock.json` |
| `src/main.js` | 1 | JS 入口 |

### 4.2 面板文件列表（12 个）

| 面板文件 | 对应 Tab | renderTabPanel 处理 |
|----------|---------|-------------------|
| `home.js` | home（默认） | 是 |
| `battle.js` | battle | 是 |
| `heroes.js` | heroes | 是 |
| `equipment.js` | equip | 是 |
| `buildings.js` | buildings | 是 |
| `pets.js` | pets | 是 |
| `bonds.js` | bonds | 是 |
| `cloud.js` | cloud | 是 |
| `leaderboard.js` | leaderboard | 是 |
| `exchange.js` | exchange | 是 |
| `formation.js` | **formation** | **缺失** |
| `checkin.js` | 无对应 tab | 已导入但未使用 |

---

## 5. 页面可加载性

- `render.js` 模块链（render → panels/battle, heroes, equipment, buildings, pets, bonds, cloud, leaderboard, exchange, home）完整加载无错误
- `styles.css` 存在（34,057 字节）
- `index.html` 正确引用 `src/main.js?v=1.7.1` 和 `./styles.css`
- main.js 在 Node.js 环境报 `document is not defined` — 这是**预期行为**，该模块依赖浏览器 DOM，浏览器环境中正常

---

## 6. 问题汇总

### 严重 (Bug)

| # | 描述 | 位置 |
|---|------|------|
| **B1** | **formation 面板路由缺失** — `formation` 已在 `PRIMARY_TABS`（`components.js:12`），但 `renderTabPanel`（`render.js:98-111`）中无 `"formation"` 分支处理，点击阵型 tab 会 fallthrough 到 `renderHome`。同时 `renderFormation` 未在 `render.js` 导入。 | `src/ui/render.js` |

### 轻微 (Minor)

| # | 描述 | 位置 |
|---|------|------|
| M1 | `renderCheckin` 已导入（`render.js:15`）但从未在 `renderTabPanel` 中使用，属于死代码 | `src/ui/render.js:15` |
| M2 | `bindEvents.js` 中无 formation 相关事件处理器（slot-select / slot-clear / formation-card 点击） | `src/ui/bindEvents.js` |

---

## 7. 修复建议

### B1 修复：注册 formation 面板路由

在 `src/ui/render.js` 中：

1. 添加导入：
   ```js
   import { renderFormation } from "./panels/formation.js";
   ```
2. 在 `renderTabPanel` 函数中添加分支：
   ```js
   else if (activeTab === "formation") content = renderFormation(state);
   ```
3. 在 `bindEvents.js` 中补充 formation 面板的 DOM 事件代理。

### M1 修复：
- 移除 `renderCheckin` 导入，或将签到功能集成到 home 面板中作为模态弹窗。

### M2 修复：
- 补充 `bindEvents.js` 中阵型面板的 `slot-select` change 事件和 `slot-clear-btn` click 事件代理。

---

## 8. 总结

| 测试项 | 结果 |
|--------|------|
| 全文件语法 (34) | **34/34 PASS** |
| 新模块导出验证 (19) | **19/19 PASS** |
| 冒烟测试 (53) | **53/53 PASS** |
| 装备数据迁移 | **通过** |
| HTTP 静态资源 | **46 个文件完整** |
| 模块链加载 | **通过**（render.js 模块链） |
| 页面面板路由 | **发现问题**（formation 面板路由缺失） |

**核心功能全部通过，但 formation 面板在 UI 路由层未完成集成，需修复后方可上线。**
