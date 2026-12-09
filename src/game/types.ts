export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type RealmId = 'luyen_khi' | 'truc_co' | 'kim_dan' | 'nguyen_anh';

export interface RealmDef {
  id: RealmId;
  index: number;
  name: string;
  hanViet: string;
  minExp: number;
  maxHp: number;
  maxQi: number;
  attackBonus: number;
  speedBonus: number;
  qiRegen: number;
  auraHex: string;
}

export type SkillKey = 'sword' | 'myriad' | 'thunder' | 'bagua' | 'dash';

export interface SkillDef {
  key: SkillKey;
  hotkey: string;
  name: string;
  role: string;
  qiCost: number;
  cooldown: number;
}

export type EnemyArchetype = 'iron_guard' | 'fox_spirit' | 'shadow_assassin' | 'blood_boss';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'approach'
  | 'strafe'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'ko';

export interface LandmarkDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  kind: 'spawn' | 'pagoda' | 'peach' | 'bamboo' | 'boss';
}

export interface SealState {
  id: string;
  name: string;
  x: number;
  z: number;
  cleansed: boolean;
}

export interface LotusState {
  id: string;
  x: number;
  z: number;
  collected: boolean;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'boss' | 'seal' | 'seal_done' | 'lotus' | 'elder';
}

export interface EndRunSnapshot {
  outcome: 'victory' | 'defeat';
  score: number;
  bestScore: number;
  clearTimeSec: number;
  realmName: string;
  sealsCleansed: number;
  totalSeals: number;
  enemiesDefeated: number;
  bossHpPercent: number;
  damageTaken: number;
  isNewBest: boolean;
}

export interface SavedRecord {
  bestScore: number;
  bestClearTimeSec: number | null;
  highestRealmIndex: number;
  victories: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  ghostHp: number;
  qi: number;
  maxQi: number;
  exp: number;
  nextRealmExp: number | null;
  realm: RealmDef;
  score: number;
  comboCount: number;
  elapsedSec: number;
  sealsCleansed: number;
  totalSeals: number;
  lotusesCollected: number;
  totalLotuses: number;
  enemiesDefeated: number;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossEngaged: boolean;
  bossWeakened: boolean;
  skillCooldowns: Record<SkillKey, number>;
  skillMaxCooldowns: Record<SkillKey, number>;
  isGliding: boolean;
  shieldActive: boolean;
  interactPrompt: string | null;
  regionName: string;
  bannerTitle: string | null;
  bannerSubtitle: string | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapBlips: MinimapBlip[];
  muted: boolean;
  endSnapshot: EndRunSnapshot | null;
  savedRecord: SavedRecord;
}
