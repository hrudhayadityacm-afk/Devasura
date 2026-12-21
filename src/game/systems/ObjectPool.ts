import * as THREE from 'three';
import type { AttackKind, ElementType } from '../../types/game';
import {
  createAoETelegraphMaterial,
  createSkyPillarMaterial,
} from '../rendering/Materials';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

export interface ProjectileSlot {
  active: boolean;
  fromPlayer: boolean;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  radius: number;
  element: ElementType;
  attackKind: AttackKind;
  breaksShield: boolean;
  pierce: boolean;
  homing: boolean;
  turnRate: number;
  speed: number;
  hitEnemyIds: Set<number>;
}

interface ShockwaveSlot {
  active: boolean;
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface DangerZoneSlot {
  id: number;
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  x: number;
  z: number;
  radius: number;
  yaw: number;
  halfAngle: number;
  ownerEnemyId: number | null;
  timed: boolean;
  elapsed: number;
  duration: number;
  onDetonate?: () => void;
}

interface SkyPillarSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  baseRadius: number;
}

export interface FieldZoneSlot {
  active: boolean;
  kind: 'cyclone' | 'ember' | 'vortex';
  mesh: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  life: number;
  maxLife: number;
  tickAccum: number;
  tickInterval: number;
  damagePerTick: number;
  element: ElementType;
  pullStrength: number; // positive pulls inward, negative pushes outward
  burstDamageOnEnd: number;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _desired = new THREE.Vector3();

/**
 * Zero-GC object pools for particles (InstancedMesh), projectiles (with homing &
 * per-target pierce tracking), shockwaves, GLSL AoE danger zones, sky pillars,
 * and persistent field zones (cyclone, ember pool, tidal vortex).
 */
export class ObjectPool {
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private readonly maxParticles = 340;

  public projectiles: ProjectileSlot[] = [];
  private readonly maxProjectiles = 72;

  private shockwaves: ShockwaveSlot[] = [];
  private readonly maxShockwaves = 18;

  public dangerZones: DangerZoneSlot[] = [];
  private readonly maxDangerZones = 18;
  private nextZoneId = 1;

  private skyPillars: SkyPillarSlot[] = [];
  private readonly maxSkyPillars = 12;

  public fieldZones: FieldZoneSlot[] = [];
  private readonly maxFieldZones = 8;

  private group = new THREE.Group();

  constructor(scene: THREE.Scene) {
    // 1. Pooled Particles via InstancedMesh
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 9.5,
        color: new THREE.Color('#ffffff'),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _tmpColor.set('#ffffff'));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.group.add(this.particleMesh);

    // 2. Pooled Projectiles
    const projGeo = new THREE.OctahedronGeometry(0.28, 1);
    for (let i = 0; i < this.maxProjectiles; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const mesh = new THREE.Mesh(projGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 0,
        radius: 0.65,
        element: 'divine',
        attackKind: 'special',
        breaksShield: false,
        pierce: false,
        homing: false,
        turnRate: 0,
        speed: 18,
        hitEnemyIds: new Set<number>(),
      });
    }

    // 3. Pooled Shockwaves
    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < this.maxShockwaves; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        life: 0,
        maxLife: 0.45,
        maxScale: 5,
      });
    }

    // 4. Pooled GLSL Ground-Projected AoE Danger Zones
    // Plane 2x2 centered at 0 -> local coords -1..1; rotated +PI/2 so +Y maps to +Z (forward yaw=0)
    const dzGeo = new THREE.PlaneGeometry(2, 2);
    dzGeo.rotateX(Math.PI / 2);
    // Keep shader reading xy from geometry BEFORE rotation? No, vertex shader gets rotated position.
    // Let's keep dzGeo in XY and rotate the mesh via rotation.x = +PI/2 with order 'YXZ' so yaw is clean!
    const dzPlaneGeo = new THREE.PlaneGeometry(2, 2);
    dzGeo.dispose();
    for (let i = 0; i < this.maxDangerZones; i++) {
      const mat = createAoETelegraphMaterial();
      const mesh = new THREE.Mesh(dzPlaneGeo, mat);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.dangerZones.push({
        id: 0,
        active: false,
        mesh,
        mat,
        x: 0,
        z: 0,
        radius: 3,
        yaw: 0,
        halfAngle: Math.PI,
        ownerEnemyId: null,
        timed: false,
        elapsed: 0,
        duration: 1,
      });
    }

    // 5. Pooled Volumetric Sky Pillars (Yama / Indra / Kartikeya)
    const pillarGeo = new THREE.CylinderGeometry(1, 1, 22, 16, 1, true);
    pillarGeo.translate(0, 11, 0);
    for (let i = 0; i < this.maxSkyPillars; i++) {
      const mat = createSkyPillarMaterial('#60a5fa');
      const mesh = new THREE.Mesh(pillarGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.skyPillars.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.55,
        baseRadius: 1.5,
      });
    }

    // 6. Pooled Field Zones (Vayu Cyclone, Agni Ember Pool, Varuna Vortex)
    const fzRingGeo = new THREE.RingGeometry(0.18, 1.0, 28);
    fzRingGeo.rotateX(-Math.PI / 2);
    const fzConeGeo = new THREE.CylinderGeometry(0.85, 0.28, 3.8, 12, 1, true);
    fzConeGeo.translate(0, 1.9, 0);
    for (let i = 0; i < this.maxFieldZones; i++) {
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const disc = new THREE.Mesh(fzRingGeo, ringMat);
      disc.position.y = 0.06;
      g.add(disc);
      const funnel = new THREE.Mesh(fzConeGeo, ringMat);
      funnel.name = 'funnel';
      g.add(funnel);
      g.visible = false;
      this.group.add(g);
      this.fieldZones.push({
        active: false,
        kind: 'cyclone',
        mesh: g,
        ringMat,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        radius: 3,
        life: 0,
        maxLife: 2,
        tickAccum: 0,
        tickInterval: 0.28,
        damagePerTick: 15,
        element: 'wind',
        pullStrength: 0,
        burstDamageOnEnd: 0,
      });
    }

    scene.add(this.group);
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count = 14,
    speed = 6.5,
    size = 1.0,
    gravity = 9.5
  ): void {
    for (let n = 0; n < count; n++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.maxParticles;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const spd = speed * (0.4 + Math.random() * 0.75);

      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(theta) * Math.sin(phi) * spd;
      slot.vy = Math.cos(phi) * spd * 0.8 + (gravity < 0 ? 1.8 : 1.5);
      slot.vz = Math.sin(theta) * Math.sin(phi) * spd;
      slot.maxLife = 0.35 + Math.random() * 0.38;
      slot.life = slot.maxLife;
      slot.size = size * (0.7 + Math.random() * 0.6);
      slot.gravity = gravity;
      slot.color.set(colorHex);
    }
  }

  public spawnProjectile(params: {
    fromPlayer: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    damage: number;
    colorHex: string;
    element: ElementType;
    attackKind?: AttackKind;
    breaksShield?: boolean;
    radius?: number;
    life?: number;
    pierce?: boolean;
    homing?: boolean;
    turnRate?: number;
    scale?: [number, number, number];
  }): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;

    slot.active = true;
    slot.fromPlayer = params.fromPlayer;
    slot.pos.set(params.x, params.y, params.z);
    slot.vel.set(params.vx, params.vy, params.vz);
    slot.speed = Math.max(4, slot.vel.length());
    slot.damage = params.damage;
    slot.element = params.element;
    slot.attackKind = params.attackKind ?? 'special';
    slot.breaksShield = Boolean(params.breaksShield);
    slot.radius = params.radius ?? 0.7;
    slot.life = params.life ?? 2.4;
    slot.pierce = Boolean(params.pierce);
    slot.homing = Boolean(params.homing);
    slot.turnRate = params.turnRate ?? 5.5;
    slot.hitEnemyIds.clear();

    (slot.mesh.material as THREE.MeshBasicMaterial).color.set(params.colorHex);
    slot.mesh.position.copy(slot.pos);
    if (params.scale) {
      slot.mesh.scale.set(params.scale[0], params.scale[1], params.scale[2]);
    } else {
      slot.mesh.scale.setScalar(slot.fromPlayer ? 1.15 : 1.0);
    }
    slot.mesh.rotation.set(0, Math.atan2(params.vx, params.vz), 0);
    slot.mesh.visible = true;
  }

  public spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    maxScale = 5.5,
    duration = 0.45
  ): void {
    const slot = this.shockwaves.find((s) => !s.active);
    if (!slot) return;

    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.maxScale = maxScale;
    slot.mesh.position.set(x, y + 0.08, z);
    slot.mesh.scale.setScalar(0.4);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
    (slot.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
    slot.mesh.visible = true;
  }

  public acquireDangerZone(params: {
    x: number;
    z: number;
    radius: number;
    colorHex: string;
    yaw?: number;
    halfAngle?: number;
    doubleRing?: boolean;
    ownerEnemyId?: number | null;
  }): number {
    const slot = this.dangerZones.find((d) => !d.active);
    if (!slot) return -1;

    slot.id = this.nextZoneId++;
    slot.active = true;
    slot.timed = false;
    slot.onDetonate = undefined;
    slot.x = params.x;
    slot.z = params.z;
    slot.radius = params.radius;
    slot.yaw = params.yaw ?? 0;
    slot.halfAngle = params.halfAngle ?? Math.PI;
    slot.ownerEnemyId = params.ownerEnemyId ?? null;

    slot.mat.uniforms.uColor.value.set(params.colorHex);
    slot.mat.uniforms.uProgress.value = 0;
    slot.mat.uniforms.uHalfAngle.value = slot.halfAngle;
    slot.mat.uniforms.uDoubleRing.value = params.doubleRing ? 1 : 0;
    slot.mat.uniforms.uOpacity.value = 0.95;

    slot.mesh.position.set(slot.x, 0.045, slot.z);
    slot.mesh.scale.set(slot.radius, slot.radius, 1);
    slot.mesh.rotation.y = slot.yaw;
    slot.mesh.visible = true;
    return slot.id;
  }

  public updateDangerZone(
    id: number,
    progress: number,
    x?: number,
    z?: number,
    yaw?: number
  ): void {
    if (id <= 0) return;
    const slot = this.dangerZones.find((d) => d.active && d.id === id);
    if (!slot) return;
    slot.mat.uniforms.uProgress.value = Math.max(0, Math.min(1, progress));
    if (x !== undefined && z !== undefined) {
      slot.x = x;
      slot.z = z;
      slot.mesh.position.set(x, 0.045, z);
    }
    if (yaw !== undefined) {
      slot.yaw = yaw;
      slot.mesh.rotation.y = yaw;
    }
  }

  public releaseDangerZone(id: number): void {
    if (id <= 0) return;
    const slot = this.dangerZones.find((d) => d.active && d.id === id);
    if (!slot) return;
    slot.active = false;
    slot.mesh.visible = false;
    slot.ownerEnemyId = null;
    slot.onDetonate = undefined;
  }

  public releaseDangerZonesByOwner(enemyId: number): void {
    for (const d of this.dangerZones) {
      if (d.active && d.ownerEnemyId === enemyId) {
        d.active = false;
        d.mesh.visible = false;
        d.ownerEnemyId = null;
        d.onDetonate = undefined;
      }
    }
  }

  public spawnTimedDangerZone(params: {
    x: number;
    z: number;
    radius: number;
    duration: number;
    colorHex: string;
    doubleRing?: boolean;
    onDetonate: () => void;
  }): void {
    const id = this.acquireDangerZone({
      x: params.x,
      z: params.z,
      radius: params.radius,
      colorHex: params.colorHex,
      doubleRing: params.doubleRing,
    });
    if (id <= 0) {
      params.onDetonate();
      return;
    }
    const slot = this.dangerZones.find((d) => d.id === id);
    if (!slot) return;
    slot.timed = true;
    slot.elapsed = 0;
    slot.duration = Math.max(0.1, params.duration);
    slot.onDetonate = params.onDetonate;
  }

  public spawnSkyPillar(
    x: number,
    z: number,
    radius: number,
    colorHex: string,
    duration = 0.52
  ): void {
    const slot = this.skyPillars.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.baseRadius = radius;
    slot.mat.uniforms.uColor.value.set(colorHex);
    slot.mat.uniforms.uOpacity.value = 1.0;
    slot.mesh.position.set(x, 0, z);
    slot.mesh.scale.set(radius, 1, radius);
    slot.mesh.visible = true;
  }

  public spawnFieldZone(params: {
    kind: 'cyclone' | 'ember' | 'vortex';
    x: number;
    z: number;
    vx?: number;
    vz?: number;
    radius: number;
    duration: number;
    colorHex: string;
    damagePerTick: number;
    tickInterval?: number;
    element: ElementType;
    pullStrength?: number;
    burstDamageOnEnd?: number;
  }): void {
    const slot = this.fieldZones.find((f) => !f.active);
    if (!slot) return;
    slot.active = true;
    slot.kind = params.kind;
    slot.pos.set(params.x, 0, params.z);
    slot.vel.set(params.vx ?? 0, 0, params.vz ?? 0);
    slot.radius = params.radius;
    slot.life = params.duration;
    slot.maxLife = params.duration;
    slot.tickAccum = 0;
    slot.tickInterval = params.tickInterval ?? 0.28;
    slot.damagePerTick = params.damagePerTick;
    slot.element = params.element;
    slot.pullStrength = params.pullStrength ?? 0;
    slot.burstDamageOnEnd = params.burstDamageOnEnd ?? 0;

    slot.ringMat.color.set(params.colorHex);
    slot.ringMat.opacity = 0.58;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.scale.set(params.radius, 1, params.radius);
    const funnel = slot.mesh.getObjectByName('funnel');
    if (funnel) {
      funnel.visible = params.kind !== 'ember';
      funnel.scale.y = params.kind === 'cyclone' ? 1.25 : 0.45;
    }
    slot.mesh.visible = true;
  }

  public clearEnemyProjectilesNear(x: number, z: number, radius: number): number {
    let cleared = 0;
    const rSq = radius * radius;
    for (const p of this.projectiles) {
      if (!p.active || p.fromPlayer) continue;
      const dx = p.pos.x - x;
      const dz = p.pos.z - z;
      if (dx * dx + dz * dz <= rSq) {
        p.active = false;
        p.mesh.visible = false;
        this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, '#fde047', 5, 4, 0.8);
        cleared++;
      }
    }
    return cleared;
  }

  public clearAll(): void {
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles[i].active = false;
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
      p.hitEnemyIds.clear();
    }
    for (const s of this.shockwaves) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const d of this.dangerZones) {
      d.active = false;
      d.mesh.visible = false;
      d.ownerEnemyId = null;
      d.onDetonate = undefined;
    }
    for (const sp of this.skyPillars) {
      sp.active = false;
      sp.mesh.visible = false;
    }
    for (const fz of this.fieldZones) {
      fz.active = false;
      fz.mesh.visible = false;
    }
  }

  public update(
    dt: number,
    time: number,
    findNearestEnemy?: (pos: THREE.Vector3) => THREE.Vector3 | null,
    onFieldZoneTick?: (zone: FieldZoneSlot) => void,
    onFieldZoneEnd?: (zone: FieldZoneSlot) => void
  ): void {
    let anyParticle = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticle = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const t = p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(time * 5 + i, time * 4, 0);
      _dummy.scale.setScalar(p.size * t);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyParticle) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.homing && p.fromPlayer && findNearestEnemy) {
        const target = findNearestEnemy(p.pos);
        if (target) {
          _desired.subVectors(target, p.pos);
          _desired.y = 0;
          if (_desired.lengthSq() > 0.04) {
            _desired.normalize().multiplyScalar(p.speed);
            p.vel.lerp(_desired, Math.min(1, p.turnRate * dt));
            p.vel.y = 0;
            if (p.vel.lengthSq() > 0.01) {
              p.vel.normalize().multiplyScalar(p.speed);
            }
          }
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.pierce) {
        p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
        p.mesh.rotation.z += dt * 12;
      } else {
        p.mesh.rotation.y += dt * 10;
        p.mesh.rotation.x += dt * 6;
      }
    }

    for (const s of this.shockwaves) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const prog = 1 - s.life / s.maxLife;
      s.mesh.scale.setScalar(0.5 + prog * s.maxScale);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }

    for (const d of this.dangerZones) {
      if (!d.active) continue;
      d.mat.uniforms.uTime.value = time;
      if (d.timed) {
        d.elapsed += dt;
        const prog = Math.min(1, d.elapsed / d.duration);
        d.mat.uniforms.uProgress.value = prog;
        if (d.elapsed >= d.duration) {
          const cb = d.onDetonate;
          d.active = false;
          d.mesh.visible = false;
          d.onDetonate = undefined;
          if (cb) cb();
        }
      }
    }

    for (const sp of this.skyPillars) {
      if (!sp.active) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      const t = sp.life / sp.maxLife;
      sp.mat.uniforms.uTime.value = time;
      sp.mat.uniforms.uOpacity.value = t;
      const rad = sp.baseRadius * (0.45 + Math.sin(t * Math.PI * 0.5) * 0.7);
      sp.mesh.scale.set(rad, 1, rad);
    }

    for (const fz of this.fieldZones) {
      if (!fz.active) continue;
      fz.life -= dt;
      fz.pos.addScaledVector(fz.vel, dt);
      fz.mesh.position.copy(fz.pos);
      fz.mesh.rotation.y += (fz.kind === 'cyclone' ? 8.5 : fz.kind === 'vortex' ? -6.5 : 1.5) * dt;
      const fade = Math.min(1, fz.life / 0.4);
      fz.ringMat.opacity = 0.55 * fade;

      fz.tickAccum += dt;
      if (fz.tickAccum >= fz.tickInterval) {
        fz.tickAccum -= fz.tickInterval;
        if (onFieldZoneTick) onFieldZoneTick(fz);
      }

      if (fz.life <= 0) {
        fz.active = false;
        fz.mesh.visible = false;
        if (onFieldZoneEnd) onFieldZoneEnd(fz);
      }
    }
  }
}
