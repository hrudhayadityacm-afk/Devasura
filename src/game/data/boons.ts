import type {
  AsuraAdaptationState,
  AttackKind,
  AttackTelemetry,
  Boon,
  TrialGrade,
} from '../../types/game';

export const BOONS: Boon[] = [
  // Weapon upgrades (visibly upgrade weapon glow, runes, arcs)
  {
    id: 'wep_arc_storm',
    name: 'Vidyut Arc-Lattice',
    category: 'weapon',
    summary: '+22% Weapon Damage and chains crackling lightning sparks on light hit.',
    visualEffectDesc: 'Adds orbiting storm-blue energy rings and arc sparks around your weapon.',
    accentColor: '#38bdf8',
    statMods: {
      damageMult: 0.22,
      chainLightning: true,
    },
  },
  {
    id: 'wep_agni_edge',
    name: 'Seven-Flame Temper',
    category: 'weapon',
    summary: '+18% Weapon Damage and Heavy Attacks unleash an explosive ember ring.',
    visualEffectDesc: 'Ignites your weapon tip with a blazing saffron flame crown.',
    accentColor: '#f97316',
    statMods: {
      damageMult: 0.18,
      flameNovaOnHeavy: true,
    },
  },
  {
    id: 'wep_swift_astra',
    name: 'Vayu Velocity Astra',
    category: 'weapon',
    summary: '+25% Attack Speed and +12% Damage with widened slash ribbons.',
    visualEffectDesc: 'Wraps your weapon in a twin emerald-white wind vortex halo.',
    accentColor: '#34d399',
    statMods: {
      attackSpeedMult: 0.25,
      damageMult: 0.12,
    },
  },
  {
    id: 'wep_surya_pierce',
    name: 'Aditya Prism Edge',
    category: 'weapon',
    summary: 'Heavy Attacks launch three radiant solar darts and boost damage by 15%.',
    visualEffectDesc: 'Crowned by a rotating golden Surya prism crystal at the weapon hilt.',
    accentColor: '#fde047',
    statMods: {
      damageMult: 0.15,
      extraProjectile: true,
    },
  },
  {
    id: 'wep_rta_resonance',
    name: 'Rta Elemental Edge',
    category: 'weapon',
    summary: '+25% bonus Elemental Weakness damage and +20% Special Ability power.',
    visualEffectDesc: 'Inscribes shimmering turquoise harmonics along the blade shaft.',
    accentColor: '#2dd4bf',
    statMods: {
      weaknessBonusMult: 0.25,
      specialDamageMult: 0.2,
    },
  },
  {
    id: 'wep_trishula_cadence',
    name: 'Trishula Third Strike',
    category: 'weapon',
    summary: 'The third strike of your Light combo deals +55% bonus damage with a burst.',
    visualEffectDesc: 'Affixes a tri-pointed crimson-gold rune flare to the weapon crown.',
    accentColor: '#fb7185',
    statMods: {
      damageMult: 0.1,
      critFinisher: true,
    },
  },

  // Vahana & steerable mount abilities
  {
    id: 'vah_thunder_hoof',
    name: 'Celestial Stampede',
    category: 'vahana',
    summary: '+45% mounted trample and Vahana Power damage, plus a wider trample radius.',
    visualEffectDesc: 'Envelops your mount trample in radiant golden shock-rings.',
    accentColor: '#fbbf24',
    statMods: {
      chariotDamageMult: 0.45,
    },
  },
  {
    id: 'vah_swift_reins',
    name: 'Matali’s Reins',
    category: 'vahana',
    summary: '30% shorter mount and Vahana Power cooldowns, plus +3 Energy regen per second.',
    visualEffectDesc: 'Streams celestial dawn trails behind your vahana.',
    accentColor: '#22d3ee',
    statMods: {
      chariotCooldownMult: 0.7,
      energyRegenBonus: 3,
    },
  },
  {
    id: 'vah_prana_wake',
    name: 'Amrita Charge',
    category: 'vahana',
    summary: 'Mounted tramples and Special Abilities restore 8% of damage dealt as Health.',
    visualEffectDesc: 'Infuses weapon and mount aura with emerald healing motes.',
    accentColor: '#10b981',
    statMods: {
      lifestealPct: 0.08,
      chariotDamageMult: 0.2,
    },
  },
  {
    id: 'vah_endless_harness',
    name: 'Aruna’s Endless Harness',
    category: 'vahana',
    summary: '+2.5 seconds of steerable mount duration and +18% riding speed.',
    visualEffectDesc: 'Wreathes the mount yoke and wheels in sunlit amber rings.',
    accentColor: '#f59e0b',
    statMods: {
      mountDurationBonus: 2.5,
      mountSpeedMult: 0.18,
    },
  },
  {
    id: 'vah_tempest_wake',
    name: 'Airavata Storm Wake',
    category: 'vahana',
    summary: 'Surging while mounted leaves crackling spark bursts that damage pursuing foes.',
    visualEffectDesc: 'Trails luminous sapphire lightning crests behind the vahana.',
    accentColor: '#60a5fa',
    statMods: {
      mountSparkTrail: true,
      chariotDamageMult: 0.25,
    },
  },

  // Defensive blessings
  {
    id: 'def_dadhichi_bone',
    name: 'Dadhichi’s Steadfastness',
    category: 'blessing',
    summary: '+45 Max Health and 15% flat damage reduction against Asura blows.',
    visualEffectDesc: 'Projects subtle golden Dharma-ward runes around the god’s shoulders.',
    accentColor: '#eab308',
    statMods: {
      maxHpBonus: 45,
      damageReduction: 0.15,
    },
  },
  {
    id: 'def_maya_step',
    name: 'Indrajala Dodge',
    category: 'blessing',
    summary: 'Dodging emits a damaging wave and grants +4 Energy regeneration per second.',
    visualEffectDesc: 'Adds shimmering violet after-image bursts on dodge.',
    accentColor: '#a855f7',
    statMods: {
      dodgeShockwave: true,
      energyRegenBonus: 4,
    },
  },
  {
    id: 'def_sahasra_aegis',
    name: 'Swarga Aegis',
    category: 'blessing',
    summary: '+30 Max Health, 12% damage reduction, and +10% Weapon Damage.',
    visualEffectDesc: 'Illuminates the god’s crown and armor trim with celestial radiance.',
    accentColor: '#60a5fa',
    statMods: {
      maxHpBonus: 30,
      damageReduction: 0.12,
      damageMult: 0.1,
    },
  },
  {
    id: 'def_kavacha_mantra',
    name: 'Kavacha Solar Ward',
    category: 'blessing',
    summary: 'Casting your Special Ability grants a protective ward absorbing 45 damage.',
    visualEffectDesc: 'Surrounds your waist with a faceted golden shield halo.',
    accentColor: '#fcd34d',
    statMods: {
      shieldOnSpecial: 45,
      maxHpBonus: 20,
    },
  },
  {
    id: 'def_prana_evasion',
    name: 'Vayu-Slip Focus',
    category: 'blessing',
    summary: 'Dodging grants +14 Divine Energy and +8% flat damage reduction.',
    visualEffectDesc: 'Laces the god’s flowing scarf with crisp silver-jade shimmer.',
    accentColor: '#6ee7b7',
    statMods: {
      dodgeEnergyGain: 14,
      damageReduction: 0.08,
    },
  },
];

export function pickThreeEvolutionBoons(ownedIds: string[]): Boon[] {
  const available = BOONS.filter((b) => !ownedIds.includes(b.id));
  const pool = available.length >= 3 ? available : BOONS;

  const weapons = pool.filter((b) => b.category === 'weapon');
  const vahanas = pool.filter((b) => b.category === 'vahana');
  const blessings = pool.filter((b) => b.category === 'blessing');

  const picked: Boon[] = [];
  if (weapons.length > 0) {
    picked.push(weapons[Math.floor(Math.random() * weapons.length)]);
  }
  if (vahanas.length > 0) {
    picked.push(vahanas[Math.floor(Math.random() * vahanas.length)]);
  }
  if (blessings.length > 0) {
    picked.push(blessings[Math.floor(Math.random() * blessings.length)]);
  }

  while (picked.length < 3 && pool.length > picked.length) {
    const candidate = pool[Math.floor(Math.random() * pool.length)];
    if (!picked.some((p) => p.id === candidate.id)) {
      picked.push(candidate);
    }
  }
  return picked.slice(0, 3);
}

/**
 * Computes how the Asuras adapt to the player's combat habits for the next level.
 */
export function computeAsuraAdaptation(
  level: number,
  telemetry: AttackTelemetry
): AsuraAdaptationState {
  const entries: Array<[AttackKind, number]> = [
    ['light', telemetry.light],
    ['heavy', telemetry.heavy],
    ['special', telemetry.special],
    ['chariot', telemetry.chariot],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  const [topMove, topCount] = entries[0];

  const hpScale = 1 + (level - 1) * 0.045;
  const speedScale = 1 + (level - 1) * 0.02;

  if (level <= 1 || topCount < 2) {
    return {
      dominantPlayerMove: null,
      counterTraitTitle: 'Unblooded Vanguard',
      counterTraitDesc:
        'The Asura host has not yet studied your fighting style. Strike freely and watch their telegraphs.',
      resistedMoveBonus: 0,
      enemyHpMultiplier: hpScale,
      enemySpeedMultiplier: speedScale,
    };
  }

  switch (topMove) {
    case 'light':
      return {
        dominantPlayerMove: 'light',
        counterTraitTitle: 'Iron-Parry Stance (Counters Light Attacks)',
        counterTraitDesc:
          'Having suffered rapid combos, Asuras forged denser forearm plates (-22% Light damage) and guard faster. Mix Heavy attacks and specials to break them.',
        resistedMoveBonus: 0.22,
        enemyHpMultiplier: hpScale,
        enemySpeedMultiplier: speedScale,
      };
    case 'heavy':
      return {
        dominantPlayerMove: 'heavy',
        counterTraitTitle: 'Shadow-Evasion Step (Counters Heavy Attacks)',
        counterTraitDesc:
          'Fearing your crushing blows, Asuras hardened against slow swings (-22% Heavy damage) and sidestep backward when pressured. Catch them with your mount or Light combos.',
        resistedMoveBonus: 0.22,
        enemyHpMultiplier: hpScale,
        enemySpeedMultiplier: speedScale * 1.05,
      };
    case 'special':
      return {
        dominantPlayerMove: 'special',
        counterTraitTitle: 'Mantric Ward (Counters Special Abilities)',
        counterTraitDesc:
          'Asura sorcerers inscribed dark wards (-22% Special damage) and aggressively fire interrupting bolts when you channel divine power.',
        resistedMoveBonus: 0.22,
        enemyHpMultiplier: hpScale,
        enemySpeedMultiplier: speedScale,
      };
    case 'chariot':
      return {
        dominantPlayerMove: 'chariot',
        counterTraitTitle: 'Braced Pike Formation (Counters Mounted Trample)',
        counterTraitDesc:
          'Expecting celestial stampedes, Asuras brace against frontal rams (-22% Mount damage) and spread out to flank.',
        resistedMoveBonus: 0.22,
        enemyHpMultiplier: hpScale,
        enemySpeedMultiplier: speedScale,
      };
  }
}

const GRADE_RANK: Record<TrialGrade, number> = { C: 0, B: 1, A: 2, S: 3 };

export function isBetterGrade(a: TrialGrade, b: TrialGrade): boolean {
  return GRADE_RANK[a] > GRADE_RANK[b];
}

/**
 * Computes an S / A / B / C performance grade from clear time, remaining health,
 * and how cleanly the player avoided spamming the Asuras' adapted move.
 */
export function computeTrialGrade(params: {
  level: number;
  clearTimeSec: number;
  hpRemainingPct: number;
  adaptedHitsPct: number;
}): TrialGrade {
  const { level, clearTimeSec, hpRemainingPct, adaptedHitsPct } = params;
  // Target par times scale cleanly from ~32s (Level 1) to ~115s (Level 10 Vritra)
  const parTime = 26 + level * 7 + (level === 5 ? 14 : 0) + (level === 9 ? 22 : 0) + (level === 10 ? 32 : 0);

  let points = 0;
  // Time score (0..40)
  if (clearTimeSec <= parTime) points += 40;
  else if (clearTimeSec <= parTime * 1.35) points += 30;
  else if (clearTimeSec <= parTime * 1.8) points += 18;
  else points += 8;

  // Health score (0..40)
  if (hpRemainingPct >= 80) points += 40;
  else if (hpRemainingPct >= 55) points += 30;
  else if (hpRemainingPct >= 30) points += 18;
  else points += 8;

  // Variety / adaptation score (0..20)
  if (level <= 1 || adaptedHitsPct <= 0.35) points += 20;
  else if (adaptedHitsPct <= 0.55) points += 14;
  else if (adaptedHitsPct <= 0.75) points += 8;
  else points += 4;

  if (points >= 86) return 'S';
  if (points >= 68) return 'A';
  if (points >= 48) return 'B';
  return 'C';
}
