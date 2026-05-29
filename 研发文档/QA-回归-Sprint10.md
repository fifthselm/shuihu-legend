# QA 回归测试报告 — Sprint 10

**测试人：** 严过关（yan-s10）  
**测试日期：** 2026-05-25  
**测试版本：** V1.8.5  
**Sprint 范围：** 精炼（enchant）+ 背包（bag）+ 好友（friends）

---

## 1. 全语法检查 ✅ 通过

对所有 68 个 JS/CJS 文件执行 `node -c` 语法检查，全部通过，无语法错误。

| 目录 | 文件数 | 结果 |
|------|--------|------|
| `server/` | 1 | ✅ |
| `src/` | 2 | ✅ |
| `src/systems/` | 30 | ✅ |
| `src/ui/panels/` | 23 | ✅ |
| `src/ui/` | 3 | ✅ |
| `src/config/` | 1 | ✅ |
| `scripts/` | 7 | ✅ |
| `tests/` | 1 | ✅ |
| **合计** | **68** | **全部通过** |

---

## 2. enchant 模块导出检查 ✅ 通过

### src/systems/enchant.js 导出清单（9项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `ENCHANT_STONE_TYPES` | const | 附魔石类型定义（atk/hp/spd） |
| `getStoneCount` | function | 获取库存中某种附魔石的数量 |
| `addEnchantStone` | function | 添加附魔石到库存 |
| `getEnchant` | function | 获取某装备的附魔信息 |
| `getEnchantCost` | function | 计算精炼消耗（石头+银两） |
| `canEnchant` | function | 判断是否可以继续附魔 |
| `previewEnchant` | function | 预览精炼结果 |
| `applyEnchant` | function | 执行精炼 |
| `randomStoneType` | function | 随机获取一种附魔石类型（掉落后） |

### src/ui/bindEvents.js 导入验证

- **从 `../systems/enchant.js` 导入 7 项：** `previewEnchant`, `applyEnchant`, `getEnchantCost`, `getEnchant`, `canEnchant`, `ENCHANT_STONE_TYPES`, `getStoneCount` — 全部匹配
- **enchant-equip action handler：** `ACTION_HANDLERS['enchant-equip']` 完整覆盖精炼流程：选石→预览→确认精炼，含库存检查、银两检查、防重复绑定 ✅

### 装备面板联动

- 装备面板 `renderEquipment` 中展示精炼入口按钮 `data-action="enchant-equip"` ✅

---

## 3. bag 模块导出检查 ✅ 通过

### src/systems/bag.js 导出清单（6项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `BAG_CATEGORIES` | const | 道具分类（全部/消耗品/材料/碎片） |
| `getBagItems` | function | 从 state 构建完整道具列表 |
| `getBagItemsByCategory` | function | 按分类过滤道具 |
| `useStaminaPotion` | function | 使用体力药水 |
| `useFragmentPack` | function | 使用通用碎片包 |
| `navigateToStarUp` | function | 跳转好汉升星 |

### src/ui/panels/bag.js 导入验证

- **从 `../../systems/bag.js` 导入 2 项：** `BAG_CATEGORIES`, `getBagItemsByCategory` — 全部匹配
- **导出面板函数：** `renderBag`, `handleBagCategory` — 均已注册到 render.js 和 bindEvents.js

### src/ui/bindEvents.js 导入验证

- **从 `../systems/bag.js` 导入 2 项：** `useStaminaPotion`, `useFragmentPack` — 全部匹配
- **从 `./panels/bag.js` 导入 1 项：** `handleBagCategory` — 正确导入

### bag action handlers（4项）

| action | handler | 状态 |
|--------|---------|------|
| `bag-category` | 切换背包分类 | ✅ |
| `bag-use-stamina-potion` | 使用体力药水 | ✅ |
| `bag-use-fragment-pack` | 打开通用碎片包 | ✅ |
| `bag-use-hero-fragment` | 使用英雄碎片→跳转升星 | ✅ |

---

## 4. friends 模块导出检查 ✅ 通过

### src/systems/friends.js 导出清单（18项）

| 导出 | 类型 | 用途 |
|------|------|------|
| `FRIENDS_MAX` | const | 好友上限（50） |
| `GIFT_STAMINA` | const | 每次赠送体力值（5） |
| `GIFT_COOLDOWN_MS` | const | 赠送冷却时间（24h） |
| `GIFT_DAILY_RESET_HOUR` | const | 每日重置时间（5点） |
| `getLocalFriends` | function | 获取本地好友缓存 |
| `saveLocalFriends` | function | 保存本地好友缓存 |
| `getTodayKey` | function | 获取今日日期键 |
| `apiFriendSearch` | async function | 搜索玩家 |
| `apiFriendAdd` | async function | 添加好友 |
| `apiFriendList` | async function | 获取好友列表 |
| `apiFriendGift` | async function | 赠送体力 |
| `apiFriendRemove` | async function | 删除好友 |
| `apiFriendDefense` | async function | 获取好友防守阵容 |
| `getGiftRecords` | function | 获取赠送记录 |
| `canGiftToday` | function | 判断今日是否可赠 |
| `markGifted` | function | 记录已赠送 |
| `calcPower` | function | 计算玩家战力 |
| `formatOnlineStatus` | function | 格式化在线状态 |

### src/ui/panels/friends.js 导入验证

- **从 `../../systems/friends.js` 导入 16 项：** 全部与导出清单匹配（未导入 `GIFT_COOLDOWN_MS` 和 `GIFT_DAILY_RESET_HOUR`，这两项为内部常量，预期正确）✅
- **导出面板函数：** `renderFriends`, `handleFriendSearch`, `handleFriendAdd`, `handleFriendGift`, `handleFriendRemove`, `handleRefreshFriends` — 均已注册到 render.js 和 bindEvents.js

### friends action handlers（5项）

| action | handler | 状态 |
|--------|---------|------|
| `friend-search` | 搜索好友 | ✅ |
| `friend-add` | 添加好友 | ✅ |
| `friend-gift` | 赠送体力 | ✅ |
| `friend-remove` | 删除好友 | ✅ |
| `refresh-friends` | 刷新好友列表 | ✅ |

---

## 5. 面板路由检查 ✅ 通过

### HEADER_TABS（顶部导航，已更新到 7项）

| 序号 | id | label | icon | 来源 Sprint |
|------|----|-------|------|------------|
| 1 | `bag` | 背包 | 🎒 | **Sprint 10** |
| 2 | `mail` | 邮件 | ✉️ | Sprint 9 |
| 3 | `friends` | 好友 | 👥 | **Sprint 10** |
| 4 | `battlepass` | 战令 | 🎫 | Sprint 9 |
| 5 | `buildings` | 建设 | 🏗️ | Sprint 2 |
| 6 | `leaderboard` | 排行 | 🏆 | Sprint 3 |
| 7 | `cloud` | 存档 | ☁️ | Sprint 3 |

### PRIMARY_TABS（底部导航，6项）

| 序号 | id | label | icon | 状态 |
|------|----|-------|------|------|
| 1 | `home` | 山寨 | 🏠 | ✅ |
| 2 | `battle` | 战斗 | ⚔️ | ✅ |
| 3 | `heroes` | 好汉 | 👤 | ✅ |
| 4 | `equip` | 装备 | 🛡️ | ✅ |
| 5 | `pets` | 灵兽 | 🐉 | ✅ |
| 6 | `more` | 更多 | 📋 | ✅ |

### renderTabPanel 路由表（render.js:128-151）

全部 21 个 Tab 路由均正确映射：

```
home        → renderHome          ✅
battle      → renderBattle        ✅
bag         → renderBag           ✅ Sprint 10 新增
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
friends     → renderFriends       ✅ Sprint 10 新增
```

### render.js 导入验证

- `import { renderFriends } from "./panels/friends.js"` ✅ (line 25)
- `import { renderBag } from "./panels/bag.js"` ✅ (line 28)

---

## 6. 好友 API 检查 ✅ 通过

### server/index.cjs 好友端点清单（5个）

| 端点 | 方法 | 行号 | 用途 |
|------|------|------|------|
| `/api/friends/add` | POST | 1029 | 双向添加好友（含上限/重复检查） |
| `/api/friends/list` | GET | 1080 | 获取好友列表（含 profile 信息） |
| `/api/friends/gift` | POST | 1098 | 赠送体力（每日限1次，自动发邮件） |
| `/api/friends/remove` | POST | 1137 | 删除好友（双向移除+清除赠送记录） |
| `/api/friends/search` | GET | 1162 | 搜索玩家（deviceId 前缀/精确匹配） |

### 客户端-服务端函数对照

| 客户端函数 | 方法 | 服务端路径 | 状态 |
|-----------|------|-----------|------|
| `apiFriendSearch` | GET | `/api/friends/search?deviceId=&q=` | ✅ |
| `apiFriendAdd` | POST | `/api/friends/add` | ✅ |
| `apiFriendList` | GET | `/api/friends/list?deviceId=` | ✅ |
| `apiFriendGift` | POST | `/api/friends/gift` | ✅ |
| `apiFriendRemove` | POST | `/api/friends/remove` | ✅ |
| `apiFriendDefense` | GET | `/api/pvp/defense?deviceId=` | ✅（复用PVP端点） |

### API 数据结构一致性

| 字段 | 客户端 friends.js | 服务端 index.cjs | 一致性 |
|------|:-:|:-:|:-:|
| `FRIENDS_MAX` | 50 | 50（myFriends.length >= 50 / theirFriends.length >= 50） | ✅ |
| `GIFT_STAMINA` | 5 | 5（staminaAmount: 5） | ✅ |
| `GIFT_DAILY_RESET_HOUR` | 5（凌晨5点） | 5（getTodayKey: hours < 5） | ✅ |
| 好友上限检查 | 客户端预检 | 服务端双重检查（自己+对方） | ✅ |
| 每日赠送限制 | 客户端 `canGiftToday` + `markGifted` | 服务端 `friendGifts` Map | ✅ |
| 赠送后发邮件 | 无（服务端处理） | `serverSendMail` → 体力+5 奖励邮件 | ✅ |
| 双向删除 | 客户端仅删本地 | 服务端双向移除 `friendsMap` | ✅ |

---

## 7. HTTP 模块检查 ✅ 通过

### NetworkClient 类（src/systems/network.js）

- **构造函数：** `baseUrl`, `timeoutMs`(5000), `maxRetries`(2) ✅
- **超时控制：** `_fetchWithTimeout()` 使用 `AbortController` ✅
- **重试机制：** `requestWithRetry()` 指数退避（500ms/1000ms）✅
- **请求封装：** `request()` 自动注入 `X-Device-Id`, `Authorization`, `X-Request-Id`, `X-Client-Version`, `X-Config-Version` ✅
- **在线检测：** `getOnlineState()` 使用 `navigator.onLine` ✅

### 独立导出函数与服务器端点对照

| 函数 | 方法 | 路径 | 服务器行号 | 状态 |
|------|------|------|-----------|------|
| `uploadSave` | POST | `/api/save` | 276 | ✅ |
| `downloadSave` | GET | `/api/save?deviceId=` | 312 | ✅ |
| `getSaveHistory` | GET | `/api/save/history?deviceId=` | 300 | ✅ |
| `uploadScore` | POST | `/api/leaderboard` | 327 | ✅ |
| `getRankings` | GET | `/api/leaderboard` | 327 | ✅ |
| `checkConnection` | GET | `/api/health` | 162 | ✅ |

### window.ShuihuGame 暴露

```js
window.ShuihuGame = {
  ...原有,
  uploadSave,      // ✅
  downloadSave,    // ✅
  checkConnection, // ✅
}
```

### 服务端全量 API 端点列表（32个）

| # | 方法 | 路径 | 行号 | 来源 Sprint |
|---|------|------|------|------------|
| 1 | GET | /api/health | 162 | P0 |
| 2 | GET | /health | 167 | P0 |
| 3 | GET | /api/config/manifest | 172 | P0 |
| 4 | POST | /api/auth/guest | 177 | P0 |
| 5 | GET | /api/save/latest | 204 | P0 |
| 6 | POST | /api/save/sync | 223 | P0 |
| 7 | POST | /api/leaderboard/submit | 247 | P0 |
| 8 | POST | /api/save | 276 | MVP |
| 9 | GET | /api/save/history | 300 | MVP |
| 10 | GET | /api/save | 312 | MVP |
| 11 | GET | /api/leaderboard | 327 | MVP |
| 12 | GET | /api/rumors | 343 | Sprint 4 |
| 13 | POST | /api/analytics | 381 | MVP |
| 14 | POST | /api/pvp/defense | 476 | Sprint 7 |
| 15 | GET | /api/pvp/defense | 496 | Sprint 7 |
| 16 | GET | /api/pvp/match | 512 | Sprint 7 |
| 17 | POST | /api/pvp/battle | 548 | Sprint 7 |
| 18 | GET | /api/pvp/history | 618 | Sprint 7 |
| 19 | GET | /api/pvp/ranking | 631 | Sprint 7 |
| 20 | POST | /api/guild/create | 721 | Sprint 8 |
| 21 | POST | /api/guild/join | 750 | Sprint 8 |
| 22 | POST | /api/guild/donate | 771 | Sprint 8 |
| 23 | GET | /api/guild/info | 806 | Sprint 8 |
| 24 | POST | /api/guild/boss/attack | 835 | Sprint 8 |
| 25 | POST | /api/guild/kick | 873 | Sprint 8 |
| 26 | GET | /api/mail/list | 921 | Sprint 9 |
| 27 | POST | /api/mail/claim | 935 | Sprint 9 |
| 28 | POST | /api/mail/claim-all | 961 | Sprint 9 |
| 29 | **POST** | **/api/friends/add** | **1029** | **Sprint 10** |
| 30 | **GET** | **/api/friends/list** | **1080** | **Sprint 10** |
| 31 | **POST** | **/api/friends/gift** | **1098** | **Sprint 10** |
| 32 | **POST** | **/api/friends/remove** | **1137** | **Sprint 10** |
| 33 | **GET** | **/api/friends/search** | **1162** | **Sprint 10** |

---

## 8. 精炼 → 背包联动验证 ✅ 通过

### 附魔石类型与背包道具对应

| 附魔石类型 | enchant.js 定义 | bag.js 道具 ID | 状态 |
|-----------|----------------|---------------|------|
| atk | `ENCHANT_STONE_TYPES.atk` | `enchant_stone_atk` | ✅ |
| hp | `ENCHANT_STONE_TYPES.hp` | `enchant_stone_hp` | ✅ |
| spd | `ENCHANT_STONE_TYPES.spd` | `enchant_stone_spd` | ✅ |

### 库存键一致性

| enchant.js 库存键 | bag.js 库存读取 | 一致性 |
|:---|:---|:---:|
| `enchantAtkStone` | `enchantStones.atk` | ❌ **不一致** |

**发现：附魔石库存键不一致**

- `enchant.js:24` `getStoneCount` 使用 `enchant${stoneType.charAt(0).toUpperCase() + stoneType.slice(1)}Stone` → 生成键如 `enchantAtkStone`
- `bag.js:52` `getBagItems` 使用 `inv.enchantStones` 结构体 `{ atk, hp, spd }` → 读取 `inv.enchantStones.atk`

这两个是不同的数据结构。bag.js 期望的是 `state.inventory.enchantStones.atk` 对象结构，而 enchant.js 读写的是 `state.inventory.enchantAtkStone` 平铺键。

**影响评估：** 背包中展示的附魔石数量（`enchantStones.atk`）与精炼系统中实际扣除的附魔石库存（`enchantAtkStone`）来源不同，可能导致背包显示与实际库存不一致。

---

## 9. 综合评估

| 检查项 | 结果 | 异常 |
|--------|:--:|---|
| 1. 全语法检查 | ✅ | 68/68 文件通过 |
| 2. enchant 导出 | ✅ | 9 导出 → 7 导入 bindEvents，全部匹配 |
| 3. bag 导出 | ✅ | 6 导出 → 2/2 面板导入 + 2/2 bindEvents 导入，全部匹配 |
| 4. friends 导出 | ✅ | 18 导出 → 16 面板导入，全部匹配 |
| 5. 面板路由 | ✅ | 21 Tab + 7 Header Tab 全部正确 |
| 6. 好友 API | ✅ | 5 端点 → 5 客户端函数，双向一致 |
| 7. HTTP 模块 | ✅ | 6 函数 → 6 服务端端点 |
| 8. 附魔-背包联动 | ⚠️ | 附魔石库存键不一致（enchantAtkStone vs enchantStones.atk） |

---

## 10. 附魔石库存不一致问题详情

### 问题描述

`enchant.js` 和 `bag.js` 对附魔石采用了两种不同的库存存储结构：

**enchant.js（精炼系统）使用平铺键：**
```javascript
// enchant.js:24
function getStoneCount(state, stoneType) {
  const key = `enchant${stoneType.charAt(0).toUpperCase() + stoneType.slice(1)}Stone`;
  return inventory[key] || 0;  // → inventory.enchantAtkStone
}
```

**bag.js（背包系统）使用嵌套对象：**
```javascript
// bag.js:52-67
const enchantStones = inv.enchantStones || { atk: 0, hp: 0, spd: 0 };
// → inventory.enchantStones.atk
```

### 建议修复方案

1. **统一为一种存储结构**：推荐采用 bag.js 的嵌套对象结构 `enchantStones: { atk, hp, spd }`，修改 enchant.js 的 `getStoneCount` 和 `setStoneCount` 函数。
2. **或者至少使其联动**：在 `addEnchantStone` 中同时写入两种结构，保证向后兼容。

### 严重程度

- **低/中**：当前两个模块都独立工作正常，但如果附魔石通过精炼系统消耗后（enchant.js 写 `enchantAtkStone`），背包系统（bag.js 读 `enchantStones.atk`）不会看到变化。

---

## 11. 签核

| 角色 | 姓名 | 状态 | 日期 |
|------|------|------|------|
| QA 执行人 | 严过关 | ⚠️ 附带1个问题 | 2026-05-25 |
| 审核人 | — | 待审核 | — |

**Sprint 10 回归测试结论：语法/导出/路由/API 全部通过。发现1个附魔石库存键不一致问题（低/中严重度），建议在下一个 Sprint 统一存储结构。**
