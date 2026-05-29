// ============================================================
// 水浒好汉传 — 装备套装系统 (Sprint 7)
// ============================================================

const EQUIP_SETS = [
  {
    id: "dragon",
    name: "青龙套",
    items: ["丈八蛇矛", "镔铁戒刀", "行军丹"],
    bonus: { atk: 15, hp: 10 },
    desc: "攻+15% 血+10%",
  },
  {
    id: "tiger",
    name: "白虎套",
    items: ["镔铁禅杖", "雁翎锁子甲"],
    bonus: { def: 20, atk: 8 },
    desc: "防+20% 攻+8%",
  },
  {
    id: "phoenix",
    name: "朱雀套",
    items: ["聚义令", "千里马", "青布战袍"],
    bonus: { spd: 12, atk: 5 },
    desc: "速+12% 攻+5%",
  },
];

/** 获取所有套装定义 */
export function getSets() {
  return EQUIP_SETS;
}

/** 检查某个英雄是否激活套装，返回套装加成（或 null） */
export function checkActiveSet(state, heroId) {
  if (!state || !heroId) return null;

  const hero = (state.team || []).find(h => h.id === heroId);
  if (!hero) return null;

  const equipment = state.equipment || [];
  const equippedNames = [];

  // 收集该英雄穿戴的所有装备名称
  for (const eq of equipment) {
    if (eq.owner === heroId) {
      equippedNames.push(eq.name);
    }
  }
  // 也通过 hero.equipped 字段检查
  if (hero.equipped && !equippedNames.includes(hero.equipped)) {
    equippedNames.push(hero.equipped);
  }

  // 遍历所有套装，检查是否穿齐
  for (const set of EQUIP_SETS) {
    const matched = set.items.every(item => equippedNames.includes(item));
    if (matched) {
      return {
        setId: set.id,
        setName: set.name,
        bonus: { ...set.bonus },
        desc: set.desc,
      };
    }
  }

  return null;
}

/** 将套装加成应用到战斗单位属性上 */
export function applySetBonus(unit, setBonus) {
  if (!setBonus || !setBonus.bonus) return;
  const b = setBonus.bonus;
  if (b.atk) unit.atk = Math.floor(unit.atk * (1 + b.atk / 100));
  if (b.hp) { unit.maxHp = Math.floor(unit.maxHp * (1 + b.hp / 100)); unit.hp = unit.maxHp; }
  if (b.def) unit.def = Math.floor(unit.def * (1 + b.def / 100));
  if (b.spd) unit.speed = Math.floor(unit.speed * (1 + b.spd / 100));
}
