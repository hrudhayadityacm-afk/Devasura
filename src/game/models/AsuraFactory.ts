import * as THREE from 'three';
import type { AsuraRole } from '../../types/game';
import {
  createAsuraArmorMaterial,
  createAsuraSkinMaterial,
  createClothMaterial,
  createEmissiveGlowMaterial,
  createEyeIrisMaterial,
  createGemMaterial,
  createHairMaterial,
  createHornMaterial,
  createIvoryMaterial,
  createLeatherMaterial,
  createLipMaterial,
  createOrnateGoldMaterial,
  createScleraMaterial,
  createSerpentScaleMaterial,
} from '../rendering/Materials';
import { getHideBumpTexture } from '../rendering/ProceduralTextures';
import {
  buildArticulatedHand,
  buildRealisticEye,
  buildSculptedEar,
  buildSculptedFoot,
  createAnatomicalLimbGeometry,
  createAnatomicalNeckGeometry,
  createLotusPetalGeometry,
  createRibbonGeometry,
  createSculptedHeadGeometry,
  createSculptedTorsoGeometry,
  createTaperedTubeGeometry,
  weldSphereSeamNormals,
  type LimbKind,
} from './SculptHelpers';

let asuraInstanceCounter = 0;

export interface AsuraAnimState {
  lastTime: number;
  walkPhase: number;
  moveBlend: number;
  torsoX: number;
  torsoY: number;
  torsoZ: number;
  headX: number;
  headY: number;
  lArmX: number;
  lArmZ: number;
  lElbX: number;
  rArmX: number;
  rArmZ: number;
  rElbX: number;
  lLegX: number;
  rLegX: number;
  lShinX: number;
  rShinX: number;
  bodyY: number;
  jawX: number;
}

export interface AsuraRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightArm: THREE.Group;
  rightForearm?: THREE.Group;
  extraLeftArm?: THREE.Group;
  extraRightArm?: THREE.Group;
  leftLeg: THREE.Group;
  leftShin?: THREE.Group;
  rightLeg: THREE.Group;
  rightShin?: THREE.Group;
  loinPivot?: THREE.Group;
  jawPivot?: THREE.Group;
  tonguePivot?: THREE.Group;
  hoodPivot?: THREE.Group;
  eyelids: THREE.Group[];
  hairPivots: THREE.Group[];
  shieldMesh?: THREE.Object3D;
  shieldEmblemMat?: THREE.MeshStandardMaterial;
  wingsGroup?: THREE.Group;
  phase3Ring?: THREE.Mesh;
  serpentSegments: THREE.Group[];
  spinParts?: THREE.Object3D[];
  capePivot?: THREE.Object3D;
  shadowPlane?: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  baseGlowColor: THREE.Color;
  radius: number;
  height: number;
  scale: number;
  role: AsuraRole;
  isVritra: boolean;
  phaseOffset: number;
  animState: AsuraAnimState;
}

function buildAsuraLimb(
  kind: LimbKind,
  length: number,
  rTop: number,
  rMid: number,
  rBot: number,
  mat: THREE.Material,
  sx: number
): THREE.Mesh {
  const geo = createAnatomicalLimbGeometry(kind, length, rTop, rMid, rBot, sx, true);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gauss(x: number, s: number): number {
  const k = x / s;
  return Math.exp(-0.5 * k * k);
}

function sampleBlink(time: number, seed: number): number {
  const cycle = 4.1 + Math.sin(seed * 1.9 + Math.floor(time / 8.5)) * 0.85;
  const phase = (time + seed) % cycle;
  if (phase > 0.14) return 0;
  return Math.sin((phase / 0.14) * Math.PI);
}

/**
 * Builds a continuously sculpted organic dragon cranium/upper snout for Vritra
 * by deforming a back-seamed sphere (replacing flat-sided extruded slabs).
 */
function createDragonSkullGeometry(): THREE.BufferGeometry {
  const segU = 30;
  const segV = 22;
  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const front = smoothstep(-0.15, 0.92, nz);
    const snoutT = smoothstep(0.18, 0.98, nz);
    const top = smoothstep(-0.2, 0.65, ny);

    // Elongate dramatically forward into a tapering serpentine snout
    let z = nz * (nz > 0 ? 1.46 : 0.48);
    let x = nx * THREE.MathUtils.lerp(0.54, 0.22, snoutT * 0.88);
    let y = ny * THREE.MathUtils.lerp(0.42, 0.17, snoutT * 0.82);

    // Flatten underside slightly into arched upper jaw & palate line
    if (ny < 0) {
      y *= 0.48;
      y += snoutT * 0.04;
    }

    // Flared crocodilian/cobra muzzle swelling right at the tip
    const muzzleFlare = gauss(nz - 0.88, 0.12) * smoothstep(0.4, 0.8, nz);
    x += Math.sign(nx) * muzzleFlare * 0.065;
    y += muzzleFlare * top * 0.045;

    // Prominent swept-back supraorbital brow ridges overhanging the eye sockets
    const brow = gauss(nz - 0.44, 0.18) * gauss(Math.abs(nx) - 0.56, 0.22) * smoothstep(0.12, 0.55, ny);
    x += Math.sign(nx) * brow * 0.13;
    y += brow * 0.11;

    // Concave lateral eye sockets just beneath the brow ridge
    const orbit = gauss(nz - 0.52, 0.14) * gauss(Math.abs(nx) - 0.68, 0.2) * gauss(ny - 0.12, 0.18);
    x -= Math.sign(nx) * orbit * 0.11;

    // Central raised nasal ridge & twin subtle nostril bosses
    const ridge = gauss(nx, 0.18) * front * smoothstep(0.25, 0.85, ny);
    y += ridge * 0.055;
    const nostBoss = gauss(nz - 0.86, 0.08) * gauss(Math.abs(nx) - 0.28, 0.12) * top;
    y += nostBoss * 0.04;

    // Broad muscular jaw-hinge cheeks at rear cranium
    const cheek = gauss(nz - 0.08, 0.24) * smoothstep(0.45, 0.9, Math.abs(nx)) * gauss(ny + 0.05, 0.35);
    x += Math.sign(nx) * cheek * 0.12;

    // Crown arch dip behind brow
    y += gauss(nz - 0.14, 0.22) * gauss(nx, 0.4) * top * 0.08;
    // Slight predatory upward curve on snout tip
    y += snoutT * snoutT * 0.04;
    z += brow * 0.04;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

/**
 * Builds a tapered organic lower mandible for Vritra's hinged snapping jaw.
 */
function createDragonJawGeometry(): THREE.BufferGeometry {
  const segU = 22;
  const segV = 14;
  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const t = smoothstep(-0.2, 0.98, nz);
    const z = nz * (nz > 0 ? 1.28 : 0.3);
    const x = nx * THREE.MathUtils.lerp(0.42, 0.15, t * 0.9);
    let y = ny * THREE.MathUtils.lerp(0.16, 0.085, t * 0.78);
    // Flatten & gently scoop top surface for the tongue bed
    if (ny > 0) {
      y *= 0.34;
      y -= gauss(nx, 0.45) * t * 0.04;
    }
    // Slight fierce jutting chin keel at tip
    y -= gauss(nz - 0.88, 0.12) * smoothstep(0.1, -0.7, ny) * 0.055;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

function buildSerratedBlade(
  scale: number,
  bladeMat: THREE.Material,
  hiltMat: THREE.Material,
  glowMat: THREE.Material,
  isGreat = false
): THREE.Group {
  const g = new THREE.Group();
  const hilt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036 * scale, 0.044 * scale, 0.42 * scale, 8),
    hiltMat
  );
  hilt.position.y = -0.18 * scale;
  g.add(hilt);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.068 * scale, 0), glowMat);
  pommel.position.y = -0.4 * scale;
  g.add(pommel);

  for (const sx of [-1, 1]) {
    const gc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sx * (isGreat ? 0.24 : 0.16) * scale, 0.02 * scale, 0),
      new THREE.Vector3(sx * (isGreat ? 0.3 : 0.2) * scale, 0.14 * scale, 0),
    ]);
    g.add(new THREE.Mesh(createTaperedTubeGeometry(gc, 7, 0.032 * scale, 0.008 * scale, 6), hiltMat));
  }

  const w = isGreat ? 1.38 : 1.05;
  const h = isGreat ? 1.24 : 1.05;
  const shape = new THREE.Shape();
  shape.moveTo(-0.06 * w * scale, 0);
  shape.lineTo(0.095 * w * scale, 0);
  shape.lineTo(0.115 * w * scale, 0.22 * h * scale);
  shape.lineTo(0.075 * w * scale, 0.36 * h * scale);
  shape.lineTo(0.135 * w * scale, 0.62 * h * scale);
  shape.lineTo(0.065 * w * scale, 0.84 * h * scale);
  shape.lineTo(0.0, 1.18 * h * scale);
  shape.lineTo(-0.085 * w * scale, 0.86 * h * scale);
  shape.lineTo(-0.055 * w * scale, 0.45 * h * scale);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026 * scale,
    bevelEnabled: true,
    bevelThickness: 0.014 * scale,
    bevelSize: 0.012 * scale,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.013 * scale);
  const blade = new THREE.Mesh(geo, bladeMat);
  blade.castShadow = true;
  g.add(blade);

  const fuller = new THREE.Mesh(new THREE.ConeGeometry(0.022 * w * scale, 0.82 * h * scale, 4), glowMat);
  fuller.scale.set(1, 1, 0.65);
  fuller.position.set(0.01 * scale, 0.46 * h * scale, 0);
  g.add(fuller);
  return g;
}

function buildWarAxe(
  scale: number,
  bladeMat: THREE.Material,
  hiltMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * scale, 0.044 * scale, 1.38 * scale, 8), hiltMat);
  shaft.position.y = 0.36 * scale;
  shaft.castShadow = true;
  g.add(shaft);

  for (const sx of [-1, 1]) {
    const axe = new THREE.Mesh(createLotusPetalGeometry(0.32 * scale, 0.56 * scale, 0.022 * scale), bladeMat);
    axe.position.set(sx * 0.02 * scale, 0.78 * scale, 0);
    axe.rotation.z = (-sx * Math.PI) / 2;
    axe.castShadow = true;
    g.add(axe);
  }
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05 * scale, 0.32 * scale, 6), glowMat);
  spike.position.y = 1.18 * scale;
  g.add(spike);
  return g;
}

function buildAbyssalTrident(
  scale: number,
  metalMat: THREE.Material,
  trimMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038 * scale, 0.046 * scale, 1.9 * scale, 10), trimMat);
  shaft.position.y = 0.52 * scale;
  shaft.castShadow = true;
  g.add(shaft);

  const center = new THREE.Mesh(createLotusPetalGeometry(0.18 * scale, 0.68 * scale, 0.028 * scale), glowMat);
  center.position.y = 1.36 * scale;
  g.add(center);

  for (const sx of [-1, 1]) {
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.34 * scale, 0),
      new THREE.Vector3(sx * 0.28 * scale, 1.44 * scale, 0),
      new THREE.Vector3(sx * 0.34 * scale, 1.88 * scale, 0),
      new THREE.Vector3(sx * 0.24 * scale, 2.02 * scale, 0),
    ]);
    g.add(new THREE.Mesh(createTaperedTubeGeometry(pCurve, 10, 0.042 * scale, 0.008 * scale, 6), metalMat));
  }
  return g;
}

function buildTowerShield(
  scale: number,
  armorMat: THREE.Material,
  trimMat: THREE.Material,
  emblemMat: THREE.Material,
  hornMat: THREE.Material,
  isLeviathan: boolean
): THREE.Group {
  const sg = new THREE.Group();
  const w = (isLeviathan ? 0.66 : 0.56) * scale;
  const h = (isLeviathan ? 0.92 : 0.78) * scale;
  const shape = new THREE.Shape();
  shape.moveTo(0, h * 0.58);
  shape.quadraticCurveTo(w * 0.65, h * 0.52, w, h * 0.32);
  shape.quadraticCurveTo(w * 0.92, -h * 0.14, w * 0.52, -h * 0.42);
  shape.lineTo(0, -h * 0.62);
  shape.lineTo(-w * 0.52, -h * 0.42);
  shape.quadraticCurveTo(-w * 0.92, -h * 0.14, -w, h * 0.32);
  shape.quadraticCurveTo(-w * 0.65, h * 0.52, 0, h * 0.58);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.065 * scale,
    bevelEnabled: true,
    bevelThickness: 0.028 * scale,
    bevelSize: 0.025 * scale,
    bevelSegments: 2,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -0.032 * scale);
  const body = new THREE.Mesh(bodyGeo, armorMat);
  body.castShadow = true;
  sg.add(body);

  const vRib = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, h * 1.12, 0.05 * scale), trimMat);
  vRib.position.z = 0.048 * scale;
  sg.add(vRib);
  const hRib = new THREE.Mesh(new THREE.BoxGeometry(w * 1.75, 0.1 * scale, 0.05 * scale), trimMat);
  hRib.position.set(0, h * 0.12, 0.048 * scale);
  sg.add(hRib);

  const bossRing = new THREE.Mesh(new THREE.TorusGeometry(0.2 * scale, 0.036 * scale, 8, 16), trimMat);
  bossRing.position.set(0, h * 0.08, 0.068 * scale);
  sg.add(bossRing);
  const bossGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.17 * scale, 0), emblemMat);
  bossGem.scale.set(0.95, 1.18, 0.58);
  bossGem.position.set(0, h * 0.08, 0.08 * scale);
  sg.add(bossGem);

  for (const [px, py, rz] of [
    [-w * 0.9, h * 0.34, 0.65],
    [w * 0.9, h * 0.34, -0.65],
    [0, -h * 0.66, Math.PI],
    [0, h * 0.62, 0],
  ]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.24 * scale, 5), hornMat);
    sp.position.set(px, py, 0.04 * scale);
    sp.rotation.z = rz;
    sg.add(sp);
  }
  return sg;
}

function buildDragonWing(
  sx: number,
  span: number,
  height: number,
  membraneMat: THREE.Material,
  boneMat: THREE.Material,
  veinMat: THREE.Material
): THREE.Group {
  const wg = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(sx * span * 0.24, height * 0.56, sx * span * 0.44, height * 0.62);
  shape.quadraticCurveTo(sx * span * 0.76, height * 0.52, sx * span * 1.04, height * 0.28);
  shape.quadraticCurveTo(sx * span * 0.82, -height * 0.04, sx * span * 0.74, -height * 0.46);
  shape.quadraticCurveTo(sx * span * 0.54, -height * 0.22, sx * span * 0.4, -height * 0.58);
  shape.quadraticCurveTo(sx * span * 0.22, -height * 0.28, sx * span * 0.12, -height * 0.5);
  shape.quadraticCurveTo(sx * span * 0.04, -height * 0.3, 0, -height * 0.34);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i)) / span;
    const y = pos.getY(i) / height;
    pos.setZ(i, -x * x * span * 0.16 + Math.sin(x * Math.PI) * 0.2 - y * 0.1);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const mem = new THREE.Mesh(geo, membraneMat);
  mem.castShadow = true;
  wg.add(mem);

  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.02),
    new THREE.Vector3(sx * span * 0.24, height * 0.46, 0.12),
    new THREE.Vector3(sx * span * 0.44, height * 0.62, 0.1),
    new THREE.Vector3(sx * span * 1.04, height * 0.28, -span * 0.16),
  ]);
  wg.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(armCurve, 14, 0.115, 0.02, 7, { ridgeAmp: 0.009, ridgeFreq: 8 }),
      boneMat
    )
  );

  // Sculpted anatomical wing-knuckle joints (shoulder, elbow, carpal wrist)
  for (const [kx, ky, kz, kr] of [
    [0, 0, 0.02, 0.135],
    [sx * span * 0.24, height * 0.46, 0.12, 0.105],
    [sx * span * 0.44, height * 0.62, 0.1, 0.115],
  ]) {
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(kr, 8, 6), boneMat);
    knuckle.position.set(kx, ky, kz);
    wg.add(knuckle);
  }

  const spurCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx * span * 0.44, height * 0.62, 0.1),
    new THREE.Vector3(sx * span * 0.41, height * 0.82, 0.24),
    new THREE.Vector3(sx * span * 0.34, height * 0.92, 0.34),
  ]);
  wg.add(new THREE.Mesh(createTaperedTubeGeometry(spurCurve, 6, 0.058, 0.009, 6), boneMat));

  const ribs: Array<[number, number, number]> = [
    [sx * span * 0.74, -height * 0.46, -span * 0.04],
    [sx * span * 0.4, -height * 0.58, 0.08],
    [sx * span * 0.12, -height * 0.5, 0.06],
  ];
  for (const [rx, ry, rz] of ribs) {
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * span * 0.44, height * 0.62, 0.1),
      new THREE.Vector3(
        THREE.MathUtils.lerp(sx * span * 0.44, rx, 0.55),
        THREE.MathUtils.lerp(height * 0.62, ry, 0.5),
        rz + 0.12
      ),
      new THREE.Vector3(rx, ry, rz),
    ]);
    wg.add(new THREE.Mesh(createTaperedTubeGeometry(rCurve, 8, 0.052, 0.011, 6), boneMat));
    wg.add(new THREE.Mesh(createTaperedTubeGeometry(rCurve, 8, 0.015, 0.005, 4), veinMat));
  }
  return wg;
}

function buildAsuraPauldron(
  sx: number,
  scale: number,
  armorMat: THREE.Material,
  trimMat: THREE.Material,
  hornMat: THREE.Material,
  glowMat: THREE.Material,
  isHeavy: boolean
): THREE.Group {
  const g = new THREE.Group();
  const r = (isHeavy ? 0.25 : 0.21) * scale;
  for (let tier = 0; tier < (isHeavy ? 3 : 2); tier++) {
    const tr = r * (1.0 - tier * 0.1);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(tr, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      tier % 2 === 0 ? armorMat : trimMat
    );
    dome.scale.set(1.24, 0.78, 1.08);
    dome.position.set(sx * tier * 0.03 * scale, -tier * 0.075 * scale, 0);
    dome.castShadow = true;
    g.add(dome);
  }
  const spCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx * r * 0.45, r * 0.52, 0),
    new THREE.Vector3(sx * r * 0.92, r * 1.15, -0.04 * scale),
    new THREE.Vector3(sx * r * 1.18, r * (isHeavy ? 2.15 : 1.65), 0.08 * scale),
  ]);
  g.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(spCurve, 8, 0.058 * scale, 0.01 * scale, 6, {
        ridgeAmp: 0.008 * scale,
        ridgeFreq: 6,
      }),
      hornMat
    )
  );
  const spikeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.062 * scale, 0.018 * scale, 6, 12), trimMat);
  spikeCollar.position.set(sx * r * 0.45, r * 0.52, 0);
  spikeCollar.rotation.set(Math.PI / 2, -sx * 0.5, 0);
  g.add(spikeCollar);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048 * scale, 0), glowMat);
  gem.position.set(sx * r * 1.12, -0.02 * scale, 0.06 * scale);
  g.add(gem);
  return g;
}

export function createAsuraRig(
  role: AsuraRole,
  contactShadowTex?: THREE.CanvasTexture
): AsuraRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const hitFlashMaterials: THREE.MeshStandardMaterial[] = [];
  const spinParts: THREE.Object3D[] = [];
  const eyelids: THREE.Group[] = [];
  const hairPivots: THREE.Group[] = [];

  const isVritra = role === 'boss_vritra';
  const isTarakasura = role === 'boss_tarakasura';
  const isMiniboss = role === 'miniboss';
  const isCaptain = role === 'captain';
  const isShield = role === 'shield';
  const isCaster = role === 'caster' || role === 'summoner';
  const isGrunt = role === 'grunt';

  const scale = isVritra
    ? 1.85
    : isTarakasura
    ? 1.78
    : isMiniboss
    ? 1.52
    : isCaptain
    ? 1.28
    : isShield
    ? 1.16
    : 1.0;

  const armorHex = isVritra
    ? '#102442'
    : isTarakasura
    ? '#3b101e'
    : isMiniboss
    ? '#103b54'
    : isCaster
    ? '#341763'
    : isCaptain
    ? '#2e1a26'
    : '#262332';

  const trimHex = isVritra
    ? '#4f7ca6'
    : isTarakasura
    ? '#c48628'
    : isMiniboss
    ? '#856939'
    : isCaster
    ? '#8d66b5'
    : '#9b5c24';

  const glowHex = isVritra
    ? '#38bdf8'
    : isTarakasura
    ? '#fb7185'
    : isMiniboss
    ? '#22d3ee'
    : role === 'summoner'
    ? '#c084fc'
    : role === 'caster'
    ? '#a855f7'
    : '#f97316';

  const irisHex = isVritra
    ? '#38bdf8'
    : isTarakasura
    ? '#f43f5e'
    : isMiniboss
    ? '#22d3ee'
    : isCaster
    ? '#c084fc'
    : isCaptain
    ? '#f59e0b'
    : '#ea580c';

  const skinHex = isVritra
    ? '#1e3554'
    : isTarakasura
    ? '#66292e'
    : isMiniboss
    ? '#284d59'
    : isCaster
    ? '#4e3a59'
    : isCaptain
    ? '#562b2d'
    : '#5d3836';

  const armorMat = createAsuraArmorMaterial(armorHex, trimHex);
  const bronzeTrim = createOrnateGoldMaterial(trimHex, 0.016);
  bronzeTrim.metalness = 0.78;
  const skinMat = createAsuraSkinMaterial(skinHex);
  const skinSculptMat = createAsuraSkinMaterial(skinHex, { vertexColors: true });
  const earInnerCol = new THREE.Color(skinHex).multiplyScalar(0.5);
  const earInnerMat = new THREE.MeshStandardMaterial({ color: earInnerCol, roughness: 0.84, metalness: 0.0 });
  const lipMat = createLipMaterial(skinHex, true);
  const mouthInteriorMat = new THREE.MeshStandardMaterial({
    color: '#1a0609',
    roughness: 0.24,
    metalness: 0.0,
  });
  const scleraMat = createScleraMaterial(isMiniboss ? '#1b2930' : '#2a1d1f', true);
  const irisMat = createEyeIrisMaterial(irisHex, isVritra ? 'dragon' : 'asura', isVritra ? 0.92 : 0.85);
  const hairMat = createHairMaterial(
    isMiniboss ? '#0d1b22' : isTarakasura ? '#14090c' : '#120f14',
    isMiniboss ? '#2a5566' : isTarakasura ? '#521b24' : '#332422'
  );
  const lashMat = new THREE.MeshStandardMaterial({ color: '#090709', roughness: 0.65, metalness: 0.0 });
  const leatherMat = createLeatherMaterial(isMiniboss ? '#1e282e' : isTarakasura ? '#241216' : '#2a1b14');
  const hornMat = createHornMaterial(isVritra ? '#101826' : '#1d171f');
  const ivoryMat = createIvoryMaterial();
  const glowMat = createEmissiveGlowMaterial(glowHex, 1.4);
  const gemMat = createGemMaterial(glowHex, 0.56);
  const clothMat = createClothMaterial(
    isTarakasura ? '#6e191b' : isMiniboss ? '#0f384e' : isCaster ? '#350a59' : '#3c1b24',
    trimHex
  );
  hitFlashMaterials.push(armorMat, skinMat, skinSculptMat, bronzeTrim);

  const serpentSegments: THREE.Group[] = [];
  const torso = new THREE.Group();
  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  let leftForearm: THREE.Group | undefined;
  let rightForearm: THREE.Group | undefined;
  let extraLeftArm: THREE.Group | undefined;
  let extraRightArm: THREE.Group | undefined;
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  let leftShin: THREE.Group | undefined;
  let rightShin: THREE.Group | undefined;
  let loinPivot: THREE.Group | undefined;
  let jawPivot: THREE.Group | undefined;
  let tonguePivot: THREE.Group | undefined;
  let hoodPivot: THREE.Group | undefined;
  let shieldMesh: THREE.Object3D | undefined;
  let shieldEmblemMat: THREE.MeshStandardMaterial | undefined;
  let wingsGroup: THREE.Group | undefined;
  let phase3Ring: THREE.Mesh | undefined;
  let capePivot: THREE.Object3D | undefined;

  if (isVritra) {
    // Vritra — Cosmic Naga-Dragon Sovereign
    const dragonScaleMat = createSerpentScaleMaterial('#132f52', '#38bdf8');
    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: '#6f91ab',
      bumpMap: getHideBumpTexture(),
      bumpScale: 0.018,
      roughness: 0.54,
      metalness: 0.14,
      emissive: new THREE.Color('#000000'),
    });
    const tongueMat = new THREE.MeshPhysicalMaterial({
      color: '#5c1d2e',
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const ocellusDarkMat = new THREE.MeshStandardMaterial({
      color: '#071222',
      roughness: 0.65,
      metalness: 0.1,
    });
    hitFlashMaterials.push(dragonScaleMat, bellyMat);

    torso.position.y = 1.95;
    bodyGroup.add(torso);

    // Muscular anatomically sculpted serpent-dragon chest (vertexColors stays false on dragonScaleMat)
    const chestGeo = createSculptedTorsoGeometry({
      height: 2.32,
      waistRadius: 0.86,
      chestRadius: 1.18,
      shoulderRadius: 1.22,
      depthScale: 0.84,
      isAsura: true,
      muscleDef: 1.2,
      widthSegs: 28,
      heightSegs: 20,
    });
    chestGeo.translate(0, -1.04, 0);
    const chest = new THREE.Mesh(chestGeo, dragonScaleMat);
    chest.castShadow = true;
    chest.receiveShadow = true;
    torso.add(chest);

    // Overlapping ventral armor scutes along sternum & belly
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const scute = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72 + Math.sin(t * Math.PI) * 0.18, 0.78, 0.26, 16, 1, false, -0.82, 1.64),
        bellyMat
      );
      scute.position.set(0, -0.78 + i * 0.34, 0.28 + Math.sin(t * Math.PI) * 0.14);
      scute.castShadow = true;
      torso.add(scute);
    }

    // Recessed spinning storm-core framed by sculpted bronze rib-cage
    const coreSocket = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 8, 18), bronzeTrim);
    coreSocket.position.set(0, 0.34, 0.92);
    torso.add(coreSocket);
    const stormCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), glowMat);
    stormCore.scale.set(0.95, 1.25, 0.55);
    stormCore.position.set(0, 0.34, 0.9);
    torso.add(stormCore);
    spinParts.push(stormCore);

    for (let r = 0; r < 3; r++) {
      const ry = 0.04 + r * 0.28;
      for (const sx of [-1, 1]) {
        const ribC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.98, ry + 0.08, 0.22),
          new THREE.Vector3(sx * 0.7, ry - 0.04, 0.84),
          new THREE.Vector3(sx * 0.22, ry - 0.08, 1.08),
        ]);
        torso.add(new THREE.Mesh(createTaperedTubeGeometry(ribC, 8, 0.09, 0.025, 6), bronzeTrim));
      }
    }

    head.position.set(0, 1.48, 0.34);
    torso.add(head);

    // Undulating flared concave ribbed Cobra Hood on its own pivot
    hoodPivot = new THREE.Group();
    hoodPivot.position.set(0, 0.08, -0.44);
    head.add(hoodPivot);

    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-0.58, -0.85);
    hoodShape.bezierCurveTo(-1.95, -0.15, -2.05, 0.92, -1.18, 1.32);
    hoodShape.quadraticCurveTo(0, 1.72, 1.18, 1.32);
    hoodShape.bezierCurveTo(2.05, 0.92, 1.95, -0.15, 0.58, -0.85);
    hoodShape.closePath();
    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
      curveSegments: 14,
    });
    const hPos = hoodGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const x = hPos.getX(i);
      const y = hPos.getY(i);
      hPos.setZ(i, hPos.getZ(i) + Math.min(0.46, x * x * 0.14) - y * 0.08);
    }
    hPos.needsUpdate = true;
    hoodGeo.computeVertexNormals();
    const hood = new THREE.Mesh(hoodGeo, dragonScaleMat);
    hood.castShadow = true;
    hood.receiveShadow = true;
    hoodPivot.add(hood);

    // Pale inner ventral hood lining for natural cobra depth contrast
    const innerHood = new THREE.Mesh(hoodGeo, bellyMat);
    innerHood.scale.set(0.84, 0.86, 0.45);
    innerHood.position.set(0, -0.04, 0.14);
    hoodPivot.add(innerHood);

    for (const sx of [-1, 1]) {
      for (const [ry, rx] of [
        [-0.3, 1.28],
        [0.2, 1.66],
        [0.72, 1.56],
        [1.14, 1.04],
      ]) {
        const ribC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.35, -0.33, 0.18),
          new THREE.Vector3(sx * rx * 0.65, ry * 0.72 - 0.08, 0.32),
          new THREE.Vector3(sx * rx, ry, 0.32 + rx * rx * 0.12),
        ]);
        hoodPivot.add(new THREE.Mesh(createTaperedTubeGeometry(ribC, 8, 0.072, 0.016, 6), bronzeTrim));
      }

      // Refined dark-rimmed cobra ocellus eye-spot markings
      const ocOuter = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), ocellusDarkMat);
      ocOuter.scale.set(0.76, 1.42, 0.18);
      ocOuter.position.set(sx * 0.98, 0.4, 0.42);
      ocOuter.rotation.y = -sx * 0.28;
      hoodPivot.add(ocOuter);
      const ocRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 16), bronzeTrim);
      ocRing.scale.set(0.76, 1.38, 0.5);
      ocRing.position.set(sx * 0.98, 0.4, 0.46);
      ocRing.rotation.y = -sx * 0.28;
      hoodPivot.add(ocRing);
      const ocCore = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), gemMat);
      ocCore.scale.set(0.68, 1.32, 0.32);
      ocCore.position.set(sx * 0.98, 0.4, 0.47);
      ocCore.rotation.y = -sx * 0.28;
      hoodPivot.add(ocCore);
    }

    // Continuously sculpted organic dragon skull (no flat-sided extrude!)
    const skull = new THREE.Mesh(createDragonSkullGeometry(), dragonScaleMat);
    skull.position.set(0, 0.2, 0.12);
    skull.castShadow = true;
    skull.receiveShadow = true;
    head.add(skull);

    // Wet dark palate lining the roof of the open mouth
    const palate = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mouthInteriorMat);
    palate.scale.set(0.86, 0.22, 2.1);
    palate.position.set(0, 0.07, 0.72);
    head.add(palate);

    // Hinged lower jaw pivot with organically sculpted mandible & flickering forked tongue
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.02, 0.12);
    jawPivot.rotation.x = 0.24;
    head.add(jawPivot);

    const jawMesh = new THREE.Mesh(createDragonJawGeometry(), bellyMat);
    jawMesh.position.set(0, -0.06, 0.0);
    jawMesh.castShadow = true;
    jawPivot.add(jawMesh);

    const jawBed = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), mouthInteriorMat);
    jawBed.scale.set(0.78, 0.16, 2.15);
    jawBed.position.set(0, 0.01, 0.56);
    jawPivot.add(jawBed);

    // Lower ivory fangs & smaller serrated teeth
    for (const sx of [-1, 1]) {
      for (let t = 0; t < 4; t++) {
        const tz = 0.44 + t * 0.2;
        const tx = sx * (0.24 - t * 0.036);
        const th = t === 3 ? 0.18 : 0.095 + t * 0.012;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.026, th, 5), ivoryMat);
        tooth.position.set(tx, th * 0.42, tz);
        tooth.rotation.x = -0.18;
        jawPivot.add(tooth);
      }
    }

    // Organic glossy crimson-slate forked serpent tongue (animated on tonguePivot!)
    tonguePivot = new THREE.Group();
    tonguePivot.position.set(0, 0.04, 0.52);
    jawPivot.add(tonguePivot);
    const tongueStem = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.02, 0.48),
      new THREE.Vector3(0, -0.05, 0.88),
    ]);
    tonguePivot.add(new THREE.Mesh(createTaperedTubeGeometry(tongueStem, 8, 0.042, 0.02, 6, { flattenN: 0.5 }), tongueMat));
    for (const sx of [-1, 1]) {
      const fork = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.05, 0.86),
        new THREE.Vector3(sx * 0.13, -0.09, 1.24),
      ]);
      tonguePivot.add(new THREE.Mesh(createTaperedTubeGeometry(fork, 5, 0.02, 0.004, 4, { flattenN: 0.5 }), tongueMat));
    }

    // Nasal dorsal ridge crest fins
    for (let c = 0; c < 3; c++) {
      const crest = new THREE.Mesh(createLotusPetalGeometry(0.13, 0.34 - c * 0.07, 0.036), bronzeTrim);
      crest.position.set(0, 0.58 - c * 0.11, 0.34 + c * 0.34);
      crest.rotation.x = -0.72;
      head.add(crest);
    }

    // Reptilian slit-pupil dragon eyes with scaly lids, dark recessed nostrils, upper fangs & ridged horns
    for (const sx of [-1, 1]) {
      const { group: eyeGrp, upperLid } = buildRealisticEye({
        radius: 0.145,
        sx,
        scleraMat,
        irisMat,
        lidMat: dragonScaleMat,
        lashMat,
        isAsura: true,
      });
      eyeGrp.position.set(sx * 0.36, 0.32, 0.78);
      eyeGrp.rotation.y = sx * 0.92;
      head.add(eyeGrp);
      eyelids.push(upperLid);

      // Dark recessed nostril cavity (no emissive bulb!)
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), mouthInteriorMat);
      nostril.scale.set(0.65, 0.58, 1.35);
      nostril.position.set(sx * 0.15, 0.3, 1.4);
      head.add(nostril);

      // Curved upper venom fangs + smaller serrated maxillary teeth
      for (const [fx, fz, fl] of [
        [0.19, 1.26, 0.38],
        [0.25, 0.92, 0.22],
      ]) {
        const fCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * fx, 0.12, fz),
          new THREE.Vector3(sx * fx * 0.96, 0.12 - fl * 0.55, fz - 0.04),
          new THREE.Vector3(sx * fx * 0.9, 0.12 - fl, fz - 0.12),
        ]);
        head.add(new THREE.Mesh(createTaperedTubeGeometry(fCurve, 7, 0.05, 0.007, 6), ivoryMat));
      }
      for (let t = 0; t < 4; t++) {
        const tz = 0.5 + t * 0.18;
        const tx = sx * (0.29 - t * 0.025);
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.11, 5), ivoryMat);
        tooth.rotation.x = Math.PI + 0.15;
        tooth.position.set(tx, 0.07, tz);
        head.add(tooth);
      }

      // Sweeping ridged primary & secondary horns with bronze base collars
      const hCollar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.04, 6, 14), bronzeTrim);
      hCollar.position.set(sx * 0.36, 0.54, 0.18);
      hCollar.rotation.set(Math.PI / 2.2, -sx * 0.45, 0);
      head.add(hCollar);

      const h1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.36, 0.54, 0.18),
        new THREE.Vector3(sx * 0.88, 1.18, -0.26),
        new THREE.Vector3(sx * 1.02, 1.84, -0.02),
        new THREE.Vector3(sx * 0.76, 2.22, 0.32),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(h1, 16, 0.145, 0.018, 8, { ridgeAmp: 0.02, ridgeFreq: 14 }),
          hornMat
        )
      );

      const h2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.42, 0.24, 0.24),
        new THREE.Vector3(sx * 0.86, 0.32, -0.08),
        new THREE.Vector3(sx * 1.08, 0.54, 0.08),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(h2, 10, 0.085, 0.014, 7, { ridgeAmp: 0.012, ridgeFreq: 8 }),
          hornMat
        )
      );
    }

    // 14 closely-interlocking elongated barrel-tapered serpentine segments (seamless continuous body!)
    const segCount = 14;
    for (let s = 0; s < segCount; s++) {
      const seg = new THREE.Group();
      const t = s / (segCount - 1);
      const rad = THREE.MathUtils.lerp(0.88, 0.18, Math.pow(t, 0.88));
      const len = THREE.MathUtils.lerp(1.08, 0.62, t);

      const bodyGeo = new THREE.CapsuleGeometry(rad, len * 0.55, 8, 14);
      bodyGeo.rotateX(Math.PI / 2);
      const body = new THREE.Mesh(bodyGeo, dragonScaleMat);
      body.scale.set(1.08, 0.82, 1.15);
      body.castShadow = true;
      body.receiveShadow = true;
      seg.add(body);

      // Ventral pale belly scute plate underneath each tail segment
      const vPlate = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.82, rad * 0.78, len * 0.72, 10), bellyMat);
      vPlate.rotation.x = Math.PI / 2;
      vPlate.scale.set(0.95, 1.0, 0.42);
      vPlate.position.y = -rad * 0.52;
      seg.add(vPlate);

      if (s % 2 === 0 && s < segCount - 1) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(rad * 0.9, 0.042 * (1 - t * 0.5), 6, 16, Math.PI * 1.15),
          bronzeTrim
        );
        band.rotation.z = -Math.PI * 0.08;
        band.position.y = rad * 0.14;
        seg.add(band);
      }

      const fin = new THREE.Mesh(
        createLotusPetalGeometry(0.16 * (1 - t * 0.45), (0.86 - t * 0.62), 0.038 * (1 - t * 0.4)),
        s % 3 === 0 ? gemMat : bronzeTrim
      );
      fin.position.set(0, rad * 0.66, 0);
      fin.rotation.x = -0.52;
      seg.add(fin);

      if (s === segCount - 1) {
        for (const sx of [-1, 1]) {
          const fluke = new THREE.Mesh(createLotusPetalGeometry(0.32, 0.98, 0.036), gemMat);
          fluke.position.set(0, 0.05, -0.35);
          fluke.rotation.x = -Math.PI / 2;
          fluke.rotation.z = sx * 0.58;
          seg.add(fluke);
        }
      }
      seg.position.set(Math.sin(s * 0.55) * 1.25, 0.56, -0.95 - s * 0.64);
      bodyGroup.add(seg);
      serpentSegments.push(seg);
    }

    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 0.86, -0.56);
    const wingMemMat = new THREE.MeshPhysicalMaterial({
      color: '#0c233e',
      emissive: '#075985',
      emissiveIntensity: 0.18,
      bumpMap: getHideBumpTexture(),
      bumpScale: 0.032,
      roughness: 0.58,
      metalness: 0.08,
      sheen: 0.45,
      sheenColor: new THREE.Color('#7dd3fc'),
      side: THREE.DoubleSide,
    });
    for (const sx of [-1, 1]) {
      const wing = buildDragonWing(sx, 3.6, 2.55, wingMemMat, hornMat, gemMat);
      wing.position.set(sx * 0.68, 0.16, 0);
      wing.rotation.y = -sx * 0.28;
      wingsGroup.add(wing);
    }
    torso.add(wingsGroup);

    phase3Ring = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.075, 8, 36), glowMat);
    phase3Ring.add(new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.045, 6, 30), bronzeTrim));
    const shardGeo = createLotusPetalGeometry(0.18, 0.62, 0.04);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sh = new THREE.Mesh(shardGeo, i % 2 === 0 ? glowMat : bronzeTrim);
      sh.position.set(Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0);
      sh.rotation.z = a - Math.PI / 2;
      phase3Ring.add(sh);
    }
    phase3Ring.position.set(0, 0.85, -0.45);
    phase3Ring.visible = false;
    torso.add(phase3Ring);

    // Articulated 2-segment muscular Vritra arms with 4-clawed dragon hands
    leftArm.position.set(-1.24, 0.58, 0.14);
    rightArm.position.set(1.24, 0.58, 0.14);
    ([-1, 1] as const).forEach((sx, idx) => {
      const arm = idx === 0 ? leftArm : rightArm;
      const delt = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), dragonScaleMat);
      arm.add(delt);
      arm.add(buildAsuraPauldron(sx, 1.85, dragonScaleMat, bronzeTrim, hornMat, gemMat, true));
      arm.add(buildAsuraLimb('upper_arm', 0.86, 0.27, 0.31, 0.22, dragonScaleMat, sx));
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), dragonScaleMat);
      elbow.position.y = -0.84;
      arm.add(elbow);

      const fore = new THREE.Group();
      fore.position.y = -0.84;
      arm.add(fore);
      fore.add(buildAsuraLimb('forearm', 0.78, 0.23, 0.23, 0.16, bellyMat, sx));
      const wrist = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 6, 14), bronzeTrim);
      wrist.rotation.x = Math.PI / 2;
      wrist.position.y = -0.62;
      fore.add(wrist);

      const clawHand = buildArticulatedHand(dragonScaleMat, 2.75, sx, 0.65, ivoryMat);
      clawHand.position.y = -0.76;
      fore.add(clawHand);

      if (idx === 0) leftForearm = fore;
      else rightForearm = fore;
      torso.add(arm);
    });
  } else {
    // Humanoid Asuras (Grunt, Caster, Shield, Summoner, Captain, Jalandhara, Tarakasura)
    const isHeavy = isShield || isMiniboss || isTarakasura || isCaptain;
    const bulkX = isShield ? 1.24 : isTarakasura ? 1.2 : isMiniboss ? 1.16 : isCaster ? 0.92 : 1.08;
    const bulkZ = isShield ? 1.12 : isTarakasura ? 1.08 : isCaster ? 0.88 : 0.98;
    const depthRatio = (isCaster ? 0.74 : 0.78) * (bulkZ / bulkX);

    torso.position.y = 1.04 * scale;
    bodyGroup.add(torso);

    // Continuous scarred muscular bare Asura torso (always underneath for authentic anatomical silhouette)
    const bareTorso = new THREE.Mesh(
      createSculptedTorsoGeometry({
        height: 0.72 * scale,
        waistRadius: 0.24 * scale * bulkX,
        chestRadius: 0.38 * scale * bulkX,
        shoulderRadius: 0.42 * scale * bulkX,
        depthScale: depthRatio,
        isAsura: true,
        muscleDef: isCaster ? 0.88 : 1.32,
        widthSegs: isTarakasura || isMiniboss ? 30 : 24,
        heightSegs: isTarakasura || isMiniboss ? 22 : 18,
      }),
      skinSculptMat
    );
    bareTorso.castShadow = true;
    bareTorso.receiveShadow = true;
    torso.add(bareTorso);

    // Thick muscular sculpted neck bridging hunched traps to skull
    const neck = new THREE.Mesh(
      createAnatomicalNeckGeometry(0.22 * scale, 0.1 * scale, 0.165 * scale, true),
      skinSculptMat
    );
    neck.position.set(0, 0.65 * scale, 0.015 * scale);
    neck.castShadow = true;
    neck.receiveShadow = true;
    torso.add(neck);

    // Role-authentic layered armor & material contrast (skin + leather + hammered iron + cloth)
    const zChest = 0.33 * bulkZ * scale;
    if (isGrunt) {
      // Bare scarred muscular warrior with pebble-grain leather X-harness & bronze medallion
      for (const sx of [-1, 1]) {
        const strapC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.26 * bulkX * scale, 0.66 * scale, 0.04 * scale),
          new THREE.Vector3(sx * 0.16 * bulkX * scale, 0.52 * scale, zChest * 0.92),
          new THREE.Vector3(0, 0.4 * scale, zChest * 1.02),
          new THREE.Vector3(-sx * 0.16 * bulkX * scale, 0.24 * scale, zChest * 0.84),
          new THREE.Vector3(-sx * 0.25 * bulkX * scale, 0.06 * scale, 0.06 * scale),
        ]);
        torso.add(
          new THREE.Mesh(
            createTaperedTubeGeometry(strapC, 12, 0.032 * scale, 0.028 * scale, 6, { flattenN: 0.42 }),
            leatherMat
          )
        );
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088 * scale, 0.02 * scale, 6, 14), bronzeTrim);
      ring.position.set(0, 0.4 * scale, zChest * 1.04);
      torso.add(ring);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065 * scale, 0), gemMat);
      gem.scale.set(0.92, 1.18, 0.5);
      gem.position.set(0, 0.4 * scale, zChest * 1.06);
      torso.add(gem);
    } else if (isCaptain) {
      // Asymmetric gladiator half-cuirass + diagonal leather strap + scarred right chest
      const halfGeo = new THREE.SphereGeometry(0.39 * scale, 18, 14, Math.PI * 0.05, Math.PI * 1.05, Math.PI * 0.18, Math.PI * 0.62);
      halfGeo.rotateY(-Math.PI * 0.45);
      const halfPlate = new THREE.Mesh(halfGeo, armorMat);
      halfPlate.scale.set(bulkX * 0.98, 1.02, depthRatio * 1.06);
      halfPlate.position.set(-0.04 * scale, 0.36 * scale, 0.04 * scale);
      halfPlate.castShadow = true;
      torso.add(halfPlate);

      const strapC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.28 * bulkX * scale, 0.66 * scale, 0.04 * scale),
        new THREE.Vector3(-0.12 * bulkX * scale, 0.48 * scale, zChest * 1.0),
        new THREE.Vector3(0.08 * bulkX * scale, 0.28 * scale, zChest * 0.9),
        new THREE.Vector3(0.25 * bulkX * scale, 0.06 * scale, 0.06 * scale),
      ]);
      torso.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(strapC, 12, 0.042 * scale, 0.036 * scale, 6, { flattenN: 0.42 }),
          leatherMat
        )
      );
      const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.085 * scale, 0.02 * scale, 6, 14), bronzeTrim);
      buckle.position.set(-0.04 * scale, 0.42 * scale, zChest * 1.05);
      torso.add(buckle);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062 * scale, 0), gemMat);
      gem.scale.set(0.9, 1.15, 0.5);
      gem.position.set(-0.04 * scale, 0.42 * scale, zChest * 1.08);
      torso.add(gem);
    } else if (isShield) {
      // Full heavy anatomical hammered iron cuirass + high bronze gorget
      const cuirass = new THREE.Mesh(
        createSculptedTorsoGeometry({
          height: 0.66 * scale,
          waistRadius: 0.25 * scale * bulkX,
          chestRadius: 0.39 * scale * bulkX,
          shoulderRadius: 0.42 * scale * bulkX,
          depthScale: depthRatio * 1.02,
          isAsura: true,
          isArmored: true,
          muscleDef: 0.85,
          widthSegs: 24,
          heightSegs: 18,
        }),
        armorMat
      );
      cuirass.position.y = 0.015 * scale;
      cuirass.castShadow = true;
      cuirass.receiveShadow = true;
      torso.add(cuirass);

      const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.24 * scale, 0.038 * scale, 8, 20), bronzeTrim);
      gorget.rotation.x = Math.PI / 2.25;
      gorget.position.set(0, 0.65 * scale, 0.04 * scale);
      torso.add(gorget);

      const coreBezel = new THREE.Mesh(new THREE.TorusGeometry(0.1 * scale, 0.022 * scale, 6, 14), bronzeTrim);
      coreBezel.position.set(0, 0.44 * scale, zChest * 1.1);
      torso.add(coreBezel);
      const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 * scale, 0), gemMat);
      coreGem.scale.set(0.92, 1.24, 0.52);
      coreGem.position.set(0, 0.44 * scale, zChest * 1.14);
      torso.add(coreGem);
    } else if (isCaster) {
      // Draped open-V mystic vestments revealing gaunt scarred upper chest + crossing stole
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29 * bulkX * scale, 0.25 * bulkX * scale, 0.34 * scale, 16),
        clothMat
      );
      wrap.scale.set(1, 1, depthRatio);
      wrap.position.y = 0.18 * scale;
      torso.add(wrap);

      for (const sx of [-1, 1]) {
        const stoleC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.24 * bulkX * scale, 0.68 * scale, -0.02 * scale),
          new THREE.Vector3(sx * 0.2 * bulkX * scale, 0.48 * scale, zChest * 0.94),
          new THREE.Vector3(sx * 0.05 * bulkX * scale, 0.26 * scale, zChest * 0.96),
        ]);
        torso.add(
          new THREE.Mesh(
            createTaperedTubeGeometry(stoleC, 10, 0.056 * scale, 0.044 * scale, 6, { flattenN: 0.32 }),
            clothMat
          )
        );
      }
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.072 * scale, 0), glowMat);
      clasp.scale.set(0.88, 1.25, 0.48);
      clasp.position.set(0, 0.3 * scale, zChest * 1.0);
      torso.add(clasp);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38 * scale, 0.26 * scale, 0.28 * scale, 14, 1, true, Math.PI * 0.4, Math.PI * 1.2),
        clothMat
      );
      collar.position.set(0, 0.72 * scale, -0.06 * scale);
      torso.add(collar);
    } else if (isMiniboss) {
      // Jalandhara: bare abyssal muscular chest + ribbed coral-bronze lower corset + ivory pearl war-garland
      const corset = new THREE.Mesh(
        createSculptedTorsoGeometry({
          height: 0.38 * scale,
          waistRadius: 0.25 * scale * bulkX,
          chestRadius: 0.32 * scale * bulkX,
          shoulderRadius: 0.33 * scale * bulkX,
          depthScale: depthRatio * 1.02,
          isAsura: true,
          isArmored: true,
          muscleDef: 0.65,
          widthSegs: 22,
          heightSegs: 14,
        }),
        armorMat
      );
      corset.position.y = 0.02 * scale;
      corset.castShadow = true;
      torso.add(corset);

      for (const sx of [-1, 1]) {
        const ribC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.34 * bulkX * scale, 0.34 * scale, 0.08 * scale),
          new THREE.Vector3(sx * 0.22 * bulkX * scale, 0.46 * scale, zChest * 0.96),
          new THREE.Vector3(0, 0.38 * scale, zChest * 1.04),
        ]);
        torso.add(new THREE.Mesh(createTaperedTubeGeometry(ribC, 8, 0.036 * scale, 0.02 * scale, 6), bronzeTrim));
      }
      const garCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.26 * bulkX * scale, 0.66 * scale, 0.04 * scale),
        new THREE.Vector3(-0.28 * bulkX * scale, 0.36 * scale, zChest * 0.94),
        new THREE.Vector3(0, 0.2 * scale, zChest * 1.06),
        new THREE.Vector3(0.28 * bulkX * scale, 0.36 * scale, zChest * 0.94),
        new THREE.Vector3(0.26 * bulkX * scale, 0.66 * scale, 0.04 * scale),
      ]);
      torso.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(garCurve, 18, 0.032 * scale, 0.032 * scale, 6, {
            ridgeAmp: 0.014 * scale,
            ridgeFreq: 16,
          }),
          ivoryMat
        )
      );
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4 * scale, 0.28 * scale, 0.26 * scale, 14, 1, true, Math.PI * 0.4, Math.PI * 1.2),
        bronzeTrim
      );
      collar.position.set(0, 0.72 * scale, -0.06 * scale);
      torso.add(collar);
    } else if (isTarakasura) {
      // Tarakasura: imperial crimson-bronze warlord cuirass leaving massive bare traps/shoulders exposed
      const cuirass = new THREE.Mesh(
        createSculptedTorsoGeometry({
          height: 0.6 * scale,
          waistRadius: 0.25 * scale * bulkX,
          chestRadius: 0.388 * scale * bulkX,
          shoulderRadius: 0.415 * scale * bulkX,
          depthScale: depthRatio * 1.02,
          isAsura: true,
          isArmored: true,
          muscleDef: 0.92,
          widthSegs: 28,
          heightSegs: 20,
        }),
        armorMat
      );
      cuirass.position.y = 0.02 * scale;
      cuirass.castShadow = true;
      cuirass.receiveShadow = true;
      torso.add(cuirass);

      const coreBezel = new THREE.Mesh(new THREE.TorusGeometry(0.11 * scale, 0.024 * scale, 8, 16), bronzeTrim);
      coreBezel.position.set(0, 0.43 * scale, zChest * 1.08);
      torso.add(coreBezel);
      const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.088 * scale, 0), glowMat);
      coreGem.scale.set(0.92, 1.28, 0.52);
      coreGem.position.set(0, 0.43 * scale, zChest * 1.12);
      torso.add(coreGem);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 * scale, 0.29 * scale, 0.3 * scale, 14, 1, true, Math.PI * 0.38, Math.PI * 1.24),
        bronzeTrim
      );
      collar.position.set(0, 0.7 * scale, -0.05 * scale);
      torso.add(collar);
    }

    // Heavy leather-and-bronze war belt & armored tassets
    const beltLeather = new THREE.Mesh(new THREE.TorusGeometry(0.285 * scale, 0.052 * scale, 8, 20), leatherMat);
    beltLeather.rotation.x = Math.PI / 2;
    beltLeather.scale.set(bulkX * 0.96, bulkZ * 0.94, 1);
    beltLeather.position.y = 0.02 * scale;
    torso.add(beltLeather);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.292 * scale, 0.036 * scale, 8, 20), bronzeTrim);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(bulkX * 0.97, bulkZ * 0.95, 1);
    belt.position.y = 0.035 * scale;
    torso.add(belt);

    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.082 * scale, 0), gemMat);
    buckle.position.set(0, 0.03 * scale, 0.32 * bulkZ * scale);
    torso.add(buckle);

    const tassetGeo = createLotusPetalGeometry(0.24 * scale, 0.42 * scale, 0.026 * scale);
    tassetGeo.rotateX(Math.PI);
    const tassetCount = isCaster ? 6 : 5;
    for (let t = 0; t < tassetCount; t++) {
      const a = (t / tassetCount) * Math.PI * 2;
      const tasset = new THREE.Mesh(
        tassetGeo,
        isCaster || t === 0 ? clothMat : isGrunt ? leatherMat : armorMat
      );
      tasset.position.set(Math.sin(a) * 0.28 * bulkX * scale, 0, Math.cos(a) * 0.28 * bulkZ * scale);
      tasset.rotation.y = a;
      tasset.rotation.x = -0.22;
      tasset.castShadow = true;
      torso.add(tasset);
    }

    // Articulated front loincloth swinging naturally during stride
    loinPivot = new THREE.Group();
    loinPivot.position.set(0, -0.02 * scale, 0.31 * bulkZ * scale);
    torso.add(loinPivot);
    const loinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.34 * scale, 0.045 * scale),
      new THREE.Vector3(0, (isCaster ? -0.82 : -0.64) * scale, -0.005 * scale),
    ]);
    const loinMesh = new THREE.Mesh(
      createRibbonGeometry(loinCurve, 8, 0.22 * scale, 0.28 * scale, 0, 0.12 * scale),
      clothMat
    );
    loinMesh.castShadow = true;
    loinPivot.add(loinMesh);

    if (isCaptain || isCaster || isMiniboss || isTarakasura) {
      capePivot = new THREE.Group();
      capePivot.position.set(0, 0.66 * scale, -0.28 * bulkZ * scale);
      const capeLen = (isTarakasura ? 1.48 : isCaster ? 1.38 : 1.24) * scale;
      const capeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -capeLen * 0.38, -0.2 * scale),
        new THREE.Vector3(0, -capeLen * 0.76, -0.34 * scale),
        new THREE.Vector3(0, -capeLen, -0.24 * scale),
      ]);
      const cape = new THREE.Mesh(
        createRibbonGeometry(capeCurve, 10, 0.66 * scale, 1.08 * scale, 0, 0.26 * scale),
        clothMat
      );
      cape.castShadow = true;
      capePivot.add(cape);
      torso.add(capePivot);
    }

    if (isCaster) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56 * scale, 0.022 * scale, 6, 22), glowMat);
      halo.position.set(0, 0.72 * scale, -0.36 * scale);
      torso.add(halo);
      spinParts.push(halo);
      if (role === 'summoner') {
        for (const sx of [-1, 1]) {
          const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * scale, 0), glowMat);
          spire.scale.set(0.65, 1.9, 0.65);
          spire.position.set(sx * 0.62 * scale, 0.96 * scale, -0.22 * scale);
          torso.add(spire);
          spinParts.push(spire);
        }
      }
    }

    // Anatomically sculpted fierce Asura head seated on thick muscular neck
    head.position.set(0, 0.86 * scale, (isHeavy ? 0.068 : 0.052) * scale);
    torso.add(head);

    const { geometry: headGeo, landmarks: lm } = createSculptedHeadGeometry({
      radius: 0.205 * scale,
      isAsura: true,
      jawWidth: isTarakasura ? 1.24 : isCaster ? 1.05 : 1.18,
      browStrength: isTarakasura ? 1.3 : isCaster ? 1.05 : 1.2,
      cheekboneStrength: isCaster ? 1.18 : 1.12,
      widthSegs: isTarakasura || isMiniboss ? 32 : 26,
      heightSegs: isTarakasura || isMiniboss ? 26 : 22,
    });
    const headMesh = new THREE.Mesh(headGeo, skinSculptMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    head.add(headMesh);

    // Dark recessed nostril cavities beneath broad sculpted alar wings
    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011 * scale, 6, 5), mouthInteriorMat);
      nostril.scale.set(1.25, 0.55, 0.9);
      nostril.position.set(sx * 0.022 * scale, lm.noseTip.y - 0.014 * scale, lm.noseTip.z - 0.016 * scale);
      head.add(nostril);
    }

    // Recessed wet dark snarling mouth interior, thick snarling lips, and ivory teeth
    const my = lm.mouthCenter.y;
    const mz = lm.mouthCenter.z;
    const mouthCav = new THREE.Mesh(new THREE.SphereGeometry(0.056 * scale, 10, 8), mouthInteriorMat);
    mouthCav.scale.set(1.18, 0.36, 0.65);
    mouthCav.position.set(0, my, mz - 0.012 * scale);
    head.add(mouthCav);

    const upperSnarl = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.068 * scale, my - 0.004 * scale, mz - 0.026 * scale),
      new THREE.Vector3(-0.028 * scale, my + 0.016 * scale, mz + 0.008 * scale),
      new THREE.Vector3(0, my + 0.014 * scale, mz + 0.012 * scale),
      new THREE.Vector3(0.028 * scale, my + 0.016 * scale, mz + 0.008 * scale),
      new THREE.Vector3(0.068 * scale, my - 0.004 * scale, mz - 0.026 * scale),
    ]);
    head.add(
      new THREE.Mesh(
        createTaperedTubeGeometry(upperSnarl, 10, 0.0075 * scale, 0.0075 * scale, 6, { flattenN: 0.65 }),
        lipMat
      )
    );
    const lowerSnarl = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.064 * scale, my - 0.008 * scale, mz - 0.022 * scale),
      new THREE.Vector3(0, my - 0.022 * scale, mz + 0.012 * scale),
      new THREE.Vector3(0.064 * scale, my - 0.008 * scale, mz - 0.022 * scale),
    ]);
    head.add(
      new THREE.Mesh(
        createTaperedTubeGeometry(lowerSnarl, 8, 0.0085 * scale, 0.0085 * scale, 6, { flattenN: 0.68 }),
        lipMat
      )
    );

    // Row of tiny ivory teeth peeking inside the snarl
    for (let t = -2; t <= 2; t++) {
      const tx = t * 0.017 * scale;
      const tz = mz + 0.006 * scale - Math.abs(t) * 0.004 * scale;
      const uTooth = new THREE.Mesh(new THREE.ConeGeometry(0.007 * scale, 0.018 * scale, 4), ivoryMat);
      uTooth.rotation.x = Math.PI;
      uTooth.position.set(tx, my + 0.004 * scale, tz);
      head.add(uTooth);
      const lTooth = new THREE.Mesh(new THREE.ConeGeometry(0.0065 * scale, 0.016 * scale, 4), ivoryMat);
      lTooth.position.set(tx * 0.92, my - 0.008 * scale, tz);
      head.add(lTooth);
    }

    // Slit-pupil eyes, rugged furrowed brows, curved canine tusks, pointed sculpted ears & ridged horns
    for (const sx of [-1, 1]) {
      const { group: eyeGrp, upperLid } = buildRealisticEye({
        radius: lm.eyeRadius,
        sx,
        scleraMat,
        irisMat,
        lidMat: skinMat,
        lashMat,
        isAsura: true,
      });
      eyeGrp.position.set(sx * lm.eyePos.x, lm.eyePos.y, lm.eyePos.z);
      head.add(eyeGrp);
      eyelids.push(upperLid);

      // Thick furrowed rugged eyebrow hair ridge (no bronze boxes!)
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * lm.browInner.x, lm.browInner.y - 0.008 * scale, lm.browInner.z + 0.01 * scale),
        new THREE.Vector3(sx * lm.browMid.x, lm.browMid.y + 0.006 * scale, lm.browMid.z + 0.012 * scale),
        new THREE.Vector3(sx * lm.browOuter.x, lm.browOuter.y + 0.008 * scale, lm.browOuter.z + 0.008 * scale),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(browCurve, 8, 0.018 * scale, 0.006 * scale, 6, { flattenN: 0.56 }),
          hairMat
        )
      );

      // Protruding curved ivory lower canine tusks
      const tuskScale = isTarakasura ? 1.25 : isMiniboss ? 1.15 : 1.0;
      const tuskC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.064 * scale, my - 0.02 * scale, mz - 0.002 * scale),
        new THREE.Vector3(sx * 0.088 * scale, my + 0.022 * tuskScale * scale, mz + 0.045 * tuskScale * scale),
        new THREE.Vector3(sx * 0.072 * scale, my + 0.076 * tuskScale * scale, mz + 0.052 * tuskScale * scale),
      ]);
      head.add(new THREE.Mesh(createTaperedTubeGeometry(tuskC, 7, 0.019 * scale, 0.0035 * scale, 6), ivoryMat));

      // Secondary upper downward fangs for Tarakasura & Jalandhara
      if (isTarakasura || isMiniboss) {
        const uFang = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.046 * scale, my + 0.012 * scale, mz + 0.008 * scale),
          new THREE.Vector3(sx * 0.05 * scale, my - 0.028 * scale, mz + 0.022 * scale),
        ]);
        head.add(new THREE.Mesh(createTaperedTubeGeometry(uFang, 5, 0.011 * scale, 0.0025 * scale, 5), ivoryMat));
      }

      // Sculpted pointed Asura ear + hammered bronze hoop for elite roles
      const ear = buildSculptedEar(skinMat, earInnerMat, scale * 1.08, sx, true);
      ear.position.set(sx * lm.earPos.x, lm.earPos.y, lm.earPos.z);
      head.add(ear);

      if (isCaptain || isMiniboss || isTarakasura) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.032 * scale, 0.009 * scale, 6, 10), bronzeTrim);
        hoop.rotation.y = Math.PI / 2;
        hoop.position.set(sx * (lm.earPos.x + 0.014 * scale), lm.earPos.y - 0.052 * scale, lm.earPos.z);
        head.add(hoop);
      }

      // Ridged curved keratin horns anchored in ornate bronze root collars
      const hornLen = isTarakasura ? 0.62 : isMiniboss ? 0.54 : isCaptain ? 0.42 : 0.32;
      const hRoot = new THREE.Vector3(sx * (isTarakasura ? 0.155 : 0.14) * scale, 0.145 * scale, 0.02 * scale);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.056 * scale, 0.015 * scale, 6, 12), bronzeTrim);
      collar.position.copy(hRoot);
      collar.rotation.set(Math.PI / 2.2, -sx * 0.52, 0);
      head.add(collar);

      const hCurve = isTarakasura
        ? new THREE.CatmullRomCurve3([
            hRoot,
            new THREE.Vector3(sx * 0.42 * scale, 0.34 * scale, -0.08 * scale),
            new THREE.Vector3(sx * 0.48 * scale, (0.54 + hornLen * 0.55) * scale, 0.08 * scale),
            new THREE.Vector3(sx * 0.3 * scale, (0.56 + hornLen) * scale, 0.28 * scale),
          ])
        : new THREE.CatmullRomCurve3([
            hRoot,
            new THREE.Vector3(sx * 0.32 * scale, (0.26 + hornLen * 0.45) * scale, -0.04 * scale),
            new THREE.Vector3(sx * 0.24 * scale, (0.34 + hornLen) * scale, 0.16 * scale),
          ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(hCurve, 10, 0.054 * scale, 0.008 * scale, 7, {
            ridgeAmp: 0.009 * scale,
            ridgeFreq: 10,
          }),
          hornMat
        )
      );
    }

    // Layered wild hair/mane/beards helper for exposed-head Asuras
    const addWildMane = (count: number, lengthMul: number, withBeard: boolean, withStache: boolean) => {
      const capGeo = new THREE.SphereGeometry(0.208 * scale, 18, 14, Math.PI * 0.08, Math.PI * 1.84, 0, Math.PI * 0.62);
      capGeo.rotateY(Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, hairMat);
      cap.scale.set(0.99, 1.06, 1.08);
      cap.position.set(0, 0.024 * scale, -0.022 * scale);
      cap.rotation.x = -0.24;
      cap.castShadow = true;
      head.add(cap);

      for (let i = 0; i < count; i++) {
        const t = (i / Math.max(1, count - 1)) * 2 - 1;
        const a = t * 1.48;
        const cb = 1 - Math.abs(t);
        const len = (0.26 + cb * 0.18 + (i % 2) * 0.05) * lengthMul * scale;
        const wave = (i % 2 === 0 ? 1 : -1) * 0.032 * scale;
        const hp = new THREE.Group();
        hp.position.set(Math.sin(a) * 0.175 * scale, (0.1 - Math.abs(t) * 0.05) * scale, -Math.cos(a) * 0.178 * scale);
        const lCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.sin(a) * 0.065 * scale + wave, -len * 0.34, -0.085 * scale),
          new THREE.Vector3(Math.sin(a) * 0.095 * scale - wave * 0.7, -len * 0.72, -0.145 * scale),
          new THREE.Vector3(Math.sin(a) * 0.075 * scale, -len, -0.19 * scale),
        ]);
        const lock = new THREE.Mesh(
          createTaperedTubeGeometry(lCurve, 7, (0.048 + cb * 0.014) * scale, 0.008 * scale, 5, {
            flattenN: 0.44,
            flattenB: 1.05,
          }),
          hairMat
        );
        lock.castShadow = true;
        hp.add(lock);
        head.add(hp);
        hairPivots.push(hp);
      }

      if (withStache) {
        for (const sx of [-1, 1]) {
          const sC = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * 0.008 * scale, my + 0.028 * scale, mz + 0.006 * scale),
            new THREE.Vector3(sx * 0.065 * scale, my + 0.012 * scale, mz - 0.008 * scale),
            new THREE.Vector3(sx * 0.118 * scale, my - 0.022 * scale, mz - 0.045 * scale),
            new THREE.Vector3(sx * 0.142 * scale, my - 0.002 * scale, mz - 0.062 * scale),
          ]);
          head.add(
            new THREE.Mesh(
              createTaperedTubeGeometry(sC, 7, 0.017 * scale, 0.003 * scale, 5, { flattenN: 0.56 }),
              hairMat
            )
          );
        }
      }
      if (withBeard) {
        const bCount = isTarakasura ? 9 : 7;
        for (let i = 0; i < bCount; i++) {
          const t = (i / (bCount - 1)) * 2 - 1;
          const cb = 1 - Math.abs(t);
          const bx = t * 0.105 * scale;
          const bz = lm.chinPos.z - Math.abs(t) * 0.088 * scale;
          const len = (0.06 + cb * (isTarakasura ? 0.11 : 0.085)) * scale;
          const bC = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx * 0.94, lm.chinPos.y + 0.048 * scale, bz - 0.008 * scale),
            new THREE.Vector3(bx * 0.72, lm.chinPos.y - len * 0.4, bz + 0.012 * scale),
            new THREE.Vector3(bx * 0.35, lm.chinPos.y - len, bz - 0.006 * scale),
          ]);
          head.add(
            new THREE.Mesh(
              createTaperedTubeGeometry(bC, 6, (0.022 + cb * 0.009) * scale, 0.004 * scale, 5, { flattenN: 0.52 }),
              hairMat
            )
          );
        }
      }
    };

    if (isShield) {
      // Open-face hammered iron nasal war-helm + cheek guards + nape hair locks
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.242 * scale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        armorMat
      );
      helm.position.y = 0.025 * scale;
      helm.castShadow = true;
      head.add(helm);
      const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.236 * scale, 0.022 * scale, 6, 18), bronzeTrim);
      browBand.rotation.x = Math.PI / 2;
      browBand.position.y = 0.075 * scale;
      head.add(browBand);
      const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.032 * scale, 0.12 * scale, 0.024 * scale), bronzeTrim);
      nasal.position.set(0, 0.015 * scale, 0.238 * scale);
      head.add(nasal);
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.028 * scale, 0.16 * scale, 0.11 * scale), armorMat);
        cheek.position.set(sx * 0.215 * scale, -0.045 * scale, 0.04 * scale);
        cheek.rotation.z = sx * 0.18;
        head.add(cheek);
      }
      const crest = new THREE.Mesh(createLotusPetalGeometry(0.08 * scale, 0.24 * scale, 0.024 * scale), bronzeTrim);
      crest.position.set(0, 0.2 * scale, 0.04 * scale);
      crest.rotation.x = -0.35;
      head.add(crest);
    } else if (role === 'caster') {
      // Soft draped layered mystic cowl hood (replaces stiff pointed cone!)
      const cowlGeo = new THREE.SphereGeometry(0.275 * scale, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.68);
      const cowl = new THREE.Mesh(cowlGeo, clothMat);
      cowl.scale.set(1.02, 1.15, 1.24);
      cowl.position.set(0, 0.055 * scale, -0.065 * scale);
      cowl.rotation.x = -0.34;
      cowl.castShadow = true;
      head.add(cowl);
      const cowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.255 * scale, 0.028 * scale, 8, 20), clothMat);
      cowlRim.scale.set(0.96, 1.12, 0.72);
      cowlRim.position.set(0, 0.02 * scale, 0.125 * scale);
      head.add(cowlRim);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.24 * scale, -0.22 * scale),
        new THREE.Vector3(0, 0.16 * scale, -0.44 * scale),
        new THREE.Vector3(0, 0.02 * scale, -0.56 * scale),
      ]);
      head.add(new THREE.Mesh(createTaperedTubeGeometry(tailCurve, 7, 0.12 * scale, 0.018 * scale, 7, { flattenN: 0.75 }), clothMat));
    } else if (isGrunt) {
      addWildMane(7, 0.88, false, true);
    } else if (isCaptain) {
      addWildMane(9, 1.05, true, true);
    } else if (role === 'summoner') {
      addWildMane(7, 1.0, true, false);
    } else if (isMiniboss) {
      addWildMane(11, 1.22, true, true);
    } else if (isTarakasura) {
      addWildMane(13, 1.32, true, true);
    }

    if (isTarakasura || isMiniboss || isCaptain || role === 'summoner') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.215 * scale, 0.032 * scale, 8, 20), bronzeTrim);
      band.rotation.x = Math.PI / 2;
      band.position.y = lm.crownY + 0.02 * scale;
      head.add(band);

      const spikeCount = isTarakasura ? 5 : 3;
      for (let i = 0; i < spikeCount; i++) {
        const a = ((i - (spikeCount - 1) / 2) / Math.max(1, (spikeCount - 1) / 2)) * 1.1;
        const isCenter = i === Math.floor(spikeCount / 2);
        const sp = new THREE.Mesh(
          createLotusPetalGeometry(0.085 * scale, (isCenter ? 0.34 : 0.22) * scale, 0.018 * scale),
          isCenter && isTarakasura ? gemMat : bronzeTrim
        );
        sp.position.set(Math.sin(a) * 0.21 * scale, lm.crownY + 0.04 * scale, Math.cos(a) * 0.21 * scale);
        sp.rotation.y = a;
        sp.rotation.x = -0.14;
        head.add(sp);
      }

      if (isTarakasura) {
        // Sculpted lidded vertical Third Eye (not a raw octahedron!)
        const lidRim = new THREE.Mesh(new THREE.TorusGeometry(0.042 * scale, 0.01 * scale, 6, 14), bronzeTrim);
        lidRim.scale.set(0.68, 1.38, 0.45);
        lidRim.position.set(0, lm.foreheadPos.y + 0.012 * scale, lm.foreheadPos.z + 0.012 * scale);
        head.add(lidRim);
        const thirdEye = new THREE.Mesh(new THREE.SphereGeometry(0.032 * scale, 10, 8), irisMat);
        thirdEye.scale.set(0.65, 1.25, 0.38);
        thirdEye.position.set(0, lm.foreheadPos.y + 0.012 * scale, lm.foreheadPos.z + 0.014 * scale);
        head.add(thirdEye);
      }
    }

    if (isTarakasura) {
      wingsGroup = new THREE.Group();
      wingsGroup.position.set(0, 0.62 * scale, -0.3 * scale);
      wingsGroup.visible = false;
      const taraWingMat = new THREE.MeshPhysicalMaterial({
        color: '#2b0915',
        emissive: '#9f1239',
        emissiveIntensity: 0.28,
        bumpMap: getHideBumpTexture(),
        bumpScale: 0.03,
        roughness: 0.56,
        metalness: 0.08,
        sheen: 0.38,
        sheenColor: new THREE.Color('#fda4af'),
        side: THREE.DoubleSide,
      });
      for (const sx of [-1, 1]) {
        const wing = buildDragonWing(sx, 2.25 * scale, 1.65 * scale, taraWingMat, hornMat, gemMat);
        wing.position.set(sx * 0.28 * scale, 0.12 * scale, 0);
        wing.rotation.y = -sx * 0.25;
        wingsGroup.add(wing);
      }
      torso.add(wingsGroup);
    }

    // Articulated 2-segment muscular humanoid Asura arms (shoulder -> elbow forearm -> clawed hand)
    leftArm.position.set(-0.46 * bulkX * scale, 0.61 * scale, 0);
    rightArm.position.set(0.46 * bulkX * scale, 0.61 * scale, 0);
    ([-1, 1] as const).forEach((sx, idx) => {
      const arm = idx === 0 ? leftArm : rightArm;
      const delt = new THREE.Mesh(new THREE.SphereGeometry(0.128 * scale, 10, 8), skinMat);
      delt.scale.set(1.06, 1.12, 0.96);
      delt.castShadow = true;
      arm.add(delt);

      if (isShield || isMiniboss || isTarakasura || (isCaptain && sx === -1)) {
        arm.add(buildAsuraPauldron(sx, scale, armorMat, bronzeTrim, hornMat, gemMat, isHeavy));
      } else if (isCaptain && sx === 1) {
        // Light compact bronze-and-leather strap guard on right gladiator shoulder
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.122 * scale, 0.022 * scale, 6, 12), leatherMat);
        strap.rotation.z = Math.PI / 3;
        arm.add(strap);
      } else if (isGrunt) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.118 * scale, 0.02 * scale, 6, 12), leatherMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.14 * scale;
        arm.add(band);
      } else if (isCaster) {
        const mantle = new THREE.Mesh(
          new THREE.SphereGeometry(0.155 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
          clothMat
        );
        mantle.scale.set(1.22, 0.72, 1.05);
        mantle.position.y = 0.02 * scale;
        arm.add(mantle);
      }

      arm.add(buildAsuraLimb('upper_arm', 0.36 * scale, 0.106 * scale, 0.118 * scale, 0.088 * scale, skinSculptMat, sx));
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.082 * scale, 8, 6), skinMat);
      elbow.position.y = -0.35 * scale;
      arm.add(elbow);

      const fore = new THREE.Group();
      fore.position.y = -0.35 * scale;
      arm.add(fore);
      fore.add(buildAsuraLimb('forearm', 0.34 * scale, 0.09 * scale, 0.096 * scale, 0.062 * scale, skinSculptMat, sx));

      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.098 * scale, 0.072 * scale, 0.22 * scale, 10),
        leatherMat
      );
      wrap.position.y = -0.19 * scale;
      fore.add(wrap);
      const bracer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.094 * scale, 0.078 * scale, 0.14 * scale, 10),
        isGrunt ? armorMat : bronzeTrim
      );
      bracer.position.y = -0.2 * scale;
      bracer.castShadow = true;
      fore.add(bracer);

      const hand = buildArticulatedHand(skinMat, 1.12 * scale, sx, 0.88, hornMat);
      hand.position.y = -0.33 * scale;
      fore.add(hand);

      if (idx === 0) leftForearm = fore;
      else rightForearm = fore;
      torso.add(arm);
    });

    if (isTarakasura) {
      const buildExtra = (sx: number, withAxe: boolean) => {
        const ea = new THREE.Group();
        ea.position.set(sx * 0.44 * bulkX * scale, 0.56 * scale, -0.2 * scale);
        ea.rotation.z = sx * 0.85;
        ea.rotation.x = -0.35;
        ea.add(new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 10, 8), bronzeTrim));
        ea.add(buildAsuraLimb('upper_arm', 0.32 * scale, 0.092 * scale, 0.094 * scale, 0.072 * scale, skinSculptMat, sx));
        const eElbow = new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 8, 6), skinMat);
        eElbow.position.y = -0.31 * scale;
        ea.add(eElbow);
        const eFore = buildAsuraLimb('forearm', 0.32 * scale, 0.074 * scale, 0.076 * scale, 0.056 * scale, skinSculptMat, sx);
        eFore.position.y = -0.31 * scale;
        ea.add(eFore);
        const eHand = buildArticulatedHand(skinMat, 0.96 * scale, sx, 0.9, hornMat);
        eHand.position.y = -0.62 * scale;
        ea.add(eHand);
        if (withAxe) {
          const axe = buildWarAxe(scale * 0.82, armorMat, bronzeTrim, glowMat);
          axe.position.set(0, -0.62 * scale, 0.06 * scale);
          axe.rotation.x = Math.PI / 2.2;
          ea.add(axe);
        } else {
          const mace = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03 * scale, 0.036 * scale, 1.15 * scale, 8),
            bronzeTrim
          );
          mace.position.set(0, -0.3 * scale, 0.4 * scale);
          mace.rotation.x = Math.PI / 2.3;
          ea.add(mace);
          const headBall = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * scale, 0), armorMat);
          headBall.position.set(0, -0.14 * scale, 0.94 * scale);
          ea.add(headBall);
          const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.09 * scale, 0), glowMat);
          tip.position.set(0, -0.09 * scale, 1.14 * scale);
          ea.add(tip);
        }
        torso.add(ea);
        return ea;
      };
      extraLeftArm = buildExtra(-1, false);
      extraRightArm = buildExtra(1, true);
    }

    // Weapons attached cleanly to articulated rightForearm / leftForearm
    const rHandParent = rightForearm ?? rightArm;
    const lHandParent = leftForearm ?? leftArm;
    if (isCaster) {
      const staffC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.62 * scale, 0),
        new THREE.Vector3(0, 0.1 * scale, 0.06 * scale),
        new THREE.Vector3(0, 0.72 * scale, -0.04 * scale),
        new THREE.Vector3(0, 1.18 * scale, 0.04 * scale),
      ]);
      const staffGrp = new THREE.Group();
      staffGrp.position.set(0, -0.33 * scale, 0.1 * scale);
      staffGrp.rotation.x = Math.PI / 2.6;
      staffGrp.add(new THREE.Mesh(createTaperedTubeGeometry(staffC, 12, 0.04 * scale, 0.028 * scale, 7), hornMat));

      const crescent = new THREE.Mesh(
        new THREE.TorusGeometry(0.22 * scale, 0.032 * scale, 6, 14, Math.PI * 1.35),
        bronzeTrim
      );
      crescent.position.set(0, 1.34 * scale, 0.04 * scale);
      crescent.rotation.z = -Math.PI * 0.18;
      staffGrp.add(crescent);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * scale, 0), glowMat);
      orb.position.set(0, 1.38 * scale, 0.04 * scale);
      staffGrp.add(orb);
      spinParts.push(orb);
      rHandParent.add(staffGrp);
    } else if (isMiniboss) {
      const tri = buildAbyssalTrident(scale * 1.05, armorMat, bronzeTrim, glowMat);
      tri.position.set(0, -0.34 * scale, 0.12 * scale);
      tri.rotation.x = Math.PI / 2.4;
      rHandParent.add(tri);
    } else if (isShield) {
      const axe = buildWarAxe(scale * 0.92, armorMat, bronzeTrim, glowMat);
      axe.position.set(0, -0.34 * scale, 0.12 * scale);
      axe.rotation.x = Math.PI / 2.4;
      rHandParent.add(axe);
    } else {
      const blade = buildSerratedBlade(
        scale * (isTarakasura ? 1.28 : isCaptain ? 1.15 : 1.02),
        armorMat,
        bronzeTrim,
        glowMat,
        isTarakasura || isCaptain
      );
      blade.position.set(0, -0.34 * scale, 0.12 * scale);
      blade.rotation.x = Math.PI / 2.4;
      rHandParent.add(blade);
    }

    if (isShield || isMiniboss) {
      shieldEmblemMat = createEmissiveGlowMaterial(glowHex, 1.5);
      const sg = buildTowerShield(scale, armorMat, bronzeTrim, shieldEmblemMat, hornMat, isMiniboss);
      sg.position.set(-0.22 * scale, -0.06 * scale, 0.44 * scale);
      lHandParent.add(sg);
      shieldMesh = sg;
    } else if (isTarakasura) {
      const offBlade = buildSerratedBlade(scale * 1.05, armorMat, bronzeTrim, glowMat, false);
      offBlade.position.set(0, -0.34 * scale, 0.12 * scale);
      offBlade.rotation.x = Math.PI / 2.4;
      lHandParent.add(offBlade);
    }

    // Articulated 2-segment muscular legs with rounded knee cops, greaves & sculpted war-boots (soles at y = 0)
    leftLeg.position.set(-0.18 * scale, 0.88 * scale, 0);
    rightLeg.position.set(0.18 * scale, 0.88 * scale, 0);
    ([-1, 1] as const).forEach((sx, idx) => {
      const leg = idx === 0 ? leftLeg : rightLeg;
      leg.add(
        buildAsuraLimb(
          'thigh',
          0.44 * scale,
          0.132 * scale,
          0.128 * scale,
          0.094 * scale,
          isCaster ? clothMat : skinSculptMat,
          sx
        )
      );
      if (isGrunt || isCaptain) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.124 * scale, 0.018 * scale, 6, 12), leatherMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.y = -0.22 * scale;
        leg.add(strap);
      }

      const knee = new THREE.Mesh(
        new THREE.SphereGeometry(0.088 * scale, 10, 8),
        isCaster ? clothMat : bronzeTrim
      );
      knee.scale.set(0.95, 1.08, 0.88);
      knee.position.set(0, -0.44 * scale, 0.028 * scale);
      leg.add(knee);

      const shin = new THREE.Group();
      shin.position.y = -0.44 * scale;
      leg.add(shin);
      shin.add(
        buildAsuraLimb(
          'shin',
          0.4 * scale,
          0.104 * scale,
          0.108 * scale,
          0.072 * scale,
          isCaster ? clothMat : armorMat,
          sx
        )
      );

      const boot = buildSculptedFoot({
        skinMat,
        soleMat: bronzeTrim,
        strapMat: leatherMat,
        bootMat: armorMat,
        scale: 1.24 * scale,
        sx,
      });
      boot.position.y = -0.386 * scale;
      shin.add(boot);

      if (idx === 0) leftShin = shin;
      else rightShin = shin;
      bodyGroup.add(leg);
    });
  }

  let shadowPlane: THREE.Mesh | undefined;
  if (contactShadowTex) {
    const sSize = isVritra ? 6.6 : 2.5 * scale;
    shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(sSize, sSize),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.022;
    root.add(shadowPlane);
  }

  // Unique golden-angle phase offset so hordes never breathe or march in lockstep
  const phaseOffset = (asuraInstanceCounter++ * 2.399963) % (Math.PI * 2);

  return {
    root,
    bodyGroup,
    torso,
    head,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    extraLeftArm,
    extraRightArm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
    loinPivot,
    jawPivot,
    tonguePivot,
    hoodPivot,
    eyelids,
    hairPivots,
    shieldMesh,
    shieldEmblemMat,
    wingsGroup,
    phase3Ring,
    serpentSegments,
    spinParts,
    capePivot,
    shadowPlane,
    hitFlashMaterials,
    baseGlowColor: new THREE.Color(glowHex),
    radius: isVritra ? 2.35 : 0.85 * scale,
    height: isVritra ? 4.0 : 2.2 * scale,
    scale,
    role,
    isVritra,
    phaseOffset,
    animState: {
      lastTime: -1,
      walkPhase: phaseOffset,
      moveBlend: 0,
      torsoX: 0.06,
      torsoY: 0,
      torsoZ: 0,
      headX: 0,
      headY: 0,
      lArmX: -0.22,
      lArmZ: -0.14,
      lElbX: -0.35,
      rArmX: -0.22,
      rArmZ: 0.14,
      rElbX: -0.35,
      lLegX: 0,
      rLegX: 0,
      lShinX: 0,
      rShinX: 0,
      bodyY: 0,
      jawX: 0.24,
    },
  };
}

export function animateAsuraRig(
  rig: AsuraRig,
  time: number,
  moving: boolean,
  attackProgress: number,
  staggered = false,
  specialChannel = false
): void {
  const st = rig.animState;
  const rawDt = st.lastTime < 0 ? 0.016 : time - st.lastTime;
  const dt = rawDt > 0 && rawDt < 0.25 ? rawDt : 0.016;
  st.lastTime = time;

  const t = time + rig.phaseOffset;
  const targetMove = moving && !staggered ? 1 : 0;
  st.moveBlend = damp(st.moveBlend, targetMove, 8.5, dt);
  const mv = st.moveBlend;

  if (mv > 0.02) {
    st.walkPhase += dt * (6.2 / Math.sqrt(Math.max(0.85, rig.scale))) * Math.min(1, mv * 2.5);
  }
  const wp = st.walkPhase;
  const wSin = Math.sin(wp);
  const wCos = Math.cos(wp);

  // Heavy menacing breathing ribcage expansion
  const bSin = Math.sin(t * (rig.isVritra ? 1.85 : 2.35 / Math.sqrt(rig.scale)));
  const bAmp = rig.isVritra ? 0.028 : 0.024;
  rig.torso.scale.set(1 + bSin * bAmp, 1 + bSin * bAmp * 0.7, 1 + bSin * bAmp * 1.45);

  // Periodic natural blinking for slit-pupil Asura & Vritra eyes
  const blink = sampleBlink(time, rig.phaseOffset * 1.7);
  const lidAngle = -0.18 + blink * 0.72;
  for (let i = 0; i < rig.eyelids.length; i++) {
    rig.eyelids[i].rotation.x = lidAngle;
  }

  // Flowing wild mane / hair lock secondary sway
  for (let i = 0; i < rig.hairPivots.length; i++) {
    rig.hairPivots[i].rotation.x = 0.06 + mv * 0.18 + Math.sin(t * (3.6 + mv * 2.6) + i * 0.85) * 0.06;
  }

  if (rig.spinParts) {
    for (let i = 0; i < rig.spinParts.length; i++) {
      rig.spinParts[i].rotation.z = time * (1.8 + i * 0.4);
      rig.spinParts[i].rotation.y = time * (1.4 + i * 0.3);
    }
  }

  if (rig.capePivot) {
    rig.capePivot.rotation.x = (0.12 + mv * 0.3) + Math.sin(t * 4.1) * 0.085;
    rig.capePivot.rotation.z = Math.sin(t * 2.3) * 0.03;
  }

  if (rig.loinPivot) {
    rig.loinPivot.rotation.x = -(mv * 0.14 + Math.abs(wSin) * mv * 0.22) + Math.sin(t * 2.8) * 0.04;
    rig.loinPivot.rotation.z = wSin * mv * 0.06;
  }

  if (rig.wingsGroup && rig.wingsGroup.visible) {
    const flapSpeed = specialChannel ? 6.8 : rig.isVritra ? 3.4 : 4.2;
    const flapAmp = specialChannel ? 0.34 : 0.24;
    const flap = Math.sin(t * flapSpeed);
    const ch = rig.wingsGroup.children;
    for (let i = 0; i < ch.length; i++) {
      const sx = i === 0 ? -1 : 1;
      ch[i].rotation.y = -sx * (0.28 + flap * flapAmp);
      ch[i].rotation.z = sx * (Math.cos(t * flapSpeed) * 0.06);
    }
  }

  if (rig.phase3Ring && rig.phase3Ring.visible) {
    rig.phase3Ring.rotation.z = time * 1.65;
  }

  if (rig.extraLeftArm && rig.extraRightArm) {
    rig.extraLeftArm.rotation.x = -0.35 + Math.sin(t * 2.8) * 0.18 + (attackProgress > 0 ? -0.4 * Math.sin(attackProgress * Math.PI) : 0);
    rig.extraRightArm.rotation.x = -0.35 + Math.cos(t * 2.8) * 0.18 + (attackProgress > 0 ? -0.4 * Math.sin(attackProgress * Math.PI) : 0);
  }

  // Vritra continuous tangent-aligned serpentine body wave, hood flare, roaring jaw & flicking tongue
  if (rig.serpentSegments.length > 0) {
    const segs = rig.serpentSegments;
    const waveSpeed = 2.9 + mv * 1.4;
    for (let idx = 0; idx < segs.length; idx++) {
      const phase = t * waveSpeed - idx * 0.44;
      const amp = 0.72 + idx * 0.12;
      const x = Math.sin(phase) * amp;
      const z = -0.95 - idx * 0.64;
      const nextPhase = phase - 0.44;
      const nextX = Math.sin(nextPhase) * (amp + 0.12);
      const seg = segs[idx];
      seg.position.set(x, 0.56 + Math.cos(t * 2.4 - idx * 0.4) * 0.085, z);
      seg.rotation.y = Math.atan2(x - nextX, 0.64);
      seg.rotation.z = Math.cos(phase) * 0.12;
    }
    if (rig.hoodPivot) {
      const flare = 1 + (specialChannel ? 0.12 : attackProgress > 0 ? 0.09 : 0) + bSin * 0.035;
      rig.hoodPivot.scale.set(flare, 1 + bSin * 0.02, 1);
      rig.hoodPivot.rotation.x = Math.sin(t * 2.2) * 0.04;
    }
    if (rig.jawPivot) {
      const roar = specialChannel
        ? 0.62 + Math.sin(time * 12) * 0.08
        : attackProgress > 0
        ? 0.22 + Math.sin(attackProgress * Math.PI) * 0.48
        : 0.18 + Math.max(0, bSin) * 0.1;
      st.jawX = damp(st.jawX, roar, 10, dt);
      rig.jawPivot.rotation.x = st.jawX;
    }
    if (rig.tonguePivot) {
      // Rapid periodic tongue flick burst
      const flickCycle = (t * 0.42) % 1;
      const active = flickCycle < 0.14 && !specialChannel;
      const ext = active ? Math.sin((flickCycle / 0.14) * Math.PI) : 0;
      rig.tonguePivot.scale.set(1, 1, 0.2 + ext * 0.95);
      rig.tonguePivot.rotation.x = active ? Math.sin(time * 42) * 0.24 : 0;
      rig.tonguePivot.rotation.y = active ? Math.cos(time * 31) * 0.12 : 0;
    }
  }

  // Base locomotion / idle pose targets
  const walk = rig.isVritra ? 0 : wSin * mv * 0.56;
  const tLLegX = walk;
  const tRLegX = -walk;
  const tLShinX = rig.isVritra ? 0 : Math.max(0, -wSin * 0.52 + Math.max(0, -wCos) * 0.42) * mv;
  const tRShinX = rig.isVritra ? 0 : Math.max(0, wSin * 0.52 + Math.max(0, wCos) * 0.42) * mv;
  const tBodyY = rig.isVritra
    ? bSin * 0.06
    : (1 - Math.cos(wp * 2)) * 0.5 * 0.048 * rig.scale * mv + bSin * 0.012 * rig.scale;

  let tTorsoX = rig.isVritra ? 0.04 + bSin * 0.04 : 0.06 + mv * 0.14 + bSin * 0.032;
  let tTorsoY = rig.isVritra ? Math.sin(t * 1.9) * 0.14 : wSin * 0.16 * mv + Math.sin(t * 0.9) * 0.04 * (1 - mv);
  let tTorsoZ = rig.isVritra ? Math.cos(t * 1.6) * 0.05 : -wSin * 0.045 * mv;
  let tHeadX = rig.isVritra ? Math.sin(t * 2.3) * 0.08 : -tTorsoX * 0.45 + Math.sin(t * 1.2) * 0.04;
  let tHeadY = rig.isVritra ? -tTorsoY * 0.4 : Math.sin(t * 1.15) * 0.12 * (1 - mv * 0.6) - tTorsoY * 0.5;
  let tRArmX = -walk * 0.58 - 0.24 + bSin * 0.04;
  let tRArmZ = 0.16 + bSin * 0.025;
  let tRElbX = -0.36 - Math.max(0, walk) * 0.28 * mv;
  let tLArmX = rig.shieldMesh ? -0.58 - walk * 0.18 : walk * 0.58 - 0.24 + bSin * 0.04;
  let tLArmZ = rig.shieldMesh ? -0.22 : -0.16 - bSin * 0.025;
  let tLElbX = rig.shieldMesh ? -0.52 : -0.36 - Math.max(0, -walk) * 0.28 * mv;
  let lambda = 10;

  if (staggered) {
    tTorsoX = -0.36;
    tTorsoY = 0.28;
    tTorsoZ = -0.14;
    tHeadX = -0.32;
    tRArmX = -0.95;
    tRArmZ = 0.62;
    tLArmX = -0.82;
    tLArmZ = -0.58;
    tRElbX = -0.25;
    tLElbX = -0.25;
    lambda = 16;
  } else if (specialChannel) {
    tTorsoX = -0.22;
    tHeadX = -0.18;
    tRArmX = -2.1 + Math.sin(time * 14) * 0.12;
    tLArmX = -2.1 + Math.cos(time * 14) * 0.12;
    tRArmZ = 0.36;
    tLArmZ = -0.36;
    tRElbX = -0.2;
    tLElbX = -0.2;
    lambda = 14;
  } else if (attackProgress > 0) {
    const p = attackProgress;
    if (p < 0.55) {
      // Heavy coiled wind-up anticipation
      const w = smoothstep(0, 0.55, p);
      tTorsoX = -0.22 * w;
      tTorsoY = -0.46 * w;
      tRArmX = -1.78 * w;
      tRArmZ = 0.38 * w;
      tRElbX = -0.85 * w - 0.25;
      tLArmX = rig.shieldMesh ? -0.68 : -0.75 * w;
      tLArmZ = -0.28;
    } else {
      // Explosive whip-like downward cleave & follow-through
      const s = 1 - Math.pow(1 - (p - 0.55) / 0.45, 3);
      tTorsoX = -0.22 + 0.6 * s;
      tTorsoY = -0.46 + 0.92 * s;
      tRArmX = -1.78 + 2.95 * s;
      tRArmZ = 0.38 - 0.42 * s;
      tRElbX = -1.1 + 0.95 * s;
      tLArmX = rig.shieldMesh ? -0.42 : -0.75 + 1.15 * s;
      tLElbX = -0.4;
    }
    lambda = 22;
  }

  st.torsoX = damp(st.torsoX, tTorsoX, lambda, dt);
  st.torsoY = damp(st.torsoY, tTorsoY, lambda, dt);
  st.torsoZ = damp(st.torsoZ, tTorsoZ, lambda, dt);
  st.headX = damp(st.headX, tHeadX, 10, dt);
  st.headY = damp(st.headY, tHeadY, 10, dt);
  st.rArmX = damp(st.rArmX, tRArmX, lambda, dt);
  st.rArmZ = damp(st.rArmZ, tRArmZ, lambda, dt);
  st.rElbX = damp(st.rElbX, tRElbX, lambda, dt);
  st.lArmX = damp(st.lArmX, tLArmX, lambda, dt);
  st.lArmZ = damp(st.lArmZ, tLArmZ, lambda, dt);
  st.lElbX = damp(st.lElbX, tLElbX, lambda, dt);
  st.lLegX = damp(st.lLegX, tLLegX, 14, dt);
  st.rLegX = damp(st.rLegX, tRLegX, 14, dt);
  st.lShinX = damp(st.lShinX, tLShinX, 14, dt);
  st.rShinX = damp(st.rShinX, tRShinX, 14, dt);
  st.bodyY = damp(st.bodyY, tBodyY, 12, dt);

  rig.bodyGroup.position.y = st.bodyY;
  rig.torso.rotation.set(st.torsoX, st.torsoY, st.torsoZ);
  rig.head.rotation.set(st.headX, st.headY, -st.torsoZ * 0.4);
  rig.rightArm.rotation.set(st.rArmX, 0, st.rArmZ);
  rig.leftArm.rotation.set(st.lArmX, 0, st.lArmZ);
  if (rig.rightForearm) rig.rightForearm.rotation.x = st.rElbX;
  if (rig.leftForearm) rig.leftForearm.rotation.x = st.lElbX;
  rig.leftLeg.rotation.x = st.lLegX;
  rig.rightLeg.rotation.x = st.rLegX;
  if (rig.leftShin) rig.leftShin.rotation.x = st.lShinX;
  if (rig.rightShin) rig.rightShin.rotation.x = st.rShinX;
}

export function animateAsuraDying(rig: AsuraRig, progress: number): void {
  const t = Math.min(1, Math.max(0, progress));
  const fall = Math.min(1, t / 0.45);
  const fallEase = fall * fall;
  if (rig.isVritra) {
    rig.bodyGroup.position.y = -fallEase * 0.9;
    rig.bodyGroup.rotation.x = fallEase * 0.55;
    rig.torso.rotation.z = Math.sin(t * 14) * (1 - t) * 0.2;
  } else {
    rig.bodyGroup.rotation.x = -fallEase * (Math.PI * 0.48);
    rig.bodyGroup.position.y = -fallEase * 0.15;
    rig.rightArm.rotation.z = fallEase * 0.85;
    rig.leftArm.rotation.z = -fallEase * 0.85;
  }

  const dissolve = Math.max(0, (t - 0.35) / 0.65);
  rig.bodyGroup.scale.setScalar(Math.max(0.01, 1 - dissolve * dissolve));

  const flare = Math.sin(Math.min(1, t / 0.7) * Math.PI) * 1.15;
  for (const m of rig.hitFlashMaterials) {
    m.emissive.setRGB(flare * 0.95, flare * 0.48, flare * 0.12);
  }

  if (rig.shadowPlane) {
    (rig.shadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.48 * (1 - t);
  }
}
