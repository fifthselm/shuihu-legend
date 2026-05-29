# QA 回归测试报告 — Sprint 12

**测试人：** 严过关（yan-s12）  
**测试日期：** 2026-05-25  
**测试版本：** V1.7.0  
**Sprint 范围：** 转生（rebirth）+ 聊天（chat）+ 剧情章节（story）

---

## 1. 全语法检查 ✅ 通过

对所有 74 个 JS/CJS 文件执行 `node -c` 语法检查，全部通过，无语法错误。

| 目录 | 文件数 | 结果 |
|------|--------|------|
| `server/` | 1 | ✅ |
| `src/systems/` | 31 | ✅ |
| `src/ui/panels/` | 24 | ✅ |
| `src/ui/` | 3 | ✅ |
| `src/` | 2 | ✅ |
| `src/config/` | 1 | ✅ |
| `scripts/` | 7 | ✅ |
| `tests/` | 1 | ✅ |
| 其余 | 4 | ✅ |
| **合计** | **74** | **全部通过** |

Sprint 12 新增 2 个文件（`src/systems/chat.js`, `src/ui/panels/chat.js`），语法检查通过。

---

## 2. 转生（rebirth）模块导出检查 ✅ 通过

### src/systems/rebirth.js 导出清单（11项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `REBIRTH_STAGE_MIN` | const (=50) | 转生最低关卡条件 |
| `canRebirth` | function | 检查是否满足转生条件 |
| `getRebirthTitle` | function | 获取转生称号文本（I-X → 罗马数字） |
| `getRebirthDisplayName` | function | 获取玩家转生显示名 |
| `calcRebirthReward` | function | 计算转生奖励点数 |
| `doRebirth` | function | 执行转生（重置进度 + 保留永久内容） |
| `getBonusTypes` | function | 获取所有永久加成类型 |
| `getBonusUpgradeCost` | function | 获取加成升级消耗 |
| `upgradeBonus` | function | 升级永久加成 |
| `getRebirthBonuses` | function | 获取当前加成汇总 |
| `getBonusPct` | function | 获取单项加成百分比 |

### 各文件导入验证

**src/ui/panels/home.js（从 `../../systems/rebirth.js` 导入 5项）：**
`canRebirth`, `getRebirthTitle`, `calcRebirthReward`, `getRebirthBonuses`, `getRebirthDisplayName`
— 全部匹配 ✅

**src/ui/bindEvents.js（从 `../systems/rebirth.js` 导入 3项）：**
`canRebirth`, `doRebirth`, `calcRebirthReward`
— 全部匹配 ✅

**src/ui/render.js（从 `../systems/rebirth.js` 导入 1项）：**
`getRebirthDisplayName`
— 完全匹配 ✅

### 转生 action handler（1项）

| action | handler | 描述 | 状态 |
|--------|---------|------|------|
| `do-rebirth` | 转生确认弹窗 | 二次确认→执行doRebirth→保存 | ✅ |

### 转生状态集成

- **state.js DEFAULT_STATE：** `rebirth: { count: 0, points: 0, bonuses: { atk: 0, hp: 0, silver: 0, exp: 0 } }` ✅
- **state.js normalizeState：** 完整的 rebirth 字段规范化（count/pints 取整≥0，bonuses 逐项规范化）✅
- **home.js renderRebirthSection：** 显示转生进度条、加成列表、转生按钮、条件提示 ✅
- **render.js renderBoot：** 启动画面用 `getRebirthDisplayName` 显示玩家名 ✅
- **render.js renderMain：** 头栏用 `getRebirthDisplayName` 显示玩家名 ✅

### 转生逻辑验证

| 检查项 | 描述 | 状态 |
|--------|------|------|
| 转生条件 | `currentStageId >= 50` | ✅ |
| 奖励计算 | `floor(stage/10) × (1 + count × 0.5)`，最低5 | ✅ |
| 进度重置 | 关卡→1，银两→0，好汉→初始，装备→初始 | ✅ |
| 永久保留 | 转生数据/VIP/皮肤/阵型/建筑/成就/碎片/战令/宠物/羁绊/背包/阵容/交换/邮件/好友/公会 | ✅ |
| 体力恢复 | 转生后体力 = max(88, 当前体力)，不低于88 | ✅ |
| 失败防护 | `canRebirth` 不满足时 `doRebirth` 返回 null | ✅ |
| 称号体系 | 1-10: 转生I-X；11+: 罗马数字；0次: 空 | ✅ |
| 罗马数字 | toRoman(50)=L, toRoman(39)=XXXIX — 正确 | ✅ |

### 全局 exposure

rebirth.js 未直接挂载到 `window.ShuihuGame`——通过 state.js 的 `DEFAULT_STATE` 和 `normalizeState` 集成，符合架构设计。✅

---

## 3. 聊天（chat）模块导出检查 ✅ 通过

### src/systems/chat.js 导出清单（7+2项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `MSG_MAX_LEN` | const (=50) | 消息字数限制 |
| `WORLD_MSG_LIMIT` | const (=50) | 世界频道消息上限 |
| `apiChatWorld` | async function | GET /api/chat/world 获取世界消息 |
| `apiChatSendWorld` | async function | POST /api/chat/world 发送世界消息 |
| `apiChatGuild` | async function | GET /api/chat/guild 获取公会消息 |
| `apiChatSendGuild` | async function | POST /api/chat/guild 发送公会消息 |
| `getCachedWorld` | function | 获取世界频道本地缓存 |
| `getCachedGuild` | function | 获取公会频道本地缓存 |
| `clearChatCache` | function | 清空本地缓存 |

### src/ui/panels/chat.js 导出清单（4项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `renderChat` | function | 渲染聊天面板HTML |
| `handleChatChannel` | function | 切换世界/公会频道 |
| `handleChatSend` | function | 发送消息 |
| `setupChatInputBinding` | function | 绑定输入框事件（实时值/回车发送） |

### 各文件导入验证

**src/ui/panels/chat.js（从 `../../systems/chat.js` 导入 7项）：**
`apiChatWorld`, `apiChatSendWorld`, `apiChatGuild`, `apiChatSendGuild`, `getCachedWorld`, `getCachedGuild`, `MSG_MAX_LEN`
— 全部匹配 ✅

**src/ui/render.js（从 `./panels/chat.js` 导入 2项）：**
`renderChat`, `setupChatInputBinding`
— 完全匹配 ✅

**src/ui/bindEvents.js（从 `./panels/chat.js` 导入 2项）：**
`handleChatChannel`, `handleChatSend`
— 完全匹配 ✅

### 聊天 action handlers（2项）

| action | handler | 描述 | 状态 |
|--------|---------|------|------|
| `chat-channel` | handleChatChannel | 切换世界/公会频道 + 拉取消息 | ✅ |
| `chat-send` | handleChatSend | 发送消息 → 调用对应API → 刷新 | ✅ |

### 聊天UI特性验证

| 特性 | 描述 | 状态 |
|------|------|------|
| 双频道 | 世界频道 + 公会频道 Tab 切换 | ✅ |
| 消息限制 | 输入框 maxlength=50，发送时二次校验 | ✅ |
| XSS 防护 | `escapeHtml()` 转义 `<>&"` | ✅ |
| 回车发送 | keydown Enter 事件绑定 | ✅ |
| 自动滚底 | 消息列表自动滚动到底部 | ✅ |
| 空态处理 | 无消息时显示 "暂无消息" 提示 | ✅ |
| 公会频道校验 | 未加入公会时提示 "请先加入公会" | ✅ |
| 本地缓存 | 世界/公会消息本地缓存，请求失败时降级显示 | ✅ |
| 错误处理 | setTimeout 100ms 延迟绑定确保DOM就绪 | ✅ |

---

## 4. 剧情章节（story）模块导出检查 ✅ 通过

### src/systems/story.js 导出清单（8项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `STORY_TRIGGER_STAGES` | const array | 触发剧情关卡列表：[1,5,10,15,20,25,30,35,40,45] |
| `getStoryChapter` | function | 获取指定关卡的剧情章节数据 |
| `isStoryTrigger` | function | 判断指定关卡是否触发剧情 |
| `isStoryRead` | function | 检查剧情是否已读 |
| `markStoryRead` | function | 标记剧情为已读（纯函数） |
| `getNextStoryStage` | function | 获取下一个未读剧情触发关卡 |
| `getStoryList` | function | 获取全部剧情列表概要 |
| `applyStoryReward` | function | 应用剧情奖励到state（纯函数） |

### 各文件导入验证

**src/ui/panels/home.js（从 `../../systems/story.js` 导入 4项）：**
`getStoryList`, `getStoryChapter`, `isStoryTrigger`, `isStoryRead`
— 全部匹配 ✅

**src/ui/panels/battle.js（从 `../../systems/story.js` 导入 5项）：**
`getStoryChapter`, `isStoryTrigger`, `isStoryRead`, `markStoryRead`, `applyStoryReward`
— 全部匹配 ✅

**src/ui/bindEvents.js（从 `../systems/story.js` 导入 6项）：**
`getStoryChapter`, `getStoryList`, `isStoryTrigger`, `isStoryRead`, `markStoryRead`, `applyStoryReward`
— 全部匹配 ✅

### 剧情 action handlers（2项）

| action | handler | 描述 | 状态 |
|--------|---------|------|------|
| `read-story` | 阅读剧情 | 应用奖励→标记已读→显示剧情弹窗 | ✅ |
| `show-story-list` | 查看全部回目 | 显示10回列表，已读/未读状态 | ✅ |

### 剧情系统集成

- **state.js DEFAULT_STATE：** `story: { read: [], currentChapter: null }` ✅
- **state.js normalizeState：** 规范化 read 去重、currentChapter 保持 ✅
- **home.js renderStorySection：** 显示阅读进度条、当前关卡待读提示、全部回目入口 ✅
- **battle.js：** 战斗过关后检查剧情触发 ✅
- **bindEvents.js start：** 启动时检查当前关卡是否有剧情弹窗 ✅
- **window.ShuihuGame.storySystem：** 全局暴露所有7个导出函数 ✅

### 剧情数据完整性

| 检查项 | 描述 | 状态 |
|--------|------|------|
| 10个章节 | 关卡 1/5/10/15/20/25/30/35/40/45 | ✅ |
| 水浒原著 | "洪太尉误走妖魔" "鲁提辖拳打镇关西" "林教头风雪山神庙" 等 | ✅ |
| 每章4段叙事 | 10×4=40段文本 | ✅ |
| 奖励递增 | 500→15000 银两 + 碎片/附魔石 | ✅ |
| 已读去重 | `new Set([...story.read, chapterId])` | ✅ |
| 进度条 | readCount/totalCount 百分比渲染 | ✅ |

---

## 5. 面板路由检查 ✅ 通过

### HEADER_TABS（顶部导航，9项）

| 序号 | id | label | icon | 来源 Sprint |
|------|----|-------|------|------------|
| 1 | `bag` | 背包 | 🎒 | Sprint 10 |
| 2 | `mail` | 邮件 | ✉️ | Sprint 9 |
| 3 | `friends` | 好友 | 👥 | Sprint 10 |
| 4 | `battlepass` | 战令 | 🎫 | Sprint 9 |
| 5 | `buildings` | 建设 | 🏗️ | Sprint 2 |
| 6 | `leaderboard` | 排行 | 🏆 | Sprint 3 |
| 7 | `cloud` | 存档 | ☁️ | Sprint 3 |
| 8 | `skins` | 外观 | 🎨 | Sprint 11 |
| 9 | **`chat`** | **聊天** | **💬** | **Sprint 12** |

### PRIMARY_TABS（底部导航，6项）

| 序号 | id | label | icon | 状态 |
|------|----|-------|------|------|
| 1 | `home` | 山寨 | 🏠 | ✅ |
| 2 | `battle` | 战斗 | ⚔️ | ✅ |
| 3 | `heroes` | 好汉 | 👤 | ✅ |
| 4 | `equip` | 装备 | 🛡️ | ✅ |
| 5 | `pets` | 灵兽 | 🐉 | ✅ |
| 6 | `more` | 更多 | 📋 | ✅ |

### renderTabPanel 路由表（render.js:131-157）

全部 24 个 Tab 路由均正确映射：

```
home        → renderHome          ✅
battle      → renderBattle        ✅
bag         → renderBag           ✅
heroes      → renderHeroes        ✅
equip       → renderEquipment     ✅
mail        → renderMail          ✅
buildings   → renderBuildings     ✅
pets        → renderPets          ✅
bonds       → renderBonds         ✅
leaderboard → renderLeaderboard   ✅
cloud       → renderCloudSave     ✅
exchange    → renderExchange      ✅
formation   → renderFormation     ✅
pvp         → renderPvp           ✅
rumors      → renderRumors        ✅
achievements → renderAchievements ✅
dungeon     → renderDungeon       ✅
shop        → renderShop          ✅
guild       → renderGuild         ✅
battlepass  → renderBattlePass    ✅
friends     → renderFriends       ✅
skins       → renderSkins         ✅
chat        → renderChat + setupChatInputBinding ✅ Sprint 12 新增
more        → renderMore          ✅
```

### render.js 导入验证

- `import { renderChat, setupChatInputBinding } from "./panels/chat.js"` ✅ (line 31)
- `import { getRebirthDisplayName } from "../systems/rebirth.js"` ✅ (line 3)

### 剧情入口点（无独立Tab，集成在home/battle）

- **首页（home.js）：** `renderStorySection` — 显示剧情进度条 + 当前关卡待读提示 ✅
- **战斗（battle.js）：** 过关后检查 `isStoryTrigger` → 弹出剧情弹窗 ✅
- **启动（bindEvents.js start）：** 启动时检查当前关卡 → 自动弹出未读剧情 ✅

---

## 6. 聊天API端点检查 ✅ 通过

### 服务端路由（server/index.cjs）

| 方法 | 路径 | 用途 | 校验 | 状态 |
|------|------|------|------|------|
| GET | `/api/chat/world` | 获取世界频道消息 | — | ✅ |
| POST | `/api/chat/world` | 发送世界消息 | deviceId必填、msg必填且≤50字 | ✅ |
| GET | `/api/chat/guild` | 获取公会频道消息 | guildName必填 | ✅ |
| POST | `/api/chat/guild` | 发送公会消息 | deviceId/guildName/msg必填、msg≤50字 | ✅ |

### 服务端输入校验

| 校验项 | 描述 | 错误码 | 状态 |
|--------|------|--------|------|
| deviceId | 发送消息时必填 | 40001 | ✅ |
| msg 非空 | 消息内容不能为空 | 40001 | ✅ |
| msg 长度 | 不超过 CHAT_MSG_MAX_LEN(50) | 40002 | ✅ |
| guildName | 公会频道必填 | 40001 | ✅ |

### 服务端存储策略

- 世界频道：`worldMessages[]` 数组，最多50条，FIFO
- 公会频道：`guildMessages Map<guildName, msg[]>`，每公会最多50条
- 消息格式：`{ playerName, msg, time, channel }` ✅

### 客户端（systems/chat.js）BASE_URL

- `const BASE_URL = "http://localhost:8787"` — 与服务端端口 `const PORT = Number(process.env.PORT || 8787)` 一致 ✅
- 错误降级：请求失败返回本地缓存，不会白屏 ✅

---

## 7. HTTP服务检查 ✅ 通过

### 服务端端点总计

共 **36 个 GET+POST 端点** + 2 个中间件路由（`/api/` 前缀标准化）。

| 功能域 | 端点数 | 状态 |
|--------|--------|------|
| 认证（auth） | 1 POST | ✅ |
| 存档（save） | 3 GET + 2 POST = 5 | ✅ |
| 排行榜（leaderboard） | 1 GET + 1 POST = 2 | ✅ |
| 传闻（rumors） | 1 GET | ✅ |
| 埋点（analytics） | 1 POST | ✅ |
| 配置清单（config） | 1 GET | ✅ |
| 健康检查（health） | 2 GET | ✅ |
| PVP竞技场 | 3 GET + 2 POST = 5 | ✅ |
| 公会（guild） | 1 GET + 5 POST = 6 | ✅ |
| 邮件（mail） | 1 GET + 2 POST = 3 | ✅ |
| 好友（friends） | 2 GET + 3 POST = 5 | ✅ |
| **聊天（chat）** | **2 GET + 2 POST = 4** | **✅ Sprint 12 新增** |

### NetworkClient（src/systems/network.js）

| 检查项 | 描述 | 状态 |
|--------|------|------|
| baseUrl | `http://localhost:8787` | ✅ |
| 超时控制 | `timeoutMs=5000` + `AbortController` | ✅ |
| 重试机制 | `maxRetries=2` + 指数退避 | ✅ |
| 请求头 | X-Device-Id, Authorization, X-Request-Id, X-Client-Version | ✅ |
| 在线检测 | `navigator.onLine` | ✅ |

### 独立导出函数与端点对照

| 函数 | 方法 | 路径 | 状态 |
|------|------|------|------|
| `uploadSave` | POST | `/api/save` | ✅ |
| `downloadSave` | GET | `/api/save?deviceId=` | ✅ |
| `getSaveHistory` | GET | `/api/save/history?deviceId=` | ✅ |
| `uploadScore` | POST | `/api/leaderboard` | ✅ |
| `getRankings` | GET | `/api/leaderboard` | ✅ |
| `checkConnection` | GET | `/api/health` | ✅ |

聊天API通过 `systems/chat.js` 直接使用 `fetch`，不经过 NetworkClient —— 这是独立通信层，与存档/PVP等不同通道，设计合理。

---

## 8. 模块依赖链检查 ✅ 通过

### 转生链

```
systems/rebirth.js (11 exports)
  ├── systems/state.js (DEFAULT_STATE + normalizeState 中有 rebirth 字段)
  ├── ui/panels/home.js (import 5: 渲染转生区域)
  ├── ui/bindEvents.js (import 3: do-rebirth action)
  └── ui/render.js (import 1: getRebirthDisplayName用于启动页/头栏)
```

全部链路完整，无断链。✅

### 聊天链

```
systems/chat.js (9 exports, fetch → localhost:8787)
  ├── ui/panels/chat.js (import 7 → exports 4: renderChat/handleChatChannel/handleChatSend/setupChatInputBinding)
  │     ├── ui/render.js (import 2: renderChat + setupChatInputBinding)
  │     └── ui/bindEvents.js (import 2: handleChatChannel + handleChatSend)
  └── server/index.cjs (4 routes: GET/POST /api/chat/world + /api/chat/guild)
```

全部链路完整，客户端→服务端通信匹配。✅

### 剧情链

```
systems/story.js (8 exports, 10章×4段=40段文本)
  ├── systems/state.js (DEFAULT_STATE + normalizeState 中有 story 字段)
  ├── ui/panels/home.js (import 4: renderStorySection)
  ├── ui/panels/battle.js (import 5: 过关后剧情触发 + showStoryModal)
  └── ui/bindEvents.js (import 6: read-story + show-story-list + start自动触发)
```

全部链路完整，无断链。✅

### 模块间依赖矩阵

| 模块 | depends on | 被依赖 |
|------|-----------|--------|
| `systems/rebirth.js` | `state.js` (DEFAULT_STATE) | home.js, bindEvents.js, render.js |
| `systems/chat.js` | 无（独立fetch） | panels/chat.js |
| `systems/story.js` | 无（纯数据+纯函数） | home.js, battle.js, bindEvents.js |
| `systems/state.js` | `battlePass.js`, `config/heroes.json` | 几乎所有模块 |
| `ui/panels/chat.js` | `systems/chat.js` | render.js, bindEvents.js |
| `server/index.cjs` | 无 | systems/chat.js (通过HTTP) |

无循环依赖，分层清晰。✅

---

## 9. 潜在发现

### 9.1 ⚠️ 低：chat 硬编码 BASE_URL

**位置：** `src/systems/chat.js:8`  
**内容：** `const BASE_URL = "http://localhost:8787";`  
**描述：** 聊天模块未复用 `network.js` 的 `NetworkClient` 或 `DEFAULT_BASE_URL`，而是硬编码了 `localhost:8787`。如果服务器地址变更（如部署到外网IP），聊天功能将失效。  
**严重度：** 低 — 当前 MVP 阶段本地开发，localhost 可行。建议后续统一为环境变量或从 network.js 导入。  
**建议：** 改为 `import { NetworkClient } from "./network.js"` 或从 `manifest.json` 读取配置。

### 9.2 ⚠️ 低：聊天/剧情无全局挂载

**描述：** 与 `window.ShuihuGame.storySystem` 不同，rebirthSystem 和 chatSystem 未挂载到全局。  
**影响：** 控制台调试时无法直接调用 `ShuihuGame.rebirth` 或 `ShuihuGame.chat`。  
**严重度：** 低 — 不影响正常功能，且 storySystem 已有全局挂载范例。

### 9.3 ⚠️ 信息：剧情奖励附魔石解析

**位置：** `src/systems/story.js:186-188`  
**描述：** 附魔石奖励通过字符串匹配解析类型：`"附魔石(攻)"`→`atk`, `"附魔石(防)"`→`def`。如果在剧情数据中新增 speed 附魔石（`"附魔石(速)"`），已支持 → `spd` ✅。  
**建议：** 可考虑为剧情奖励增加结构化字段而非字符串解析，但当前无实际问题。

---

## 10. 综合评估

| # | 检查项 | 结果 | 说明 |
|---|--------|:--:|------|
| 1 | 全语法检查 | ✅ | 74/74 文件通过 `node -c` |
| 2 | rebirth 导出 | ✅ | 11 导出 → 3 文件导入9项，全部匹配 |
| 3 | chat 导出 | ✅ | 9+4 导出 → 3 文件导入11项，全部匹配 |
| 4 | story 导出 | ✅ | 8 导出 → 3 文件导入15项，全部匹配 |
| 5 | 面板路由 | ✅ | 24 Tab + 9 Header Tab，chat/story路由完整 |
| 6 | 聊天API | ✅ | 4 服务端端点，输入校验完整，客户端错误降级 |
| 7 | HTTP服务 | ✅ | 36 端点总计，Sprint12 新增4个chat端点 |
| 8 | 模块链 | ✅ | 转生/聊天/剧情三条链完整，无循环依赖 |
| - | 硬编码URL | ⚠️ | chat.js 硬编码 localhost:8787（低） |
| - | 全局挂载 | ⚠️ | rebirth/chat 无全局 window 挂载（低） |

---

## 11. 签核

| 角色 | 姓名 | 状态 | 日期 |
|------|------|------|------|
| QA 执行人 | 严过关 | ⚠️ 通过，附2个低风险建议 | 2026-05-25 |
| 审核人 | — | 待审核 | — |

**Sprint 12 回归测试结论：语法/转生导出/聊天导出/剧情导出/面板路由/聊天API/HTTP服务/模块链 全部通过。发现2个低风险项：聊天BASE_URL硬编码（localhost:8787）、rebirth/chat未挂载window全局（不影响功能）。建议后续统一网络配置和全局调试挂载。**
