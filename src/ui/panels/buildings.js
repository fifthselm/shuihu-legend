// 水浒好汉传 V1.5.6 — 建筑面板
import { fmt } from "../components.js";
import { getBuildings, getBuildingLevel, getUpgradeCost, calculateBuildingBonus } from "../../systems/buildings.js";

export function renderBuildings(state) {
  const all = getBuildings();
  const bonus = calculateBuildingBonus(state);
  return `<section class="panel"><div class="panel-heading"><h2>梁山建设</h2><span class="panel-note">加成:攻+${bonus.atk}% 血+${bonus.hp}% 速+${bonus.speed}%</span></div>
    <div class="card-list">${all.map(b => {
      const lv = getBuildingLevel(state, b.id);
      const cost = getUpgradeCost(b.id, lv);
      const unlocked = (state.progress?.highestStageCleared || 0) >= (b.unlockAt || 1);
      return `<article class="hero-card"><div class="avatar">${b.name.slice(0,1)}</div>
        <div class="card-body"><div class="name-line"><strong>${b.name}</strong><span>Lv.${lv}/${b.maxLv}</span></div>
          <p>${b.effect} ${lv>0?'(当前+'+(b.id==='tiejiang'?lv*2:b.id==='jiuguan'?lv*5:b.id==='yaodian'?lv*3:lv*2)+'%)':''}</p>
          ${unlocked ? (cost ? `<button class="small-button" type="button" data-action="upgrade-building" data-building-id="${b.id}">升级 (${fmt(cost)}银两)</button>` : '<span class="panel-note">已满级</span>') : `<span class="panel-note">通关第${b.unlockAt}关解锁</span>`}
        </div></article>`;
    }).join("")}</div></section>`;
}
