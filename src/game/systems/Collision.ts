import * as THREE from 'three';

const _toTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();

/**
 * Checks whether a target position lies within a forward melee arc.
 */
export function isWithinMeleeArc(
  attackerPos: THREE.Vector3,
  attackerYaw: number,
  targetPos: THREE.Vector3,
  range: number,
  halfAngleRad: number,
  targetRadius = 0.7
): boolean {
  _toTarget.subVectors(targetPos, attackerPos);
  _toTarget.y = 0;
  const dist = _toTarget.length();
  if (dist > range + targetRadius) return false;
  if (dist < 0.9) return true;

  _toTarget.divideScalar(dist);
  _forward.set(Math.sin(attackerYaw), 0, Math.cos(attackerYaw));
  const dot = _forward.dot(_toTarget);
  return dot >= Math.cos(halfAngleRad);
}

/**
 * Returns true if the attack hits the enemy's shielded front hemisphere.
 */
export function isBlockedByFrontShield(
  attackerPos: THREE.Vector3,
  enemyPos: THREE.Vector3,
  enemyYaw: number
): boolean {
  _toTarget.subVectors(attackerPos, enemyPos);
  _toTarget.y = 0;
  if (_toTarget.lengthSq() < 0.001) return false;
  _toTarget.normalize();
  _forward.set(Math.sin(enemyYaw), 0, Math.cos(enemyYaw));
  return _forward.dot(_toTarget) > 0.35;
}

/**
 * Clamps an actor inside the circular sanctuary arena perimeter.
 */
export function clampToArena(pos: THREE.Vector3, arenaRadius: number, margin = 1.4): void {
  const maxR = Math.max(4, arenaRadius - margin);
  const rSq = pos.x * pos.x + pos.z * pos.z;
  if (rSq > maxR * maxR) {
    const r = Math.sqrt(rSq);
    pos.x = (pos.x / r) * maxR;
    pos.z = (pos.z / r) * maxR;
  }
}
