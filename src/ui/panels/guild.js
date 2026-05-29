// 水浒好汉传 V1.5.6 — 公会面板
import { fmt, showToast, showModal, closeModal } from "../components.js";
import {
  getLocalGuild, saveLocalGuild, clearLocalGuild,
  calcGuildLevel, calcNextLevelProgress, calcBossHP,
  GUILD_NAME_MIN, GUILD_NAME_MAX, CONTRIBUTION, LEVEL_THRESHOLDS,
  apiGuildCreate, apiGuildJoin, apiGuildDonate, apiGuildInfo,
  apiGuildBossAttack, apiGuildKick,
  isWarActive, apiGuildWarStatus, apiGuildWarRanking, attackGuild,
} from "../../systems/guild.js";
import { addRewards } from "../../systems/state.js";
import { saveToLocal } from "../../systems/save.js";

export function renderGuild(state, app) {
  app._guild = app._guild || { guildData: null, loading: false, error: null, warData: null, warLoading: false, rankingData: null };

  const guild = app._guild.guildData;
  const loading = app._guild.loading;
  const error = app._guild.error;

  if (loading) {
    return `<section class="panel"><div class="panel-heading"><h2>🏰 公会</h2></div>
      <p style="padding:32px;text-align:center;color:#888">加载中...</p></section>`;
  }

  if (error) {
    return `<section class="panel"><div class="panel-heading"><h2>🏰 公会</h2></div>
      <p style="padding:24px;text-align:center;color:#f87171">加载失败：${error}</p>
      <div style="text-align:center;padding-bottom:16px">
        <button class="primary-action" type="button" data-action="refresh-guild">重新加载</button>
      </div></section>`;
  }

  if (!guild) {
    return `<section class="panel"><div class="panel-heading"><h2>🏰 公会</h2></div>
      <div style="padding:16px;text-align:center">
        <p style="color:#888;margin-bottom:12px">你还未加入公会</p>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button class="primary-action" type="button" data-action="guild-show-create">创建公会</button>
          <button class="text-button" type="button" data-action="guild-show-join">加入公会</button>
        </div>
      </div></section>`;
  }

  return renderGuildDetail(state, app, guild);
}

function renderGuildDetail(state, app, guild) {
  const deviceId = getDeviceId();
  // 服务器用 role === "owner" 标识会长
  const leaderId = (guild.members || []).find(m => m.role === "owner")?.deviceId || "";
  const isLeader = leaderId === deviceId;
  const myMember = (guild.members || []).find(m => m.deviceId === deviceId);
  const myContribution = myMember ? myMember.contribution : 0;
  const totalContribution = guild.totalContribution || 0;
  const guildLevel = calcGuildLevel(totalContribution);
  const progress = calcNextLevelProgress(totalContribution);
  const bossStatus = renderBossStatus(guild, totalContribution);

  const rankedMembers = [...(guild.members || [])].sort((a, b) => b.contribution - a.contribution);

  const memberListHtml = rankedMembers.map((m, i) => {
    const isMe = m.deviceId === deviceId;
    const rankEmoji = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
    const displayName = m.playerName || m.name || m.deviceId;
    return `<article class="hero-card" style="${isMe ? 'border-left:3px solid #fbbf24;background:rgba(251,191,36,0.08);' : ''};margin-bottom:6px;padding:8px 12px">
      <div class="avatar" style="background:${i < 3 ? '#fbbf24' : '#374151'};color:${i < 3 ? '#000' : '#fff'};font-size:11px;min-width:24px;text-align:center">${rankEmoji || i + 1}</div>
      <div class="card-body">
        <div class="name-line">
          <strong>${displayName}</strong>
          ${m.deviceId === leaderId ? '<span style="color:#fbbf24;font-size:11px">👑 会长</span>' : ''}
          ${isLeader && !isMe ? `<button class="small-button" type="button" data-action="guild-kick" data-target="${m.deviceId}" style="font-size:10px;padding:2px 6px;background:#ef4444;color:#fff;border:none;border-radius:3px;cursor:pointer;margin-left:8px">踢出</button>` : ''}
        </div>
        <div class="stat-line"><span>贡献 ${fmt(m.contribution)}</span></div>
      </div></article>`;
  }).join("");

  const donateBtnHtml = myMember
    ? `<div style="padding:12px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="primary-action" type="button" data-action="guild-donate" style="flex:1">💰 捐赠银两（每1000银两=1贡献）</button>
        <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="1000" style="font-size:11px">捐1000</button>
        <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="5000" style="font-size:11px">捐5000</button>
        <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="10000" style="font-size:11px">捐10000</button>
      </div>`
    : '';

  const leaveBtnHtml = `<div style="padding:8px 0;text-align:right">
    <button class="text-button" type="button" data-action="guild-leave" style="color:#f87171">退出公会</button>
  </div>`;

  return `<section class="panel guild-panel">
    <div class="panel-heading">
      <h2>🏰 ${guild.name}</h2>
      <button class="text-button" type="button" data-action="refresh-guild" style="font-size:11px">刷新</button>
    </div>
    <div style="padding:4px 12px">
      <div style="display:flex;gap:12px;margin-bottom:8px;flex-wrap:wrap;align-items:center">
        <span style="background:#1e3a3a;padding:4px 10px;border-radius:4px;font-size:13px">Lv.${guildLevel}</span>
        <span style="background:#1e3a3a;padding:4px 10px;border-radius:4px;font-size:13px">👤 ${(guild.members || []).length}人</span>
        <span style="background:#1e3a3a;padding:4px 10px;border-radius:4px;font-size:13px">⭐ 总贡献 ${fmt(totalContribution)}</span>
        <span style="background:#1e3a3a;padding:4px 10px;border-radius:4px;font-size:13px">🏅 我的贡献 ${fmt(myContribution)}</span>
      </div>
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#888;margin-bottom:2px">
          <span>Lv.${guildLevel} → Lv.${guildLevel + 1}</span>
          <span>${fmt(progress.current)}/${fmt(progress.required)}</span>
        </div>
        <div style="height:6px;background:#333;border-radius:3px;overflow:hidden">
          <div style="height:100%;width:${progress.pct}%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:3px;transition:width 0.3s"></div>
        </div>
      </div>
    </div>
    ${donateBtnHtml}
    ${isWarActive() ? renderWarCard(app) : ""}
    <div class="panel-heading" style="border-top:1px solid #333;margin-top:8px;padding-top:8px">
      <h3>🐉 公会Boss</h3>
    </div>
    <div style="padding:4px 12px 12px">${bossStatus}</div>
    <div class="panel-heading" style="border-top:1px solid #333;padding-top:8px"><h3>📋 贡献榜</h3></div>
    <div style="padding:4px 12px">${memberListHtml}</div>
    ${leaveBtnHtml}
  </section>`;
}

function renderBossStatus(guild, totalContribution) {
  const maxHp = guild.bossMaxHP || calcBossHP(totalContribution);
  const hp = guild.bossHP !== undefined ? guild.bossHP : maxHp;
  const alive = hp > 0;
  const pct = Math.max(0, Math.round(hp / maxHp * 100));
  const hpBarColor = alive ? (pct > 50 ? '#4ade80' : pct > 20 ? '#fbbf24' : '#ef4444') : '#555';

  if (!alive) {
    return `<p style="color:#4ade80;font-size:14px;font-weight:700">🎉 Boss已被击败！全员获得奖励</p>
      <p style="color:#fbbf24;font-size:12px;margin-top:4px">奖励：银两+2000 粮草+400 将魂+5</p>
      <p style="color:#888;font-size:11px;margin-top:4px">下周一重置</p>`;
  }

  return `<div style="display:flex;justify-content:space-between;font-size:12px;color:#888;margin-bottom:2px">
      <span>Boss HP</span><span style="color:${hpBarColor}">${fmt(hp)}/${fmt(maxHp)}</span>
    </div>
    <div style="height:8px;background:#333;border-radius:4px;overflow:hidden;margin-bottom:8px">
      <div style="height:100%;width:${pct}%;background:${hpBarColor};border-radius:4px;transition:width 0.3s"></div>
    </div>
    <button class="primary-action" type="button" data-action="guild-boss-attack" style="width:100%">⚔️ 攻击Boss（消耗1体力）</button>`;
}

function getDeviceId() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_account_v1") || "{}").deviceId || "guest";
  } catch {
    return "guest";
  }
}

// === 公会战渲染 ===

/** 渲染公会战入口卡片 */
function renderWarCard(app) {
  const war = app._guild.warData;
  const warLoading = app._guild.warLoading;

  if (warLoading) {
    return `<div class="war-section" style="padding:12px;border-top:1px solid #333;margin-top:8px">
      <div class="panel-heading"><h3>⚔️ 攻城掠地</h3></div>
      <p style="text-align:center;color:#888;padding:16px">加载战况中...</p></div>`;
  }

  if (!war || !war.inGuild) {
    return `<div class="war-section" style="padding:12px;border-top:1px solid #333;margin-top:8px">
      <div class="panel-heading"><h3>⚔️ 攻城掠地</h3></div>
      <p style="text-align:center;color:#fbbf24;padding:12px;font-size:13px">${war?.message || "公会战进行中，加入公会参与攻城掠地！"}</p>
      <div style="text-align:center;padding-bottom:8px">
        <button class="text-button" type="button" data-action="war-refresh" style="font-size:12px">刷新战况</button>
      </div></div>`;
  }

  const myScore = war.myDamage || 0;
  const remainingAtk = war.remainingAttacks || 0;
  const attackDisabled = remainingAtk <= 0;

  // 我方贡献榜
  const memberDamageList = (war.memberDamages || []).slice(0, 8).map((m, i) => {
    const rankEmoji = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;font-size:12px;${i < 3 ? 'background:rgba(251,191,36,0.08);border-radius:4px;' : ''}">
      <span>${rankEmoji || (i + 1)} ${m.playerName || m.deviceId}</span>
      <span style="color:#fbbf24">${fmt(m.damage)} 伤害</span>
    </div>`;
  }).join("") || '<p style="color:#888;font-size:12px;text-align:center">暂无贡献记录</p>';

  // 剩余时间计算
  const now = new Date();
  const day = now.getDay();
  const hour = now.getHours();
  let remainingTime = "";
  if (day === 6) {
    const hoursLeft = 20 + 24 - hour; // 周六剩余 + 周日到20点
    remainingTime = hoursLeft > 24 ? `${Math.floor(hoursLeft/24)}天${hoursLeft%24}小时` : `${hoursLeft}小时`;
  } else {
    const hoursLeft = 20 - hour;
    remainingTime = `${hoursLeft}小时`;
  }

  return `<div class="war-section" style="padding:8px 12px;border-top:1px solid #333;margin-top:8px">
    <div class="panel-heading" style="display:flex;justify-content:space-between;align-items:center">
      <h3>⚔️ 攻城掠地</h3>
      <div style="display:flex;gap:8px">
        <span style="color:#fbbf24;font-size:11px">⏳ ${remainingTime}后结束</span>
        <button class="text-button" type="button" data-action="war-refresh" style="font-size:11px">刷新</button>
      </div>
    </div>
    <div style="display:flex;gap:12px;justify-content:center;align-items:center;padding:8px 0">
      <div style="text-align:center;flex:1;background:rgba(251,191,36,0.08);border-radius:8px;padding:8px">
        <div style="font-size:13px;font-weight:700;color:#fbbf24">${war.guildName || "我方"}</div>
        <div style="font-size:24px;font-weight:700;color:#fbbf24">${fmt(war.ourScore || 0)}</div>
      </div>
      <div style="font-size:18px;font-weight:700;color:#666">VS</div>
      <div style="text-align:center;flex:1;background:rgba(239,68,68,0.08);border-radius:8px;padding:8px">
        <div style="font-size:13px;font-weight:700;color:#ef4444">${war.opponentGuild || "暂无对手"}</div>
        <div style="font-size:24px;font-weight:700;color:#ef4444">${fmt(war.theirScore || 0)}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:center;gap:16px;font-size:12px;color:#888;margin-bottom:8px">
      <span>我的伤害: <b style="color:#fbbf24">${fmt(myScore)}</b></span>
      <span>攻击: <b style="color:${attackDisabled ? '#ef4444' : '#4ade80'}">${remainingAtk}/2</b></span>
    </div>
    <div style="text-align:center;margin-bottom:8px">
      <button class="primary-action" type="button" data-action="guildwar-attack"
        style="width:80%;${attackDisabled ? 'opacity:0.4;cursor:not-allowed' : ''}"
        ${attackDisabled ? 'disabled' : ''}>⚔️ 攻击对方公会${attackDisabled ? '（次数已用完）' : ''}</button>
    </div>
    <div style="text-align:center;margin-bottom:4px">
      <button class="text-button" type="button" data-action="war-ranking" style="font-size:11px">查看全服排名</button>
    </div>
    <div class="panel-heading" style="border-top:1px solid #333;padding-top:6px"><h4 style="font-size:13px">🏆 我方贡献榜</h4></div>
    <div style="padding:4px 0;max-height:200px;overflow-y:auto">${memberDamageList}</div>
  </div>`;
}

/** 渲染排名弹窗 */
function renderRankingModal(app) {
  const ranking = app._guild.rankingData;
  if (!ranking || !ranking.rankings) {
    return `<p style="text-align:center;color:#888;padding:16px">暂无排名数据</p>`;
  }

  const rows = ranking.rankings.map((r, i) => {
    const rankEmoji = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : '';
    const rewardText = r.reward
      ? `银两${r.reward.silver} + 将魂${r.reward.heroSoul} + 声望${r.reward.repPoints}`
      : '';
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;font-size:12px;${r.rank <= 3 ? 'background:rgba(251,191,36,0.08);border-radius:4px;' : ''};margin-bottom:2px">
      <div>
        <span style="margin-right:4px">${rankEmoji || r.rank}</span>
        <span style="font-weight:700">${r.guildName}</span>
        <span style="color:#888;font-size:11px">(${r.members}人)</span>
      </div>
      <div style="text-align:right">
        <span style="color:#fbbf24">${fmt(r.score)}</span>
        ${rewardText ? `<div style="color:#4ade80;font-size:10px">${rewardText}</div>` : ''}
      </div>
    </div>`;
  }).join("");

  const now_ts = new Date();
  const day2 = now_ts.getDay();
  const hour2 = now_ts.getHours();
  let timeLeft = "";
  if (day2 === 6) {
    const h = 20 + 24 - hour2;
    timeLeft = h > 24 ? `${Math.floor(h/24)}天${h%24}小时` : `${h}小时`;
  } else {
    timeLeft = `${20 - hour2}小时`;
  }

  return `<div style="padding:8px 0">
    <p style="color:#fbbf24;font-size:12px;text-align:center;margin-bottom:8px">赛季: ${ranking.season} | ⏳ ${timeLeft}后结束</p>
    <p style="color:#888;font-size:11px;text-align:center;margin-bottom:8px">前3名公会全员发放排名奖励</p>
    ${rows}
  </div>`;
}

// === 公会战事件处理 ===

/** 刷新公会战数据 */
export async function handleWarRefresh(app) {
  app._guild.warLoading = true;
  try {
    const res = await apiGuildWarStatus();
    app._guild.warData = res.data;
    app._guild.warLoading = false;
  } catch (e) {
    app._guild.warLoading = false;
    app._guild.warData = { active: isWarActive(), message: e.message };
  }
  app.render();
}

/** 执行公会战攻击 */
export async function handleGuildWarAttack(app) {
  try {
    const team = app.state.team || [];
    if (team.length === 0) { showToast(app, "请先配置出战阵容"); return; }

    const war = app._guild.warData;
    if (!war || !war.opponentGuild) { showToast(app, "暂无对战公会"); return; }

    showToast(app, "发起攻击...");
    const res = await attackGuild(war.opponentGuild, team);

    // 更新战况数据
    const updatedStatus = await apiGuildWarStatus();
    app._guild.warData = updatedStatus.data;

    showToast(app, `造成 ${res.data.damage} 点伤害！${res.data.victory ? ' 全歼对手！' : ''}`);
    app.render();
  } catch (e) {
    showToast(app, "攻击失败：" + e.message);
  }
}

/** 查看全服排名 */
export async function handleWarRanking(app) {
  try {
    const res = await apiGuildWarRanking();
    app._guild.rankingData = res.data;

    showModal(app, {
      title: "⚔️ 攻城掠地 · 全服排名",
      body: renderRankingModal(app),
      buttons: [
        { text: "关闭", class: "text-button", action: () => { closeModal(app); } },
      ],
    });
  } catch (e) {
    showToast(app, "获取排名失败：" + e.message);
  }
}

/** 显示创建公会弹窗 */
export function handleGuildShowCreate(app) {
  showModal(app, {
    title: "创建公会",
    body: `<div style="padding:12px 0">
      <p style="color:#888;font-size:12px;margin-bottom:8px">公会名称 ${GUILD_NAME_MIN}-${GUILD_NAME_MAX} 个汉字</p>
      <input id="guild-create-name" type="text" placeholder="输入公会名称（4-8字）" style="width:100%;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:14px;box-sizing:border-box" maxlength="${GUILD_NAME_MAX}" />
      <p id="guild-create-hint" style="color:#ef4444;font-size:11px;margin-top:4px;display:none"></p>
    </div>`,
    buttons: [
      { text: "取消", class: "text-button", action: () => { handleGuildCancelCreate(app); } },
      { text: "创建", class: "primary-action", action: () => {
        const input = document.getElementById("guild-create-name");
        if (!input) return;
        const name = input.value.trim();
        const hint = document.getElementById("guild-create-hint");
        const cnCount = (name.match(/[\u4e00-\u9fff]/g) || []).length;
        if (cnCount < GUILD_NAME_MIN || cnCount > GUILD_NAME_MAX) {
          if (hint) { hint.style.display = "block"; hint.textContent = `公会名称需要 ${GUILD_NAME_MIN}-${GUILD_NAME_MAX} 个汉字，当前${cnCount}字`; }
          return;
        }
        handleGuildCreate(app, name);
      }},
    ],
  });
}

/** 显示加入公会弹窗 */
export function handleGuildShowJoin(app) {
  showModal(app, {
    title: "加入公会",
    body: `<div style="padding:12px 0">
      <p style="color:#888;font-size:12px;margin-bottom:8px">输入公会名称加入已有公会</p>
      <input id="guild-join-id" type="text" placeholder="输入公会名称" style="width:100%;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:14px;box-sizing:border-box" />
    </div>`,
    buttons: [
      { text: "取消", class: "text-button", action: () => { handleGuildCancelCreate(app); } },
      { text: "加入", class: "primary-action", action: () => {
        const input = document.getElementById("guild-join-id");
        if (!input) return;
        const guildId = input.value.trim();
        if (!guildId) { showToast(app, "请输入公会 ID"); return; }
        handleGuildJoin(app, guildId);
      }},
    ],
  });
}

/** 取消创建/加入（关闭弹窗） */
export function handleGuildCancelCreate(app) {
  closeModal(app);
}

/** 创建公会 */
export async function handleGuildCreate(app, name) {
  try {
    const res = await apiGuildCreate(name);
    closeModal(app);
    app._guild.guildData = res.data;
    saveLocalGuild({ guildName: res.data.name });
    showToast(app, `公会"${name}"创建成功！`);
    app.render();
  } catch (e) {
    showToast(app, "创建失败：" + e.message);
  }
}

/** 加入公会 */
async function handleGuildJoin(app, guildName) {
  try {
    const res = await apiGuildJoin(guildName);
    closeModal(app);
    app._guild.guildData = res.data;
    saveLocalGuild({ guildName: res.data.name });
    showToast(app, "加入公会成功！");
    app.render();
  } catch (e) {
    showToast(app, "加入失败：" + e.message);
  }
}

/** 捐赠银两 */
export async function handleGuildDonate(app) {
  try {
    const silver = app.state.resources.silver;
    if (silver < 1000) { showToast(app, "银两不足！至少需要1000银两"); return; }
    const res = await apiGuildDonate(silver);
    app.state = { ...app.state, resources: { ...app.state.resources, silver: 0 } };
    saveToLocal(app.state);
    app._guild.guildData = res.data;
    const contrib = res.data.contribution || Math.floor(silver / 1000);
    showToast(app, `捐赠成功！+${contrib}贡献`);
    app.render();
  } catch (e) {
    showToast(app, "捐赠失败：" + e.message);
  }
}

/** 定额捐赠 */
export async function handleGuildDonatePreset(app, amount) {
  if (app.state.resources.silver < amount) { showToast(app, "银两不足！"); return; }
  try {
    const res = await apiGuildDonate(amount);
    app.state = { ...app.state, resources: { ...app.state.resources, silver: app.state.resources.silver - amount } };
    saveToLocal(app.state);
    app._guild.guildData = res.data;
    const contrib = res.data.contribution || Math.floor(amount / 1000);
    showToast(app, `捐赠成功！+${contrib}贡献`);
    app.render();
  } catch (e) {
    showToast(app, "捐赠失败：" + e.message);
  }
}

/** Boss 攻击 */
export async function handleGuildBossAttack(app) {
  try {
    if (app.state.resources.stamina < 1) { showToast(app, "体力不足！"); return; }
    const res = await apiGuildBossAttack(app.state.team?.[0]?.atk || 100);
    app._guild.guildData = res.data;
    app.state = { ...app.state, resources: { ...app.state.resources, stamina: app.state.resources.stamina - 1 } };
    saveToLocal(app.state);
    if (res.data.killed) { showToast(app, "🎉 Boss被击败！全员奖励已发放"); }
    else { showToast(app, `造成 ${res.data.damage} 点伤害！`); }
    app.render();
  } catch (e) {
    showToast(app, "攻击失败：" + e.message);
  }
}

/** 踢出成员 */
export async function handleGuildKick(app, targetDeviceId) {
  try {
    const res = await apiGuildKick(targetDeviceId);
    app._guild.guildData = res.data;
    showToast(app, "已踢出成员");
    app.render();
  } catch (e) {
    showToast(app, "踢出失败：" + e.message);
  }
}

/** 退出公会 */
export async function handleGuildLeave(app) {
  try {
    clearLocalGuild();
    app._guild.guildData = null;
    showToast(app, "已退出公会");
    app.render();
  } catch (e) {
    showToast(app, "退出失败：" + e.message);
  }
}

/** 刷新公会数据 */
export async function handleRefreshGuild(app) {
  app._guild = app._guild || {};
  app._guild.loading = true;
  app._guild.error = null;
  try {
    const res = await apiGuildInfo();
    app._guild.guildData = res.data;
    app._guild.loading = false;
  } catch (e) {
    app._guild.loading = false;
    app._guild.error = e.message;
  }
  // 如果公会战期间，同时刷新战况
  if (isWarActive()) {
    handleWarRefresh(app);
    return; // handleWarRefresh 会调用 app.render()
  }
  app.render();
}
