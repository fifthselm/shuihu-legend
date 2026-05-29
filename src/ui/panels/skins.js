// 水浒好汉传 V1.5.6 — 皮肤外观面板
import { fmt } from "../components.js";
import { getSkins, getHeroSkin, getHeroSkins, hasSkin, getSkinTierStyle } from "../../systems/skins.js";
import { getHeroes } from "../../systems/state.js";

export function renderSkins(state) {
  const heroes = getHeroes(state);
  const skins = getSkins();

  // 获取有皮肤的英雄ID列表
  const skinHeroIds = [...new Set(skins.map(s => s.heroId))];

  // 团队中的英雄优先显示
  const teamHeroIds = heroes.map(h => h.id);
  const filteredHeroIds = skinHeroIds.filter(id => teamHeroIds.includes(id));

  if (filteredHeroIds.length === 0) {
    return `<section class="panel">
      <div class="panel-heading"><h2>好汉外观</h2></div>
      <p style="text-align:center;color:#888;padding:24px">暂无可使用皮肤的好汉。招募更多好汉后，即可解锁专属外观！</p>
    </section>`;
  }

  return `<section class="panel">
    <div class="panel-heading"><h2>好汉外观</h2><span class="panel-note">${filteredHeroIds.length}个可用</span></div>
    <div class="panel-body">${filteredHeroIds.map(heroId => renderHeroSkinCard(state, heroId)).join("")}</div>
  </section>`;
}

function renderHeroSkinCard(state, heroId) {
  const heroes = getHeroes(state);
  const hero = heroes.find(h => h.id === heroId);
  if (!hero) return "";

  const currentSkin = getHeroSkin(state, heroId);
  const allSkins = getHeroSkins(heroId);
  const tierStyle = getSkinTierStyle(currentSkin.tier);

  return `<article class="hero-card skin-card" data-hero="${heroId}">
    <div class="avatar skin-avatar" style="border:3px solid ${tierStyle.border};background:${tierStyle.bg}">${hero.name.slice(0, 1)}</div>
    <div class="card-body" style="flex:1">
      <div class="name-line">
        <strong>${hero.name}</strong>
        <span style="color:${tierStyle.text};font-size:11px">${tierStyle.label}·${currentSkin.name}</span>
      </div>
      <p style="font-size:11px;color:#888;margin:2px 0">${currentSkin.desc}</p>
      ${currentSkin.tier !== "default" ? renderBonusLine(currentSkin.bonus, tierStyle.text) : ""}
    </div>
    <div class="skin-picker">${allSkins.map(s => renderSkinOption(state, s, currentSkin.id, heroId, hero.level)).join("")}</div>
  </article>`;
}

function renderSkinOption(state, skin, currentSkinId, heroId, level) {
  const isCurrent = skin.id === currentSkinId;
  const tierStyle = getSkinTierStyle(skin.tier);
  const owned = hasSkin(state, skin.id);

  let statusHtml = "";
  if (isCurrent) {
    statusHtml = `<span class="skin-badge" style="background:${tierStyle.bg};border:1px solid ${tierStyle.border};color:${tierStyle.text};font-size:10px;padding:1px 6px;border-radius:4px">已装备</span>`;
  }

  let actionHtml = "";
  if (!owned) {
    if (skin.unlock === "silver") {
      actionHtml = `<button class="small-button" type="button" data-action="buy-skin" data-skin-id="${skin.id}" style="font-size:10px;padding:2px 8px">购买(${fmt(skin.cost || 5000)}银)</button>`;
    } else if (skin.unlock === "premium") {
      actionHtml = `<span class="skin-badge" style="background:#4a1d6e;border:1px solid #a855f7;color:#c084fc;font-size:10px;padding:1px 6px;border-radius:4px">战令限定</span>`;
    }
  } else if (!isCurrent) {
    actionHtml = `<button class="small-button" type="button" data-action="equip-skin" data-skin-id="${skin.id}" data-hero-id="${heroId}" style="font-size:10px;padding:2px 8px">装备</button>`;
  }

  const bonusText = skin.tier === "rare" ? "全属性+5%" : skin.tier === "legend" ? "全属性+10%" : "";

  return `<div class="skin-option">
    <div class="skin-option-header">
      <span style="color:${tierStyle.text};font-size:11px;font-weight:600">${skin.tier === "legend" ? "⭐" : skin.tier === "rare" ? "🔹" : ""} ${skin.name}</span>
      <span style="color:${tierStyle.text};font-size:10px">${tierStyle.label}</span>
    </div>
    <p style="font-size:10px;color:#888;margin:2px 0">${skin.desc}</p>
    ${bonusText ? `<p style="font-size:10px;color:${tierStyle.text};margin:2px 0">${bonusText}${skin.tier==="legend"?" + 战斗特效":""}</p>` : ""}
    <div style="display:flex;align-items:center;gap:6px;margin-top:4px">${statusHtml}${actionHtml}</div>
  </div>`;
}

function renderBonusLine(bonus, color) {
  const parts = [];
  if (bonus.atk) parts.push(`攻+${bonus.atk}%`);
  if (bonus.hp) parts.push(`血+${bonus.hp}%`);
  if (bonus.def) parts.push(`防+${bonus.def}%`);
  if (bonus.spd) parts.push(`速+${bonus.spd}%`);
  if (!parts.length) return "";
  return `<p style="font-size:11px;color:${color};margin:2px 0">${parts.join(" ")}</p>`;
}
