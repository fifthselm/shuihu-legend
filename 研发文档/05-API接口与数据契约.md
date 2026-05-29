# 05 API接口与数据契约

**优先级：** P0  
**目标：** 将GDD中的示例API补成前后端可对接的契约。

---

## 通用规则

Base URL：
- 测试：`https://test-api.shuihu.example.com`
- 生产：`https://api.shuihu.example.com`

请求头：

```http
Authorization: Bearer <token>
X-Client-Version: 1.5.6
X-Config-Version: v1.7.0
X-Device-Id: <deviceId>
X-Request-Id: <uuid>
```

通用响应：

```json
{
  "code": 0,
  "message": "ok",
  "serverTime": 1770000000000,
  "data": {}
}
```

错误码：

| code | 含义 |
|------|------|
| 0 | 成功 |
| 40001 | 参数错误 |
| 40101 | 未登录或token过期 |
| 40901 | 存档冲突 |
| 40902 | 重复领取 |
| 42901 | 请求过快 |
| 46001 | 配置版本过旧 |
| 47001 | 可疑数据，进入审核 |
| 50000 | 服务端错误 |

## 鉴权

- 游客登录返回临时token和guestId。
- 微信/手机号登录返回正式token和playerId。
- 充值、发帖、云同步必须使用正式token或已绑定游客token。

## 幂等

所有发奖、同步、支付、排行榜上传接口必须带 `opId` 或 `X-Request-Id`。服务端按玩家+opId去重。

## 核心接口

### 登录

`POST /api/auth/guest`

```json
{ "deviceId": "d_abc" }
```

`POST /api/auth/wechat`

```json
{ "code": "wx_login_code", "deviceId": "d_abc" }
```

### 云存档

`GET /api/save/latest`

返回云端存档摘要与快照。

`POST /api/save/sync`

```json
{
  "opId": "uuid",
  "saveVersion": 1024,
  "clientSaveTime": 1770000000000,
  "snapshot": {},
  "queue": [],
  "integrityHash": "sha256"
}
```

### 离线收益

`POST /api/reward/offline/verify`

```json
{
  "opId": "uuid",
  "offlineStart": 1770000000000,
  "offlineEnd": 1770003600000,
  "clientReward": {
    "silver": 72000,
    "exp": 1200
  },
  "incomeSnapshotHash": "sha256"
}
```

### 排行榜上传

`POST /api/leaderboard/submit`

```json
{
  "opId": "uuid",
  "leaderboardId": "stage_weekly",
  "score": 700000,
  "stageId": 160,
  "teamHash": "sha256",
  "battleSeed": "seed",
  "proof": {}
}
```

### 配置

`GET /api/config/manifest`

```json
{
  "clientVersion": "1.5.6",
  "currentConfigVersion": "v1.7.0",
  "minConfigVersion": "v1.7.0"
}
```

### 支付

`POST /api/pay/create`

```json
{
  "productId": "monthly_card",
  "channel": "wechat",
  "clientOrderId": "uuid"
}
```

`POST /api/pay/receipt/verify`

由服务端接收渠道回调，客户端只轮询订单状态，不自行发货。

## 分页规则

```json
{
  "page": 1,
  "pageSize": 20,
  "hasMore": true,
  "items": []
}
```

移动端默认 `pageSize=20`，最大不超过50。

## 防重复领取

所有奖励领取接口必须返回：

```json
{
  "rewardId": "daily_2026_05_21",
  "claimed": true,
  "rewards": []
}
```

重复请求返回 `40902` 或返回同一领取结果，不得重复发奖。
