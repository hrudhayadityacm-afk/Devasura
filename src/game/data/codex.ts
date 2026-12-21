import type {
  AsuraRole,
  AsuraWaveMember,
  ElementType,
  LevelConfig,
} from '../../types/game';
import { LEVELS } from './levels';

export interface AsuraCodexEntry {
  name: string;
  role: AsuraRole;
  roleLabel: string;
  weakness: ElementType;
  resistance: ElementType;
  firstLevel: number;
  isCanonicalPair: boolean;
  lore: string;
}

const ROLE_LABELS: Record<AsuraRole, string> = {
  grunt: 'Skirmisher',
  caster: 'Arcane Caster',
  shield: 'Shield Bulwark',
  summoner: 'Ritual Summoner',
  captain: 'War Captain',
  miniboss: 'Mini-Boss',
  boss_tarakasura: 'Canonical Boss',
  boss_vritra: 'Canonical Final Boss',
};

const ROLE_DEFAULT_LORE: Record<AsuraRole, string> = {
  grunt: 'Front-line Asura warrior armed with a serrated bronze-obsidian blade. Closes distance quickly and telegraphs wide cleaves.',
  caster: 'Ranged mystic weaving bolts of dark maya. Retreats when cornered and fires piercing shadow orbs along straight lanes.',
  shield: 'Heavily armored vanguard bearing an iron-plated buckler. Deflects frontal light attacks until staggered by Heavy strikes, Specials, or mounted tramples.',
  summoner: 'Chanting ritualist that conjures Asura shades onto the sanctuary floor. Interrupt or eliminate quickly when its violet ritual circle appears.',
  captain: 'Commanding Asura champion who flanks aggressively and triggers expanding ground slams.',
  miniboss: 'A towering mythic sovereign guarding a pivotal tier of Swarga with a heavy shield and wide slam arcs.',
  boss_tarakasura: 'Conqueror of heaven blessed by Brahma to fall only to Shiva’s son Kartikeya. Unfurls blazing ash-wings in Phase 2 for sweeping barrages.',
  boss_vritra: 'The primordial cosmic serpent-dragon who dammed the heavenly rivers. Transitions across three escalating phases of tempest slams and tidal volleys.',
};

export const REALM_LABELS: Record<LevelConfig['arena']['themeKind'], string> = {
  storm_plateau: 'Storm Plateau',
  dawn_meadow: 'Dawn Meadow',
  wind_spire: 'Wind Spire',
  sacred_hearth: 'Sacred Hearth',
  cosmic_ocean: 'Cosmic Ocean',
  dharma_obsidian: 'Dharma Obsidian',
  alakapuri_gold: 'Alakapuri Gold',
  solar_skybridge: 'Solar Skybridge',
  krauncha_peak: 'Krauncha Peak',
  swarga_tempest: 'Swarga Tempest',
};

export function getAsuraCodexEntries(): AsuraCodexEntry[] {
  const seen = new Map<string, AsuraCodexEntry>();
  for (const lvl of LEVELS) {
    for (const member of lvl.enemies) {
      if (seen.has(member.name)) continue;
      seen.set(member.name, {
        name: member.name,
        role: member.role,
        roleLabel: ROLE_LABELS[member.role],
        weakness: member.weakness,
        resistance: member.resistance,
        firstLevel: lvl.level,
        isCanonicalPair: member.isCanonicalPair,
        lore:
          member.adaptationNote && member.adaptationNote.length > 22
            ? member.adaptationNote
            : ROLE_DEFAULT_LORE[member.role],
      });
    }
  }
  return Array.from(seen.values());
}

export const ASURA_CODEX: AsuraCodexEntry[] = getAsuraCodexEntries();

export interface GeneratedEndlessWave {
  wave: number;
  enemies: AsuraWaveMember[];
  bossName?: string;
  bossTitle?: string;
  realmLevelIndex: number; // 0..9
  realmLabel: string;
}

/**
 * Generates an escalating wave for Endless Mode (Swarga Gauntlet).
 * Every 3rd wave introduces a mini-boss or canonical boss and rotates the realm.
 */
export function generateEndlessWave(
  wave: number,
  playerElement: ElementType
): GeneratedEndlessWave {
  const scale = 1 + (wave - 1) * 0.14;
  const dmgScale = 1 + (wave - 1) * 0.08;
  const spdScale = Math.min(1.42, 1 + (wave - 1) * 0.025);

  const cycle = Math.floor((wave - 1) / 3);
  const realmLevelIndex = (cycle * 2 + (wave >= 3 ? 1 : 0)) % LEVELS.length;
  const realmLabel = REALM_LABELS[LEVELS[realmLevelIndex].arena.themeKind];

  const resistances: ElementType[] = [
    'fire',
    'water',
    'earth',
    'wind',
    'death',
    'lightning',
    'solar',
  ];
  const pickResist = (offset: number): ElementType => {
    const r = resistances[(wave + offset) % resistances.length];
    return r === playerElement ? resistances[(wave + offset + 1) % resistances.length] : r;
  };
  const pickWeak = (offset: number): ElementType =>
    (wave + offset) % 2 === 0 ? playerElement : resistances[(wave + offset + 3) % resistances.length];

  const enemies: AsuraWaveMember[] = [];
  let bossName: string | undefined;
  let bossTitle: string | undefined;

  const isBossWave = wave % 3 === 0;
  if (isBossWave) {
    const bossTier = Math.floor(wave / 3) % 3;
    if (bossTier === 1) {
      bossName = 'Jalandhara';
      bossTitle = `Wave ${wave} · Ocean-Born Challenger`;
      enemies.push({
        name: 'Jalandhara',
        role: 'miniboss',
        count: 1,
        baseHp: Math.round(360 * scale),
        baseDamage: Math.round(20 * dmgScale),
        speed: 4.9 * spdScale,
        weakness: playerElement,
        resistance: pickResist(1),
        isCanonicalPair: false,
      });
    } else if (bossTier === 2) {
      bossName = 'Tarakasura';
      bossTitle = `Wave ${wave} · Conqueror of Heaven`;
      enemies.push({
        name: 'Tarakasura',
        role: 'boss_tarakasura',
        count: 1,
        baseHp: Math.round(520 * scale),
        baseDamage: Math.round(24 * dmgScale),
        speed: 5.3 * spdScale,
        weakness: playerElement,
        resistance: pickResist(2),
        isCanonicalPair: false,
      });
    } else {
      bossName = 'Vritra';
      bossTitle = `Wave ${wave} · The Cosmic Serpent`;
      enemies.push({
        name: 'Vritra',
        role: 'boss_vritra',
        count: 1,
        baseHp: Math.round(700 * scale),
        baseDamage: Math.round(27 * dmgScale),
        speed: 5.6 * spdScale,
        weakness: playerElement,
        resistance: pickResist(3),
        isCanonicalPair: false,
      });
    }

    // Light escort on boss waves
    enemies.push({
      name: 'Asura Raider',
      role: 'grunt',
      count: Math.min(3, 1 + Math.floor(wave / 6)),
      baseHp: Math.round(72 * scale),
      baseDamage: Math.round(11 * dmgScale),
      speed: 4.5 * spdScale,
      weakness: pickWeak(0),
      resistance: pickResist(0),
      isCanonicalPair: false,
    });
  } else {
    const gruntCount = Math.min(5, 2 + Math.floor((wave + 1) / 2));
    enemies.push({
      name: wave % 2 === 1 ? 'Asura Scout' : 'Asura Skirmisher',
      role: 'grunt',
      count: gruntCount,
      baseHp: Math.round(62 * scale),
      baseDamage: Math.round(10 * dmgScale),
      speed: 4.4 * spdScale,
      weakness: pickWeak(0),
      resistance: pickResist(0),
      isCanonicalPair: false,
    });

    if (wave >= 2) {
      enemies.push({
        name: 'Maya Caster',
        role: 'caster',
        count: Math.min(3, 1 + Math.floor(wave / 4)),
        baseHp: Math.round(64 * scale),
        baseDamage: Math.round(12 * dmgScale),
        speed: 4.1 * spdScale,
        weakness: pickWeak(1),
        resistance: pickResist(1),
        isCanonicalPair: false,
      });
    }

    if (wave >= 4) {
      enemies.push({
        name: 'Iron-Bulwark Asura',
        role: 'shield',
        count: Math.min(3, 1 + Math.floor((wave - 4) / 5)),
        baseHp: Math.round(110 * scale),
        baseDamage: Math.round(14 * dmgScale),
        speed: 4.0 * spdScale,
        weakness: pickWeak(2),
        resistance: pickResist(2),
        isCanonicalPair: false,
      });
    }

    if (wave >= 5) {
      enemies.push({
        name: 'Kala Summoner',
        role: 'summoner',
        count: Math.min(2, 1 + Math.floor((wave - 5) / 6)),
        baseHp: Math.round(98 * scale),
        baseDamage: Math.round(14 * dmgScale),
        speed: 3.9 * spdScale,
        weakness: pickWeak(3),
        resistance: pickResist(3),
        isCanonicalPair: false,
      });
    }

    if (wave >= 7 && wave % 2 === 1) {
      enemies.push({
        name: 'Namuchi (Vanguard)',
        role: 'captain',
        count: 1,
        baseHp: Math.round(170 * scale),
        baseDamage: Math.round(18 * dmgScale),
        speed: 4.9 * spdScale,
        weakness: playerElement,
        resistance: pickResist(4),
        isCanonicalPair: false,
      });
    }
  }

  return {
    wave,
    enemies,
    bossName,
    bossTitle,
    realmLevelIndex,
    realmLabel,
  };
}
