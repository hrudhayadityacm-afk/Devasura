import * as THREE from 'three';
import type {
  AsuraAdaptationState,
  AsuraRole,
  ElementType,
  EnemyAIState,
} from '../../types/game';
import {
  animateAsuraDying,
  animateAsuraRig,
  type AsuraRig,
} from '../models/AsuraFactory';
import { clampToArena, isWithinMeleeArc } from './Collision';
import type { ObjectPool } from './ObjectPool';

export interface EnemyEntity {
  id: number;
  name: string;
  role: AsuraRole;
  rig: AsuraRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  knockbackVel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  weakness: ElementType;
  resistance: ElementType;
  aiState: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  specialCooldown: number;
  attackDuration: number;
  specialDuration: number;
  attackDidHit: boolean;
  hitFlashTimer: number;
  shieldBrokenTimer: number;
  staggerTimer: number;
  slowTimer: number;
  dyingTimer: number;
  dyingDuration: number;
  dangerZoneId: number;
  phase: number;
  maxPhases: number;
  flankSign: number;
  dead: boolean;
  bossTitle?: string;
}

const _dir = new THREE.Vector3();

function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function isBossRole(role: AsuraRole): boolean {
  return (
    role === 'boss_vritra' ||
    role === 'boss_tarakasura' ||
    role === 'miniboss'
  );
}

/**
 * Updates enemy AI state machines (idle, chase, attack, retreat, special, dying),
 * including ground-projected AoE danger zones, stagger, knockback, slow,
 * Asura adaptation tactics, and multi-phase boss behaviors.
 * Returns `true` when a dying enemy's dissolve animation has completed and its
 * mesh should be removed and disposed.
 */
export function updateEnemyAI(
  enemy: EnemyEntity,
  allEnemies: EnemyEntity[],
  playerPos: THREE.Vector3,
  playerStanceAttacking: boolean,
  adaptation: AsuraAdaptationState,
  arenaRadius: number,
  dt: number,
  time: number,
  pool: ObjectPool,
  onHitPlayer: (dmg: number, unblockable?: boolean) => void,
  onBossPhaseChange: (enemy: EnemyEntity, newPhase: number) => void,
  onSummonMinion: (nearPos: THREE.Vector3) => void,
  onBossStrikeSound?: () => void
): boolean {
  // Handle staged dying & golden-crimson ash dissolve animation
  if (enemy.aiState === 'dying') {
    enemy.dyingTimer += dt;
    const progress = Math.min(1, enemy.dyingTimer / Math.max(0.1, enemy.dyingDuration));
    animateAsuraDying(enemy.rig, progress);

    // Rising ash embers during dissolve
    if (progress < 0.85 && Math.random() < (isBossRole(enemy.role) ? 0.85 : 0.42)) {
      const spread = enemy.rig.radius * 0.85;
      pool.spawnBurst(
        enemy.pos.x + (Math.random() - 0.5) * spread * 2,
        0.5 + Math.random() * enemy.rig.height * 0.55,
        enemy.pos.z + (Math.random() - 0.5) * spread * 2,
        Math.random() < 0.5 ? '#fbbf24' : '#fb7185',
        isBossRole(enemy.role) ? 4 : 2,
        2.6,
        0.95,
        -4.2
      );
    }

    return enemy.dyingTimer >= enemy.dyingDuration;
  }

  if (enemy.dead) return true;

  // Hit flash decay
  if (enemy.hitFlashTimer > 0) {
    enemy.hitFlashTimer -= dt;
    const flash = enemy.hitFlashTimer > 0 ? 0.55 : 0;
    for (const m of enemy.rig.hitFlashMaterials) {
      m.emissive.setRGB(flash, flash * 0.25, flash * 0.1);
    }
  }

  // Shield break recovery & visual feedback
  if (enemy.shieldBrokenTimer > 0) {
    enemy.shieldBrokenTimer = Math.max(0, enemy.shieldBrokenTimer - dt);
    if (enemy.rig.shieldMesh) {
      enemy.rig.shieldMesh.visible = enemy.shieldBrokenTimer <= 0;
    }
    if (enemy.rig.shieldEmblemMat) {
      enemy.rig.shieldEmblemMat.emissiveIntensity =
        enemy.shieldBrokenTimer <= 0 ? 1.6 : 0.1;
    }
  }

  // Decay slow & stagger timers
  if (enemy.slowTimer > 0) {
    enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
  }
  const slowMult = enemy.slowTimer > 0 ? 0.5 : 1.0;

  // Apply decaying knockback velocity
  if (enemy.knockbackVel.lengthSq() > 0.01) {
    enemy.pos.addScaledVector(enemy.knockbackVel, dt);
    const damp = Math.exp(-8.5 * dt);
    enemy.knockbackVel.multiplyScalar(damp);
  } else {
    enemy.knockbackVel.set(0, 0, 0);
  }

  // Multi-phase Boss transitions (Tarakasura 2 phases, Vritra 3 phases)
  if (enemy.maxPhases > 1) {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    const targetPhase =
      enemy.maxPhases === 3
        ? hpRatio <= 0.35
          ? 3
          : hpRatio <= 0.7
          ? 2
          : 1
        : hpRatio <= 0.5
        ? 2
        : 1;
    if (targetPhase > enemy.phase) {
      enemy.phase = targetPhase;
      enemy.speed *= 1.12;
      enemy.damage *= 1.1;
      if (enemy.rig.wingsGroup) enemy.rig.wingsGroup.visible = true;
      if (enemy.rig.phase3Ring && targetPhase >= 3) {
        enemy.rig.phase3Ring.visible = true;
      }
      // Cancel any old telegraph during phase burst
      if (enemy.dangerZoneId > 0) {
        pool.releaseDangerZone(enemy.dangerZoneId);
        enemy.dangerZoneId = -1;
      }
      enemy.aiState = 'chase';
      enemy.specialCooldown = Math.min(enemy.specialCooldown, 1.4);
      pool.spawnShockwave(enemy.pos.x, 0, enemy.pos.z, '#ef4444', 10.5, 0.75);
      pool.spawnBurst(enemy.pos.x, 1.6, enemy.pos.z, '#f43f5e', 30, 9.5, 1.45);
      onBossPhaseChange(enemy, targetPhase);
    }
  }

  enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
  enemy.specialCooldown = Math.max(0, enemy.specialCooldown - dt);

  // Stagger pauses actions (and cancels non-boss attacks)
  if (enemy.staggerTimer > 0) {
    enemy.staggerTimer = Math.max(0, enemy.staggerTimer - dt);
    if (!isBossRole(enemy.role) && (enemy.aiState === 'attack' || enemy.aiState === 'special')) {
      if (enemy.dangerZoneId > 0) {
        pool.releaseDangerZone(enemy.dangerZoneId);
        enemy.dangerZoneId = -1;
      }
      enemy.aiState = 'chase';
    }
    clampToArena(enemy.pos, arenaRadius, enemy.rig.radius + 0.6);
    enemy.rig.root.position.copy(enemy.pos);
    enemy.rig.root.rotation.y = enemy.yaw;
    animateAsuraRig(enemy.rig, time, false, 0, true, false);
    return false;
  }

  _dir.subVectors(playerPos, enemy.pos);
  _dir.y = 0;
  const dist = _dir.length();
  if (dist > 0.001) _dir.divideScalar(dist);

  const desiredYaw = Math.atan2(_dir.x, _dir.z);
  const meleeReach =
    enemy.role === 'boss_vritra'
      ? 4.2
      : enemy.role === 'boss_tarakasura'
      ? 3.35
      : enemy.role === 'miniboss'
      ? 2.85
      : 2.3;
  const meleeConeRadius = meleeReach + 0.55;
  const meleeHalfAngle = Math.PI * 0.42;

  const isRanged = enemy.role === 'caster' || enemy.role === 'summoner';
  const preferredDist = isRanged ? 13.5 : meleeReach * 0.85;
  const effectiveSpeed = enemy.speed * slowMult;

  // State transitions
  switch (enemy.aiState) {
    case 'idle': {
      enemy.stateTimer -= dt;
      if (enemy.stateTimer <= 0 || dist < 24) {
        enemy.aiState = 'chase';
      }
      break;
    }

    case 'chase': {
      enemy.yaw += shortestAngleDiff(desiredYaw, enemy.yaw) * Math.min(1, dt * 8);

      // Adaptive counter-AI: retreat briefly if player winds up Heavy & Asuras learned Shadow-Evasion
      if (
        adaptation.dominantPlayerMove === 'heavy' &&
        playerStanceAttacking &&
        dist < 4.5 &&
        enemy.attackCooldown <= 0.4 &&
        Math.random() < 0.055
      ) {
        enemy.aiState = 'retreat';
        enemy.stateTimer = 0.55;
        break;
      }

      // Special abilities (summoners / captains / minibosses / bosses)
      if (enemy.specialCooldown <= 0) {
        if (enemy.role === 'summoner') {
          const livingCount = allEnemies.filter(
            (e) => !e.dead && e.aiState !== 'dying'
          ).length;
          if (livingCount < 9) {
            enemy.aiState = 'special';
            enemy.specialDuration = 1.25;
            enemy.stateTimer = enemy.specialDuration;
            enemy.attackDidHit = false;
            enemy.dangerZoneId = pool.acquireDangerZone({
              x: enemy.pos.x,
              z: enemy.pos.z,
              radius: 3.4,
              colorHex: '#a855f7',
              ownerEnemyId: enemy.id,
            });
            break;
          }
        }
        if (
          (enemy.role === 'boss_tarakasura' ||
            enemy.role === 'boss_vritra' ||
            enemy.role === 'miniboss' ||
            enemy.role === 'captain') &&
          dist < 14.5
        ) {
          enemy.aiState = 'special';
          enemy.specialDuration =
            enemy.role === 'boss_vritra'
              ? 1.4
              : enemy.role === 'boss_tarakasura'
              ? 1.25
              : 1.15;
          enemy.stateTimer = enemy.specialDuration;
          enemy.attackDidHit = false;

          const slamRadius =
            enemy.role === 'boss_vritra'
              ? 8.5
              : enemy.role === 'boss_tarakasura'
              ? 6.8
              : 5.0;
          enemy.dangerZoneId = pool.acquireDangerZone({
            x: enemy.pos.x,
            z: enemy.pos.z,
            radius: slamRadius,
            colorHex: enemy.role === 'boss_vritra' ? '#38bdf8' : '#f59e0b',
            doubleRing: true,
            ownerEnemyId: enemy.id,
          });
          break;
        }
      }

      // Attack range check
      if (isRanged && dist < 17.5 && enemy.attackCooldown <= 0) {
        enemy.aiState = 'attack';
        enemy.attackDuration = 0.95;
        enemy.stateTimer = enemy.attackDuration;
        enemy.attackDidHit = false;
        enemy.dangerZoneId = pool.acquireDangerZone({
          x: enemy.pos.x,
          z: enemy.pos.z,
          radius: 1.45,
          colorHex: '#c084fc',
          ownerEnemyId: enemy.id,
        });
        break;
      }
      if (!isRanged && dist <= meleeReach && enemy.attackCooldown <= 0) {
        enemy.aiState = 'attack';
        enemy.attackDuration =
          enemy.role === 'boss_vritra'
            ? 0.98
            : enemy.role === 'grunt'
            ? 1.05
            : 0.92;
        enemy.stateTimer = enemy.attackDuration;
        enemy.attackDidHit = false;
        enemy.dangerZoneId = pool.acquireDangerZone({
          x: enemy.pos.x,
          z: enemy.pos.z,
          radius: meleeConeRadius,
          yaw: enemy.yaw,
          halfAngle: meleeHalfAngle,
          colorHex: '#ef4444',
          ownerEnemyId: enemy.id,
        });
        break;
      }

      // Move toward preferred distance with slight flanking offset
      const moveDir = dist > preferredDist ? 1 : isRanged && dist < 7 ? -0.75 : 0;
      const flank =
        enemy.role === 'captain' || adaptation.dominantPlayerMove === 'chariot'
          ? 0.38 * enemy.flankSign
          : 0;
      const strafeX = -_dir.z * flank;
      const strafeZ = _dir.x * flank;
      enemy.pos.x += (_dir.x * moveDir + strafeX) * effectiveSpeed * dt;
      enemy.pos.z += (_dir.z * moveDir + strafeZ) * effectiveSpeed * dt;
      break;
    }

    case 'retreat': {
      enemy.stateTimer -= dt;
      enemy.pos.x -= _dir.x * effectiveSpeed * 1.15 * dt;
      enemy.pos.z -= _dir.z * effectiveSpeed * 1.15 * dt;
      if (enemy.stateTimer <= 0) {
        enemy.aiState = 'chase';
      }
      break;
    }

    case 'attack': {
      enemy.stateTimer -= dt;
      const progress = Math.min(1, 1 - enemy.stateTimer / Math.max(0.1, enemy.attackDuration));
      const hitFrac = 0.62;

      // Track player during early windup only, then lock yaw for fair dodging
      if (progress < 0.42) {
        enemy.yaw += shortestAngleDiff(desiredYaw, enemy.yaw) * Math.min(1, dt * 6);
      }

      if (enemy.dangerZoneId > 0 && !enemy.attackDidHit) {
        const fill = Math.min(1, progress / hitFrac);
        pool.updateDangerZone(
          enemy.dangerZoneId,
          fill,
          enemy.pos.x,
          enemy.pos.z,
          isRanged ? undefined : enemy.yaw
        );
      }

      if (!enemy.attackDidHit && progress >= hitFrac) {
        enemy.attackDidHit = true;
        if (enemy.dangerZoneId > 0) {
          pool.releaseDangerZone(enemy.dangerZoneId);
          enemy.dangerZoneId = -1;
        }

        if (isRanged) {
          const boltSpeed = 14.2;
          const fx = Math.sin(enemy.yaw);
          const fz = Math.cos(enemy.yaw);
          pool.spawnProjectile({
            fromPlayer: false,
            x: enemy.pos.x + fx * 0.9,
            y: 1.35,
            z: enemy.pos.z + fz * 0.9,
            vx: fx * boltSpeed,
            vy: 0,
            vz: fz * boltSpeed,
            damage: enemy.damage,
            colorHex: '#c084fc',
            element: 'death',
            radius: 0.65,
            life: 2.3,
          });
        } else if (
          isWithinMeleeArc(
            enemy.pos,
            enemy.yaw,
            playerPos,
            meleeConeRadius - 0.05,
            meleeHalfAngle,
            0.55
          )
        ) {
          onHitPlayer(enemy.damage, false);
          pool.spawnBurst(playerPos.x, 1.1, playerPos.z, '#ef4444', 10, 5, 0.9);
        }
      }

      if (enemy.stateTimer <= 0) {
        if (enemy.dangerZoneId > 0) {
          pool.releaseDangerZone(enemy.dangerZoneId);
          enemy.dangerZoneId = -1;
        }
        enemy.aiState = 'chase';
        enemy.attackCooldown =
          enemy.role === 'boss_vritra'
            ? 0.95
            : enemy.role === 'grunt'
            ? 1.55
            : 1.25;
      }
      break;
    }

    case 'special': {
      enemy.stateTimer -= dt;
      const dur = Math.max(0.2, enemy.specialDuration);
      const triggerRemaining = 0.22;
      const channelTotal = Math.max(0.15, dur - triggerRemaining);
      const fill = Math.min(1, (dur - enemy.stateTimer) / channelTotal);

      if (enemy.dangerZoneId > 0 && !enemy.attackDidHit) {
        pool.updateDangerZone(enemy.dangerZoneId, fill, enemy.pos.x, enemy.pos.z);
      }

      if (!enemy.attackDidHit && enemy.stateTimer <= triggerRemaining) {
        enemy.attackDidHit = true;
        if (enemy.dangerZoneId > 0) {
          pool.releaseDangerZone(enemy.dangerZoneId);
          enemy.dangerZoneId = -1;
        }

        if (enemy.role === 'summoner') {
          pool.spawnShockwave(enemy.pos.x, 0, enemy.pos.z, '#a855f7', 3.8, 0.5);
          onSummonMinion(enemy.pos);
        } else {
          const slamRadius =
            enemy.role === 'boss_vritra'
              ? 8.5
              : enemy.role === 'boss_tarakasura'
              ? 6.8
              : 5.0;
          const colorHex = enemy.role === 'boss_vritra' ? '#38bdf8' : '#f59e0b';
          pool.spawnShockwave(enemy.pos.x, 0, enemy.pos.z, colorHex, slamRadius, 0.58);
          pool.spawnBurst(enemy.pos.x, 0.9, enemy.pos.z, colorHex, 20, 7.5, 1.2);
          if (onBossStrikeSound) onBossStrikeSound();

          if (dist <= slamRadius) {
            onHitPlayer(enemy.damage * 1.35, true);
          }

          // Phase 2/3 radial bolts + targeted timed sky-strike circles for Tarakasura & Vritra
          if (enemy.phase >= 2 || enemy.role === 'boss_vritra') {
            const bolts = enemy.phase >= 3 ? 8 : 5;
            for (let b = 0; b < bolts; b++) {
              const a = desiredYaw + (b - (bolts - 1) / 2) * 0.32;
              pool.spawnProjectile({
                fromPlayer: false,
                x: enemy.pos.x + Math.sin(a) * 1.5,
                y: 1.4,
                z: enemy.pos.z + Math.cos(a) * 1.5,
                vx: Math.sin(a) * 12.2,
                vy: 0,
                vz: Math.cos(a) * 12.2,
                damage: enemy.damage * 0.85,
                colorHex: enemy.role === 'boss_vritra' ? '#38bdf8' : '#f43f5e',
                element: enemy.role === 'boss_vritra' ? 'water' : 'fire',
                radius: 0.72,
                life: 2.3,
              });
            }

            const isMajorBoss =
              (enemy.role === 'boss_tarakasura' && enemy.phase >= 2) ||
              (enemy.role === 'boss_vritra' && enemy.phase >= 2);
            if (isMajorBoss) {
              const strikeCount = enemy.phase >= 3 ? 4 : enemy.role === 'boss_vritra' ? 3 : 2;
              const strikeColor = enemy.role === 'boss_vritra' ? '#38bdf8' : '#f43f5e';
              const strikeDmg = enemy.damage * 1.05;
              for (let s = 0; s < strikeCount; s++) {
                const offsetR = s === 0 ? 0.5 : 3.2 + Math.random() * 4.2;
                const offsetA = s === 0 ? Math.random() * Math.PI * 2 : (s / strikeCount) * Math.PI * 2 + Math.random() * 0.5;
                const target = new THREE.Vector3(
                  playerPos.x + Math.cos(offsetA) * offsetR,
                  0,
                  playerPos.z + Math.sin(offsetA) * offsetR
                );
                clampToArena(target, arenaRadius, 3.2);
                const tx = target.x;
                const tz = target.z;
                const strikeRad = enemy.role === 'boss_vritra' ? 3.1 : 2.8;
                pool.spawnTimedDangerZone({
                  x: tx,
                  z: tz,
                  radius: strikeRad,
                  duration: 1.05 + s * 0.16,
                  colorHex: strikeColor,
                  doubleRing: true,
                  onDetonate: () => {
                    pool.spawnSkyPillar(tx, tz, strikeRad * 0.75, strikeColor, 0.5);
                    pool.spawnShockwave(tx, 0, tz, strikeColor, strikeRad, 0.45);
                    pool.spawnBurst(tx, 1.0, tz, strikeColor, 14, 6.5, 1.1);
                    if (onBossStrikeSound) onBossStrikeSound();
                    const pdx = playerPos.x - tx;
                    const pdz = playerPos.z - tz;
                    if (pdx * pdx + pdz * pdz <= strikeRad * strikeRad) {
                      onHitPlayer(strikeDmg, true);
                    }
                  },
                });
              }
            }
          }
        }
      }

      if (enemy.stateTimer <= 0) {
        if (enemy.dangerZoneId > 0) {
          pool.releaseDangerZone(enemy.dangerZoneId);
          enemy.dangerZoneId = -1;
        }
        enemy.aiState = 'chase';
        enemy.specialCooldown =
          enemy.role === 'boss_vritra'
            ? 4.4
            : enemy.role === 'boss_tarakasura'
            ? 4.9
            : 6.5;
      }
      break;
    }
  }

  // Soft separation between living enemies so they don't stack identically
  for (const other of allEnemies) {
    if (other === enemy || other.dead || other.aiState === 'dying') continue;
    const dx = enemy.pos.x - other.pos.x;
    const dz = enemy.pos.z - other.pos.z;
    const minSep = enemy.rig.radius + other.rig.radius + 0.35;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.0001 && dSq < minSep * minSep) {
      const d = Math.sqrt(dSq);
      const push = ((minSep - d) / minSep) * 4.5 * dt;
      enemy.pos.x += (dx / d) * push;
      enemy.pos.z += (dz / d) * push;
    }
  }

  clampToArena(enemy.pos, arenaRadius, enemy.rig.radius + 0.6);

  enemy.rig.root.position.copy(enemy.pos);
  enemy.rig.root.rotation.y = enemy.yaw;

  const moving = enemy.aiState === 'chase' || enemy.aiState === 'retreat';
  const atkProg =
    enemy.aiState === 'attack'
      ? Math.min(1, 1 - enemy.stateTimer / Math.max(0.1, enemy.attackDuration))
      : 0;
  const channeling = enemy.aiState === 'special' && !enemy.attackDidHit;

  animateAsuraRig(enemy.rig, time, moving, atkProg, false, channeling);
  return false;
}
