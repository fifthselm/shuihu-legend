// 水浒好汉传 V1.5.6 — 羁绊面板
import { getAllBonds, getActiveBonds, getPartialBonds, calculateBondBonus } from "../../systems/bonds.js";

export function renderBonds(state) {
  const allBonds = getAllBonds();
  const active = getActiveBonds(state);
  const partial = getPartialBonds(state);
  const activeIds = new Set(active.map(b => b.id));
  const partialIds = new Set(partial.map(b => b.id));
  const bonus = calculateBondBonus(state);
  const inactiveBonds = allBonds.filter(b => !activeIds.has(b.id) && !partialIds.has(b.id));
  const partialBonds = allBonds.filter(b => partialIds.has(b.id));
  const activeBonds = allBonds.filter(b => activeIds.has(b.id));

  function renderBondCard(b, isActive, isPartial) {
    const partialBond = isPartial ? partial.find(p => p.id === b.id) : null;
    const progress = isActive ? b.heroes.length : (partialBond ? partialBond.progress : 0);
    const total = b.heroes.length;
    const bondColor = isActive ? '#fbbf24' : isPartial ? '#fb923c' : '#6b7280';
    return `<article class="bond-card" style="border-left:3px solid ${isActive ? '#fbbf24' : isPartial ? '#fb923c' : '#374151'};opacity:${isActive ? 1 : isPartial ? 0.75 : 0.45};margin-bottom:8px;padding:8px 12px;background:${isActive ? 'rgba(251,191,36,0.08)' : 'transparent'}">
      <div class="card-body">
        <div class="name-line">
          <strong>${isActive ? '🔗 ' : isPartial ? '🔍 ' : '🔒 '}${b.name}</strong>
          <span style="color:${bondColor}">${b.tier === 'legendary' ? '传说' : b.tier === 'epic' ? '史诗' : b.tier === 'rare' ? '稀有' : '普通'}</span>
        </div>
        <p style="font-size:12px;margin:4px 0">${b.desc}</p>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin:4px 0">
          ${b.heroes.map(hid => {
            const hero = (state.team || []).find(h => h.id === hid);
            return `<span style="font-size:11px;padding:2px 6px;border-radius:3px;background:${hero ? '#374151' : '#1f2937'};color:${hero ? '#e5e7eb' : '#6b7280'}">${hero ? hero.name : hid}</span>`;
          }).join('')}
        </div>
        ${isPartial && partialBond ? `<div style="margin-top:4px;font-size:11px;color:#fb923c">缺少: ${partialBond.missing.join('、')}</div>` : ''}
        <div class="stat-line" style="margin-top:4px">
          <span>攻+${b.bonus.atk}%</span><span>血+${b.bonus.hp}%</span><span>速+${b.bonus.speed}%</span><span>暴+${b.bonus.critRate}%</span>
        </div>
        <div class="bond-progress" style="margin-top:6px;height:4px;background:#374151;border-radius:2px">
          <span style="display:block;height:100%;width:${Math.round(progress/total*100)}%;background:${isActive ? '#fbbf24' : '#fb923c'};border-radius:2px"></span>
        </div>
        <div style="font-size:10px;margin-top:2px;text-align:right;color:#6b7280">${progress}/${total} ${isActive ? '✓已激活' : ''}</div>
      </div></article>`;
  }

  function renderSection(label, items, isActive, isPartial, sectionId) {
    if (items.length === 0) return '';
    const isExpanded = isActive;
    return `<div class="bond-section">
      <div class="bond-section-header${isExpanded ? ' bond-expanded' : ''}" data-bond-toggle="${sectionId}">
        <span>${label} (${items.length})</span><span class="bond-section-arrow">${isExpanded ? '▼' : '▶'}</span>
      </div>
      <div class="bond-section-body${isExpanded ? ' bond-section-open' : ''}" data-bond-body="${sectionId}">
        ${items.map(b => renderBondCard(b, isActive, isPartial && !isActive)).join('')}
      </div></div>`;
  }

  return `<section class="panel"><div class="panel-heading"><h2>好汉羁绊</h2><span class="panel-note">激活 ${active.length}/${allBonds.length} · 加成:攻+${bonus.atk}% 血+${bonus.hp}% 速+${bonus.speed}% 暴+${bonus.critRate}%</span></div>
    <div class="bond-summary" style="display:flex;gap:8px;padding:8px 12px;flex-wrap:wrap">
      <span class="stat-badge" style="background:#1e3a3a;padding:4px 10px;border-radius:4px">攻+${bonus.atk}%</span>
      <span class="stat-badge" style="background:#1e3a3a;padding:4px 10px;border-radius:4px">血+${bonus.hp}%</span>
      <span class="stat-badge" style="background:#1e3a3a;padding:4px 10px;border-radius:4px">速+${bonus.speed}%</span>
      <span class="stat-badge" style="background:#1e3a3a;padding:4px 10px;border-radius:4px">暴+${bonus.critRate}%</span>
    </div>
    ${renderSection('已激活', activeBonds, true, false, 'active')}
    ${renderSection('部分激活', partialBonds, false, true, 'partial')}
    ${renderSection('未激活', inactiveBonds, false, false, 'inactive')}
  </section>`;
}
