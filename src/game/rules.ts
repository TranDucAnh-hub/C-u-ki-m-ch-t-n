import type {
  EndRunSnapshot,
  EnemyArchetype,
  LandmarkDef,
  RealmDef,
  SavedRecord,
  SkillDef,
  SkillKey,
} from './types';

export const WORLD_PLAYABLE_RADIUS = 88;
export const WORLD_TERRAIN_RADIUS = 138;
export const MAX_CONCURRENT_ATTACK_TOKENS = 3;

export const REALMS: readonly RealmDef[] = [
  {
    id: 'luyen_khi',
    index: 0,
    name: 'Luyện Khí Kỳ',
    hanViet: 'Luyện Khí',
    minExp: 0,
    maxHp: 120,
    maxQi: 100,
    attackBonus: 1.0,
    speedBonus: 1.0,
    qiRegen: 9,
    auraHex: '#48e5c2',
  },
  {
    id: 'truc_co',
    index: 1,
    name: 'Trúc Cơ Kỳ',
    hanViet: 'Trúc Cơ',
    minExp: 180,
    maxHp: 165,
    maxQi: 130,
    attackBonus: 1.28,
    speedBonus: 1.08,
    qiRegen: 12,
    auraHex: '#38f2d0',
  },
  {
    id: 'kim_dan',
    index: 2,
    name: 'Kim Đan Kỳ',
    hanViet: 'Kim Đan',
    minExp: 440,
    maxHp: 220,
    maxQi: 165,
    attackBonus: 1.62,
    speedBonus: 1.15,
    qiRegen: 15,
    auraHex: '#f5c556',
  },
  {
    id: 'nguyen_anh',
    index: 3,
    name: 'Nguyên Anh Kỳ',
    hanViet: 'Nguyên Anh',
    minExp: 780,
    maxHp: 290,
    maxQi: 210,
    attackBonus: 2.05,
    speedBonus: 1.22,
    qiRegen: 20,
    auraHex: '#ffd97a',
  },
];

export const SKILLS: readonly SkillDef[] = [
  {
    key: 'sword',
    hotkey: 'J',
    name: 'Thanh Vân Kiếm',
    role: 'Liên trảm 3 thức',
    qiCost: 0,
    cooldown: 0.32,
  },
  {
    key: 'myriad',
    hotkey: '1',
    name: 'Vạn Kiếm Quy Tông',
    role: '5 phi kiếm truy kích',
    qiCost: 26,
    cooldown: 4.5,
  },
  {
    key: 'thunder',
    hotkey: '2',
    name: 'Cửu Thiên Lôi Kiếp',
    role: 'Lôi trụ diện rộng',
    qiCost: 38,
    cooldown: 7.5,
  },
  {
    key: 'bagua',
    hotkey: '3',
    name: 'Bát Quái Hộ Thể',
    role: 'Hồi huyết + hộ thuẫn',
    qiCost: 30,
    cooldown: 10.0,
  },
  {
    key: 'dash',
    hotkey: 'Shift',
    name: 'Thuấn Bộ',
    role: 'Né đòn vô địch',
    qiCost: 12,
    cooldown: 1.4,
  },
];

export const SKILL_MAP: Record<SkillKey, SkillDef> = {
  sword: SKILLS[0],
  myriad: SKILLS[1],
  thunder: SKILLS[2],
  bagua: SKILLS[3],
  dash: SKILLS[4],
};

export const LANDMARKS: readonly LandmarkDef[] = [
  { id: 'spawn', name: 'Linh Đài Sơ Khởi', x: 0, z: 32, radius: 13, kind: 'spawn' },
  { id: 'pagoda', name: 'Cửu Tiêu Tiên Tháp', x: 0, z: -4, radius: 13, kind: 'pagoda' },
  { id: 'peach', name: 'Đào Hoa Cốc', x: -36, z: 6, radius: 14, kind: 'peach' },
  { id: 'bamboo', name: 'Trúc Lâm Cổ Tự', x: 36, z: 4, radius: 14, kind: 'bamboo' },
  { id: 'boss', name: 'Huyền Băng Tế Đàn', x: 0, z: -48, radius: 16, kind: 'boss' },
];

export const INITIAL_SEALS = [
  { id: 'seal_peach', name: 'Cổ Trận Đào Hoa', x: -34, z: 12 },
  { id: 'seal_bamboo', name: 'Cổ Trận Trúc Lâm', x: 34, z: 10 },
  { id: 'seal_pagoda', name: 'Cổ Trận Cửu Tiêu', x: 0, z: -18 },
] as const;

export const INITIAL_LOTUSES = [
  { id: 'lotus_1', x: -16, z: 22 },
  { id: 'lotus_2', x: 18, z: 20 },
  { id: 'lotus_3', x: -42, z: -4 },
  { id: 'lotus_4', x: -24, z: -12 },
  { id: 'lotus_5', x: 25, z: -10 },
  { id: 'lotus_6', x: 44, z: -6 },
  { id: 'lotus_7', x: -14, z: -32 },
  { id: 'lotus_8', x: 14, z: -32 },
] as const;

export const ELDER_POS = { x: -5.5, z: 33.5 };
export const PLAYER_SPAWN = { x: 0, z: 32, yaw: Math.PI };

/**
 * Deterministic open-world terrain height function used across physics, placement, and geometry.
 * Keeps landmark plateaus flat so structures sit flush with zero floating, and smoothly rises
 * into surrounding misty karst foothills outside the playable valley.
 */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Base gentle valley undulation
  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 1.45 +
    Math.sin(x * 0.095 + z * 0.075) * 0.48 +
    Math.cos((x - z) * 0.03) * 0.6;

  // Slight depression for Jade Spirit Pond in Peach Blossom Valley (-44, 14)
  const pondDist = Math.hypot(x + 44, z - 14);
  if (pondDist < 12) {
    const t = 1 - pondDist / 12;
    h -= t * t * 1.35;
  }

  // Smooth plateau blending for each landmark
  const plateauTargets: Array<{ x: number; z: number; inner: number; outer: number; targetY: number }> = [
    { x: 0, z: 32, inner: 9.5, outer: 18, targetY: 0.6 },   // Spawn Terrace
    { x: 0, z: -4, inner: 10, outer: 20, targetY: 1.4 },    // Central Grand Pagoda
    { x: -36, z: 6, inner: 9, outer: 18, targetY: 0.4 },    // Peach Blossom Valley
    { x: 36, z: 4, inner: 9, outer: 18, targetY: 0.8 },     // Bamboo Temple
    { x: 0, z: -48, inner: 13, outer: 24, targetY: 2.6 },   // Boss Abyssal Altar
  ];

  for (const p of plateauTargets) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.outer) {
      const blend = d <= p.inner ? 1 : smoothstep(p.outer, p.inner, d);
      h = h * (1 - blend) + p.targetY * blend;
    }
  }

  // Smooth road corridors linking landmarks so paths are clean and navigable
  const distToNorthSouthRoad = Math.abs(x);
  if (z > -48 && z < 34 && distToNorthSouthRoad < 6.5) {
    const roadBlend = smoothstep(6.5, 2.2, distToNorthSouthRoad) * 0.65;
    const roadTarget =
      z > 10
        ? 0.6 + smoothstep(32, -4, z) * 0.8
        : z > -18
          ? 1.4
          : 1.4 + smoothstep(-18, -48, z) * 1.2;
    h = h * (1 - roadBlend) + roadTarget * roadBlend;
  }

  // Natural outer valley karst rim beyond playable radius
  if (r > WORLD_PLAYABLE_RADIUS - 8) {
    const edgeT = Math.max(0, (r - (WORLD_PLAYABLE_RADIUS - 8)) / 42);
    const karstNoise =
      1 + 0.45 * Math.sin(Math.atan2(z, x) * 9) + 0.3 * Math.cos(Math.atan2(z, x) * 15 + 1.2);
    h += edgeT * edgeT * 26 * karstNoise;
  }

  return h;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getRealmForExp(exp: number): RealmDef {
  let current = REALMS[0];
  for (const r of REALMS) {
    if (exp >= r.minExp) {
      current = r;
    }
  }
  return current;
}

export function getNextRealmExp(realmIndex: number): number | null {
  const next = REALMS[realmIndex + 1];
  return next ? next.minExp : null;
}

export interface ExpGainResult {
  newExp: number;
  newRealm: RealmDef;
  didBreakthrough: boolean;
}

export function applyExpGain(currentExp: number, deltaExp: number): ExpGainResult {
  const oldRealm = getRealmForExp(currentExp);
  const newExp = Math.max(0, Math.round(currentExp + deltaExp));
  const newRealm = getRealmForExp(newExp);
  return {
    newExp,
    newRealm,
    didBreakthrough: newRealm.index > oldRealm.index,
  };
}

export function calculateSkillDamage(
  skill: SkillKey,
  comboStep: number,
  realm: RealmDef,
  sealsCleansed: number,
  targetIsBoss: boolean,
): number {
  const baseBySkill: Record<SkillKey, number> = {
    sword: comboStep === 2 ? 34 : comboStep === 1 ? 24 : 20,
    myriad: 22, // per flying sword (5 swords)
    thunder: 68,
    bagua: 18,
    dash: 0,
  };

  let dmg = baseBySkill[skill] * realm.attackBonus;

  // Cleansing ancient seals breaks the Blood Demon Sovereign's dark barrier
  if (targetIsBoss) {
    const bossMultiplier = 0.55 + sealsCleansed * 0.22; // 0.55x at 0 seals -> 1.21x at 3 seals
    dmg *= bossMultiplier;
  }

  return Math.max(1, Math.round(dmg));
}

export function canCastSkill(
  skill: SkillKey,
  currentQi: number,
  cooldownRemaining: number,
): boolean {
  const def = SKILL_MAP[skill];
  return cooldownRemaining <= 0.001 && currentQi >= def.qiCost;
}

export function getRegionNameAt(x: number, z: number): string {
  let closest: LandmarkDef | null = null;
  let closestDist = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < lm.radius + 14 && d < closestDist) {
      closest = lm;
      closestDist = d;
    }
  }
  return closest ? closest.name : 'Côn Lôn Tiên Cảnh';
}

export function clampToPlayableArea(x: number, z: number): { x: number; z: number } {
  const r = Math.hypot(x, z);
  const maxR = WORLD_PLAYABLE_RADIUS - 3;
  if (r <= maxR || r === 0) return { x, z };
  const scale = maxR / r;
  return { x: x * scale, z: z * scale };
}

export interface EnemyStatsDef {
  archetype: EnemyArchetype;
  name: string;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  aggroRange: number;
  windupSec: number;
  expReward: number;
  scoreReward: number;
}

export const ENEMY_STATS: Record<EnemyArchetype, EnemyStatsDef> = {
  iron_guard: {
    archetype: 'iron_guard',
    name: 'Tà Binh Thiết Giáp',
    maxHp: 95,
    speed: 4.5,
    damage: 16,
    attackRange: 2.9,
    aggroRange: 19,
    windupSec: 0.48,
    expReward: 48,
    scoreReward: 120,
  },
  fox_spirit: {
    archetype: 'fox_spirit',
    name: 'Hồ Ly Yêu Linh',
    maxHp: 78,
    speed: 5.2,
    damage: 14,
    attackRange: 13.5,
    aggroRange: 22,
    windupSec: 0.56,
    expReward: 55,
    scoreReward: 150,
  },
  shadow_assassin: {
    archetype: 'shadow_assassin',
    name: 'Hắc Phong Thích Khách',
    maxHp: 82,
    speed: 6.4,
    damage: 19,
    attackRange: 8.5,
    aggroRange: 21,
    windupSec: 0.42,
    expReward: 62,
    scoreReward: 180,
  },
  blood_boss: {
    archetype: 'blood_boss',
    name: 'Huyết Ma Tôn Giả',
    maxHp: 680,
    speed: 4.9,
    damage: 28,
    attackRange: 4.8,
    aggroRange: 28,
    windupSec: 0.68,
    expReward: 320,
    scoreReward: 1200,
  },
};

export interface TokenPool {
  maxTokens: number;
  holders: Set<string>;
}

export function createTokenPool(maxTokens = MAX_CONCURRENT_ATTACK_TOKENS): TokenPool {
  return { maxTokens, holders: new Set() };
}

export function requestAttackToken(pool: TokenPool, enemyId: string): boolean {
  if (pool.holders.has(enemyId)) return true;
  if (pool.holders.size >= pool.maxTokens) return false;
  pool.holders.add(enemyId);
  return true;
}

export function releaseAttackToken(pool: TokenPool, enemyId: string): void {
  pool.holders.delete(enemyId);
}

const SAVE_STORAGE_KEY = 'cuu_tieu_kiem_luc_record_v1';

export const DEFAULT_SAVED_RECORD: SavedRecord = {
  bestScore: 0,
  bestClearTimeSec: null,
  highestRealmIndex: 0,
  victories: 0,
};

export function loadSavedRecord(): SavedRecord {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SAVED_RECORD };
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVED_RECORD };
    const parsed = JSON.parse(raw) as Partial<SavedRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestClearTimeSec: typeof parsed.bestClearTimeSec === 'number' ? parsed.bestClearTimeSec : null,
      highestRealmIndex: typeof parsed.highestRealmIndex === 'number' ? parsed.highestRealmIndex : 0,
      victories: typeof parsed.victories === 'number' ? parsed.victories : 0,
    };
  } catch {
    return { ...DEFAULT_SAVED_RECORD };
  }
}

export function persistRunRecord(
  current: SavedRecord,
  outcome: 'victory' | 'defeat',
  score: number,
  clearTimeSec: number,
  realmIndex: number,
): { updated: SavedRecord; isNewBest: boolean } {
  const isNewBest = score > current.bestScore;
  const updated: SavedRecord = {
    bestScore: Math.max(current.bestScore, Math.round(score)),
    bestClearTimeSec:
      outcome === 'victory'
        ? current.bestClearTimeSec === null
          ? Math.round(clearTimeSec)
          : Math.min(current.bestClearTimeSec, Math.round(clearTimeSec))
        : current.bestClearTimeSec,
    highestRealmIndex: Math.max(current.highestRealmIndex, realmIndex),
    victories: outcome === 'victory' ? current.victories + 1 : current.victories,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // Ignore storage quota errors
  }
  return { updated, isNewBest };
}

export function buildEndRunSnapshot(params: {
  outcome: 'victory' | 'defeat';
  score: number;
  clearTimeSec: number;
  realm: RealmDef;
  sealsCleansed: number;
  totalSeals: number;
  enemiesDefeated: number;
  bossHp: number;
  bossMaxHp: number;
  damageTaken: number;
  savedRecord: SavedRecord;
}): { snapshot: EndRunSnapshot; updatedRecord: SavedRecord } {
  const timeBonus =
    params.outcome === 'victory' ? Math.max(0, Math.round(600 - params.clearTimeSec * 2)) : 0;
  const finalScore = Math.round(params.score + timeBonus);
  const { updated, isNewBest } = persistRunRecord(
    params.savedRecord,
    params.outcome,
    finalScore,
    params.clearTimeSec,
    params.realm.index,
  );
  const bossHpPercent =
    params.outcome === 'victory'
      ? 0
      : Math.max(0, Math.min(100, Math.round((params.bossHp / Math.max(1, params.bossMaxHp)) * 100)));

  return {
    updatedRecord: updated,
    snapshot: {
      outcome: params.outcome,
      score: finalScore,
      bestScore: updated.bestScore,
      clearTimeSec: Math.round(params.clearTimeSec),
      realmName: params.realm.name,
      sealsCleansed: params.sealsCleansed,
      totalSeals: params.totalSeals,
      enemiesDefeated: params.enemiesDefeated,
      bossHpPercent,
      damageTaken: Math.round(params.damageTaken),
      isNewBest,
    },
  };
}
