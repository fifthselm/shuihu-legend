# 09 埋点与Playtest数据字典

**优先级：** P1  
**目标：** 把GDD里的体验指标落成可采集数据。

---

## 上报规则

- 离线缓存埋点，联网后批量上传。
- 每30秒或累计20条上报一次。
- 单条事件不超过2KB。
- 所有事件带：`playerId/deviceId/sessionId/clientVersion/configVersion/networkType/localTime`。

## 核心漏斗

| 阶段 | 事件 |
|------|------|
| 启动 | `app_start` |
| 进入游戏 | `enter_game` |
| 新手第1关 | `tutorial_stage_start`, `tutorial_stage_clear` |
| 首次AVG | `avg_choice_show`, `avg_choice_submit` |
| 首次离线领取 | `offline_reward_show`, `offline_reward_claim` |
| 第30关 | `stage_milestone_clear` |
| 宠物解锁 | `pet_unlock`, `pet_equip` |
| 羁绊链发现 | `bond_chain_discover` |
| 付费入口 | `shop_open`, `product_click`, `pay_start` |

## 事件定义

### 新手

`tutorial_step`

| 参数 | 说明 |
|------|------|
| stepId | step_001 |
| action | show/click/skip/complete |
| stageId | 当前关卡 |
| durationMs | 停留时长 |

### 关卡

`battle_result`

| 参数 | 说明 |
|------|------|
| stageId | 关卡ID |
| result | win/lose |
| roundCount | 回合数 |
| teamPower | 队伍战力 |
| enemyPower | 敌方战力 |
| retryCount | 重试次数 |

### 离线

`offline_reward_claim`

| 参数 | 说明 |
|------|------|
| offlineMinutes | 离线分钟 |
| cappedMinutes | 实际结算分钟 |
| silver | 银两 |
| exp | 经验 |
| reportExpanded | 是否展开小喽啰汇报 |

### 宠物

`pet_equip`

| 参数 | 说明 |
|------|------|
| petId | 宠物ID |
| quality | 品质 |
| heroId | 关联好汉 |
| resonanceCount | 当前共鸣数 |

### 羁绊链

`bond_chain_discover`

| 参数 | 说明 |
|------|------|
| bondId | 羁绊ID |
| source | story/team/fragment/council/hidden |
| heroA | 好汉A |
| heroB | 好汉B |
| pageStayMs | 发现弹窗停留 |

### 商业化

`product_click`

| 参数 | 说明 |
|------|------|
| productId | 商品ID |
| productType | monthly/pass/frame/title/naming |
| price | 价格 |
| source | shop/event/pvp/profile |

## Playtest看板指标

- 前3关完成率。
- 前30分钟留存。
- 主动选择率（江湖偶遇/AVG）。
- 离线汇报展开率。
- 宠物首次上阵率。
- 羁绊链发现弹窗停留时长。
- 90天仿真关键资源与实际资源偏差。
- 付费入口点击率。

## 验收

- 断网产生的埋点联网后可补传。
- 同一session事件顺序正确。
- 关键漏斗能还原玩家从启动到第10关的路径。
