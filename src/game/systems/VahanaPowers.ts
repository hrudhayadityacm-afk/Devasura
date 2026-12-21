import * as THREE from 'three';
import type {
  AttackKind,
  CombatCallout,
  ElementType,
  LevelConfig,
  VahanaType,
} from '../../types/game';
import { clampToArena, isWithinMeleeArc } from './Collision';
import { isBossRole, type EnemyEntity } from './EnemyAI';
import type { ObjectPool } from './ObjectPool';

export interface VahanaPowerInfo {
  name: string;
  shortName: string;
  desc: string;
  strikeName: string;
  strikeShortName: string;
  strikeDesc: string;
  strikeCooldownSec: number;
  assistDesc: string;
  cooldownSec: number;
  accentColor: string;
}

export const VAHANA_POWERS: Record<VahanaType, VahanaPowerInfo> = {
  deer_chariot: {
    name: 'Prishati Gale Dash',
    shortName: 'Gale Dash',
    desc: 'Streaks forward through enemies along your aim line, dealing lightning damage, knocking foes back, and dropping a storm shockwave.',
    strikeName: 'Antler Arc',
    strikeShortName: 'Antler Arc',
    strikeDesc: 'Lunges forward and fires 3 piercing lightning antler-bolts in a tight spread.',
    strikeCooldownSec: 2.6,
    assistDesc: 'Fires crackling twin storm darts at nearby Asuras while flanking you.',
    cooldownSec: 7.5,
    accentColor: '#38bdf8',
  },
  golden_tri_chariot: {
    name: 'Madhuvidya Dawnburst',
    shortName: 'Dawnburst',
    desc: 'Radiates a 6.8m golden dawn blast that damages and pushes back Asuras, cleanses bolts within 8.5m, restores 16% health, and grants +18 Energy.',
    strikeName: 'Dawn-Hoof Burst',
    strikeShortName: 'Dawn Burst',
    strikeDesc: 'Emits a radiant 4.8m shockwave and launches 2 homing golden dawn-lances.',
    strikeCooldownSec: 2.8,
    assistDesc: 'Launches homing dawn darts at nearby foes while gently restoring health and energy.',
    cooldownSec: 8.5,
    accentColor: '#34d399',
  },
  wind_deer: {
    name: 'Marut-Leap Slash',
    shortName: 'Leap Slash',
    desc: 'Vaults toward the nearest foe, launching 3 piercing wind-crescent blades and granting +28% movement speed for 3.2 seconds.',
    strikeName: 'Gale Gore',
    strikeShortName: 'Gale Gore',
    strikeDesc: 'Darts toward the nearest foe to slash in a wide wind arc and fire a razor crescent.',
    strikeCooldownSec: 2.4,
    assistDesc: 'Sends swift piercing emerald wind blades toward nearby enemies.',
    cooldownSec: 7.0,
    accentColor: '#6ee7b7',
  },
  ram: {
    name: 'Mesha Battering Blaze',
    shortName: 'Blaze Ram',
    desc: 'Charges the nearest foe horn-first in a fiery blast, breaking frontal shields, staggering, and igniting a burning ember patch.',
    strikeName: 'Ember Horn',
    strikeShortName: 'Ember Horn',
    strikeDesc: 'Gores horn-first to break shields, knock back, stagger, and scatter 3 scorching sparks.',
    strikeCooldownSec: 3.0,
    assistDesc: 'Hurls scorching ember bolts at close Asuras.',
    cooldownSec: 8.0,
    accentColor: '#f97316',
  },
  makara: {
    name: 'Makara Riptide Surge',
    shortName: 'Riptide',
    desc: 'Unleashes a wide crashing tidal wave ahead that damages, pushes back, and slows Asuras for 3 seconds.',
    strikeName: 'Tidal Bite',
    strikeShortName: 'Tidal Bite',
    strikeDesc: 'Snaps forward in a 5.4m shield-breaking water cone that slows foes and blasts a hydro jet.',
    strikeCooldownSec: 2.8,
    assistDesc: 'Launches slowing hydro orbs that burst on approaching foes.',
    cooldownSec: 8.0,
    accentColor: '#0ea5e9',
  },
  buffalo: {
    name: 'Mahisha Earthshaker',
    shortName: 'Earthshaker',
    desc: 'Stomps with a 6.4m violet tremor, breaking frontal shields and heavily staggering all nearby Asuras.',
    strikeName: 'Yama Horn-Toss',
    strikeShortName: 'Horn-Toss',
    strikeDesc: 'Gores forward with a 5.0m amethyst shockwave that shatters shields and staggers foes.',
    strikeCooldownSec: 3.2,
    assistDesc: 'Sends a staggering shock-pulse or shadow shard when Asuras draw near.',
    cooldownSec: 8.5,
    accentColor: '#a855f7',
  },
  vimana: {
    name: 'Pushpaka Aegis Volley',
    shortName: 'Aegis Volley',
    desc: 'Grants +40 absorption Ward and fires 4 homing emerald-gold treasure shards at nearby enemies.',
    strikeName: 'Lotus Barrage',
    strikeShortName: 'Lotus Bolt',
    strikeDesc: 'Fires a rapid 5-bolt volley of homing emerald-gold lotus shards from the hovering hull.',
    strikeCooldownSec: 2.8,
    assistDesc: 'Looses homing golden darts from above your flank.',
    cooldownSec: 8.5,
    accentColor: '#fbbf24',
  },
  seven_horse_chariot: {
    name: 'Sapta-Ashva Flare',
    shortName: 'Solar Flare',
    desc: 'Rears in a blinding 6.2m solar flash that staggers nearby foes and blasts a 5-ray forward fan of golden bolts.',
    strikeName: 'Sun-Lance Volley',
    strikeShortName: 'Sun-Lance',
    strikeDesc: 'Blasts a 4-spear fan of piercing solar lances straight ahead from the seven steeds.',
    strikeCooldownSec: 2.8,
    assistDesc: 'Fires focused golden solar lances at nearby Asuras.',
    cooldownSec: 8.0,
    accentColor: '#fde047',
  },
  peacock: {
    name: 'Paravani Feather Storm',
    shortName: 'Feather Storm',
    desc: 'Fans its jewel-eyed plumes to launch 7 fast homing darts that break frontal shields and shred enemy clusters.',
    strikeName: 'Talon Dive',
    strikeShortName: 'Talon Dive',
    strikeDesc: 'Swoops forward in a 4.6m claw-rake slash and scatters 4 homing jewel-plume darts.',
    strikeCooldownSec: 2.5,
    assistDesc: 'Sends paired homing plume darts at nearby foes.',
    cooldownSec: 7.5,
    accentColor: '#fb7185',
  },
  airavata_and_chariot: {
    name: 'Airavata Monsoon Roar',
    shortName: 'Monsoon Roar',
    desc: 'Trumpets in a 6.5m shield-breaking shockwave and calls down 3 targeted sapphire thunderbolts onto nearby Asuras.',
    strikeName: 'Tusk Cleave',
    strikeShortName: 'Tusk Cleave',
    strikeDesc: 'Slams four tusks in a 5.6m shield-breaking cone and calls a lightning bolt onto the nearest foe.',
    strikeCooldownSec: 3.2,
    assistDesc: 'Calls down crackling lightning strikes onto nearby foes.',
    cooldownSec: 9.0,
    accentColor: '#60a5fa',
  },
};

export interface VahanaDashCommand {
  targetX: number;
  targetZ: number;
  duration: number;
  rearing?: boolean;
  pitch?: number;
  mountSurge?: number;
}

export interface VahanaPowerContext {
  config: LevelConfig;
  origin: THREE.Vector3;
  aimYaw: number;
  playerPos: THREE.Vector3;
  playerMaxHp: number;
  playerHealMult: number;
  arenaRadius: number;
  powerDmg: number;
  mounted: boolean;
  enemies: EnemyEntity[];
  pool: ObjectPool;
  damageEnemy: (
    enemy: EnemyEntity,
    rawDmg: number,
    element: ElementType,
    attackKind: AttackKind,
    breaksShield: boolean,
    sourcePos?: THREE.Vector3
  ) => void;
  applyKnockback: (enemy: EnemyEntity, fromX: number, fromZ: number, force: number) => void;
  staggerEnemy: (enemy: EnemyEntity, duration: number) => void;
  healPlayer: (amount: number, label?: string) => void;
  addEnergy: (amount: number) => void;
  addWard: (amount: number, label?: string) => void;
  grantHaste: (duration: number) => void;
  addCallout: (text: string, tone: CombatCallout['tone']) => void;
  addShake: (trauma: number) => void;
  playThunderclap: () => void;
  schedule: (delaySec: number, fn: () => void) => void;
}

const _origin = new THREE.Vector3();

function getLiving(enemies: EnemyEntity[]): EnemyEntity[] {
  return enemies.filter((e) => !e.dead && e.aiState !== 'dying');
}

function findNearest(
  enemies: EnemyEntity[],
  x: number,
  z: number,
  maxDist = Infinity
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestSq = maxDist * maxDist;
  for (const e of enemies) {
    if (e.dead || e.aiState === 'dying') continue;
    const dx = e.pos.x - x;
    const dz = e.pos.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = e;
    }
  }
  return best;
}

/**
 * Triggers the active Vahana Power (F) for the current Deva's vehicle.
 * Works both while the vahana fights beside you on foot and while mounted.
 */
export function castVahanaPower(ctx: VahanaPowerContext): VahanaDashCommand | null {
  const { config, origin, aimYaw, arenaRadius, powerDmg, pool } = ctx;
  const ox = origin.x;
  const oz = origin.z;
  const living = getLiving(ctx.enemies);
  const nearest = findNearest(living, ox, oz, 15.5);
  const targetYaw = nearest ? Math.atan2(nearest.pos.x - ox, nearest.pos.z - oz) : aimYaw;
  const fx = Math.sin(targetYaw);
  const fz = Math.cos(targetYaw);
  const info = VAHANA_POWERS[config.vahanaType];

  ctx.addCallout(info.name, 'normal');

  switch (config.vahanaType) {
    case 'deer_chariot': {
      const end = new THREE.Vector3(ox + Math.sin(aimYaw) * 9.5, 0, oz + Math.cos(aimYaw) * 9.5);
      clampToArena(end, arenaRadius, 2.2);
      const afx = Math.sin(aimYaw);
      const afz = Math.cos(aimYaw);
      pool.spawnShockwave(ox, 0, oz, '#38bdf8', 4.2, 0.38);
      pool.spawnBurst(ox, 1.0, oz, '#7dd3fc', 18, 7.5, 1.1);
      ctx.addShake(0.24);

      // Damage along the dash line
      _origin.set(ox, 0, oz);
      const lineLen = Math.hypot(end.x - ox, end.z - oz);
      for (const e of living) {
        const dx = e.pos.x - ox;
        const dz = e.pos.z - oz;
        const proj = Math.max(0, Math.min(lineLen, dx * afx + dz * afz));
        const perpX = ox + afx * proj - e.pos.x;
        const perpZ = oz + afz * proj - e.pos.z;
        if (Math.hypot(perpX, perpZ) <= 2.6 + e.rig.radius) {
          ctx.damageEnemy(e, powerDmg * 1.15, 'lightning', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 10.5);
        }
      }
      ctx.schedule(0.24, () => {
        pool.spawnShockwave(end.x, 0, end.z, '#38bdf8', 4.8, 0.42);
        pool.spawnBurst(end.x, 1.0, end.z, '#bae6fd', 14, 6.5, 1.0);
      });
      return { targetX: end.x, targetZ: end.z, duration: 0.38, pitch: 0.14, mountSurge: 0.38 };
    }

    case 'golden_tri_chariot': {
      const healAmt = Math.round(ctx.playerMaxHp * 0.16 * ctx.playerHealMult);
      ctx.healPlayer(healAmt, `+${healAmt} Dawn Mend`);
      ctx.addEnergy(18);
      const cleared = pool.clearEnemyProjectilesNear(ctx.playerPos.x, ctx.playerPos.z, 8.5);
      if (cleared > 0) {
        ctx.addCallout(`Cleansed ${cleared} ${cleared === 1 ? 'Bolt' : 'Bolts'}`, 'heal');
      }
      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (Math.hypot(e.pos.x - ox, e.pos.z - oz) <= 6.8 + e.rig.radius) {
          ctx.damageEnemy(e, powerDmg * 0.85, 'healing', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 9.0);
        }
      }
      pool.spawnShockwave(ox, 0, oz, '#fde047', 6.8, 0.5);
      pool.spawnShockwave(ctx.playerPos.x, 0, ctx.playerPos.z, '#34d399', 5.5, 0.45);
      pool.spawnBurst(ox, 1.2, oz, '#6ee7b7', 22, 6.5, 1.15);
      ctx.addShake(0.22);
      return { targetX: ox, targetZ: oz, duration: 0.45, rearing: true, pitch: -0.26 };
    }

    case 'wind_deer': {
      ctx.grantHaste(3.2);
      const dest = nearest
        ? nearest.pos.clone().addScaledVector(new THREE.Vector3(-fx, 0, -fz), 2.1)
        : new THREE.Vector3(ox + fx * 6.0, 0, oz + fz * 6.0);
      clampToArena(dest, arenaRadius, 2.2);
      pool.spawnShockwave(ox, 0, oz, '#34d399', 3.8, 0.36);
      pool.spawnBurst(dest.x, 1.1, dest.z, '#6ee7b7', 16, 7.5, 1.05);
      ctx.addShake(0.18);

      for (let i = -1; i <= 1; i++) {
        const a = targetYaw + i * 0.24;
        pool.spawnProjectile({
          fromPlayer: true,
          x: dest.x + Math.sin(a) * 0.9,
          y: 1.2,
          z: dest.z + Math.cos(a) * 0.9,
          vx: Math.sin(a) * 24,
          vy: 0,
          vz: Math.cos(a) * 24,
          damage: powerDmg * 0.62,
          colorHex: '#34d399',
          element: 'wind',
          attackKind: 'chariot',
          breaksShield: false,
          pierce: true,
          radius: 0.85,
          life: 1.4,
          scale: [0.95, 0.35, 1.85],
        });
      }
      return { targetX: dest.x, targetZ: dest.z, duration: 0.34, rearing: true, pitch: -0.22, mountSurge: 0.3 };
    }

    case 'ram': {
      const impact = nearest
        ? nearest.pos.clone()
        : new THREE.Vector3(ox + fx * 6.5, 0, oz + fz * 6.5);
      clampToArena(impact, arenaRadius, 2.2);
      const ix = impact.x;
      const iz = impact.z;

      pool.spawnBurst(ox, 0.9, oz, '#f97316', 14, 6, 1.0);
      ctx.schedule(0.22, () => {
        pool.spawnShockwave(ix, 0, iz, '#f97316', 4.8, 0.45);
        pool.spawnBurst(ix, 1.1, iz, '#fb923c', 24, 8.5, 1.2);
        ctx.addShake(0.32);
        _origin.set(ix, 0, iz);
        for (const e of getLiving(ctx.enemies)) {
          if (Math.hypot(e.pos.x - ix, e.pos.z - iz) <= 4.6 + e.rig.radius) {
            ctx.damageEnemy(e, powerDmg * 1.1, 'fire', 'chariot', true, _origin);
            ctx.applyKnockback(e, ix, iz, 9.5);
            ctx.staggerEnemy(e, 0.75);
          }
        }
        pool.spawnFieldZone({
          kind: 'ember',
          x: ix,
          z: iz,
          radius: 3.6,
          duration: 2.6,
          colorHex: '#f97316',
          damagePerTick: powerDmg * 0.2,
          tickInterval: 0.35,
          element: 'fire',
        });
      });
      return { targetX: ix, targetZ: iz, duration: 0.36, pitch: 0.24, mountSurge: 0.34 };
    }

    case 'makara': {
      const range = 7.5;
      pool.spawnShockwave(ox + fx * 2.2, 0, oz + fz * 2.2, '#0ea5e9', 5.8, 0.48);
      pool.spawnBurst(ox + fx * 1.6, 1.0, oz + fz * 1.6, '#7dd3fc', 22, 8, 1.15);
      ctx.addShake(0.24);

      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (isWithinMeleeArc(_origin, targetYaw, e.pos, range, Math.PI * 0.46, e.rig.radius)) {
          ctx.damageEnemy(e, powerDmg * 0.92, 'water', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 11.5);
          e.slowTimer = Math.max(e.slowTimer, 3.0);
        }
      }
      for (let i = -1; i <= 1; i++) {
        const a = targetYaw + i * 0.3;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.4,
          y: 1.0,
          z: oz + Math.cos(a) * 1.4,
          vx: Math.sin(a) * 18,
          vy: 0,
          vz: Math.cos(a) * 18,
          damage: powerDmg * 0.45,
          colorHex: '#38bdf8',
          element: 'water',
          attackKind: 'chariot',
          breaksShield: false,
          pierce: true,
          radius: 0.9,
          life: 1.2,
          scale: [1.1, 0.4, 1.5],
        });
      }
      const lunge = new THREE.Vector3(ox + fx * 2.6, 0, oz + fz * 2.6);
      clampToArena(lunge, arenaRadius, 2.2);
      return { targetX: lunge.x, targetZ: lunge.z, duration: 0.38, pitch: 0.16, mountSurge: 0.28 };
    }

    case 'buffalo': {
      const stompX = ox;
      const stompZ = oz;
      const rad = 6.4;
      pool.spawnShockwave(stompX, 0, stompZ, '#a855f7', rad, 0.52);
      pool.spawnBurst(stompX, 0.8, stompZ, '#c084fc', 26, 8.5, 1.25);
      ctx.playThunderclap();
      ctx.addShake(0.38);

      _origin.set(stompX, 0, stompZ);
      for (const e of living) {
        if (Math.hypot(e.pos.x - stompX, e.pos.z - stompZ) <= rad + e.rig.radius) {
          ctx.damageEnemy(e, powerDmg * 1.05, 'death', 'chariot', true, _origin);
          ctx.staggerEnemy(e, isBossRole(e.role) ? 0.5 : 1.35);
          ctx.applyKnockback(e, stompX, stompZ, 7.5);
        }
      }
      return { targetX: stompX, targetZ: stompZ, duration: 0.46, rearing: true, pitch: -0.3 };
    }

    case 'vimana': {
      ctx.addWard(40, '+40 Aegis Ward');
      pool.spawnShockwave(ox, 0, oz, '#fbbf24', 5.0, 0.45);
      pool.spawnBurst(ox, 1.4, oz, '#34d399', 20, 6.8, 1.1);
      for (let i = 0; i < 4; i++) {
        const a = targetYaw + (i - 1.5) * 0.46;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.2,
          y: 1.65,
          z: oz + Math.cos(a) * 1.2,
          vx: Math.sin(a) * 20,
          vy: 0,
          vz: Math.cos(a) * 20,
          damage: powerDmg * 0.52,
          colorHex: i % 2 === 0 ? '#fbbf24' : '#34d399',
          element: 'earth',
          attackKind: 'chariot',
          breaksShield: false,
          homing: true,
          turnRate: 6.2,
          radius: 0.78,
          life: 2.5,
          scale: [0.5, 0.5, 1.4],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.44, rearing: true, pitch: -0.18 };
    }

    case 'seven_horse_chariot': {
      const rad = 6.2;
      pool.spawnShockwave(ox, 0, oz, '#fde047', rad, 0.5);
      pool.spawnBurst(ox, 1.4, oz, '#fef08a', 26, 9, 1.25);
      ctx.addShake(0.3);

      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (Math.hypot(e.pos.x - ox, e.pos.z - oz) <= rad + e.rig.radius) {
          ctx.damageEnemy(e, powerDmg * 0.78, 'solar', 'chariot', true, _origin);
          ctx.staggerEnemy(e, 0.7);
        }
      }
      for (let i = -2; i <= 2; i++) {
        const a = targetYaw + i * 0.22;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.4,
          y: 1.35,
          z: oz + Math.cos(a) * 1.4,
          vx: Math.sin(a) * 24,
          vy: 0,
          vz: Math.cos(a) * 24,
          damage: powerDmg * 0.46,
          colorHex: '#fde047',
          element: 'solar',
          attackKind: 'chariot',
          breaksShield: false,
          pierce: true,
          radius: 0.75,
          life: 1.5,
          scale: [0.42, 0.42, 2.0],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.46, rearing: true, pitch: -0.28 };
    }

    case 'peacock': {
      pool.spawnShockwave(ox, 0, oz, '#fb7185', 4.6, 0.4);
      pool.spawnBurst(ox, 1.4, oz, '#2dd4bf', 22, 8, 1.15);
      ctx.addShake(0.2);

      for (let i = 0; i < 7; i++) {
        const a = targetYaw + (i - 3) * 0.28;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.1,
          y: 1.45,
          z: oz + Math.cos(a) * 1.1,
          vx: Math.sin(a) * 22,
          vy: 0,
          vz: Math.cos(a) * 22,
          damage: powerDmg * 0.4,
          colorHex: i % 2 === 0 ? '#fb7185' : '#2dd4bf',
          element: 'divine',
          attackKind: 'chariot',
          breaksShield: true,
          homing: true,
          turnRate: 5.8,
          radius: 0.72,
          life: 2.3,
          scale: [0.38, 0.38, 1.75],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.42, rearing: true, pitch: -0.24 };
    }

    case 'airavata_and_chariot': {
      const rad = 6.5;
      pool.spawnShockwave(ox, 0, oz, '#60a5fa', rad, 0.52);
      pool.spawnBurst(ox, 1.5, oz, '#bae6fd', 28, 9, 1.3);
      ctx.playThunderclap();
      ctx.addShake(0.4);

      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (Math.hypot(e.pos.x - ox, e.pos.z - oz) <= rad + e.rig.radius) {
          ctx.damageEnemy(e, powerDmg * 0.75, 'lightning', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 10);
        }
      }

      for (let i = 0; i < 3; i++) {
        ctx.schedule(0.18 * i, () => {
          const curLiving = getLiving(ctx.enemies);
          let target: THREE.Vector3;
          if (curLiving.length > 0) {
            target = curLiving[i % curLiving.length].pos.clone();
          } else {
            const a = (i / 3) * Math.PI * 2;
            target = new THREE.Vector3(ox + Math.cos(a) * 5, 0, oz + Math.sin(a) * 5);
          }
          clampToArena(target, arenaRadius, 2.4);
          const tx = target.x;
          const tz = target.z;
          pool.spawnTimedDangerZone({
            x: tx,
            z: tz,
            radius: 2.8,
            duration: 0.34,
            colorHex: '#60a5fa',
            onDetonate: () => {
              pool.spawnSkyPillar(tx, tz, 2.4, '#60a5fa', 0.5);
              pool.spawnShockwave(tx, 0, tz, '#93c5fd', 3.0, 0.4);
              pool.spawnBurst(tx, 1.1, tz, '#bae6fd', 14, 7.5, 1.1);
              ctx.playThunderclap();
              _origin.set(tx, 0, tz);
              for (const e of getLiving(ctx.enemies)) {
                if (Math.hypot(e.pos.x - tx, e.pos.z - tz) <= 2.9 + e.rig.radius) {
                  ctx.damageEnemy(e, powerDmg * 0.62, 'lightning', 'chariot', true, _origin);
                }
              }
            },
          });
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.48, rearing: true, pitch: -0.32 };
    }
  }
}

/**
 * Triggers the fast on-demand Vahana Strike attack (R) for the current Deva's vehicle.
 * Works both on foot (the companion lunges/strikes) and while mounted (fires forward with surge/rear).
 */
export function castVahanaStrike(ctx: VahanaPowerContext): VahanaDashCommand | null {
  const { config, origin, aimYaw, arenaRadius, powerDmg, pool } = ctx;
  const ox = origin.x;
  const oz = origin.z;
  const living = getLiving(ctx.enemies);
  const nearest = findNearest(living, ox, oz, ctx.mounted ? 11.5 : 15.5);
  const targetYaw = ctx.mounted
    ? aimYaw
    : nearest
    ? Math.atan2(nearest.pos.x - ox, nearest.pos.z - oz)
    : aimYaw;
  const fx = Math.sin(targetYaw);
  const fz = Math.cos(targetYaw);
  const strikeDmg = powerDmg * 0.74;
  const info = VAHANA_POWERS[config.vahanaType];

  ctx.addCallout(info.strikeName, 'normal');

  switch (config.vahanaType) {
    case 'deer_chariot': {
      pool.spawnBurst(ox + fx * 1.4, 1.1, oz + fz * 1.4, '#38bdf8', 14, 7.0, 1.0);
      ctx.addShake(0.16);
      for (let i = -1; i <= 1; i++) {
        const a = targetYaw + i * 0.14;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.5,
          y: 1.25,
          z: oz + Math.cos(a) * 1.5,
          vx: Math.sin(a) * 26,
          vy: 0,
          vz: Math.cos(a) * 26,
          damage: strikeDmg * 0.62,
          colorHex: i === 0 ? '#bae6fd' : '#38bdf8',
          element: 'lightning',
          attackKind: 'chariot',
          pierce: true,
          radius: 0.72,
          life: 1.35,
          scale: [0.36, 0.36, 1.9],
        });
      }
      const lunge = new THREE.Vector3(ox + fx * 2.8, 0, oz + fz * 2.8);
      clampToArena(lunge, arenaRadius, 2.2);
      return { targetX: lunge.x, targetZ: lunge.z, duration: 0.28, pitch: 0.16, mountSurge: 0.22 };
    }

    case 'golden_tri_chariot': {
      pool.spawnShockwave(ox, 0, oz, '#fde047', 4.8, 0.38);
      pool.spawnBurst(ox, 1.2, oz, '#6ee7b7', 16, 6.5, 1.0);
      ctx.addShake(0.18);
      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (Math.hypot(e.pos.x - ox, e.pos.z - oz) <= 4.8 + e.rig.radius) {
          ctx.damageEnemy(e, strikeDmg * 0.75, 'healing', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 6.5);
        }
      }
      for (const s of [-0.26, 0.26]) {
        const a = targetYaw + s;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.4,
          y: 1.35,
          z: oz + Math.cos(a) * 1.4,
          vx: Math.sin(a) * 22,
          vy: 0,
          vz: Math.cos(a) * 22,
          damage: strikeDmg * 0.62,
          colorHex: '#fde047',
          element: 'healing',
          attackKind: 'chariot',
          homing: true,
          turnRate: 5.5,
          radius: 0.7,
          life: 2.0,
          scale: [0.42, 0.42, 1.6],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.3, rearing: true, pitch: -0.2 };
    }

    case 'wind_deer': {
      const dest =
        !ctx.mounted && nearest
          ? nearest.pos.clone().addScaledVector(new THREE.Vector3(-fx, 0, -fz), 2.2)
          : new THREE.Vector3(ox + fx * 3.8, 0, oz + fz * 3.8);
      clampToArena(dest, arenaRadius, 2.2);
      const hitX = ctx.mounted ? ox : dest.x;
      const hitZ = ctx.mounted ? oz : dest.z;
      pool.spawnShockwave(hitX + fx * 1.2, 0, hitZ + fz * 1.2, '#34d399', 4.4, 0.34);
      pool.spawnBurst(hitX + fx * 1.2, 1.1, hitZ + fz * 1.2, '#6ee7b7', 14, 7.5, 1.0);
      ctx.addShake(0.16);
      _origin.set(hitX, 0, hitZ);
      for (const e of living) {
        if (isWithinMeleeArc(_origin, targetYaw, e.pos, 4.8, Math.PI * 0.56, e.rig.radius)) {
          ctx.damageEnemy(e, strikeDmg * 0.9, 'wind', 'chariot', false, _origin);
          ctx.applyKnockback(e, hitX, hitZ, 7.0);
        }
      }
      pool.spawnProjectile({
        fromPlayer: true,
        x: hitX + fx * 1.3,
        y: 1.2,
        z: hitZ + fz * 1.3,
        vx: fx * 25,
        vy: 0,
        vz: fz * 25,
        damage: strikeDmg * 0.65,
        colorHex: '#6ee7b7',
        element: 'wind',
        attackKind: 'chariot',
        pierce: true,
        radius: 0.95,
        life: 1.25,
        scale: [1.3, 0.32, 1.6],
      });
      return { targetX: dest.x, targetZ: dest.z, duration: 0.26, pitch: 0.18, mountSurge: 0.24 };
    }

    case 'ram': {
      const dest =
        !ctx.mounted && nearest
          ? nearest.pos.clone().addScaledVector(new THREE.Vector3(-fx, 0, -fz), 1.6)
          : new THREE.Vector3(ox + fx * 3.6, 0, oz + fz * 3.6);
      clampToArena(dest, arenaRadius, 2.2);
      const hitX = ctx.mounted ? ox + fx * 1.6 : dest.x;
      const hitZ = ctx.mounted ? oz + fz * 1.6 : dest.z;
      pool.spawnBurst(ox, 0.9, oz, '#f97316', 12, 6, 1.0);
      ctx.schedule(0.14, () => {
        pool.spawnShockwave(hitX, 0, hitZ, '#f97316', 4.2, 0.36);
        pool.spawnBurst(hitX, 1.1, hitZ, '#fb923c', 18, 8.0, 1.1);
        ctx.addShake(0.24);
        _origin.set(hitX, 0, hitZ);
        for (const e of getLiving(ctx.enemies)) {
          if (Math.hypot(e.pos.x - hitX, e.pos.z - hitZ) <= 4.0 + e.rig.radius) {
            ctx.damageEnemy(e, strikeDmg * 1.08, 'fire', 'chariot', true, _origin);
            ctx.applyKnockback(e, hitX, hitZ, 9.0);
            ctx.staggerEnemy(e, 0.55);
          }
        }
        for (let i = -1; i <= 1; i++) {
          const a = targetYaw + i * 0.34;
          pool.spawnProjectile({
            fromPlayer: true,
            x: hitX + Math.sin(a) * 0.7,
            y: 1.0,
            z: hitZ + Math.cos(a) * 0.7,
            vx: Math.sin(a) * 16,
            vy: 0,
            vz: Math.cos(a) * 16,
            damage: strikeDmg * 0.35,
            colorHex: '#fb923c',
            element: 'fire',
            attackKind: 'chariot',
            radius: 0.6,
            life: 0.75,
            scale: [0.55, 0.55, 0.95],
          });
        }
      });
      return { targetX: dest.x, targetZ: dest.z, duration: 0.28, pitch: 0.26, mountSurge: 0.26 };
    }

    case 'makara': {
      pool.spawnShockwave(ox + fx * 1.8, 0, oz + fz * 1.8, '#0ea5e9', 4.6, 0.38);
      pool.spawnBurst(ox + fx * 1.5, 1.0, oz + fz * 1.5, '#7dd3fc', 18, 7.2, 1.05);
      ctx.addShake(0.2);
      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (isWithinMeleeArc(_origin, targetYaw, e.pos, 5.4, Math.PI * 0.52, e.rig.radius)) {
          ctx.damageEnemy(e, strikeDmg * 0.96, 'water', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 7.5);
          e.slowTimer = Math.max(e.slowTimer, 2.5);
        }
      }
      pool.spawnProjectile({
        fromPlayer: true,
        x: ox + fx * 1.6,
        y: 1.05,
        z: oz + fz * 1.6,
        vx: fx * 22,
        vy: 0,
        vz: fz * 22,
        damage: strikeDmg * 0.55,
        colorHex: '#38bdf8',
        element: 'water',
        attackKind: 'chariot',
        pierce: true,
        radius: 0.9,
        life: 1.15,
        scale: [0.95, 0.48, 1.85],
      });
      const lunge = new THREE.Vector3(ox + fx * 2.2, 0, oz + fz * 2.2);
      clampToArena(lunge, arenaRadius, 2.2);
      return { targetX: lunge.x, targetZ: lunge.z, duration: 0.28, pitch: 0.18, mountSurge: 0.2 };
    }

    case 'buffalo': {
      const ix = ox + fx * 1.8;
      const iz = oz + fz * 1.8;
      pool.spawnShockwave(ix, 0, iz, '#a855f7', 5.0, 0.42);
      pool.spawnBurst(ix, 0.9, iz, '#c084fc', 20, 7.8, 1.15);
      ctx.addShake(0.28);
      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (Math.hypot(e.pos.x - ix, e.pos.z - iz) <= 4.8 + e.rig.radius) {
          ctx.damageEnemy(e, strikeDmg * 1.12, 'death', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 10.0);
          ctx.staggerEnemy(e, isBossRole(e.role) ? 0.4 : 0.95);
        }
      }
      const lunge = new THREE.Vector3(ox + fx * 2.4, 0, oz + fz * 2.4);
      clampToArena(lunge, arenaRadius, 2.2);
      return { targetX: lunge.x, targetZ: lunge.z, duration: 0.32, pitch: 0.24, mountSurge: 0.22 };
    }

    case 'vimana': {
      pool.spawnShockwave(ox, 0, oz, '#10b981', 3.8, 0.34);
      pool.spawnBurst(ox, 1.5, oz, '#fde68a', 14, 6.2, 1.0);
      for (let i = 0; i < 5; i++) {
        ctx.schedule(i * 0.055, () => {
          const curOrigin = ctx.mounted ? ctx.playerPos : origin;
          const a = targetYaw + (i - 2) * 0.26;
          pool.spawnProjectile({
            fromPlayer: true,
            x: curOrigin.x + Math.sin(a) * 1.2,
            y: 1.65,
            z: curOrigin.z + Math.cos(a) * 1.2,
            vx: Math.sin(a) * 23,
            vy: 0,
            vz: Math.cos(a) * 23,
            damage: strikeDmg * 0.4,
            colorHex: i % 2 === 0 ? '#fbbf24' : '#34d399',
            element: 'earth',
            attackKind: 'chariot',
            homing: true,
            turnRate: 6.4,
            radius: 0.7,
            life: 2.2,
            scale: [0.44, 0.44, 1.45],
          });
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.32, rearing: true, pitch: -0.14 };
    }

    case 'seven_horse_chariot': {
      pool.spawnShockwave(ox + fx * 1.6, 0, oz + fz * 1.6, '#fde047', 4.4, 0.36);
      pool.spawnBurst(ox + fx * 1.8, 1.3, oz + fz * 1.8, '#fef08a', 18, 7.8, 1.1);
      ctx.addShake(0.2);
      for (let i = 0; i < 4; i++) {
        const a = targetYaw + (i - 1.5) * 0.16;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.8,
          y: 1.35,
          z: oz + Math.cos(a) * 1.8,
          vx: Math.sin(a) * 27,
          vy: 0,
          vz: Math.cos(a) * 27,
          damage: strikeDmg * 0.56,
          colorHex: i % 2 === 0 ? '#fef08a' : '#f59e0b',
          element: 'solar',
          attackKind: 'chariot',
          pierce: true,
          radius: 0.72,
          life: 1.45,
          scale: [0.38, 0.38, 2.2],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.3, rearing: true, pitch: -0.22 };
    }

    case 'peacock': {
      const dest =
        !ctx.mounted && nearest
          ? nearest.pos.clone().addScaledVector(new THREE.Vector3(-fx, 0, -fz), 2.0)
          : new THREE.Vector3(ox + fx * 3.4, 0, oz + fz * 3.4);
      clampToArena(dest, arenaRadius, 2.2);
      const hitX = ctx.mounted ? ox : dest.x;
      const hitZ = ctx.mounted ? oz : dest.z;
      pool.spawnShockwave(hitX + fx * 1.2, 0, hitZ + fz * 1.2, '#fb7185', 4.4, 0.34);
      pool.spawnBurst(hitX + fx * 1.0, 1.3, hitZ + fz * 1.0, '#2dd4bf', 16, 7.6, 1.05);
      ctx.addShake(0.18);
      _origin.set(hitX, 0, hitZ);
      for (const e of living) {
        if (isWithinMeleeArc(_origin, targetYaw, e.pos, 4.6, Math.PI * 0.56, e.rig.radius)) {
          ctx.damageEnemy(e, strikeDmg * 0.72, 'divine', 'chariot', true, _origin);
        }
      }
      for (let i = 0; i < 4; i++) {
        const a = targetYaw + (i - 1.5) * 0.3;
        pool.spawnProjectile({
          fromPlayer: true,
          x: hitX + Math.sin(a) * 1.0,
          y: 1.4,
          z: hitZ + Math.cos(a) * 1.0,
          vx: Math.sin(a) * 23,
          vy: 0,
          vz: Math.cos(a) * 23,
          damage: strikeDmg * 0.38,
          colorHex: i % 2 === 0 ? '#2dd4bf' : '#fb7185',
          element: 'divine',
          attackKind: 'chariot',
          homing: true,
          turnRate: 6.0,
          radius: 0.65,
          life: 2.0,
          scale: [0.34, 0.34, 1.65],
        });
      }
      return { targetX: dest.x, targetZ: dest.z, duration: 0.28, rearing: true, pitch: -0.18, mountSurge: 0.22 };
    }

    case 'airavata_and_chariot': {
      pool.spawnShockwave(ox + fx * 2.0, 0, oz + fz * 2.0, '#60a5fa', 5.6, 0.42);
      pool.spawnBurst(ox + fx * 2.2, 1.3, oz + fz * 2.2, '#bae6fd', 22, 8.2, 1.15);
      ctx.playThunderclap();
      ctx.addShake(0.3);
      _origin.set(ox, 0, oz);
      for (const e of living) {
        if (isWithinMeleeArc(_origin, targetYaw, e.pos, 5.8, Math.PI * 0.56, e.rig.radius)) {
          ctx.damageEnemy(e, strikeDmg * 0.92, 'lightning', 'chariot', true, _origin);
          ctx.applyKnockback(e, ox, oz, 10.5);
          ctx.staggerEnemy(e, 0.45);
        }
      }
      // Paired lightning bolt from Uchchaihshravas's flank onto the nearest living foe
      const boltTarget = nearest
        ? nearest.pos.clone()
        : new THREE.Vector3(ox + fx * 7.0, 0, oz + fz * 7.0);
      clampToArena(boltTarget, arenaRadius, 2.2);
      pool.spawnSkyPillar(boltTarget.x, boltTarget.z, 2.0, '#60a5fa', 0.42);
      pool.spawnShockwave(boltTarget.x, 0, boltTarget.z, '#93c5fd', 2.8, 0.34);
      _origin.set(boltTarget.x, 0, boltTarget.z);
      for (const e of living) {
        if (Math.hypot(e.pos.x - boltTarget.x, e.pos.z - boltTarget.z) <= 2.7 + e.rig.radius) {
          ctx.damageEnemy(e, strikeDmg * 0.62, 'lightning', 'chariot', true, _origin);
        }
      }
      return { targetX: ox, targetZ: oz, duration: 0.36, rearing: true, pitch: -0.28 };
    }
  }
}

/**
 * Triggers a brisk coordinated mount attack follow-up when the player lands a
 * Heavy strike or 3-hit Light combo finisher while riding the vahana.
 */
export function castMountedFollowup(ctx: VahanaPowerContext): void {
  const { config, origin, aimYaw, pool, powerDmg } = ctx;
  const fx = Math.sin(aimYaw);
  const fz = Math.cos(aimYaw);
  const info = VAHANA_POWERS[config.vahanaType];
  const dmg = powerDmg * 0.42;

  pool.spawnBurst(origin.x + fx * 1.9, 1.35, origin.z + fz * 1.9, info.accentColor, 10, 6.0, 0.95);

  if (config.vahanaType === 'buffalo' || config.vahanaType === 'ram') {
    pool.spawnShockwave(origin.x + fx * 1.8, 0, origin.z + fz * 1.8, info.accentColor, 3.8, 0.3);
    _origin.set(origin.x, 0, origin.z);
    for (const e of getLiving(ctx.enemies)) {
      if (Math.hypot(e.pos.x - (origin.x + fx * 1.8), e.pos.z - (origin.z + fz * 1.8)) <= 3.6 + e.rig.radius) {
        ctx.damageEnemy(e, dmg * 1.15, config.element, 'chariot', true, _origin);
      }
    }
    return;
  }

  for (const s of [-0.14, 0.14]) {
    const a = aimYaw + s;
    pool.spawnProjectile({
      fromPlayer: true,
      x: origin.x + Math.sin(a) * 1.9,
      y: 1.45,
      z: origin.z + Math.cos(a) * 1.9,
      vx: Math.sin(a) * 24,
      vy: 0,
      vz: Math.cos(a) * 24,
      damage: dmg * 0.68,
      colorHex: info.accentColor,
      element: config.element,
      attackKind: 'chariot',
      homing: config.vahanaType === 'vimana' || config.vahanaType === 'peacock',
      turnRate: 4.8,
      radius: 0.66,
      life: 1.6,
      scale: [0.4, 0.4, 1.5],
    });
  }
}

/**
 * Triggers an autonomous companion attack every few seconds while the
 * vahana fights alongside the Deva on foot.
 */
export function castVahanaAssist(ctx: VahanaPowerContext): VahanaDashCommand | null {
  const { config, origin, pool, powerDmg, arenaRadius } = ctx;
  const ox = origin.x;
  const oz = origin.z;
  const assistDmg = powerDmg * 0.48;
  const target = findNearest(ctx.enemies, ox, oz, 15.5);

  // Ashvins' Golden Chariot gently mends and fires twin dawn darts when enemies are present
  if (config.vahanaType === 'golden_tri_chariot') {
    const hasEnemies = getLiving(ctx.enemies).length > 0;
    if (!hasEnemies) return null;
    ctx.healPlayer(Math.max(4, Math.round(ctx.playerMaxHp * 0.03)));
    ctx.addEnergy(5);
    pool.spawnBurst(ox, 1.1, oz, '#6ee7b7', 8, 4.2, 0.85);
    pool.spawnBurst(ctx.playerPos.x, 1.1, ctx.playerPos.z, '#fde047', 6, 3.8, 0.75);
    if (target) {
      const yaw = Math.atan2(target.pos.x - ox, target.pos.z - oz);
      for (const s of [-0.16, 0.16]) {
        const a = yaw + s;
        pool.spawnProjectile({
          fromPlayer: true,
          x: ox + Math.sin(a) * 1.1,
          y: 1.25,
          z: oz + Math.cos(a) * 1.1,
          vx: Math.sin(a) * 20,
          vy: 0,
          vz: Math.cos(a) * 20,
          damage: assistDmg * 0.55,
          colorHex: '#fde047',
          element: 'healing',
          attackKind: 'chariot',
          homing: true,
          turnRate: 4.5,
          radius: 0.62,
          life: 1.8,
          scale: [0.36, 0.36, 1.35],
        });
      }
      return { targetX: ox, targetZ: oz, duration: 0.22, rearing: true, pitch: -0.14 };
    }
    return null;
  }

  if (!target) return null;
  const yaw = Math.atan2(target.pos.x - ox, target.pos.z - oz);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const dist = Math.hypot(target.pos.x - ox, target.pos.z - oz);
  const info = VAHANA_POWERS[config.vahanaType];

  if (config.vahanaType === 'buffalo' && dist <= 6.2) {
    pool.spawnShockwave(ox, 0, oz, '#a855f7', 4.8, 0.36);
    _origin.set(ox, 0, oz);
    for (const e of getLiving(ctx.enemies)) {
      if (Math.hypot(e.pos.x - ox, e.pos.z - oz) <= 4.8 + e.rig.radius) {
        ctx.damageEnemy(e, assistDmg, 'death', 'chariot', false, _origin);
        ctx.staggerEnemy(e, 0.3);
      }
    }
    return { targetX: ox, targetZ: oz, duration: 0.28, rearing: true, pitch: -0.22 };
  }

  if (config.vahanaType === 'ram' && dist <= 6.5) {
    const lunge = new THREE.Vector3(
      ox + fx * Math.min(2.6, Math.max(0.4, dist - 1.5)),
      0,
      oz + fz * Math.min(2.6, Math.max(0.4, dist - 1.5))
    );
    clampToArena(lunge, arenaRadius, 2.0);
    pool.spawnShockwave(target.pos.x, 0, target.pos.z, '#f97316', 3.0, 0.32);
    pool.spawnBurst(target.pos.x, 1.0, target.pos.z, '#fb923c', 12, 6, 0.95);
    _origin.set(ox, 0, oz);
    ctx.damageEnemy(target, assistDmg * 1.1, 'fire', 'chariot', true, _origin);
    ctx.applyKnockback(target, ox, oz, 6.0);
    return { targetX: lunge.x, targetZ: lunge.z, duration: 0.24, pitch: 0.22 };
  }

  if (config.vahanaType === 'airavata_and_chariot' && dist <= 13.5) {
    const tx = target.pos.x;
    const tz = target.pos.z;
    pool.spawnSkyPillar(tx, tz, 1.65, '#60a5fa', 0.36);
    pool.spawnBurst(tx, 1.0, tz, '#bae6fd', 12, 6.2, 0.95);
    _origin.set(tx, 0, tz);
    ctx.damageEnemy(target, assistDmg * 1.2, 'lightning', 'chariot', false, _origin);
    return { targetX: ox, targetZ: oz, duration: 0.26, rearing: true, pitch: -0.2 };
  }

  if (config.vahanaType === 'peacock') {
    for (const s of [-0.18, 0.18]) {
      const a = yaw + s;
      pool.spawnProjectile({
        fromPlayer: true,
        x: ox + Math.sin(a) * 1.0,
        y: 1.35,
        z: oz + Math.cos(a) * 1.0,
        vx: Math.sin(a) * 21,
        vy: 0,
        vz: Math.cos(a) * 21,
        damage: assistDmg * 0.68,
        colorHex: '#2dd4bf',
        element: 'divine',
        attackKind: 'chariot',
        homing: true,
        turnRate: 4.8,
        radius: 0.65,
        life: 1.8,
        scale: [0.35, 0.35, 1.4],
      });
    }
    pool.spawnBurst(ox, 1.3, oz, '#fb7185', 8, 4.5, 0.85);
    return { targetX: ox, targetZ: oz, duration: 0.22, rearing: true, pitch: -0.14 };
  }

  if (config.vahanaType === 'makara' && dist <= 12.5) {
    const tx = target.pos.x;
    const tz = target.pos.z;
    pool.spawnShockwave(tx, 0, tz, '#0ea5e9', 3.0, 0.36);
    pool.spawnBurst(tx, 0.9, tz, '#7dd3fc', 12, 5.8, 0.95);
    _origin.set(tx, 0, tz);
    ctx.damageEnemy(target, assistDmg * 1.05, 'water', 'chariot', false, _origin);
    target.slowTimer = Math.max(target.slowTimer, 2.2);
    return { targetX: ox, targetZ: oz, duration: 0.22, pitch: 0.14 };
  }

  if (config.vahanaType === 'deer_chariot') {
    for (const s of [-0.1, 0.1]) {
      const a = yaw + s;
      pool.spawnProjectile({
        fromPlayer: true,
        x: ox + Math.sin(a) * 1.2,
        y: 1.25,
        z: oz + Math.cos(a) * 1.2,
        vx: Math.sin(a) * 22,
        vy: 0,
        vz: Math.cos(a) * 22,
        damage: assistDmg * 0.62,
        colorHex: '#38bdf8',
        element: 'lightning',
        attackKind: 'chariot',
        radius: 0.64,
        life: 1.8,
        scale: [0.36, 0.36, 1.45],
      });
    }
    pool.spawnBurst(ox + fx * 1.0, 1.2, oz + fz * 1.0, '#7dd3fc', 8, 5, 0.85);
    return { targetX: ox, targetZ: oz, duration: 0.22, pitch: 0.14 };
  }

  // Standard companion elemental bolt (piercing for Wind Deer, homing for Vimana)
  pool.spawnProjectile({
    fromPlayer: true,
    x: ox + fx * 1.1,
    y: 1.25,
    z: oz + fz * 1.1,
    vx: fx * 21.5,
    vy: 0,
    vz: fz * 21.5,
    damage: assistDmg,
    colorHex: info.accentColor,
    element: config.element,
    attackKind: 'chariot',
    pierce: config.vahanaType === 'wind_deer',
    homing: config.vahanaType === 'vimana',
    turnRate: 5.2,
    radius: 0.7,
    life: 1.9,
    scale: config.vahanaType === 'wind_deer' ? [1.0, 0.34, 1.5] : [0.46, 0.46, 1.45],
  });
  pool.spawnBurst(ox + fx * 0.9, 1.2, oz + fz * 0.9, info.accentColor, 8, 5.0, 0.85);
  return { targetX: ox, targetZ: oz, duration: 0.22, rearing: config.vahanaType === 'vimana', pitch: -0.12 };
}
