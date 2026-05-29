// 水浒好汉传 V1.5.6 — 好汉面板
import { fmt, QUALITY_TEXT, renderEmptyState } from "../components.js";
import { getHeroes, getEquipment } from "../../systems/state.js";
import { calculateBondBonus, getActiveBonds } from "../../systems/bonds.js";
import { getEquippedTitle, getEquippedFrame } from "../../systems/titles.js";
import { getHeroSkill } from "../../systems/skills.js";
import { getHeroSkin, getSkinTierStyle } from "../../systems/skins.js";

let _heroSortBy = 'power';
let _heroSortDir = 'desc';

export function setHeroSort(app, by, dir) {
  _heroSortBy = by;
  _heroSortDir = dir;
  app.render();
}

export function renderHeroes(state, app) {
  const heroes = getHeroes(state).slice();
  if (!heroes || heroes.length === 0) {
    return renderEmptyState('👤', '暂无好汉', '去战斗获取银两，然后招募好汉', { label: '去战斗', tab: 'battle' });
  }
  heroes.sort((a, b) => {
    const va = _heroSortBy === 'level' ? (a.level || 0) : _heroSortBy === 'star' ? (a.star || 0) : (a.power || 0);
    const vb = _heroSortBy === 'level' ? (b.level || 0) : _heroSortBy === 'star' ? (b.star || 0) : (b.power || 0);
    return _heroSortDir === 'desc' ? vb - va : va - vb;
  });
  const equipment = getEquipment(state);
  const frame = getEquippedFrame(state);
  const title = getEquippedTitle(state);
  const bondBonus = calculateBondBonus(state);
  const activeBonds = getActiveBonds(state);
  const sortArrow = (field) => _heroSortBy === field ? (_heroSortDir === 'desc' ? ' ▼' : ' ▲') : '';
  return `<section class="panel"><div class="panel-heading"><h2>好汉阵容</h2><span class="panel-note">${heroes.length}/108</span></div>
    <div class="player-identity" style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:${frame.bgColor};border:2px solid ${frame.borderColor};border-radius:8px;margin-bottom:12px">
      <div class="avatar frame-avatar" style="border:3px solid ${frame.borderColor};width:44px;height:44px;font-size:18px">${state.player.name.slice(0,1)}</div>
      <div style="flex:1"><strong>${state.player.name}</strong><p style="color:${frame.borderColor};font-size:12px">${title.name} · ${frame.name}</p></div>
      <div style="font-size:11px;text-align:right"><span>上阵数: ${heroes.filter(h=>h.equipped).length||heroes.length}</span><br>
        ${activeBonds.length ? `<span style="color:#fbbf24">羁绊+${activeBonds.length}</span>` : ''}
      </div>
    </div>
    <div style="display:flex;gap:8px;padding:0 12px 8px;flex-wrap:wrap">
      <span class="panel-note">激活羁绊: ${activeBonds.map(b=>b.name).join('、')||'无'}</span>
    </div>
    <div class="hero-sort-bar">
      <button class="sort-btn${_heroSortBy==='power'?' sort-active':''}" type="button" data-action="sort-heroes" data-sort-by="power" data-sort-dir="${_heroSortBy==='power'&&_heroSortDir==='desc'?'asc':'desc'}">战力${sortArrow('power')}</button>
      <button class="sort-btn${_heroSortBy==='level'?' sort-active':''}" type="button" data-action="sort-heroes" data-sort-by="level" data-sort-dir="${_heroSortBy==='level'&&_heroSortDir==='desc'?'asc':'desc'}">等级${sortArrow('level')}</button>
      <button class="sort-btn${_heroSortBy==='star'?' sort-active':''}" type="button" data-action="sort-heroes" data-sort-by="star" data-sort-dir="${_heroSortBy==='star'&&_heroSortDir==='desc'?'asc':'desc'}">星级${sortArrow('star')}</button>
    </div>
    <div class="card-list">${heroes.map(h => {
      const heroEquip = h.equipped ? equipment.find(eq => eq.name === h.equipped || eq.id === h.equipped) : null;
      const equipIconHtml = heroEquip ? `<span class="hero-equip-icon" title="${heroEquip.name}">${heroEquip.name.slice(0,1)}</span>` : '';
      const powerVal = h.power || 0;
      const powerClass = powerVal >= 500 ? 'power-high' : powerVal >= 200 ? 'power-mid' : 'power-low';
      const deployedTag = h.equipped ? '<span class="hero-deployed-tag">已上阵</span>' : '';
      const starUpPreviewHtml = h.star < 6 ? `<span class="starup-preview">→ 攻+15%, 血+15%</span>` : '';
      const skill = getHeroSkill(h);
      const skillHtml = skill
        ? `<div class="stat-line skill-line" style="margin-top:3px;color:#60a5fa;font-size:11px"><span>技能: ${skill.name}</span><span>CD: ${skill.cooldown}回合</span><span title="${skill.desc}">${skill.desc}</span></div>`
        : '';
      return `<article class="hero-card" data-hero="${h.id}">${deployedTag}
        <div class="avatar">${h.name.slice(0,1)}</div>
        <div class="card-body"><div class="name-line"><strong>${h.name}${equipIconHtml}</strong><span>${h.title||""}</span></div>
          <p>Lv.${h.level} · ${h.role||""} · ${"★".repeat(h.star||1)}</p>
          <div class="stat-line"><span class="${powerClass}">战力 ${fmt(powerVal)}</span><span>攻 ${h.atk}</span><span>防 ${h.def||0}</span></div>
          <div class="stat-line" style="margin-top:2px"><span>速 ${h.spd||0}</span><span>命 ${h.hp}</span></div>
          ${skillHtml}
          ${renderHeroSkin(state, h)}
          <div class="hero-actions">
            <button class="small-button" type="button" data-action="upgrade-hero" data-hero-id="${h.id}">升级(${(h.level||1)*50}银)</button>
            <button class="small-button" type="button" data-action="upgrade-hero-x10" data-hero-id="${h.id}" style="font-size:10px;padding:2px 6px">+10</button>
            <button class="small-button" type="button" data-action="upgrade-hero-max" data-hero-id="${h.id}" style="font-size:10px;padding:2px 6px">MAX</button>
            ${h.star < 6 ? `<button class="small-button" type="button" data-action="starup-hero" data-hero-id="${h.id}">升星</button>${starUpPreviewHtml}` : ''}
          </div></div></article>`;
    }).join("")}</div></section>`;
}

function renderHeroSkin(state, hero) {
  const skin = getHeroSkin(state, hero.id);
  if (!skin) return "";
  const tierStyle = getSkinTierStyle(skin.tier);
  return `<div class="hero-skin-line" style="margin-top:4px;padding:3px 8px;background:${tierStyle.bg};border:1px solid ${tierStyle.border};border-radius:4px;display:flex;align-items:center;gap:6px;font-size:11px">
    <span style="font-size:13px">🎨</span>
    <span style="color:${tierStyle.text};font-weight:600">${skin.name}</span>
    <span style="color:${tierStyle.text};font-size:10px">${tierStyle.label}</span>
    <button class="small-button" type="button" data-action="go-skins" data-hero-id="${hero.id}" style="margin-left:auto;font-size:10px;padding:2px 8px" title="切换外观">切换</button>
  </div>`;
}
