// ============================================================
// 水浒好汉传 — 阵型面板 UI
// ============================================================
import {
  getFormations, getActiveFormation, setFormation,
  assignSlot, clearSlot, isFormationUnlocked, checkAndUnlockFormations
} from "../../systems/formation.js";

/**
 * 渲染阵型面板，返回 HTML 字符串。事件在 bindEvents 层绑定。
 */
export function renderFormation(state) {
  // 自动解锁
  state = checkAndUnlockFormations(state);
  const allFormations = getFormations();
  const activeFormation = getActiveFormation(state);
  const playerLevel = state.player?.level || 1;
  const fs = state.formation || { current: "yizi", unlocked: ["yizi"], slots: {} };
  const slots = fs.slots || {};

  // 获取队伍好汉列表
  const team = Array.isArray(state.team) ? state.team.slice(0, 4) : [];

  // ---- 阵型卡片 ----
  function renderFormationCard(f) {
    const unlocked = isFormationUnlocked(state, f.id);
    const isActive = activeFormation.id === f.id;
    const borderColor = isActive ? "#fbbf24" : unlocked ? "#4ade80" : "#374151";
    const bg = isActive ? "rgba(251,191,36,0.1)" : unlocked ? "rgba(74,222,128,0.06)" : "rgba(55,65,81,0.2)";
    const opacity = unlocked ? 1 : 0.5;

    // 加成文字
    const bonusItems = [];
    if (f.bonus.atk) bonusItems.push(`攻+${f.bonus.atk}%`);
    if (f.bonus.hp)  bonusItems.push(`血+${f.bonus.hp}%`);
    if (f.bonus.def) bonusItems.push(`防+${f.bonus.def}%`);
    if (f.bonus.spd) bonusItems.push(`速+${f.bonus.spd}%`);

    return `<div class="formation-card" data-action="set-formation" data-formation-id="${f.id}"
      style="border:1px solid ${borderColor};background:${bg};opacity:${opacity};
      padding:10px 12px;margin-bottom:6px;border-radius:6px;cursor:${unlocked ? 'pointer' : 'default'};${isActive ? 'box-shadow:0 0 8px rgba(251,191,36,0.3)' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <strong style="color:${isActive ? '#fbbf24' : unlocked ? '#e5e7eb' : '#6b7280'}">
            ${isActive ? '⚔️ ' : unlocked ? '' : '🔒 '}${f.name}
          </strong>
          ${!unlocked ? `<span style="font-size:11px;color:#6b7280;margin-left:6px">Lv${f.unlockAt}解锁</span>` : ''}
        </div>
        <div style="font-size:12px;color:#fbbf24">${bonusItems.join(' ')}</div>
      </div>
      <div style="font-size:11px;color:#9ca3af;margin-top:2px">${f.slots.length}个站位</div>
    </div>`;
  }

  // ---- 站位分布 ----
  function renderSlots() {
    const formation = activeFormation;
    const slotCount = formation.slots.length;

    return `<div style="margin-top:12px">
      <h4 style="color:#fbbf24;margin:0 0 8px;font-size:14px">站位分配 (${slotCount}个位置)</h4>
      <div style="display:grid;grid-template-columns:repeat(${Math.min(slotCount, 2)},1fr);gap:8px">
        ${formation.slots.map(slotIdx => {
          const heroId = slots[slotIdx] || "";
          const hero = team.find(h => h.id === heroId);
          const assignedHeroes = Object.values(slots).filter(Boolean);

          // 可选好汉列表（排除已分配在其他位置的）
          const availableHeroes = team.filter(h =>
            !assignedHeroes.includes(h.id) || h.id === heroId
          );

          return `<div class="slot-box" data-slot-idx="${slotIdx}"
            style="border:1px dashed ${hero ? '#4ade80' : '#374151'};border-radius:6px;padding:8px;
            ${hero ? 'background:rgba(74,222,128,0.08)' : ''}">
            <div style="font-size:11px;color:#6b7280;margin-bottom:4px">站位 ${slotIdx + 1}</div>
            ${hero
              ? `<div style="display:flex;align-items:center;justify-content:space-between">
                  <span style="color:#e5e7eb;font-size:13px">${hero.name}</span>
                  <button class="slot-clear-btn" data-action="formation-slot-clear" data-slot-idx="${slotIdx}" data-hero-id="${heroId}"
                    style="background:none;border:1px solid #ef4444;color:#ef4444;font-size:11px;padding:1px 6px;border-radius:3px;cursor:pointer">✕</button>
                </div>`
              : `<span style="color:#6b7280;font-size:12px">空位</span>`
            }
            ${availableHeroes.length > 0 && !hero ? `<select class="slot-select" data-action="formation-slot-select" data-slot-idx="${slotIdx}"
              style="width:100%;margin-top:4px;padding:3px 6px;border-radius:4px;border:1px solid #374151;
              background:#1f2937;color:#e5e7eb;font-size:12px">
              <option value="">-- 选择好汉 --</option>
              ${availableHeroes.map(h =>
                `<option value="${h.id}">${h.name} (${h.role || '未知'})</option>`
              ).join('')}
            </select>` : (hero ? '' : '<div style="font-size:10px;color:#6b7280;margin-top:4px">无可选好汉</div>')}
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  // ---- 阵型对比表 ----
  function renderComparison() {
    const bonusKeys = ["atk", "hp", "def", "spd"];
    const bonusLabels = { atk: "攻击", hp: "生命", def: "防御", spd: "速度" };

    // 表头
    const header = `<tr style="background:#111827;color:#9ca3af;font-size:11px">
      <td style="padding:4px 8px;text-align:left">阵型</td>
      <td style="padding:4px 8px;text-align:center">解锁</td>
      ${bonusKeys.map(k => `<td style="padding:4px 8px;text-align:center">${bonusLabels[k]}</td>`).join('')}
    </tr>`;

    // 行数据
    const rows = allFormations.map(f => {
      const isActive = activeFormation.id === f.id;
      const unlocked = isFormationUnlocked(state, f.id);
      const rowStyle = isActive
        ? "background:rgba(251,191,36,0.12);font-weight:700"
        : unlocked
          ? "background:rgba(74,222,128,0.06)"
          : "background:rgba(55,65,81,0.15);opacity:0.6";
      const nameColor = isActive ? "#fbbf24" : unlocked ? "#e5e7eb" : "#6b7280";
      const prefix = isActive ? "⚔️ " : !unlocked ? "🔒 " : "";

      return `<tr style="${rowStyle};font-size:12px">
        <td style="padding:4px 8px;color:${nameColor}">${prefix}${f.name}</td>
        <td style="padding:4px 8px;text-align:center;color:${unlocked ? '#9ca3af' : '#6b7280'}">Lv${f.unlockAt}</td>
        ${bonusKeys.map(k => {
          const val = f.bonus[k];
          const color = val ? (isActive ? "#fbbf24" : "#9ca3af") : "#374151";
          return `<td style="padding:4px 8px;text-align:center;color:${color}">${val ? '+' + val + '%' : '-'}</td>`;
        }).join('')}
      </tr>`;
    }).join('');

    return `<div style="margin-top:12px">
      <div style="font-size:13px;color:#e5e7eb;margin-bottom:6px;font-weight:600">阵型对比</div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;border:1px solid #374151;border-radius:6px">
          ${header}
          ${rows}
        </table>
      </div>
    </div>`;
  }

  // ---- 战斗增益预览 ----
  function renderBonusPreview() {
    const bonus = activeFormation.bonus;
    const items = [];
    if (bonus.atk) items.push(`<span>攻击 +${bonus.atk}%</span>`);
    if (bonus.hp)  items.push(`<span>生命 +${bonus.hp}%</span>`);
    if (bonus.def) items.push(`<span>防御 +${bonus.def}%</span>`);
    if (bonus.spd) items.push(`<span>速度 +${bonus.spd}%</span>`);
    return `<div style="margin-top:10px;padding:8px 12px;background:rgba(251,191,36,0.08);border:1px solid rgba(251,191,36,0.15);border-radius:6px">
      <div style="font-size:12px;color:#9ca3af;margin-bottom:4px">全员阵型加成：</div>
      <div style="font-size:12px;color:#fbbf24;display:flex;gap:12px;flex-wrap:wrap">${items.join('')}</div>
      <div style="font-size:11px;color:#6b7280;margin-top:6px">📌 站位加成：前排坦克+血防/战士+攻 | 后排射手+攻/辅助+速</div>
    </div>`;
  }

  // ---- 组装 ----
  return `<div class="formation-panel" style="padding:12px">
    <h3 style="color:#fbbf24;margin:0 0 10px;font-size:16px">阵型配置</h3>
    <div style="font-size:11px;color:#9ca3af;margin-bottom:8px">玩家等级 Lv${playerLevel} · 当前阵型：<span style="color:#fbbf24">${activeFormation.name}</span></div>

    <div style="margin-bottom:10px">
      <div style="font-size:13px;color:#e5e7eb;margin-bottom:6px;font-weight:600">选择阵型</div>
      ${allFormations.map(f => renderFormationCard(f)).join('')}
    </div>

    ${renderSlots()}
    ${renderBonusPreview()}
    ${renderComparison()}
  </div>`;
}
