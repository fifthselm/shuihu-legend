// 水浒好汉传 V1.5.6 — 事件绑定系统
import { showToast, showModal, closeModal, showCloudSaveDialog, fmt,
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
import { saveToLocal, loadFromLocal } from "../systems/save.js";
import { uploadSave, downloadSave, getRankings } from "../systems/network.js";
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
import { claimReward as dqClaimReward, addUpgradeProgress, checkQuestCompletion } from "../systems/dailyQuests.js";
import { claimAchievement } from "../systems/achievements.js";
import { handleToggleMail, handleClaimMail, handleClaimAllMail } from "./panels/mail.js";
import { sendMail } from "../systems/mail.js";
import { handleChallengeDaily, handleChallengeBoss, handleClaimBossReward } from "./panels/dungeon.js";
import { buyProduct, openFragmentPack as shopOpenFragmentPack } from "../systems/shop.js";
import { useStaminaPotion, useFragmentPack } from "../systems/bag.js";
import { handleBagCategory } from "./panels/bag.js";
import {
  handleClaimBattlePassReward, handleActivatePremium,
} from "./panels/battlePass.js";
import { handleGuildShowCreate, handleGuildShowJoin, handleGuildCancelCreate, handleGuildCreate,
  handleGuildDonate, handleGuildDonatePreset, handleGuildBossAttack, handleGuildKick,
  handleGuildLeave, handleRefreshGuild,
  handleWarRefresh, handleGuildWarAttack, handleWarRanking,
} from "./panels/guild.js";
import { equipSkin, getHeroSkin, getSkins } from "../systems/skins.js";
import { canRebirth, doRebirth, calcRebirthReward } from "../systems/rebirth.js";
import {
  handleFriendSearch, handleFriendAdd, handleFriendGift,
  handleFriendRemove, handleRefreshFriends,
} from "./panels/friends.js";
import { handleChatChannel, handleChatSend } from "./panels/chat.js";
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
    showToast(app, `🎉 VIP 升级！${withVip._vipLevelUp.from} → ${withVip._vipLevelUp.to}`, 3000);
  }
  return withVip;
}

const ACTION_HANDLERS = {};

export function bindEvents(app) {
  // ===== 移除旧的事件监听器，防止重复绑定（同时避免重建ACTION_HANDLERS） =====
  if (app._delegatedBound) return;
  app._delegatedBound = true;

  // ===== Action 映射表 =====

  // start（启动游戏）
  ACTION_HANDLERS['start'] = async (app, btn) => {
    btn.disabled = true;
    try {
      const cloud = await downloadSave();
      if (cloud && cloud.data && cloud.data.state) {
        const localData = loadFromLocal();
        const cloudTime = cloud.data.timestamp || 0;
        const localTime = localData ? localData.timestamp : 0;
        if (cloudTime > localTime) {
          showCloudSaveDialog(app, cloud.data.state);
          btn.disabled = false;
          return;
        }
      }
    } catch (e) { /* 网络不可用 */ }
    btn.disabled = false;
    app.start();
    // 检查启动时是否处于剧情关卡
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

  // battle-tick（手动推进）— 保留兼容
  ACTION_HANDLERS['battle-tick'] = (app) => { doBattleTick(app, false); };

  // battle-auto（切换自动）
  ACTION_HANDLERS['battle-auto'] = (app, btn) => {
    if (app.state.battle?.status === "auto") { stopAuto(app); app.render(); }
    else { app.state.battle.status = "auto"; btn.classList.add("is-active"); startAuto(app); }
  };

  // stage-prev（回到上一关挂机）
  ACTION_HANDLERS['stage-prev'] = (app) => {
    stopAuto(app);
    const currentStage = app.state.progress?.currentStageId || 1;
    const prev = Math.max(1, currentStage - 1);
    app.state.progress = { ...app.state.progress, currentStageId: prev };
    app.state.battle = {}; // 重置战斗状态
    saveToLocal(app.state);
    app.render();
    showToast(app, `回到第${prev}关挂机`);
  };

  // stage-next（进入下一关）
  ACTION_HANDLERS['stage-next'] = (app) => {
    stopAuto(app);
    const currentStage = app.state.progress?.currentStageId || 1;
    const next = currentStage + 1;
    app.state.progress = { ...app.state.progress, currentStageId: next };
    app.state.battle = {};
    saveToLocal(app.state);
    app.render();
  };

  // stage-jump（跳转到指定关卡）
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
    showToast(app, `跳转至第${stage}关`);
  };

  // battle-speed（倍速切换）
  ACTION_HANDLERS['battle-speed'] = (app) => { toggleSpeed(app); };

  // toggle-battle-speed（Header上下文操作栏：倍速切换）
  ACTION_HANDLERS['toggle-battle-speed'] = (app) => { toggleSpeed(app); };

  // toggle-auto-battle（Header上下文操作栏：自动战斗）
  ACTION_HANDLERS['toggle-auto-battle'] = (app, btn) => {
    if (app.state.battle?.status === "auto") { stopAuto(app); }
    else { app.state.battle.status = "auto"; btn.classList.add("is-active"); startAuto(app); }
  };

  // claim-idle（领取离线收益）
  ACTION_HANDLERS['claim-idle'] = (app) => {
    const offlineMs = Date.now() - (app.state.idle?.lastTickAt || Date.now());
    const result = calculateIdleReward(app.state, offlineMs);
    const next = addRewards(app.state, { silver: result.silver || 0, grain: result.grain || 0 });
    next.idle = { ...next.idle, lastTickAt: Date.now(), offlineMinutes: 0 };
    // 追踪银两统计
    if (result.silver) {
      if (!next.stats) next.stats = { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 };
      next.stats.totalSilverEarned = (next.stats.totalSilverEarned || 0) + (result.silver || 0);
    }
    app.setState(next);
    saveToLocal(app.state);
    const events = (result.events || []).map(e => e.text || e).join("；");
    app.addBattleLog(`领取离线收益：银两 x${fmt(result.silver || 0)}、粮草 x${result.grain || 0}。${events}`);
    track("idle_claim", { silver: result.silver, offlineMin: Math.floor(offlineMs / 60000) });
  };

  // activate-monthly-card（激活月卡）
  ACTION_HANDLERS['activate-monthly-card'] = (app) => {
    if (app.state.player.monthlyCard) { app.addBattleLog("月卡已激活，无需重复开通。"); return; }
    const next = activateMonthlyCard(app.state);
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog("月卡激活成功！银两挂机收益 +50%，有效期30天！");
  };

  // activate-lifetime-card（激活终身卡）
  ACTION_HANDLERS['activate-lifetime-card'] = (app) => {
    if (app.state.player.lifetimeCard) { app.addBattleLog("终身卡已激活，无需重复开通。"); return; }
    const next = activateLifetimeCard(app.state);
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog("终身卡激活成功！银两挂机收益 +30%，永久有效！");
  };

  // upgrade-hero（好汉升级）
  ACTION_HANDLERS['upgrade-hero'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    if (!hero) return;
    const oldLevel = hero.level || 1;
    const oldPower = hero.power || 0;
    const cost = (hero.level || 1) * 50;
    if (app.state.resources.silver < cost) { showToast(app, '银两不足，无法升级'); return; }
    const next = upgradeHero(spendSilver(app.state, cost), heroId);
    if (next) {
      const withVip = applyVipExp(app, next, cost); app.setState(withVip); saveToLocal(app.state);
      const updatedHero = getHeroes(app.state).find(h => h.id === heroId);
      const newLevel = updatedHero?.level || (oldLevel + 1);
      const newPower = updatedHero?.power || 0;
      const powerGain = newPower - oldPower;
      showToast(app, `${hero.name} 升至 Lv.${newLevel} 战力 ↑${powerGain}`);
      track("hero_upgrade", { hero: heroId, level: newLevel }); addUpgradeProgress();
    } else {
      showToast(app, '银两不足，无法升级');
    }
  };

  // upgrade-hero-x10（好汉升10级）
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
      showToast(app, `${hero.name} ${oldLevel}→${updatedHero?.level || '?'} 连升${successCount}级`);
    } else {
      showToast(app, '银两不足，无法升级');
    }
  };

  // upgrade-hero-max（好汉升满）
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
      showToast(app, `${hero.name} 连升${count}级 ${oldLevel}→${updatedHero?.level || '?'}`);
    } else {
      showToast(app, '银两不足，无法升级');
    }
  };

  // starup-hero（好汉升星）
  ACTION_HANDLERS['starup-hero'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    if (!hero || hero.star >= 6) return;
    const cost = hero.star <= 2 ? 1000 : hero.star <= 4 ? 5000 : 15000;
    const next = starUpHero(app.state, heroId);
    if (!next) { app.addBattleLog("资源不足，无法升星。"); return; }
    const withVip = applyVipExp(app, next, cost);
    app.setState(withVip); saveToLocal(app.state);
    app.addBattleLog(`${hero.name} 升星至 ${hero.star + 1} 星！`); track("hero_starup", { hero: heroId, star: hero.star + 1 });
  };

  // sort-heroes（好汉排序）
  ACTION_HANDLERS['sort-heroes'] = (app, btn) => {
    setHeroSort(app, btn.dataset.sortBy, btn.dataset.sortDir);
  };

  // enhance-equip（装备强化）
  ACTION_HANDLERS['enhance-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    const cost = (equip?.level || 1) * 200;
    const next = enhanceEquipment(app.state, equipId);
    if (!next) { showToast(app, '银两不足，无法强化'); return; }
    if (next.__blocked === 'breakthrough') { showToast(app, '已达等级上限，需突破'); return; }
    const withVip = applyVipExp(app, next, cost);
    app.setState(withVip); saveToLocal(app.state);
    showToast(app, `强化成功！${equip?.name || '装备'} Lv.${equip?.level + 1 || '?'}`);
    track("equip_enhance", { equip: equipId });
  };

  // enhance-all（装备一键强化）
  ACTION_HANDLERS['enhance-all'] = (app) => {
    const equips = getEquipment(app.state);
    if (!equips.length) { showToast(app, '没有可强化的装备'); return; }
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
        break; // 银两不够就停
      }
    }
    if (enhancedCount > 0) {
      app.setState(state); saveToLocal(app.state);
      showToast(app, `${enhancedCount}件装备已强化`);
    } else if (blockedCount > 0) {
      showToast(app, '所有装备已达上限，需突破');
    } else {
      showToast(app, '银两不足，无法强化');
    }
  };

  // reforge-equip（装备洗炼）
  ACTION_HANDLERS['reforge-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;
    const cost = getReforgeCost(equip);
    if (app.state.resources.silver < cost) { app.addBattleLog("银两不足，无法洗炼。"); return; }
    const { oldAffixes, newAffixes } = previewReforge(equip);
    const oldHtml = oldAffixes.length
      ? oldAffixes.map(a => `<span style="color:#fbbf24">${a.label}</span>`).join(" ")
      : '<span style="color:#666">暂无词缀</span>';
    const newHtml = newAffixes.map(a => `<span style="color:#4ade80">${a.label}</span>`).join(" ");

    // 洗炼历史
    const history = getReforgeHistory(app.state, equipId);
    const historyHtml = history.length === 0
      ? '<p style="color:#666;text-align:center;font-size:12px;padding:4px">暂无洗炼记录</p>'
      : `<div class="card-list" style="max-height:120px;overflow-y:auto;margin-top:8px">${[...history].reverse().map((r, i) => `
        <article class="equip-card" style="flex-direction:column;align-items:flex-start;padding:4px 10px;font-size:11px">
          <p style="color:#999;margin:0">#${history.length - i} ${r.date} · 洗炼第${i + 1}次</p>
          <p style="margin:2px 0;color:#fbbf24"><span style="color:#666">旧：</span>${r.oldAffixes.length ? r.oldAffixes.join(' ') : '无'}</p>
          <p style="margin:0;color:#4ade80"><span style="color:#666">新：</span>${r.newAffixes.join(' ')}</p>
        </article>`).join("")}</div>`;

    showModal(app, {
      title: `${equip.name} — 洗炼预览`,
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#888;margin-bottom:4px">当前词缀</p>
        <p style="font-size:16px;margin-bottom:12px">${oldHtml}</p>
        <p style="color:#a78bfa;font-size:20px;margin:8px 0">↓ 洗炼后 ↓</p>
        <p style="font-size:16px;margin-bottom:12px">${newHtml}</p>
        <p style="color:#888;font-size:12px">消耗 ${fmt(cost)} 银两</p>
      </div>
      <div style="border-top:1px solid #374151;margin-top:12px;padding-top:8px">
        <p style="color:#fbbf24;font-size:13px;font-weight:600;margin:0 0 6px">📜 最近洗炼</p>
        ${historyHtml}
      </div>`,
      buttons: [
        {
          text: '保留',
          class: 'secondary-btn',
          action: () => { app.addBattleLog(`保留 ${equip.name} 现有洗炼词缀。`); }
        },
        {
          text: '替换',
          class: 'primary-action',
          action: () => {
            const next = applyReforge(app.state, equipId, newAffixes);
            if (!next) { app.addBattleLog("洗炼失败！"); return; }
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

  // enchant-equip（装备精炼）
  ACTION_HANDLERS['enchant-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;

    if (!canEnchant(equip)) { app.addBattleLog("附魔已达上限。"); return; }

    const enchant = getEnchant(equip);
    const cost = getEnchantCost(equip);

    // 获取各附魔石库存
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
          <p style="font-size:11px;color:#888">库存：${count}个 | 消耗：${needStones}石 + ${fmt(cost.silver)}银</p>
          ${!enoughStones ? '<p style="color:#ef4444;font-size:11px;margin:0">附魔石不足</p>' : ''}
          ${!enoughSilver ? '<p style="color:#ef4444;font-size:11px;margin:0">银两不足</p>' : ''}
        </div></article>`;
    }).join('');

    // 当前附魔状态
    const currentEnchantHtml = `<div style="margin-bottom:12px;padding:8px;background:rgba(124,58,237,.1);border-radius:6px">
      <p style="color:#c084fc;font-size:13px;font-weight:600;margin:0 0 4px">当前附魔 (${enchant.count || 0}/3次)</p>
      <p style="font-size:12px;margin:0">
        <span style="color:${enchant.atk > 0 ? '#c084fc' : '#666'}">攻+${enchant.atk || 0}</span>
        <span style="color:${enchant.hp > 0 ? '#c084fc' : '#666'};margin-left:12px">HP+${enchant.hp || 0}</span>
        <span style="color:${enchant.spd > 0 ? '#c084fc' : '#666'};margin-left:12px">速+${enchant.spd || 0}</span>
      </p>
    </div>`;

    showModal(app, {
      title: `${equip.name} — 选择附魔石`,
      body: `<div style="font-size:14px">
        ${currentEnchantHtml}
        <p style="color:#888;font-size:12px;margin-bottom:6px">选择附魔石类型进行精炼：</p>
        <div class="card-list">${stoneTypeListHtml}</div>
        <p style="color:#666;font-size:11px;margin-top:8px;text-align:center">每次精炼消耗递增（1→2→3石），结果高于当前值则替换</p>
      </div>`,
      buttons: [],
    });

    // 绑定附魔石选择（因为 showModal 后 DOM 新渲染）
    setTimeout(() => {
      const stoneCards = app.root.querySelectorAll('[data-enchant-stone]');
      stoneCards.forEach(card => {
        card.addEventListener('click', () => {
          const stoneType = card.dataset.enchantStone;
          const preview = previewEnchant(equip, stoneType);
          if (!preview) return;

          const info = ENCHANT_STONE_TYPES[stoneType];
          const betterClass = preview.willReplace ? 'color:#4ade80' : 'color:#fbbf24';
          const betterIcon = preview.willReplace ? '▲ 提升' : '▼ 保留';

          showModal(app, {
            title: `${equip.name} — 精炼预览`,
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#c084fc;margin-bottom:4px">${info.icon} ${info.name} 精炼</p>
              <p style="font-size:16px;margin-bottom:8px">
                当前：<span style="color:#888">${preview.currentLabel}</span>
                → 预览：<span style="${betterClass}">${preview.label} ${betterIcon}</span>
              </p>
              <p style="color:#888;font-size:12px">消耗 ${cost.stones}颗${info.name} + ${fmt(cost.silver)} 银两</p>
              <p style="color:#666;font-size:11px">附魔数值范围：atk 5-15 / hp 20-60 / spd 1-5</p>
            </div>`,
            buttons: [
              {
                text: '取消',
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: '确认精炼',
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

  // breakthrough-equip（装备突破）
  ACTION_HANDLERS['breakthrough-equip'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    if (!equip) return;

    if (!needsBreakthrough(equip)) { app.addBattleLog("该装备尚未达到突破条件。"); return; }

    const cost = getBreakthroughCost(equip);
    const preview = previewBreakthrough(equip);

    // 筛选同品质且未穿戴的材料装备（排除自身）
    const materialEquips = getEquipment(app.state).filter(m =>
      m.id !== equipId
      && m.quality === cost.materialQuality
      && (!m.owner || m.owner === '未穿戴')
    );

    if (materialEquips.length === 0) {
      app.addBattleLog(`需要${QUALITY_TEXT[cost.materialQuality]}品质的未穿戴装备作为突破材料，当前没有可用材料。`);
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
      title: `${equip.name} — 装备突破`,
      body: `<div style="font-size:14px">
        <div style="margin-bottom:12px;padding:8px;background:rgba(74,222,128,.1);border-radius:6px">
          <p style="color:#4ade80;font-size:13px;font-weight:600;margin:0 0 4px">突破预览</p>
          <p style="font-size:12px;margin:0">
            突破后名称：<span style="color:#4ade80">${preview.afterName}</span>
          </p>
          <p style="font-size:12px;margin:2px 0">
            等级上限：Lv.${preview.currentMaxLevel} → <span style="color:#4ade80">Lv.${preview.newMaxLevel}</span>
          </p>
          <p style="font-size:12px;margin:2px 0">
            基础属性：<span style="color:#888">${preview.currentStat}</span> → <span style="color:#4ade80">${preview.newStat} (+20%)</span>
          </p>
          <p style="color:#888;font-size:11px;margin:4px 0 0">消耗：${fmt(cost.silver)} 银两 + ${QUALITY_TEXT[cost.materialQuality]}品质装备 ×1</p>
        </div>
        <p style="color:#888;font-size:12px;margin-bottom:6px">选择突破材料（同品质未穿戴装备）：</p>
        <div class="card-list">${materialListHtml}</div>
      </div>`,
      buttons: [],
    });

    // 绑定材料选择
    setTimeout(() => {
      const materialCards = app.root.querySelectorAll('.breakthrough-material');
      materialCards.forEach(card => {
        card.addEventListener('click', () => {
          const materialId = card.dataset.materialId;
          const material = getEquipment(app.state).find(e => e.id === materialId);
          if (!material) return;

          // 二次确认
          showModal(app, {
            title: `确认突破 — ${equip.name}`,
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#4ade80;font-size:18px;font-weight:700;margin-bottom:8px">${preview.afterName}</p>
              <p style="font-size:15px;margin-bottom:8px">
                属性：<span style="color:#888">${preview.currentStat}</span> → <span style="color:#4ade80">${preview.newStat}</span>
              </p>
              <p style="font-size:13px;color:#888">
                Lv.${preview.currentMaxLevel} → Lv.${preview.newMaxLevel} (+10)
              </p>
              <p style="font-size:13px;color:#ef4444;margin-top:8px">
                ⚠ 将消耗 <span style="color:#fbbf24">${material.name} (Lv.${material.level})</span> 作为材料
              </p>
              <p style="color:#888;font-size:12px">消耗 ${fmt(cost.silver)} 银两</p>
            </div>`,
            buttons: [
              {
                text: '取消',
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: '确认突破',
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

  // unequip-item（装备卸下）
  ACTION_HANDLERS['unequip-item'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const equip = getEquipment(app.state).find(e => e.id === equipId);
    const next = unequipItem(app.state, equipId);
    if (next) { app.setState(next); saveToLocal(app.state); app.addBattleLog(`${equip?.name || '装备'} 已卸下。`); track("equip_unequip", { equip: equipId }); }
  };

  // open-equip-modal（打开装备穿戴弹窗）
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
        title: '无可穿戴好汉',
        body: '<p style="text-align:center;color:#888">所有好汉已穿戴同类装备，或尚未拥有好汉。</p>',
        buttons: [{ text: '确定', class: 'primary-action', action: () => {} }],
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
          <p>Lv.${h.level} · ${h.role||''} · ${'★'.repeat(h.star||1)}</p>
          <div class="stat-line"><span class="${powerClass}">战力 ${fmt(powerVal)}</span><span>攻 ${h.atk}</span><span>防 ${h.def||0}</span></div>
        </div></article>`;
    }).join('');
    showModal(app, {
      title: `<span style="color:${qc}">${equip.name}</span> — 选择好汉`,
      body: `<p style="font-size:12px;color:#888;margin-bottom:8px">${equip.stat} · ${QUALITY_TEXT[equip.quality]||equip.quality}</p>${heroListHtml}`,
      buttons: [],
    });
  };

  // equip-hero-click（弹窗内点击好汉穿戴装备）
  ACTION_HANDLERS['equip-hero-click'] = (app, btn) => {
    const equipId = btn.dataset.equipId;
    const heroId = btn.dataset.heroId;
    const equip = getEquipment(app.state).find(eq => eq.id === equipId);
    const hero = getHeroes(app.state).find(h => h.id === heroId);
    const next = equipItem(app.state, equipId, heroId);
    if (next) {
      closeModal(app);
      app.setState(next); saveToLocal(app.state);
      app.addBattleLog(`${equip?.name || '装备'} 已穿戴至 ${hero?.name || heroId}`);
      track("equip_wear", { equip: equipId, hero: heroId });
    }
  };

  // upgrade-building（建筑升级）
  ACTION_HANDLERS['upgrade-building'] = (app, btn) => {
    const buildingId = btn.dataset.buildingId;
    const next = upgradeBuilding(app.state, buildingId);
    if (!next) { app.addBattleLog("资源不足或已满级，无法升级。"); return; }
    // 计算建筑升级消耗的银两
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
    app.addBattleLog("建筑升级完成！"); track("building_upgrade", { building: buildingId });
  };

  // recruit-hero（招募好汉）
  ACTION_HANDLERS['recruit-hero'] = (app) => {
    const owned = getHeroes(app.state).map(h => h.id);
    const pool = getRecruitPool();
    const available = pool.filter(h => !owned.includes(h.id));
    if (available.length === 0) { showToast(app, '当前招募池无可用好汉'); return; }
    const hero = available[Math.floor(Math.random() * available.length)];
    const cost = hero.rarity === 3 ? 5000 : hero.rarity === 2 ? 2000 : 500;
    const next = recruitHero(app.state, hero);
    if (!next) { showToast(app, '银两或将魂不足，无法招募'); return; }
    // 追踪招募统计
    if (!next.stats) next.stats = { totalWins: 0, totalRecruits: 0, totalSilverEarned: 0 };
    next.stats.totalRecruits = (next.stats.totalRecruits || 0) + 1;
    const withVip = applyVipExp(app, next, cost);
    // 招募赠送基础装备
    const starterEquip = {
      id: `blade_common_recruit_${Date.now().toString(36)}`,
      name: hero.rarity >= 3 ? "镔铁刀" : hero.rarity >= 2 ? "铁刀" : "木刀",
      quality: hero.rarity >= 3 ? "rare" : hero.rarity >= 2 ? "good" : "common",
      level: 1, star: 0, exp: 0, owner: "未穿戴",
      stat: hero.rarity >= 3 ? "攻+60" : hero.rarity >= 2 ? "攻+30" : "攻+10",
      fixed_affixes: [{ type: "atk", value: hero.rarity >= 3 ? 60 : hero.rarity >= 2 ? 30 : 10, label: `攻+${hero.rarity >= 3 ? 60 : hero.rarity >= 2 ? 30 : 10}` }],
      random_affixes: []
    };
    if (!withVip.equipment) withVip.equipment = [];
    withVip.equipment = [...withVip.equipment, starterEquip];
    app.setState(withVip); saveToLocal(app.state);
    showToast(app, `${hero.name}（${hero.nickname}）加入梁山义军！获赠${starterEquip.name}`);
  };

  // checkin（每日签到）
  ACTION_HANDLERS['checkin'] = (app) => {
    const cs = getCheckinState();
    const today = new Date().toISOString().slice(0, 10);
    if (cs.lastDate === today) {
      app.addBattleLog('今日已签到，明天再来吧！');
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
      title: `签到第${actualDay}天奖励`,
      content: `每日签到第${actualDay}天，获得银两 x${rewardSilver}${actualDay === 7 ? ' + 英雄碎片 x1' : ''}！`,
      attachments: [
        { name: "银两", type: "silver", amount: rewardSilver },
        ...(actualDay === 7 ? [{ name: "碎片包", type: "fragmentPack", amount: 1 }] : []),
      ],
    });
    if (actualDay === 7) {
      app.addBattleLog(`签到第7天！获得银两x${rewardSilver} + 英雄碎片x1！`);
      track("checkin", { day: 7, silver: rewardSilver });
    } else {
      app.addBattleLog(`签到第${actualDay}天！获得银两x${rewardSilver}！`);
      track("checkin", { day: actualDay, silver: rewardSilver });
    }
  };

  // upgrade-pet（灵兽升级）
  ACTION_HANDLERS['upgrade-pet'] = (app, btn) => {
    const petId = btn.dataset.petId;
    const pet = getPlayerPets(app.state).find(p => p.id === petId);
    const next = upgradePet(app.state, petId);
    if (!next) { app.addBattleLog("兽肉不足，无法升级灵兽。"); return; }
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog(`${pet?.name || '灵兽'} 升级至 Lv.${(pet?.level || 1) + 1}！`);
  };

  // unequip-pet（灵兽下阵）
  ACTION_HANDLERS['unequip-pet'] = (app, btn) => {
    const petId = btn.dataset.petId;
    const next = unequipPet(app.state, petId);
    if (next) { app.setState(next); saveToLocal(app.state); }
  };

  // synthesize-pets（合成灵兽）
  ACTION_HANDLERS['synthesize-pets'] = (app) => {
    const playerPets = getPlayerPets(app.state);
    const groups = {};
    for (const p of playerPets) {
      if (!groups[p.quality]) groups[p.quality] = [];
      groups[p.quality].push(p);
    }
    const candidates = Object.values(groups).find(g => g.length >= 3);
    if (!candidates) { app.addBattleLog("需要3只同品质灵兽才能合成。"); return; }
    const ids = candidates.slice(0, 3).map(p => p.id);
    const next = synthesizePets(app.state, ids);
    if (!next) { app.addBattleLog("合成失败，请确认灵兽品质。"); return; }
    const resultPets = getPlayerPets(next);
    const newPet = resultPets.find(p => !(app.state.pets || []).some(pp => pp.petId === p.id));
    const upgraded = resultPets.find(p => {
      const oldPet = (app.state.pets || []).find(pp => pp.petId === p.id);
      return oldPet && p.level > oldPet.level;
    });
    app.setState(next); saveToLocal(app.state);
    if (newPet) app.addBattleLog(`合成成功！获得 ${newPet.quality} 灵兽【${newPet.name}】！`);
    else if (upgraded) app.addBattleLog(`合成成功！${upgraded.name}（已拥有）提升至 Lv.${upgraded.level}！`);
    else app.addBattleLog("合成完成！");
  };

  // cloud-sync（云存档上传）
  ACTION_HANDLERS['cloud-sync'] = async (app, btn) => {
    btn.disabled = true;
    try {
      const result = await uploadSave(app.state);
      if (result) {
        app.cloudSynced = true;
        app.cloudSyncTime = Date.now();
        const sizeKB = result._meta?.saveSize ? Math.round(result._meta.saveSize / 1024) : '?';
        addSaveLog({ type: "cloud_upload", success: true, size: result._meta?.saveSize, msg: `上传成功，${sizeKB}KB` });
        showToast(app, `✅ 存档已上传 (${sizeKB}KB)`);
      } else {
        addSaveLog({ type: "cloud_upload", success: false, msg: "网络不可用" });
        showToast(app, "❌ 网络不可用，存档已保存到本地");
      }
    } catch (e) {
      addSaveLog({ type: "cloud_upload", success: false, msg: e.message });
      showToast(app, "❌ 上传失败");
    }
    btn.disabled = false;
    app.render();
  };

  // cloud-download（云存档下载）
  ACTION_HANDLERS['cloud-download'] = async (app) => {
    showToast(app, "⏳ 正在下载...");
    try {
      const result = await downloadSave();
      if (result?.data?.state) {
        app.setState(result.data.state);
        app.cloudSynced = true;
        app.cloudSyncTime = Date.now();
        addSaveLog({ type: "cloud_download", success: true, size: JSON.stringify(result.data.state).length });
        showToast(app, "✅ 云端存档已加载");
      } else { showToast(app, "❌ 未找到云端存档"); }
    } catch { showToast(app, "❌ 下载失败"); }
    app.render();
  };

  // export-save（导出存档）
  ACTION_HANDLERS['export-save'] = (app) => {
    const json = JSON.stringify({ state: app.state, timestamp: Date.now(), version: 1 }, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shuihu_save_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addSaveLog({ type: "local_export", success: true, size: json.length, msg: "导出成功" });
    showToast(app, `✅ 存档已导出 (${Math.round(json.length/1024)}KB)`);
    app.render();
  };

  // import-save（导入存档）
  ACTION_HANDLERS['import-save'] = (app) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.state) {
          app.setState(data.state);
          addSaveLog({ type: "local_import", success: true, size: text.length, msg: "导入成功" });
          showToast(app, "✅ 存档已导入");
        }
      } catch { showToast(app, "❌ 存档文件无效"); addSaveLog({ type: "local_import", success: false, msg: "文件无效" }); }
      app.render();
    };
    input.click();
  };

  // refresh-leaderboard（刷新排行榜）
  ACTION_HANDLERS['refresh-leaderboard'] = async (app, btn) => {
    btn.disabled = true; btn.textContent = '加载中...';
    try {
      const result = await getRankings();
      if (result && result.data) {
        const list = Array.isArray(result.data) ? result.data : (result.data.rankings || result.data.list || []);
        app.rankings = list.length > 0 ? list : [];
      } else { app.rankings = false; }
    } catch (e) { app.rankings = false; }
    btn.disabled = false; btn.textContent = '刷新排行';
    app.render();
  };

  // exchange（碎片交换）
  ACTION_HANDLERS['generate-exchange'] = (app) => {
    const exchange = generateNPCExchange(app.state);
    if (!exchange) { showToast(app, '暂无可用碎片交换'); return; }
    app.state._pendingExchange = exchange;
    app.render();
  };
  ACTION_HANDLERS['accept-exchange'] = (app) => {
    const ex = app.state._pendingExchange;
    if (!ex) return;
    const next = acceptExchange(app.state, ex);
    if (!next) { showToast(app, '碎片不足，无法交换'); return; }
    app.setState(next);
    app.state._pendingExchange = null;
    saveToLocal(app.state);
    showToast(app, `交换成功！获得 ${ex.offerFragment} 碎片`);
    app.render();
  };
  ACTION_HANDLERS['reject-exchange'] = (app) => {
    const ex = app.state._pendingExchange;
    if (!ex) return;
    const rejectState = rejectExchange(app.state, ex);
    app.setState(rejectState);
    app.state._pendingExchange = null;
    saveToLocal(app.state);
    showToast(app, '已拒绝交换');
    app.render();
  };

  // formation（阵型切换 + 站位清除）
  ACTION_HANDLERS['set-formation'] = (app, btn) => {
    const formationId = btn.dataset.formationId;
    if (!formationId) return;
    const next = setFormation(app.state, formationId);
    if (next === app.state) return;
    app.setState(next);
    saveToLocal(app.state);
    showToast(app, `阵型已切换`);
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

  // PVP 竞技场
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

  // 每日任务领取
  ACTION_HANDLERS['claim-daily-quest'] = (app, btn) => {
    const questId = btn.dataset.questId;
    if (!questId) return;
    const result = dqClaimReward(app.state, questId);
    if (result && result.reward) {
      app.setState(addRewards(app.state, result.reward));
      saveToLocal(app.state);
      showToast(app, `✅ 任务奖励已领取！`);

      // 检查是否所有每日任务都已完成（每天只发一次全勤邮件）
      const completion = checkQuestCompletion(app.state);
      if (completion.allDone && !completion.allClaimed) {
        const today = new Date().toISOString().slice(0, 10);
        const allMailKey = "shuihu_daily_all_mail_date";
        const lastAllMail = localStorage.getItem(allMailKey);
        if (lastAllMail !== today) {
          sendMail({
            type: "reward",
            title: "每日任务全勤奖励",
            content: "恭喜完成今日全部任务！特发奖励以资鼓励。",
            attachments: [
              { name: "银两", type: "silver", amount: 3000 },
              { name: "将魂", type: "heroSoul", amount: 5 },
            ],
          });
          localStorage.setItem(allMailKey, today);
        }
      }

      app.render();
    } else {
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
      showToast(app, `🎁 已领取 ${claimedCount} 项每日奖励！`);
      app.render();
    }
  };
  ACTION_HANDLERS['find-match'] = (app) => { handleFindMatch(app); };
  ACTION_HANDLERS['start-pvp-battle'] = (app) => { handleStartPvpBattle(app); };

  // claim-achievement（成就领取）
  ACTION_HANDLERS['claim-achievement'] = (app, btn) => {
    const achId = btn.dataset.achievementId;
    if (!achId) return;
    const next = claimAchievement(app.state, achId);
    if (!next) { showToast(app, "成就未解锁或已领取"); return; }
    app.setState(next);
    saveToLocal(app.state);
    showToast(app, "成就奖励已领取！");
    app.render();
  };

  // ===== 邮件系统 =====
  ACTION_HANDLERS['toggle-mail'] = (app, btn) => {
    handleToggleMail(app, btn.dataset.mailId);
  };

  ACTION_HANDLERS['claim-mail'] = (app, btn) => {
    handleClaimMail(app, btn.dataset.mailId);
  };

  ACTION_HANDLERS['claim-all-mail'] = (app) => {
    handleClaimAllMail(app);
  };

  // ===== 副本系统 =====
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

  // shop-buy（商城购买）
  ACTION_HANDLERS['shop-buy'] = (app, btn) => {
    const productId = btn.dataset.productId;
    if (!productId) return;
    const result = buyProduct(app.state, productId);
    if (!result.success) {
      showToast(app, result.error || "购买失败");
      return;
    }
    const price = result.product?.price || 0;
    const withVip = price > 0 ? applyVipExp(app, result.newState, price) : result.newState;
    app.setState(withVip);
    saveToLocal(app.state);
    const name = result.product?.name || productId;
    showToast(app, `✅ 购买成功：${name}`);
    app.addBattleLog(`在商城购买了 ${name}，消耗银两 x${fmt(price)}。`);
    app.render();
  };

  // shop-open-fragment-pack（打开碎片随机包）
  ACTION_HANDLERS['shop-open-fragment-pack'] = (app) => {
    const result = shopOpenFragmentPack(app.state);
    if (!result.success) {
      showToast(app, result.error || "打开失败");
      return;
    }
    app.setState(result.newState);
    saveToLocal(app.state);
    app.addBattleLog(`打开了英雄碎片随机包，获得【${result.heroId}】碎片 x${result.count}！`);
    showToast(app, `🎁 获得碎片：${result.heroId} x${result.count}`);
    app.render();
  };

  // ===== 宝箱操作 =====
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

  // ===== 背包操作 =====
  ACTION_HANDLERS['bag-category'] = (app, btn) => {
    handleBagCategory(app, btn.dataset.catId);
  };

  // 使用体力药水
  ACTION_HANDLERS['bag-use-stamina-potion'] = (app) => {
    const next = useStaminaPotion(app.state);
    if (!next) { showToast(app, "没有体力药水可用"); return; }
    app.setState(next); saveToLocal(app.state);
    app.addBattleLog("使用了体力药水，恢复60点体力！");
    showToast(app, "🧪 体力 +60");
  };

  // 使用通用碎片包
  ACTION_HANDLERS['bag-use-fragment-pack'] = (app) => {
    const result = useFragmentPack(app.state);
    if (!result) { showToast(app, "没有通用碎片包"); return; }
    app.setState(result.newState); saveToLocal(app.state);
    const heroName = result.heroId;
    app.addBattleLog(`打开了通用碎片包，获得【${heroName}】碎片 x${result.count}！`);
    showToast(app, `🎁 获得碎片：${heroName} x${result.count}`);
    app.render();
  };

  // 使用英雄碎片 → 跳转升星
  ACTION_HANDLERS['bag-use-hero-fragment'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    if (!heroId) return;
    app._heroStarUpTarget = heroId;
    app.activeTab = "heroes";
    app.render();
  };

  // ===== 公会操作 =====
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

  // ===== 公会战操作 =====
  ACTION_HANDLERS['war-refresh'] = (app) => { handleWarRefresh(app); };
  ACTION_HANDLERS['guildwar-attack'] = (app) => { handleGuildWarAttack(app); };
  ACTION_HANDLERS['war-ranking'] = (app) => { handleWarRanking(app); };

  // ===== 好友操作 =====
  ACTION_HANDLERS['friend-search'] = (app) => { handleFriendSearch(app); };
  ACTION_HANDLERS['friend-add'] = (app, btn) => { handleFriendAdd(app, btn.dataset.friendId); };
  ACTION_HANDLERS['friend-gift'] = (app, btn) => { handleFriendGift(app, btn.dataset.friendId); };
  ACTION_HANDLERS['friend-remove'] = (app, btn) => { handleFriendRemove(app, btn.dataset.friendId); };
  ACTION_HANDLERS['refresh-friends'] = (app) => { handleRefreshFriends(app); };

  // ===== 皮肤外观操作 =====
  ACTION_HANDLERS['go-skins'] = (app, btn) => {
    app.activeTab = "skins";
    app.render();
  };

  ACTION_HANDLERS['equip-skin'] = (app, btn) => {
    const heroId = btn.dataset.heroId;
    const skinId = btn.dataset.skinId;
    if (!heroId || !skinId) return;
    const next = equipSkin(app.state, heroId, skinId);
    if (!next) { app.addBattleLog("皮肤装备失败。"); return; }
    app.setState(next); saveToLocal(app.state);
    const skin = getHeroSkin(app.state, heroId);
    app.addBattleLog(`${skin ? skin.name : skinId} 外观已装备！`);
    showToast(app, `🎨 ${skin ? skin.name : '外观'} 已装备`);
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
      showToast(app, "银两不足");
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
    showToast(app, `🎉 获得外观：${skin.name}`);
    app.render();
  };

  // ===== 转生操作 =====
  ACTION_HANDLERS['do-rebirth'] = (app) => {
    if (!canRebirth(app.state)) {
      app.addBattleLog("尚未达到转生条件（需通关第50关）。");
      showToast(app, "需第50关才可转生");
      return;
    }
    const rewardPoints = calcRebirthReward(app.state);
    showModal(app, {
      title: "🔄 确认转生轮回",
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#fbbf24;font-size:18px;font-weight:700;margin-bottom:8px">第 ${app.state.rebirth?.count + 1 || 1} 次转生</p>
        <p style="color:#e2e8f0;margin-bottom:4px">当前进度：第 ${app.state.progress?.currentStageId || 1} 关</p>
        <p style="color:#ef4444;font-size:13px;margin-bottom:12px">⚠ 转生后将重置以下内容：</p>
        <p style="color:#fbbf24;font-size:12px">关卡 → 第1关 | 好汉 → 初始 | 装备 → 初始 | 银两 → 0</p>
        <p style="color:#4ade80;font-size:13px;margin-top:12px">✅ 永久保留：</p>
        <p style="color:#a78bfa;font-size:12px">转生次数 · 转生点 · 永久加成 · VIP · 皮肤 · 阵型 · 建筑 · 成就</p>
        <p style="color:#fbbf24;font-size:16px;font-weight:700;margin-top:12px">转生奖励：+${rewardPoints} 转生点</p>
      </div>`,
      buttons: [
        {
          text: '取消',
          class: 'secondary-btn',
          action: () => {},
        },
        {
          text: '确认转生',
          class: 'primary-action',
          style: 'background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000',
          action: () => {
            const next = doRebirth(app.state);
            if (!next) {
              app.addBattleLog("转生失败！");
              return;
            }
            app.setState(next);
            saveToLocal(app.state);
            const newCount = next.rebirth.count;
            app.addBattleLog(`第${newCount}次转生完成！获得 ${rewardPoints} 转生点。关卡、好汉、装备已重置，永久加成保留。`);
            showToast(app, `🔄 第${newCount}次转生 · +${rewardPoints}转生点`);
            track("rebirth", { count: newCount, points: rewardPoints });
          },
        },
      ],
    });
  };

  // ===== 战令操作 =====
  ACTION_HANDLERS['claim-battlepass-reward'] = (app, btn) => {
    const level = parseInt(btn.dataset.bpLevel, 10);
    const track = btn.dataset.bpTrack;
    if (isNaN(level) || !track) return;
    handleClaimBattlePassReward(app, level, track);
  };
  ACTION_HANDLERS['activate-battlepass-premium'] = (app) => {
    handleActivatePremium(app);
  };

  // ===== 聊天操作 =====
  ACTION_HANDLERS['chat-channel'] = (app, btn) => {
    handleChatChannel(app, btn.dataset.channel || "world");
  };
  ACTION_HANDLERS['chat-send'] = (app) => {
    handleChatSend(app);
  };

  // ===== 剧情章节操作 =====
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
        ? '<span style="color:#4ade80;font-size:11px">✓ 已读</span>'
        : '<button type="button" data-action="read-story" data-story-stage="' + s.stage + '" style="font-size:11px;padding:3px 10px;background:#fbbf24;color:#000;border:none;border-radius:4px;cursor:pointer;font-weight:bold">阅读</button>';
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="color:#fbbf24;font-size:12px;font-weight:bold">第${s.stage}关</span>
          <span style="color:#e2e8f0;font-size:12px">${s.title}</span>
        </div>
        ${readBadge}
      </div>`;
    }).join('');

    showModal(app, {
      title: '📜 水浒传 · 剧情回目',
      body: `<div style="max-height:400px;overflow-y:auto;padding:4px">${itemsHtml}</div>`,
      buttons: [{ text: '关闭', class: 'secondary-btn', action: () => {} }],
    });
  };

  // ===== 装备合成操作 =====
  ACTION_HANDLERS['open-fusion'] = (app) => {
    const equipment = getEquipment(app.state);
    const { fusable, groups } = canFuse(equipment);

    if (!fusable) {
      app.addBattleLog('没有可合成的装备组（需要3件同品质装备）。');
      return;
    }

    // 品质颜色
    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };

    const groupsHtml = groups.map(g => {
      const qc = qColors[g.quality] || '#6b7280';
      const targetQc = qColors[g.targetQuality] || '#6b7280';
      const cost = getFuseCost(g.quality);
      return `<article class="equip-card fusion-group-card" data-fusion-quality="${g.quality}" data-fusion-target="${g.targetQuality}" style="border-left:3px solid ${qc};margin-bottom:8px;padding:10px 12px;cursor:pointer">
        <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">⚒️</div>
        <div class="card-body">
          <div class="name-line">
            <strong style="color:${qc}">${getQualityText(g.quality)} (${g.count}件)</strong>
            <span style="color:#fbbf24">→</span>
            <span style="color:${targetQc};font-weight:700">${getQualityText(g.targetQuality)}</span>
          </div>
          <p style="font-size:12px;color:#888;margin:4px 0">消耗 ${fmt(cost)} 银两 · 3件→1件</p>
          <p style="font-size:11px;color:#666;margin:2px 0">可合成次数：${Math.floor(g.count / 3)} 次</p>
        </div></article>`;
    }).join('');

    showModal(app, {
      title: '⚒️ 装备合成',
      body: `<div style="font-size:14px">
        <p style="color:#888;font-size:12px;margin-bottom:10px">选择品质组进行合成（每组需要3件同品质装备）</p>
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

          // 取前3件同品质装备
          const selectedEquips = group.equips.slice(0, 3);
          const preview = previewFuse(selectedEquips);
          if (!preview.success) {
            app.addBattleLog(preview.error || '预览失败');
            return;
          }

          const targetQc = qColors[preview.targetQuality] || '#6b7280';
          const materialQc = qColors[quality] || '#6b7280';

          const materialsHtml = preview.materials.map(m =>
            `<div style="color:${materialQc};font-size:13px">${m.name} (${getQualityText(m.quality)})</div>`
          ).join('');

          showModal(app, {
            title: '确认合成',
            body: `<div style="text-align:center;line-height:2;font-size:14px">
              <p style="color:#888;margin-bottom:8px">合成材料（3件）</p>
              <div style="margin-bottom:12px">${materialsHtml}</div>
              <p style="font-size:20px;margin:8px 0">↓</p>
              <p style="font-size:16px;color:#fbbf24;font-weight:700;margin-bottom:4px">
                ${preview.result.name}
                <span style="color:${targetQc};font-size:13px">(${getQualityText(preview.targetQuality)})</span>
              </p>
              <p style="font-size:15px;color:#4ade80;margin-bottom:8px">${preview.result.stat}</p>
              <p style="font-size:12px;color:#666">3件材料消失 → 1件新装备</p>
              <p style="color:#888;font-size:12px">消耗 ${fmt(preview.cost)} 银两</p>
              <p style="color:#666;font-size:11px;margin-top:4px">剩余同品质装备：${group.count - 3} 件</p>
            </div>`,
            buttons: [
              {
                text: '取消',
                class: 'secondary-btn',
                action: () => {},
              },
              {
                text: '确认合成',
                class: 'primary-action',
                style: 'background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000',
                action: () => {
                  const equipIds = selectedEquips.map(e => e.id);
                  const result = applyFuse(app.state, equipIds);
                  if (!result.success) {
                    app.addBattleLog(result.error || '合成失败');
                    return;
                  }
                  const withVip = applyVipExp(app, result.newState, result.cost);
                  app.setState(withVip);
                  saveToLocal(app.state);
                  const newEquip = result.newEquip;
                  const consumedNames = result.consumedNames.join('、');
                  app.addBattleLog(`装备合成完成！消耗「${consumedNames}」→ 获得【${newEquip.name}】(${getQualityText(newEquip.quality)})`);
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

  // ===== 装备熔炼操作 =====
  ACTION_HANDLERS['open-smelt'] = (app) => {
    const equipment = getEquipment(app.state);
    const { smeltable, sameGroups, upgradeGroups } = canSmelt(equipment);

    if (!smeltable) {
      app.addBattleLog('没有可熔炼的装备组（需要3件或5件同品质装备）。');
      return;
    }

    const qColors = { common: '#6b7280', good: '#3b82f6', rare: '#a855f7', epic: '#f59e0b', legend: '#ef4444' };

    // 同品质熔炼组
    const sameHtml = sameGroups.length > 0
      ? `<div style="margin-bottom:12px">
          <p style="color:#fbbf24;font-size:13px;font-weight:600;margin:0 0 6px">♻️ 同品质回收（3件→1件同品质，100%成功）</p>
          ${sameGroups.map(g => {
            const qc = qColors[g.quality] || '#6b7280';
            const cost = getSmeltCost(g.quality);
            return `<article class="equip-card smelt-group-card" data-smelt-quality="${g.quality}" data-smelt-mode="same" style="border-left:3px solid ${qc};margin-bottom:6px;padding:10px 12px;cursor:pointer">
              <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">♻️</div>
              <div class="card-body">
                <div class="name-line"><strong style="color:${qc}">${getSmeltQualityText(g.quality)} (${g.count}件)</strong></div>
                <p style="font-size:12px;color:#888;margin:4px 0">消耗 ${fmt(cost)} 银两 · 3件→1件同品质</p>
                <p style="font-size:11px;color:#666;margin:2px 0">可熔炼次数：${g.smeltCount} 次</p>
              </div></article>`;
          }).join('')}
        </div>`
      : '';

    // 升级熔炼组
    const upgradeHtml = upgradeGroups.length > 0
      ? `<div>
          <p style="color:#ef4444;font-size:13px;font-weight:600;margin:0 0 6px">⬆️ 升级熔炼（5件→1件高一级，80%成功率）</p>
          ${upgradeGroups.map(g => {
            const qc = qColors[g.quality] || '#6b7280';
            const targetQc = qColors[g.targetQuality] || '#6b7280';
            const cost = getSmeltCost(g.quality);
            return `<article class="equip-card smelt-group-card" data-smelt-quality="${g.quality}" data-smelt-mode="upgrade" style="border-left:3px solid ${qc};margin-bottom:6px;padding:10px 12px;cursor:pointer">
              <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55);min-width:40px;height:40px;font-size:20px">⬆️</div>
              <div class="card-body">
                <div class="name-line">
                  <strong style="color:${qc}">${getSmeltQualityText(g.quality)} (${g.count}件)</strong>
                  <span style="color:#fbbf24">→</span>
                  <span style="color:${targetQc};font-weight:700">${getSmeltQualityText(g.targetQuality)}</span>
                </div>
                <p style="font-size:12px;color:#888;margin:4px 0">消耗 ${fmt(cost)} 银两 · 5件→1件${getSmeltQualityText(g.targetQuality)}</p>
                <p style="font-size:11px;color:#fbbf24;margin:2px 0">成功率 80% | 失败返还3件</p>
                <p style="font-size:11px;color:#666;margin:2px 0">可熔炼次数：${g.smeltCount} 次</p>
              </div></article>`;
          }).join('')}
        </div>`
      : '';

    showModal(app, {
      title: '🔥 装备熔炼',
      body: `<div style="font-size:14px">
        <p style="color:#888;font-size:12px;margin-bottom:10px">选择熔炼类型和品质组（同品质装备回收/升级）</p>
        ${sameHtml}
        ${upgradeHtml}
        <p style="color:#666;font-size:11px;margin-top:8px;text-align:center">已穿戴装备不可熔炼 · 熔炼返还全部经验值</p>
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

          // 筛选该品质未穿戴的装备
          const candidates = getEquipment(app.state).filter(e =>
            e.quality === quality && (!e.owner || e.owner === '未穿戴')
          );

          if (candidates.length < needCount) {
            app.addBattleLog(`可用同品质未穿戴装备不足${needCount}件`);
            return;
          }

          // 打开多选界面
          openSmeltSelection(app, candidates, mode, quality);
        }, { once: true });
      });
    }, 50);
  };

  /**
   * 打开熔炼多选界面
   */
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
            ${isSelected ? '<span style="color:#fbbf24;font-size:18px">✓</span>' : ''}
          </div></article>`;
      }).join('');

      // 预览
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
              <p style="color:#4ade80;font-size:13px;font-weight:600;margin:0 0 4px">👁️ 熔炼预览（随机获得以下之一）</p>
              <p style="font-size:14px;margin:4px 0">${samplesHtml}</p>
              <p style="color:#888;font-size:11px;margin:4px 0 0">消耗 ${fmt(preview.cost)} 银两 | 成功率 ${preview.successRate}%</p>
            </div>`;
          } else {
            const samplesHtml = (preview.resultSamples || []).map(s =>
              `<span style="color:#4ade80">${s.name} (${s.stat})</span>`
            ).join(' / ');
            previewHtml = `<div style="margin-top:12px;padding:10px;background:rgba(239,68,68,.08);border-radius:6px;border:1px solid rgba(239,68,68,.2)">
              <p style="color:#ef4444;font-size:13px;font-weight:600;margin:0 0 4px">👁️ 升级熔炼预览（成功时随机获得以下之一）</p>
              <p style="font-size:14px;margin:4px 0">目标品质：<span style="color:${qColors[preview.targetQuality] || '#6b7280'};font-weight:700">${getSmeltQualityText(preview.targetQuality)}</span></p>
              <p style="font-size:14px;margin:4px 0">${samplesHtml}</p>
              <p style="color:#888;font-size:11px;margin:4px 0 0">消耗 ${fmt(preview.cost)} 银两 | 成功率 ${preview.successRate}% | 失败返还3件</p>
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
          ${modeName} · <span style="color:${qc}">${getSmeltQualityText(quality)}</span>
          · 已选 <span style="color:#fbbf24;font-weight:700">${selectedCount}/${needCount}</span> 件
        </p>
        <div class="card-list" style="max-height:280px;overflow-y:auto">${itemsHtml}</div>
        ${previewHtml}
        <p style="color:#666;font-size:11px;margin-top:6px;text-align:center">${mode === 'same' ? '选中3件同品质装备进行回收' : '选中5件同品质装备尝试升级'}</p>
      </div>`;
    }

    showModal(app, {
      title: `🔥 ${modeName} — ${getSmeltQualityText(quality)}`,
      body: renderSelection(),
      buttons: [
        {
          text: '返回',
          class: 'secondary-btn',
          action: () => {
            // 返回熔炼组选择
            ACTION_HANDLERS['open-smelt'](app);
          },
        },
        {
          text: mode === 'same' ? '确认回收' : '确认熔炼',
          class: selectedIds.size === needCount ? 'primary-action' : 'secondary-btn',
          style: selectedIds.size === needCount ? 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff' : 'opacity:0.4',
          action: () => {
            if (selectedIds.size !== needCount) return;

            const selectedEquips = candidates.filter(e => selectedIds.has(e.id));
            const preview = previewSmelt(selectedEquips);
            if (!preview.success) { app.addBattleLog(preview.error); return; }

            // 确认弹窗
            showSmeltConfirm(app, selectedEquips, mode, quality, preview);
          },
        },
      ],
    });

    // 绑定checkbox事件
    setTimeout(() => {
      const checkboxes = app.root.querySelectorAll('.smelt-checkbox');
      checkboxes.forEach(cb => {
        cb.addEventListener('change', () => {
          const eqId = cb.dataset.smeltEqid;
          if (cb.checked) {
            if (selectedIds.size >= needCount) {
              cb.checked = false;
              app.addBattleLog(`最多选择${needCount}件装备`);
              return;
            }
            selectedIds.add(eqId);
          } else {
            selectedIds.delete(eqId);
          }
          // 重新渲染当前弹窗
          showModal(app, {
            title: `🔥 ${modeName} — ${getSmeltQualityText(quality)}`,
            body: renderSelection(),
            buttons: [
              {
                text: '返回',
                class: 'secondary-btn',
                action: () => { ACTION_HANDLERS['open-smelt'](app); },
              },
              {
                text: mode === 'same' ? '确认回收' : '确认熔炼',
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
          // 重新绑定事件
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
   * 熔炼确认弹窗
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
        <p style="color:#4ade80;font-size:15px;font-weight:700;margin-bottom:4px">随机产出以下之一：</p>
        ${samplesHtml}
        <p style="color:#888;font-size:11px;margin-top:4px">成功率 100%</p>`;
    } else {
      const targetQc = qColors[preview.targetQuality] || '#6b7280';
      const samplesHtml = (preview.resultSamples || []).map(s =>
        `<div style="color:#4ade80;font-size:14px">${s.name} <span style="font-size:11px;color:#888">(${s.stat})</span></div>`
      ).join('');
      resultHtml = `
        <p style="color:${targetQc};font-size:13px;font-weight:600;margin-bottom:2px">目标品质：${getSmeltQualityText(preview.targetQuality)}</p>
        <p style="color:#4ade80;font-size:15px;font-weight:700;margin-bottom:4px">成功时随机产出：</p>
        ${samplesHtml}
        <p style="color:#fbbf24;font-size:13px;margin-top:6px">成功率 <span style="font-size:16px;font-weight:700">80%</span></p>
        <p style="color:#ef4444;font-size:12px;margin-top:2px">⚠ 失败时返还随机3件材料</p>`;
    }

    showModal(app, {
      title: mode === 'same' ? '♻️ 确认同品质回收' : '⬆️ 确认升级熔炼',
      body: `<div style="text-align:center;line-height:2;font-size:14px">
        <p style="color:#888;margin-bottom:8px">熔炼材料（${preview.materials.length}件）</p>
        <div style="margin-bottom:12px">${materialsHtml}</div>
        <p style="font-size:20px;margin:8px 0">↓</p>
        ${resultHtml}
        <p style="color:#888;font-size:12px;margin-top:8px">消耗 ${fmt(preview.cost)} 银两</p>
        <p style="color:#666;font-size:11px">材料装备消失 · 100%返还经验值</p>
      </div>`,
      buttons: [
        {
          text: '取消',
          class: 'secondary-btn',
          action: () => {},
        },
        {
          text: mode === 'same' ? '确认回收' : '确认熔炼',
          class: 'primary-action',
          style: 'background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff',
          action: () => {
            const equipIds = selectedEquips.map(e => e.id);
            const result = executeSmelt(app.state, equipIds);
            if (!result.success) {
              app.addBattleLog(result.error || '熔炼失败');
              return;
            }
            const withVip = applyVipExp(app, result.newState, result.cost);
            app.setState(withVip);
            saveToLocal(app.state);

            let logMsg = '';
            if (result.mode === 'same') {
              logMsg = `熔炼完成！消耗「${result.consumedNames.join('、')}」→ 获得【${result.newEquip.name}】(${getSmeltQualityText(result.newEquip.quality)})`;
            } else {
              if (result.upgradeSuccess) {
                logMsg = `升级熔炼成功！消耗「${result.consumedNames.join('、')}」→ 获得【${result.newEquip.name}】(${getSmeltQualityText(result.newEquip.quality)})`;
              } else {
                logMsg = `升级熔炼失败！消耗「${result.consumedNames.filter(n => !result.returnedNames.includes(n)).join('、')}」→ 返还「${result.returnedNames.join('、')}」`;
              }
            }
            if (result.expReturn > 0) {
              logMsg += ` | 返还经验值 +${result.expReturn}`;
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

  // worldboss（世界Boss——逐回合战斗，1秒/回合）
  ACTION_HANDLERS['boss-attack'] = (app, btn) => {
    const today = getScoreboardKey();
    if (app._bossDate !== today) { app._bossAttempts = 0; app._bossDamage = {}; app._bossDate = today; }
    const maxAttempts = getDailyAttempts();
    if ((app._bossAttempts||0) >= maxAttempts) { showToast(app, '今日挑战次数已用完'); return; }
    if (app._bossTimer) return; // 战斗中禁止重复点击
    app._bossAttempts = (app._bossAttempts||0) + 1;
    const bossId = btn.dataset.bossId;
    const bossConf = getBossById(bossId);
    if (!bossConf) return;

    // 构建初始战斗状态
    const { allies, enemies, maxRounds } = generateBossBattle(bossConf, app.state.team || []);
    app._bossCombat = initBossCombat(allies, enemies, maxRounds);
    app._bossCombat.bossId = bossId;
    app._bossCombat.bossName = bossConf.name;
    app.render(); // 立即显示战斗界面

    // 1秒推进一回合，直到结束
    app._bossTimer = setInterval(() => {
      if (!app._bossCombat || app._bossCombat.phase === "done") {
        clearInterval(app._bossTimer);
        app._bossTimer = null;
        // 结算伤害
        const dmg = calcBossDamage(app._bossCombat);
        app._bossDamage = app._bossDamage || {};
        app._bossDamage[bossId] = (app._bossDamage[bossId]||0) + dmg;
        const totalDmg = Object.values(app._bossDamage).reduce((s,v)=>s+v,0);
        const silver = Math.floor(dmg * 0.03);
        const bossRewardState = addRewards(app.state, { silver });
        app.setState(bossRewardState);
        // 保存战斗结果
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

  // worldboss 关闭结算面板
  ACTION_HANDLERS['close-boss-result'] = (app) => {
    delete app._bossResult;
    app.render();
  };

  // 传记副本事件
  ACTION_HANDLERS['bio-select-hero'] = (app, btn) => { handleBioSelectHero(app, btn); };
  ACTION_HANDLERS['bio-back-list'] = (app) => { handleBioBackToList(app); };
  ACTION_HANDLERS['bio-challenge'] = (app, btn) => { handleBioChallenge(app, btn); };
  ACTION_HANDLERS['bio-close-combat'] = (app) => { handleBioCloseCombat(app); };

  // 议事厅事件
  ACTION_HANDLERS['council-start'] = (app) => { handleCouncilStart(app); };
  ACTION_HANDLERS['council-choose'] = (app, btn) => { handleCouncilChoose(app, btn); };
  ACTION_HANDLERS['council-continue'] = (app) => { handleCouncilContinue(app); };
  ACTION_HANDLERS['council-back'] = (app) => { handleCouncilBack(app); };
  ACTION_HANDLERS['council-toggle-history'] = (app) => { handleCouncilToggleHistory(app); };

  // 里程碑领取
  ACTION_HANDLERS['claim-milestone'] = (app, btn) => {
    const result = claimMilestone(app.state, btn.dataset.milestoneId);
    if (result) { app.setState(result); saveToLocal(app.state); }
    app.render();
  };

  // 限时活动领取
  ACTION_HANDLERS['claim-event-reward'] = (app, btn) => {
    const eventId = btn.dataset.eventId;
    if (!eventId) return;
    handleClaimEventReward(app, eventId);
  };

  // ===== 聚义声望系统 =====
  // 打开聚义确认弹窗
  ACTION_HANDLERS['prestige-open-confirm'] = (app) => {
    const state = app.state;
    if (!canPrestige(state)) {
      const highest = state.progress?.highestStageCleared || 0;
      const level = state.player?.level || 1;
      let reason = '';
      if (highest < PRESTIGE_UNLOCK_STAGE) reason = `需通关至第${PRESTIGE_UNLOCK_STAGE}章（当前第${highest}章）`;
      else if (level < PRESTIGE_UNLOCK_LEVEL) reason = `等级需达到${PRESTIGE_UNLOCK_LEVEL}级（当前Lv.${level}）`;
      else reason = '聚义值已达上限或冷却中';
      showToast(app, `无法聚义：${reason}`, 3000);
      return;
    }
    const reward = calculatePrestigeValue(state);
    const highest = state.progress?.highestStageCleared || 0;
    showModal(app, {
      title: '⚡ 确认聚义',
      body: `<div style="text-align:center;line-height:2;font-size:13px">
        <p style="color:#fbbf24;margin:0">"好汉聚了又散，散了又聚，</p>
        <p style="color:#fbbf24;margin:0">每一次聚义，梁山都比上一次更强。"</p>
        <hr style="border-color:#5a4510;margin:10px 0">
        <p style="color:#e0e0e0;margin:4px 0">📊 当前进度：<strong>第${highest}章</strong></p>
        <p style="color:#4ade80;margin:4px 0">✨ 可获得聚义值：<strong>+${fmt(reward)}</strong></p>
        <p style="color:#ef4444;margin:8px 0;font-size:11px">⚠️ 聚义后章节进度将回到第1章</p>
        <p style="color:#a89060;margin:4px 0;font-size:11px">✅ 好汉/装备/建筑/将魂等全部保留</p>
      </div>`,
      buttons: [
        { text: '确认聚义', class: 'primary-action', action: () => {
          const result = executePrestige(app.state);
          if (result && !result.error) {
            app.setState(result.state);
            saveToLocal(app.state);
            showToast(app, `🏛️ 聚义成功！获得 ${fmt(result.reward)} 聚义值`, 3000);
            track("prestige_execute", { count: result.state.prestige?.count, reward: result.reward });
          } else {
            showToast(app, `聚义失败：${result?.error || '未知错误'}`, 3000);
          }
          app.render();
        }},
        { text: '暂不聚义', class: '', action: () => {} },
      ],
    });
  };

  // 购买聚义堂商店商品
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
    showToast(app, `✅ 成功购买 ${result.item.name}`, 2500);
    track("prestige_buy_item", { itemId });
    app.render();
  };

  // 聚义回溯AVG选择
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
    showToast(app, '↩️ 已回溯最近选择，可重新抉择命运！', 3000);
    track("prestige_recall_choice", { choiceId });
    app.render();
  };

  // 战斗战报查看
  ACTION_HANDLERS['show-battle-report'] = (app) => {
    const logs = getBattleLogs(app.state);
    const reportHtml = logs.map(l => `<p style="margin:2px 0;font-size:11px;${l.includes('【暴击】') ? 'color:#fbbf24' : 'color:#a0a0b0'}">${l}</p>`).join('');
    showModal(app, {
      title: '战斗战报',
      body: `<div class="terminal-log" style="max-height:300px;overflow-y:auto;background:#0a0a14;padding:8px;border-radius:6px;font-family:monospace">${reportHtml}</div>`,
      buttons: [{ text: '关闭', class: 'primary-action', action: () => {} }],
    });
  };

  // Click 事件委托（处理 data-action 和 data-tab）
  app.root.addEventListener("click", (e) => {
    // data-tab（Tab 切换）
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      const tabId = tabBtn.dataset.tab;
      if (app._currentModal) {
        // 弹窗打开中，记录pending tab
        app._pendingTab = tabId;
        closeModal(app);
        return;
      }
      app.activeTab = tabId;
      app.render();
      return;
    }

    // bond-toggle（羁绊折叠/展开）
    const bondToggle = e.target.closest("[data-bond-toggle]");
    if (bondToggle) {
      const body = app.root.querySelector(`[data-bond-body="${bondToggle.dataset.bondToggle}"]`);
      if (body) {
        body.classList.toggle('bond-section-open');
        bondToggle.classList.toggle('bond-expanded');
        const arrow = bondToggle.querySelector('.bond-section-arrow');
        if (arrow) arrow.textContent = body.classList.contains('bond-section-open') ? '▼' : '▶';
      }
      return;
    }

    // data-category（更多页面分类切换）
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
      // 切换面板显隐
      app.root.querySelectorAll("[data-category-panel]").forEach(p => {
        p.style.display = p.dataset.categoryPanel === catId ? "grid" : "none";
      });
      return;
    }

    // data-action（操作按钮）
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    const handler = ACTION_HANDLERS[action];
    if (handler) handler(app, actionBtn);
  });

  // Change 事件委托（处理 select 元素：装备穿戴/灵兽上阵）
  app.root.addEventListener("change", (e) => {
    const selectEl = e.target.closest("[data-action]");
    if (!selectEl) return;

    // equip-hero（装备穿戴下拉）
    if (selectEl.dataset.action === 'equip-hero') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const equipId = selectEl.dataset.equipId;
      const equip = getEquipment(app.state).find(eq => eq.id === equipId);
      const hero = getHeroes(app.state).find(h => h.id === heroId);
      const next = equipItem(app.state, equipId, heroId);
      if (next) {
        app.setState(next); saveToLocal(app.state);
        app.addBattleLog(`${equip?.name || '装备'} 已穿戴至 ${hero?.name || heroId}`);
        track("equip_wear", { equip: equipId, hero: heroId });
      }
    }

    // equip-pet（灵兽上阵下拉）
    if (selectEl.dataset.action === 'equip-pet') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const petId = selectEl.dataset.petId;
      const next = equipPet(app.state, heroId, petId);
      if (next) { app.setState(next); saveToLocal(app.state); }
    }

    // formation-slot-select（阵型站位分配下拉）
    if (selectEl.dataset.action === 'formation-slot-select') {
      const heroId = selectEl.value;
      if (!heroId) return;
      const slotIdx = parseInt(selectEl.dataset.slotIdx, 10);
      if (isNaN(slotIdx)) return;
      const next = assignSlot(app.state, heroId, slotIdx);
      if (next === app.state) return;
      app.setState(next);
      saveToLocal(app.state);
      showToast(app, `好汉已分配至站位 ${slotIdx + 1}`);
    }
  });
}
