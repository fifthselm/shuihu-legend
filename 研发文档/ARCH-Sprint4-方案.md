# 水浒好汉传 Sprint 4 — 架构方案

**版本：** V1.0  
**作者：** 高见远（架构师）  
**日期：** 2026-05-25  
**前置依赖：** Sprint 3 全部交付物（battle.js / state.js / formation.js / server/index.cjs）

---

## 1. 关卡扩充方案

### 1.1 现状分析

| 组件 | 当前状态 | 问题 |
|------|---------|------|
| `generateStageEnemies(stageNum)` | 动态生成，任意 stageNum 均可 | 无上限，但缺乏阶梯感 |
| `NORMAL_TEMPLATES` | 9 种敌人模板 | 够用但 50+ 关后名字重复度高 |
| `BOSS_TEMPLATES` | 10 个 BOSS | 每 100 关循环一次，200 关看 2 遍 |
| `stages.json` | 12 个 range 条目（1-10, 11-20, ... 201+） | 仅仅是元数据，未参与运行时逻辑 |
| 成长曲线 | `scale = 1 + (stage-1)*0.08`（线性 8%/关） | 200 关时 scale=16.92，合理 |
| 敌方结构 | 9 普通 + 1 精英（每关）、BOSS（10 的倍数） | 单调，缺少中期小 BOSS |

### 1.2 扩充方案

#### 1.2.1 目标关卡数

**生成 200 关**（与 stages.json 的 201+ 无限模式衔接）。其中：
- **第 1-30 关**：教程/入门区（stages.json 已覆盖）
- **第 31-100 关**：主线推进区（当前核心内容）
- **第 101-200 关**：精英/史诗区（高难度、高收益）

#### 1.2.2 BOSS 池扩充

当前 10 个 BOSS 在 200 关范围内循环 2 次，建议扩充到 20 个：

**新增 10 个 BOSS（水浒反派补充）：**

| # | 名称 | 定位 | baseHp | baseAtk | baseDef | baseSpeed |
|---|------|------|--------|---------|---------|-----------|
| 11 | 西门庆 | 中前期 | 420 | 38 | 18 | 11 |
| 12 | 蒋门神 | 中期 | 500 | 48 | 22 | 10 |
| 13 | 张都监 | 中期 | 480 | 44 | 20 | 13 |
| 14 | 殷天锡 | 中期 | 530 | 50 | 24 | 9 |
| 15 | 高廉 | 中后期 | 580 | 52 | 27 | 14 |
| 16 | 栾廷玉 | 后期 | 620 | 56 | 28 | 13 |
| 17 | 史文恭 | 后期 | 680 | 62 | 26 | 16 |
| 18 | 兀颜光 | 后期 | 700 | 58 | 30 | 11 |
| 19 | 贺重宝 | 后期 | 650 | 54 | 25 | 15 |
| 20 | 金兀术 | 终局 | 750 | 65 | 32 | 14 |

BOSS 轮换公式保持 `BOSS_TEMPLATES[(stage / 10 - 1) % BOSS_TEMPLATES.length]`，20 个 BOSS 覆盖 200 关，每 200 关循环一次。

#### 1.2.3 中期小 BOSS（每 5 关）

在非 10 倍数的 5 倍数关（5, 15, 25, ...），将第 10 波替换为"精英 BOSS"（1.5 倍精英模板），增加节奏变化。

实现：修改 `generateStageEnemies`，当 `stage % 5 === 0 && stage % 10 !== 0` 时，第 10 波使用 `NORMAL_TEMPLATES` 随机 × 2.5 倍属性的小 BOSS。

#### 1.2.4 敌人模板适度扩充

新增 4 个高段敌人模板（在第 51 关之后替换部分普通敌人），增加视觉新鲜感：

| 名称 | baseHp | baseAtk | baseDef | baseSpeed | 出现关卡 |
|------|--------|---------|---------|-----------|----------|
| 禁军教头 | 200 | 28 | 12 | 12 | 51+ |
| 契丹勇士 | 220 | 30 | 10 | 9 | 71+ |
| 方腊亲兵 | 250 | 32 | 15 | 11 | 101+ |
| 大辽铁骑 | 280 | 35 | 18 | 10 | 131+ |

在 `generateStageEnemies` 中根据 stageNum 动态选择模板池。

#### 1.2.5 stages.json 细化

保留 range 方式（不改动现有结构），新增 `per_stage_milestones` 数组，标记关键关卡的特殊事件：

```json
{
  "milestones": [
    { "stage": 5,  "event": "first_miniboss", "reward": "银两×500" },
    { "stage": 10, "event": "first_boss", "reward": "鲁智深解锁" },
    { "stage": 30, "event": "chapter1_end", "reward": "酒馆解锁" },
    { "stage": 50, "event": "chapter2_end", "reward": "杨雄、石秀解锁" },
    { "stage": 100, "event": "midpoint", "reward": "传说装备箱" },
    { "stage": 150, "event": "chapter6_end", "reward": "天罡召唤券" },
    { "stage": 200, "event": "final", "reward": "神话装备+称号" }
  ]
}
```

### 1.3 实施工作量

| 改动项 | 文件 | 复杂度 | 估时 |
|--------|------|--------|------|
| 扩充 BOSS 模板到 20 个 | `battle.js` | 低 | 0.5h |
| 新增 4 个高段敌模 | `battle.js` | 低 | 0.5h |
| generateStageEnemies 增加小 BOSS/分段模板逻辑 | `battle.js` | 中 | 1h |
| stages.json 增加 milestones | `stages.json` | 低 | 0.5h |
| 关卡 UI 展示里程碑 | `app.js` 对应面板 | 中 | 1.5h |
| **合计** | | | **~4h** |

---

## 2. 经济数值平衡评估

### 2.1 当前公式（代码实际运行）

| 系统 | 公式 | 问题 |
|------|------|------|
| 战斗银两/波 | `randInt(20+stage*8, 50+stage*15)` | — |
| 精英额外 | `randInt(40, 120)` | — |
| BOSS 额外 | `randInt(100, 300)` + 英雄碎片 | — |
| 好汉升级 | `cost = level * 50` | **过于廉价** |
| 属性成长 | `×1.05` (每级 5%) | 指数成长过快 |
| 装备强化 | `cost = level * 200` | OK |
| 升星 | 1000/5000/15000 + 灵魂 5/20/50 | OK |
| 体力恢复 | 1/300s（12/小时），上限 120 | — |
| 离线银两 | 920/小时（默认） | — |

### 2.2 30 天经济模拟（重度玩家）

**假设：** 每天清 28 关（体力全用），从第 1 关推到第 150 关附近。

#### 收入端

| 来源 | 30 天累计 |
|------|-----------|
| 战斗银两（1-150关平均） | ~2,200,000 |
| 离线银两（920/h × 720h） | ~660,000 |
| BOSS 额外掉落 | ~60,000 |
| 任务/成就（估算） | ~100,000 |
| **总收入** | **~3,020,000** |

#### 支出端（4 好汉核心阵容升到 Lv.70）

| 项目 | 单英雄成本 | ×4 英雄 |
|------|-----------|---------|
| 升级 1→70（sum(1..69)×50） | 120,750 | 483,000 |
| 装备强化 4 件 Lv.10 | 9,000 | 36,000 |
| 升星 1→3 | ~6,000 | 24,000 |
| 招募 2 橙+3 紫 | — | 16,000 |
| **总刚性支出** | | **~559,000** |

#### 结论：银两严重过剩

**30 天银两产出 300 万 vs 消耗 56 万，流通比 5.4:1。**

对比 economy.json 规划的「银两流通比 2:1~5:1」——虽然在区间内但偏上限，说明：

1. **`level * 50` 公式过于廉价。** 升到 70 级一个英雄才花 12 万银两，而日收入在 50 关时已达 15-20 万。
2. **银两缺乏有效出口。** 装备强化每级才 200，升星消耗有限，缺少「挥霍」场景。
3. **属性指数增长过快。** `×1.05` 意味着 70 级属性是 1 级的 `1.05^69 ≈ 29 倍`，导致后期碾压太容易。

### 2.3 修正建议

#### 2.3.1 分阶段升级消耗（替换 `level * 50`）

```javascript
// state.js upgradeHero
function getUpgradeCost(level) {
  if (level <= 20)  return level * 150;        // Lv.20 = 3000
  if (level <= 40)  return level * 300;        // Lv.40 = 12000
  if (level <= 60)  return level * 600;        // Lv.60 = 36000
  if (level <= 80)  return level * 1200;       // Lv.80 = 96000
  return level * 2500;                         // Lv.100 = 250000
}
```

修正后 4 英雄升到 Lv.70 的总成本：约 **340 万**（vs 当前 48 万），流通比降至 **~1:1**。30 天刚好够用，有适度的银两紧张感。

#### 2.3.2 降低属性增长率

`×1.05` → `×1.03`（从 5% 降到 3%），避免指数爆炸。70 级时属性约为 1 级的 `1.03^69 ≈ 7.7 倍`，而非 29 倍。

#### 2.3.3 体力系统微调

| 参数 | 当前值 | 建议值 | 理由 |
|------|--------|--------|------|
| 体力上限 | 120 | **120**（不变） | — |
| 恢复速度 | 1/5min | **1/5min**（不变） | 288/天 OK |
| 每关消耗 | 10（10波×1） | **10**（不变） | 28.8 关/天 |
| 离线体力恢复 | 无 | **半速恢复**（1/10min） | 鼓励上线 |

#### 2.3.4 新增银两出口（中后期）

| 系统 | 触发 | 消耗 | 预估日支出 |
|------|------|------|-----------|
| 装备突破（精→极） | Lv.60 | 50,000/次 | 50K |
| 装备突破（极→传） | Lv.100 | 200,000/次 | — |
| 建筑升级（Lv.5+） | 聚义厅 Lv.5 | 5000*n^2 | 30K-100K |
| PVP 竞技场门票 | 每日 5 次免费，超过收费 | 2000/次 | 0-40K |

### 2.4 修正前后对比

| 指标 | 当前公式 | 修正后 | 目标 |
|------|---------|--------|------|
| 30天银两流通比 | 5.4:1 | 1.2:1 | 1:1~3:1 |
| 好汉 Lv.70 成本 | 12 万/人 | 110 万/人 | 有追求感 |
| 属性成长 (1→70) | ×29 | ×7.7 | 不过度碾压 |
| 30 天关卡进度 | 150+ | 100-120 | 有留存空间 |

---

## 3. PVP 竞技场 MVP 方案

### 3.1 异步对战设计

```
Player A                     Server                    Player B
   |                           |                          |
   |-- POST /pvp/defense/set-->| (存储防守阵容)            |
   |                           |                          |
   |                           |    (Player B 匹配)        |
   |                           |<-- GET /pvp/match -------|
   |                           |-- 返回3个对手 ----------->|
   |                           |                          |
   |                           |<-- POST /pvp/battle -----|
   |                           |-- runPvpSim() 计算 ------|
   |                           |-- 存储战报 --------------->|
   |                           |-- 返回战斗日志 ---------->|
   |                           |                          |
   |                           |<-- GET /pvp/defense -----|
   |                           |-- 返回我的防守记录 ------->|
```

### 3.2 服务端 API 设计

#### 新增数据结构（`server/index.cjs`）

```javascript
// 防守阵容
const pvpDefenses = new Map();   // playerId → { team, formation, updatedAt }

// PVP 战报
const pvpReports = new Map();    // playerId → [{ battleId, attacker, defender, winner, logs, timestamp }]

// 竞技场分数/排名
const pvpRankings = new Map();   // playerId → { score, winCount, loseCount, rank }
```

#### 新增路由

| 端点 | 方法 | 功能 | 请求体 | 响应 |
|------|------|------|--------|------|
| `/api/pvp/defense` | GET | 获取我的防守阵容 | — | `{ team, formation, power }` |
| `/api/pvp/defense/set` | POST | 设置防守阵容 | `{ team, formation }` | `{ ok: true }` |
| `/api/pvp/match` | POST | 获取匹配对手 | `{ power }` | `{ opponents: [{ playerId, name, team, power, rank }] }` |
| `/api/pvp/battle` | POST | 发起对战 | `{ opponentId, attackerTeam, formation }` | `{ battleId, winner, logs, rewards, scoreDelta }` |
| `/api/pvp/history` | GET | 获取战报历史 | `?limit=20` | `{ reports: [...] }` |
| `/api/pvp/ranking` | GET | 竞技场排行榜 | `?top=50` | `{ rankings: [...] }` |

#### 匹配算法

```javascript
function matchOpponents(playerPower, excludeIds = [], count = 3) {
  // 从所有有防守阵容的玩家中，按战力差距排序取前 N 个
  const candidates = [];
  for (const [id, def] of pvpDefenses) {
    if (excludeIds.includes(id)) continue;
    const defPower = calcTeamPower(def.team);
    const gap = Math.abs(playerPower - defPower);
    candidates.push({ id, ...def, power: defPower, gap });
  }
  candidates.sort((a, b) => a.gap - b.gap);
  // 取 gap 最小的 3 个，但要加入一定随机性（取前 10 中随机 3）
  const pool = candidates.slice(0, Math.min(10, candidates.length));
  return shuffleArray(pool).slice(0, count);
}
```

### 3.3 战斗复用方案

当前 `tickBattle` 是 **PvE 专用**（4 盟友 vs 1 敌人），需要抽象出通用回合制引擎。

#### 方案：抽取 `runTurnBasedBattle(allies, enemies, options)`

```javascript
// 新增 src/systems/pvpBattle.js

/**
 * 通用回合制战斗引擎（支持多对多）
 * @param {Array} teamA - 进攻方单位
 * @param {Array} teamB - 防守方单位
 * @param {Object} options - { maxRounds, seed }
 * @returns {{ winner: 'a'|'b', logs: string[], roundCount: number }}
 */
export function runTurnBasedBattle(teamA, teamB, options = {}) {
  const maxRounds = options.maxRounds || 20;
  const units = [
    ...teamA.map(u => ({ ...u, team: 'a' })),
    ...teamB.map(u => ({ ...u, team: 'b' })),
  ];
  const logs = [];
  let winner = null;

  for (let round = 1; round <= maxRounds; round++) {
    // 按速度排序行动
    const alive = units.filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);

    for (const actor of alive) {
      if (actor.hp <= 0) continue;
      const enemyTeam = actor.team === 'a' ? 'b' : 'a';
      const targets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
      if (targets.length === 0) {
        winner = actor.team === 'a' ? 'a' : 'b';
        break;
      }

      // 攻击最虚弱的敌人
      const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
      const crit = Math.random() < 0.15;
      const variance = 0.8 + Math.random() * 0.4;
      const dmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
      ));
      target.hp = Math.max(0, target.hp - dmg);

      if (crit || target.hp <= 0) {
        logs.push(`${crit ? '【暴击】' : ''}${actor.name} → ${target.name} -${dmg}${target.hp <= 0 ? ' 💀' : ''}`);
      }
      if (winner) break;
    }
    if (winner) break;

    if (round % 5 === 0) {
      const aAlive = alive.filter(u => u.team === 'a').length;
      const bAlive = alive.filter(u => u.team === 'b').length;
      logs.push(`—— 第 ${round}/${maxRounds} 回合 · 进攻${aAlive}人 · 防守${bAlive}人 ——`);
    }
  }

  // 回合上限 → 按存活人数判
  if (!winner) {
    const aAlive = units.filter(u => u.team === 'a' && u.hp > 0).length;
    const bAlive = units.filter(u => u.team === 'b' && u.hp > 0).length;
    winner = aAlive >= bAlive ? 'a' : 'b';
  }

  return { winner, logs, roundCount: units.filter(u => u.hp > 0).length };
}
```

**关键复用点：**
- 伤害计算公式：与 PvE 完全一致（`atk * variance - def * 0.3`）
- 暴击率：15%
- 目标选择：优先攻击 HP 最低的单位
- 阵型加成：调用 `applyFormationBonus`（进攻方有、防守方也有）

**与 PvE 的差异：**
- 多对多而非 4v1
- 不使用 `state.battle._combat` 状态机
- 是一次性全部计算（服务端），客户端只回放日志

### 3.4 前端 UI 组件

| 面板 | 功能 | 复用组件 |
|------|------|----------|
| **防守阵容设置** | 拖拽/点击选择 4 名好汉 + 阵型 | `TeamSelector`（已有？）、阵型面板 |
| **匹配对手列表** | 3 个对手卡片（头像、战力、排名） | 卡片组件 |
| **战斗回放** | 逐回合播放战斗日志（自动/手动） | `BattleLog` 组件（已有） + 轮播控制 |
| **战报历史** | 最近 20 场记录 | 通用列表 |
| **竞技场排名** | Top 50 排行榜 | `LeaderboardPanel`（已有） |

### 3.5 奖励设计

| 条件 | 银两 | 威望 | 将魂 |
|------|------|------|------|
| 胜利 | 500-2000（随战力梯度） | +30 | +1（稀有） |
| 失败 | 100-500 | +5 | 0 |
| 排名奖励（每日结算） | Top10: 5000 / Top50: 2000 / Top100: 1000 | Top10: 200 / Top50: 100 / Top100: 50 | — |
| 连胜加成 | 每连胜 +10% 银两，上限 50% | — | — |

### 3.6 服务端实现架构

```
server/
  index.cjs          — 路由注册（6 个新端点）
  pvp/
    engine.cjs       — runTurnBasedBattle（战斗引擎）
    match.cjs        — 匹配算法
    ranking.cjs      — Elo/积分算法
```

---

## 4. 任务分解

### P0（必须交付，阻塞性）

| ID | 任务 | 依赖 | 估时 | 负责 |
|----|------|------|------|------|
| **P0-1** | 扩充 BOSS 模板到 20 个 + 4 个高段敌模 | 无 | 1h | 前端 |
| **P0-2** | `generateStageEnemies` 增加小 BOSS 逻辑 + 分段模板 | P0-1 | 1h | 前端 |
| **P0-3** | **修正升级消耗公式**（`getUpgradeCost` 分段） | 无 | 0.5h | 前端 |
| **P0-4** | 降低属性成长率 `×1.05` → `×1.03` | 无 | 0.5h | 前端 |
| **P0-5** | `stages.json` 增加 milestones 数组 | 无 | 0.5h | 前端 |
| **P0-6** | **服务端：`runTurnBasedBattle` 通用引擎** | 无 | 2h | 后端 |
| **P0-7** | 服务端：PVP 6 个 API 端点 | P0-6 | 2h | 后端 |
| **P0-8** | 服务端：匹配算法 + 排行榜 | P0-7 | 1h | 后端 |
| **P0-9** | 前端：防守阵容设置面板 | P0-7 | 2h | 前端 |
| **P0-10** | 前端：对手匹配 + 战斗回放 | P0-7, P0-9 | 2h | 前端 |

**P0 总计：约 12.5h**

### P1（增强体验，非阻塞）

| ID | 任务 | 依赖 | 估时 |
|----|------|------|------|
| **P1-1** | 关卡里程碑 UI 展示 | P0-5 | 1.5h |
| **P1-2** | PVP 战报历史面板 | P0-10 | 1h |
| **P1-3** | 离线体力半速恢复 | 无 | 0.5h |
| **P1-4** | PVP 连胜加成系统 | P0-8 | 0.5h |
| **P1-5** | PVP 每日次数限制 + 额外门票 | P0-7 | 1h |
| **P1-6** | 客户端战斗回放支持手动逐帧 | P0-10 | 1.5h |

**P1 总计：约 6h**

### 依赖关系图

```
P0-1 ──→ P0-2
P0-3 (独立)
P0-4 (独立)
P0-5 ──→ P1-1
P0-6 ──→ P0-7 ──→ P0-8 ──→ P1-4
              │
              ├──→ P0-9 ──→ P0-10 ──→ P1-2, P1-6
              └──→ P1-5
```

---

## 5. 风险提示

### 5.1 技术风险

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|----------|
| **PVP 战斗引擎与 PvE 不一致** | 中 | 高 | `runTurnBasedBattle` 必须完全复制 `advanceRound` 的伤害公式、暴击率、目标选择逻辑。建议用同一份工具函数（`src/utils/combat.js`），服务端引用或复制。 |
| **服务端无持久化** | 高 | 中 | 当前 `server/index.cjs` 全部用内存 Map，重启即丢失。PVP 数据（防守阵容、积分）同样丢失。MVP 阶段可接受，但需在文档中明确标注。 |
| **战报日志过大** | 低 | 低 | PVP 战斗最多 20 回合，日志通常 100 行内，每条约 50 bytes → 5KB/场。内存存储可接受。 |
| **属性公式修改影响现有存档** | 中 | 高 | `×1.05` → `×1.03` 后，老存档的好汉属性会略高于新公式。需要在 `normalizeState` 中检测并重新计算，或做版本标记。 |

### 5.2 设计风险

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|----------|
| **经济调整过猛导致玩家不满** | 中 | 高 | 升级成本从 `level*50` 跳到分段公式可能让现有玩家感到「通胀」。建议：(1) 已有存档保留当前等级，只对新升级应用新公式；(2) 或一次性补偿银两。 |
| **PVP 玩家基数不足** | 高 | 中 | 目前只有游客登录，无真实匹配池。MVP 阶段可用「机器人对手」（随机生成防守阵容），确保始终有对手。 |
| **关卡节奏与战力脱节** | 中 | 中 | 敌人数值靠 scale 公式生成，属性修改后需重新验证每关难度是否合理。建议生成一张关卡-预期战力对照表。 |

### 5.3 依赖风险

| 风险 | 说明 |
|------|------|
| **前端 UI 插槽** | PVP 防守面板、匹配界面、回放界面都需要在 `app.js` 或对应路由中新增面板。需确认现有 UI 框架支持动态面板切换。 |
| **阵型系统耦合** | PVP 防守阵容需要存储阵型信息。当前 `formation.js` 已支持 `slots` 和 `current`，可以直接序列化上报。 |
| **Token 认证** | 所有 PVP API 需要认证。当前 `/api/auth/guest` 已提供 token 机制，复用即可。 |

---

## 附录 A：关卡数值对照表（部分）

| 关卡 | scale | 普通敌 HP | 普通敌 ATK | BOSS HP | BOSS ATK | 预期玩家战力 |
|------|-------|-----------|------------|---------|----------|-------------|
| 1 | 1.00 | 80 | 15 | — | — | 500 |
| 5 | 1.32 | 106 | 20 | 小 BOSS: 275 | 50 | 800 |
| 10 | 1.72 | 138 | 26 | 860 (高俅) | 86 | 1500 |
| 20 | 2.52 | 202 | 38 | 1134 (蔡京) | 101 | 3000 |
| 30 | 3.32 | 266 | 50 | — | — | 5000 |
| 50 | 4.92 | 394 | 74 | 3444 (方腊) | 295 | 12000 |
| 70 | 6.52 | 522 | 98 | 4205 (史文恭) | 405 | 20000 |
| 100 | 8.92 | 714 | 134 | 6690 (金兀术) | 580 | 40000 |
| 150 | 12.92 | 1034 | 194 | — | — | 90000 |
| 200 | 16.92 | 1354 | 254 | 12690 (循环) | 1100 | 180000 |

---

*以上为 Sprint 4 完整架构方案，提交 team-lead 审阅。*
