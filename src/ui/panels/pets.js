// 水浒好汉传 V1.5.6 — 灵兽面板
import { fmt, renderEmptyState } from "../components.js";
import { getHeroes } from "../../systems/state.js";
import { getAllPets, getPlayerPets, calculatePetBonus, QUALITY_COLORS } from "../../systems/pets.js";

function renderSynthesizeCandidates(playerPets) {
  const sameQualityGroups = {};
  for (const p of playerPets) {
    const q = p.quality;
    if (!sameQualityGroups[q]) sameQualityGroups[q] = [];
    if (sameQualityGroups[q].length < 3) sameQualityGroups[q].push(p);
  }
  return Object.entries(sameQualityGroups).map(([q, pets]) => {
    if (pets.length < 3) return '';
    const nextQIdx = ["凡品", "良品", "珍品", "灵品", "神品"].indexOf(q);
    const nextQ = nextQIdx >= 0 && nextQIdx < 4 ? ["良品", "珍品", "灵品", "神品"][nextQIdx] : "";
    return `<div class="synth-group" data-quality="${q}">
      <span>${q}×3 → </span><span style="color:${QUALITY_COLORS[nextQ] || '#999'}">${nextQ || '-'}</span>
      ${pets.map(p => `<span class="synth-pet" data-pet-id="${p.id}" style="cursor:pointer;margin:0 2px">${p.name}</span>`).join('')}
    </div>`;
  }).join("");
}

export function renderPets(state) {
  const allPets = getAllPets();
  const playerPets = getPlayerPets(state);
  if (!playerPets || playerPets.length === 0) {
    return `<section class="panel">${renderEmptyState('🐉', '暂无灵兽', '通关副本获取灵兽，灵兽可上阵强化好汉战力', { label: '去副本获取', tab: 'dungeon' })}</section>`;
  }
  const bonus = calculatePetBonus(state);
  const heroes = getHeroes(state);
  const ownedIds = (state.pets || []).map(p => p.petId);
  const petFood = state.petFood || 0;
  return `<section class="panel"><div class="panel-heading"><h2>灵兽园</h2><span class="panel-note">已驯服 ${ownedIds.length}/${allPets.length} · 兽肉 ${petFood}</span></div>
    <div class="pet-bonus-bar">
      <span>攻+${bonus.atkPct}%</span><span>血+${bonus.hpPct}%</span><span>速+${bonus.spdPct}%</span><span>防+${bonus.defPct}%</span>
      ${bonus.resonance ? `<span class="badge-gold">共鸣 Lv.${bonus.resonance >= 20 ? 3 : bonus.resonance >= 12 ? 2 : 1}</span>` : ''}
    </div>
    <div class="panel-heading" style="margin-top:12px"><h3>我的灵兽</h3></div>
    <div class="card-list">${playerPets.length ? playerPets.map(p => {
      const equippedHero = p.equippedTo ? heroes.find(h => h.id === p.equippedTo) : null;
      return `<article class="hero-card pet-card">
        <div class="avatar" style="background:${QUALITY_COLORS[p.quality] || '#666'}">${p.name.slice(0, 1)}</div>
        <div class="card-body">
          <div class="name-line"><strong>${p.name}</strong><span style="color:${QUALITY_COLORS[p.quality] || '#999'}">${p.quality}</span></div>
          <p>${p.type} · Lv.${p.level} · ${p.stat_tendency || ''}</p>
          ${equippedHero ? `<p class="equipped-tag">上阵 → ${equippedHero.name}</p>` : '<p class="unequipped-tag">未上阵</p>'}
          <div class="pet-actions">
            <button class="small-button" type="button" data-action="upgrade-pet" data-pet-id="${p.id}">升级 (${(p.level||1)*5}肉)</button>
            ${equippedHero ? `<button class="small-button" type="button" data-action="unequip-pet" data-pet-id="${p.id}">下阵</button>` : ''}
            ${!equippedHero && heroes.length ? `<select class="small-button equip-pet-select" data-pet-id="${p.id}" data-action="equip-pet"><option value="">上阵到...</option>${heroes.map(h => `<option value="${h.id}">${h.name}</option>`).join('')}</select>` : ''}
          </div>
        </div></article>`;
    }).join("") : '<p class="panel-note" style="padding:12px">尚未驯服灵兽，通关可掉落。</p>'}</div>
    ${playerPets.length >= 3 ? `<div class="panel-heading" style="margin-top:12px"><h3>合成（3合1）</h3><button class="text-button" type="button" data-action="synthesize-pets">合成</button></div>
      <div class="card-list">${renderSynthesizeCandidates(playerPets)}</div>` : ''}
    <div class="panel-heading" style="margin-top:12px"><h3>图鉴</h3></div>
    <div class="card-list">${allPets.map(p => {
      const owned = ownedIds.includes(p.id);
      const playerPet = (state.pets || []).find(pp => pp.petId === p.id);
      return `<article class="hero-card pet-card" style="opacity:${owned ? 1 : 0.45}">
        <div class="avatar" style="background:${owned ? (QUALITY_COLORS[p.quality] || '#666') : '#555'}">${p.name.slice(0, 1)}</div>
        <div class="card-body">
          <div class="name-line"><strong>${p.name}</strong><span style="color:${QUALITY_COLORS[p.quality] || '#999'}">${p.quality}</span></div>
          <p>${p.type} · ${owned ? `Lv.${playerPet?.level||1}` : '未获得'}</p>
          <p>${p.lore}</p>
        </div></article>`;
    }).join("")}</div></section>`;
}
