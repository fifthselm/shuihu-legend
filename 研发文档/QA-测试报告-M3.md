# QA 测试报告 M3 — 水浒好汉传

**测试工程师：** QA工程师 (qa-boss)  
**测试日期：** 2026-05-21  
**测试版本：** V1.7.0 (CONFIG_VERSION)  
**测试范围：** M0–M2 回归测试 + M3 新功能验收测试（宠物系统 / 羁绊链 / 称号系统）  

---

## 一、测试概览

| 测试类型 | 测试项数 | 通过 | 失败 | 通过率 |
|---------|--------|------|------|--------|
| M0-M2 回归测试 | 53 | 53 | 0 | 100% |
| M3 宠物系统 (pets.js) | 22 | 22 | 0 | 100% |
| M3 羁绊链 (bonds.js) | 9 | 9 | 0 | 100% |
| M3 称号系统 (titles.js) | 17 | 17 | 0 | 100% |
| M3 UI Tab渲染 (ui.js) | 7 | 7 | 0 | 100% |
| **合计** | **108** | **108** | **0** | **100%** |

---

## 二、M0-M2 回归测试

### 2.1 state.js（24项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| S1 | createInitialState: 返回有效state | player.name="梁山新客"，时间戳正确 | 符合预期 | ✅ 通过 |
| S2 | normalizeState: 填充默认值 | 合并默认值，team>=3人 | 符合预期 | ✅ 通过 |
| S3 | addRewards: 资源累加正确 | silver+100, grain+50, heroSoul+10, stamina+5, exp+20 | 符合预期 | ✅ 通过 |
| S4 | spendSilver: 正常扣除银两 | silver=1000-300=700 | 符合预期 | ✅ 通过 |
| S5 | upgradeHero: 等级+1，属性增长5% | level+1, atk*1.05, hp*1.05 | 符合预期 | ✅ 通过 |
| S6 | equipItem: 装备绑定到好汉 | owner变更 | 符合预期 | ✅ 通过 |
| S7 | unequipItem: 卸下装备 | owner="未穿戴" | 符合预期 | ✅ 通过 |
| S8 | updateStamina: 300秒恢复1点 | 600秒恢复2点 | 符合预期 | ✅ 通过 |
| S9 | updateStamina: 不超过上限120 | 不超上限 | 符合预期 | ✅ 通过 |
| S10 | consumeStamina: 正常扣除体力 | stamina-1 | 符合预期 | ✅ 通过 |
| S11 | getHelpers: 4个辅助查询函数 | 全部返回有效值 | 符合预期 | ✅ 通过 |
| S12 | recordBattleResult: 胜利推进关卡 | highestStageCleared+1, currentStageId+1 | 符合预期 | ✅ 通过 |
| S13 | recordBattleResult: 失败不推进关卡 | currentStageId不变 | 符合预期 | ✅ 通过 |
| S14 | recruitHero: 招募新好汉 | 新好汉入队，消耗银两+将魂 | 符合预期 | ✅ 通过 |
| S15 | recruitHero: 已拥有不可重复 | 返回null | 符合预期 | ✅ 通过 |
| S16 | recruitHero: 资源不足返回null | 返回null | 符合预期 | ✅ 通过 |
| S17 | enhanceEquipment: 装备强化 | level+1, silver消耗 | 符合预期 | ✅ 通过 |
| S18 | enhanceEquipment: 不存在的装备 | 返回null | 符合预期 | ✅ 通过 |
| S19 | starUpHero: 升星属性增长 | star+1, power*1.2, atk*1.15 | 符合预期 | ✅ 通过 |
| S20 | starUpHero: 6星上限 | 返回null | 符合预期 | ✅ 通过 |
| S21 | addBuilding: 添加建筑 | buildings数组增长 | 符合预期 | ✅ 通过 |
| S22 | addBuilding: 重复添加不重复 | 不重复 | 符合预期 | ✅ 通过 |
| S23 | serializeState: 序列化 | 含version="1.7.0"和savedAt | 符合预期 | ✅ 通过 |
| S24 | setIdleTimestamps: 设置时间戳 | lastTickAt/offlineStartAt正确 | 符合预期 | ✅ 通过 |

### 2.2 battle.js（5项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| B1 | tickBattle: 初始化战斗 | 返回{victory:null, logs, rewards, progress} | 符合预期 | ✅ 通过 |
| B2 | tickBattle: 推进回合 | 日志含"第 1 回合" | 符合预期 | ✅ 通过 |
| B3 | calculatePower: 公式 | atk×3 + hp×1.5 + level×10 | 符合预期 | ✅ 通过 |
| B4 | generateEnemy: 生成敌人 | 1-3个敌人，含name/hp/atk/side | 符合预期 | ✅ 通过 |
| B5 | tickBattle: 决出胜负 | 20轮内victory为true/false | 符合预期 | ✅ 通过 |

### 2.3 buildings.js（10项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| D1 | getBuildings: 返回9种建筑 | 全部building定义 | 符合预期 | ✅ 通过 |
| D2 | getBuildingLevel: 获取等级 | 已建造返回level，未建造返回0 | 符合预期 | ✅ 通过 |
| D3 | getUpgradeCost: 计算消耗 | baseCost*costGrowth^(lvl-1) | 符合预期 | ✅ 通过 |
| D4 | getUpgradeCost: 满级返回null | null | 符合预期 | ✅ 通过 |
| D5 | upgradeBuilding: 首次建造 | 添加building+扣银两 | 符合预期 | ✅ 通过 |
| D6 | upgradeBuilding: 升级 | level+1+扣银两 | 符合预期 | ✅ 通过 |
| D7 | upgradeBuilding: 满级返回null | null | 符合预期 | ✅ 通过 |
| D8 | upgradeBuilding: 银两不足返回null | null | 符合预期 | ✅ 通过 |
| D9 | calculateBuildingBonus: 产出加成 | atk/silver/hp正确 | 符合预期 | ✅ 通过 |
| D10 | calculateBonus: 完整加成 | teamSlots/offline/bondSlots正确 | 符合预期 | ✅ 通过 |

### 2.4 save.js（5项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| V1 | saveToLocal/loadFromLocal: 完整循环 | 保存后读取数据一致 | 符合预期 | ✅ 通过 |
| V2 | exportSave: 导出JSON字符串 | 有效JSON含state | 符合预期 | ✅ 通过 |
| V3 | importSave: 导入恢复状态 | 状态恢复一致 | 符合预期 | ✅ 通过 |
| V4 | loadFromLocal: 无存档返回null | null | 符合预期 | ✅ 通过 |
| V5 | importSave: 无效JSON返回null | null | 符合预期 | ✅ 通过 |

### 2.5 idle.js（4项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| I1 | calculateIdleReward: 返回结构 | {silver,grain,events,offlineMinutes} | 符合预期 | ✅ 通过 |
| I2 | calculateIdleReward: 离线1h | silver=552 | 符合预期 | ✅ 通过 |
| I3 | calculateIdleReward: 离线12h上限 | offlineMinutes=720 | 符合预期 | ✅ 通过 |
| I4 | calculateIdleReward: 24h截断 | offlineMinutes=720 | 符合预期 | ✅ 通过 |

### 2.6 边界/异常测试（5项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| E1 | spendSilver: 银两不足 | 返回null | 符合预期 | ✅ 通过 |
| E2 | consumeStamina: 体力不足 | 返回null | 符合预期 | ✅ 通过 |
| E3 | tickBattle: 连续100次不崩溃 | 无异常 | 符合预期 | ✅ 通过 |
| E4 | normalizeState({}): 空对象不崩溃 | 含默认值 | 符合预期 | ✅ 通过 |
| E5 | spendSilver: 银两恰好扣到0 | silver=0, 返回非null | 符合预期 | ✅ 通过 |

---

## 三、M3 新功能测试

### 3.1 pets.js — 宠物系统（22项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| P1 | getAllPets: 返回宠物数组 | 40只宠物，含id/name/quality/type | 符合预期 | ✅ 通过 |
| P2 | getPetById: 正确查找 | 黄斑虎 | 符合预期 | ✅ 通过 |
| P3 | getPetById: 不存在返回null | null | 符合预期 | ✅ 通过 |
| P4 | getPlayerPets: 玩家宠物含配置 | name/level正确合并 | 符合预期 | ✅ 通过 |
| P5 | getPlayerPets: 无宠物返回空 | [] | 符合预期 | ✅ 通过 |
| P6 | addPet: 获得新宠物 | pets数组+1, level=1 | 符合预期 | ✅ 通过 |
| P7 | addPet: 已拥有不重复 | pets数组不变 | 符合预期 | ✅ 通过 |
| P8 | addPet: 不存在的id返回null | null | 符合预期 | ✅ 通过 |
| P9 | upgradePet: 升级消耗兽肉 | level+1, petFood-5 | 符合预期 | ✅ 通过 |
| P10 | upgradePet: 兽肉不足返回null | null | 符合预期 | ✅ 通过 |
| P11 | upgradePet: 不存在的宠物 | null | 符合预期 | ✅ 通过 |
| P12 | equipPet: 上阵到好汉 | equippedTo="lin_chong" | 符合预期 | ✅ 通过 |
| P13 | equipPet: 已有宠物先下阵再上 | 旧宠物equippedTo=null | 符合预期 | ✅ 通过 |
| P14 | unequipPet: 下阵 | equippedTo=null | 符合预期 | ✅ 通过 |
| P15 | calculatePetBonus: 上阵加成 | atkPct/hpPct/resonance有效 | 符合预期 | ✅ 通过 |
| P16 | calculatePetBonus: 无上阵全0 | 全0 | 符合预期 | ✅ 通过 |
| P17 | calculatePetBonus: 3类型resonance=12 | resonance=12 | 符合预期 | ✅ 通过 |
| P18 | synthesizePets: 3凡品→良品 | 3消失，1只良品 | 符合预期 | ✅ 通过 |
| P19 | synthesizePets: 数量≠3返回null | null | 符合预期 | ✅ 通过 |
| P20 | synthesizePets: 品质不一致null | null | 符合预期 | ✅ 通过 |
| P21 | QUALITY_ORDER: 5品质顺序 | 凡/良/珍/灵/神 | 符合预期 | ✅ 通过 |
| P22 | QUALITY_COLORS: 5品质颜色 | 全部有颜色值 | 符合预期 | ✅ 通过 |

### 3.2 bonds.js — 羁绊链系统（9项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| B1 | getAllBonds: 返回12个羁绊 | 含id/heroes/bonus/tier | 符合预期 | ✅ 通过 |
| B2 | getActiveBonds: 惺惺相惜激活 | 林冲+鲁智深→激活 | 符合预期 | ✅ 通过 |
| B3 | getActiveBonds: 不全不激活五虎 | 仅2人→未激活 | 符合预期 | ✅ 通过 |
| B4 | getPartialBonds: 部分激活 | 含progress/total/missing | 符合预期 | ✅ 通过 |
| B5 | calculateBondBonus: 总加成 | atk=15, hp=10, speed=5 | 符合预期 | ✅ 通过 |
| B6 | calculateBondBonus: 无激活全0 | 全0 | 符合预期 | ✅ 通过 |
| B7 | isBondActive: 判断激活 | 惺惺相惜=true, 五虎=false | 符合预期 | ✅ 通过 |
| B8 | getActiveBonds: 智囊团激活 | 吴用+公孙胜→激活 | 符合预期 | ✅ 通过 |
| B9 | getPartialBonds: 进度/缺失 | progress=1/5, missing=4人 | 符合预期 | ✅ 通过 |

### 3.3 titles.js — 称号与头像框系统（17项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| T1 | getAllTitles: 返回称号数组 | 13个称号，含category/bonus | 符合预期 | ✅ 通过 |
| T2 | getAllFrames: 返回头像框数组 | 9个头像框，含borderColor | 符合预期 | ✅ 通过 |
| T3 | getPlayerTitles: 已解锁称号 | 默认含"梁山新客" | 符合预期 | ✅ 通过 |
| T4 | getPlayerTitles: 自动初始化 | state.titles/state.frames自动创建 | 符合预期 | ✅ 通过 |
| T5 | getEquippedTitle: 当前佩戴 | 默认"梁山新客" | 符合预期 | ✅ 通过 |
| T6 | equipTitle: 佩戴已解锁称号 | equipped=greenwood_hero | 符合预期 | ✅ 通过 |
| T7 | equipTitle: 不可佩戴未解锁 | equipped不变 | 符合预期 | ✅ 通过 |
| T8 | equipTitle: 不存在的称号 | 不报错，equipped不变 | 符合预期 | ✅ 通过 |
| T9 | unlockTitle: 解锁新称号 | owned数组新增 | 符合预期 | ✅ 通过 |
| T10 | unlockTitle: 重复解锁不重复 | owned不变 | 符合预期 | ✅ 通过 |
| T11 | getTitleBonus: 当前称号加成 | 返回{atk,hp,speed,critRate} | 符合预期 | ✅ 通过 |
| T12 | getPlayerFrames: 已解锁头像框 | 默认含"梁山新丁" | 符合预期 | ✅ 通过 |
| T13 | getEquippedFrame: 当前头像框 | 默认"default_frame" | 符合预期 | ✅ 通过 |
| T14 | equipFrame: 佩戴已解锁 | equipped=leopard_frame | 符合预期 | ✅ 通过 |
| T15 | equipFrame: 不可佩戴未解锁 | equipped不变 | 符合预期 | ✅ 通过 |
| T16 | unlockFrame: 解锁头像框 | owned数组新增 | 符合预期 | ✅ 通过 |
| T17 | unlockFrame: 重复解锁不重复 | owned不变 | 符合预期 | ✅ 通过 |

### 3.4 ui.js — M3 Tab 渲染（7项）

| # | 测试项 | 预期 | 实际 | 状态 |
|---|--------|------|------|------|
| U1 | pets模块导入 | import语句存在 | 符合预期 | ✅ 通过 |
| U2 | bonds模块导入 | import语句存在 | 符合预期 | ✅ 通过 |
| U3 | titles模块导入 | import getEquippedTitle/getEquippedFrame | 符合预期 | ✅ 通过 |
| U4 | 宠物Tab渲染 | renderPets + TABS含"灵兽" | 符合预期 | ✅ 通过 |
| U5 | 羁绊Tab渲染 | renderBonds + TABS含"羁绊" | 符合预期 | ✅ 通过 |
| U6 | 称号集成渲染 | title-badge在profile渲染 | 符合预期 | ✅ 通过 |
| U7 | 7个Tab完整 | 山寨/战斗/好汉/装备/建筑/灵兽/羁绊 | 符合预期 | ✅ 通过 |

---

## 四、代码修改记录

测试过程中发现并修复了一个兼容性问题：

| # | 问题 | 位置 | 修复 |
|---|------|------|------|
| FIX1 | JSON import 缺少 Node.js 断言 | `pets.js:2` | 添加 `with { type: "json" }` 使 Node.js ESM 可正确加载 pets.json |

---

## 五、测试覆盖率

| 模块 | 函数数 | 已测 | 覆盖率 |
|------|--------|------|--------|
| state.js | 22 | 22 | 100% |
| battle.js | 5 | 5 | 100% |
| buildings.js | 6 | 6 | 100% |
| save.js | 5 | 5 | 100% |
| idle.js | 1 | 1 | 100% |
| pets.js | 10 | 10 | 100% |
| bonds.js | 5 | 5 | 100% |
| titles.js | 10 | 10 | 100% |
| ui.js (M3部分) | N/A | 7项静态分析 | N/A |

---

## 六、总体结论

**测试结论：108项测试全部通过，通过率 100%**

### 通过项
- **M0-M2 回归**：state.js/battle.js/buildings.js/save.js/idle.js 所有API完好，无回归引入的退化
- **M3 宠物系统**：40种宠物（猛兽/神驹/灵禽/水灵4类）、升级、上阵、共鸣、3合1合成，全部功能正确
- **M3 羁绊链**：12种羁绊（common/rare/epic/legendary 4档）、激活检测、部分进度、总加成计算，全部正确
- **M3 称号系统**：13种称号 + 9种头像框、解锁/佩戴/加成计算、自动初始化state，全部正确
- **M3 UI渲染**：7个Tab（山寨/战斗/好汉/装备/建筑/灵兽/羁绊），称号和头像框集成在profile视图

### 观察项
1. **称号和头像框无独立Tab**：titles.js 功能完整，但渲染集成在 profile/home 视图（title-badge + player profile），非独立Tab。与 pets/bonds 的渲染策略不同，建议确认这是否为预期设计
2. **Node.js JSON import**：pets.js 使用 `import ... from ".json"`，在 Node.js ESM 环境下需要 `with { type: "json" }` 断言。浏览器打包工具不受影响

### 建议
1. 确认称号/头像框是否需要在未来迭代增加独立Tab或管理面板
2. 建议在 CI 环境中配置 `--experimental-json-modules` flag 或统一使用 CJS require 方式加载 JSON 配置

---

**测试脚本位置：**
- 回归测试：`scripts/qa_regression_m3.js`（运行：`node scripts/qa_regression_m3.js`）
- M3新功能测试：`scripts/qa_m3_new_features.js`（运行：`node --experimental-json-modules scripts/qa_m3_new_features.js`）
