const express = require("express");
const cors = require("cors");
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require("fs");
const { join } = require("path");

const PORT = Number(process.env.PORT || 8787);
const manifest = JSON.parse(readFileSync(join(__dirname, "manifest.json"), "utf8"));
const DATA_DIR = join(__dirname, "data");

const app = express();

// --- 中间件 ---
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(join(__dirname, "..")));

// --- 持久化工具 ---
function ensureDataDir() { if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true }); }
function loadJSON(filename) {
  try { return JSON.parse(readFileSync(join(DATA_DIR, filename), "utf8")); }
  catch { return null; }
}
function saveJSON(filename, data) {
  try { ensureDataDir(); writeFileSync(join(DATA_DIR, filename), JSON.stringify(data, null, 2), "utf8"); return true; }
  catch (e) { console.error("[persist] save error:", e.message); return false; }
}

// --- 数据存储（内存 + 文件持久化） ---
const players = new Map();       // playerId → player
const idempotency = new Map();   // playerId:opId → cached result
const leaderboards = new Map();  // leaderboardId → entry[]
let saves = new Map();           // deviceId → save data
let worldMessages = [];          // 聊天世界消息
let guildMessages = new Map();   // guildName → msg[]
let worldBossState = { hp:0, maxHp:0, bossId:"", damage:{}, session:0 };
let guilds = new Map();         // guildName → guild data
let friendsMap = new Map();      // deviceId → friend list
let playerProfiles = new Map();  // deviceId → profile
let friendGifts = new Map();     // 赠送记录
let mailStore = new Map();       // deviceId → mail[]
const saveHistory = new Map();   // deviceId → save history

// 启动时加载持久化数据
function loadPersisted() {
  ensureDataDir();
  const d = loadJSON("saves.json");
  if (d) saves = new Map(Object.entries(d));
  else console.error("[persist] Failed to load saves.json, starting fresh");
  const w = loadJSON("worldMessages.json");
  if (w) worldMessages = w;
  else console.error("[persist] Failed to load worldMessages.json, starting fresh");
  const g = loadJSON("guildMessages.json");
  if (g) guildMessages = new Map(Object.entries(g));
  else console.error("[persist] Failed to load guildMessages.json, starting fresh");
  const b = loadJSON("worldBoss.json");
  if (b) worldBossState = b;
  else console.error("[persist] Failed to load worldBoss.json, starting fresh");
  const gu = loadJSON("guilds.json");
  if (gu) guilds = new Map(Object.entries(gu));
  else console.error("[persist] Failed to load guilds.json, starting fresh");
  const fr = loadJSON("friends.json");
  if (fr) friendsMap = new Map(Object.entries(fr));
  else console.error("[persist] Failed to load friends.json, starting fresh");
  const pp = loadJSON("playerProfiles.json");
  if (pp) playerProfiles = new Map(Object.entries(pp));
  else console.error("[persist] Failed to load playerProfiles.json, starting fresh");
  const fg = loadJSON("friendGifts.json");
  if (fg) friendGifts = new Map(Object.entries(fg));
  else console.error("[persist] Failed to load friendGifts.json, starting fresh");
  const ml = loadJSON("mailStore.json");
  if (ml) mailStore = new Map(Object.entries(ml));
  else console.error("[persist] Failed to load mailStore.json, starting fresh");
  const sh = loadJSON("saveHistory.json");
  if (sh) { const m = new Map(Object.entries(sh)); m.forEach((v,k) => saveHistory.set(k,v)); }
  else console.error("[persist] Failed to load saveHistory.json, starting fresh");
  console.log("[persist] Data loaded from", DATA_DIR);
}

function persistAll() {
  const snapshot = {
    saves: new Map(saves),
    worldMessages: [...worldMessages],
    guildMessages: new Map(guildMessages),
    worldBossState: { ...worldBossState, damage: { ...worldBossState.damage } },
    guilds: new Map(guilds),
    friendsMap: new Map(friendsMap),
    playerProfiles: new Map(playerProfiles),
    friendGifts: new Map(friendGifts),
    mailStore: new Map(mailStore),
    saveHistory: new Map(saveHistory),
  };
  saveJSON("saves.json", Object.fromEntries(snapshot.saves));
  saveJSON("worldMessages.json", snapshot.worldMessages);
  saveJSON("guildMessages.json", Object.fromEntries(snapshot.guildMessages));
  saveJSON("worldBoss.json", snapshot.worldBossState);
  saveJSON("guilds.json", Object.fromEntries(snapshot.guilds));
  saveJSON("friends.json", Object.fromEntries(snapshot.friendsMap));
  saveJSON("playerProfiles.json", Object.fromEntries(snapshot.playerProfiles));
  saveJSON("friendGifts.json", Object.fromEntries(snapshot.friendGifts));
  saveJSON("mailStore.json", Object.fromEntries(snapshot.mailStore));
  saveJSON("saveHistory.json", Object.fromEntries(snapshot.saveHistory));
  saveJSON("guildWar.json", { seasons: guildWarSeasons, global: guildWarData });
}

// 定期清理：idempotency entries（超过1小时），inactive players（超过24小时）
setInterval(() => {
  const cutoff1h = now() - 60 * 60 * 1000;
  for (const [key, val] of idempotency) {
    if (val && val.timestamp && val.timestamp < cutoff1h) idempotency.delete(key);
  }

  const cutoff24h = now() - 24 * 60 * 60 * 1000;
  for (const [id, p] of players) {
    if (p.lastSeen && p.lastSeen < cutoff24h) players.delete(id);
  }
}, 30 * 60 * 1000); // 每30分钟清理一次

// 每5分钟自动保存
setInterval(() => { persistAll(); console.log("[persist] Auto-saved"); }, 5 * 60 * 1000);

// 进程退出时保存
process.on("SIGINT", () => { persistAll(); process.exit(0); });
process.on("SIGTERM", () => { persistAll(); process.exit(0); });

loadPersisted();

// --- 工具函数 ---

function now() {
  return Date.now();
}

function createId(prefix) {
  return `${prefix}_${now()}_${Math.random().toString(16).slice(2)}`;
}

function getToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function getPlayer(req) {
  const token = getToken(req);
  for (const player of players.values()) {
    if (player.token === token) return player;
  }
  return null;
}

function rememberOp(playerId, opId, value) {
  if (!opId) return null;
  const key = `${playerId}:${opId}`;
  if (idempotency.has(key)) {
    return idempotency.get(key);
  }
  idempotency.set(key, value);
  return null;
}

function latestSnapshot(player) {
  return player.snapshots[player.snapshots.length - 1] || null;
}

function acceptSave(player, body) {
  const latest = latestSnapshot(player);
  const incomingVersion = Number(body.saveVersion || 0);
  const serverSaveVersion = Math.max(player.serverSaveVersion + 1, incomingVersion);
  const conflict = latest && incomingVersion + 100 < latest.saveVersion;

  if (conflict) {
    return {
      accepted: false,
      serverSaveVersion: latest.saveVersion,
      conflict: {
        reason: "client_save_too_old",
        serverSummary: latest.summary,
      },
      nextSyncAfter: 30000,
    };
  }

  const snapshot = {
    saveVersion: serverSaveVersion,
    clientSaveTime: body.clientSaveTime || now(),
    serverSaveTime: now(),
    integrityHash: body.integrityHash || body.snapshot?.integrityHash || "",
    snapshot: body.snapshot || {},
    queue: Array.isArray(body.queue) ? body.queue : [],
    summary: {
      level: body.snapshot?.operationSummary?.level || body.snapshot?.playerSnapshot?.profile?.level || 1,
      stageId: body.snapshot?.operationSummary?.latestStageId || body.snapshot?.playerSnapshot?.profile?.stageId || "stage_001",
      power: body.snapshot?.operationSummary?.power || body.snapshot?.playerSnapshot?.profile?.power || 0,
    },
  };

  player.serverSaveVersion = serverSaveVersion;
  player.snapshots.push(snapshot);
  player.snapshots = player.snapshots.slice(-3);

  return {
    accepted: true,
    serverSaveVersion,
    conflict: null,
    nextSyncAfter: 300000,
  };
}

function submitLeaderboard(player, body) {
  const score = Number(body.score);
  if (!body.leaderboardId || !Number.isFinite(score)) {
    return { code: 40001, message: "invalid leaderboard payload" };
  }

  if (score < 0 || score > 100000000) {
    return {
      code: 47001,
      message: "suspicious score queued for review",
      data: { accepted: false, review: true },
    };
  }

  const board = leaderboards.get(body.leaderboardId) || [];
  const entry = {
    playerId: player.playerId,
    score,
    stageId: body.stageId,
    teamHash: body.teamHash,
    battleSeed: body.battleSeed,
    proof: body.proof || {},
    submittedAt: now(),
  };

  const next = board
    .filter((item) => item.playerId !== player.playerId)
    .concat(entry)
    .sort((a, b) => b.score - a.score)
    .slice(0, 100);

  leaderboards.set(body.leaderboardId, next);

  return {
    code: 0,
    message: "ok",
    data: {
      accepted: true,
      leaderboardId: body.leaderboardId,
      rank: next.findIndex((item) => item.playerId === player.playerId) + 1,
      top: next.slice(0, 20),
    },
  };
}

// --- 通用响应 ---

function respond(res, status, code, message, data = {}) {
  res.status(status).json({
    code,
    message,
    serverTime: now(),
    data,
  });
}

// ======================== 路由 ========================

// 健康检查
app.get("/api/health", (_req, res) => {
  respond(res, 200, 0, "ok", { service: "shuihu-mvp-api", version: manifest.clientVersion || "1.5.6" });
});

// 兼容旧路径
app.get("/health", (_req, res) => {
  respond(res, 200, 0, "ok", { service: "shuihu-mvp-api", version: manifest.clientVersion || "1.5.6" });
});

// 配置清单
app.get("/api/config/manifest", (_req, res) => {
  respond(res, 200, 0, "ok", manifest);
});

// 游客登录
app.post("/api/auth/guest", (req, res) => {
  try {
    const body = req.body || {};
    const deviceId = body.deviceId || req.headers["x-device-id"] || createId("d");
    const guestId = createId("guest");
    const token = createId("token");
    const player = {
      playerId: guestId,
      guestId,
      deviceId,
      token,
      serverSaveVersion: 0,
      snapshots: [],
    };
    players.set(player.playerId, player);
    respond(res, 200, 0, "ok", {
      token,
      guestId,
      playerId: player.playerId,
      bindRequired: false,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 获取最新存档（需认证）
app.get("/api/save/latest", (req, res) => {
  try {
    const player = getPlayer(req);
    if (!player) {
      respond(res, 401, 40101, "unauthorized");
      return;
    }
    respond(res, 200, 0, "ok", {
      playerId: player.playerId,
      serverSaveVersion: player.serverSaveVersion,
      latest: latestSnapshot(player),
      historyCount: player.snapshots.length,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 存档同步（需认证）
app.post("/api/save/sync", (req, res) => {
  try {
    const player = getPlayer(req);
    if (!player) {
      respond(res, 401, 40101, "unauthorized");
      return;
    }

    const body = req.body || {};
    const result = acceptSave(player, body);
    const duplicate = rememberOp(player.playerId, body.opId || req.headers["x-request-id"], result);
    const data = duplicate || result;

    if (data.accepted) {
      respond(res, 200, 0, "ok", data);
    } else {
      respond(res, 409, 40901, "save conflict", data);
    }
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 排行榜提交（需认证）
app.post("/api/leaderboard/submit", (req, res) => {
  try {
    const player = getPlayer(req);
    if (!player) {
      respond(res, 401, 40101, "unauthorized");
      return;
    }

    const body = req.body || {};
    const duplicate = rememberOp(player.playerId, body.opId || req.headers["x-request-id"], null);
    if (duplicate) {
      respond(res, 200, 0, "ok", duplicate);
      return;
    }

    const result = submitLeaderboard(player, body);
    const status = result.code === 0 ? 200 : 400;
    respond(res, status, result.code, result.message, result.data);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 新增 MVP 路由 ========================

// 存档历史存储（已在顶部初始化 + 持久化）

// 简单存档上传（无需认证，用 deviceId 标识）
app.post("/api/save", (req, res) => {
  try {
    const body = req.body || {};
    const deviceId = body.deviceId || req.headers["x-device-id"] || "default";
    const saveData = {
      state: body.state || null,
      timestamp: body.timestamp || now(),
      version: body.version || 1,
      serverTime: now(),
      playerName: body.playerName || "",
      saveSize: body.saveSize || 0,
    };
    saves.set(deviceId, saveData);
    // 存档历史
    if (!saveHistory.has(deviceId)) saveHistory.set(deviceId, []);
    saveHistory.get(deviceId).unshift(saveData);
    if (saveHistory.get(deviceId).length > 20) saveHistory.get(deviceId).length = 20;
    respond(res, 200, 0, "ok", saveData);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 存档历史查询
app.get("/api/save/history", (req, res) => {
  const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
  const history = (saveHistory.get(deviceId) || []).map(h => ({
    serverTime: h.serverTime,
    timestamp: h.timestamp,
    playerName: h.playerName,
    saveSize: h.saveSize,
  }));
  respond(res, 200, 0, "ok", { history });
});

// 简单存档下载（无需认证）
app.get("/api/save", (req, res) => {
  try {
    const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
    const saveData = saves.get(deviceId);
    if (!saveData) {
      respond(res, 404, 40401, "no save found", null);
      return;
    }
    respond(res, 200, 0, "ok", saveData);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 获取排行榜 Top 50
app.get("/api/leaderboard", (req, res) => {
  try {
    const leaderboardId = req.query.leaderboardId || "default";
    const board = leaderboards.get(leaderboardId) || [];
    const top50 = board.slice(0, 50);
    respond(res, 200, 0, "ok", {
      leaderboardId,
      total: board.length,
      rankings: top50,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/rumors — 江湖传闻板
app.get("/api/rumors", (_req, res) => {
  try {
    const rumorPool = [
      "梁山泊近日来了一位云游道士，自称能卜算吉凶，寨中好汉纷纷前去问卦。",
      "祝家庄正在招兵买马，据说已聚集三千庄客，日夜操练枪棒阵法。",
      "东京城内风传：高太尉欲调遣禁军围剿梁山，朝中已有大臣联名上书。",
      "阳谷县的猎户说，景阳冈上又有猛虎出没，县令悬赏百两求勇士除害。",
      "沧州牢城营走脱了一名配军，传闻此人武艺高强，曾一棍打翻十八名解差。",
      "浔阳江头，有商船遇劫，劫匪自称混江龙手下，水性极佳，来去无踪。",
      "蓟州城二仙山下，有道人炼丹，据说丹成之日紫气冲天，引得四方豪杰围观。",
      "大名府梁中书为岳父蔡太师筹备生辰纲，金银珠宝装了十辆太平车，不日启程。",
      "沂水县百丈村近日出了一条好汉，臂力过人，能倒拔垂杨柳，乡人皆呼为小霸王。",
      "江州酒楼题壁诗一事闹得满城风雨，知府下令全城戒严，搜捕题诗之人。",
      "十字坡的消息传来：张青夫妇的酒店生意红火，但过往客商总有去无回。",
      "曾头市曾家五虎放出话来，要与梁山泊一决高下，已派人送来挑战书。",
      "东平府董平新练了一支铁骑，号称双枪无敌，连败周围三寨绿林。",
      "青州城外清风山上，近日聚了一批好汉，劫富济贫，官府围剿数次未果。",
      "北京大名府的玉麒麟卢员外，据传家财万贯，棍棒天下无对。",
    ];
    const today = new Date().toISOString().slice(0, 10);
    const seed = today.split("-").reduce((s, n) => s * 31 + parseInt(n), 0);
    const shuffled = [...rumorPool];
    let s = seed;
    for (let i = shuffled.length - 1; i > 0; i--) {
      s = (s * 16807 + 0) % 2147483647;
      const j = s % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    respond(res, 200, 0, "ok", {
      date: today,
      rumors: shuffled.slice(0, 8),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/analytics — 埋点批量上报
app.post("/api/analytics", (req, res) => {
  const { events } = req.body || {};
  if (!Array.isArray(events)) return respond(res, 400, 40001, "events array required");
  const count = events.length;
  events.forEach(e => { e.receivedAt = now(); });
  respond(res, 200, 0, "ok", { received: count });
});

// ======================== PVP 竞技场 ========================

// --- PVP 数据存储（内存） ---
const pvpDefenses = new Map();   // deviceId → { heroes: [], updatedAt }
const pvpHistory = new Map();    // deviceId → [battleReport]
const pvpRankings = new Map();   // deviceId → { wins, losses }

// --- PVP 通用回合引擎（CJS 内联，与 combat.js 一致） ---
function pvpCombat(allies, enemies, maxRounds = 20) {
  const teamA = allies.map(u => ({
    id: u.id, name: u.name, team: "a", maxHp: u.hp, hp: u.hp,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));
  const teamB = enemies.map(u => ({
    id: u.id, name: u.name, team: "b", maxHp: u.hp, hp: u.hp,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));
  const allUnits = [...teamA, ...teamB];
  const logs = [];
  let victory = false;
  let turns = 0;

  for (let round = 1; round <= maxRounds; round++) {
    const alive = allUnits.filter(u => u.hp > 0).sort((a, b) => b.speed - a.speed);
    if (alive.filter(u => u.team === "a").length === 0) break;
    if (alive.filter(u => u.team === "b").length === 0) { victory = true; break; }

    for (const actor of alive) {
      if (actor.hp <= 0) continue;
      const enemyTeam = actor.team === "a" ? "b" : "a";
      const targets = alive.filter(u => u.team === enemyTeam && u.hp > 0);
      if (targets.length === 0) { victory = actor.team === "a"; break; }

      const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
      const crit = Math.random() < 0.15;
      const variance = 0.8 + Math.random() * 0.4;
      const dmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
      ));
      target.hp = Math.max(0, target.hp - dmg);
      turns++;
      if (crit || target.hp <= 0) {
        logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${target.name} -${dmg}${target.hp <= 0 ? " 💀" : ""}`);
      }
      if (target.hp <= 0) {
        const enemyRemaining = alive.filter(u => u.team === enemyTeam && u.hp > 0).length;
        if (enemyRemaining === 0) { victory = actor.team === "a"; break; }
      }
    }
    if (victory) break;
    if (round % 5 === 0) {
      const aLive = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
      const bLive = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
      logs.push(`—— 第 ${round}/${maxRounds} 回合 · 进攻${aLive}人 · 防守${bLive}人 ——`);
    }
  }
  if (!victory) {
    const aRemain = allUnits.filter(u => u.team === "a" && u.hp > 0).length;
    const bRemain = allUnits.filter(u => u.team === "b" && u.hp > 0).length;
    victory = aRemain >= bRemain;
  }
  return { victory, logs, turns };
}

// --- 战力计算 ---
function pvpCalcPower(hero) {
  return Math.floor((Number(hero.atk) || 0) * 3 + (Number(hero.hp) || 0) * 1.5 + (Number(hero.level) || 1) * 10);
}

// --- 生成机器人防守阵容 ---
function generateBotDefense(botId) {
  const botNames = ["梁山巡哨", "官军先锋", "绿林豪杰", "山贼头子", "禁军教头"];
  const heroes = [];
  for (let i = 0; i < 4; i++) {
    const baseHp = 300 + Math.floor(Math.random() * 400);
    const baseAtk = 80 + Math.floor(Math.random() * 120);
    heroes.push({
      id: `${botId}_h${i}`,
      name: `${botNames[i % botNames.length]}${i + 1}`,
      atk: baseAtk, hp: baseHp, def: 20 + Math.floor(Math.random() * 30),
      speed: 8 + Math.floor(Math.random() * 10), level: 10 + Math.floor(Math.random() * 40),
    });
  }
  return heroes;
}

// POST /api/pvp/defense — 设置防守阵容
app.post("/api/pvp/defense", (req, res) => {
  try {
    const { deviceId, heroes } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!Array.isArray(heroes) || heroes.length === 0) return respond(res, 400, 40001, "heroes array required");

    pvpDefenses.set(deviceId, { heroes, updatedAt: now() });

    // 初始化排行榜记录
    if (!pvpRankings.has(deviceId)) {
      pvpRankings.set(deviceId, { wins: 0, losses: 0 });
    }

    respond(res, 200, 0, "ok", { ok: true, updatedAt: now() });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/defense — 查询防守阵容
app.get("/api/pvp/defense", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const defense = pvpDefenses.get(deviceId);
    if (!defense) return respond(res, 404, 40401, "no defense set");

    const power = defense.heroes.reduce((sum, h) => sum + pvpCalcPower(h), 0);
    respond(res, 200, 0, "ok", { ...defense, power });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/match — 匹配对手
app.get("/api/pvp/match", (req, res) => {
  try {
    const selfDeviceId = req.query.deviceId || "";

    // 从防守池中随机选取对手（排除自己）
    const candidates = [];
    for (const [id, def] of pvpDefenses) {
      if (id === selfDeviceId) continue;
      candidates.push({ deviceId: id, heroes: def.heroes, updatedAt: def.updatedAt });
    }

    // 随机打乱取3个
    const shuffled = candidates.sort(() => Math.random() - 0.5);

    // 不足3个：用机器人补齐
    const opponents = [];
    for (let i = 0; i < 3; i++) {
      if (i < shuffled.length) {
        opponents.push(shuffled[i]);
      } else {
        const botId = `bot_${i}_${now()}`;
        opponents.push({
          deviceId: botId,
          heroes: generateBotDefense(botId),
          isBot: true,
        });
      }
    }

    respond(res, 200, 0, "ok", { opponents });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/pvp/battle — 提交战斗
app.post("/api/pvp/battle", (req, res) => {
  try {
    const { attacker, defenderId } = req.body || {};
    if (!attacker || !Array.isArray(attacker.heroes)) return respond(res, 400, 40001, "attacker.heroes required");
    if (!defenderId) return respond(res, 400, 40001, "defenderId required");

    // 获取防守方数据
    let defenderHeroes;
    const defense = pvpDefenses.get(defenderId);
    if (defense) {
      defenderHeroes = defense.heroes;
    } else {
      // 机器人
      defenderHeroes = generateBotDefense(defenderId);
    }

    const attackerId = attacker.deviceId || "unknown";

    // 服务端模拟战斗
    const result = pvpCombat(attacker.heroes, defenderHeroes, 20);

    // 奖励计算
    const rewards = { silver: result.victory ? 800 : 200 };
    if (result.victory) rewards.silver += Math.floor(Math.random() * 700);

    // 更新排行榜
    if (!pvpRankings.has(attackerId)) pvpRankings.set(attackerId, { wins: 0, losses: 0 });
    if (!pvpRankings.has(defenderId)) pvpRankings.set(defenderId, { wins: 0, losses: 0 });
    if (result.victory) {
      pvpRankings.get(attackerId).wins += 1;
      pvpRankings.get(defenderId).losses += 1;
    } else {
      pvpRankings.get(attackerId).losses += 1;
      pvpRankings.get(defenderId).wins += 1;
    }

    // 保存战报
    const battleReport = {
      battleId: createId("pvp"),
      attackerId, defenderId,
      victory: result.victory,
      logs: result.logs,
      rewards,
      turns: result.turns,
      timestamp: now(),
    };

    // 攻击方历史
    if (!pvpHistory.has(attackerId)) pvpHistory.set(attackerId, []);
    pvpHistory.get(attackerId).unshift(battleReport);
    if (pvpHistory.get(attackerId).length > 20) pvpHistory.get(attackerId).length = 20;

    // 防守方历史
    if (!pvpHistory.has(defenderId)) pvpHistory.set(defenderId, []);
    pvpHistory.get(defenderId).unshift(battleReport);
    if (pvpHistory.get(defenderId).length > 20) pvpHistory.get(defenderId).length = 20;

    respond(res, 200, 0, "ok", {
      battleId: battleReport.battleId,
      victory: result.victory,
      logs: result.logs,
      rewards,
      turns: result.turns,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/history — 最近 20 条战报
app.get("/api/pvp/history", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const history = pvpHistory.get(deviceId) || [];
    respond(res, 200, 0, "ok", { history: history.slice(0, 20) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/pvp/ranking — Top 20 排行榜（按胜场排序）
app.get("/api/pvp/ranking", (_req, res) => {
  try {
    const rankings = [];
    for (const [deviceId, record] of pvpRankings) {
      rankings.push({
        deviceId,
        wins: record.wins,
        losses: record.losses,
        total: record.wins + record.losses,
        winRate: record.wins + record.losses > 0
          ? Math.round(record.wins / (record.wins + record.losses) * 100)
          : 0,
      });
    }
    rankings.sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
    respond(res, 200, 0, "ok", { rankings: rankings.slice(0, 20) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 公会系统 ========================

// guilds 已在顶部声明（let guilds = new Map()）

// 公会等级阈值
const GUILD_LEVEL_THRESHOLDS = [0, 0, 5000, 20000];

// 升级奖励
const GUILD_LEVEL_UP_REWARDS = {
  2: { silver: 1000, grain: 200 },
  3: { silver: 3000, grain: 500 },
};

// Boss 击败奖励
const BOSS_KILL_REWARDS = { silver: 2000, grain: 400, heroSoul: 5 };

function calcGuildLevel(totalContribution) {
  let level = 1;
  for (let i = 2; i < GUILD_LEVEL_THRESHOLDS.length; i++) {
    if (totalContribution >= GUILD_LEVEL_THRESHOLDS[i]) level = i;
  }
  return level;
}

function calcBossHP(totalContribution) {
  const level = calcGuildLevel(totalContribution);
  return 10000 + (level - 1) * 5000;
}

function getCurrentWeekKey() {
  const now = new Date();
  const day = now.getDay() || 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day - 1));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

function getGuild(name) {
  const g = guilds.get(name);
  if (!g) return null;
  // 每周自动重置 Boss
  const weekKey = getCurrentWeekKey();
  if (g.bossWeek !== weekKey) {
    g.bossHP = calcBossHP(g.totalContribution);
    g.bossMaxHP = g.bossHP;
    g.bossWeek = weekKey;
    g.bossKilled = false;
  }
  return g;
}

function buildGuildInfo(g) {
  return {
    name: g.name,
    totalContribution: g.totalContribution,
    bossHP: g.bossHP,
    bossMaxHP: g.bossMaxHP,
    bossKilled: g.bossKilled,
    bossWeek: g.bossWeek,
    members: g.members.map(m => ({
      deviceId: m.deviceId,
      playerName: m.playerName,
      role: m.role,
      contribution: m.contribution,
    })),
  };
}

// POST /api/guild/create — 创建公会
app.post("/api/guild/create", (req, res) => {
  try {
    const { deviceId, playerName, guildName } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName || guildName.length < 4 || guildName.length > 8) {
      return respond(res, 400, 40001, "guildName must be 4-8 characters");
    }
    if (guilds.has(guildName)) {
      return respond(res, 409, 40901, "guild already exists");
    }

    const guild = {
      name: guildName,
      ownerDeviceId: deviceId,
      totalContribution: 0,
      bossHP: calcBossHP(0),
      bossMaxHP: calcBossHP(0),
      bossKilled: false,
      bossWeek: getCurrentWeekKey(),
      members: [{ deviceId, playerName: playerName || "梁山新客", role: "owner", contribution: 0 }],
    };
    guilds.set(guildName, guild);
    respond(res, 200, 0, "ok", buildGuildInfo(guild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/join — 加入公会
app.post("/api/guild/join", (req, res) => {
  try {
    const { deviceId, playerName, guildName } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName) return respond(res, 400, 40001, "guildName required");

    const guild = getGuild(guildName);
    if (!guild) return respond(res, 404, 40401, "guild not found");
    if (guild.members.length >= 30) return respond(res, 400, 40001, "guild is full");
    if (guild.members.find(m => m.deviceId === deviceId)) {
      return respond(res, 409, 40901, "already in guild");
    }

    guild.members.push({ deviceId, playerName: playerName || "梁山新客", role: "member", contribution: 0 });
    respond(res, 200, 0, "ok", buildGuildInfo(guild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/donate — 捐赠银两
app.post("/api/guild/donate", (req, res) => {
  try {
    const { deviceId, amount, contribution } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!amount || amount < 1000) return respond(res, 400, 40001, "amount must be at least 1000");

    // 查找该玩家所在的公会
    let foundGuild = null;
    let foundMember = null;
    for (const g of guilds.values()) {
      const m = g.members.find(m => m.deviceId === deviceId);
      if (m) { foundGuild = getGuild(g.name); foundMember = foundGuild.members.find(m => m.deviceId === deviceId); break; }
    }
    if (!foundGuild) return respond(res, 404, 40401, "not in guild");

    const contrib = contribution || Math.floor(amount / 1000);
    foundMember.contribution = (foundMember.contribution || 0) + contrib;
    foundGuild.totalContribution = (foundGuild.totalContribution || 0) + contrib;

    // 检查是否升级
    const oldLevel = calcGuildLevel(foundGuild.totalContribution - contrib);
    const newLevel = calcGuildLevel(foundGuild.totalContribution);

    respond(res, 200, 0, "ok", {
      ...buildGuildInfo(foundGuild),
      donated: amount,
      contribution: contrib,
      leveledUp: newLevel > oldLevel ? { from: oldLevel, to: newLevel, reward: GUILD_LEVEL_UP_REWARDS[newLevel] } : null,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/guild/info — 获取公会信息
app.get("/api/guild/info", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    const guildName = req.query.guildName || "";

    if (guildName) {
      const guild = getGuild(guildName);
      if (!guild) return respond(res, 404, 40401, "guild not found");
      return respond(res, 200, 0, "ok", buildGuildInfo(guild));
    }

    // 按 deviceId 查找
    if (deviceId) {
      for (const g of guilds.values()) {
        if (g.members.find(m => m.deviceId === deviceId)) {
          const guild = getGuild(g.name);
          return respond(res, 200, 0, "ok", buildGuildInfo(guild));
        }
      }
      return respond(res, 404, 40401, "not in guild");
    }

    respond(res, 400, 40001, "deviceId or guildName required");
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/boss/attack — 攻击公会Boss
app.post("/api/guild/boss/attack", (req, res) => {
  try {
    const { deviceId, dmg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    const damage = Number(dmg) || 0;

    let foundGuild = null;
    for (const g of guilds.values()) {
      if (g.members.find(m => m.deviceId === deviceId)) { foundGuild = getGuild(g.name); break; }
    }
    if (!foundGuild) return respond(res, 404, 40401, "not in guild");

    if (foundGuild.bossHP <= 0) {
      return respond(res, 400, 40001, "boss already killed");
    }

    foundGuild.bossHP = Math.max(0, foundGuild.bossHP - damage);
    const killed = foundGuild.bossHP <= 0;
    if (killed) foundGuild.bossKilled = true;

    const result = {
      ...buildGuildInfo(foundGuild),
      damage,
      bossHP: foundGuild.bossHP,
      killed,
    };

    if (killed) {
      result.rewards = BOSS_KILL_REWARDS;
    }

    respond(res, 200, 0, "ok", result);
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guild/kick — 会长踢人
app.post("/api/guild/kick", (req, res) => {
  try {
    const { deviceId, targetDeviceId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!targetDeviceId) return respond(res, 400, 40001, "targetDeviceId required");

    let foundGuild = null;
    let ownerMember = null;
    for (const g of guilds.values()) {
      const m = g.members.find(m => m.deviceId === deviceId);
      if (m && m.role === "owner") { foundGuild = getGuild(g.name); ownerMember = m; break; }
    }
    if (!foundGuild) return respond(res, 403, 40301, "not guild owner");

    if (targetDeviceId === deviceId) return respond(res, 400, 40001, "cannot kick yourself");

    const idx = foundGuild.members.findIndex(m => m.deviceId === targetDeviceId);
    if (idx === -1) return respond(res, 404, 40401, "member not found");

    foundGuild.members.splice(idx, 1);
    respond(res, 200, 0, "ok", buildGuildInfo(foundGuild));
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 邮件系统 ========================

// ======================== 公会战（GDD Ch14：攻城掠地模式MVP） ========================

// 公会战持久化
let guildWarData = {};
let guildWarSeasons = {};

function loadGuildWar() {
  const d = loadJSON("guildWar.json");
  if (d) { guildWarSeasons = d.seasons || {}; guildWarData = d.global || { dailyAttacks: {} }; }
}

function persistGuildWar() {
  saveJSON("guildWar.json", { seasons: guildWarSeasons, global: guildWarData });
}

loadGuildWar();

/** 判断当前是否在公会战时间内 */
function isWarTime() {
  const d = new Date();
  const day = d.getDay();
  const hour = d.getHours();
  return (day === 6 && hour >= 12) || (day === 0 && hour < 20);
}

/** 计算玩家战力 */
function warCalcPower(hero) {
  return Math.floor((Number(hero.atk) || 0) * 3 + (Number(hero.hp) || 0) * 1.5 + (Number(hero.level) || 1) * 10);
}

/** 获取当前赛季key（周六日期） */
function getWarSeasonKey() {
  const now = new Date();
  const day = now.getDay();
  const d = new Date(now);
  if (day !== 6) d.setDate(now.getDate() - ((day + 1) % 7)); // 回溯到上周六
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 获取或初始化公会战赛季 */
function ensureWarSeason() {
  if (!isWarTime()) return null;
  const key = getWarSeasonKey();
  if (!guildWarSeasons[key]) {
    // 初始化新赛季：配对所有公会
    const guildList = Array.from(guilds.values())
      .filter(g => g.members.length >= 3)
      .sort((a, b) => (b.totalContribution || 0) - (a.totalContribution || 0));

    const season = {
      key,
      pairings: {},
      scores: {},
      memberDamages: {},
      dailyAttacks: {},
      startedAt: Date.now(),
    };

    // 配队：相邻公会两两配对
    for (let i = 0; i < guildList.length - 1; i += 2) {
      const a = guildList[i].name;
      const b = guildList[i + 1].name;
      season.pairings[a] = b;
      season.pairings[b] = a;
      season.scores[a] = 0;
      season.scores[b] = 0;
    }
    if (guildList.length % 2 === 1) {
      const last = guildList[guildList.length - 1].name;
      season.pairings[last] = null;
      season.scores[last] = 0;
    }

    guildWarSeasons[key] = season;
    persistGuildWar();
  }
  return guildWarSeasons[key];
}

/** 获取对方公会的前5名战力防守阵容 */
function getGuildDefenseTeams(guildName) {
  const guild = guilds.get(guildName);
  if (!guild) return [];

  // 从 pvpDefenses 获取每个成员的防守阵容
  const memberDefenses = guild.members.map(m => {
    const def = pvpDefenses.get(m.deviceId);
    if (def && def.heroes && def.heroes.length > 0) {
      const power = def.heroes.reduce((s, h) => s + warCalcPower(h), 0);
      return { deviceId: m.deviceId, playerName: m.playerName, heroes: def.heroes, power };
    }
    // 没有防守阵容的生成机器人
    const botHeroes = generateBotDefense(`gw_${guildName}_${m.deviceId}`);
    const power = botHeroes.reduce((s, h) => s + warCalcPower(h), 0);
    return { deviceId: m.deviceId, playerName: m.playerName, heroes: botHeroes, power };
  });

  // 按战力排序取前5
  return memberDefenses.sort((a, b) => b.power - a.power).slice(0, 5);
}

/** 公会战战斗模拟（攻击方 vs 防守方阵容），返回总伤害和战斗日志 */
function warCombat(attackHeroes, defenseTeams) {
  const logs = [];
  let totalDamage = 0;
  const attackerTeam = attackHeroes.map(u => ({
    id: u.id, name: u.name, maxHp: Number(u.hp) || 500, hp: Number(u.hp) || 500,
    atk: Number(u.atk) || 30, def: Number(u.def) || 10, speed: Number(u.speed) || 10,
  }));

  // 合并防守阵容的所有英雄
  const defenderUnits = [];
  for (const dm of defenseTeams) {
    for (const h of dm.heroes) {
      defenderUnits.push({
        id: h.id || `${dm.deviceId}_h${defenderUnits.length}`,
        name: h.name || dm.playerName, maxHp: Number(h.hp) || 500,
        hp: Number(h.hp) || 500, atk: Number(h.atk) || 30,
        def: Number(h.def) || 10, speed: Number(h.speed) || 10,
      });
    }
  }

  const allDefenders = [...defenderUnits];
  const maxRounds = 20;

  for (let round = 1; round <= maxRounds; round++) {
    const atkAlive = attackerTeam.filter(u => u.hp > 0);
    const defAlive = defenderUnits.filter(u => u.hp > 0);
    if (atkAlive.length === 0) break;
    if (defAlive.length === 0) break;

    const allAlive = [...atkAlive, ...defAlive].sort((a, b) => b.speed - a.speed);

    for (const actor of allAlive) {
      if (actor.hp <= 0) continue;
      const isAttacker = attackerTeam.includes(actor);
      const targets = isAttacker
        ? defenderUnits.filter(u => u.hp > 0)
        : attackerTeam.filter(u => u.hp > 0);
      if (targets.length === 0) break;

      const target = targets.reduce((a, b) => a.hp < b.hp ? a : b);
      const crit = Math.random() < 0.15;
      const variance = 0.8 + Math.random() * 0.4;
      const dmg = Math.max(1, Math.floor(
        (actor.atk * variance - target.def * 0.3) * (crit ? 1.8 : 1)
      ));
      target.hp = Math.max(0, target.hp - dmg);

      if (isAttacker) {
        totalDamage += dmg;
      }

      if (crit || target.hp <= 0) {
        logs.push(`${crit ? "【暴击】" : ""}${actor.name} → ${target.name} -${dmg}${target.hp <= 0 ? " 💀" : ""}`);
      }
    }

    if (attackerTeam.every(u => u.hp <= 0) || defenderUnits.every(u => u.hp <= 0)) break;

    if (round % 5 === 0) {
      const aLive = attackerTeam.filter(u => u.hp > 0).length;
      const dLive = defenderUnits.filter(u => u.hp > 0).length;
      logs.push(`—— 第 ${round}/${maxRounds} 回合 · 进攻${aLive}人 · 防守${dLive}人 ——`);
    }
  }

  const victory = defenderUnits.every(u => u.hp <= 0);
  // 防守方总HP用于计算伤害
  const defenseTotalHp = allDefenders.reduce((s, h) => s + h.maxHp, 0);
  const damagePct = Math.min(100, Math.round(totalDamage / defenseTotalHp * 100));

  return { totalDamage, logs, victory, turns: logs.length, damagePct };
}

/** 获取当日攻击次数 */
function getDailyAttackCount(season, deviceId) {
  const today = new Date().toISOString().slice(0, 10);
  const key = `${deviceId}:${today}`;
  return (season.dailyAttacks[key] || 0);
}

/** 记录攻击 */
function recordWarAttack(season, deviceId, guildName, opponentGuild, damage) {
  const today = new Date().toISOString().slice(0, 10);
  const atkKey = `${deviceId}:${today}`;
  season.dailyAttacks[atkKey] = (season.dailyAttacks[atkKey] || 0) + 1;

  // 公会总分
  if (season.scores[guildName] !== undefined) {
    season.scores[guildName] = (season.scores[guildName] || 0) + damage;
  }

  // 个人伤害
  const memberKey = `${guildName}:${deviceId}`;
  season.memberDamages[memberKey] = (season.memberDamages[memberKey] || 0) + damage;
  persistGuildWar();
}

// GET /api/guildwar/status — 当前战况
app.get("/api/guildwar/status", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    if (!isWarTime()) {
      return respond(res, 200, 0, "ok", {
        active: false,
        nextWar: "周六 12:00",
        message: "公会战尚未开启，周六12:00-周日20:00开放",
      });
    }

    const season = ensureWarSeason();
    if (!season) {
      return respond(res, 200, 0, "ok", { active: false, message: "赛季初始化失败" });
    }

    // 查找玩家所在公会
    let playerGuild = null;
    for (const g of guilds.values()) {
      if (g.members.find(m => m.deviceId === deviceId)) {
        playerGuild = g;
        break;
      }
    }

    if (!playerGuild) {
      return respond(res, 200, 0, "ok", { active: true, inGuild: false, message: "你尚未加入公会" });
    }

    const guildName = playerGuild.name;
    const opponentName = season.pairings[guildName] || null;
    const ourScore = season.scores[guildName] || 0;
    const theirScore = opponentName ? (season.scores[opponentName] || 0) : 0;
    const remainingAttacks = Math.max(0, 2 - getDailyAttackCount(season, deviceId));

    // 我方贡献榜
    const memberDamages = [];
    for (const m of playerGuild.members) {
      const dmg = season.memberDamages[`${guildName}:${m.deviceId}`] || 0;
      memberDamages.push({ deviceId: m.deviceId, playerName: m.playerName, damage: dmg });
    }
    memberDamages.sort((a, b) => b.damage - a.damage);

    // 对方贡献榜
    let opponentDamages = [];
    if (opponentName) {
      const oppGuild = guilds.get(opponentName);
      if (oppGuild) {
        for (const m of oppGuild.members) {
          const dmg = season.memberDamages[`${opponentName}:${m.deviceId}`] || 0;
          opponentDamages.push({ deviceId: m.deviceId, playerName: m.playerName, damage: dmg });
        }
        opponentDamages.sort((a, b) => b.damage - a.damage);
      }
    }

    respond(res, 200, 0, "ok", {
      active: true,
      inGuild: true,
      season: season.key,
      guildName,
      opponentGuild: opponentName,
      ourScore,
      theirScore,
      remainingAttacks,
      myDamage: season.memberDamages[`${guildName}:${deviceId}`] || 0,
      memberDamages: memberDamages.slice(0, 10),
      opponentDamages: opponentDamages.slice(0, 5),
      endsAt: "周日 20:00",
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/guildwar/attack — 攻击对方公会
app.post("/api/guildwar/attack", (req, res) => {
  try {
    const { deviceId, playerName, targetGuild, heroes } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!Array.isArray(heroes) || heroes.length === 0) return respond(res, 400, 40001, "heroes array required");

    if (!isWarTime()) {
      return respond(res, 400, 40002, "公会战未开启");
    }

    const season = ensureWarSeason();
    if (!season) return respond(res, 500, 50000, "season init failed");

    // 查找玩家所在公会
    let playerGuild = null;
    for (const g of guilds.values()) {
      if (g.members.find(m => m.deviceId === deviceId)) {
        playerGuild = g;
        break;
      }
    }
    if (!playerGuild) return respond(res, 404, 40401, "not in guild");

    const guildName = playerGuild.name;
    const opponentName = season.pairings[guildName];

    // 传入targetGuild则校验，否则用对战公会
    const target = targetGuild || opponentName;
    if (!target) return respond(res, 400, 40003, "no opponent");
    if (opponentName && target !== opponentName) {
      return respond(res, 400, 40004, "只能攻击对战公会");
    }

    // 检查攻击次数
    const dailyAtk = getDailyAttackCount(season, deviceId);
    if (dailyAtk >= 2) {
      return respond(res, 400, 40005, "今日攻击次数已用完（每日2次）");
    }

    // 获取防守阵容（对方前5名战力成员）
    const defenseTeams = getGuildDefenseTeams(target);
    if (defenseTeams.length === 0) {
      return respond(res, 404, 40402, "对手公会无防守阵容");
    }

    // 服务端战斗模拟
    const result = warCombat(heroes, defenseTeams);

    // 记录攻击
    recordWarAttack(season, deviceId, guildName, target, result.totalDamage);

    const newDailyAtk = getDailyAttackCount(season, deviceId);
    const ourScore = season.scores[guildName] || 0;
    const theirScore = season.scores[target] || 0;

    respond(res, 200, 0, "ok", {
      damage: result.totalDamage,
      damagePct: result.damagePct,
      logs: result.logs,
      victory: result.victory,
      turns: result.turns,
      guildScore: ourScore,
      opponentScore: theirScore,
      remainingAttacks: Math.max(0, 2 - newDailyAtk),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/guildwar/ranking — 公会排名
app.get("/api/guildwar/ranking", (_req, res) => {
  try {
    if (!isWarTime()) {
      return respond(res, 200, 0, "ok", {
        active: false,
        message: "公会战未开启",
        rankings: [],
      });
    }

    const season = ensureWarSeason();
    if (!season) return respond(res, 200, 0, "ok", { active: false, rankings: [] });

    const scores = season.scores || {};
    const rankings = Object.entries(scores)
      .map(([name, score]) => ({
        guildName: name,
        score,
        members: (guilds.get(name)?.members || []).length,
      }))
      .sort((a, b) => b.score - a.score);

    // 排名奖励
    const rankRewards = {
      1: { silver: 5000, heroSoul: 10, repPoints: 100 },
      2: { silver: 3000, heroSoul: 5, repPoints: 60 },
      3: { silver: 1500, heroSoul: 3, repPoints: 30 },
    };

    const ranked = rankings.map((r, i) => {
      const rank = i + 1;
      return {
        ...r,
        rank,
        reward: rankRewards[rank] || null,
      };
    });

    respond(res, 200, 0, "ok", {
      active: true,
      season: season.key,
      rankings: ranked,
      startedAt: season.startedAt,
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 邮件系统 ========================

// 邮件存储（已在顶部初始化 + 持久化）

// 服务器发送邮件
function serverSendMail(deviceId, mailData) {
  if (!mailStore.has(deviceId)) mailStore.set(deviceId, []);
  const mail = {
    id: createId("sysmail"),
    type: mailData.type || "notification",
    title: mailData.title || "",
    content: mailData.content || "",
    attachments: mailData.attachments || [],
    status: "unread",
    createdAt: now(),
  };
  mailStore.get(deviceId).unshift(mail);
  if (mailStore.get(deviceId).length > 50) mailStore.get(deviceId).length = 50;
  return mail;
}

// GET /api/mail/list — 获取邮件列表
app.get("/api/mail/list", (req, res) => {
  try {
    const deviceId = req.query.deviceId || req.headers["x-device-id"] || "default";
    const mails = mailStore.get(deviceId) || [];
    const cutoff = now() - 30 * 24 * 60 * 60 * 1000;
    const valid = mails.filter(m => m.createdAt > cutoff);
    if (valid.length !== mails.length) mailStore.set(deviceId, valid);
    respond(res, 200, 0, "ok", { mails: valid, unreadCount: valid.filter(m => m.status === "unread").length });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/mail/claim — 领取单封邮件
app.post("/api/mail/claim", (req, res) => {
  try {
    const { deviceId, mailId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!mailId) return respond(res, 400, 40001, "mailId required");

    const mails = mailStore.get(deviceId) || [];
    const mail = mails.find(m => m.id === mailId);
    if (!mail) return respond(res, 404, 40401, "mail not found");
    if (mail.status === "claimed") return respond(res, 400, 40002, "already claimed");

    mail.status = "claimed";
    const attachments = (mail.type === "reward" && mail.attachments) ? mail.attachments : [];

    respond(res, 200, 0, "ok", {
      mailId: mail.id,
      mailTitle: mail.title,
      attachments,
      claimedAt: now(),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/mail/claim-all — 一键领取
app.post("/api/mail/claim-all", (req, res) => {
  try {
    const { deviceId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const mails = mailStore.get(deviceId) || [];
    const allAttachments = [];
    let claimedCount = 0;

    for (const mail of mails) {
      if (mail.status === "claimed") continue;
      mail.status = "claimed";
      claimedCount++;
      if (mail.type === "reward" && mail.attachments && mail.attachments.length) {
        for (const att of mail.attachments) {
          allAttachments.push(att);
        }
      }
    }

    // 合并同类附件
    const merged = {};
    for (const att of allAttachments) {
      if (!merged[att.type]) {
        merged[att.type] = { type: att.type, name: att.name, amount: 0 };
      }
      merged[att.type].amount += att.amount;
    }

    respond(res, 200, 0, "ok", {
      attachments: Object.values(merged),
      claimedCount,
      claimedAt: now(),
    });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 好友系统 ========================

// 好友存储（已在顶部初始化 + 持久化）

function getTodayKey() {
  const d = new Date();
  if (d.getHours() < 5) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function updateProfile(deviceId, info) {
  const existing = playerProfiles.get(deviceId) || {};
  playerProfiles.set(deviceId, {
    deviceId,
    playerName: info.playerName || existing.playerName || "",
    level: info.level || existing.level || 1,
    power: info.power || existing.power || 0,
    lastSeen: Date.now(),
  });
}

function getFriendProfile(deviceId) {
  const p = playerProfiles.get(deviceId);
  return p || { deviceId, playerName: "梁山好汉", level: 1, power: 0, lastSeen: 0 };
}

// POST /api/friends/add — 添加好友
app.post("/api/friends/add", (req, res) => {
  try {
    const { deviceId, playerName, level, power, friendId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!friendId) return respond(res, 400, 40001, "friendId required");
    if (deviceId === friendId) return respond(res, 400, 40001, "cannot add yourself");

    // 更新自己的 profile
    updateProfile(deviceId, { playerName, level, power });

    // 检查好友是否存在（至少要有 profile 或已注册）
    const friendProfile = getFriendProfile(friendId);
    if (!playerProfiles.has(friendId) && !pvpDefenses.has(friendId)) {
      return respond(res, 404, 40401, "player not found");
    }

    // 检查是否已是好友
    const myFriends = friendsMap.get(deviceId) || [];
    if (myFriends.some(f => f.friendId === friendId)) {
      return respond(res, 409, 40901, "already friends");
    }

    // 检查好友上限
    if (myFriends.length >= 50) {
      return respond(res, 400, 40002, "friends list full (max 50)");
    }

    // 检查对方的好友上限
    const theirFriends = friendsMap.get(friendId) || [];
    if (theirFriends.length >= 50) {
      return respond(res, 400, 40003, "target friends list full");
    }

    // 双向添加好友
    const now_ts = Date.now();
    const selfEntry = { friendId, addedAt: now_ts };
    const theirEntry = { friendId: deviceId, addedAt: now_ts };

    if (!friendsMap.has(deviceId)) friendsMap.set(deviceId, []);
    if (!friendsMap.has(friendId)) friendsMap.set(friendId, []);

    friendsMap.get(deviceId).push(selfEntry);
    friendsMap.get(friendId).push(theirEntry);

    respond(res, 200, 0, "ok", { friend: { deviceId: friendId, ...friendProfile } });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/friends/list — 获取好友列表
app.get("/api/friends/list", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");

    const rawFriends = friendsMap.get(deviceId) || [];
    const friends = rawFriends.map(f => ({
      ...f,
      ...getFriendProfile(f.friendId),
    }));

    respond(res, 200, 0, "ok", { friends, count: friends.length, max: 50 });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/friends/gift — 赠送体力
app.post("/api/friends/gift", (req, res) => {
  try {
    const { deviceId, friendId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!friendId) return respond(res, 400, 40001, "friendId required");

    // 检查是否为好友
    const myFriends = friendsMap.get(deviceId) || [];
    if (!myFriends.some(f => f.friendId === friendId)) {
      return respond(res, 403, 40301, "not friends");
    }

    // 检查今日是否已赠送
    const giftKey = `${deviceId}_${friendId}`;
    const todayKey = getTodayKey();
    if (friendGifts.get(giftKey) === todayKey) {
      return respond(res, 400, 40002, "already gifted today");
    }

    // 记录赠送
    friendGifts.set(giftKey, todayKey);

    // 给被送者发邮件
    const sender = playerProfiles.get(deviceId);
    const senderName = sender?.playerName || "梁山好汉";
    serverSendMail(friendId, {
      type: "reward",
      title: "好友赠送",
      content: `${senderName} 给你赠送了 5 点体力！`,
      attachments: [{ type: "stamina", name: "体力", amount: 5 }],
    });

    respond(res, 200, 0, "ok", { gifted: true, staminaAmount: 5 });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/friends/remove — 删除好友
app.post("/api/friends/remove", (req, res) => {
  try {
    const { deviceId, friendId } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!friendId) return respond(res, 400, 40001, "friendId required");

    // 从自己的列表移除
    let myFriends = friendsMap.get(deviceId) || [];
    friendsMap.set(deviceId, myFriends.filter(f => f.friendId !== friendId));

    // 从对方列表移除
    let theirFriends = friendsMap.get(friendId) || [];
    friendsMap.set(friendId, theirFriends.filter(f => f.friendId !== deviceId));

    // 清除赠送记录
    const giftKey = `${deviceId}_${friendId}`;
    friendGifts.delete(giftKey);

    respond(res, 200, 0, "ok", { removed: true });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/friends/search — 搜索玩家
app.get("/api/friends/search", (req, res) => {
  try {
    const deviceId = req.query.deviceId || "";
    const q = (req.query.q || "").trim();
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!q) return respond(res, 400, 40001, "search query required");

    const results = [];
    for (const [id, profile] of playerProfiles) {
      if (id === deviceId) continue;
      // 精确或前缀匹配
      if (id === q || id.startsWith(q)) {
        results.push({ deviceId: id, ...profile });
      }
    }

    respond(res, 200, 0, "ok", { players: results.slice(0, 10) });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// ======================== 聊天系统 ========================

// 聊天存储（已在顶部初始化 + 持久化）
const CHAT_MSG_MAX_LEN = 50;       // 消息字数限制
const CHAT_MSG_LIMIT = 50;         // 每个频道最多保留消息数

// GET /api/chat/world — 最近 50 条世界消息
app.get("/api/chat/world", (_req, res) => {
  try {
    respond(res, 200, 0, "ok", { messages: worldMessages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/chat/world — 发送世界消息
app.post("/api/chat/world", (req, res) => {
  try {
    const { deviceId, playerName, msg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!msg || typeof msg !== "string" || msg.trim().length === 0) {
      return respond(res, 400, 40001, "msg required");
    }
    if (msg.length > CHAT_MSG_MAX_LEN) {
      return respond(res, 400, 40002, `msg exceeded max length of ${CHAT_MSG_MAX_LEN}`);
    }

    const message = {
      playerName: playerName || "梁山好汉",
      msg: msg.trim(),
      time: now(),
      channel: "world",
    };

    worldMessages.push(message);
    if (worldMessages.length > CHAT_MSG_LIMIT) {
      worldMessages.splice(0, worldMessages.length - CHAT_MSG_LIMIT);
    }

    respond(res, 200, 0, "ok", { messages: worldMessages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// GET /api/chat/guild — 公会消息
app.get("/api/chat/guild", (req, res) => {
  try {
    const guildName = req.query.guildName || "";
    if (!guildName) return respond(res, 400, 40001, "guildName required");

    const messages = guildMessages.get(guildName) || [];
    respond(res, 200, 0, "ok", { messages });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// POST /api/chat/guild — 发送公会消息
app.post("/api/chat/guild", (req, res) => {
  try {
    const { deviceId, playerName, guildName, msg } = req.body || {};
    if (!deviceId) return respond(res, 400, 40001, "deviceId required");
    if (!guildName) return respond(res, 400, 40001, "guildName required");
    if (!msg || typeof msg !== "string" || msg.trim().length === 0) {
      return respond(res, 400, 40001, "msg required");
    }
    if (msg.length > CHAT_MSG_MAX_LEN) {
      return respond(res, 400, 40002, `msg exceeded max length of ${CHAT_MSG_MAX_LEN}`);
    }

    const message = {
      playerName: playerName || "梁山好汉",
      msg: msg.trim(),
      time: now(),
      channel: "guild",
    };

    if (!guildMessages.has(guildName)) {
      guildMessages.set(guildName, []);
    }
    const msgs = guildMessages.get(guildName);
    msgs.push(message);
    if (msgs.length > CHAT_MSG_LIMIT) {
      msgs.splice(0, msgs.length - CHAT_MSG_LIMIT);
    }

    respond(res, 200, 0, "ok", { messages: msgs });
  } catch (error) {
    respond(res, 500, 50000, error.message || "server error");
  }
});

// 世界Boss
// 世界Boss存储（已在顶部初始化 + 持久化）
app.get("/api/worldboss", (_req, res) => {
  respond(res, 200, 0, "ok", worldBossState);
});
app.post("/api/worldboss/attack", (req, res) => {
  const { deviceId, damage } = req.body || {};
  if (!damage) return respond(res, 400, 40001, "damage required");
  worldBossState.hp = Math.max(0, (worldBossState.hp || worldBossState.maxHp) - damage);
  worldBossState.damage[deviceId] = (worldBossState.damage[deviceId] || 0) + damage;
  respond(res, 200, 0, "ok", { remainingHp: worldBossState.hp, totalDamage: worldBossState.damage[deviceId] });
});

// 404
app.use((_req, res) => {
  respond(res, 404, 40001, "not found");
});

// --- 启动服务器 ---
app.listen(PORT, () => {
  console.log(`Shuihu MVP API (Express) listening on http://localhost:${PORT}`);
});
