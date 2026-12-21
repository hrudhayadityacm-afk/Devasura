export type GamePhase =
  | 'menu'
  | 'intro'
  | 'playing'
  | 'paused'
  | 'evolution'
  | 'gameover'
  | 'victory';

export type GameMode = 'campaign' | 'endless';

export type DifficultyMode = 'easy' | 'normal' | 'hard';

export type TrialGrade = 'S' | 'A' | 'B' | 'C';

export type ElementType =
  | 'lightning'
  | 'healing'
  | 'wind'
  | 'fire'
  | 'water'
  | 'death'
  | 'earth'
  | 'solar'
  | 'divine';

export type AttackKind = 'light' | 'heavy' | 'special' | 'chariot';

export type DevaId =
  | 'marut'
  | 'ashvins'
  | 'vayu'
  | 'agni'
  | 'varuna'
  | 'yama'
  | 'kubera'
  | 'surya'
  | 'kartikeya'
  | 'indra';

export type VahanaType =
  | 'deer_chariot'
  | 'golden_tri_chariot'
  | 'wind_deer'
  | 'ram'
  | 'makara'
  | 'buffalo'
  | 'vimana'
  | 'seven_horse_chariot'
  | 'peacock'
  | 'airavata_and_chariot';

export type WeaponType =
  | 'storm_spear'
  | 'twin_staffs'
  | 'wind_banner'
  | 'fire_spear'
  | 'pasha_noose'
  | 'danda_pasha'
  | 'golden_gada'
  | 'solar_rays'
  | 'divine_vel'
  | 'vajra';

export type AsuraRole =
  | 'grunt'
  | 'caster'
  | 'shield'
  | 'summoner'
  | 'captain'
  | 'miniboss'
  | 'boss_tarakasura'
  | 'boss_vritra';

export type EnemyAIState =
  | 'idle'
  | 'chase'
  | 'attack'
  | 'retreat'
  | 'special'
  | 'dying';

export interface Boon {
  id: string;
  name: string;
  category: 'weapon' | 'vahana' | 'blessing';
  summary: string;
  visualEffectDesc: string;
  accentColor: string;
  statMods: {
    damageMult?: number;
    attackSpeedMult?: number;
    maxHpBonus?: number;
    damageReduction?: number;
    energyRegenBonus?: number;
    chariotCooldownMult?: number;
    chariotDamageMult?: number;
    mountDurationBonus?: number;
    mountSpeedMult?: number;
    weaknessBonusMult?: number;
    specialDamageMult?: number;
    shieldOnSpecial?: number;
    dodgeEnergyGain?: number;
    lifestealPct?: number;
    chainLightning?: boolean;
    flameNovaOnHeavy?: boolean;
    dodgeShockwave?: boolean;
    extraProjectile?: boolean;
    critFinisher?: boolean;
    mountSparkTrail?: boolean;
  };
}

export interface AsuraWaveMember {
  name: string;
  role: AsuraRole;
  count: number;
  baseHp: number;
  baseDamage: number;
  speed: number;
  weakness: ElementType;
  resistance: ElementType;
  isCanonicalPair: boolean;
  adaptationNote?: string;
}

export interface ArenaTheme {
  groundColor: string;
  accentColor: string;
  stoneColor: string;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  fogColor: string;
  fogDensity: number;
  keyLightColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  radius: number;
  themeKind:
    | 'storm_plateau'
    | 'dawn_meadow'
    | 'wind_spire'
    | 'sacred_hearth'
    | 'cosmic_ocean'
    | 'dharma_obsidian'
    | 'alakapuri_gold'
    | 'solar_skybridge'
    | 'krauncha_peak'
    | 'swarga_tempest';
}

export interface LevelConfig {
  level: number;
  devaId: DevaId;
  devaName: string;
  devaTitle: string;
  rankLabel: string;
  weaponName: string;
  weaponType: WeaponType;
  weaponDesc: string;
  weaponCreativeNote?: string;
  vahanaName: string;
  vahanaType: VahanaType;
  vahanaDesc: string;
  specialName: string;
  specialDesc: string;
  element: ElementType;
  skinColor: string;
  robeColor: string;
  accentColor: string;
  multiArmed: boolean;
  isTwin?: boolean;
  hasSevenFlames?: boolean;
  hasSahasraksha?: boolean;
  baseHp: number;
  baseEnergy: number;
  moveSpeed: number;
  lightDamage: number;
  heavyDamage: number;
  specialDamage: number;
  chariotDamage: number;
  difficultyBand: 'Easy' | 'Medium' | 'Hard' | 'Very Hard' | 'Extreme';
  arena: ArenaTheme;
  enemies: AsuraWaveMember[];
  asuraLoreNote: string;
  bossName?: string;
  bossTitle?: string;
  isCanonicalBoss?: boolean;
}

export interface AttackTelemetry {
  light: number;
  heavy: number;
  special: number;
  chariot: number;
}

export interface AsuraAdaptationState {
  dominantPlayerMove: AttackKind | null;
  counterTraitTitle: string;
  counterTraitDesc: string;
  resistedMoveBonus: number;
  enemyHpMultiplier: number;
  enemySpeedMultiplier: number;
}

export interface LevelRecord {
  bestGrade: TrialGrade;
  bestTimeSec: number;
  clears: number;
}

export interface EndlessRecord {
  bestWave: number;
  bestScore: number;
  bestDevaId: DevaId;
}

export interface CodexProgress {
  unlockedDevaIds: DevaId[];
  unlockedVahanaIds: VahanaType[];
  seenAsuraNames: string[];
  asuraDefeats: Record<string, number>;
  discoveredBoonIds: string[];
}

export interface SaveProgress {
  currentLevel: number;
  highestUnlockedLevel: number;
  difficulty: DifficultyMode;
  boonIds: string[];
  telemetry: AttackTelemetry;
  totalSlain: number;
  completedGame: boolean;
  levelRecords: Record<number, LevelRecord>;
  endlessBest: Record<DifficultyMode, EndlessRecord | null>;
  codex: CodexProgress;
}

export interface TrialSummary {
  level: number;
  grade: TrialGrade;
  clearTimeSec: number;
  hpRemainingPct: number;
  damageTaken: number;
  adaptedHitsPct: number;
  slainCount: number;
  isNewBest: boolean;
}

export interface EndlessWaveSummary {
  waveCleared: number;
  nextWave: number;
  score: number;
  slainCount: number;
  realmShiftedTo?: string;
}

export interface EndlessRunResult {
  waveReached: number;
  score: number;
  totalSlain: number;
  devaId: DevaId;
  difficulty: DifficultyMode;
  isNewBestWave: boolean;
  isNewBestScore: boolean;
}

export interface CombatCallout {
  id: number;
  text: string;
  tone: 'normal' | 'weakness' | 'resisted' | 'heal' | 'boss';
  timestamp: number;
}

export interface ActiveBoonTag {
  id: string;
  name: string;
  category: 'weapon' | 'vahana' | 'blessing';
  accentColor: string;
}

export interface HudSnapshot {
  mode: GameMode;
  level: number;
  wave: number;
  score: number;
  realmLabel: string;
  devaName: string;
  devaTitle: string;
  weaponName: string;
  hp: number;
  maxHp: number;
  wardHp: number;
  energy: number;
  maxEnergy: number;
  cooldowns: {
    heavy: number;
    heavyMax: number;
    special: number;
    specialMax: number;
    chariot: number;
    chariotMax: number;
    vahanaStrike: number;
    vahanaStrikeMax: number;
    vahanaPower: number;
    vahanaPowerMax: number;
    dodge: number;
    dodgeMax: number;
  };
  mounted: boolean;
  vahanaActionActive: boolean;
  mountFuel: number;
  mountMaxFuel: number;
  mountSurging: boolean;
  enemiesRemaining: number;
  totalEnemies: number;
  boss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
    maxPhases: number;
    weakness: ElementType;
    resistance: ElementType;
  } | null;
  pointerLocked: boolean;
  callouts: CombatCallout[];
  introProgress: number;
  isSprinting: boolean;
  chariotActive: boolean;
  adaptationTitle: string | null;
  activeBoons: ActiveBoonTag[];
  damageFlash: number;
  contextLost: boolean;
}
