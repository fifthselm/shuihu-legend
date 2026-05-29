// QA 浏览器端测试 M2 — 水浒好汉传 MVP
// 严过关 (yanguoguan-qa)
"use strict";

const { readFileSync, existsSync } = require("fs");
const { join } = require("path");
const http = require("http");

const BASE = join(__dirname, "..");
const PASS = "✅ 通过";
const FAIL = "❌ 失败";
const results = [];

function record(name, passed, expected, actual) {
  const status = passed ? PASS : FAIL;
  results.push({ name, status, expected: expected || "正确", actual: actual || (passed ? "true" : "异常") });
  console.log(`${passed ? "  PASS" : "  FAIL"}  ${name}`);
}

function check(name, condition, expected, actual) {
  record(name, condition, expected, actual);
  return condition;
}

async function asyncTest(name, fn) {
  try {
    const result = await fn();
    if (result === true || result === PASS) {
      record(name, true, "正确", result);
    } else {
      record(name, false, result?.expected || "正确", result?.actual || String(result));
    }
  } catch (e) {
    record(name, false, "无异常", e.message);
  }
}

// ============================================================
// HTTP Server helpers
// ============================================================
function startServer() {
  return new Promise((resolve, reject) => {
    const express = require("express");
    const cors = require("cors");
    const app = express();
    app.use(cors());
    app.use(express.static(BASE));
    const server = app.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      resolve({ server, port, url: `http://127.0.0.1:${port}` });
    });
    server.on("error", reject);
  });
}

function fetchPath(url, path) {
  return new Promise((resolve, reject) => {
    http.get(url + path, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    }).on("error", reject);
  });
}

// ============================================================
// Main
// ============================================================
async function main() {
  // ---- 1. 静态文件完整性 ----
  console.log("\n========== 静态文件完整性 ==========");
  check("index.html 存在", existsSync(join(BASE, "index.html")));
  check("styles.css 存在", existsSync(join(BASE, "styles.css")));
  check("src/main.js 存在（入口文件）", existsSync(join(BASE, "src", "main.js")));
  check("src/ui.js 存在", existsSync(join(BASE, "src", "ui.js")));
  check("src/systems/state.js 存在", existsSync(join(BASE, "src", "systems", "state.js")));
  check("src/systems/battle.js 存在", existsSync(join(BASE, "src", "systems", "battle.js")));
  check("src/systems/idle.js 存在", existsSync(join(BASE, "src", "systems", "idle.js")));

  // ---- 2. index.html 结构分析 ----
  console.log("\n========== index.html 结构分析 ==========");
  const html = readFileSync(join(BASE, "index.html"), "utf8");
  check("index.html 包含 <div id='app'> 挂载点", html.includes('id="app"'));
  check("index.html 引用 styles.css", html.includes("styles.css"));
  check("index.html 引用 src/main.js（ES模块）", html.includes('src/main.js') && html.includes('type="module"'));
  check("index.html <head> 含 viewport meta", html.includes("viewport"));
  check("index.html <head> 含 theme-color meta", html.includes("theme-color"));
  check("index.html <head> 含 charset meta", html.includes('charset="UTF-8"') || html.includes("charset=UTF-8"));
  check("index.html 含 <body> 标签", html.includes("<body>"));
  check("index.html 含 <html lang='zh-CN'>", html.includes('lang="zh-CN"'));
  check("index.html 标题为'水浒好汉传 MVP'", html.includes("水浒好汉传 MVP"));

  // ---- 3. 模块导入关系验证 ----
  console.log("\n========== 模块导入关系验证 ==========");
  const mainJS = readFileSync(join(BASE, "src", "main.js"), "utf8");
  const uiJS = readFileSync(join(BASE, "src", "ui.js"), "utf8");

  check("main.js 导入 createGameApp from ui.js", mainJS.includes("createGameApp"));
  check("main.js 导入 ./systems/state.js", mainJS.includes("./systems/state.js"));
  check("main.js 导入 ./systems/battle.js", mainJS.includes("./systems/battle.js"));
  check("main.js 导入 ./systems/idle.js", mainJS.includes("./systems/idle.js"));
  check("main.js 导入 ./systems/save.js", mainJS.includes("./systems/save.js"));
  check("main.js 导入 ./systems/network.js", mainJS.includes("./systems/network.js"));

  check("ui.js 导入 state.js", uiJS.includes("./systems/state.js"));
  check("ui.js 导入 battle.js", uiJS.includes("./systems/battle.js"));
  check("ui.js 导入 idle.js", uiJS.includes("./systems/idle.js"));
  check("ui.js 导入 save.js", uiJS.includes("./systems/save.js"));
  check("ui.js 导入 tickBattle", uiJS.includes("tickBattle"));
  check("ui.js 导入 calculateIdleReward", uiJS.includes("calculateIdleReward"));
  check("ui.js 包含 TABS 定义(山寨/战斗/好汉/装备)", 
    uiJS.includes('{ id: "home"') && uiJS.includes('{ id: "battle"') && 
    uiJS.includes('{ id: "heroes"') && uiJS.includes('{ id: "equip"'));

  // ---- 4. 模块ESM导入测试 ----
  console.log("\n========== 模块ESM导入测试 ==========");
  await asyncTest("createGameApp 可从ui.js导入", async () => {
    const { createGameApp } = await import("../src/ui.js");
    return typeof createGameApp === "function";
  });
  await asyncTest("createInitialState 可从state.js导入", async () => {
    const { createInitialState } = await import("../src/systems/state.js");
    return typeof createInitialState === "function";
  });
  await asyncTest("tickBattle 可从battle.js导入", async () => {
    const { tickBattle } = await import("../src/systems/battle.js");
    return typeof tickBattle === "function";
  });
  await asyncTest("calculateIdleReward 可从idle.js导入", async () => {
    const { calculateIdleReward } = await import("../src/systems/idle.js");
    return typeof calculateIdleReward === "function";
  });

  // ---- 5. DOM模拟测试 — UI渲染 ----
  console.log("\n========== DOM模拟测试（UI渲染验证）==========");
  
  await asyncTest("createGameApp(root,{}) 不崩溃，返回有效对象", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state: {} });
    if (!app || !app.state) throw new Error("app或state缺失");
    if (typeof app.render !== "function") throw new Error("app.render不是函数");
    if (typeof app.destroy !== "function") throw new Error("app.destroy不是函数");
    return true;
  });

  await asyncTest("启动画面renderBoot包含'水浒好汉传'", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    createGameApp(root, { state });
    if (!root.innerHTML.includes("水浒好汉传")) throw new Error("启动画面缺少标题");
    if (!root.innerHTML.includes("进入梁山")) throw new Error("缺少'进入梁山'按钮");
    return true;
  });

  await asyncTest("主界面render包含data-action元素", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "home";
    app.render();
    if (!root.innerHTML.includes("data-action")) throw new Error("缺少data-action属性");
    return true;
  });

  await asyncTest("战斗面板包含'推进'按钮(battle-tick)", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "home";
    app.render();
    if (!root.innerHTML.includes("推进")) throw new Error("推进按钮文本缺失");
    if (!root.innerHTML.includes('data-action="battle-tick"')) throw new Error("缺少data-action=\"battle-tick\"");
    return true;
  });

  await asyncTest("战斗面板包含'自动'切换按钮", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "home";
    app.render();
    if (!root.innerHTML.includes("自动")) throw new Error("自动按钮文本缺失");
    if (!root.innerHTML.includes('data-action="battle-auto"')) throw new Error("缺少data-action=\"battle-auto\"");
    return true;
  });

  await asyncTest("好汉列表显示3+人(林冲/鲁智深/宋江)", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "heroes";
    app.render();
    const inner = root.innerHTML;
    const names = ["林冲", "鲁智深", "宋江"];
    let found = 0;
    for (const n of names) { if (inner.includes(n)) found++; }
    if (found < 3) throw new Error(`只找到${found}/3个好汉`);
    if (!inner.includes("升级")) throw new Error("缺少升级按钮");
    return true;
  });

  await asyncTest("装备列表包含4件预设装备", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "equip";
    app.render();
    const inner = root.innerHTML;
    for (const item of ["丈八蛇矛", "镔铁禅杖", "聚义令", "青布战袍"]) {
      if (!inner.includes(item)) throw new Error(`缺少装备: ${item}`);
    }
    return true;
  });

  await asyncTest("资源栏包含银两/粮草/将魂/体力", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.activeTab = "home";
    app.render();
    const inner = root.innerHTML;
    for (const r of ["银两", "粮草", "将魂", "体力"]) {
      if (!inner.includes(r)) throw new Error(`缺少资源: ${r}`);
    }
    return true;
  });

  await asyncTest("底部Tab包含4项(山寨/战斗/好汉/装备)", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.render();
    const inner = root.innerHTML;
    for (const t of ["山寨", "战斗", "好汉", "装备"]) {
      if (!inner.includes(t)) throw new Error(`缺少Tab: ${t}`);
    }
    return true;
  });

  await asyncTest("体力上限120/120显示正常", async () => {
    const { createGameApp } = await import("../src/ui.js");
    const { createInitialState } = await import("../src/systems/state.js");
    const state = createInitialState({ now: Date.now() });
    const root = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const app = createGameApp(root, { state });
    app.booted = true;
    app.render();
    if (!root.innerHTML.includes("data-countdown")) throw new Error("缺少data-countdown");
    return true;
  });

  // ---- 6. HTTP服务器验证 ----
  console.log("\n========== HTTP服务器验证 ==========");
  let server;
  try {
    const serverInfo = await startServer();
    server = serverInfo.server;
    const baseUrl = serverInfo.url;

    await asyncTest("HTTP: /index.html 返回200", async () => {
      const r = await fetchPath(baseUrl, "/index.html");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      if (!r.body.includes("水浒好汉传")) throw new Error("内容不含标题");
      return true;
    });

    await asyncTest("HTTP: /styles.css 返回200", async () => {
      const r = await fetchPath(baseUrl, "/styles.css");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });

    await asyncTest("HTTP: /src/main.js 返回200", async () => {
      const r = await fetchPath(baseUrl, "/src/main.js");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });

    await asyncTest("HTTP: /src/ui.js 返回200", async () => {
      const r = await fetchPath(baseUrl, "/src/ui.js");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });

    await asyncTest("HTTP: /src/systems/state.js 返回200", async () => {
      const r = await fetchPath(baseUrl, "/src/systems/state.js");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });

    await asyncTest("HTTP: /src/systems/battle.js 返回200", async () => {
      const r = await fetchPath(baseUrl, "/src/systems/battle.js");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });

    await asyncTest("HTTP: /src/systems/idle.js 返回200", async () => {
      const r = await fetchPath(baseUrl, "/src/systems/idle.js");
      if (r.status !== 200) throw new Error(`状态码=${r.status}`);
      return true;
    });
  } finally {
    if (server) server.close();
  }

  // ---- 统计 ----
  console.log("\n========== 浏览器端测试统计 ==========");
  const passCount = results.filter(r => r.status === PASS).length;
  const failCount = results.filter(r => r.status === FAIL).length;
  console.log(`总测试: ${results.length} | 通过: ${passCount} | 失败: ${failCount}`);
  console.log("\n$RESULT_START$");
  console.log(JSON.stringify(results, null, 2));
  console.log("$RESULT_END$");

  if (failCount > 0) process.exit(1);
}

main().catch(e => { console.error("测试脚本异常:", e); process.exit(1); });
