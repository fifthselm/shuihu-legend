# 水浒好汉传 — 战斗系统整改·系统设计文档

> **架构师**: Bob（高见远）  
> **日期**: 2026-05-28  
> **版本**: V2.0.0  
> **基于**: PRD V2.0（审计报告第九章整改需求）

---

## Part A: 系统设计

### 1. 实现方案

#### 需求A：状态效果引擎

**核心挑战**：在现有回合制框架中无缝插入"行动前→行动中→行动后→回合结束"四个状态处理阶段，不破坏现有技能调用链。

**技术选型**：
- 新建独立模块 `statusEffects.js`，遵循"纯函数+不可变数据"模式
- 每个状态效果实现为一个 `{ apply, tick, expire, onBeforeAction, onAfterAction }` 处理器对象
- 在 `advanceRound` 中按以下阶段集成：
  - **阶段1·回合开始**：处理眩晕跳过、护盾衰减
  - **阶段2·行动选择**：角色目标选择（受嘲讽影响）
  - **阶段3·伤害计算**：护盾吸收、减益/增益修正
  - **阶段4·回合结束**：中毒扣血、buff/debuff回合递减、过期清理

**8种状态效果设计**：

| 效果 | 类型 | 阶段 | 数据模型 | 实现要点 |
|------|------|------|----------|----------|
| 眩晕(stun) | 控制 | 阶段1 | `{type, remaining, source}` | 跳过整个行动（含技能），到期自动清除 |
| 中毒(dot) | 持续伤害 | 阶段4 | `{type, remaining, dmgPct, source}` | 回合末扣 `maxHp * dmgPct`（3-5%） |
| 护盾(shield) | 防御 | 阶段3 | `{type, remaining, amount, source}` | 先于HP扣除，amount=施法者ATK×系数 |
| 嘲讽(taunt) | 控制 | 阶段2 | `{type, remaining, source}` | 强制 targets 锁定为 [source] |
| 狂暴(berserk) | 增益 | 阶段3 | `{type, remaining, atkBonus}` | 被动触发(HP<30%)，atk+=50% |
| 治疗(heal) | 即时 | 阶段1 | —（即时效果不入栈） | 回复 `maxHp * pct`，不可超过maxHp |
| 减益(debuff) | 减益 | 阶段3/4 | `{type, remaining, atkFlat, defFlat, spdFlat}` | 降低攻/防/速，到期恢复 |
| 增益(buff) | 增益 | 阶段3/4 | `{type, remaining, atkFlat, defFlat, spdFlat}` | 提升攻/防/速，到期恢复 |

#### 需求B：职业角色逻辑

**核心挑战**：将100+种碎片化role文本映射到4种标准战斗类型，并在battle.js中实现差异化行为但保持代码简洁。

**技术选型**：
- 新建 `roles.js` 模块，导出 `ROLE_BEHAVIORS` 映射表
- 通过 `classifyRole(roleText)` 函数实现文本→标准类型的分类
- 角色行为以策略函数注入 `advanceRound`

**4种标准角色**：

| 类型 | 标识 | 目标选择 | 特殊行为 | 实现函数 |
|------|------|----------|----------|----------|
| 突击 | `assault` | HP最低 | 击杀后30%概率额外行动 | `assaultOnKill(actor, combat)` |
| 护卫 | `guard` | HP最高 | 50%替HP最低队友承伤 | `guardProtect(actor, allies, damageToAlly)` |
| 号令 | `command` | HP最高 | 每3回合全队+10%全属性1回合 | `commandBuff(actor, allies, round)` |
| 法术 | `magic` | 防御最低 | 技能伤害+20% | `magicBonus(skillDmg)` |

**角色分类规则**（`classifyRole` 函数）：
- role含"输出/刺客/射手/弓手/突击/爆发/连击/武将/AOE" → 突击
- role含"坦克/护卫/防御/反伤/肉盾/护盾" → 护卫
- role含"辅助/控制/指挥/治疗/医/资源/阵法" → 号令
- role含"法术/法师/毒/火/水/雷/风" → 法术
- 无法匹配时默认 → 突击

#### 需求C：好汉专属技能

**核心挑战**：为108将添加结构化技能数据，首批6核心实现完整逻辑，其余102保留通用模板作为占位。

**技术选型**：
- `heroes.json` 中 `skills` 字段扩展为：
  ```json
  "skills": {
    "active": { "name", "type", "target", "value", "cooldown", "desc" },
    "passive": { "name", "type", "trigger", "value", "desc" }
  }
  ```
- `skills.js` 重构：优先读取 `hero.skills.active`，不存在时回退到 `SKILL_TABLE` 通用模板
- 新增 `useHeroSkill(hero, allies, enemies, turn)` 函数替代原 `useSkill`

**6核心好汉技能设计**：

| 好汉 | 主动技能 | type | target | value | CD | 被动技能 | type | trigger |
|------|----------|------|--------|-------|-----|----------|------|---------|
| 林冲 | 豹子头枪刺 | damage | single | 400 | 0(怒气制) | 忍辱负重 | berserk | on_low_hp |
| 鲁智深 | 金刚不坏 | shield | self | 200 | 3 | 铁骨铜皮 | buff | on_low_hp |
| 武松 | 景阳冈打虎 | damage | single | 150×3 | 3 | 行者之力 | berserk | passive |
| 宋江 | 及时雨 | heal | ally_all | 15 | 5 | 仁义之师 | buff | on_ally_death |
| 吴用 | 智取生辰纲 | stun | aoe(2随机) | 2回合 | 5 | 足智多谋 | buff | passive |
| 公孙胜 | 呼风唤雨 | debuff | aoe | 20%降攻防 | 4 | 道法自然 | heal | passive |

#### 需求D：防御公式修复

**改动点**：
- `defenseMult`：`0.3` → `0.55`（battle.js 第323行、第351行）
- 保留 `calcPenetration` 叠加逻辑，确保装备穿透仍然生效
- 新的 `defenseMult = 0.55 + calcPenetration(equipPenetration)`
- `crit`：`Math.random() < 0.15` → `Math.random() < ((actor.crit || 15) / 100)`
- `heroToUnit` 中新增 `crit` 字段从 `hero.crit` 读取，默认15

**效果对比**：
| 场景 | 旧公式(def*0.3) | 新公式(def*0.55) |
|------|-----------------|-------------------|
| 坦克(def=55) vs 脆皮(def=10) | 减伤差13.5 | 减伤差24.75 |
| 坦克减伤 | 16.5 | 30.25 |
| 脆皮减伤 | 3.0 | 5.5 |

差异扩大近2倍，坦克价值显著提升。

#### 需求E：combat.js同步更新

**改动策略**：combat.js需要支持新引擎的核心特性，但由于PvP是服务端纯计算（多对多模拟），仅实现：
1. 状态效果处理（眩晕跳过、中毒扣血、护盾吸收）
2. 角色目标选择逻辑
3. 新防御公式
4. 非英雄单位（默认角色=突击，默认暴击=15%）

不需要实现：好汉专属技能（PvP中技能由battle.js引擎处理，combat.js仅普攻模拟）。

---

### 2. 文件列表

```
src/
├── config/
│   ├── skillTypes.js          (NEW)     共享枚举与常量定义
│   └── heroes.json            (MODIFY)  108将角色标准化+技能数据化
├── systems/
│   ├── statusEffects.js       (NEW)     状态效果引擎
│   ├── roles.js               (NEW)     职业角色行为模块
│   ├── skills.js              (MODIFY)  技能系统重构
│   ├── battle.js              (MODIFY)  战斗引擎核心改造
│   ├── combat.js              (MODIFY)  PvP引擎同步升级
│   └── state.js               (MODIFY)  heroToUnit兼容调整
```

---

### 3. 数据结构与接口

```mermaid
classDiagram
    %% ---- 枚举定义 ----
    class SkillType {
        <<enumeration>>
        damage
        heal
        buff
        debuff
        shield
        taunt
        dot
        stun
    }
    class StatusEffectType {
        <<enumeration>>
        STUN
        DOT
        SHIELD
        TAUNT
        BERSERK
        HEAL
        DEBUFF
        BUFF
    }
    class RoleType {
        <<enumeration>>
        ASSAULT
        GUARD
        COMMAND
        MAGIC
    }
    class TargetType {
        <<enumeration>>
        single
        aoe
        ally_all
        self
        hp_lowest
        hp_highest
        def_lowest
    }
    class PassiveTrigger {
        <<enumeration>>
        on_kill
        on_hit
        on_low_hp
        on_ally_death
        passive
    }

    %% ---- 数据结构 ----
    class StatusEffect {
        +string type
        +int remaining
        +string source
        +number amount
        +number dmgPct
        +number atkFlat
        +number defFlat
        +number spdFlat
        +number atkBonus
        +apply(unit) void
        +tick(unit) void
        +expire(unit) void
    }

    class SkillData {
        +string name
        +SkillType type
        +TargetType target
        +number value
        +int cooldown
        +string desc
    }

    class PassiveData {
        +string name
        +SkillType type
        +PassiveTrigger trigger
        +number value
        +string desc
    }

    class HeroCombatData {
        +string id
        +string name
        +RoleType role
        +number maxHp
        +number hp
        +number atk
        +number def
        +number speed
        +int level
        +int crit
        +SkillData skillActive
        +PassiveData skillPassive
        +StatusEffect[] statusEffects
        +number _baseAtk
        +number _baseDef
        +number _baseSpeed
    }

    class BattleUnit {
        +string id
        +string name
        +string side
        +RoleType role
        +number maxHp
        +number hp
        +number atk
        +number def
        +number speed
        +int level
        +int crit
        +string equipped
        +StatusEffect[] statusEffects
        +number _baseAtk
        +number _baseDef
        +number _baseSpeed
        +boolean _skipAction
    }

    %% ---- 引擎模块 ----
    class StatusEffectsEngine {
        +applyStatus(unit, effect) BattleUnit
        +processPreAction(unit) BattleUnit
        +processPostAction(unit) BattleUnit
        +processRoundEnd(allUnits) BattleUnit[]
        +applyDamageShield(unit, damage) ~modifiedDamage, remainingShield~
        +isStunned(unit) boolean
        +getTauntSource(unit) string|null
        +createEffect(type, params) StatusEffect
    }

    class RoleBehavior {
        +RoleType type
        +selectTarget(actor, enemies) BattleUnit
        +onKill(actor, combat) boolean
        +onProtect(actor, ally, damage) ~redirected, reducedDamage~
        +onRoundTick(actor, allies, round) ~buffs~
        +calcDamageBonus(skillDmg) number
        +classifyRole(roleText) RoleType
    }

    class SkillSystem {
        +getHeroSkill(hero) SkillData
        +isSkillReady(hero, turn, lastTurn) boolean
        +useHeroSkill(hero, allies, enemies, turn) SkillResult
        +SKILL_TABLE~generic fallback~
    }

    class BattleEngine {
        +tickBattle(state) BattleResult
        -advanceRound(state) BattleResult
        -heroToUnit(hero, idx, state) BattleUnit
        -processStatusPhase(combat) void
        -processRoleActions(actor, combat) void
        -calculateDamage(actor, target, crit, variance, mult) number
        -checkBattleEnd(combat) boolean
    }

    class PvPEngine {
        +runTurnBasedBattle(allies, enemies, maxRounds) PvPResult
        -processStatusEffects(units) void
        -selectTarget(actor, enemies) BattleUnit
        -calculateDamage(actor, target) number
    }

    class HeroDataConfig {
        +heroes[] HeroEntry
        +getHeroById(id) HeroEntry
    }

    %% ---- 关系 ----
    BattleUnit "1" --> "*" StatusEffect : statusEffects
    HeroCombatData "1" --> "0..1" SkillData : skillActive
    HeroCombatData "1" --> "0..1" PassiveData : skillPassive
    BattleEngine --> StatusEffectsEngine : uses
    BattleEngine --> RoleBehavior : uses
    BattleEngine --> SkillSystem : uses
    PvPEngine --> StatusEffectsEngine : uses
    PvPEngine --> RoleBehavior : uses
    SkillSystem --> HeroDataConfig : reads
    BattleEngine ..> BattleUnit : creates/manages
    BattleEngine --> HeroDataConfig : reads
    RoleBehavior --> RoleType : defines
    StatusEffect --> StatusEffectType : typed by
    SkillData --> SkillType : typed by
    SkillData --> TargetType : typed by
    PassiveData --> PassiveTrigger : typed by
```

---

### 4. 程序调用流程

```mermaid
sequenceDiagram
    participant UI as UI层
    participant BE as BattleEngine<br/>(battle.js)
    participant SE as StatusEffects<br/>Engine
    participant RB as RoleBehavior<br/>(roles.js)
    participant SS as SkillSystem<br/>(skills.js)
    participant Cap as Cap<br/>(cap.js)

    UI->>BE: tickBattle(state)
    BE->>BE: 检查/初始化 _combat
    alt 首回合初始化
        BE->>BE: heroToUnit(hero)→BattleUnit
        Note over BE: 设置 _baseAtk/_baseDef/_baseSpeed<br/>crit = hero.crit || 15
        BE-->>UI: {phase:"fighting", logs, enemy}
    end

    BE->>BE: advanceRound(state)
    Note over BE: === 回合开始 ===

    loop 对每个存活单位(按speed降序)
        BE->>SE: processPreAction(actor)
        SE->>SE: 检查 stun → 设置 _skipAction
        SE->>SE: 检查 berserk(HP<30%) → atk+=50%
        SE->>SE: 检查 taunt → 修改targets

        alt actor被眩晕
            Note over BE: 跳过行动, 日志"眩晕中"
        else actor正常行动
            BE->>RB: selectTarget(actor, enemies)
            RB-->>BE: target (按角色规则选择)

            alt ally side & skill ready
                BE->>SS: isSkillReady(hero, round, lastTurn)
                SS-->>BE: true
                BE->>SS: useHeroSkill(hero, allies, enemies, round)
                SS->>SS: 读取 hero.skills.active / passive
                SS-->>BE: SkillResult {type, value, target, logs}

                alt type=damage
                    BE->>Cap: calcPenetration(equipPenetration)
                    Cap-->>BE: penetration value
                    BE->>RB: calcDamageBonus(skillDmg) [法术+20%]
                    BE->>BE: calcDamage(atk, def*0.55, crit, variance)
                    BE->>SE: applyDamageShield(target, damage)
                    SE-->>BE: {modifiedDamage, remainingShield}
                    BE->>BE: target.hp -= modifiedDamage
                else type=stun
                    BE->>SE: applyStatus(target, {type:STUN, remaining:2})
                else type=dot
                    BE->>SE: applyStatus(target, {type:DOT, remaining:3, dmgPct:4})
                else type=shield
                    BE->>SE: applyStatus(actor, {type:SHIELD, remaining:2, amount:atk*2})
                else type=heal
                    BE->>BE: allies[i].hp += maxHp * value/100
                else type=buff/debuff
                    BE->>SE: applyStatus(target, {type:BUFF, atkFlat:+20%, ...})
                end
            else 普通攻击
                BE->>BE: calcDamage(atk, def*0.55, crit from actor.crit)
                BE->>SE: applyDamageShield(target, damage)
                BE->>BE: target.hp -= modifiedDamage
            end

            alt 击杀
                BE->>RB: onKill(actor, combat) [突击30%额外行动]
                alt 触发额外行动
                    BE->>BE: 再次执行攻击流程
                end
                BE->>SE: 检查被动: on_kill触发
            end

            alt ally受击
                BE->>RB: onProtect(guard, ally, damage) [护卫50%承伤]
                alt 触发保护
                    BE->>BE: damage重定向到护卫
                end
            end
        end
    end

    Note over BE: === 回合结束 ===
    BE->>SE: processRoundEnd(allUnits)
    SE->>SE: DOT扣血 (maxHp * dmgPct)
    SE->>SE: buff/debuff remaining--
    SE->>SE: 过期效果恢复属性+清除
    SE->>SE: 护盾remaining--

    BE->>RB: onRoundTick(actor, allies, round) [号令每3回合buff]

    alt 敌人全灭
        BE->>BE: finishFight(state, true)
    else 我方全灭 或 回合耗尽
        BE->>BE: finishFight(state, false)
    end

    BE-->>UI: {phase, victory, logs, rewards, progress}
```

---

### 5. 待明确事项

1. **宋江"仁义之师"被动**：`on_ally_death` 触发"全队攻击+5%叠加5层"——需要确认"死亡"是指本场战斗内倒下还是永久阵亡。设计假设为**本场战斗内倒下**（battle scope）。

2. **林冲怒气机制**：当前skill CD=0（怒气驱动），需要新增 `_rage` 状态字段追踪怒气层数。设计假定怒气上限3层，受击+1层，满层可释放技能。

3. **combat.js 与 server/index.cjs 的关系**：server/index.cjs 第500行有内联PvP引擎副本。如果它直接使用了 `runTurnBasedBattle` import，则仅改combat.js即可；如果是独立内联副本，需要同步修改server/index.cjs。设计假定**仅改combat.js即可**，server侧通过import使用。

4. **102位非核心好汉的技能**：保留通用模板（当前SKILL_TABLE映射），但映射基于标准化后的role（4种），而非当前碎片化role文本。需确认此降级逻辑可接受。

5. **眩晕与嘲讽的互斥**：如果单位同时被眩晕和嘲讽，眩晕优先级更高（完全不行动）。设计采用此优先级。

---

## Part B: 任务分解

### 6. 所需依赖包

无新增依赖。所有改造基于纯JavaScript，使用项目现有的ES模块体系。

---

### 7. 任务列表

| 序号 | 任务名称 | 涉及文件 | 依赖 | 优先级 | 说明 |
|------|----------|----------|------|--------|------|
| T01 | 项目基础设施：共享枚举+状态效果引擎+角色行为模块 | `src/config/skillTypes.js`(NEW), `src/systems/statusEffects.js`(NEW), `src/systems/roles.js`(NEW) | 无 | P0 | 创建所有共享类型定义（StatusEffectType/RoleType/SkillType/TargetType/PassiveTrigger枚举）、8种状态效果处理器（apply/tick/expire/onBeforeAction）、4种角色行为策略（目标选择+特殊行为+classifyRole分类函数）。这是所有后续任务的前置依赖。 |
| T02 | 数据层：heroes.json角色标准化+技能数据化+skills.js重构+state.js兼容 | `src/config/heroes.json`(MODIFY), `src/systems/skills.js`(MODIFY), `src/systems/state.js`(MODIFY) | T01 | P0 | (1) heroes.json：将108将role文本通过classifyRole规则统一为4种标准类型，为所有好汉添加crit字段（默认15），为6位核心天罡添加结构化skillActive/skillPassive数据，其余102位保留SKILL_TABLE通用模板占位。(2) skills.js：重构getHeroSkill优先读取hero.skills.active结构化数据，新增useHeroSkill函数处理8种技能类型，保留SKILL_TABLE作为降级回退。(3) state.js：heroToUnit新增crit字段传递，确保BattleUnit包含crit属性。 |
| T03 | PvE战斗引擎改造：battle.js五大需求集成 | `src/systems/battle.js`(MODIFY) | T01, T02 | P0 | 核心改造advanceRound函数（第225-393行）：(1)回合开始阶段集成processPreAction（眩晕跳过/嘲讽目标重定向/狂暴被动检查）；(2)角色目标选择替换：用roles.selectTarget替代当前固定targets.reduce选HP最低；(3)defenseMult从0.3→0.55+calcPenetration；(4)暴击率改为actor.crit/100；(5)护卫protect逻辑（50%替HP最低队友承伤）；(6)突击onKill额外行动（30%概率）；(7)号令每3回合全队buff；(8)法术技能伤害+20%；(9)回合结束processRoundEnd（DOT扣血/buff递减/过期清理）。 |
| T04 | PvP引擎同步+集成验证：combat.js全面升级 | `src/systems/combat.js`(MODIFY) | T01, T02 | P1 | (1)升级runTurnBasedBattle：添加StatusEffectsEngine集成（眩晕跳过、DOT扣血），导入roles.js实现角色目标选择，defenseMult改为0.55，暴击率从unit.crit读取默认15；(2)与battle.js保持伤害公式一致；(3)确保server/index.cjs通过import正常使用更新后的引擎。此任务与T03可并行执行。 |

---

### 8. 共享知识

```javascript
// ===== 枚举值（src/config/skillTypes.js） =====

// 状态效果类型
const StatusEffectType = {
  STUN:    'stun',     // 眩晕：跳过行动
  DOT:     'dot',      // 中毒：回合末扣血
  SHIELD:  'shield',   // 护盾：吸收伤害
  TAUNT:   'taunt',    // 嘲讽：强制攻击来源
  BERSERK: 'berserk',  // 狂暴：低血量攻击提升
  HEAL:    'heal',     // 治疗：即时回血
  DEBUFF:  'debuff',   // 减益：降低属性
  BUFF:    'buff',     // 增益：提升属性
};

// 标准战斗角色
const RoleType = {
  ASSAULT: 'assault',  // 突击：HP最低目标，击杀额外行动
  GUARD:   'guard',    // 护卫：HP最高目标，保护低HP队友
  COMMAND: 'command',  // 号令：HP最高目标，每3回合全队buff
  MAGIC:   'magic',    // 法术：DEF最低目标，技能伤害+20%
};

// 技能类型
const SkillType = {
  DAMAGE: 'damage',
  HEAL:   'heal',
  BUFF:   'buff',
  DEBUFF: 'debuff',
  SHIELD: 'shield',
  TAUNT:  'taunt',
  DOT:    'dot',
  STUN:   'stun',
};

// 目标类型
const TargetType = {
  SINGLE:    'single',
  AOE:       'aoe',
  ALLY_ALL:  'ally_all',
  SELF:      'self',
};

// 被动触发条件
const PassiveTrigger = {
  ON_KILL:       'on_kill',
  ON_HIT:        'on_hit',
  ON_LOW_HP:     'on_low_hp',
  ON_ALLY_DEATH: 'on_ally_death',
  PASSIVE:       'passive',
};

// ===== 通用约定 =====

// 1. 所有状态效果遵循统一接口：
//    { type: StatusEffectType, remaining: int, source: string, ...params }
//    remaining 表示剩余回合数，0表示本回合结束时过期

// 2. 属性基线保存：
//    每个 BattleUnit 必须保存 _baseAtk, _baseDef, _baseSpeed
//    buff/debuff 到期时恢复至基线值

// 3. 伤害计算公式（统一）：
//    baseDmg = actor.atk * variance(0.8~1.2)
//    defenseMult = 0.55 + calcPenetration(equipPenetration)
//    finalDmg = max(1, floor((baseDmg - target.def * defenseMult) * critMult))
//    critMult = crit ? 1.8 : 1.0

// 4. 暴击率来源优先级：
//    hero.crit (heroes.json) > 默认15%

// 5. 状态效果优先级（行动前检查）：
//    stun > taunt > 正常行动

// 6. 护盾优先级：
//    护盾值先于HP扣除，同类型护盾不叠加（取最大值）

// 7. heroes.json skills字段新格式：
//    {
//      "active": { "name", "type": "damage|heal|buff|debuff|shield|taunt|dot|stun",
//                  "target": "single|aoe|ally_all|self",
//                  "value": number, "cooldown": int, "desc": "..." },
//      "passive": { "name", "type": "buff|berserk|heal",
//                   "trigger": "on_kill|on_hit|on_low_hp|on_ally_death|passive",
//                   "value": number, "desc": "..." }
//    }
```

---

### 9. 任务依赖图

```mermaid
graph TD
    T01["T01: 项目基础设施<br/>skillTypes.js + statusEffects.js + roles.js<br/>(P0)"] --> T02["T02: 数据层<br/>heroes.json + skills.js + state.js<br/>(P0)"]
    T01 --> T03["T03: PvE战斗引擎<br/>battle.js 五大改造<br/>(P0)"]
    T01 --> T04["T04: PvP引擎同步<br/>combat.js 全面升级<br/>(P1)"]
    T02 --> T03
    T02 --> T04
```

**说明**：T03和T04均依赖T01+T02，但彼此独立，可并行开发。
