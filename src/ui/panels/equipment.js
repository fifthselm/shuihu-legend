// 水浒好汉传 V1.8.0 — 装备面板
import { fmt, QUALITY_TEXT, renderEmptyState } from "../components.js";
import { getEquipment, getHeroes } from "../../systems/state.js";
import { getReforgeCost } from "../../systems/reforge.js";
import { getEnchant, getEnchantCost, canEnchant, getBreakthrough, needsBreakthrough, getBreakthroughCost } from "../../systems/enchant.js";
import { canFuse, getFuseCost, getQualityText } from "../../systems/equipFusion.js";
import { canSmelt } from "../../systems/equipSmelt.js";
import { canStarUp, getStarBonus, starUp } from "../../systems/equipStar.js";
import { getEquipLevel, getExpToNext } from "../../systems/equipExp.js";

export function renderEquipment(state) {
  const equip = getEquipment(state);
  if (!equip || equip.length === 0) {
    return renderEmptyState('🛡️', '暂无装备', '战斗胜利可获得装备', { label: '去战斗', tab: 'battle' });
  }
  const heroes = getHeroes(state);
  const qualityBorderColor = { rare: '#a855f7', good: '#3b82f6', common: '#6b7280' };
  const fusionInfo = canFuse(equip);
  const fusionBtnHtml = fusionInfo.fusable
    ? `<button class="fusion-btn" type="button" data-action="open-fusion" style="background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#000;border:none;border-radius:6px;padding:6px 14px;font-size:13px;font-weight:700;cursor:pointer;margin-right:8px">⚒️ 合成</button>`
    : '';

  const smeltInfo = canSmelt(equip);
  const smeltBtnHtml = smeltInfo.smeltable
    ? `<button class="smelt-btn" type="button" data-action="open-smelt" style="background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff;border:none;border-radius:6px;padding:6px 14px;font-size:13px;font-weight:700;cursor:pointer;margin-right:8px">🔥 熔炼</button>`
    : '';

  const hasActionBar = fusionBtnHtml || smeltBtnHtml;

  return `<section class="panel"><div class="panel-heading"><h2>装备背包</h2><span class="panel-note">${equip.length} 件</span></div>
    ${hasActionBar ? `<div class="fusion-bar" style="padding:8px 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">${fusionBtnHtml}${smeltBtnHtml}<span style="font-size:11px;color:#888">同品质回收/升级</span></div>` : ''}
    <div class="fusion-bar" style="padding:8px 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><button class="small-button" type="button" data-action="enhance-all" style="background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;border:none;border-radius:6px;padding:6px 14px;font-size:13px;font-weight:700;cursor:pointer">⚡ 一键强化</button></div>
    <div class="card-list">${equip.map(e => {
      const qc = qualityBorderColor[e.quality] || '#6b7280';
      const isEquipped = e.owner && e.owner !== '未穿戴';
      let ownerName = e.owner;
      let ownerHero = null;
      if (isEquipped) {
        ownerHero = heroes.find(h => h.id === e.owner || h.name === e.owner);
        if (ownerHero) ownerName = ownerHero.name;
      }
      const equipStatDisplay = e.fixed_affixes?.map(a => a.label).join(" ") || e.stat || "";
      const newStat = Array.isArray(e.fixed_affixes) && e.fixed_affixes.length
        ? e.fixed_affixes[0].label.replace(/\d+/, m => String(Math.floor(Number(m) * 1.1)))
        : e.stat.replace(/\d+/, m => String(Math.floor(Number(m) * 1.1)));
      const enhancePreview = newStat !== equipStatDisplay ? `<span class="stat-preview">→ ${newStat}</span>` : '';
      const cost = (e.level || 1) * 200;
      // 随机词缀展示
      const randomAffixHtml = (Array.isArray(e.random_affixes) && e.random_affixes.length)
        ? `<div class="stat-line random-stat"><span style="color:#a78bfa">洗炼词缀：${e.random_affixes.map(a => a.label).join(" ")}</span></div>`
        : '';
      const reforgeCost = getReforgeCost(e);

      // 精炼属性展示
      const enchant = getEnchant(e);
      const enchantParts = [];
      if (enchant.atk > 0) enchantParts.push(`攻+${enchant.atk}`);
      if (enchant.hp > 0) enchantParts.push(`HP+${enchant.hp}`);
      if (enchant.spd > 0) enchantParts.push(`速+${enchant.spd}`);
      const enchantHtml = enchantParts.length > 0
        ? `<div class="stat-line enchant-stat"><span style="color:#c084fc;font-size:11px">附魔：${enchantParts.join(" ")}${enchant.count ? ` (${enchant.count}/3次)` : ''}</span></div>`
        : (canEnchant(e)
          ? `<div class="stat-line enchant-stat"><span style="color:#6b7280;font-size:11px">附魔：未精炼 (0/3次)</span></div>`
          : `<div class="stat-line enchant-stat"><span style="color:#c084fc;font-size:11px">附魔：已达上限 (3/3次)</span></div>`);

      // 精炼按钮
      const showEnchantBtn = canEnchant(e);
      const enchantCost = getEnchantCost(e);
      const enchantBtnHtml = showEnchantBtn
        ? `<button class="small-button enchant-btn" type="button" data-action="enchant-equip" data-equip-id="${e.id}">精炼(${enchantCost.stones}石+${fmt(enchantCost.silver)}银)</button>`
        : '';

      // 突破信息
      const breakthrough = getBreakthrough(e);
      const bCount = breakthrough.count || 0;
      const bMaxLevel = breakthrough.maxLevel || 10;
      const needBt = needsBreakthrough(e);
      const breakthroughCost = getBreakthroughCost(e);
      const displayName = bCount > 0 ? `${e.name} +${bCount}` : e.name;

      // 强化按钮状态
      const enhanceDisabled = needBt;
      const enhanceBtnHtml = enhanceDisabled
        ? `<button class="small-button enhance-btn-disabled" type="button" disabled style="opacity:0.4;cursor:not-allowed">已达上限</button>${enhancePreview}`
        : `<button class="small-button" type="button" data-action="enhance-equip" data-equip-id="${e.id}">强化(${fmt(cost)}银)</button>${enhancePreview}`;

      // 突破按钮
      const breakthroughBtnHtml = needBt
        ? `<button class="small-button breakthrough-btn" type="button" data-action="breakthrough-equip" data-equip-id="${e.id}" style="color:#4ade80;font-weight:600">突破(${fmt(breakthroughCost.silver)}银+1${QUALITY_TEXT[breakthroughCost.materialQuality] || '件'})</button>`
        : '';

      // 突破等级上限信息
      const breakthroughInfo = bCount > 0
        ? `<p style="font-size:10px;color:#4ade80;margin:2px 0">突破 +${bCount} | 等级上限 Lv.${bMaxLevel}</p>`
        : '';

      // 升星信息
      const equipStar = e.star || 0;
      const starDisplay = equipStar > 0
        ? `<span style="color:#fbbf24;font-weight:700;margin-left:4px">${"★".repeat(equipStar)}${"☆".repeat(10 - equipStar)}</span>`
        : `<span style="color:#6b7280;font-size:10px;margin-left:4px">${"☆".repeat(10)}</span>`;
      const starBonus = equipStar > 0 ? ` <span style="color:#fbbf24;font-size:10px">全属性+${Math.round(getStarBonus(equipStar) * 100)}%</span>` : '';
      const starUpCheck = canStarUp(state, e.id);
      const starUpBtnHtml = equipStar >= 10
        ? `<span style="color:#fbbf24;font-size:11px">⭐MAX</span>`
        : starUpCheck.ok
          ? `<button class="small-button starup-btn" type="button" data-action="starup-equip" data-equip-id="${e.id}" style="color:#fbbf24;font-weight:600">升星${starUpCheck.cost.type === "fragments" ? `(${starUpCheck.cost.count}碎片)` : "(同名装备)"}</button>`
          : `<span style="color:#6b7280;font-size:10px">缺碎片/同名装备</span>`;

      // 装备经验
      const equipLevel = getEquipLevel(e);
      const expInfo = getExpToNext(e);
      const expPct = expInfo.needed > 0 ? Math.min(100, Math.floor((expInfo.current / expInfo.needed) * 100)) : 100;
      const expBarHtml = equipLevel > 0 || expInfo.current > 0
        ? `<div class="exp-bar-wrap" style="margin:4px 0">
            <span style="font-size:10px;color:#fbbf24;font-weight:600">经验Lv.${equipLevel}</span>
            <div style="background:#333;border-radius:3px;height:6px;margin:2px 0;overflow:hidden">
              <div style="background:linear-gradient(90deg,#fbbf24,#f59e0b);height:100%;width:${expPct}%;border-radius:3px"></div>
            </div>
            <span style="font-size:9px;color:#6b7280">${fmt(expInfo.current)}/${fmt(expInfo.needed)} (差${fmt(expInfo.remaining)})</span>
          </div>`
        : `<div class="exp-bar-wrap" style="margin:4px 0"><span style="font-size:10px;color:#6b7280">经验Lv.0</span></div>`;

      // 喂食按钮
      const otherEquipCount = equip.filter(oe => oe.id !== e.id).length;
      const feedBtnHtml = otherEquipCount > 0
        ? `<button class="small-button feed-btn" type="button" data-action="feed-equip" data-equip-id="${e.id}" style="color:#fbbf24;font-weight:600">喂食(${otherEquipCount})</button>`
        : '';

      return `<article class="equip-card quality-${e.quality}" style="border-color:${qc};border-left:3px solid ${qc}">
        <div class="equip-icon" style="background:linear-gradient(135deg,${qc}cc,${qc}55)">${e.name.slice(0,1)}</div>
        <div class="card-body">
          <div class="name-line"><strong>${displayName}</strong><span style="color:${qc};font-weight:700">${QUALITY_TEXT[e.quality]||e.quality}</span></div>
          <div style="font-size:12px">${starDisplay}${starBonus}</div>
          <p>Lv.${e.level} · ${isEquipped ? `<span class="equipped-tag">${ownerName}·装备中</span>` : '<span class="unequipped-tag">可穿戴</span>'}</p>
          ${expBarHtml}
          ${breakthroughInfo}
          <div class="stat-line"><span>${equipStatDisplay}</span></div>
          ${randomAffixHtml}
          ${enchantHtml}
          <div class="equip-actions">
            ${enhanceBtnHtml}
            ${breakthroughBtnHtml}
            ${isEquipped
              ? `<button class="small-button unequip-btn" type="button" data-action="unequip-item" data-equip-id="${e.id}">卸下</button>`
              : `<button class="small-button equip-wear-btn" type="button" data-action="open-equip-modal" data-equip-id="${e.id}">穿戴</button>`}
            <button class="small-button reforge-btn" type="button" data-action="reforge-equip" data-equip-id="${e.id}">洗炼(${fmt(reforgeCost)}银)</button>
            ${enchantBtnHtml}
            ${starUpBtnHtml}
            ${feedBtnHtml}
          </div>
        </div></article>`;
    }).join("")}</div></section>`;
}
