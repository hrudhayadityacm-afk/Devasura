import * as THREE from 'three';
import type { ArenaTheme } from '../../types/game';
import {
  createLavaMaterial,
  createOceanHorizonMaterial,
  createProceduralSkyMaterial,
  createSacredWaterMaterial,
} from '../rendering/Materials';
import {
  createArenaFloorTexture,
  getArenaFloorBumpTexture,
} from '../rendering/ProceduralTextures';
import { buildRealmArchitecture } from './ArenaRealms';
import {
  buildSteppedPlinth,
  createTempleMaterialSet,
  type TempleAnimSpec,
} from './TempleHelpers';
import {
  buildHorizonTerrain,
  type TerrainProfileKind,
} from './TerrainHelpers';

export interface ArenaScene {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  update: (dt: number, elapsed: number) => void;
}

type MoteStyle = 'rain' | 'petals' | 'wind' | 'embers' | 'bubbles' | 'wisps' | 'stardust';

interface AmbientMote {
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  angle: number;
  orbitR: number;
  phase: number;
  size: number;
}

const _dummy = new THREE.Object3D();

interface RealmConfig {
  profile: TerrainProfileKind;
  seed: number;
  segments: number;
  padMargin: number;
  floorRoughness: number;
  floorMetalness: number;
  floorBumpScale: number;
  moteStyle: MoteStyle;
  moteColors: [string, string];
  moteCount: number;
  hasLightning: boolean;
}

const REALM_CONFIG: Record<ArenaTheme['themeKind'], RealmConfig> = {
  storm_plateau: {
    profile: 'plateau',
    seed: 101,
    segments: 16,
    padMargin: 0.45,
    floorRoughness: 0.68,
    floorMetalness: 0.14,
    floorBumpScale: 0.055,
    moteStyle: 'rain',
    moteColors: ['#bae6fd', '#e0f2fe'],
    moteCount: 96,
    hasLightning: true,
  },
  dawn_meadow: {
    profile: 'meadow',
    seed: 207,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.72,
    floorMetalness: 0.12,
    floorBumpScale: 0.042,
    moteStyle: 'petals',
    moteColors: ['#fbcfe8', '#fef08a'],
    moteCount: 76,
    hasLightning: false,
  },
  wind_spire: {
    profile: 'sky_islands',
    seed: 313,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.62,
    floorMetalness: 0.16,
    floorBumpScale: 0.045,
    moteStyle: 'wind',
    moteColors: ['#a7f3d0', '#ecfdf5'],
    moteCount: 72,
    hasLightning: false,
  },
  sacred_hearth: {
    profile: 'volcanic',
    seed: 419,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.74,
    floorMetalness: 0.15,
    floorBumpScale: 0.06,
    moteStyle: 'embers',
    moteColors: ['#fb923c', '#fef08a'],
    moteCount: 84,
    hasLightning: false,
  },
  cosmic_ocean: {
    profile: 'ocean_islands',
    seed: 523,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.36,
    floorMetalness: 0.22,
    floorBumpScale: 0.036,
    moteStyle: 'bubbles',
    moteColors: ['#67e8f9', '#e0f2fe'],
    moteCount: 64,
    hasLightning: false,
  },
  dharma_obsidian: {
    profile: 'basalt',
    seed: 631,
    segments: 8,
    padMargin: 0.8,
    floorRoughness: 0.38,
    floorMetalness: 0.26,
    floorBumpScale: 0.048,
    moteStyle: 'wisps',
    moteColors: ['#c084fc', '#e9d5ff'],
    moteCount: 68,
    hasLightning: false,
  },
  alakapuri_gold: {
    profile: 'terrace',
    seed: 739,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.56,
    floorMetalness: 0.28,
    floorBumpScale: 0.044,
    moteStyle: 'stardust',
    moteColors: ['#6ee7b7', '#fde68a'],
    moteCount: 80,
    hasLightning: false,
  },
  solar_skybridge: {
    profile: 'solar_peaks',
    seed: 853,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.52,
    floorMetalness: 0.28,
    floorBumpScale: 0.046,
    moteStyle: 'stardust',
    moteColors: ['#fde047', '#fed7aa'],
    moteCount: 82,
    hasLightning: false,
  },
  krauncha_peak: {
    profile: 'crags',
    seed: 967,
    segments: 16,
    padMargin: 0.45,
    floorRoughness: 0.72,
    floorMetalness: 0.16,
    floorBumpScale: 0.062,
    moteStyle: 'embers',
    moteColors: ['#fb7185', '#fde047'],
    moteCount: 84,
    hasLightning: false,
  },
  swarga_tempest: {
    profile: 'cloud_peaks',
    seed: 1087,
    segments: 64,
    padMargin: 0,
    floorRoughness: 0.54,
    floorMetalness: 0.24,
    floorBumpScale: 0.048,
    moteStyle: 'rain',
    moteColors: ['#93c5fd', '#fde68a'],
    moteCount: 96,
    hasLightning: true,
  },
};

/**
 * Places a radial architectural object at polar angle `angle` (0 = +X, PI/2 = +Z,
 * -PI/2 = -Z). Local +Z points inward toward the center when `faceInward` is true.
 */
function placeRadial(
  obj: THREE.Object3D,
  radius: number,
  angle: number,
  y = 0,
  faceInward = true
): void {
  obj.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  obj.rotation.y = faceInward ? -angle - Math.PI / 2 : -angle + Math.PI / 2;
}

function buildMoteSystem(
  R: number,
  cfg: RealmConfig
): { mesh: THREE.InstancedMesh; motes: AmbientMote[]; style: MoteStyle } {
  const { moteStyle: style, moteCount: count, moteColors } = cfg;
  let geo: THREE.BufferGeometry;
  let opacity = 0.65;
  let doubleSide = false;

  if (style === 'rain') {
    geo = new THREE.CylinderGeometry(0.022, 0.022, 1.55, 4);
    opacity = 0.4;
  } else if (style === 'petals') {
    geo = new THREE.PlaneGeometry(0.28, 0.18);
    opacity = 0.78;
    doubleSide = true;
  } else if (style === 'wind') {
    geo = new THREE.BoxGeometry(0.06, 0.06, 1.25);
    opacity = 0.46;
  } else if (style === 'bubbles') {
    geo = new THREE.IcosahedronGeometry(0.14, 1);
    opacity = 0.52;
  } else if (style === 'wisps') {
    geo = new THREE.OctahedronGeometry(0.15, 0);
    geo.scale(0.65, 1.65, 0.65);
    opacity = 0.72;
  } else {
    geo = new THREE.OctahedronGeometry(0.13, 0);
    opacity = 0.72;
  }

  // White base color so per-instance setColorAt tints without double-darkening
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity,
    depthWrite: false,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const cA = new THREE.Color(moteColors[0]);
  const cB = new THREE.Color(moteColors[1]);
  const tmpC = new THREE.Color();

  const motes: AmbientMote[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 7) * 0.31;
    const frac = ((i * 29) % 100) / 100;
    const orbitR = (style === 'wind' ? 0.35 + frac * 0.85 : frac) * (R + 6);
    const y = (((i * 43) % 100) / 100) * 17 + 0.5;
    motes.push({
      x: Math.cos(angle) * orbitR,
      y,
      z: Math.sin(angle) * orbitR,
      vy:
        style === 'rain'
          ? -19 - (i % 5) * 3.2
          : style === 'petals'
          ? -0.95 - (i % 4) * 0.25
          : style === 'embers'
          ? 2.1 + (i % 4) * 0.75
          : style === 'wisps'
          ? 1.15 + (i % 3) * 0.45
          : style === 'bubbles'
          ? 0.75 + (i % 4) * 0.22
          : 0.32 + (i % 3) * 0.22,
      vx: style === 'rain' ? 1.4 : style === 'petals' ? 0.9 : 0.25,
      vz: style === 'rain' ? -0.9 : style === 'petals' ? 0.45 : 0.2,
      angle,
      orbitR,
      phase: i * 0.73,
      size: 0.65 + (i % 5) * 0.16,
    });
    tmpC.copy(cA).lerp(cB, (i % 7) / 6);
    mesh.setColorAt(i, tmpC);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, motes, style };
}

/**
 * Builds each level's bespoke 3D mythological realm sanctuary by pairing a
 * unique procedural sky dome shader, animated lava/water moats, sculpted horizon
 * terrain, polygonal or circular stepped adhishthana plinth, realm-specific
 * architecture (`ArenaRealms`), and instanced ambient atmospheric motes.
 * Guarantees the playable combat circle remains strictly flat at `y = 0` inside
 * `arena.radius` with all 3D obstacles outside `arena.radius`.
 */
export function buildArena(arena: ArenaTheme, maxAnisotropy: number): ArenaScene {
  const group = new THREE.Group();
  const animated: TempleAnimSpec[] = [];
  const updaters: Array<(dt: number, elapsed: number) => void> = [];
  const R = arena.radius;
  const cfg = REALM_CONFIG[arena.themeKind];

  // 1. Procedural Sky Dome (10 unique shader modes)
  const skyMat = createProceduralSkyMaterial(arena);
  group.add(new THREE.Mesh(new THREE.SphereGeometry(275, 32, 24), skyMat));

  // 2. Modular PBR Temple Material Set
  const mats = createTempleMaterialSet(arena, maxAnisotropy);

  // 3. Animated Moat / Ocean Shaders
  let moatMaterial: THREE.Material | undefined;
  let moatOuterOffset: number | undefined;
  let moatDepth: number | undefined;
  let moatColor: string | undefined;
  let moatY: number | undefined;

  if (arena.themeKind === 'sacred_hearth') {
    const lava = createLavaMaterial('#2a0d0a', '#f97316', '#fef08a');
    moatMaterial = lava.material;
    moatOuterOffset = 9.2;
    moatDepth = 3.2;
    moatColor = '#2b0d0a';
    moatY = -1.18;
    updaters.push((_dt, t) => lava.updateTime(t));
  } else if (arena.themeKind === 'krauncha_peak') {
    const lava = createLavaMaterial('#280814', '#e11d48', '#fecdd3');
    moatMaterial = lava.material;
    moatOuterOffset = 6.8;
    moatDepth = 3.2;
    moatColor = '#240710';
    moatY = -1.18;
    updaters.push((_dt, t) => lava.updateTime(t));
  } else if (arena.themeKind === 'dawn_meadow') {
    const water = createSacredWaterMaterial('#0f4c5c', '#fde68a', 0.9);
    moatMaterial = water.material;
    moatOuterOffset = 8.4;
    moatDepth = 2.0;
    moatColor = '#0b2d36';
    moatY = -1.04;
    updaters.push((_dt, t) => water.updateTime(t));
  } else if (arena.themeKind === 'alakapuri_gold') {
    const water = createSacredWaterMaterial('#064e3b', '#6ee7b7', 0.9);
    moatMaterial = water.material;
    moatOuterOffset = 8.4;
    moatDepth = 2.0;
    moatColor = '#052e23';
    moatY = -1.04;
    updaters.push((_dt, t) => water.updateTime(t));
  } else if (arena.themeKind === 'cosmic_ocean') {
    const oceanGeo = new THREE.PlaneGeometry(460, 460, 72, 72);
    oceanGeo.rotateX(-Math.PI / 2);
    const ocean = createOceanHorizonMaterial('#0c4a6e', '#67e8f9');
    const oceanMesh = new THREE.Mesh(oceanGeo, ocean.material);
    oceanMesh.position.y = -0.85;
    oceanMesh.receiveShadow = true;
    group.add(oceanMesh);
    updaters.push((_dt, t) => ocean.updateTime(t));
  }

  // 4. Sculpted Horizon Terrain
  const terrain = buildHorizonTerrain({
    profile: cfg.profile,
    arenaRadius: R,
    groundColor: arena.groundColor,
    stoneColor: arena.stoneColor,
    accentColor: arena.accentColor,
    hemiGroundColor: arena.hemiGroundColor,
    moatMaterial,
    moatOuterOffset,
    moatDepth,
    moatColor,
    moatY,
    seed: cfg.seed,
  });
  group.add(terrain.group);

  for (const islet of terrain.floatingIslets) {
    animated.push({
      obj: islet.obj,
      speed: islet.speed,
      kind: 'bob',
      baseY: islet.baseY,
      phase: islet.phase,
      amp: 0.72,
    });
  }

  // 5. Stepped Adhishthana Sanctuary Plinth & Playable Mandala Floor (flush at y = 0)
  // Circumscribe polygonal courts so the flat polygon fully contains the circular combat arena R.
  const isPolygonal = cfg.segments < 32;
  const plinthRadius = isPolygonal
    ? (R + cfg.padMargin) / Math.cos(Math.PI / cfg.segments)
    : R;
  const plinthRotationY = isPolygonal ? Math.PI / cfg.segments : 0;

  const floorTex = createArenaFloorTexture(
    arena.groundColor,
    arena.accentColor,
    maxAnisotropy,
    arena.themeKind
  );
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: getArenaFloorBumpTexture(arena.themeKind),
    bumpScale: cfg.floorBumpScale,
    roughness: cfg.floorRoughness,
    metalness: cfg.floorMetalness,
  });
  group.add(
    buildSteppedPlinth({
      radius: plinthRadius,
      floorMaterial: floorMat,
      mats,
      segments: cfg.segments,
      skirtDepth: 3.1,
      runeRadius: R,
      plinthRotationY,
    })
  );

  // 6. Bespoke 10-Realm Architecture & Signature Landmarks
  const groundAt = (r: number, a: number, sink = 0.18) =>
    terrain.sampleHeight(Math.cos(a) * r, Math.sin(a) * r) - sink;

  buildRealmArchitecture({
    group,
    arena,
    radius: R,
    plinthRadius,
    mats,
    terrain,
    animated,
    updaters,
    groundAt,
    placeRadial,
  });

  // 7. Instanced Ambient Realm Motes (7 atmospheric styles)
  const { mesh: moteMesh, motes, style: moteStyle } = buildMoteSystem(R, cfg);
  group.add(moteMesh);
  const moteCount = motes.length;

  let nextFlashTime = 4.5;
  let flashLevel = 0;

  const update = (dt: number, elapsed: number) => {
    skyMat.uniforms.uTime.value = elapsed;

    if (cfg.hasLightning) {
      if (elapsed >= nextFlashTime) {
        flashLevel = 1.0;
        nextFlashTime = elapsed + 5.2 + Math.random() * 5.5;
      }
      flashLevel = Math.max(0, flashLevel - dt * 3.8);
      skyMat.uniforms.uLightning.value = flashLevel;
    }

    for (let i = 0; i < updaters.length; i++) {
      updaters[i](dt, elapsed);
    }

    for (let i = 0; i < animated.length; i++) {
      const p = animated[i];
      if (p.kind === 'spinY') {
        p.obj.rotation.y += p.speed * dt;
      } else if (p.kind === 'spinZ') {
        p.obj.rotation.z += p.speed * dt;
      } else if (p.kind === 'bob') {
        p.obj.position.y = p.baseY + Math.sin(elapsed * p.speed + p.phase) * (p.amp ?? 0.52);
      } else if (p.kind === 'flicker') {
        p.obj.scale.y = 0.84 + Math.sin(elapsed * p.speed + p.phase * 1.9) * 0.24;
        p.obj.scale.x = 0.92 + Math.cos(elapsed * (p.speed * 0.8) + p.phase) * 0.1;
        p.obj.scale.z = 0.92 + Math.sin(elapsed * (p.speed * 0.7) + p.phase) * 0.1;
      } else if (p.kind === 'swayZ') {
        p.obj.rotation.z = Math.sin(elapsed * p.speed + p.phase) * (p.amp ?? 0.14);
      }
    }

    for (let i = 0; i < moteCount; i++) {
      const m = motes[i];
      if (moteStyle === 'wind') {
        m.angle += dt * (0.28 + (i % 5) * 0.06);
        m.x = Math.cos(m.angle) * m.orbitR;
        m.z = Math.sin(m.angle) * m.orbitR;
        m.y += Math.sin(elapsed * 1.8 + m.phase) * 0.55 * dt;
        _dummy.position.set(m.x, m.y, m.z);
        _dummy.rotation.set(0, -m.angle, 0);
      } else {
        m.y += m.vy * dt;
        const swayAmp = moteStyle === 'petals' ? 1.15 : moteStyle === 'wisps' ? 0.85 : 0.42;
        m.x += (m.vx + Math.sin(elapsed * 1.1 + m.phase) * swayAmp) * dt;
        m.z += (m.vz + Math.cos(elapsed * 0.9 + m.phase) * swayAmp) * dt;

        if ((moteStyle === 'rain' || moteStyle === 'petals') && m.y < 0.2) {
          m.y = 17.5 + (i % 4);
        } else if (moteStyle !== 'rain' && moteStyle !== 'petals' && m.y > 17) {
          m.y = 0.4;
        }
        if (Math.hypot(m.x, m.z) > R + 9) {
          m.x *= -0.76;
          m.z *= -0.76;
        }
        _dummy.position.set(m.x, m.y, m.z);
        if (moteStyle === 'rain') {
          _dummy.rotation.set(0, 0, 0.085);
        } else if (moteStyle === 'petals') {
          _dummy.rotation.set(elapsed * 1.9 + m.phase, elapsed * 1.3, Math.sin(elapsed + m.phase) * 0.9);
        } else {
          _dummy.rotation.set(0, elapsed + m.phase, 0);
        }
      }
      _dummy.scale.setScalar(m.size);
      _dummy.updateMatrix();
      moteMesh.setMatrixAt(i, _dummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
  };

  return { group, skyMat, update };
}
