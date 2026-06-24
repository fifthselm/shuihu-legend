// 姘存祾濂芥眽浼?V1.5.6 鈥?浜嬩欢缁戝畾绯荤粺
import { showToast, showModal, closeModal, fmt,
         getCheckinState, saveCheckinState, getRecruitPool, QUALITY_TEXT }
  from "./components.js";
import { doBattleTick, startAuto, stopAuto, toggleSpeed } from "./panels/battle.js";
import { setHeroSort } from "./panels/heroes.js";
import { addRewards, spendSilver, getHeroes, getEquipment, upgradeHero, equipItem,
         unequipItem, recruitHero, enhanceEquipment, starUpHero,
         activateMonthlyCard, activateLifetimeCard, getBattleLogs }
  from "../systems/state.js";
import { previewReforge, applyReforge, getReforgeCost, getReforgeHistory } from "../systems/reforge.js";
import { previewEnchant, applyEnchant, getEnchantCost, getEnchant, canEnchant, ENCHANT_STONE_TYPES, getStoneCount, getBreakthrough, needsBreakthrough, getBreakthroughCost, previewBreakthrough, applyBreakthrough } from "../systems/enchant.js";
import { calculateIdleReward } from "../systems/idle.js";
import { exportSave, saveToLocal } from "../systems/save.js";
import { exportCurrentSave, importSaveToApp, loadCloudSaveToApp } from "../systems/saveBootstrap.js";
import { uploadSave, getRankings } from "../systems/network.js";
import { upgradeBuilding, getUpgradeCost, getBuildings } from "../systems/buildings.js";
import { getPlayerPets, upgradePet, synthesizePets, equipPet, unequipPet }
  from "../systems/pets.js";
import { track } from "../systems/analytics.js";
import { addSaveLog } from "../systems/account.js";
import { generateNPCExchange, acceptExchange, rejectExchange } from "../systems/exchange.js";
import { getScoreboardKey, getBossById, generateBossBattle, advanceBossRound, calcBossDamage, initBossCombat, getDailyAttempts, getMaxRounds } from "../systems/worldBoss.js";
import { setFormation, assignSlot, clearSlot } from "../systems/formation.js";
import { handleBioSelectHero, handleBioBackToList, handleBioChallenge, handleBioCloseCombat } from "./panels/biography.js";
import { handleCouncilStart, handleCouncilChoose, handleCouncilContinue, handleCouncilBack, handleCouncilToggleHistory } from "./panels/council.js";
import { handleTreasureOpen, handleTreasureContinue, handleTreasureStop, handleTreasureClose } from "./panels/treasure.js";
import { handleClaimEventReward } from "./panels/events.js";
import { handleSaveDefense, handleFindMatch, handleStartPvpBattle, handleRefreshDefense } from "./panels/pvp.js";
import { claimMilestone } from "../systems/milestones.js";
import { claimReward as dqClaimReward, addUpgradeProgress, checkQuestCompletion, getDailyQuests } from "../systems/dailyQuests.js";
import { claimAchievement } from "../systems/achievements.js";
import { handleToggleMail, handleClaimMail, handleClaimAllMail } from "./panels/mail.js";
import { sendMail } from "../systems/mail.js";
import { handleChallengeDaily, handleChallengeBoss, handleClaimBossReward } from "./panels/dungeon.js";
import { openFragmentPack as shopOpenFragmentPack } from "../systems/shop.js";
import {
  continuePendingPayment,
  dismissPaymentResult,
  purchaseCommercialProduct,
  reconcileCommercialOrder,
  refreshCommercialData,
  setPreferredPaymentProvider,
} from "../systems/commerce.js";
import { useStaminaPotion, useFragmentPack } from "../systems/bag.js";
import { handleBagCategory } from "./panels/bag.js";
import {
  handleClaimBattlePassReward, handleActivatePremium,
} from "./panels/battlePass.js";
import { handleGuildShowCreate, handleGuildShowJoin, handleGuildCancelCreate, handleGuildCreate,
  handleGuildDonate, handleGuildDonatePreset, handleGuildBossAttack, handleGuildKick,
  handleGuildLeave, handleRefreshGuild,
  handleWarRefresh, handleGuildWarAttack, handleWarRanking, handleRetryGuildAction,
} from "./panels/guild.js";
import { equipSkin, getHeroSkin, getSkins } from "../systems/skins.js";
import { canRebirth, doRebirth, calcRebirthReward } from "../systems/rebirth.js";
import {
  handleFriendSearch, handleFriendAdd, handleFriendGift,
  handleFriendRemove, handleRefreshFriends, handleRetryFriendAction,
} from "./panels/friends.js";
import { handleChatChannel, handleChatSend, refreshChatChannel, retryChatSend } from "./panels/chat.js";
import { getStoryChapter, getStoryList, isStoryTrigger, isStoryRead, markStoryRead, applyStoryReward } from "../systems/story.js";
import { showStoryModal } from "./panels/battle.js";
import { addVipExp } from "../systems/vip.js";
import { canFuse, getFuseCost, previewFuse, applyFuse, getQualityText, getQualityOrder } from "../systems/equipFusion.js";
import { canSmelt, getSmeltCost, getSmeltQualityText, previewSmelt, executeSmelt } from "../systems/equipSmelt.js";
import { canPrestige, calculatePrestigeValue, executePrestige, buyPrestigeItem, executeRecallChoice, PRESTIGE_UNLOCK_STAGE, PRESTIGE_UNLOCK_LEVEL } from "../systems/prestige.js";

function applyVipExp(app, next, cost) {
  if (!cost || cost <= 0) return next;
  const withVip = addVipExp(next, cost);
  if (withVip._vipLevelUp && withVip._vipLevelUp.to > withVip._vipLevelUp.from) {
    showToast(app, `VIP 升级：${withVip._vipLevelUp.from} -> ${withVip._vipLevelUp.to}`, 3000);
  }
  return withVip;
}

const ACTION_HANDLERS = {};

function formatCloudSummaryValue(value, fallback = "-") {
  return value === undefined || value === null || value === "" ? fallback : value;
}

function formatCloudSummaryTime(value) {
  if (!value) return "未记录";
  try {
    return new Date(value).toLocaleString("zh-CN");
  } catch (_error) {
    return "未记录";
  }
}

function renderConflictSummaryHtml(title, summary = {}) {
  return `<article class="cloud-conflict-modal__summary">
    <h3>${title}</h3>
    <dl class="cloud-conflict-modal__metrics">
      <div><dt>章节</dt><dd>${formatCloudSummaryValue(summary.stageId ?? summary.highestStageCleared)}</dd></div>
      <div><dt>等级</dt><dd>${formatCloudSummaryValue(summary.level)}</dd></div>
      <div><dt>战力</dt><dd>${formatCloudSummaryValue(summary.power)}</dd></div>
      <div><dt>银两</dt><dd>${formatCloudSummaryValue(summary.silver)}</dd></div>
      <div><dt>好汉数</dt><dd>${formatCloudSummaryValue(summary.heroCount)}</dd></div>
      <div><dt>版本</dt><dd>${formatCloudSummaryValue(summary.saveVersion)}</dd></div>
      <div><dt>时间</dt><dd>${formatCloudSummaryTime(summary.updatedAt)}</dd></div>
    </dl>
  </article>`;
}

function setCloudNotice(app, type, title, message) {
  app.cloudActionNotice = { type, title, message, time: Date.now() };
}

function openCloudConflictDialog(app) {
  const conflict = app.cloudConflict;
  if (!conflict) return;
  showModal(app, {
    title: "云存档冲突",
    theme: "warning",
    body: `<div class="cloud-conflict-modal">
      <p class="cloud-conflict-modal__intro">服务器检测到云端版本领先于本地版本。请选择要保留的存档来源。</p>
      <div class="cloud-conflict-grid">
        ${renderConflictSummaryHtml("本地存档", conflict.localSummary)}
        ${renderConflictSummaryHtml("云端存档", conflict.serverSummary)}
      </div>
      <p class="cloud-conflict-modal__footnote">保留本地会按当前本地进度再次上传。加载云端会立刻用云端内容覆盖当前本地存档。</p>
    </div>`,
    buttons: [
      { text: "稍后处理", class: "secondary-btn", action: () => {} },
      { text: "保留本地并重试上传", class: "primary-action", action: () => ACTION_HANDLERS["cloud-conflict-resolve-local"](app) },
      { text: "加载云端覆盖本地", class: "danger-action", action: () => ACTION_HANDLERS["cloud-conflict-load-server"](app) },
    ],
  });
}

export function bindEvents(app) {
  // ===== 绉婚櫎鏃х殑浜嬩欢鐩戝惉鍣紝闃叉閲嶅缁戝畾锛堝悓鏃堕伩鍏嶉噸寤篈CTION_HANDLERS锛?=====
  if (app._delegatedBound) return;
  app._delegatedBound = true;

  // ===== Action 鏄犲皠琛?=====

  // start锛堝惎鍔ㄦ父鎴忥級
  ACTION_HANDLERS['start'] = (app, btn) => {
    btn.disabled = true;
    app.start();
    btn.disabled = false;
    setTimeout(() => {
      const stage = app.state.progress?.currentStageId || 1;
      if (isStoryTrigger(stage)) {
        const chapter = getStoryChapter(stage);
        if (chapter && !isStoryRead(app.state, chapter.id)) {
          const ns = applyStoryReward(app.state, stage);
          app.setState(markStoryRead(ns, chapter.id));
          saveToLocal(app.state);
          showStoryModal(app, chapter, stage);
        }
      }
    }, 600);
  };

  // battle-tick锛堟墜鍔ㄦ帹杩涳級鈥?淇濈暀鍏煎
  ACTION_HANDLERS['battle-tick'] = (app) => { doBattleTick(app, false); };

  // battle-auto锛堝垏鎹㈣嚜鍔級
  ACTION_HANDLERS['battle-auto'] = (app, btn) => {
    if (app.state.battle?.status === "auto") { stopAuto(app); app.render(); }
    else { app.state.battle.status = "auto"; btn.classList.add("is-active"); startAuto(app); }
  };

  // stage-prev锛堝洖鍒颁笂涓€鍏虫寕鏈猴級
  ACTION_HANDLERS['stage-prev'] = (app) => {
    stopAuto(app);
    const currentStage = app.state.progress?.currentStageId || 1;
    const prev = Math.max(1, currentStage - 1);
    app.state.progress = { ...app.state.progress, currentStageId: prev };
    app.state.battle = {}; // 閲嶇疆鎴樻枟鐘舵€?    saveToLocal(app.state);
    app.render();
    showToast(app, `回到第 ${prev} 关挂机`);
  };

  // stage-next锛堣繘鍏ヤ笅涓€鍏筹級
  ACTION_HANDLERS['stage-next'] = (app) => {
    stopAuto(app);
    const currentStage = app.state.progress?.currentStageId || 1;
    const next = currentStage + 1;
    app.state.progress = { ...app.state.progress, currentStageId: next };
    app.state.battle = {};
    saveToLocal(app.state);
    app.render();
  };

  // stage-jump
  ACTION_HANDLERS['stage-jump'] = (app) => {
    const input = document.getElementById('stage-jump-input');
    if (!input) return;
    const target = parseInt(input.value, 10);
    if (isNaN(target) || target < 1) return;
    const maxStage = app.state.progress?.highestStageCleared || 1;
    const stage = Math.min(target, maxStage);
    stopAuto(app);
    app.state.progress = { ...app.state.progress, currentStageId: stage };
    app.state.battle = {};
    saveToLocal(app.state);
    app.render();
    showToast(app, `跳转至第 ${stage} 关`);
  };

  // battle-speed锛堝€嶉€熷垏鎹級
  ACTION_HANDLERS['battle-speed'] = (app) => { toggleSpeed(app); };

  // toggle-battle-speed锛圚eader涓婁笅鏂囨搷浣滄爮锛氬€嶉€熷垏鎹級
  ACTION_HANDLERS['toggle-battle-speed'] = (app) => { toggleSpeed(app); };

  // toggle-auto-battle锛圚eader涓婁笅鏂囨搷浣滄爮锛氳嚜鍔ㄦ垬鏂楋級
  ACTION_HANDLERS['toggle-auto-battle'] = (app, btn) => {
    if (app.state.battle?.status === "auto") { stopAuto(app); }
    else { app.state.battle.status = "auto"; btn.classList.add("is-active"); startAuto(app); }
  };

  // claim-idle锛堥鍙栫绾挎敹鐩婏級
  ACTION_HANDLERS['claim-idle'] = (app) => {
    const offlineMs = Date.now() - (app.state.idle?.lastTickAt || Date.now());
    const result = calculateIdleReward(app.state, offlineMs);
    const next = addRewards(app.state, { silver: result.silver || 0, grain: result.grain || 0 });
    next.idle = { ...next.idle, lastTickAt: Date.now(), offlineMinutes: 0 };
    // 杩借釜閾朵袱缁熻
    if (result.silver) {
      if (!next.stats) next.stats = { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 };
      next.stats.totalSilverEarned = (next.stats.totalSilverEarned || 0) + (result.silver || 0);
    }
    app.setState(next);
    saveToLocal(app.state);
    const events = (result.events || []).map((e) => e.text || e).join("；");
    app.addBattleLog(`领取离线收益：银两 x${fmt(result.silver || 0)}、粮草 x${result.grain || 0}${events ? `、${events}` : ""}`);
    track("idle_claim", { silver: result.silver, offlineMin: Math.floor(offlineMs / 60000) });
  };

  // activate-monthly-card锛堟縺娲绘湀鍗★級
  ACTION_HANDLERS['activate-monthly-card'] = (app) => {
    if (app.state.player.monthlyCard) { app.addBattleLog("月卡已激活，无需重复开通。"); return; }
    const next = activateMonthlyCard(app.state);
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog("鏈堝崱婵€娲绘垚鍔燂紒閾朵袱鎸傛満鏀剁泭 +50%锛屾湁鏁堟湡30澶╋紒");
  };

  // activate-lifetime-card
  ACTION_HANDLERS['activate-lifetime-card'] = (app) => {
    if (app.state.player.lifetimeCard) { app.addBattleLog("终身卡已激活，无需重复开通。"); return; }
    const next = activateLifetimeCard(app.state);
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog("缁堣韩鍗℃縺娲绘垚鍔燂紒閾朵袱鎸傛満鏀剁泭 +30%锛屾案涔呮湁鏁堬紒");
  };

  // upgrade-hero锛堝ソ姹夊崌绾э級
  ACTION_HANDLERS['upgrade-hero'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    if (!hero) return;
    const oldLevel = hero.level || 1;
    const oldPower = hero.power || 0;
    const cost = (hero.level || 1) * 50;
    if (app.state.resources.silver < cost) { showToast(app, "银两不足，无法升级"); return; }
    const next = upgradeHero(spendSilver(app.state, cost), heroId);
    if (next) {
      const withVip = applyVipExp(app, next, cost); app.setState(withVip); saveToLocal(app.state);
      const updatedHero = getHeroes(app.state).find(h => h.id === heroId);
      const newLevel = updatedHero?.level || (oldLevel + 1);
      const newPower = updatedHero?.power || 0;
      const powerGain = newPower - oldPower;
      showToast(app, `${hero.name} 升至 Lv.${newLevel}，战力 +${powerGain}`);
      track("hero_upgrade", { hero: heroId, level: newLevel }); addUpgradeProgress();
    } else {
      showToast(app, "银两不足，无法升级");
    }
  };

  // upgrade-hero-x10锛堝ソ姹夊崌10绾э級
  ACTION_HANDLERS['upgrade-hero-x10'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    let state = app.state;
    const hero = getHeroes(state).find(h => h.id === heroId);
    if (!hero) return;
    const oldLevel = hero.level || 1;
    let successCount = 0;
    for (let i = 0; i < 10; i++) {
      const curHero = getHeroes(state).find(h => h.id === heroId);
      if (!curHero) break;
      const cost = (curHero.level || 1) * 50;
      if (state.resources.silver < cost) break;
      const result = upgradeHero(spendSilver(state, cost), heroId);
      if (result) { state = result; successCount++; }
      else break;
    }
    if (successCount > 0) {
      app.setState(state); saveToLocal(app.state);
      const updatedHero = getHeroes(app.state).find(h => h.id === heroId);
      showToast(app, `${hero.name} ${oldLevel} -> ${updatedHero?.level || "?"}，连升 ${successCount} 级`);
    } else {
      showToast(app, "银两不足，无法升级");
    }
  };

  // upgrade-hero-max锛堝ソ姹夊崌婊★級
  ACTION_HANDLERS['upgrade-hero-max'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    let state = app.state;
    const hero = getHeroes(state).find(h => h.id === heroId);
    if (!hero) return;
    const oldLevel = hero.level || 1;
    let count = 0;
    while (count < 999) {
      const curHero = getHeroes(state).find(h => h.id === heroId);
      if (!curHero) break;
      const cost = (curHero.level || 1) * 50;
      if (state.resources.silver < cost) break;
      const result = upgradeHero(spendSilver(state, cost), heroId);
      if (result) { state = result; count++; }
      else break;
    }
    if (count > 0) {
      app.setState(state); saveToLocal(app.state);
      const updatedHero = getHeroes(app.state).find(h => h.id === heroId);
      showToast(app, `${hero.name} 连升 ${count} 级：${oldLevel} -> ${updatedHero?.level || "?"}`);
    } else {
      showToast(app, "银两不足，无法升级");
    }
  };

  // starup-hero锛堝ソ姹夊崌鏄燂級
  ACTION_HANDLERS['starup-hero'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    if (!hero || hero.star >= 6) return;
    const cost = hero.star <= 2 ? 1000 : hero.star <= 4 ? 5000 : 15000;
    const next = starUpHero(app.state, heroId);
    if (!next) { app.addBattleLog("资源不足，无法升星。"); return; }
    const withVip = applyVipExp(app, next, cost);
    app.setState(withVip); saveToLocal(app.state);
    app.addBattleLog(`${hero.name} 鍗囨槦鑷?${hero.star + 1} 鏄燂紒`); track("hero_starup", { hero: heroId, star: hero.star + 1 });
  };

  // sort-heroes锛堝ソ姹夋帓搴忥級
  ACTION_HANDLERS['sort-heroes'] = (app, btn) => {
    setHeroSort(app, btn.dataset.sortBy, btn.dataset.sortDir);
  };

  // enhance-equip锛堣澶囧己鍖栵級
  ACTION_HANDLERS['enhance-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    const cost = (equip?.level || 1) * 200;
    const next = enhanceEquipment(app.state, equipId);
    if (!next) { showToast(app, "银两不足，无法强化"); return; }
    if (next.__blocked === 'breakthrough') { showToast(app, '宸茶揪绛夌骇涓婇檺锛岄渶绐佺牬'); return; }
    const withVip = applyVipExp(app, next, cost);
    app.setState(withVip); saveToLocal(app.state);
    showToast(app, `强化成功：${equip?.name || "装备"} Lv.${equip?.level + 1 || "?"}`);
    track("equip_enhance", { equip: equipId });
  };

  // enhance-all锛堣澶囦竴閿己鍖栵級
  ACTION_HANDLERS['enhance-all'] = (app) => {
    const equips = getEquipment(app.state);
    if (!equips.length) { showToast(app, '娌℃湁鍙己鍖栫殑瑁呭'); return; }
    let state = app.state;
    let enhancedCount = 0;
    let blockedCount = 0;
    for (const eq of equips) {
      const result = enhanceEquipment(state, eq.id);
      if (result) {
        if (result.__blocked === 'breakthrough') { blockedCount++; continue; }
        state = result;
        enhancedCount++;
      } else {
        break; // 閾朵袱涓嶅灏卞仠
      }
    }
    if (enhancedCount > 0) {
      app.setState(state); saveToLocal(app.state);
      showToast(app, `${enhancedCount}浠惰澶囧凡寮哄寲`);
    } else if (blockedCount > 0) {
      showToast(app, '鎵€鏈夎澶囧凡杈句笂闄愶紝闇€绐佺牬');
    } else {
      showToast(app, "银两不足，无法强化");
    }
  };

  // reforge-equip锛堣澶囨礂鐐硷級
  ACTION_HANDLERS['reforge-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;
    const cost = getReforgeCost(equip);
    if (app.state.resources.silver < cost) { app.addBattleLog("银两不足，无法洗点。"); return; }
    const { oldAffixes, newAffixes } = previewReforge(equip);
    const oldHtml = oldAffixes.length
      ? oldAffixes.map(a => `<span style="color:#fbbf24">${a.label}</span>`).join(" ")
      : '<span style="color:#666">鏆傛棤璇嶇紑</span>';
    const newHtml = newAffixes.map(a => `<span style="color:#4ade80">${a.label}</span>`).join(" ");

    // 娲楃偧鍘嗗彶
    const history = getReforgeHistory(app.state, equipId);
    const historyHtml = history.length === 0
      ? '<p style="color:#666;text-align:center;font-size:12px;padding:4px">暂无洗炼记录</p>'
      : `<div class="card-list" style="max-height:120px;overflow-y:auto;margin-top:8px">${[...history].reverse().map((r, i) => `
        <article class="equip-card" style="flex-direction:column;align-items:flex-start;padding:4px 10px;font-size:11px">
          <p style="color:#999;margin:0">#${history.length - i} ${r.date} | 洗炼第 ${i + 1} 次</p>
          <p style="margin:2px 0;color:#fbbf24"><span style="color:#666">旧：</span>${r.oldAffixes.length ? r.oldAffixes.join(" ") : "无"}</p>
          <p style="margin:0;color:#4ade80"><span style="color:#666">鏂帮細</span>${r.newAffixes.join(' ')}</p>
        </article>`).join("")}</div>`;

    showModal(app, {
      title: `${equip.name} - 洗炼预览`,
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#888;margin-bottom:4px">当前词缀</p>
        <p style="font-size:16px;margin-bottom:12px">${oldHtml}</p>
        <p style="color:#a78bfa;font-size:20px;margin:8px 0">-> 洗炼后 -></p>
        <p style="font-size:16px;margin-bottom:12px">${newHtml}</p>
        <p style="color:#888;font-size:12px">消耗：${fmt(cost)} 银两</p>
      </div>
      <div style="border-top:1px solid #374151;margin-top:12px;padding-top:8px">
        <p style="color:#fbbf24;font-size:13px;font-weight:600;margin:0 0 6px">最近洗点</p>
        ${historyHtml}
      </div>`,
      buttons: [
        {
          text: "保留",
          class: 'secondary-btn',
          action: () => { app.addBattleLog(`保留 ${equip.name} 当前洗炼词缀。`); }
        },
        {
          text: "替换",
          class: 'primary-action',
          action: () => {
            const next = applyReforge(app.state, equipId, newAffixes);
            if (!next) { app.addBattleLog("洗炼失败。"); return; }
            const withVip = applyVipExp(app, next, cost);
            app.setState(withVip);
            saveToLocal(app.state);
            const newLabels = newAffixes.map(a => a.label).join(" ");
            app.addBattleLog(`${equip.name} 洗炼完成！新词缀：${newLabels}`);
            track("equip_reforge", { equip: equipId });
          }
        }
      ],
    });
  };

  // enchant-equip锛堣澶囩簿鐐硷級
  ACTION_HANDLERS['enchant-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;

    if (!canEnchant(equip)) { app.addBattleLog("附魔已达上限。"); return; }

    const enchant = getEnchant(equip);
    const cost = getEnchantCost(equip);

    // 鑾峰彇鍚勯檮榄旂煶搴撳瓨
    const stoneTypes = ['atk', 'hp', 'spd'];
    const stoneCounts = {};
    for (const t of stoneTypes) {
      stoneCounts[t] = getStoneCount(app.state, t);
    }

    const stoneTypeListHtml = stoneTypes.map(t => {
      const info = ENCHANT_STONE_TYPES[t];
      const count = stoneCounts[t];
      const needStones = cost.stones;
      const enoughStones = count >= needStones;
      const enoughSilver = app.state.resources.silver >= cost.silver;
      const disabled = !enoughStones || !enoughSilver;
      const style = disabled ? 'opacity:0.4;cursor:not-allowed' : 'cursor:pointer';
      return `<article class="equip-card" data-enchant-stone="${t}" style="${style};margin-bottom:6px;padding:8px 10px">
        <div class="equip-icon" style="background:linear-gradient(135deg,#c084fc,#7c3aed);font-size:18px;min-width:36px;height:36px">${info.icon}</div>
        <div class="card-body">
          <div class="name-line"><strong>${info.name}</strong><span style="color:#c084fc">${info.desc}</span></div>
          <p style="font-size:11px;color:#888">库存：${count} 个 | 消耗：${needStones} 石 + ${fmt(cost.silver)} 银两</p>
          ${!enoughStones ? '<p style="color:#ef4444;font-size:11px;margin:0">闄勯瓟鐭充笉瓒?/p>' : ''}
          ${!enoughSilver ? '<p style="color:#ef4444;font-size:11px;margin:0">閾朵袱涓嶈冻</p>' : ''}
        </div></article>`;
    }).join('');

    // 当前附魔状态
    const currentEnchantHtml = `<div style="margin-bottom:12px;padding:8px;background:rgba(124,58,237,.1);border-radius:6px">
      <p style="color:#c084fc;font-size:13px;font-weight:600;margin:0 0 4px">当前附魔 (${enchant.count || 0}/3次)</p>
      <p style="font-size:12px;margin:0">
        <span style="color:${enchant.atk > 0 ? '#c084fc' : '#666'}">攻 +${enchant.atk || 0}</span>
        <span style="color:${enchant.hp > 0 ? '#c084fc' : '#666'};margin-left:12px">HP +${enchant.hp || 0}</span>
        <span style="color:${enchant.spd > 0 ? '#c084fc' : '#666'};margin-left:12px">速 +${enchant.spd || 0}</span>
      </p>
    </div>`;

    showModal(app, {
      title: `${equip.name} - 选择附魔石`,
      body: `<div style="font-size:14px">
        ${currentEnchantHtml}
        <p style="color:#888;font-size:12px;margin-bottom:6px">选择附魔石类型进行精炼：</p>
        <div class="card-list">${stoneTypeListHtml}</div>
        <p style="color:#666;font-size:11px;margin-top:8px;text-align:center">每次精炼消耗递增，结果高于当前值时替换</p>
      </div>`,
      buttons: [],
    });

    // 缁戝畾闄勯瓟鐭抽€夋嫨锛堝洜涓?showModal 鍚?DOM 鏂版覆鏌擄級
    setTimeout(() => {
      const stoneCards = app.root.querySelectorAll('[data-enchant-stone]');
      stoneCards.forEach(card => {
        card.addEventListener('click', () => {
          const stoneType = card.dataset.enchantStone;
          const preview = previewEnchant(equip, stoneType);
          if (!preview) return;

          const info = ENCHANT_STONE_TYPES[stoneType];
          const betterClass = preview.willReplace ? 'color:#4ade80' : 'color:#fbbf24';
      const betterIcon = preview.willReplace ? "提升" : "保留";

          showModal(app, {
            title: `${equip.name} - 精炼预览`,
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#c084fc;margin-bottom:4px">${info.icon} ${info.name} 绮剧偧</p>
              <p style="font-size:16px;margin-bottom:8px">
                当前：<span style="color:#888">${preview.currentLabel}</span>
                -> 预览：<span style="${betterClass}">${preview.label} ${betterIcon}</span>
              </p>
              <p style="color:#888;font-size:12px">消耗：${cost.stones} 颗 ${info.name} + ${fmt(cost.silver)} 银两</p>
              <p style="color:#666;font-size:11px">附魔数值范围：atk 5-15 / hp 20-60 / spd 1-5</p>
            </div>`,
            buttons: [
              {
                text: "取消",
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: "确认精炼",
                class: 'primary-action',
                action: () => {
                  const result = applyEnchant(app.state, equipId, stoneType, preview);
                  if (!result.success) {
                    app.addBattleLog(result.error);
                    return;
                  }
                  const withVip = applyVipExp(app, result.newState, cost.silver);
                  app.setState(withVip);
                  saveToLocal(app.state);
                  app.addBattleLog(result.resultMsg);
                  track("equip_enchant", { equip: equipId, stoneType });
                  app.render();
                },
              },
            ],
          });
        }, { once: true });
      });
    }, 50);
  };

  // breakthrough-equip锛堣澶囩獊鐮达級
  ACTION_HANDLERS['breakthrough-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;

    if (!needsBreakthrough(equip)) { app.addBattleLog("该装备尚未达到突破条件。"); return; }

    const cost = getBreakthroughCost(equip);
    const preview = previewBreakthrough(equip);

    // 筛选同品质且未穿戴的材料装备（排除自身）
    const materialEquips = getEquipment(app.state).filter((m) =>
      m.id !== equipId
      && m.quality === cost.materialQuality
      && (!m.owner || m.owner === "未穿戴")
    );

    if (materialEquips.length === 0) {
      app.addBattleLog(`需要 ${QUALITY_TEXT[cost.materialQuality]} 品质的未穿戴装备作为突破材料，当前没有可用材料。`);
      return;
    }

    const qc = { rare: '#a855f7', good: '#3b82f6', common: '#6b7280' }[cost.materialQuality] || '#6b7280';

    const materialListHtml = materialEquips.map(m => {
      const statDisplay = Array.isArray(m.fixed_affixes) && m.fixed_affixes.length
        ? m.fixed_affixes.map(a => a.label).join(" ") : m.stat || "";
      return `<article class="equip-card breakthrough-material" data-material-id="${m.id}" style="margin-bottom:6px;padding:8px 10px;cursor:pointer;border-left:3px solid ${qc}">
        <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:36px;height:36px">${m.name.slice(0,1)}</div>
        <div class="card-body">
          <div class="name-line"><strong>${m.name}</strong><span style="color:${qc};font-weight:700">Lv.${m.level}</span></div>
          <p style="font-size:12px">${statDisplay}</p>
        </div></article>`;
    }).join('');

    showModal(app, {
      title: `${equip.name} 鈥?瑁呭绐佺牬`,
      body: `<div style="font-size:14px">
        <div style="margin-bottom:12px;padding:8px;background:rgba(74,222,128,.1);border-radius:6px">
          <p style="color:#4ade80;font-size:13px;font-weight:600;margin:0 0 4px">绐佺牬棰勮</p>
          <p style="font-size:12px;margin:0">
            绐佺牬鍚庡悕绉帮細<span style="color:#4ade80">${preview.afterName}</span>
          </p>
          <p style="font-size:12px;margin:2px 0">
            绛夌骇涓婇檺锛歀v.${preview.currentMaxLevel} 鈫?<span style="color:#4ade80">Lv.${preview.newMaxLevel}</span>
          </p>
          <p style="font-size:12px;margin:2px 0">
            鍩虹灞炴€э細<span style="color:#888">${preview.currentStat}</span> 鈫?<span style="color:#4ade80">${preview.newStat} (+20%)</span>
          </p>
          <p style="color:#888;font-size:11px;margin:4px 0 0">娑堣€楋細${fmt(cost.silver)} 閾朵袱 + ${QUALITY_TEXT[cost.materialQuality]}鍝佽川瑁呭 脳1</p>
        </div>
        <p style="color:#888;font-size:12px;margin-bottom:6px">选择突破材料（同品质未穿戴装备）：</p>
        <div class="card-list">${materialListHtml}</div>
      </div>`,
      buttons: [],
    });

    // 缁戝畾鏉愭枡閫夋嫨
    setTimeout(() => {
      const materialCards = app.root.querySelectorAll('.breakthrough-material');
      materialCards.forEach(card => {
        card.addEventListener('click', () => {
          const materialId = card.dataset.materialId;
          const material = getEquipment(app.state).find(e => e.id === materialId);
          if (!material) return;

          // 浜屾纭
          showModal(app, {
            title: `纭绐佺牬 鈥?${equip.name}`,
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#4ade80;font-size:18px;font-weight:700;margin-bottom:8px">${preview.afterName}</p>
              <p style="font-size:15px;margin-bottom:8px">
                灞炴€э細<span style="color:#888">${preview.currentStat}</span> 鈫?<span style="color:#4ade80">${preview.newStat}</span>
              </p>
              <p style="font-size:13px;color:#888">
                Lv.${preview.currentMaxLevel} 鈫?Lv.${preview.newMaxLevel} (+10)
              </p>
              <p style="font-size:13px;color:#ef4444;margin-top:8px">
                鈿?灏嗘秷鑰?<span style="color:#fbbf24">${material.name} (Lv.${material.level})</span> 浣滀负鏉愭枡
              </p>
              <p style="color:#888;font-size:12px">娑堣€?${fmt(cost.silver)} 閾朵袱</p>
            </div>`,
            buttons: [
              {
                text: "取消",
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: "确认突破",
                class: 'primary-action',
                style: 'background:#4ade80',
                action: () => {
                  const result = applyBreakthrough(app.state, equipId, materialId);
                  if (!result.success) {
                    app.addBattleLog(result.error);
                    return;
                  }
                  const withVip = applyVipExp(app, result.newState, cost.silver);
                  app.setState(withVip);
                  saveToLocal(app.state);
                  app.addBattleLog(result.resultMsg);
                  track("equip_breakthrough", { equip: equipId, count: result.newBreakthrough.count });
                  app.render();
                },
              },
            ],
          });
        }, { once: true });
      });
    }, 50);
  };

  // unequip-item锛堣澶囧嵏涓嬶級
  ACTION_HANDLERS['unequip-item'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    const next = unequipItem(app.state, equipId);
    if (next) { app.setState(next); saveToLocal(app.state); app.addBattleLog(`${equip?.name || "装备"} 已卸下。`); track("equip_unequip", { equip: equipId }); }
  };

  // open-equip-modal
  ACTION_HANDLERS['open-equip-modal'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;
    const heroes = getHeroes(app.state);
    const wearableHeroes = heroes.filter(h => {
      const heroEquip = getEquipment(app.state).find(eq => (eq.owner === h.id || eq.owner === h.name) && eq.type === equip.type);
      return !heroEquip;
    });
    const qc = { rare: '#a855f7', good: '#3b82f6', common: '#6b7280' }[equip.quality] || '#6b7280';
    if (wearableHeroes.length === 0) {
      showModal(app, {
        title: "无可穿戴好汉",
        body: '<p style="text-align:center;color:#888">所有好汉已穿戴同类装备，或尚未拥有可穿戴角色。</p>',
        buttons: [{ text: "确定", class: "primary-action", action: () => {} }],
      });
      return;
    }
    const heroListHtml = wearableHeroes.map(h => {
      const powerVal = h.power || 0;
      const powerClass = powerVal >= 500 ? 'power-high' : powerVal >= 200 ? 'power-mid' : 'power-low';
      return `<article class="hero-card equip-modal-hero" data-action="equip-hero-click" data-equip-id="${equipId}" data-hero-id="${h.id}" style="margin-bottom:6px">
        <div class="avatar">${h.name.slice(0,1)}</div>
        <div class="card-body">
          <div class="name-line"><strong>${h.name}</strong><span>${h.title||''}</span></div>
          <p>Lv.${h.level} | ${h.role || ""} | ${"★".repeat(h.star || 1)}</p>
          <div class="stat-line"><span class="${powerClass}">鎴樺姏 ${fmt(powerVal)}</span><span>鏀?${h.atk}</span><span>闃?${h.def||0}</span></div>
        </div></article>`;
    }).join('');
    showModal(app, {
      title: `<span style="color:${qc}">${equip.name}</span> 鈥?閫夋嫨濂芥眽`,
      body: `<p style="font-size:12px;color:#888;margin-bottom:8px">${equip.stat} 路 ${QUALITY_TEXT[equip.quality]||equip.quality}</p>${heroListHtml}`,
      buttons: [],
    });
  };

  // equip-hero-click
  ACTION_HANDLERS['equip-hero-click'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const heroId = btn.dataset.heroId;
    const equip = getEquipment(app.state).find(eq => eq.id === equipId);
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    const next = equipItem(app.state, equipId, heroId);
    if (next) {
      closeModal(app);
      app.setState(next); saveToLocal(app.state);
      app.addBattleLog(`${equip?.name || '瑁呭'} 宸茬┛鎴磋嚦 ${hero?.name || heroId}`);
      track("equip_wear", { equip: equipId, hero: heroId });
    }
  };

  // upgrade-building锛堝缓绛戝崌绾э級
  ACTION_HANDLERS['upgrade-building'] = (app, btn) => {
    const buildingId = btn.dataset.buildingId;
    const next = upgradeBuilding(app.state, buildingId);
    if (!next) { app.addBattleLog("资源不足或已满级，无法升级。"); return; }
    // 璁＄畻寤虹瓚鍗囩骇娑堣€楃殑閾朵袱
    const existing = (app.state.buildings || []).find(b => b.id === buildingId);
    let cost = 0;
    if (existing) {
      cost = getUpgradeCost(buildingId, existing.level);
    } else {
      const allBuildings = getBuildings();
      const def = allBuildings.find(b => b.id === buildingId);
      cost = def ? def.baseCost : 0;
    }
    const withVip = applyVipExp(app, next, cost);
    app.setState(withVip); saveToLocal(app.state);
    app.addBattleLog("建筑升级完成。"); track("building_upgrade", { building: buildingId });
  };

  // recruit-hero锛堟嫑鍕熷ソ姹夛級
  ACTION_HANDLERS['recruit-hero'] = (app) => {
    const owned = getHeroes(app.state).map(h => h.id);
    const pool = getRecruitPool();
    const available = pool.filter(h => !owned.includes(h.id));
    if (available.length === 0) { showToast(app, '褰撳墠鎷涘嫙姹犳棤鍙敤濂芥眽'); return; }
    const hero = available[Math.floor(Math.random() * available.length)];
    const cost = hero.rarity === 3 ? 5000 : hero.rarity === 2 ? 2000 : 500;
    const next = recruitHero(app.state, hero);
    if (!next) { showToast(app, '閾朵袱鎴栧皢榄備笉瓒筹紝鏃犳硶鎷涘嫙'); return; }
    // 杩借釜鎷涘嫙缁熻
    if (!next.stats) next.stats = { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 };
    next.stats.totalRecruits = (next.stats.totalRecruits || 0) + 1;
    const withVip = applyVipExp(app, next, cost);
    // 鎷涘嫙璧犻€佸熀纭€瑁呭
    const starterEquip = {
      id: `blade_common_recruit_${Date.now().toString(36)}`,
      name: hero.rarity >= 3 ? "闀旈搧鍒€" : hero.rarity >= 2 ? "閾佸垁" : "鏈ㄥ垁",
      quality: hero.rarity >= 3 ? "rare" : hero.rarity >= 2 ? "good" : "common",
      level: 1, star: 0, exp: 0, owner: "未穿戴",
      stat: hero.rarity >= 3 ? "鏀?60" : hero.rarity >= 2 ? "鏀?30" : "鏀?10",
      fixed_affixes: [{ type: "atk", value: hero.rarity >= 3 ? 60 : hero.rarity >= 2 ? 30 : 10, label: `鏀?${hero.rarity >= 3 ? 60 : hero.rarity >= 2 ? 30 : 10}` }],
      random_affixes: []
    };
    if (!withVip.equipment) withVip.equipment = [];
    withVip.equipment = [...withVip.equipment, starterEquip];
    app.setState(withVip); saveToLocal(app.state);
    showToast(app, `${hero.name}（${hero.nickname}）加入梁山义军！获赠 ${starterEquip.name}`);
  };

  // checkin锛堟瘡鏃ョ鍒帮級
  ACTION_HANDLERS['checkin'] = (app) => {
    const cs = getCheckinState();
    const today = new Date().toISOString().slice(0, 10);
    if (cs.lastDate === today) {
      app._checkinNotice = {
        type: "warning",
        title: "今天已经签到过了",
        message: "今日签到奖励已经发放，明天再来领取新的签到奖励。",
      };
      app.addBattleLog('浠婃棩宸茬鍒帮紝鏄庡ぉ鍐嶆潵鍚э紒');
      app.render();
      return;
    }
    const dayNum = cs.signedDays.length + 1;
    if (dayNum > 7) {
      cs.signedDays = [];
      cs.lastDate = '';
    }
    const actualDay = cs.signedDays.length + 1;
    const rewardSilver = actualDay * 100;
    cs.signedDays.push(actualDay);
    cs.lastDate = today;
    if (cs.signedDays.length > 7) cs.signedDays = [];
    saveCheckinState(cs);
    const rewards = { silver: rewardSilver };
    const next = addRewards(app.state, rewards);
    app.setState(next);
    saveToLocal(app.state);
    // 发送签到邮件
    sendMail({
      type: "reward",
      title: `签到第 ${actualDay} 天奖励`,
      content: `每日签到第 ${actualDay} 天，获得银两 x${rewardSilver}${actualDay === 7 ? " + 英雄碎片 x1" : ""}`,
      attachments: [
        { name: "银两", type: "silver", amount: rewardSilver },
        ...(actualDay === 7 ? [{ name: "碎片包", type: "fragmentPack", amount: 1 }] : []),
      ],
    });
    if (actualDay === 7) {
      app.addBattleLog(`签到第 7 天！获得银两 x${rewardSilver} + 英雄碎片 x1`);
      track("checkin", { day: 7, silver: rewardSilver });
      app._checkinNotice = {
        type: "success",
        title: "签到奖励已发放",
        message: "第 7 天签到完成，银两和碎片包奖励都已到账，邮件里也留了记录。",
      };
    } else {
      app.addBattleLog(`签到第 ${actualDay} 天！获得银两 x${rewardSilver}`);
      track("checkin", { day: actualDay, silver: rewardSilver });
      app._checkinNotice = {
        type: "success",
        title: "签到成功",
        message: `已完成第 ${actualDay} 天签到，奖励已经到账，并同步发到邮件留档。`,
      };
    }
    app.render();
  };

  // upgrade-pet锛堢伒鍏藉崌绾э級
  ACTION_HANDLERS['upgrade-pet'] = (app, btn) => {
    const petId = btn.dataset.petId;
    const pet = getPlayerPets(app.state).find(p => p.id === petId);
    const next = upgradePet(app.state, petId);
    if (!next) { app.addBattleLog("灵兽培养材料不足，无法升级灵兽。"); return; }
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog(`${pet?.name || '灵兽'} 升级至 Lv.${(pet?.level || 1) + 1}`);
  };

  // unequip-pet锛堢伒鍏戒笅闃碉級
  ACTION_HANDLERS['unequip-pet'] = (app, btn) => {
    const petId = btn.dataset.petId;
    const next = unequipPet(app.state, petId);
    if (next) { app.setState(next); saveToLocal(app.state); }
  };

  // synthesize-pets锛堝悎鎴愮伒鍏斤級
  ACTION_HANDLERS['synthesize-pets'] = (app) => {
    const playerPets = getPlayerPets(app.state);
    const groups = {};
    for (const p of playerPets) {
      if (!groups[p.quality]) groups[p.quality] = [];
      groups[p.quality].push(p);
    }
    const candidates = Object.values(groups).find(g => g.length >= 3);
    if (!candidates) { app.addBattleLog("需要 3 只同品质灵兽才能合成。"); return; }
    const ids = candidates.slice(0, 3).map(p => p.id);
    const next = synthesizePets(app.state, ids);
    if (!next) { app.addBattleLog("合成失败，请确认灵兽品质与数量。"); return; }
    const resultPets = getPlayerPets(next);
    const newPet = resultPets.find(p => !(app.state.pets || []).some(pp => pp.petId === p.id));
    const upgraded = resultPets.find(p => {
      const oldPet = (app.state.pets || []).find(pp => pp.petId === p.id);
      return oldPet && p.level > oldPet.level;
    });
    app.setState(next); saveToLocal(app.state);
    if (newPet) app.addBattleLog(`合成成功！获得 ${newPet.quality} 灵兽【${newPet.name}】！`);
    else if (upgraded) app.addBattleLog(`合成成功！${upgraded.name}（已拥有）提升至 Lv.${upgraded.level}`);
    else app.addBattleLog("灵兽合成完成。");
  };

  // cloud-sync
  ACTION_HANDLERS['cloud-sync'] = async (app, btn) => {
    btn.disabled = true;
    try {
      const result = await uploadSave(app.state);
      if (result?.code === 0) {
        app.cloudSynced = true;
        app.cloudSyncTime = Date.now();
        app.cloudConflict = null;
        const sizeKB = result._meta?.saveSize ? Math.round(result._meta.saveSize / 1024) : "?";
        setCloudNotice(app, "success", "云存档已上传", `本地进度已上传到云端，大小约 ${sizeKB}KB。`);
        addSaveLog({ type: "cloud_upload", success: true, size: result._meta?.saveSize, msg: `上传成功，${sizeKB}KB` });
        showToast(app, `✅ 存档已上传 (${sizeKB}KB)`);
      } else if (result?.code === 40901) {
        app.cloudConflict = result.conflict || null;
        const summary = result.conflict?.serverSummary || result.data?.conflict?.serverSummary || {};
        const msg = `云存档冲突：云端章节 ${summary.stageId || "-"} / Lv.${summary.level || "?"}`;
        setCloudNotice(app, "warning", "发现云存档冲突", "请先比较本地与云端摘要，再决定保留哪一份存档。");
        addSaveLog({ type: "cloud_upload", success: false, msg });
        showToast(app, msg);
        openCloudConflictDialog(app);
      } else {
        const message = result?.message || "网络不可用";
        setCloudNotice(app, "error", "上传失败", message);
        addSaveLog({ type: "cloud_upload", success: false, msg: message });
        showToast(app, "❌ 网络不可用，存档已保存到本地");
      }
    } catch (e) {
      setCloudNotice(app, "error", "上传失败", e.message || "未知错误");
      addSaveLog({ type: "cloud_upload", success: false, msg: e.message });
      showToast(app, "❌ 上传失败");
    }
    btn.disabled = false;
    app.render();
  };

  ACTION_HANDLERS['cloud-conflict-review'] = (app) => {
    openCloudConflictDialog(app);
  };

  ACTION_HANDLERS['cloud-conflict-resolve-local'] = async (app) => {
    const conflict = app.cloudConflict;
    if (!conflict) {
      showToast(app, "当前没有待处理的云存档冲突");
      return;
    }

    setCloudNotice(app, "warning", "正在重试上传", "按当前本地存档重新发起上传。");
    app.render();

    try {
      const result = await uploadSave(app.state, {
        forceSaveVersion: Math.max(
          Number(conflict.serverSaveVersion || 0),
          Number(conflict.localSummary?.saveVersion || 0),
          1,
        ),
      });

      if (result?.code === 0) {
        app.cloudConflict = null;
        app.cloudSynced = true;
        app.cloudSyncTime = Date.now();
        const sizeKB = result._meta?.saveSize ? Math.round(result._meta.saveSize / 1024) : "?";
        setCloudNotice(app, "success", "已保留本地存档", "本地进度已重新上传并覆盖云端。");
        addSaveLog({ type: "cloud_upload", success: true, size: result._meta?.saveSize, msg: `冲突后保留本地并上传成功，${sizeKB}KB` });
        showToast(app, "✅ 已保留本地并同步到云端");
      } else if (result?.code === 40901) {
        app.cloudConflict = result.conflict || conflict;
        setCloudNotice(app, "error", "本地重试仍冲突", "云端版本再次变化，请重新确认两边摘要。");
        addSaveLog({ type: "cloud_upload", success: false, msg: "冲突后重试上传仍被拒绝" });
        showToast(app, "❌ 重试上传仍有冲突");
        openCloudConflictDialog(app);
      } else {
        const message = result?.message || "重试上传失败";
        setCloudNotice(app, "error", "本地上传失败", message);
        addSaveLog({ type: "cloud_upload", success: false, msg: `冲突后保留本地失败：${message}` });
        showToast(app, "❌ 保留本地失败");
      }
    } catch (error) {
      setCloudNotice(app, "error", "本地上传失败", error.message || "未知错误");
      addSaveLog({ type: "cloud_upload", success: false, msg: `冲突后保留本地失败：${error.message || "未知错误"}` });
      showToast(app, "❌ 保留本地失败");
    }

    app.render();
  };

  ACTION_HANDLERS['cloud-conflict-load-server'] = async (app) => {
    if (!app.cloudConflict) {
      showToast(app, "当前没有待处理的云存档冲突");
      return;
    }

    setCloudNotice(app, "warning", "正在加载云端", "准备使用云端存档覆盖当前本地进度。");
    app.render();

    try {
      const result = await loadCloudSaveToApp(app);
      if (result?.state) {
        app.cloudConflict = null;
        app.cloudSynced = true;
        app.cloudSyncTime = Date.now();
        setCloudNotice(app, "success", "已加载云端存档", "当前本地存档已被云端版本覆盖。");
        addSaveLog({ type: "cloud_download", success: true, size: JSON.stringify(result.state).length, msg: "冲突后加载云端成功" });
        showToast(app, "✅ 已加载云端存档");
      } else {
        setCloudNotice(app, "error", "加载云端失败", "未获取到可用的云端存档。");
        addSaveLog({ type: "cloud_download", success: false, msg: "冲突后加载云端失败：未找到云端存档" });
        showToast(app, "❌ 未找到云端存档");
      }
    } catch (error) {
      setCloudNotice(app, "error", "加载云端失败", error.message || "未知错误");
      addSaveLog({ type: "cloud_download", success: false, msg: `冲突后加载云端失败：${error.message || "未知错误"}` });
      showToast(app, "❌ 加载云端失败");
    }

    app.render();
  };

  // cloud-download
  ACTION_HANDLERS['cloud-download'] = async (app) => {
    showToast(app, "⏳ 正在下载...");
    try {
      const result = await loadCloudSaveToApp(app);
      if (result?.state) {
        app.cloudConflict = null;
        setCloudNotice(app, "success", "云端存档已加载", "本地已切换到最新云端存档。");
        addSaveLog({ type: "cloud_download", success: true, size: JSON.stringify(result.state).length });
        showToast(app, "✅ 云端存档已加载");
      } else {
        setCloudNotice(app, "error", "下载失败", "未找到可用的云端存档。");
        showToast(app, "❌ 未找到云端存档");
      }
    } catch (error) {
      setCloudNotice(app, "error", "下载失败", error.message || "未知错误");
      showToast(app, "❌ 下载失败");
    }
    app.render();
  };

  // export-save锛堝鍑哄瓨妗ｏ級
  ACTION_HANDLERS['export-save'] = (app) => {
    const json = exportCurrentSave(app.state) || exportSave(app.state);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shuihu_save_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addSaveLog({ type: "local_export", success: true, size: json.length, msg: "瀵煎嚭鎴愬姛" });
    showToast(app, `存档已导出 (${Math.round(json.length / 1024)}KB)`);
    app.render();
  };

  // import-save锛堝鍏ュ瓨妗ｏ級
  ACTION_HANDLERS['import-save'] = (app) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = importSaveToApp(app, text);
        if (data?.state) {
          addSaveLog({ type: "local_import", success: true, size: text.length, msg: "瀵煎叆鎴愬姛" });
          showToast(app, "存档已导入");
        }
      } catch { showToast(app, "存档文件无效"); addSaveLog({ type: "local_import", success: false, msg: "鏂囦欢鏃犳晥" }); }
      app.render();
    };
    input.click();
  };

  // refresh-leaderboard
  ACTION_HANDLERS['refresh-leaderboard'] = async (app, btn) => {
    btn.disabled = true; btn.textContent = '加载中...';
    try {
      const result = await getRankings();
      app._leaderboardRetry = { action: "refresh" };
      if (result?.data) {
        const payload = result.data;
        app.rankings = {
          items: Array.isArray(payload.items) ? payload.items : [],
          updatedAt: Number(payload.updatedAt) || 0,
          source: payload.source || "server",
          stale: !!payload.stale,
          offline: !!payload.offline,
          error: payload.error || "",
        };
        if (payload.offline) {
          app._leaderboardNotice = {
            type: "warning",
            title: "排行榜离线展示中",
            message: app.rankings.items.length
              ? "当前网络不可用，已回退到本地缓存榜单。"
              : "当前网络不可用，且没有本地缓存榜单。",
          };
        } else if (payload.stale) {
          app._leaderboardNotice = {
            type: "warning",
            title: "排行榜刷新失败，已回退缓存",
            message: app.rankings.items.length
              ? "当前展示最近一次缓存榜单，可以继续手动刷新恢复实时数据。"
              : "当前没有可用缓存，请稍后重试。",
          };
        } else {
          app._leaderboardNotice = null;
        }
      } else {
        app.rankings = {
          items: [],
          updatedAt: 0,
          source: "empty",
          stale: true,
          offline: false,
          error: "leaderboard_unavailable",
        };
        app._leaderboardNotice = {
          type: "error",
          title: "排行榜暂时不可用",
          message: "本次刷新没有拿到可用数据，请稍后重试。",
        };
      }
    } catch (_e) {
      app.rankings = {
        items: [],
        updatedAt: 0,
        source: "empty",
        stale: true,
        offline: false,
        error: "leaderboard_unavailable",
      };
      app._leaderboardRetry = { action: "refresh" };
      app._leaderboardNotice = {
        type: "error",
        title: "排行榜刷新失败",
        message: "实时榜单拉取失败，当前也没有可用缓存。",
      };
    }
    btn.disabled = false; btn.textContent = '刷新排行榜';
    app.render();
  };

  ACTION_HANDLERS['leaderboard-retry-last'] = async (app) => {
    const retry = app._leaderboardRetry;
    if (!retry?.action) return;
    if (retry.action === "refresh") {
      const btn = app.root.querySelector('[data-action="refresh-leaderboard"]');
      if (btn) {
        await ACTION_HANDLERS['refresh-leaderboard'](app, btn);
        return;
      }
      app._leaderboardNotice = {
        type: "warning",
        title: "请再次手动刷新",
        message: "当前页面没有找到刷新按钮，已保留重试状态。",
      };
      app.render();
    }
  };

  // exchange锛堢鐗囦氦鎹級
  ACTION_HANDLERS['generate-exchange'] = (app) => {
    const exchange = generateNPCExchange(app.state);
    if (!exchange) { showToast(app, '鏆傛棤鍙敤纰庣墖浜ゆ崲'); return; }
    app.state._pendingExchange = exchange;
    app.render();
  };
  ACTION_HANDLERS['accept-exchange'] = (app) => {
    const ex = app.state._pendingExchange;
    if (!ex) return;
    const next = acceptExchange(app.state, ex);
    if (!next) { showToast(app, '碎片不足，无法兑换'); return; }
    app.setState(next);
    app.state._pendingExchange = null;
    saveToLocal(app.state);
    showToast(app, `兑换成功，获得 ${ex.offerFragment} 碎片`);
    app.render();
  };
  ACTION_HANDLERS['reject-exchange'] = (app) => {
    const ex = app.state._pendingExchange;
    if (!ex) return;
    const rejectState = rejectExchange(app.state, ex);
    app.setState(rejectState);
    app.state._pendingExchange = null;
    saveToLocal(app.state);
    showToast(app, '已拒绝兑换');
    app.render();
  };

  // formation
  ACTION_HANDLERS['set-formation'] = (app, btn) => {
    const formationId = btn.dataset.formationId;
    if (!formationId) return;
    const next = setFormation(app.state, formationId);
    if (next === app.state) return;
    app.setState(next);
    saveToLocal(app.state);
    showToast(app, "阵型已切换");
  };
  ACTION_HANDLERS['formation-slot-clear'] = (app, btn) => {
    const slotIdx = parseInt(btn.dataset.slotIdx, 10);
    if (isNaN(slotIdx)) return;
    const next = clearSlot(app.state, slotIdx);
    if (next === app.state) return;
    app.setState(next);
    saveToLocal(app.state);
    showToast(app, `站位 ${slotIdx + 1} 已清空`);
  };

  // PVP tab
  ACTION_HANDLERS['pvp-tab'] = (app, btn) => {
    app._pvptab = btn.dataset.pvptab || "defense";
    app.render();
  };

  ACTION_HANDLERS['toggle-defense-hero'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    if (!heroId) return;
    app._pvp = app._pvp || {};
    const selected = app._pvp.defenseSelected = app._pvp.defenseSelected || [];
    const idx = selected.indexOf(heroId);
    if (idx >= 0) {
      selected.splice(idx, 1);
    } else {
      if (selected.length >= 4) {
        showToast(app, "最多选择 4 个好汉");
        return;
      }
      selected.push(heroId);
    }
    app.render();
  };

  ACTION_HANDLERS['save-defense'] = (app) => { handleSaveDefense(app); };
  ACTION_HANDLERS['refresh-defense'] = (app) => { handleRefreshDefense(app); };

  // 姣忔棩浠诲姟棰嗗彇
  ACTION_HANDLERS['claim-daily-quest'] = (app, btn) => {
    const questId = btn.dataset.questId;
    if (!questId) return;
    const questMeta = getDailyQuests().find((item) => item.id === questId);
    const result = dqClaimReward(app.state, questId);
    if (result && result.reward) {
      app.setState(addRewards(app.state, result.reward));
      saveToLocal(app.state);
      app._homeRewardNotice = {
        type: "success",
        title: "任务奖励已领取",
        message: `${questMeta?.name || "当前任务"}奖励已到账，可继续推进今天的目标。`,
      };
      app._homeRewardRetry = null;
      showToast(app, "任务奖励已领取");

      // 妫€鏌ユ槸鍚︽墍鏈夋瘡鏃ヤ换鍔￠兘宸插畬鎴愶紙姣忓ぉ鍙彂涓€娆″叏鍕ら偖浠讹級
      const completion = checkQuestCompletion(app.state);
      if (completion.allDone && !completion.allClaimed) {
        const today = new Date().toISOString().slice(0, 10);
        const allMailKey = "shuihu_daily_all_mail_date";
        const lastAllMail = localStorage.getItem(allMailKey);
        if (lastAllMail !== today) {
          sendMail({
            type: "reward",
            title: "每日任务全勤奖励",
            content: "恭喜完成今日全部任务，特发奖励以资鼓励。",
            attachments: [
              { name: "閾朵袱", type: "silver", amount: 3000 },
              { name: "灏嗛瓊", type: "heroSoul", amount: 5 },
            ],
          });
          localStorage.setItem(allMailKey, today);
        }
      }

      app.render();
    } else {
      app._homeRewardNotice = {
        type: "warning",
        title: "暂时无法领取任务奖励",
        message: `${questMeta?.name || "该任务"}可能尚未完成，或奖励已经领取过了。`,
      };
      app._homeRewardRetry = { action: "daily-quest", questId };
      showToast(app, "任务未完成或已领取");
      app.render();
    }
  };
  ACTION_HANDLERS['claim-all-daily-quests'] = (app) => {
    const { quests } = checkQuestCompletion(app.state);
    let totalReward = { silver: 0, exp: 0, heroSoul: 0 };
    let claimedCount = 0;
    for (const key of Object.keys(quests)) {
      const q = quests[key];
      if (q.done && !q.claimed) {
        const result = dqClaimReward(app.state, key);
        if (result && result.reward) {
          totalReward.silver = (totalReward.silver || 0) + (result.reward.silver || 0);
          totalReward.exp = (totalReward.exp || 0) + (result.reward.exp || 0);
          totalReward.heroSoul = (totalReward.heroSoul || 0) + (result.reward.heroSoul || 0);
          claimedCount++;
        }
      }
    }
    if (claimedCount > 0) {
      app.setState(addRewards(app.state, totalReward));
      saveToLocal(app.state);
      app._homeRewardNotice = {
        type: "success",
        title: "批量领取完成",
        message: `已一次领取 ${claimedCount} 项每日任务奖励。`,
      };
      app._homeRewardRetry = null;
      showToast(app, `馃巵 宸查鍙?${claimedCount} 椤规瘡鏃ュ鍔憋紒`);
      app.render();
    } else {
      app._homeRewardNotice = {
        type: "warning",
        title: "当前没有可批量领取的任务",
        message: "请先完成至少两项可领奖的每日任务后再试一次。",
      };
      app._homeRewardRetry = { action: "daily-quest-all" };
      showToast(app, "当前没有可领取的每日任务");
      app.render();
    }
  };
  ACTION_HANDLERS['home-reward-retry-last'] = (app) => {
    const retry = app._homeRewardRetry;
    if (!retry) return;
    if (retry.action === "daily-quest") {
      ACTION_HANDLERS['claim-daily-quest'](app, { dataset: { questId: retry.questId } });
      return;
    }
    if (retry.action === "daily-quest-all") {
      ACTION_HANDLERS['claim-all-daily-quests'](app);
    }
  };
  ACTION_HANDLERS['find-match'] = (app) => { handleFindMatch(app); };
  ACTION_HANDLERS['start-pvp-battle'] = (app) => { handleStartPvpBattle(app); };

  // claim-achievement锛堟垚灏遍鍙栵級
  ACTION_HANDLERS['claim-achievement'] = (app, btn) => {
    const achId = btn.dataset.achievementId;
    if (!achId) return;
    const next = claimAchievement(app.state, achId);
    if (!next) {
      app._achievementNotice = {
        type: "warning",
        title: "暂时无法领取成就奖励",
        message: "该成就可能尚未解锁，或奖励已经领取过了。",
      };
      app._achievementRetry = { action: "claim-achievement", achievementId: achId };
      showToast(app, "成就未解锁或已领取");
      app.render();
      return;
    }
    app.setState(next);
    saveToLocal(app.state);
    app._achievementNotice = {
      type: "success",
      title: "成就奖励已领取",
      message: "奖励已经发放到账，可继续清理剩余可领奖成就。",
    };
    app._achievementRetry = null;
    showToast(app, "成就奖励已领取");
    app.render();
  };
  ACTION_HANDLERS['achievement-retry-last'] = (app) => {
    const retry = app._achievementRetry;
    if (!retry) return;
    if (retry.action === "claim-achievement") {
      ACTION_HANDLERS['claim-achievement'](app, { dataset: { achievementId: retry.achievementId } });
    }
  };

  // ===== 閭欢绯荤粺 =====
  ACTION_HANDLERS['toggle-mail'] = (app, btn) => {
    handleToggleMail(app, btn.dataset.mailId);
  };

  ACTION_HANDLERS['claim-mail'] = (app, btn) => {
    handleClaimMail(app, btn.dataset.mailId);
  };

  ACTION_HANDLERS['claim-all-mail'] = (app) => {
    handleClaimAllMail(app);
  };
  ACTION_HANDLERS['mail-retry-last'] = (app) => {
    const retry = app._mailRetry;
    if (!retry) return;
    if (retry.action === "claim-mail") {
      handleClaimMail(app, retry.mailId);
      return;
    }
    if (retry.action === "claim-all-mail") {
      handleClaimAllMail(app);
    }
  };

  // ===== 鍓湰绯荤粺 =====
  ACTION_HANDLERS['dungeon-tab'] = (app, btn) => {
    app._dungeonTab = btn.dataset.dungeontab || "daily";
    app.render();
  };

  ACTION_HANDLERS['challenge-daily'] = (app, btn) => {
    const dungeonId = btn.dataset.dungeonId;
    if (!dungeonId) return;
    handleChallengeDaily(app, dungeonId);
  };

  ACTION_HANDLERS['close-dungeon-combat'] = (app) => {
    app._dungeonCombat = null;
    app.render();
  };

  ACTION_HANDLERS['challenge-boss'] = (app) => {
    handleChallengeBoss(app);
  };

  ACTION_HANDLERS['close-boss-combat'] = (app) => {
    app._dungeonBossCombat = null;
    app.render();
  };

  ACTION_HANDLERS['claim-boss-reward'] = (app) => {
    handleClaimBossReward(app);
  };
  ACTION_HANDLERS['dungeon-retry-last'] = (app) => {
    const retry = app._dungeonRetry;
    if (!retry) return;
    if (retry.action === "claim-boss-reward") {
      handleClaimBossReward(app);
    }
  };
  // shop-buy（公测商城购买）
  ACTION_HANDLERS['shop-buy'] = async (app, btn) => {
    const productId = btn.dataset.productId;
    if (!productId) return;
    try {
      const result = await purchaseCommercialProduct(app, productId, app.shopState?.currentProvider || "wechat");
      const name = result.product?.title || productId;
      if (result.redirected) {
        showToast(app, `已拉起${app.shopState?.paymentResult?.providerLabel || "H5支付"}：${name}`);
        app.addBattleLog(`支付拉起：${name}，订单 ${result.order?.orderId || "-"}`);
      } else {
        showToast(app, `支付成功：${name}`);
        app.addBattleLog(`商城到账：${name}，订单 ${result.order?.orderId || "-"}`);
      }
    } catch (error) {
      showToast(app, error.message || "支付失败");
    }
  };

  ACTION_HANDLERS['shop-reconcile'] = async (app, btn) => {
    const orderId = btn.dataset.orderId;
    if (!orderId) {
      showToast(app, "没有可补发的订单");
      return;
    }
    try {
      await reconcileCommercialOrder(app, orderId);
      showToast(app, "补发完成");
      app.addBattleLog(`订单补发完成：${orderId}`);
    } catch (error) {
      showToast(app, error.message || "补发失败");
    }
  };

  ACTION_HANDLERS['shop-refresh'] = async (app) => {
    try {
      await refreshCommercialData(app, { force: true });
      showToast(app, "商城已刷新");
    } catch (error) {
      showToast(app, error.message || "商城刷新失败");
    }
  };

  ACTION_HANDLERS['shop-set-provider'] = (app, btn) => {
    const provider = btn.dataset.provider;
    if (!provider) return;
    setPreferredPaymentProvider(app, provider);
  };

  ACTION_HANDLERS['shop-continue-pay'] = (app) => {
    try {
      continuePendingPayment(app);
    } catch (error) {
      showToast(app, error.message || "无法继续支付");
    }
  };

  ACTION_HANDLERS['shop-refresh-result'] = async (app) => {
    try {
      await refreshCommercialData(app, { force: true });
      showToast(app, "支付结果已刷新");
    } catch (error) {
      showToast(app, error.message || "刷新失败");
    }
  };

  ACTION_HANDLERS['shop-reconcile-result'] = async (app, btn) => {
    const orderId = btn.dataset.orderId || app.shopState?.paymentResult?.orderId;
    if (!orderId) {
      showToast(app, "没有可补发的订单");
      return;
    }
    try {
      await reconcileCommercialOrder(app, orderId);
      showToast(app, "权益补发完成");
      app.addBattleLog(`支付结果页补发完成：${orderId}`);
    } catch (error) {
      showToast(app, error.message || "补发失败");
    }
  };

  ACTION_HANDLERS['shop-clear-result'] = (app) => {
    dismissPaymentResult(app);
  };

  ACTION_HANDLERS['shop-open-fragment-pack'] = (app) => {
    const result = shopOpenFragmentPack(app.state);
    if (!result.success) {
      app._shopLocalNotice = {
        type: "warning",
        title: "暂时无法打开碎片包",
        message: result.error || "当前没有可开启的碎片包。",
      };
      app._shopLocalRetry = { action: "shop-open-fragment-pack" };
      showToast(app, result.error || "打开失败");
      app.render();
      return;
    }
    app.setState(result.newState);
    saveToLocal(app.state);
    app._shopLocalNotice = {
      type: "success",
      title: "碎片包已开启",
      message: `已获得 ${result.heroId} 碎片 x${result.count}。`,
    };
    app._shopLocalRetry = null;
    app.addBattleLog(`打开了碎片随机包，获得 ${result.heroId} 碎片 x${result.count}`);
    showToast(app, `碎片到账：${result.heroId} x${result.count}`);
    app.render();
  };
  ACTION_HANDLERS['shop-local-retry-last'] = (app) => {
    const retry = app._shopLocalRetry;
    if (!retry) return;
    if (retry.action === "shop-open-fragment-pack") {
      ACTION_HANDLERS['shop-open-fragment-pack'](app);
    }
  };

  // ===== 瀹濈鎿嶄綔 =====
  ACTION_HANDLERS['treasure-open'] = (app) => {
    handleTreasureOpen(app);
  };

  ACTION_HANDLERS['treasure-continue'] = (app) => {
    handleTreasureContinue(app);
  };

  ACTION_HANDLERS['treasure-stop'] = (app) => {
    handleTreasureStop(app);
  };

  ACTION_HANDLERS['treasure-close'] = (app) => {
    handleTreasureClose(app);
  };

  // ===== 鑳屽寘鎿嶄綔 =====
  ACTION_HANDLERS['bag-category'] = (app, btn) => {
    handleBagCategory(app, btn.dataset.catId);
  };

  // 浣跨敤浣撳姏鑽按
  ACTION_HANDLERS['bag-use-stamina-potion'] = (app) => {
    const next = useStaminaPotion(app.state);
    if (!next) {
      app._bagNotice = {
        type: "warning",
        title: "暂时无法使用体力药水",
        message: "当前背包里没有可用的体力药水。",
      };
      app._bagRetry = { action: "bag-use-stamina-potion" };
      showToast(app, "娌℃湁浣撳姏鑽按鍙敤");
      app.render();
      return;
    }
    app.setState(next); saveToLocal(app.state);
    app._bagNotice = {
      type: "success",
      title: "体力药水已使用",
      message: "已恢复 60 点体力，可继续推进战斗或副本。",
    };
    app._bagRetry = null;
    app.addBattleLog("浣跨敤浜嗕綋鍔涜嵂姘达紝鎭㈠60鐐逛綋鍔涳紒");
    showToast(app, "馃И 浣撳姏 +60");
    app.render();
  };

  // bag-use-fragment-pack
  ACTION_HANDLERS['bag-use-fragment-pack'] = (app) => {
    const result = useFragmentPack(app.state);
    if (!result) {
      app._bagNotice = {
        type: "warning",
        title: "暂时无法打开通用碎片包",
        message: "当前背包里没有可开启的通用碎片包。",
      };
      app._bagRetry = { action: "bag-use-fragment-pack" };
      showToast(app, "没有通用碎片包");
      app.render();
      return;
    }
    app.setState(result.newState); saveToLocal(app.state);
    app._bagNotice = {
      type: "success",
      title: "通用碎片包已开启",
      message: `已获得 ${result.heroId} 碎片 x${result.count}。`,
    };
    app._bagRetry = null;
    const heroName = result.heroId;
    app.addBattleLog(`打开了通用碎片包，获得【${heroName}】碎片 x${result.count}`);
    showToast(app, `获得碎片：${heroName} x${result.count}`);
    app.render();
  };
  ACTION_HANDLERS['bag-retry-last'] = (app) => {
    const retry = app._bagRetry;
    if (!retry) return;
    if (retry.action === "bag-use-stamina-potion") {
      ACTION_HANDLERS['bag-use-stamina-potion'](app);
      return;
    }
    if (retry.action === "bag-use-fragment-pack") {
      ACTION_HANDLERS['bag-use-fragment-pack'](app);
    }
  };

  // 浣跨敤鑻遍泟纰庣墖 鈫?璺宠浆鍗囨槦
  ACTION_HANDLERS['bag-use-hero-fragment'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    if (!heroId) return;
    app._heroStarUpTarget = heroId;
    app.activeTab = "heroes";
    app.render();
  };

  // ===== 鍏細鎿嶄綔 =====
  ACTION_HANDLERS['guild-show-create'] = (app) => { handleGuildShowCreate(app); };
  ACTION_HANDLERS['guild-show-join'] = (app) => { handleGuildShowJoin(app); };
  ACTION_HANDLERS['guild-cancel-create'] = (app) => { handleGuildCancelCreate(app); };
  ACTION_HANDLERS['guild-create'] = (app) => { handleGuildCreate(app); };
  ACTION_HANDLERS['guild-donate'] = (app) => { handleGuildDonate(app); };
  ACTION_HANDLERS['guild-donate-preset'] = (app, btn) => { handleGuildDonatePreset(app, parseInt(btn.dataset.amount) || 1000); };
  ACTION_HANDLERS['refresh-guild'] = (app) => { handleRefreshGuild(app); };
  ACTION_HANDLERS['guild-boss-attack'] = (app) => { handleGuildBossAttack(app); };
  ACTION_HANDLERS['guild-kick'] = (app, btn) => { handleGuildKick(app, btn.dataset.target); };
  ACTION_HANDLERS['guild-leave'] = (app) => { handleGuildLeave(app); };
  ACTION_HANDLERS['guild-retry-last'] = (app) => { handleRetryGuildAction(app); };

  // ===== 鍏細鎴樻搷浣?=====
  ACTION_HANDLERS['war-refresh'] = (app) => { handleWarRefresh(app); };
  ACTION_HANDLERS['guildwar-attack'] = (app) => { handleGuildWarAttack(app); };
  ACTION_HANDLERS['war-ranking'] = (app) => { handleWarRanking(app); };

  // ===== 濂藉弸鎿嶄綔 =====
  ACTION_HANDLERS['friend-search'] = (app) => { handleFriendSearch(app); };
  ACTION_HANDLERS['friend-add'] = (app, btn) => { handleFriendAdd(app, btn.dataset.friendId); };
  ACTION_HANDLERS['friend-gift'] = (app, btn) => { handleFriendGift(app, btn.dataset.friendId); };
  ACTION_HANDLERS['friend-remove'] = (app, btn) => { handleFriendRemove(app, btn.dataset.friendId); };
  ACTION_HANDLERS['refresh-friends'] = (app) => { handleRefreshFriends(app); };
  ACTION_HANDLERS['friend-retry-last'] = (app) => { handleRetryFriendAction(app); };

  // ===== 鐨偆澶栬鎿嶄綔 =====
  ACTION_HANDLERS['go-skins'] = (app, btn) => {
    app.activeTab = "skins";
    app.render();
  };

  ACTION_HANDLERS['equip-skin'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const skinId = btn.dataset.skinId;
    if (!heroId || !skinId) return;
    const next = equipSkin(app.state, heroId, skinId);
    if (!next) { app.addBattleLog("外观装备失败。"); return; }
    app.setState(next); saveToLocal(app.state);
    const skin = getHeroSkin(app.state, heroId);
    app.addBattleLog(`${skin ? skin.name : skinId} 外观已装备！`);
    showToast(app, `${skin ? skin.name : '外观'} 已装备`);
  };

  ACTION_HANDLERS['buy-skin'] = (app, btn) => {
    const skinId = btn.dataset.skinId;
    if (!skinId) return;
    const skins = getSkins();
    const skin = skins.find(s => s.id === skinId);
    if (!skin) return;
    const cost = skin.cost || 5000;
    if (app.state.resources.silver < cost) {
      app.addBattleLog("银两不足，无法购买皮肤。");
      showToast(app, "閾朵袱涓嶈冻");
      return;
    }
    const nextState = {
      ...app.state,
      resources: { ...app.state.resources, silver: app.state.resources.silver - cost },
      skins: {
        ...app.state.skins,
        owned: [...(app.state.skins?.owned || []), skinId],
      },
    };
    const withVip = applyVipExp(app, nextState, cost);
    app.setState(withVip); saveToLocal(app.state);
    app.addBattleLog(`购买了皮肤【${skin.name}】！`);
    showToast(app, `获得外观：${skin.name}`);
    app.render();
  };

  // ===== 杞敓鎿嶄綔 =====
  ACTION_HANDLERS['do-rebirth'] = (app) => {
    if (!canRebirth(app.state)) {
      app.addBattleLog("尚未达到转生条件，需要通关第 20 关。");
      showToast(app, "需通关第 20 关才可转生");
      return;
    }
    const rewardPoints = calcRebirthReward(app.state);
    showModal(app, {
      title: "馃攧 纭杞敓杞洖",
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#fbbf24;font-size:18px;font-weight:700;margin-bottom:8px">绗?${app.state.rebirth?.count + 1 || 1} 娆¤浆鐢?/p>
        <p style="color:#e2e8f0;margin-bottom:4px">褰撳墠杩涘害锛氱 ${app.state.progress?.currentStageId || 1} 鍏?/p>
        <p style="color:#ef4444;font-size:13px;margin-bottom:12px">鈿?杞敓鍚庡皢閲嶇疆浠ヤ笅鍐呭锛?/p>
        <p style="color:#fbbf24;font-size:12px">鍏冲崱 鈫?绗?鍏?| 濂芥眽 鈫?鍒濆 | 瑁呭 鈫?鍒濆 | 閾朵袱 鈫?0</p>
        <p style="color:#4ade80;font-size:13px;margin-top:12px">鉁?姘镐箙淇濈暀锛?/p>
        <p style="color:#a78bfa;font-size:12px">杞敓娆℃暟 路 杞敓鐐?路 姘镐箙鍔犳垚 路 VIP 路 鐨偆 路 闃靛瀷 路 寤虹瓚 路 鎴愬氨</p>
        <p style="color:#fbbf24;font-size:16px;font-weight:700;margin-top:12px">杞敓濂栧姳锛?${rewardPoints} 杞敓鐐?/p>
      </div>`,
      buttons: [
        {
          text: '鍙栨秷',
          class: 'secondary-btn',
          action: () => {},
        },
        {
          text: '纭杞敓',
          class: 'primary-action',
          style: 'background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000',
          action: () => {
            const next = doRebirth(app.state);
            if (!next) {
              app.addBattleLog("转生失败。");
              return;
            }
            app.setState(next);
            saveToLocal(app.state);
            const newCount = next.rebirth.count;
            app.addBattleLog(`第 ${newCount} 次转生完成！获得 ${rewardPoints} 转生点。关卡、好汉、装备已重置，永久加成保留。`);
            showToast(app, `第 ${newCount} 次转生：+${rewardPoints} 转生点`);
            track("rebirth", { count: newCount, points: rewardPoints });
          },
        },
      ],
    });
  };

  // ===== 鎴樹护鎿嶄綔 =====
  ACTION_HANDLERS['claim-battlepass-reward'] = (app, btn) => {
    const level = parseInt(btn.dataset.bpLevel, 10);
    const track = btn.dataset.bpTrack;
    if (isNaN(level) || !track) return;
    handleClaimBattlePassReward(app, level, track);
  };
  ACTION_HANDLERS['activate-battlepass-premium'] = (app) => {
    handleActivatePremium(app);
  };
  ACTION_HANDLERS['battlepass-retry-last'] = (app) => {
    const retry = app._battlePassRetry;
    if (!retry) return;
    if (retry.action === "claim") {
      handleClaimBattlePassReward(app, retry.level, retry.track);
      return;
    }
    if (retry.action === "activate-premium") {
      handleActivatePremium(app);
    }
  };

  // ===== 鑱婂ぉ鎿嶄綔 =====
  ACTION_HANDLERS['chat-channel'] = (app, btn) => {
    handleChatChannel(app, btn.dataset.channel || "world");
  };
  ACTION_HANDLERS['chat-send'] = (app) => {
    handleChatSend(app);
  };
  ACTION_HANDLERS['chat-retry-send'] = (app) => {
    retryChatSend(app);
  };
  ACTION_HANDLERS['chat-refresh-channel'] = (app) => {
    refreshChatChannel(app);
  };

  // ===== 鍓ф儏绔犺妭鎿嶄綔 =====
  ACTION_HANDLERS['read-story'] = (app, btn) => {
    const stageNum = parseInt(btn.dataset.storyStage, 10);
    if (!stageNum) return;
    const chapter = getStoryChapter(stageNum);
    if (!chapter) return;
    // 应用剧情奖励并标记已读
    let nextState = applyStoryReward(app.state, stageNum);
    nextState = markStoryRead(nextState, chapter.id);
    app.setState(nextState);
    saveToLocal(app.state);
    showStoryModal(app, chapter, stageNum);
  };

  ACTION_HANDLERS['show-story-list'] = (app) => {
    const storyList = getStoryList(app.state);
    const itemsHtml = storyList.map(s => {
      const readBadge = s.read
        ? '<span style="color:#4ade80;font-size:11px">鉁?宸茶</span>'
        : '<button type="button" data-action="read-story" data-story-stage="' + s.stage + '" style="font-size:11px;padding:3px 10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer;font-weight:bold">闃呰</button>';
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="color:#fbbf24;font-size:12px;font-weight:bold">第 ${s.stage} 关</span>
          <span style="color:#e2e8f0;font-size:12px">${s.title}</span>
        </div>
        ${readBadge}
      </div>`;
    }).join('');

    showModal(app, {
      title: '馃摐 姘存祾浼?路 鍓ф儏鍥炵洰',
      body: `<div style="max-height:400px;overflow-y:auto;padding:4px">${itemsHtml}</div>`,
      buttons: [{ text: '鍏抽棴', class: 'secondary-btn', action: () => {} }],
    });
  };

  // ===== 瑁呭鍚堟垚鎿嶄綔 =====
  ACTION_HANDLERS['open-fusion'] = (app) => {
    const equipment = getEquipment(app.state);
    const { fusable, groups } = canFuse(equipment);

    if (!fusable) {
      app.addBattleLog('没有可合成的装备组，需要 3 件同品质装备。');
      return;
    }

    // 鍝佽川棰滆壊
    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };

    const groupsHtml = groups.map(g => {
      const qc = qColors[g.quality] || '#6b7280';
      const targetQc = qColors[g.targetQuality] || '#6b7280';
      const cost = getFuseCost(g.quality);
      return `<article class="equip-card fusion-group-card" data-fusion-quality="${g.quality}" data-fusion-target="${g.targetQuality}" style="border-left:3px solid ${qc};margin-bottom:8px;padding:10px 12px;cursor:pointer">
        <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">鈿掞笍</div>
        <div class="card-body">
          <div class="name-line">
            <strong style="color:${qc}">${getQualityText(g.quality)} (${g.count}浠?</strong>
            <span style="color:#fbbf24">鈫?/span>
            <span style="color:${targetQc};font-weight:700">${getQualityText(g.targetQuality)}</span>
          </div>
          <p style="font-size:12px;color:#888;margin:4px 0">娑堣€?${fmt(cost)} 閾朵袱 路 3浠垛啋1浠?/p>
          <p style="font-size:11px;color:#666;margin:2px 0">鍙悎鎴愭鏁帮細${Math.floor(g.count / 3)} 娆?/p>
        </div></article>`;
    }).join('');

    showModal(app, {
      title: '鈿掞笍 瑁呭鍚堟垚',
      body: `<div style="font-size:14px">
        <p style="color:#888;font-size:12px;margin-bottom:10px">閫夋嫨鍝佽川缁勮繘琛屽悎鎴愶紙姣忕粍闇€瑕?浠跺悓鍝佽川瑁呭锛?/p>
        <div class="card-list">${groupsHtml}</div>
      </div>`,
      buttons: [],
    });

    // 绑定品质组点击事件
    setTimeout(() => {
      const groupCards = app.root.querySelectorAll('.fusion-group-card');
      groupCards.forEach(card => {
        card.addEventListener('click', () => {
          const quality = card.dataset.fusionQuality;
          const targetQuality = card.dataset.fusionTarget;
          const group = groups.find(g => g.quality === quality);
          if (!group) return;

          // 鍙栧墠3浠跺悓鍝佽川瑁呭
          const selectedEquips = group.equips.slice(0, 3);
          const preview = previewFuse(selectedEquips);
          if (!preview.success) {
            app.addBattleLog(preview.error || '棰勮澶辫触');
            return;
          }

          const targetQc = qColors[preview.targetQuality] || '#6b7280';
          const materialQc = qColors[quality] || '#6b7280';

          const materialsHtml = preview.materials.map(m =>
            `<div style="color:${materialQc};font-size:13px">${m.name} (${getQualityText(m.quality)})</div>`
          ).join('');

          showModal(app, {
            title: '纭鍚堟垚',
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#888;margin-bottom:8px">鍚堟垚鏉愭枡锛?浠讹級</p>
              <div style="margin-bottom:12px">${materialsHtml}</div>
              <p style="font-size:20px;margin:8px 0">鈫?/p>
              <p style="font-size:16px;color:#fbbf24;font-weight:700;margin-bottom:4px">
                ${preview.result.name}
                <span style="color:${targetQc};font-size:13px">(${getQualityText(preview.targetQuality)})</span>
              </p>
              <p style="font-size:15px;color:#4ade80;margin-bottom:8px">${preview.result.stat}</p>
              <p style="font-size:12px;color:#666">3浠舵潗鏂欐秷澶?鈫?1浠舵柊瑁呭</p>
              <p style="color:#888;font-size:12px">娑堣€?${fmt(preview.cost)} 閾朵袱</p>
              <p style="color:#666;font-size:11px;margin-top:4px">鍓╀綑鍚屽搧璐ㄨ澶囷細${group.count - 3} 浠?/p>
            </div>`,
            buttons: [
              {
                text: '鍙栨秷',
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: '纭鍚堟垚',
                class: 'primary-action',
                style: 'background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000',
                action: () => {
                  const equipIds = selectedEquips.map(e => e.id);
                  const result = applyFuse(app.state, equipIds);
                  if (!result.success) {
                    app.addBattleLog(result.error || '鍚堟垚澶辫触');
                    return;
                  }
                  const withVip = applyVipExp(app, result.newState, result.cost);
                  app.setState(withVip);
                  saveToLocal(app.state);
                  const newEquip = result.newEquip;
                  const consumedNames = result.consumedNames.join("、");
                  app.addBattleLog(`装备合成完成！消耗【${consumedNames}】 -> 获得【${newEquip.name}】（${getQualityText(newEquip.quality)}）`);
                  track('equip_fusion', { quality, targetQuality: newEquip.quality, resultName: newEquip.name });
                  app.render();
                },
              },
            ],
          });
        }, { once: true });
      });
    }, 50);
  };

  // ===== 瑁呭鐔旂偧鎿嶄綔 =====
  ACTION_HANDLERS['open-smelt'] = (app) => {
    const equipment = getEquipment(app.state);
    const { smeltable, sameGroups, upgradeGroups } = canSmelt(equipment);

    if (!smeltable) {
      app.addBattleLog('没有可熔炼的装备组，需要 3 件或 5 件同品质装备。');
      return;
    }

    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };

    // 鍚屽搧璐ㄧ啍鐐肩粍
    const sameHtml = sameGroups.length > 0
      ? `<div style="margin-bottom:12px">
          <p style="color:#fbbf24;font-size:13px;font-weight:600;margin:0 0 6px">鈾伙笍 鍚屽搧璐ㄥ洖鏀讹紙3浠垛啋1浠跺悓鍝佽川锛?00%鎴愬姛锛?/p>
          ${sameGroups.map(g => {
            const qc = qColors[g.quality] || '#6b7280';
            const cost = getSmeltCost(g.quality);
            return `<article class="equip-card smelt-group-card" data-smelt-quality="${g.quality}" data-smelt-mode="same" style="border-left:3px solid ${qc};margin-bottom:6px;padding:10px 12px;cursor:pointer">
              <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">鈾伙笍</div>
              <div class="card-body">
                <div class="name-line"><strong style="color:${qc}">${getSmeltQualityText(g.quality)} (${g.count}浠?</strong></div>
                <p style="font-size:12px;color:#888;margin:4px 0">娑堣€?${fmt(cost)} 閾朵袱 路 3浠垛啋1浠跺悓鍝佽川</p>
                <p style="font-size:11px;color:#666;margin:2px 0">鍙啍鐐兼鏁帮細${g.smeltCount} 娆?/p>
              </div></article>`;
          }).join('')}
        </div>`
      : '';

    // 升级熔炼组
    const upgradeHtml = upgradeGroups.length > 0
      ? `<div>
          <p style="color:#ef4444;font-size:13px;font-weight:600;margin:0 0 6px">猬嗭笍 鍗囩骇鐔旂偧锛?浠垛啋1浠堕珮涓€绾э紝80%鎴愬姛鐜囷級</p>
          ${upgradeGroups.map(g => {
            const qc = qColors[g.quality] || '#6b7280';
            const targetQc = qColors[g.targetQuality] || '#6b7280';
            const cost = getSmeltCost(g.quality);
            return `<article class="equip-card smelt-group-card" data-smelt-quality="${g.quality}" data-smelt-mode="upgrade" style="border-left:3px solid ${qc};margin-bottom:6px;padding:10px 12px;cursor:pointer">
              <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">猬嗭笍</div>
              <div class="card-body">
                <div class="name-line">
                  <strong style="color:${qc}">${getSmeltQualityText(g.quality)} (${g.count}浠?</strong>
                  <span style="color:#fbbf24">鈫?/span>
                  <span style="color:${targetQc};font-weight:700">${getSmeltQualityText(g.targetQuality)}</span>
                </div>
                <p style="font-size:12px;color:#888;margin:4px 0">消耗：${fmt(cost)} 银两 | 5件 -> 1件 ${getSmeltQualityText(g.targetQuality)}</p>
                <p style="font-size:11px;color:#fbbf24;margin:2px 0">鎴愬姛鐜?80% | 澶辫触杩旇繕3浠?/p>
                <p style="font-size:11px;color:#666;margin:2px 0">鍙啍鐐兼鏁帮細${g.smeltCount} 娆?/p>
              </div></article>`;
          }).join('')}
        </div>`
      : '';

    showModal(app, {
      title: '馃敟 瑁呭鐔旂偧',
      body: `<div style="font-size:14px">
        <p style="color:#888;font-size:12px;margin-bottom:10px">閫夋嫨鐔旂偧绫诲瀷鍜屽搧璐ㄧ粍锛堝悓鍝佽川瑁呭鍥炴敹/鍗囩骇锛?/p>
        ${sameHtml}
        ${upgradeHtml}
        <p style="color:#666;font-size:11px;margin-top:8px;text-align:center">宸茬┛鎴磋澶囦笉鍙啍鐐?路 鐔旂偧杩旇繕鍏ㄩ儴缁忛獙鍊?/p>
      </div>`,
      buttons: [],
    });

    // 绑定品质组点击事件
    setTimeout(() => {
      const groupCards = app.root.querySelectorAll('.smelt-group-card');
      groupCards.forEach(card => {
        card.addEventListener('click', () => {
          const quality = card.dataset.smeltQuality;
          const mode = card.dataset.smeltMode;
          const needCount = mode === 'same' ? 3 : 5;

          // 绛涢€夎鍝佽川鏈┛鎴寸殑瑁呭
          const candidates = getEquipment(app.state).filter(e =>
            e.quality === quality && (!e.owner || e.owner === "未穿戴")
          );

          if (candidates.length < needCount) {
            app.addBattleLog(`可用同品质未穿戴装备不足 ${needCount} 件。`);
            return;
          }

          // 打开多选界面
          openSmeltSelection(app, candidates, mode, quality);
        }, { once: true });
      });
    }, 50);
  };

  /**
   * 鎵撳紑鐔旂偧澶氶€夌晫闈?   */
  function openSmeltSelection(app, candidates, mode, quality) {
    const needCount = mode === 'same' ? 3 : 5;
    const modeName = mode === 'same' ? '同品质回收' : '升级熔炼';
    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };
    const qc = qColors[quality] || '#6b7280';

    // 跟踪选中项
    const selectedIds = new Set();

    function renderSelection() {
      const cost = getSmeltCost(quality);
      const selectedCount = selectedIds.size;
      const canConfirm = selectedCount === needCount;

      const itemsHtml = candidates.map(e => {
        const isSelected = selectedIds.has(e.id);
        const equipStatDisplay = (Array.isArray(e.fixed_affixes) && e.fixed_affixes.length)
          ? e.fixed_affixes.map(a => a.label).join(" ") : e.stat || "";
        const style = isSelected
          ? 'border:2px solid #fbbf24;background:rgba(251,191,36,.08);cursor:pointer'
          : 'border:1px solid transparent;cursor:pointer';
        return `<article class="equip-card smelt-select-item" data-smelt-eqid="${e.id}" style="${style};margin-bottom:4px;padding:8px 10px">
          <div style="display:flex;align-items:center;gap:8px">
            <input type="checkbox" class="smelt-checkbox" data-smelt-eqid="${e.id}" ${isSelected ? 'checked' : ''} style="accent-color:#fbbf24;width:16px;height:16px;cursor:pointer">
            <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:32px;height:32px;font-size:14px">${e.name.slice(0,1)}</div>
            <div class="card-body" style="flex:1">
              <div class="name-line"><strong>${e.name}</strong><span style="color:${qc};font-weight:700">Lv.${e.level}</span></div>
              <p style="font-size:11px">${equipStatDisplay}</p>
            </div>
            ${isSelected ? '<span style="color:#fbbf24;font-size:18px">鉁?/span>' : ''}
          </div></article>`;
      }).join('');

      // 棰勮
      let previewHtml = '';
      if (canConfirm) {
        const selectedEquips = candidates.filter(e => selectedIds.has(e.id));
        const preview = previewSmelt(selectedEquips);
        if (preview.success) {
          if (preview.mode === 'same') {
            const samplesHtml = (preview.resultSamples || []).map(s =>
              `<span style="color:#4ade80">${s.name} (${s.stat})</span>`
            ).join(' / ');
            previewHtml = `<div style="margin-top:12px;padding:10px;background:rgba(74,222,128,.08);border-radius:6px;border:1px solid rgba(74,222,128,.2)">
              <p style="color:#4ade80;font-size:13px;font-weight:600;margin:0 0 4px">馃憗锔?鐔旂偧棰勮锛堥殢鏈鸿幏寰椾互涓嬩箣涓€锛?/p>
              <p style="font-size:14px;margin:4px 0">${samplesHtml}</p>
              <p style="color:#888;font-size:11px;margin:4px 0 0">娑堣€?${fmt(preview.cost)} 閾朵袱 | 鎴愬姛鐜?${preview.successRate}%</p>
            </div>`;
          } else {
            const samplesHtml = (preview.resultSamples || []).map(s =>
              `<span style="color:#4ade80">${s.name} (${s.stat})</span>`
            ).join(' / ');
            previewHtml = `<div style="margin-top:12px;padding:10px;background:rgba(239,68,68,.08);border-radius:6px;border:1px solid rgba(239,68,68,.2)">
              <p style="color:#ef4444;font-size:13px;font-weight:600;margin:0 0 4px">馃憗锔?鍗囩骇鐔旂偧棰勮锛堟垚鍔熸椂闅忔満鑾峰緱浠ヤ笅涔嬩竴锛?/p>
              <p style="font-size:14px;margin:4px 0">鐩爣鍝佽川锛?span style="color:${qColors[preview.targetQuality] || '#6b7280'};font-weight:700">${getSmeltQualityText(preview.targetQuality)}</span></p>
              <p style="font-size:14px;margin:4px 0">${samplesHtml}</p>
              <p style="color:#888;font-size:11px;margin:4px 0 0">娑堣€?${fmt(preview.cost)} 閾朵袱 | 鎴愬姛鐜?${preview.successRate}% | 澶辫触杩旇繕3浠?/p>
            </div>`;
          }
        }
      }

      const confirmBtnClass = canConfirm ? 'primary-action' : 'secondary-btn';
      const confirmStyle = canConfirm
        ? 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff'
        : 'opacity:0.4;cursor:not-allowed';

      return `<div style="font-size:14px">
        <p style="color:#888;font-size:12px;margin-bottom:4px">
          ${modeName} 路 <span style="color:${qc}">${getSmeltQualityText(quality)}</span>
          路 宸查€?<span style="color:#fbbf24;font-weight:700">${selectedCount}/${needCount}</span> 浠?        </p>
        <div class="card-list" style="max-height:280px;overflow-y:auto">${itemsHtml}</div>
        ${previewHtml}
        <p style="color:#666;font-size:11px;margin-top:6px;text-align:center">${mode === 'same' ? '閫変腑3浠跺悓鍝佽川瑁呭杩涜鍥炴敹' : '閫変腑5浠跺悓鍝佽川瑁呭灏濊瘯鍗囩骇'}</p>
      </div>`;
    }

    showModal(app, {
      title: `馃敟 ${modeName} 鈥?${getSmeltQualityText(quality)}`,
      body: renderSelection(),
      buttons: [
        {
          text: '杩斿洖',
          class: 'secondary-btn',
          action: () => {
            // 杩斿洖鐔旂偧缁勯€夋嫨
            ACTION_HANDLERS['open-smelt'](app);
          },
        },
        {
          text: mode === 'same' ? '纭鍥炴敹' : '纭鐔旂偧',
          class: selectedIds.size === needCount ? 'primary-action' : 'secondary-btn',
          style: selectedIds.size === needCount ? 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff' : 'opacity:0.4',
          action: () => {
            if (selectedIds.size !== needCount) return;

            const selectedEquips = candidates.filter(e => selectedIds.has(e.id));
            const preview = previewSmelt(selectedEquips);
            if (!preview.success) { app.addBattleLog(preview.error); return; }

            // 纭寮圭獥
            showSmeltConfirm(app, selectedEquips, mode, quality, preview);
          },
        },
      ],
    });

    // 缁戝畾checkbox浜嬩欢
    setTimeout(() => {
      const checkboxes = app.root.querySelectorAll('.smelt-checkbox');
      checkboxes.forEach(cb => {
        cb.addEventListener('change', () => {
          const eqId = cb.dataset.smeltEqid;
          if (cb.checked) {
            if (selectedIds.size >= needCount) {
              cb.checked = false;
              app.addBattleLog(`最多选择 ${needCount} 件装备。`);
              return;
            }
            selectedIds.add(eqId);
          } else {
            selectedIds.delete(eqId);
          }
          // 閲嶆柊娓叉煋褰撳墠寮圭獥
          showModal(app, {
            title: `馃敟 ${modeName} 鈥?${getSmeltQualityText(quality)}`,
            body: renderSelection(),
            buttons: [
              {
                text: '杩斿洖',
                class: 'secondary-btn',
                action: () => { ACTION_HANDLERS['open-smelt'](app); },
              },
              {
                text: mode === 'same' ? '纭鍥炴敹' : '纭鐔旂偧',
                class: selectedIds.size === needCount ? 'primary-action' : 'secondary-btn',
                style: selectedIds.size === needCount ? 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff' : 'opacity:0.4',
                action: () => {
                  if (selectedIds.size !== needCount) return;
                  const eqs = candidates.filter(e => selectedIds.has(e.id));
                  const pv = previewSmelt(eqs);
                  if (!pv.success) { app.addBattleLog(pv.error); return; }
                  showSmeltConfirm(app, eqs, mode, quality, pv);
                },
              },
            ],
          });
          // 閲嶆柊缁戝畾浜嬩欢
          setTimeout(() => {
            const newCbs = app.root.querySelectorAll('.smelt-checkbox');
            newCbs.forEach(ncb => {
              const eqId2 = ncb.dataset.smeltEqid;
              if (selectedIds.has(eqId2)) ncb.checked = true;
            });
          }, 10);
        }, { once: true });
      });
    }, 50);
  }

  /**
   * 鐔旂偧纭寮圭獥
   */
  function showSmeltConfirm(app, selectedEquips, mode, quality, preview) {
    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };
    const qc = qColors[quality] || '#6b7280';

    const materialsHtml = preview.materials.map(m =>
      `<div style="color:${qc};font-size:13px">${m.name} (${getSmeltQualityText(m.quality)})</div>`
    ).join('');

    let resultHtml = '';
    if (preview.mode === 'same') {
      const samplesHtml = (preview.resultSamples || []).map(s =>
        `<div style="color:#4ade80;font-size:14px">${s.name} <span style="font-size:11px;color:#888">(${s.stat})</span></div>`
      ).join('');
      resultHtml = `
        <p style="color:#4ade80;font-size:15px;font-weight:700;margin-bottom:4px">闅忔満浜у嚭浠ヤ笅涔嬩竴锛?/p>
        ${samplesHtml}
        <p style="color:#888;font-size:11px;margin-top:4px">鎴愬姛鐜?100%</p>`;
    } else {
      const targetQc = qColors[preview.targetQuality] || '#6b7280';
      const samplesHtml = (preview.resultSamples || []).map(s =>
        `<div style="color:#4ade80;font-size:14px">${s.name} <span style="font-size:11px;color:#888">(${s.stat})</span></div>`
      ).join('');
      resultHtml = `
        <p style="color:${targetQc};font-size:13px;font-weight:600;margin-bottom:2px">目标品质：${getSmeltQualityText(preview.targetQuality)}</p>
        <p style="color:#4ade80;font-size:15px;font-weight:700;margin-bottom:4px">鎴愬姛鏃堕殢鏈轰骇鍑猴細</p>
        ${samplesHtml}
        <p style="color:#fbbf24;font-size:13px;margin-top:6px">鎴愬姛鐜?<span style="font-size:16px;font-weight:700">80%</span></p>
        <p style="color:#ef4444;font-size:12px;margin-top:2px">鈿?澶辫触鏃惰繑杩橀殢鏈?浠舵潗鏂?/p>`;
    }

    showModal(app, {
      title: mode === 'same' ? '确认同品质回收' : '确认升级熔炼',
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#888;margin-bottom:8px">熔炼材料（${preview.materials.length} 件）</p>
        <div style="margin-bottom:12px">${materialsHtml}</div>
        <p style="font-size:20px;margin:8px 0">鈫?/p>
        ${resultHtml}
        <p style="color:#888;font-size:12px;margin-top:8px">娑堣€?${fmt(preview.cost)} 閾朵袱</p>
        <p style="color:#666;font-size:11px">鏉愭枡瑁呭娑堝け 路 100%杩旇繕缁忛獙鍊?/p>
      </div>`,
      buttons: [
        {
          text: '鍙栨秷',
          class: 'secondary-btn',
          action: () => {},
        },
        {
          text: mode === 'same' ? '纭鍥炴敹' : '纭鐔旂偧',
          class: 'primary-action',
          style: 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff',
          action: () => {
            const equipIds = selectedEquips.map(e => e.id);
            const result = executeSmelt(app.state, equipIds);
            if (!result.success) {
              app.addBattleLog(result.error || '鐔旂偧澶辫触');
              return;
            }
            const withVip = applyVipExp(app, result.newState, result.cost);
            app.setState(withVip);
            saveToLocal(app.state);

            let logMsg = '';
            if (result.mode === 'same') {
              logMsg = `熔炼完成！消耗【${result.consumedNames.join("、")}】 -> 获得【${result.newEquip.name}】（${getSmeltQualityText(result.newEquip.quality)}）`;
            } else {
              if (result.upgradeSuccess) {
                logMsg = `升级熔炼成功！消耗【${result.consumedNames.join("、")}】 -> 获得【${result.newEquip.name}】（${getSmeltQualityText(result.newEquip.quality)}）`;
              } else {
                logMsg = `升级熔炼失败！消耗【${result.consumedNames.filter((n) => !result.returnedNames.includes(n)).join("、")}】 -> 返还【${result.returnedNames.join("、")}】`;
              }
            }
            if (result.expReturn > 0) {
              logMsg += ` | 杩旇繕缁忛獙鍊?+${result.expReturn}`;
            }
            app.addBattleLog(logMsg);
            track('equip_smelt', {
              mode: result.mode,
              quality,
              upgradeSuccess: result.upgradeSuccess,
              newEquip: result.newEquip ? result.newEquip.name : null,
            });
            app.render();
          },
        },
      ],
    });
  }

  // worldboss
  ACTION_HANDLERS['boss-attack'] = (app, btn) => {
    const today = getScoreboardKey();
    if (app._bossDate !== today) { app._bossAttempts = 0; app._bossDamage = {}; app._bossDate = today; }
    const maxAttempts = getDailyAttempts();
    if ((app._bossAttempts||0) >= maxAttempts) { showToast(app, '今日挑战次数已用完'); return; }
    if (app._bossTimer) return;
    app._bossAttempts = (app._bossAttempts||0) + 1;
    const bossId = btn.dataset.bossId;
    const bossConf = getBossById(bossId);
    if (!bossConf) return;

    // 构建初始战斗状态
    const { allies, enemies, maxRounds } = generateBossBattle(bossConf, app.state.team || []);
    app._bossCombat = initBossCombat(allies, enemies, maxRounds);
    app._bossCombat.bossId = bossId;
    app._bossCombat.bossName = bossConf.name;
    app.render(); // 绔嬪嵆鏄剧ず鎴樻枟鐣岄潰

    // 1 秒推进一回合，直到结束
    app._bossTimer = setInterval(() => {
      if (!app._bossCombat || app._bossCombat.phase === "done") {
        clearInterval(app._bossTimer);
        app._bossTimer = null;
        // 缁撶畻浼ゅ
        const dmg = calcBossDamage(app._bossCombat);
        app._bossDamage = app._bossDamage || {};
        app._bossDamage[bossId] = (app._bossDamage[bossId]||0) + dmg;
        const totalDmg = Object.values(app._bossDamage).reduce((s,v)=>s+v,0);
        const silver = Math.floor(dmg * 0.03);
        const bossRewardState = addRewards(app.state, { silver });
        app.setState(bossRewardState);
        // 淇濆瓨鎴樻枟缁撴灉
        app._bossResult = {
          victory: app._bossCombat.victory,
          rounds: app._bossCombat.currentRound,
          dmg, silver, totalDmg,
          bossName: bossConf.name,
        };
        delete app._bossCombat;
        saveToLocal(app.state);
      } else {
        advanceBossRound(app._bossCombat);
      }
      app.render();
    }, 1000);
  };

  // worldboss 鍏抽棴缁撶畻闈㈡澘
  ACTION_HANDLERS['close-boss-result'] = (app) => {
    delete app._bossResult;
    app.render();
  };

  // 浼犺鍓湰浜嬩欢
  ACTION_HANDLERS['bio-select-hero'] = (app, btn) => { handleBioSelectHero(app, btn); };
  ACTION_HANDLERS['bio-back-list'] = (app) => { handleBioBackToList(app); };
  ACTION_HANDLERS['bio-challenge'] = (app, btn) => { handleBioChallenge(app, btn); };
  ACTION_HANDLERS['bio-close-combat'] = (app) => { handleBioCloseCombat(app); };

  // council
  ACTION_HANDLERS['council-start'] = (app) => { handleCouncilStart(app); };
  ACTION_HANDLERS['council-choose'] = (app, btn) => { handleCouncilChoose(app, btn); };
  ACTION_HANDLERS['council-continue'] = (app) => { handleCouncilContinue(app); };
  ACTION_HANDLERS['council-back'] = (app) => { handleCouncilBack(app); };
  ACTION_HANDLERS['council-toggle-history'] = (app) => { handleCouncilToggleHistory(app); };

  // claim-milestone
  ACTION_HANDLERS['claim-milestone'] = (app, btn) => {
    const milestoneId = btn.dataset.milestoneId;
    if (!milestoneId) return;
    const result = claimMilestone(app.state, milestoneId);
    if (result && !result.error) {
      app.setState(app.state);
      saveToLocal(app.state);
      app._milestoneNotice = {
        type: "success",
        title: "里程碑奖励已领取",
        message: `${result.milestone?.title || "当前里程碑"}奖励已到账。`,
      };
      app._milestoneRetry = null;
      showToast(app, "里程碑奖励已领取");
    } else {
      const reasonMap = {
        not_found: "未找到对应的里程碑记录。",
        not_reached: "当前条件尚未达成，请继续推进进度后再领取。",
        already_claimed: "这份里程碑奖励已经领取过了。",
      };
      app._milestoneNotice = {
        type: result?.error === "not_found" ? "error" : "warning",
        title: "暂时无法领取里程碑奖励",
        message: reasonMap[result?.error] || "请稍后重试当前操作。",
      };
      app._milestoneRetry = { action: "claim-milestone", milestoneId };
      showToast(app, "里程碑奖励暂时无法领取");
    }
    app.render();
  };
  ACTION_HANDLERS['milestone-retry-last'] = (app) => {
    const retry = app._milestoneRetry;
    if (!retry) return;
    if (retry.action === "claim-milestone") {
      ACTION_HANDLERS['claim-milestone'](app, { dataset: { milestoneId: retry.milestoneId } });
    }
  };

  // 闄愭椂娲诲姩棰嗗彇
  ACTION_HANDLERS['claim-event-reward'] = (app, btn) => {
    const eventId = btn.dataset.eventId;
    if (!eventId) return;
    handleClaimEventReward(app, eventId);
  };
  ACTION_HANDLERS['dismiss-events-notice'] = (app) => {
    app._eventsNotice = null;
    app._eventsRetry = null;
    app.render();
  };
  ACTION_HANDLERS['events-retry-last'] = (app) => {
    const retry = app._eventsRetry;
    if (!retry) return;
    if (retry.action === "claim-event-reward") {
      handleClaimEventReward(app, retry.eventId);
    }
  };
  ACTION_HANDLERS['dismiss-config-status'] = (app) => {
    app.configStatusNotice = null;
    if (typeof window !== "undefined" && window.ShuihuGame) {
      window.ShuihuGame.configStatusNotice = null;
    }
    app.render();
  };

  // ===== 鑱氫箟澹版湜绯荤粺 =====
  // 鎵撳紑鑱氫箟纭寮圭獥
  ACTION_HANDLERS['prestige-open-confirm'] = (app) => {
    const state = app.state;
    if (!canPrestige(state)) {
      const highest = state.progress?.highestStageCleared || 0;
      const level = state.player?.level || 1;
      let reason = '';
      if (highest < PRESTIGE_UNLOCK_STAGE) reason = `需通关至第 ${PRESTIGE_UNLOCK_STAGE} 章（当前第 ${highest} 章）`;
      else if (level < PRESTIGE_UNLOCK_LEVEL) reason = `等级需达到 ${PRESTIGE_UNLOCK_LEVEL} 级（当前 Lv.${level}）`;
      else reason = '聚义值已达上限或仍在冷却中';
      showToast(app, `无法聚义：${reason}`, 3000);
      return;
    }
    const reward = calculatePrestigeValue(state);
    const highest = state.progress?.highestStageCleared || 0;
    showModal(app, {
      title: '鈿?纭鑱氫箟',
      body: `<div style="text-align:center;line-height:2;font-size:13px">
        <p style="color:#fbbf24;margin:0">"濂芥眽鑱氫簡鍙堟暎锛屾暎浜嗗張鑱氾紝</p>
        <p style="color:#fbbf24;margin:0">姣忎竴娆¤仛涔夛紝姊佸北閮芥瘮涓婁竴娆℃洿寮恒€?</p>
        <hr style="border-color:#5a4510;margin:10px 0">
        <p style="color:#e0e0e0;margin:4px 0">当前进度：<strong>第 ${highest} 章</strong></p>
        <p style="color:#4ade80;margin:4px 0">鉁?鍙幏寰楄仛涔夊€硷細<strong>+${fmt(reward)}</strong></p>
        <p style="color:#ef4444;margin:8px 0;font-size:11px">鈿狅笍 鑱氫箟鍚庣珷鑺傝繘搴﹀皢鍥炲埌绗?绔?/p>
        <p style="color:#a89060;margin:4px 0;font-size:11px">鉁?濂芥眽/瑁呭/寤虹瓚/灏嗛瓊绛夊叏閮ㄤ繚鐣?/p>
      </div>`,
      buttons: [
        { text: '纭鑱氫箟', class: 'primary-action', action: () => {
          const result = executePrestige(app.state);
          if (result && !result.error) {
            app.setState(result.state);
            saveToLocal(app.state);
            showToast(app, `聚义成功，获得 ${fmt(result.reward)} 聚义值`, 3000);
            track("prestige_execute", { count: result.state.prestige?.count, reward: result.reward });
          } else {
            showToast(app, `聚义失败：${result?.error || "未知错误"}`, 3000);
          }
          app.render();
        }},
        { text: '鏆備笉鑱氫箟', class: '', action: () => {} },
      ],
    });
  };

  // prestige-buy-item
  ACTION_HANDLERS['prestige-buy-item'] = (app, btn) => {
    const itemId = btn.dataset.itemId;
    if (!itemId) return;
    const result = buyPrestigeItem(app.state, itemId);
    if (result.error) {
      showToast(app, `购买失败：${result.error}`, 3000);
      return;
    }
    app.setState(result.state);
    saveToLocal(app.state);
    showToast(app, `成功购买 ${result.item.name}`, 2500);
    track("prestige_buy_item", { itemId });
    app.render();
  };

  // 鑱氫箟鍥炴函AVG閫夋嫨
  ACTION_HANDLERS['prestige-recall-choice'] = (app) => {
    const choices = app.state.avgChoices || [];
    if (choices.length === 0) {
      showToast(app, '暂无历史选择可回溯', 3000);
      return;
    }
    const lastChoice = choices[choices.length - 1];
    const choiceId = typeof lastChoice === 'string' ? lastChoice : (lastChoice.choiceId || lastChoice.id || '');
    const result = executeRecallChoice(app.state, choiceId);
    if (result.error) {
      showToast(app, `回溯失败：${result.error}`, 3000);
      return;
    }
    app.setState(result.state);
    saveToLocal(app.state);
    showToast(app, '已回溯最近选择，可重新改写命运', 3000);
    track("prestige_recall_choice", { choiceId });
    app.render();
  };

  // 鎴樻枟鎴樻姤鏌ョ湅
  ACTION_HANDLERS['show-battle-report'] = (app) => {
    const logs = getBattleLogs(app.state);
    const reportHtml = logs
      .map((line) => `<p style="margin:2px 0;font-size:11px;${line.includes("暴击") ? "color:#fbbf24" : "color:#a0a0b0"}">${line}</p>`)
      .join("");
    showModal(app, {
      title: '鎴樻枟鎴樻姤',
      body: `<div class="terminal-log" style="max-height:300px;overflow-y:auto;background:#0a0a14;padding:8px;border-radius:6px;font-family:monospace">${reportHtml}</div>`,
      buttons: [{ text: '鍏抽棴', class: 'primary-action', action: () => {} }],
    });
  };

  // Click 事件委托（处理 data-action 和 data-tab）
  app.root.addEventListener("click", (e) => {
    // data-tab（Tab 切换）
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      const tabId = tabBtn.dataset.tab;
      if (app._currentModal) {
        // 寮圭獥鎵撳紑涓紝璁板綍pending tab
        app._pendingTab = tabId;
        closeModal(app);
        return;
      }
      app.activeTab = tabId;
      app.render();
      return;
    }

    // bond-toggle（羁绊折叠展开）
    const bondToggle = e.target.closest("[data-bond-toggle]");
    if (bondToggle) {
      const body = app.root.querySelector(`[data-bond-body="${bondToggle.dataset.bondToggle}"]`);
      if (body) {
        body.classList.toggle('bond-section-open');
        bondToggle.classList.toggle('bond-expanded');
        const arrow = bondToggle.querySelector('.bond-section-arrow');
        if (arrow) arrow.textContent = body.classList.contains('bond-section-open') ? "▼" : "▶";
      }
      return;
    }

    // data-category锛堟洿澶氶〉闈㈠垎绫诲垏鎹級
    const catBtn = e.target.closest("[data-category]");
    if (catBtn) {
      const catId = catBtn.dataset.category;
      // 切换标签激活态
      app.root.querySelectorAll(".more-cat-tab").forEach(t => {
        const active = t.dataset.category === catId;
        t.classList.toggle("is-active", active);
        t.style.borderColor = active ? "#fbbf24" : "var(--border)";
        t.style.background = active ? "rgba(251,191,36,.12)" : "transparent";
        t.style.color = active ? "#fbbf24" : "#9ca3af";
      });
      // 鍒囨崲闈㈡澘鏄鹃殣
      app.root.querySelectorAll("[data-category-panel]").forEach(p => {
        p.style.display = p.dataset.categoryPanel === catId ? "grid" : "none";
      });
      return;
    }

    // data-action锛堟搷浣滄寜閽級
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    const handler = ACTION_HANDLERS[action];
    if (handler) handler(app, actionBtn);
  });

  // Change 事件委托（处理 select 元素：装备穿戴、灵兽上阵）
  app.root.addEventListener("change", (e) => {
    const selectEl = e.target.closest("[data-action]");
    if (!selectEl) return;

    // equip-hero锛堣澶囩┛鎴翠笅鎷夛級
    if (selectEl.dataset.action === 'equip-hero') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const equipId = selectEl.dataset.equipId;
      const equip = getEquipment(app.state).find(eq => eq.id === equipId);
      const hero = getHeroes(app.state).find(h => h.id === heroId);
      const next = equipItem(app.state, equipId, heroId);
      if (next) {
        app.setState(next); saveToLocal(app.state);
        app.addBattleLog(`${equip?.name || '瑁呭'} 宸茬┛鎴磋嚦 ${hero?.name || heroId}`);
        track("equip_wear", { equip: equipId, hero: heroId });
      }
    }

    // equip-pet锛堢伒鍏戒笂闃典笅鎷夛級
    if (selectEl.dataset.action === 'equip-pet') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const petId = selectEl.dataset.petId;
      const next = equipPet(app.state, heroId, petId);
      if (next) { app.setState(next); saveToLocal(app.state); }
    }

    // formation-slot-select锛堥樀鍨嬬珯浣嶅垎閰嶄笅鎷夛級
    if (selectEl.dataset.action === 'formation-slot-select') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const slotIdx = parseInt(selectEl.dataset.slotIdx, 10);
      if (isNaN(slotIdx)) return;
      const next = assignSlot(app.state, heroId, slotIdx);
      if (next === app.state) return;
      app.setState(next);
      saveToLocal(app.state);
      showToast(app, `濂芥眽宸插垎閰嶈嚦绔欎綅 ${slotIdx + 1}`);
    }
  });
}
