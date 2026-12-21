import * as THREE from 'three';
import type {
  AttackKind,
  CombatCallout,
  ElementType,
  LevelConfig,
} from '../../types/game';
import { clampToArena } from './Collision';
import { isBossRole, type EnemyEntity } from './EnemyAI';
import type { ObjectPool } from './ObjectPool';

export interface SpecialCastContext {
  config: LevelConfig;
  playerPos: THREE.Vector3;
  playerYaw: number;
  playerMaxHp: number;
  playerHealMult: number;
  arenaRadius: number;
  specialDmg: number;
  extraProj: boolean;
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
  healPlayer: (amount: number, label: string) => void;
  addEnergy: (amount: number) => void;
  addWard: (amount: number, label?: string) => void;
  addCallout: (text: string, tone: CombatCallout['tone']) => void;
  addShake: (trauma: number) => void;
  addHitstop: (duration: number) => void;
  playThunderclap: () => void;
  schedule: (delaySec: number, fn: () => void) => void;
}

const _origin = new THREE.Vector3();

function getLivingEnemies(enemies: EnemyEntity[]): EnemyEntity[] {
  return enemies.filter((e) => !e.dead && e.aiState !== 'dying');
}

/**
 * Executes the signature Special Ability (Q) for each of the 10 playable Devas.
 * All delayed effects run through `ctx.schedule` or `pool.spawnTimedDangerZone`
 * so they automatically respect pause and are wiped cleanly on level reset.
 */
export function castDevaSpecial(ctx: SpecialCastContext): void {
  const {
    config,
    playerPos,
    playerYaw,
    arenaRadius,
    specialDmg,
    extraProj,
    pool,
  } = ctx;

  const px = playerPos.x;
  const pz = playerPos.z;
  const fx = Math.sin(playerYaw);
  const fz = Math.cos(playerYaw);

  switch (config.devaId) {
    // 1. Marut — Tempest Volley: 4 (+1) arcing, homing storm-lightning bolts
    case 'marut': {
      const count = extraProj ? 5 : 4;
      pool.spawnShockwave(px, 0, pz, '#38bdf8', 4.6, 0.4);
      pool.spawnBurst(px, 1.35, pz, '#7dd3fc', 20, 7.5, 1.1);
      ctx.addShake(0.22);

      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) / 2) * 0.48;
        const ang = playerYaw + spread;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        pool.spawnProjectile({
          fromPlayer: true,
          x: px + bx * 1.1,
          y: 1.35,
          z: pz + bz * 1.1,
          vx: bx * 20,
          vy: 0,
          vz: bz * 20,
          damage: specialDmg * 0.56,
          colorHex: '#38bdf8',
          element: 'lightning',
          attackKind: 'special',
          breaksShield: true,
          radius: 0.85,
          life: 2.9,
          homing: true,
          turnRate: 6.4,
          scale: [0.55, 0.55, 1.45],
        });
      }
      ctx.addCallout('Tempest Volley', 'normal');
      break;
    }

    // 2. Ashvins — Amrita Dawn Pulse: 35% heal, projectile cleanse, golden blast + energy
    case 'ashvins': {
      const healAmt = Math.round(ctx.playerMaxHp * 0.35 * ctx.playerHealMult);
      ctx.healPlayer(healAmt, `+${healAmt} Amrita Heal`);
      ctx.addEnergy(12);

      const cleared = pool.clearEnemyProjectilesNear(px, pz, 11);
      if (cleared > 0) {
        ctx.addCallout(`Cleansed ${cleared} ${cleared === 1 ? 'Bolt' : 'Bolts'}`, 'heal');
      }

      pool.spawnShockwave(px, 0, pz, '#fde047', 7.8, 0.58);
      pool.spawnShockwave(px, 0, pz, '#10b981', 5.2, 0.45);
      pool.spawnBurst(px, 1.25, pz, '#34d399', 26, 7.2, 1.25);
      ctx.addShake(0.24);

      for (const e of getLivingEnemies(ctx.enemies)) {
        if (Math.hypot(e.pos.x - px, e.pos.z - pz) <= 7.5 + e.rig.radius) {
          ctx.damageEnemy(e, specialDmg * 0.9, 'healing', 'special', true, playerPos);
          ctx.applyKnockback(e, px, pz, 10.5);
        }
      }
      break;
    }

    // 3. Vayu — Prabhanjana Cyclone: traveling funnel that drags and slices enemies
    case 'vayu': {
      pool.spawnShockwave(px, 0, pz, '#34d399', 4.4, 0.4);
      pool.spawnBurst(px + fx * 1.4, 1.2, pz + fz * 1.4, '#a7f3d0', 18, 7, 1.1);
      ctx.addShake(0.2);

      pool.spawnFieldZone({
        kind: 'cyclone',
        x: px + fx * 1.8,
        z: pz + fz * 1.8,
        vx: fx * 10.5,
        vz: fz * 10.5,
        radius: 3.8,
        duration: 2.6,
        colorHex: '#34d399',
        damagePerTick: specialDmg * 0.28,
        tickInterval: 0.28,
        element: 'wind',
        pullStrength: -9.5,
      });
      ctx.addCallout('Prabhanjana Cyclone', 'normal');
      break;
    }

    // 4. Agni — Agni Inferno Ring: 3 staggered expanding fire rings + burning ember pool
    case 'agni': {
      const originX = px;
      const originZ = pz;
      const blastRing = (rad: number, mult: number) => {
        pool.spawnShockwave(originX, 0, originZ, '#f97316', rad, 0.48);
        pool.spawnBurst(originX, 0.9, originZ, '#fb923c', 18, 8.2, 1.2);
        ctx.addShake(0.22);
        _origin.set(originX, 0, originZ);
        for (const e of getLivingEnemies(ctx.enemies)) {
          const d = Math.hypot(e.pos.x - originX, e.pos.z - originZ);
          if (d <= rad + e.rig.radius) {
            ctx.damageEnemy(e, specialDmg * mult, 'fire', 'special', true, _origin);
          }
        }
      };

      blastRing(6.5, 0.78);
      ctx.schedule(0.35, () => blastRing(8.5, 0.44));
      ctx.schedule(0.7, () => blastRing(10.5, 0.38));

      pool.spawnFieldZone({
        kind: 'ember',
        x: originX,
        z: originZ,
        radius: 5.5,
        duration: 3.6,
        colorHex: '#f97316',
        damagePerTick: specialDmg * 0.14,
        tickInterval: 0.35,
        element: 'fire',
        pullStrength: 0,
      });
      ctx.addCallout('Agni Inferno Ring', 'normal');
      break;
    }

    // 5. Varuna — Tidal Binding Vortex: pulls enemies inward, slows, detonates in geyser
    case 'varuna': {
      const target = new THREE.Vector3(px + fx * 5.5, 0, pz + fz * 5.5);
      clampToArena(target, arenaRadius, 4.0);
      pool.spawnShockwave(target.x, 0, target.z, '#38bdf8', 6.2, 0.5);
      pool.spawnBurst(target.x, 1.0, target.z, '#7dd3fc', 22, 6.5, 1.2);
      ctx.addShake(0.2);

      pool.spawnFieldZone({
        kind: 'vortex',
        x: target.x,
        z: target.z,
        radius: 6.2,
        duration: 2.6,
        colorHex: '#0ea5e9',
        damagePerTick: specialDmg * 0.16,
        tickInterval: 0.3,
        element: 'water',
        pullStrength: 10.5,
        burstDamageOnEnd: specialDmg * 0.65,
      });
      ctx.addCallout('Tidal Binding Vortex', 'normal');
      break;
    }

    // 6. Yama — Dharma Judgment: targeted towering pillar with stagger & <40% execute
    case 'yama': {
      const living = getLivingEnemies(ctx.enemies);
      let chosen: EnemyEntity | null = null;
      let bestScore = Infinity;

      for (const e of living) {
        const dx = e.pos.x - px;
        const dz = e.pos.z - pz;
        const d = Math.hypot(dx, dz);
        if (d > 14.5) continue;
        const dot = d > 0.1 ? (dx * fx + dz * fz) / d : 1;
        const penalty = dot > 0.2 ? 0 : 8;
        if (d + penalty < bestScore) {
          bestScore = d + penalty;
          chosen = e;
        }
      }

      const target = chosen
        ? chosen.pos.clone()
        : new THREE.Vector3(px + fx * 6.0, 0, pz + fz * 6.0);
      clampToArena(target, arenaRadius, 2.8);
      const tx = target.x;
      const tz = target.z;
      const rad = 3.4;

      pool.spawnTimedDangerZone({
        x: tx,
        z: tz,
        radius: rad,
        duration: 0.28,
        colorHex: '#a855f7',
        doubleRing: true,
        onDetonate: () => {
          pool.spawnSkyPillar(tx, tz, rad * 0.9, '#a855f7', 0.65);
          pool.spawnShockwave(tx, 0, tz, '#c084fc', rad * 1.15, 0.5);
          pool.spawnBurst(tx, 1.5, tz, '#c084fc', 28, 9, 1.3);
          ctx.playThunderclap();
          ctx.addShake(0.42);
          ctx.addHitstop(0.042);

          _origin.set(tx, 0, tz);
          for (const e of getLivingEnemies(ctx.enemies)) {
            if (Math.hypot(e.pos.x - tx, e.pos.z - tz) <= rad + e.rig.radius) {
              const isExecute = e.hp / Math.max(1, e.maxHp) < 0.4;
              const dmg = specialDmg * (isExecute ? 1.6 : 1.0);
              if (isExecute) {
                ctx.addCallout('Dharma Execute!', 'weakness');
              }
              ctx.damageEnemy(e, dmg, 'death', 'special', true, _origin);
              ctx.staggerEnemy(e, isBossRole(e.role) ? 0.35 : 1.15);
            }
          }
        },
      });
      break;
    }

    // 7. Kubera — Nava-Nidhi Shatter: 6 radial seismic waves + shield break + 60 Ward
    case 'kubera': {
      ctx.addWard(60, '+60 Treasure Ward');
      pool.spawnShockwave(px, 0, pz, '#fbbf24', 6.8, 0.52);
      pool.spawnBurst(px, 1.2, pz, '#34d399', 26, 8.5, 1.25);
      ctx.addShake(0.32);

      for (const e of getLivingEnemies(ctx.enemies)) {
        if (Math.hypot(e.pos.x - px, e.pos.z - pz) <= 6.8 + e.rig.radius) {
          ctx.damageEnemy(e, specialDmg * 0.85, 'earth', 'special', true, playerPos);
          ctx.applyKnockback(e, px, pz, 9.5);
        }
      }

      const count = 6;
      for (let i = 0; i < count; i++) {
        const ang = playerYaw + (i / count) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        pool.spawnProjectile({
          fromPlayer: true,
          x: px + bx * 1.3,
          y: 0.75,
          z: pz + bz * 1.3,
          vx: bx * 19,
          vy: 0,
          vz: bz * 19,
          damage: specialDmg * 0.55,
          colorHex: i % 2 === 0 ? '#34d399' : '#fbbf24',
          element: 'earth',
          attackKind: 'special',
          breaksShield: true,
          pierce: true,
          radius: 0.95,
          life: 1.5,
          scale: [0.9, 0.45, 2.2],
        });
      }
      break;
    }

    // 8. Surya — Aditya Supernova: 12 (+2) piercing solar spears + inner stagger blast
    case 'surya': {
      pool.spawnShockwave(px, 0, pz, '#fde047', 6.2, 0.5);
      pool.spawnBurst(px, 1.4, pz, '#fef08a', 32, 9.5, 1.35);
      ctx.addShake(0.34);

      for (const e of getLivingEnemies(ctx.enemies)) {
        if (Math.hypot(e.pos.x - px, e.pos.z - pz) <= 5.5 + e.rig.radius) {
          ctx.damageEnemy(e, specialDmg * 0.72, 'solar', 'special', true, playerPos);
          ctx.staggerEnemy(e, isBossRole(e.role) ? 0.25 : 0.75);
        }
      }

      const count = extraProj ? 14 : 12;
      for (let i = 0; i < count; i++) {
        const ang = playerYaw + (i / count) * Math.PI * 2;
        const bx = Math.sin(ang);
        const bz = Math.cos(ang);
        pool.spawnProjectile({
          fromPlayer: true,
          x: px + bx * 1.2,
          y: 1.3,
          z: pz + bz * 1.2,
          vx: bx * 26,
          vy: 0,
          vz: bz * 26,
          damage: specialDmg * 0.58,
          colorHex: '#fde047',
          element: 'solar',
          attackKind: 'special',
          breaksShield: true,
          pierce: true,
          radius: 0.8,
          life: 1.6,
          scale: [0.45, 0.45, 2.4],
        });
      }
      ctx.addCallout('Aditya Supernova', 'normal');
      break;
    }

    // 9. Kartikeya — Shakti Vel Barrage: giant piercing Vel + 5 staggered rain strikes
    case 'kartikeya': {
      pool.spawnShockwave(px, 0, pz, '#fb7185', 4.8, 0.42);
      pool.spawnBurst(px + fx * 1.4, 1.35, pz + fz * 1.4, '#fda4af', 22, 8.5, 1.2);
      ctx.addShake(0.28);

      pool.spawnProjectile({
        fromPlayer: true,
        x: px + fx * 1.4,
        y: 1.3,
        z: pz + fz * 1.4,
        vx: fx * 25,
        vy: 0,
        vz: fz * 25,
        damage: specialDmg * 0.85,
        colorHex: '#fb7185',
        element: 'divine',
        attackKind: 'special',
        breaksShield: true,
        pierce: true,
        radius: 1.25,
        life: 1.4,
        scale: [0.85, 0.85, 3.0],
      });

      const lineOriginX = px;
      const lineOriginZ = pz;
      const lineFx = fx;
      const lineFz = fz;
      for (let i = 1; i <= 5; i++) {
        const dist = 3.2 * i;
        ctx.schedule(0.14 * i, () => {
          const target = new THREE.Vector3(
            lineOriginX + lineFx * dist,
            0,
            lineOriginZ + lineFz * dist
          );
          clampToArena(target, arenaRadius, 2.4);
          const tx = target.x;
          const tz = target.z;
          const rad = 2.9;
          pool.spawnTimedDangerZone({
            x: tx,
            z: tz,
            radius: rad,
            duration: 0.2,
            colorHex: '#fb7185',
            onDetonate: () => {
              pool.spawnSkyPillar(tx, tz, rad * 0.65, '#fb7185', 0.42);
              pool.spawnShockwave(tx, 0, tz, '#fda4af', rad, 0.36);
              pool.spawnBurst(tx, 1.0, tz, '#fda4af', 14, 7, 1.05);
              _origin.set(tx, 0, tz);
              for (const e of getLivingEnemies(ctx.enemies)) {
                if (Math.hypot(e.pos.x - tx, e.pos.z - tz) <= rad + e.rig.radius) {
                  ctx.damageEnemy(e, specialDmg * 0.42, 'divine', 'special', true, _origin);
                }
              }
            },
          });
        });
      }
      ctx.addCallout('Shakti Vel Barrage', 'normal');
      break;
    }

    // 10. Indra — Sahasraksha Thunderfall: 6 (+1) staggered enemy-tracking sky lightning pillars
    case 'indra': {
      pool.spawnShockwave(px, 0, pz, '#60a5fa', 6.5, 0.48);
      pool.spawnBurst(px, 1.6, pz, '#93c5fd', 26, 9, 1.3);
      ctx.addShake(0.32);

      const strikes = extraProj ? 7 : 6;
      const anchorX = px;
      const anchorZ = pz;
      const anchorFx = fx;
      const anchorFz = fz;

      for (let i = 0; i < strikes; i++) {
        ctx.schedule(0.18 * i, () => {
          const living = getLivingEnemies(ctx.enemies);
          let target: THREE.Vector3;
          if (living.length > 0) {
            const pick = living[i % living.length];
            target = pick.pos.clone();
          } else {
            const a = (i / strikes) * Math.PI * 2;
            target = new THREE.Vector3(
              anchorX + anchorFx * 5.5 + Math.cos(a) * 3.8,
              0,
              anchorZ + anchorFz * 5.5 + Math.sin(a) * 3.8
            );
          }
          clampToArena(target, arenaRadius, 2.5);
          const tx = target.x;
          const tz = target.z;
          const rad = 3.1;

          pool.spawnTimedDangerZone({
            x: tx,
            z: tz,
            radius: rad,
            duration: 0.38,
            colorHex: '#60a5fa',
            doubleRing: true,
            onDetonate: () => {
              pool.spawnSkyPillar(tx, tz, rad * 0.85, '#60a5fa', 0.58);
              pool.spawnShockwave(tx, 0, tz, '#93c5fd', rad * 1.1, 0.46);
              pool.spawnBurst(tx, 1.2, tz, '#bae6fd', 20, 8.5, 1.2);
              ctx.playThunderclap();
              ctx.addShake(0.3);
              _origin.set(tx, 0, tz);
              for (const e of getLivingEnemies(ctx.enemies)) {
                if (Math.hypot(e.pos.x - tx, e.pos.z - tz) <= rad + e.rig.radius) {
                  ctx.damageEnemy(e, specialDmg * 0.62, 'lightning', 'special', true, _origin);
                  ctx.staggerEnemy(e, isBossRole(e.role) ? 0.18 : 0.45);
                }
              }
            },
          });
        });
      }
      ctx.addCallout('Sahasraksha Thunderfall', 'normal');
      break;
    }
  }
}
