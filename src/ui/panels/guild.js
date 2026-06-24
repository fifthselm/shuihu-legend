import { fmt, showToast, showModal, closeModal } from "../components.js";
import {
  getLocalGuild,
  saveLocalGuild,
  clearLocalGuild,
  calcGuildLevel,
  calcNextLevelProgress,
  calcBossHP,
  GUILD_NAME_MIN,
  GUILD_NAME_MAX,
  apiGuildCreate,
  apiGuildJoin,
  apiGuildDonate,
  apiGuildInfo,
  apiGuildBossAttack,
  apiGuildKick,
  isWarActive,
  apiGuildWarStatus,
  apiGuildWarRanking,
  attackGuild,
} from "../../systems/guild.js";
import { saveToLocal } from "../../systems/save.js";

function ensureGuildState(app) {
  app._guild = app._guild || {
    guildData: null,
    loading: false,
    error: null,
    warData: null,
    warLoading: false,
    rankingData: null,
  };
  if (!app._guild.guildData) {
    const cached = getLocalGuild();
    if (cached?.name) {
      app._guild.guildData = cached;
    }
  }
}

function clearGuildNotice(app) {
  app._guildNotice = null;
  app._guildRetry = null;
}

function setGuildNotice(app, type, title, message, retry = null) {
  app._guildNotice = { type, title, message, updatedAt: Date.now() };
  app._guildRetry = retry;
}

function renderGuildNotice(app) {
  const notice = app._guildNotice;
  if (!notice) return "";
  const accent = notice.type === "error" ? "#f87171" : notice.type === "success" ? "#4ade80" : "#fbbf24";
  return `<div class="summary-card" style="margin:8px 12px 0;padding:10px 12px;border-left:4px solid ${accent}">
    <div style="font-size:12px;color:${accent};font-weight:700">${notice.title}</div>
    <div style="font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.6">${notice.message}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${app._guildRetry ? `<button class="text-button" type="button" data-action="guild-retry-last" style="padding:6px 12px">重试刚才操作</button>` : ""}
      <button class="text-button" type="button" data-action="refresh-guild" style="padding:6px 12px">刷新公会</button>
    </div>
  </div>`;
}

function getDeviceId() {
  try {
    return JSON.parse(localStorage.getItem("shuihu_account_v1") || "{}").deviceId || "guest";
  } catch {
    return "guest";
  }
}

function renderGuildLanding(app) {
  return `<section class="panel">
    <div class="panel-heading"><h2>公会</h2></div>
    ${renderGuildNotice(app)}
    <div style="padding:16px;text-align:center">
      <p style="color:#888;margin-bottom:12px">你还没有加入公会</p>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        <button class="primary-action" type="button" data-action="guild-show-create">创建公会</button>
        <button class="text-button" type="button" data-action="guild-show-join">加入公会</button>
      </div>
    </div>
  </section>`;
}

function renderBossStatus(guild) {
  const totalContribution = guild.totalContribution || 0;
  const maxHp = guild.bossMaxHP || calcBossHP(totalContribution);
  const hp = guild.bossHP ?? maxHp;
  const alive = hp > 0;
  const pct = maxHp > 0 ? Math.max(0, Math.round((hp / maxHp) * 100)) : 0;
  const barColor = alive ? (pct > 50 ? "#4ade80" : pct > 20 ? "#fbbf24" : "#ef4444") : "#64748b";

  if (!alive) {
    return `<div>
      <p style="color:#4ade80;font-size:14px;font-weight:700">Boss 已击败，全员奖励已发放</p>
      <p style="color:#94a3b8;font-size:12px;margin-top:4px">Boss 将在下一个周期重置。</p>
    </div>`;
  }

  return `<div>
    <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:4px">
      <span>Boss HP</span>
      <span style="color:${barColor}">${fmt(hp)}/${fmt(maxHp)}</span>
    </div>
    <div style="height:8px;background:#1f2937;border-radius:999px;overflow:hidden;margin-bottom:8px">
      <div style="height:100%;width:${pct}%;background:${barColor}"></div>
    </div>
    <button class="primary-action" type="button" data-action="guild-boss-attack" style="width:100%">攻击 Boss（消耗 1 体力）</button>
  </div>`;
}

function renderWarCard(app) {
  const war = app._guild.warData;
  if (app._guild.warLoading) {
    return `<div style="padding:8px 12px;border-top:1px solid #333;margin-top:8px">
      <div class="panel-heading"><h3>公会战</h3></div>
      <p style="text-align:center;color:#888;padding:16px">加载战况中...</p>
    </div>`;
  }
  if (!war || !war.inGuild) {
    return `<div style="padding:8px 12px;border-top:1px solid #333;margin-top:8px">
      <div class="panel-heading"><h3>公会战</h3></div>
      <p style="text-align:center;color:#fbbf24;padding:12px;font-size:13px">${war?.message || "当前公会战进行中，加入公会后即可参与。"}</p>
      <div style="text-align:center">
        <button class="text-button" type="button" data-action="war-refresh" style="font-size:12px">刷新战况</button>
      </div>
    </div>`;
  }

  const remaining = war.remainingAttacks || 0;
  const disabled = remaining <= 0;
  const members = (war.memberDamages || []).slice(0, 8).map((member, index) => `<div style="display:flex;justify-content:space-between;padding:4px 8px;font-size:12px;${index < 3 ? "background:rgba(251,191,36,0.08);border-radius:4px;" : ""}">
    <span>${index + 1}. ${member.playerName || member.deviceId}</span>
    <span style="color:#fbbf24">${fmt(member.damage)} 伤害</span>
  </div>`).join("") || `<p style="color:#888;font-size:12px;text-align:center">暂无贡献记录</p>`;

  return `<div style="padding:8px 12px;border-top:1px solid #333;margin-top:8px">
    <div class="panel-heading" style="display:flex;justify-content:space-between;align-items:center">
      <h3>公会战</h3>
      <div style="display:flex;gap:8px">
        <button class="text-button" type="button" data-action="war-refresh" style="font-size:11px">刷新</button>
        <button class="text-button" type="button" data-action="war-ranking" style="font-size:11px">全服排名</button>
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
    <div style="display:flex;justify-content:center;gap:16px;font-size:12px;color:#94a3b8;margin-bottom:8px">
      <span>我的伤害：<b style="color:#fbbf24">${fmt(war.myDamage || 0)}</b></span>
      <span>剩余次数：<b style="color:${disabled ? "#ef4444" : "#4ade80"}">${remaining}/2</b></span>
    </div>
    <div style="text-align:center;margin-bottom:8px">
      <button class="primary-action" type="button" data-action="guildwar-attack" style="width:80%;${disabled ? "opacity:0.4;cursor:not-allowed" : ""}" ${disabled ? "disabled" : ""}>进攻对方公会</button>
    </div>
    <div class="panel-heading" style="border-top:1px solid #333;padding-top:6px"><h4 style="font-size:13px">我方贡献榜</h4></div>
    <div style="padding:4px 0;max-height:200px;overflow-y:auto">${members}</div>
  </div>`;
}

function renderRankingModal(app) {
  const ranking = app._guild.rankingData;
  if (!ranking?.rankings?.length) {
    return `<p style="text-align:center;color:#888;padding:16px">暂无排名数据</p>`;
  }
  return `<div style="padding:8px 0">
    ${(ranking.rankings || []).map((item) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;font-size:12px;${item.rank <= 3 ? "background:rgba(251,191,36,0.08);border-radius:4px;" : ""};margin-bottom:2px">
      <div>
        <span style="margin-right:6px">${item.rank}</span>
        <span style="font-weight:700">${item.guildName}</span>
        <span style="color:#888;font-size:11px">(${item.members}人)</span>
      </div>
      <div style="color:#fbbf24">${fmt(item.score)}</div>
    </div>`).join("")}
  </div>`;
}

function renderGuildDetail(app, guild) {
  const deviceId = getDeviceId();
  const leaderId = (guild.members || []).find((member) => member.role === "owner")?.deviceId || "";
  const isLeader = leaderId === deviceId;
  const myMember = (guild.members || []).find((member) => member.deviceId === deviceId);
  const totalContribution = guild.totalContribution || 0;
  const myContribution = myMember?.contribution || 0;
  const guildLevel = calcGuildLevel(totalContribution);
  const progress = calcNextLevelProgress(totalContribution);
  const membersHtml = [...(guild.members || [])]
    .sort((a, b) => (b.contribution || 0) - (a.contribution || 0))
    .map((member, index) => {
      const isMe = member.deviceId === deviceId;
      const canKick = isLeader && !isMe;
      return `<article class="hero-card" style="${isMe ? "border-left:3px solid #fbbf24;background:rgba(251,191,36,0.08);" : ""};margin-bottom:6px;padding:8px 12px">
        <div class="avatar" style="background:${index < 3 ? "#fbbf24" : "#374151"};color:${index < 3 ? "#000" : "#fff"};font-size:11px;min-width:24px;text-align:center">${index + 1}</div>
        <div class="card-body">
          <div class="name-line" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <strong>${member.playerName || member.name || member.deviceId}</strong>
            ${member.deviceId === leaderId ? `<span style="font-size:11px;color:#fbbf24">会长</span>` : ""}
            ${canKick ? `<button class="small-button" type="button" data-action="guild-kick" data-target="${member.deviceId}" style="font-size:10px;padding:2px 6px;background:#ef4444;color:#fff;border:none;border-radius:3px;cursor:pointer">移出</button>` : ""}
          </div>
          <div class="stat-line"><span>贡献 ${fmt(member.contribution || 0)}</span></div>
        </div>
      </article>`;
    }).join("");

  return `<section class="panel guild-panel">
    <div class="panel-heading">
      <h2>公会 · ${guild.name}</h2>
      <button class="text-button" type="button" data-action="refresh-guild" style="font-size:11px">刷新</button>
    </div>
    ${renderGuildNotice(app)}
    <div style="padding:4px 12px">
      <div style="display:flex;gap:12px;margin-bottom:8px;flex-wrap:wrap;align-items:center">
        <span style="background:#1e293b;padding:4px 10px;border-radius:4px;font-size:13px">Lv.${guildLevel}</span>
        <span style="background:#1e293b;padding:4px 10px;border-radius:4px;font-size:13px">成员 ${(guild.members || []).length} 人</span>
        <span style="background:#1e293b;padding:4px 10px;border-radius:4px;font-size:13px">总贡献 ${fmt(totalContribution)}</span>
        <span style="background:#1e293b;padding:4px 10px;border-radius:4px;font-size:13px">我的贡献 ${fmt(myContribution)}</span>
      </div>
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:2px">
          <span>Lv.${guildLevel} -> Lv.${guildLevel + 1}</span>
          <span>${fmt(progress.current)}/${fmt(progress.required)}</span>
        </div>
        <div style="height:6px;background:#333;border-radius:3px;overflow:hidden">
          <div style="height:100%;width:${progress.pct}%;background:linear-gradient(90deg,#fbbf24,#f59e0b)"></div>
        </div>
      </div>
    </div>
    ${myMember ? `<div style="padding:12px 12px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="primary-action" type="button" data-action="guild-donate" style="flex:1">全部银两捐赠</button>
      <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="1000" style="font-size:11px">捐 1000</button>
      <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="5000" style="font-size:11px">捐 5000</button>
      <button class="text-button" type="button" data-action="guild-donate-preset" data-amount="10000" style="font-size:11px">捐 10000</button>
    </div>` : ""}
    ${isWarActive() ? renderWarCard(app) : ""}
    <div class="panel-heading" style="border-top:1px solid #333;margin-top:8px;padding-top:8px"><h3>公会 Boss</h3></div>
    <div style="padding:4px 12px 12px">${renderBossStatus(guild)}</div>
    <div class="panel-heading" style="border-top:1px solid #333;padding-top:8px"><h3>贡献榜</h3></div>
    <div style="padding:4px 12px">${membersHtml}</div>
    <div style="padding:8px 12px 0;text-align:right">
      <button class="text-button" type="button" data-action="guild-leave" style="color:#f87171">退出公会</button>
    </div>
  </section>`;
}

export function renderGuild(state, app) {
  ensureGuildState(app);
  const guild = app._guild.guildData;
  if (app._guild.loading) {
    return `<section class="panel">
      <div class="panel-heading"><h2>公会</h2></div>
      ${renderGuildNotice(app)}
      <p style="padding:32px;text-align:center;color:#888">加载中...</p>
    </section>`;
  }
  if (app._guild.error) {
    return `<section class="panel">
      <div class="panel-heading"><h2>公会</h2></div>
      ${renderGuildNotice(app)}
      <p style="padding:24px;text-align:center;color:#f87171">加载失败：${app._guild.error}</p>
      <div style="text-align:center;padding-bottom:16px">
        <button class="primary-action" type="button" data-action="refresh-guild">重新加载</button>
      </div>
    </section>`;
  }
  if (!guild) {
    return renderGuildLanding(app);
  }
  return renderGuildDetail(app, guild);
}

export function handleGuildShowCreate(app) {
  showModal(app, {
    title: "创建公会",
    body: `<div style="padding:12px 0">
      <p style="color:#888;font-size:12px;margin-bottom:8px">公会名需要 ${GUILD_NAME_MIN}-${GUILD_NAME_MAX} 个汉字</p>
      <input id="guild-create-name" type="text" placeholder="输入公会名" maxlength="${GUILD_NAME_MAX}"
        style="width:100%;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:14px;box-sizing:border-box" />
      <p id="guild-create-hint" style="color:#ef4444;font-size:11px;margin-top:4px;display:none"></p>
    </div>`,
    buttons: [
      { text: "取消", class: "text-button", action: () => handleGuildCancelCreate(app) },
      {
        text: "创建",
        class: "primary-action",
        action: () => {
          const input = document.getElementById("guild-create-name");
          const hint = document.getElementById("guild-create-hint");
          const name = input?.value.trim() || "";
          const cnCount = (name.match(/[\u4e00-\u9fff]/g) || []).length;
          if (cnCount < GUILD_NAME_MIN || cnCount > GUILD_NAME_MAX) {
            if (hint) {
              hint.style.display = "block";
              hint.textContent = `公会名需要 ${GUILD_NAME_MIN}-${GUILD_NAME_MAX} 个汉字，当前 ${cnCount} 个。`;
            }
            return;
          }
          handleGuildCreate(app, name);
        },
      },
    ],
  });
}

export function handleGuildShowJoin(app) {
  showModal(app, {
    title: "加入公会",
    body: `<div style="padding:12px 0">
      <p style="color:#888;font-size:12px;margin-bottom:8px">输入公会名称加入已有公会</p>
      <input id="guild-join-id" type="text" placeholder="输入公会名称"
        style="width:100%;padding:8px 12px;background:#1f2937;border:1px solid #374151;border-radius:6px;color:#e2e8f0;font-size:14px;box-sizing:border-box" />
    </div>`,
    buttons: [
      { text: "取消", class: "text-button", action: () => handleGuildCancelCreate(app) },
      {
        text: "加入",
        class: "primary-action",
        action: () => {
          const input = document.getElementById("guild-join-id");
          const guildName = input?.value.trim() || "";
          if (!guildName) {
            showToast(app, "请输入公会名称");
            return;
          }
          handleGuildJoin(app, guildName);
        },
      },
    ],
  });
}

export function handleGuildCancelCreate(app) {
  closeModal(app);
}

export async function handleGuildCreate(app, name) {
  try {
    const result = await apiGuildCreate(name);
    app._guild.guildData = result.data;
    saveLocalGuild(result.data);
    clearGuildNotice(app);
    closeModal(app);
    app.render();
    showToast(app, `公会「${name}」创建成功`);
  } catch (error) {
    setGuildNotice(app, "error", "创建公会失败", error.message || "请稍后重试。", { action: "create", name });
    app.render();
    showToast(app, `创建失败：${error.message}`);
  }
}

async function handleGuildJoin(app, guildName) {
  try {
    const result = await apiGuildJoin(guildName);
    app._guild.guildData = result.data;
    saveLocalGuild(result.data);
    clearGuildNotice(app);
    closeModal(app);
    app.render();
    showToast(app, "加入公会成功");
  } catch (error) {
    setGuildNotice(app, "error", "加入公会失败", error.message || "请稍后重试。", { action: "join", guildName });
    app.render();
    showToast(app, `加入失败：${error.message}`);
  }
}

export async function handleGuildDonate(app) {
  const silver = app.state.resources?.silver || 0;
  if (silver < 1000) {
    showToast(app, "银两不足，至少需要 1000");
    return;
  }
  try {
    const result = await apiGuildDonate(silver);
    app.state = { ...app.state, resources: { ...app.state.resources, silver: 0 } };
    saveToLocal(app.state);
    app._guild.guildData = result.data;
    clearGuildNotice(app);
    app.render();
    showToast(app, `捐赠成功，贡献 +${result.data.contribution || Math.floor(silver / 1000)}`);
  } catch (error) {
    setGuildNotice(app, "error", "公会捐赠失败", error.message || "请稍后重试。", { action: "donate-all" });
    app.render();
    showToast(app, `捐赠失败：${error.message}`);
  }
}

export async function handleGuildDonatePreset(app, amount) {
  if ((app.state.resources?.silver || 0) < amount) {
    showToast(app, "银两不足");
    return;
  }
  try {
    const result = await apiGuildDonate(amount);
    app.state = {
      ...app.state,
      resources: { ...app.state.resources, silver: (app.state.resources?.silver || 0) - amount },
    };
    saveToLocal(app.state);
    app._guild.guildData = result.data;
    clearGuildNotice(app);
    app.render();
    showToast(app, `捐赠成功，贡献 +${result.data.contribution || Math.floor(amount / 1000)}`);
  } catch (error) {
    setGuildNotice(app, "error", "定额捐赠失败", error.message || "请稍后重试。", { action: "donate-preset", amount });
    app.render();
    showToast(app, `捐赠失败：${error.message}`);
  }
}

export async function handleGuildBossAttack(app) {
  if ((app.state.resources?.stamina || 0) < 1) {
    showToast(app, "体力不足");
    return;
  }
  try {
    const result = await apiGuildBossAttack(app.state.team?.[0]?.atk || 100);
    app._guild.guildData = result.data;
    app.state = {
      ...app.state,
      resources: { ...app.state.resources, stamina: (app.state.resources?.stamina || 0) - 1 },
    };
    saveToLocal(app.state);
    clearGuildNotice(app);
    app.render();
    showToast(app, result.data.killed ? "Boss 已被击败，全员奖励已发放" : `造成 ${result.data.damage} 点伤害`);
  } catch (error) {
    setGuildNotice(app, "error", "公会 Boss 攻击失败", error.message || "请稍后重试。", { action: "boss-attack" });
    app.render();
    showToast(app, `攻击失败：${error.message}`);
  }
}

export async function handleGuildKick(app, targetDeviceId) {
  try {
    const result = await apiGuildKick(targetDeviceId);
    app._guild.guildData = result.data;
    clearGuildNotice(app);
    app.render();
    showToast(app, "成员已移出");
  } catch (error) {
    setGuildNotice(app, "error", "移出成员失败", error.message || "请稍后重试。", { action: "kick", targetDeviceId });
    app.render();
    showToast(app, `移出失败：${error.message}`);
  }
}

export async function handleGuildLeave(app) {
  clearLocalGuild();
  app._guild.guildData = null;
  clearGuildNotice(app);
  app.render();
  showToast(app, "已退出公会");
}

export async function handleRefreshGuild(app) {
  ensureGuildState(app);
  app._guild.loading = true;
  app._guild.error = null;
  app.render();

  try {
    const result = await apiGuildInfo();
    app._guild.guildData = result.data;
    if (result.data?.name) saveLocalGuild(result.data);
    app._guild.loading = false;
    clearGuildNotice(app);
  } catch (error) {
    const cached = getLocalGuild();
    app._guild.loading = false;
    app._guild.guildData = cached?.name ? cached : app._guild.guildData;
    app._guild.error = cached?.name ? null : (error.message || "请稍后重试。");
    if (cached?.name) {
      setGuildNotice(app, "warning", "公会数据刷新失败", `已回退到本地缓存。${error.message || ""}`, { action: "refresh" });
    } else {
      setGuildNotice(app, "error", "公会数据刷新失败", error.message || "请稍后重试。", { action: "refresh" });
    }
  }

  if (isWarActive()) {
    await handleWarRefresh(app);
    return;
  }
  app.render();
}

export async function handleWarRefresh(app) {
  ensureGuildState(app);
  app._guild.warLoading = true;
  app.render();
  try {
    const result = await apiGuildWarStatus();
    app._guild.warData = result.data;
    app._guild.warLoading = false;
    clearGuildNotice(app);
  } catch (error) {
    app._guild.warLoading = false;
    app._guild.warData = { active: isWarActive(), message: error.message || "请稍后重试。" };
    setGuildNotice(app, "warning", "公会战刷新失败", `已保留当前战况展示。${error.message || ""}`, { action: "war-refresh" });
  }
  app.render();
}

export async function handleGuildWarAttack(app) {
  try {
    const team = app.state.team || [];
    if (!team.length) {
      showToast(app, "请先配置出战阵容");
      return;
    }
    const war = app._guild.warData;
    if (!war?.opponentGuild) {
      showToast(app, "暂无对战公会");
      return;
    }
    const result = await attackGuild(war.opponentGuild, team);
    const updated = await apiGuildWarStatus();
    app._guild.warData = updated.data;
    clearGuildNotice(app);
    app.render();
    showToast(app, `造成 ${result.data.damage} 点伤害${result.data.victory ? "，成功击败对手" : ""}`);
  } catch (error) {
    setGuildNotice(app, "error", "公会战进攻失败", error.message || "请稍后重试。", { action: "war-attack" });
    app.render();
    showToast(app, `进攻失败：${error.message}`);
  }
}

export async function handleWarRanking(app) {
  try {
    const result = await apiGuildWarRanking();
    app._guild.rankingData = result.data;
    clearGuildNotice(app);
    showModal(app, {
      title: "公会战 · 全服排名",
      body: renderRankingModal(app),
      buttons: [{ text: "关闭", class: "text-button", action: () => closeModal(app) }],
    });
  } catch (error) {
    setGuildNotice(app, "error", "获取公会战排名失败", error.message || "请稍后重试。", { action: "war-ranking" });
    app.render();
    showToast(app, `获取排名失败：${error.message}`);
  }
}

export async function handleRetryGuildAction(app) {
  const retry = app._guildRetry;
  if (!retry?.action) {
    showToast(app, "当前没有可重试的公会操作");
    return;
  }
  if (retry.action === "create") {
    await handleGuildCreate(app, retry.name);
    return;
  }
  if (retry.action === "join") {
    await handleGuildJoin(app, retry.guildName);
    return;
  }
  if (retry.action === "donate-all") {
    await handleGuildDonate(app);
    return;
  }
  if (retry.action === "donate-preset") {
    await handleGuildDonatePreset(app, retry.amount);
    return;
  }
  if (retry.action === "boss-attack") {
    await handleGuildBossAttack(app);
    return;
  }
  if (retry.action === "kick") {
    await handleGuildKick(app, retry.targetDeviceId);
    return;
  }
  if (retry.action === "refresh") {
    await handleRefreshGuild(app);
    return;
  }
  if (retry.action === "war-refresh") {
    await handleWarRefresh(app);
    return;
  }
  if (retry.action === "war-attack") {
    await handleGuildWarAttack(app);
    return;
  }
  if (retry.action === "war-ranking") {
    await handleWarRanking(app);
  }
}
