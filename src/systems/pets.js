// 水浒好汉传 M3 宠物系统（灵兽）
import petsConfig from "../config/pets.json" with { type: "json" };
import { calcResonanceBonus } from "./cap.js";

const QUALITY_ORDER = ["凡品", "良品", "珍品", "灵品", "神品"];
const QUALITY_COLORS = { "凡品": "#9d9d9d", "良品": "#4caf50", "珍品": "#2196f3", "灵品": "#9c27b0", "神品": "#ff9800" };

// ---- 查询 ----

export function getAllPets() {
  return petsConfig.pets || [];
}

export function getPetById(petId) {
  return getAllPets().find(p => p.id === petId) || null;
}

export function getPlayerPets(state) {
  const allPets = getAllPets();
  const playerPets = state.pets || [];
  return playerPets.map(pp => {
    const petDef = allPets.find(p => p.id === pp.petId);
    if (!petDef) return null;
    return { ...petDef, level: pp.level || 1, equippedTo: pp.equippedTo || null };
  }).filter(Boolean);
}

// ---- 获得宠物 ----

export function addPet(state, petId) {
  const petDef = getPetById(petId);
  if (!petDef) return null;
  const existing = (state.pets || []).find(p => p.petId === petId);
  if (existing) return state; // 已拥有
  return {
    ...state,
    pets: [...(state.pets || []), { petId, level: 1, equippedTo: null }],
  };
}

// ---- 升级（消耗兽肉） ----

export function upgradePet(state, petId) {
  const petFood = state.petFood || 0;
  const pet = (state.pets || []).find(p => p.petId === petId);
  if (!pet) return null;
  const cost = (pet.level || 1) * 5; // 每级消耗递增
  if (petFood < cost) return null;
  const pets = (state.pets || []).map(p =>
    p.petId === petId ? { ...p, level: (p.level || 1) + 1 } : p
  );
  return { ...state, pets, petFood: petFood - cost };
}

// ---- 3合1合成（凡品→良品→珍品→灵品→神品） ----

export function synthesizePets(state, ids) {
  if (!ids || ids.length !== 3) return null;
  const allPets = getAllPets();
  const playerPets = state.pets || [];

  const items = ids.map(id => {
    const playerPet = playerPets.find(p => p.petId === id);
    const petDef = allPets.find(p => p.id === id);
    return { playerPet, petDef };
  });

  if (items.some(x => !x.playerPet || !x.petDef)) return null;

  const quality = items[0].petDef.quality;
  if (items.some(x => x.petDef.quality !== quality)) return null;

  const qIdx = QUALITY_ORDER.indexOf(quality);
  if (qIdx < 0 || qIdx >= QUALITY_ORDER.length - 1) return null;

  const nextQuality = QUALITY_ORDER[qIdx + 1];
  const candidates = allPets.filter(p => p.quality === nextQuality);
  if (candidates.length === 0) return null;

  const resultPet = candidates[Math.floor(Math.random() * candidates.length)];

  const remaining = playerPets.filter(p => !ids.includes(p.petId));
  const alreadyOwn = remaining.find(p => p.petId === resultPet.id);
  const newPets = alreadyOwn
    ? remaining.map(p => p.petId === resultPet.id ? { ...p, level: Math.max(p.level, 1) } : p)
    : [...remaining, { petId: resultPet.id, level: 1, equippedTo: null }];

  return { ...state, pets: newPets };
}

// ---- 上阵/下阵 ----

export function equipPet(state, heroId, petId) {
  const pets = (state.pets || []).map(p => {
    if (p.petId === petId) return { ...p, equippedTo: heroId };
    if (p.equippedTo === heroId) return { ...p, equippedTo: null };
    return p;
  });
  return { ...state, pets };
}

export function unequipPet(state, petId) {
  const pets = (state.pets || []).map(p =>
    p.petId === petId ? { ...p, equippedTo: null } : p
  );
  return { ...state, pets };
}

// ---- 宠物共鸣加成 ----

export function calculatePetBonus(state) {
  const allPets = getAllPets();
  const playerPets = state.pets || [];
  const equipped = playerPets.filter(p => p.equippedTo);

  let atkPct = 0, hpPct = 0, spdPct = 0, defPct = 0;
  const types = new Set();

  for (const pp of equipped) {
    const def = allPets.find(p => p.id === pp.petId);
    if (!def) continue;
    types.add(def.type);
    const lv = pp.level || 1;
    const mul = parseFloat((def.quality_multiplier || "x1.0").replace("x", "")) || 1;
    const t = def.stat_tendency || "";
    const hpM = t.match(/HP\+(\d+)%/);
    const atkM = t.match(/ATK\+(\d+)%/);
    const spdM = t.match(/SPD\+(\d+)%/);
    const defM = t.match(/DEF\+(\d+)%/);
    if (hpM) hpPct += Number(hpM[1]) * mul * (1 + lv * 0.05);
    if (atkM) atkPct += Number(atkM[1]) * mul * (1 + lv * 0.05);
    if (spdM) spdPct += Number(spdM[1]) * mul * (1 + lv * 0.05);
    if (defM) defPct += Number(defM[1]) * mul * (1 + lv * 0.05);
  }

  let resonance = 0;
  if (types.size >= 4) resonance = 20;
  else if (types.size >= 3) resonance = 12;
  else if (types.size >= 2) resonance = 5;

  // cap兼容：将共鸣加成转为小数形式
  // 当激活多个共鸣时，调用calcResonanceBonus取前3强
  const resonanceDecimal = resonance / 100;
  const resonanceResult = calcResonanceBonus([resonanceDecimal]);

  return {
    atkPct: Math.round(atkPct),
    hpPct: Math.round(hpPct),
    spdPct: Math.round(spdPct),
    defPct: Math.round(defPct),
    resonance: resonanceResult.total * 100,  // cap管道处理后的共鸣值
    // cap兼容字段
    atk: atkPct / 100,
    hp: hpPct / 100,
    speed: spdPct / 100,
    def: defPct / 100,
  };
}

export { QUALITY_ORDER, QUALITY_COLORS };
