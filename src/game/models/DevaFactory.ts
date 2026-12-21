import * as THREE from 'three';
import type { Boon, DevaId, LevelConfig } from '../../types/game';
import {
  createBrushedGoldMaterial,
  createClothMaterial,
  createEmissiveGlowMaterial,
  createEyeIrisMaterial,
  createGemMaterial,
  createHairMaterial,
  createIvoryMaterial,
  createLeatherMaterial,
  createLipMaterial,
  createOrnateGoldMaterial,
  createScleraMaterial,
  createSkinMaterial,
} from '../rendering/Materials';
import { getAuraMandalaTexture } from '../rendering/ProceduralTextures';
import {
  buildArticulatedHand,
  buildRealisticEye,
  buildSculptedEar,
  buildSculptedFoot,
  createAnatomicalLimbGeometry,
  createAnatomicalNeckGeometry,
  createLotusPetalGeometry,
  createPleatedLatheGeometry,
  createRibbonGeometry,
  createSculptedHeadGeometry,
  createSculptedTorsoGeometry,
  createTaperedTubeGeometry,
  type LimbKind,
} from './SculptHelpers';

export interface DevaAnimState {
  lastTime: number;
  stridePhase: number;
  smoothSpeed: number;
  pelvisX: number;
  pelvisY: number;
  pelvisRotY: number;
  pelvisRotZ: number;
  torsoX: number;
  torsoY: number;
  torsoZ: number;
  headX: number;
  headY: number;
  lShX: number;
  lShZ: number;
  lElX: number;
  rShX: number;
  rShZ: number;
  rElX: number;
  lHipX: number;
  rHipX: number;
  lShinX: number;
  rShinX: number;
  blinkSeed: number;
}

export interface DevaRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightShoulder: THREE.Group;
  rightForearm: THREE.Group;
  extraLeftShoulder?: THREE.Group;
  extraRightShoulder?: THREE.Group;
  leftHip: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightHip: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  weaponPivot: THREE.Group;
  weaponDynamicParts: THREE.Object3D[];
  slashArc: THREE.Mesh;
  flameTongues: THREE.Mesh[];
  sahasrakshaEyes: THREE.Mesh[];
  scarfEnds: THREE.Object3D[];
  frontSashPivot?: THREE.Group;
  hairPivots: THREE.Group[];
  eyelids: THREE.Group[];
  haloGroup?: THREE.Group;
  haloInnerGroup?: THREE.Group;
  capePivot?: THREE.Object3D;
  bannerMesh?: THREE.Object3D;
  wardShell: THREE.Mesh;
  twinGroup?: THREE.Group;
  twinRightArm?: THREE.Group;
  twinLeftLeg?: THREE.Group;
  twinRightLeg?: THREE.Group;
  auraRing: THREE.Mesh;
  animState: DevaAnimState;
}

interface DevaPalette {
  skinMat: THREE.Material;
  skinSculptMat: THREE.Material;
  earInnerMat: THREE.Material;
  lipMat: THREE.Material;
  robeMat: THREE.Material;
  scarfMat: THREE.Material;
  goldMat: THREE.Material;
  bronzeMat: THREE.Material;
  leatherMat: THREE.Material;
  accentMat: THREE.Material;
  gemMat: THREE.Material;
  hairMat: THREE.Material;
  lashMat: THREE.Material;
  ivoryMat: THREE.Material;
  scleraMat: THREE.Material;
  irisMat: THREE.Material;
}

function getDevaIrisHex(devaId: DevaId): string {
  switch (devaId) {
    case 'marut':
      return '#6ea8c9';
    case 'ashvins':
      return '#8a5a32';
    case 'vayu':
      return '#4e9e8c';
    case 'agni':
      return '#d96b27';
    case 'varuna':
      return '#2e7db8';
    case 'yama':
      return '#b8762c';
    case 'kubera':
      return '#6b5328';
    case 'surya':
      return '#d48d24';
    case 'kartikeya':
      return '#6b4226';
    case 'indra':
      return '#3b82b8';
  }
}

function getDevaHairColors(devaId: DevaId): { base: string; sheen: string; lash: string } {
  if (devaId === 'agni') return { base: '#3d150b', sheen: '#a8421a', lash: '#240b06' };
  if (devaId === 'surya') return { base: '#21140d', sheen: '#6e4219', lash: '#140c08' };
  if (devaId === 'varuna') return { base: '#0f1826', sheen: '#2d4d70', lash: '#0a101a' };
  if (devaId === 'vayu') return { base: '#141f21', sheen: '#3a595c', lash: '#0c1314' };
  if (devaId === 'yama') return { base: '#13111c', sheen: '#433159', lash: '#0b0910' };
  return { base: '#141118', sheen: '#3b2b22', lash: '#0c0a0e' };
}

function buildAnatomicalLimb(
  kind: LimbKind,
  length: number,
  rTop: number,
  rMid: number,
  rBot: number,
  mat: THREE.Material,
  sx: number
): THREE.Mesh {
  const geo = createAnatomicalLimbGeometry(kind, length, rTop, rMid, rBot, sx, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sampleBlink(time: number, seed: number): number {
  const cycle = 3.7 + Math.sin(seed * 2.1 + Math.floor(time / 7.5)) * 0.65;
  const phase = (time + seed) % cycle;
  if (phase > 0.16) return 0;
  return Math.sin((phase / 0.16) * Math.PI);
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/**
 * Tiered sculpted Kirita Makuta crown with filigree profile, arched lotus diadem,
 * pearl bands, faceted center jewel, and Deva-specific crest ornaments.
 */
function buildCrown(
  pal: DevaPalette,
  level: number,
  devaId: DevaId
): THREE.Group {
  const crown = new THREE.Group();
  const isHigh = level >= 7;
  const isRoyal = devaId === 'indra' || devaId === 'surya' || devaId === 'kartikeya';
  const hScale = isRoyal ? 1.38 : isHigh ? 1.24 : 1.02;

  const profile =
    devaId === 'kubera'
      ? [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.245, 0.0),
          new THREE.Vector2(0.268, 0.06),
          new THREE.Vector2(0.24, 0.12),
          new THREE.Vector2(0.262, 0.19),
          new THREE.Vector2(0.215, 0.29),
          new THREE.Vector2(0.145, 0.38),
          new THREE.Vector2(0.095, 0.44),
          new THREE.Vector2(0.005, 0.54),
        ]
      : [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.228, 0.0),
          new THREE.Vector2(0.252, 0.055),
          new THREE.Vector2(0.215, 0.095 * hScale),
          new THREE.Vector2(0.236, 0.135 * hScale),
          new THREE.Vector2(0.185, 0.195 * hScale),
          new THREE.Vector2(0.198, 0.235 * hScale),
          new THREE.Vector2(0.145, 0.305 * hScale),
          new THREE.Vector2(0.152, 0.345 * hScale),
          new THREE.Vector2(0.092, 0.425 * hScale),
          new THREE.Vector2(0.055, 0.495 * hScale),
          new THREE.Vector2(0.005, 0.59 * hScale),
        ];
  const lathe = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 20),
    devaId === 'yama' ? pal.bronzeMat : pal.goldMat
  );
  lathe.castShadow = true;
  crown.add(lathe);

  // Horizontal jeweled tier rings
  const tierYs = isHigh ? [0.06, 0.16 * hScale, 0.27 * hScale, 0.37 * hScale] : [0.06, 0.18 * hScale, 0.3 * hScale];
  const tierRs = isHigh ? [0.248, 0.222, 0.182, 0.132] : [0.244, 0.205, 0.148];
  tierYs.forEach((ty, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(tierRs[i], 0.014, 6, 20),
      i === 0 ? pal.goldMat : i % 2 === 1 ? pal.gemMat : pal.goldMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ty;
    crown.add(ring);
  });

  // Sculpted lotus-petal diadem crest around brow
  const petalGeo = createLotusPetalGeometry(0.088, isHigh ? 0.19 : 0.15, 0.014);
  const petalCount = isHigh ? 9 : 7;
  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2;
    const isFront = i === 0;
    const petal = new THREE.Mesh(petalGeo, isFront ? pal.goldMat : pal.goldMat);
    petal.position.set(Math.sin(a) * 0.232, 0.045, Math.cos(a) * 0.232);
    petal.rotation.y = a;
    petal.rotation.x = isFront ? -0.1 : -0.24;
    if (isFront) petal.scale.set(1.38, 1.42, 1.2);
    crown.add(petal);
  }

  // Faceted central brow gemstone in gold bezel
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 14), pal.goldMat);
  bezel.position.set(0, 0.14, 0.252);
  crown.add(bezel);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), pal.gemMat);
  gem.scale.set(0.88, 1.18, 0.62);
  gem.position.set(0, 0.14, 0.256);
  crown.add(gem);

  // Side pearl-drop jewel pips on crown rim
  const pipGeo = new THREE.SphereGeometry(0.016, 6, 6);
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = i * 0.42;
    const pip = new THREE.Mesh(pipGeo, i % 2 === 0 ? pal.ivoryMat : pal.gemMat);
    pip.position.set(Math.sin(a) * 0.252, 0.052, Math.cos(a) * 0.252);
    crown.add(pip);
  }

  // Finial kalasha lotus bud spire
  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), pal.goldMat);
  finialOrb.position.y = (devaId === 'kubera' ? 0.55 : 0.6 * hScale);
  crown.add(finialOrb);
  const finialTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), pal.gemMat);
  finialTip.scale.set(0.75, 1.55, 0.75);
  finialTip.position.y = finialOrb.position.y + 0.058;
  crown.add(finialTip);

  // Distinctive Deva-specific crown silhouettes
  if (devaId === 'marut' || devaId === 'ashvins' || devaId === 'vayu') {
    const wingLen = devaId === 'vayu' ? 0.28 : 0.23;
    const wGeo = createLotusPetalGeometry(0.095, wingLen, 0.012);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wGeo, devaId === 'ashvins' ? pal.goldMat : pal.gemMat);
      w.position.set(sx * 0.24, 0.13, 0.02);
      w.rotation.z = -sx * 0.78;
      w.rotation.y = sx * 0.35;
      crown.add(w);
    }
  } else if (devaId === 'yama') {
    // Sweeping gilded buffalo-horn imperial war-crest
    for (const sx of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.22, 0.14, 0.02),
        new THREE.Vector3(sx * 0.44, 0.22, -0.04),
        new THREE.Vector3(sx * 0.48, 0.48, 0.06),
      ]);
      crown.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(hCurve, 10, 0.042, 0.008, 7, { ridgeAmp: 0.006, ridgeFreq: 8 }),
          pal.goldMat
        )
      );
    }
  } else if (devaId === 'kartikeya') {
    // Royal emerald-and-gold peacock feather kalgi crest
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.24;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.009, 0.28 - Math.abs(i) * 0.03, 5),
        pal.goldMat
      );
      stem.position.set(Math.sin(a) * 0.11, finialOrb.position.y + 0.06, -0.08);
      stem.rotation.z = -a;
      stem.rotation.x = -0.22;
      crown.add(stem);
      const eye = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.032, 0),
        Math.abs(i) % 2 === 0 ? pal.goldMat : pal.gemMat
      );
      eye.scale.set(0.85, 1.35, 0.45);
      eye.position.set(Math.sin(a) * 0.22, finialOrb.position.y + 0.2 - Math.abs(i) * 0.025, -0.14);
      crown.add(eye);
    }
  } else if (devaId === 'varuna') {
    // Swept golden wave-fin crown wings
    const finGeo = createLotusPetalGeometry(0.11, 0.26, 0.014);
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, pal.gemMat);
      fin.position.set(sx * 0.23, 0.18, -0.02);
      fin.rotation.z = -sx * 0.62;
      fin.rotation.y = sx * 0.42;
      crown.add(fin);
    }
  } else if (devaId === 'indra' || devaId === 'surya') {
    // Ornate fanned temple-arch side flares (Makara-Karna ears)
    const flareGeo = createLotusPetalGeometry(0.12, 0.28, 0.014);
    for (const sx of [-1, 1]) {
      const flare = new THREE.Mesh(flareGeo, pal.goldMat);
      flare.position.set(sx * 0.24, 0.11, 0.04);
      flare.rotation.z = -sx * 0.92;
      flare.rotation.y = sx * 0.28;
      crown.add(flare);
    }
  }

  return crown;
}

/**
 * Anatomically sculpted serene Indian mythic face built from a continuous deformed
 * cranium with baked orbital/nasal AO & warmth, layered realistic eyes with blinkable
 * lids, natural Cupid's-bow lips, feathered brows, sculpted ears with Kundala earrings,
 * full scalp cap, sideburns, flowing flattened wavy hair locks, and sacred Tilak.
 */
function buildSculptedHead(
  pal: DevaPalette,
  devaId: DevaId,
  scale = 1,
  includeHairAndCrown = true,
  level = 1,
  out?: { eyelids: THREE.Group[]; hairPivots: THREE.Group[] }
): THREE.Group {
  const head = new THREE.Group();
  const isKubera = devaId === 'kubera';
  const isStern = devaId === 'yama' || devaId === 'agni';

  const { geometry: headGeo, landmarks: lm } = createSculptedHeadGeometry({
    radius: 0.2 * scale,
    isAsura: false,
    jawWidth: isKubera ? 1.15 : devaId === 'yama' ? 1.07 : 1.0,
    browStrength: isStern ? 1.2 : 1.0,
    cheekboneStrength: isKubera ? 0.86 : 1.08,
    widthSegs: includeHairAndCrown ? 34 : 22,
    heightSegs: includeHairAndCrown ? 28 : 18,
  });
  const headMesh = new THREE.Mesh(headGeo, pal.skinSculptMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Subtle recessed dark nostril pips tucked cleanly beneath the sculpted alar wings
  for (const sx of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0075 * scale, 6, 5), pal.earInnerMat);
    nostril.scale.set(1.15, 0.52, 0.85);
    nostril.position.set(sx * 0.015 * scale, lm.noseTip.y - 0.012 * scale, lm.noseTip.z - 0.018 * scale);
    head.add(nostril);
  }

  // Realistic layered eyes (sclera, bowed textured iris, upper/lower lids) & feathered brows
  for (const sx of [-1, 1]) {
    const { group: eyeGrp, upperLid } = buildRealisticEye({
      radius: lm.eyeRadius,
      sx,
      scleraMat: pal.scleraMat,
      irisMat: pal.irisMat,
      lidMat: pal.skinMat,
      lashMat: pal.lashMat,
      isAsura: false,
    });
    eyeGrp.position.set(sx * lm.eyePos.x, lm.eyePos.y, lm.eyePos.z);
    head.add(eyeGrp);
    if (out) out.eyelids.push(upperLid);

    // Tapered flattened eyebrow tracing sculpted supraorbital landmarks
    const sternDip = isStern ? -0.006 * scale : 0;
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * lm.browInner.x, lm.browInner.y + sternDip, lm.browInner.z + 0.007 * scale),
      new THREE.Vector3(sx * lm.browMid.x, lm.browMid.y + (isStern ? 0.004 * scale : 0), lm.browMid.z + 0.008 * scale),
      new THREE.Vector3(sx * lm.browOuter.x, lm.browOuter.y, lm.browOuter.z + 0.006 * scale),
    ]);
    head.add(
      new THREE.Mesh(
        createTaperedTubeGeometry(
          browCurve,
          8,
          (isStern ? 0.0105 : 0.0085) * scale,
          0.0028 * scale,
          6,
          { flattenN: 0.52 }
        ),
        pal.hairMat
      )
    );
  }

  // Sacred forehead Tilak (Urdhva Pundra twin sandalwood/gold strokes + central jewel bindi)
  const fx = lm.foreheadPos.x;
  const fy = lm.foreheadPos.y;
  const fz = lm.foreheadPos.z + 0.008 * scale;
  for (const sx of [-1, 1]) {
    const strokeC = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + sx * 0.004 * scale, fy - 0.02 * scale, fz + 0.002 * scale),
      new THREE.Vector3(fx + sx * 0.012 * scale, fy + 0.004 * scale, fz + 0.001 * scale),
      new THREE.Vector3(fx + sx * 0.014 * scale, fy + 0.028 * scale, fz - 0.004 * scale),
    ]);
    head.add(
      new THREE.Mesh(
        createTaperedTubeGeometry(strokeC, 6, 0.0045 * scale, 0.0022 * scale, 5, { flattenN: 0.5 }),
        pal.goldMat
      )
    );
  }
  const tilakGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.011 * scale, 0), pal.gemMat);
  tilakGem.scale.set(0.82, 1.32, 0.45);
  tilakGem.position.set(fx, fy - 0.002 * scale, fz + 0.004 * scale);
  head.add(tilakGem);

  // Natural sculpted Cupid's-bow upper lip, fuller lower lip & subtle parting shadow
  const my = lm.mouthCenter.y;
  const mz = lm.mouthCenter.z;
  const mW = 0.046 * scale;
  const upperLipC = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mW, my + 0.002 * scale, mz - 0.013 * scale),
    new THREE.Vector3(-mW * 0.36, my + 0.009 * scale, mz + 0.004 * scale),
    new THREE.Vector3(0, my + 0.006 * scale, mz + 0.006 * scale),
    new THREE.Vector3(mW * 0.36, my + 0.009 * scale, mz + 0.004 * scale),
    new THREE.Vector3(mW, my + 0.002 * scale, mz - 0.013 * scale),
  ]);
  head.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(upperLipC, 10, 0.0036 * scale, 0.0036 * scale, 6, { flattenN: 0.65 }),
      pal.lipMat
    )
  );
  const lowerLipC = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mW * 0.88, my, mz - 0.011 * scale),
    new THREE.Vector3(0, my - 0.0085 * scale, mz + 0.006 * scale),
    new THREE.Vector3(mW * 0.88, my, mz - 0.011 * scale),
  ]);
  head.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(lowerLipC, 8, 0.005 * scale, 0.005 * scale, 6, { flattenN: 0.68 }),
      pal.lipMat
    )
  );
  // Subtle rounded fullness center of lower lip & serene shadow seam
  const lipFull = new THREE.Mesh(new THREE.SphereGeometry(0.01 * scale, 8, 6), pal.lipMat);
  lipFull.scale.set(2.4, 0.68, 0.72);
  lipFull.position.set(0, my - 0.007 * scale, mz + 0.001 * scale);
  head.add(lipFull);

  // Dignified sculpted facial hair for Yama, Kubera, and Agni
  if (devaId === 'yama' || devaId === 'agni' || devaId === 'kubera') {
    const isAgni = devaId === 'agni';
    for (const sx of [-1, 1]) {
      const stacheCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.004 * scale, my + 0.02 * scale, mz + 0.006 * scale),
        new THREE.Vector3(sx * 0.042 * scale, my + 0.012 * scale, mz - 0.002 * scale),
        new THREE.Vector3(sx * 0.078 * scale, my - (isAgni ? 0.004 : -0.004) * scale, mz - 0.028 * scale),
        new THREE.Vector3(sx * 0.098 * scale, my + (devaId === 'kubera' ? 0.014 : 0.006) * scale, mz - 0.044 * scale),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(stacheCurve, 8, 0.012 * scale, 0.0028 * scale, 6, { flattenN: 0.58 }),
          pal.hairMat
        )
      );
    }
    if (isAgni) {
      // Sculpted layered multi-lock royal beard hugging the chin & mandible (no flat cone!)
      const beardCount = 7;
      for (let i = 0; i < beardCount; i++) {
        const t = (i / (beardCount - 1)) * 2 - 1;
        const centerFactor = 1 - Math.abs(t);
        const bx = t * 0.078 * scale;
        const bz = lm.chinPos.z - Math.abs(t) * 0.068 * scale;
        const len = (0.048 + centerFactor * 0.068) * scale;
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx * 0.92, lm.chinPos.y + 0.042 * scale, bz - 0.008 * scale),
          new THREE.Vector3(bx * 0.68, lm.chinPos.y - len * 0.35, bz + 0.008 * scale),
          new THREE.Vector3(bx * 0.28, lm.chinPos.y - len, bz - 0.004 * scale),
        ]);
        head.add(
          new THREE.Mesh(
            createTaperedTubeGeometry(bCurve, 6, (0.018 + centerFactor * 0.008) * scale, 0.0045 * scale, 5, {
              flattenN: 0.52,
            }),
            pal.hairMat
          )
        );
      }
      // Chin soul-patch bridge beneath lower lip
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.022 * scale, 8, 6), pal.hairMat);
      patch.scale.set(1.05, 0.85, 0.55);
      patch.position.set(0, my - 0.032 * scale, mz - 0.002 * scale);
      head.add(patch);
    }
  }

  // Sculpted ears + dangling ornate Makara-Kundala tiered earrings
  for (const sx of [-1, 1]) {
    const ear = buildSculptedEar(pal.skinMat, pal.earInnerMat, scale, sx, false);
    ear.position.set(sx * lm.earPos.x, lm.earPos.y, lm.earPos.z);
    head.add(ear);

    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.036 * scale, 0.009 * scale, 6, 12), pal.goldMat);
    hoop.rotation.y = Math.PI / 2;
    hoop.position.set(sx * (lm.earPos.x + 0.012 * scale), lm.earPos.y - 0.068 * scale, lm.earPos.z + 0.002 * scale);
    head.add(hoop);

    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.013 * scale, 7, 6), pal.ivoryMat);
    pearl.position.set(sx * (lm.earPos.x + 0.014 * scale), lm.earPos.y - 0.104 * scale, lm.earPos.z + 0.002 * scale);
    head.add(pearl);

    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.017 * scale, 0), pal.gemMat);
    drop.scale.set(0.85, 1.28, 0.85);
    drop.position.set(sx * (lm.earPos.x + 0.014 * scale), lm.earPos.y - 0.126 * scale, lm.earPos.z + 0.002 * scale);
    head.add(drop);
  }

  if (includeHairAndCrown) {
    // Full textured scalp hair cap hugging the rear & crown behind the hairline (zero bald gaps)
    const scalpGeo = new THREE.SphereGeometry(0.204 * scale, 22, 16, Math.PI * 0.1, Math.PI * 1.8, 0, Math.PI * 0.64);
    scalpGeo.rotateY(Math.PI / 2);
    const scalp = new THREE.Mesh(scalpGeo, pal.hairMat);
    scalp.scale.set(0.95, 1.12, 1.06);
    scalp.position.set(0, 0.018 * scale, -0.022 * scale);
    scalp.rotation.x = -0.22;
    scalp.castShadow = true;
    head.add(scalp);

    // Soft sculpted temple hairline & sideburns framing both sides of the face
    for (const sx of [-1, 1]) {
      const burnC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.145 * scale, 0.125 * scale, 0.088 * scale),
        new THREE.Vector3(sx * 0.168 * scale, 0.062 * scale, 0.068 * scale),
        new THREE.Vector3(sx * 0.172 * scale, -0.018 * scale, 0.048 * scale),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(burnC, 6, 0.022 * scale, 0.006 * scale, 5, { flattenN: 0.36 }),
          pal.hairMat
        )
      );
    }

    // Overlapping flattened wavy hair locks mounted on individual sway pivots
    const lockCount = devaId === 'vayu' ? 13 : 11;
    const isWindy = devaId === 'vayu' || devaId === 'marut';
    for (let i = 0; i < lockCount; i++) {
      const t = (i / (lockCount - 1)) * 2 - 1;
      const a = t * 1.38;
      const centerBias = 1 - Math.abs(t);
      const flare = (isWindy ? 0.13 : 0.042) * (0.65 + 0.55 * centerBias);
      const length = (0.28 + centerBias * 0.12 + (i % 2) * 0.04) * scale;
      const wave = (i % 2 === 0 ? 1 : -1) * 0.024 * scale;

      const rootX = Math.sin(a) * 0.162 * scale;
      const rootY = (0.095 - Math.abs(t) * 0.055) * scale;
      const rootZ = -Math.cos(a) * 0.168 * scale - 0.01 * scale;

      const pivot = new THREE.Group();
      pivot.position.set(rootX, rootY, rootZ);
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.sin(a) * (0.035 + flare * 0.35) * scale + wave, -length * 0.38, (-0.038 - flare * 0.55) * scale),
        new THREE.Vector3(Math.sin(a) * (0.048 + flare * 0.7) * scale - wave * 0.7, -length * 0.74, (-0.018 - flare * 1.05) * scale),
        new THREE.Vector3(Math.sin(a) * (0.032 + flare * 0.9) * scale + wave * 0.4, -length, (-0.045 - flare * 1.35) * scale),
      ]);
      const lockMesh = new THREE.Mesh(
        createTaperedTubeGeometry(hCurve, 8, (0.044 + centerBias * 0.012) * scale, 0.008 * scale, 6, {
          flattenN: 0.42,
          flattenB: 1.05,
        }),
        pal.hairMat
      );
      lockMesh.castShadow = true;
      pivot.add(lockMesh);
      head.add(pivot);
      if (out) out.hairPivots.push(pivot);
    }

    const crown = buildCrown(pal, level, devaId);
    crown.position.y = lm.crownY - 0.006 * scale;
    crown.scale.setScalar(scale);
    head.add(crown);
  }

  return head;
}

/**
 * Ornate Prabhamandala radiant celestial halo behind the deity's head/shoulders.
 */
function buildPrabhamandala(
  pal: DevaPalette,
  devaId: DevaId
): { outer: THREE.Group; inner: THREE.Group } {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  outer.add(inner);

  const isSurya = devaId === 'surya';
  const isIndra = devaId === 'indra';
  const isYama = devaId === 'yama';
  const outerR = isSurya ? 0.72 : isIndra ? 0.66 : isYama ? 0.58 : 0.52;

  // Sculpted outer gold filigree ring + beaded studs
  outer.add(new THREE.Mesh(new THREE.TorusGeometry(outerR, 0.024, 8, 36), pal.goldMat));
  outer.add(new THREE.Mesh(new THREE.TorusGeometry(outerR - 0.055, 0.01, 6, 32), pal.accentMat));

  // Counter-rotating inner lattice ring with lotus petals
  const innerR = outerR - 0.13;
  inner.add(new THREE.Mesh(new THREE.TorusGeometry(innerR, 0.016, 6, 28), pal.goldMat));

  const spokeCount = isSurya ? 12 : isYama ? 8 : isIndra ? 10 : 8;
  const spokeGeo = new THREE.CylinderGeometry(0.009, 0.009, innerR * 2, 5);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, i % 2 === 0 ? pal.goldMat : pal.gemMat);
    spoke.rotation.z = a;
    inner.add(spoke);
  }

  // Alternating flame/lotus rays radiating from the outer rim
  const rayCount = isSurya ? 20 : isIndra ? 16 : 12;
  const longGeo = createLotusPetalGeometry(0.075, isSurya ? 0.28 : 0.2, 0.012);
  const shortGeo = createLotusPetalGeometry(0.06, isSurya ? 0.16 : 0.12, 0.01);
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    const isLong = i % 2 === 0;
    const ray = new THREE.Mesh(
      isLong ? longGeo : shortGeo,
      isLong ? pal.accentMat : pal.goldMat
    );
    ray.position.set(Math.cos(a) * outerR, Math.sin(a) * outerR, 0);
    ray.rotation.z = a - Math.PI / 2;
    outer.add(ray);
  }

  return { outer, inner };
}

/**
 * Tiered sculpted Skandhamala / Keyura pauldron & upper-arm ornament.
 */
function buildPauldron(pal: DevaPalette, isHeavy: boolean, sx: number): THREE.Group {
  const g = new THREE.Group();
  const baseR = isHeavy ? 0.15 : 0.128;

  // Main upper sculpted dome cap
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(baseR, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    pal.goldMat
  );
  dome.scale.set(1.18, 0.92, 1.06);
  dome.position.y = 0.02;
  dome.castShadow = true;
  g.add(dome);

  // Lower overlapping curved lames
  const lower = new THREE.Mesh(
    new THREE.SphereGeometry(baseR * 0.94, 10, 8, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.42),
    pal.bronzeMat
  );
  lower.scale.set(1.22, 0.88, 1.08);
  lower.position.set(sx * 0.02, -0.055, 0);
  g.add(lower);

  // Outer jewel crest
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), pal.gemMat);
  gem.position.set(sx * baseR * 0.95, 0.015, 0);
  g.add(gem);

  if (isHeavy) {
    // Swept golden lotus wing fin
    const fin = new THREE.Mesh(createLotusPetalGeometry(0.11, 0.2, 0.014), pal.goldMat);
    fin.position.set(sx * 0.09, 0.09, -0.01);
    fin.rotation.z = -sx * 0.72;
    g.add(fin);
  }
  return g;
}

/**
 * Miniature iconic divine attributes held in the upper hands of 4-armed Devas
 * (and the Ashvin twin's healing Amrita Kalasha).
 */
function buildSecondaryAttribute(
  kind: 'lotus' | 'conch' | 'kalasha' | 'flame' | 'wheel' | 'ankusha' | 'axe' | 'chakra' | 'gem_orb',
  pal: DevaPalette
): THREE.Group {
  const g = new THREE.Group();
  switch (kind) {
    case 'lotus': {
      const petalGeo = createLotusPetalGeometry(0.068, 0.14, 0.01);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const p = new THREE.Mesh(petalGeo, pal.accentMat);
        p.rotation.y = a;
        p.rotation.x = 0.58;
        g.add(p);
      }
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), pal.goldMat));
      break;
    }
    case 'conch': {
      const conchProf = [
        new THREE.Vector2(0.004, -0.14),
        new THREE.Vector2(0.038, -0.08),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.078, 0.07),
        new THREE.Vector2(0.042, 0.11),
        new THREE.Vector2(0.005, 0.15),
      ];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(conchProf, 12), pal.ivoryMat));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.012, 6, 14), pal.goldMat);
      band.rotation.x = Math.PI / 2;
      g.add(band);
      break;
    }
    case 'kalasha': {
      const potProf = [
        new THREE.Vector2(0.01, -0.1),
        new THREE.Vector2(0.095, -0.07),
        new THREE.Vector2(0.115, 0.01),
        new THREE.Vector2(0.055, 0.08),
        new THREE.Vector2(0.075, 0.115),
        new THREE.Vector2(0.048, 0.115),
      ];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(potProf, 14), pal.goldMat));
      const nectar = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), pal.accentMat);
      nectar.position.y = 0.145;
      g.add(nectar);
      break;
    }
    case 'flame': {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.045, 0.06, 10), pal.goldMat);
      g.add(bowl);
      const outer = new THREE.Mesh(createLotusPetalGeometry(0.11, 0.24, 0.04), pal.accentMat);
      outer.position.y = 0.02;
      g.add(outer);
      break;
    }
    case 'wheel':
    case 'chakra': {
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 20), pal.goldMat));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4), pal.accentMat);
        sp.rotation.z = a;
        g.add(sp);
      }
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), pal.accentMat));
      break;
    }
    case 'ankusha': {
      // Indra's golden elephant goad
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.56, 7), pal.goldMat);
      shaft.position.y = 0.16;
      g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), pal.accentMat);
      tip.position.y = 0.5;
      g.add(tip);
      const hookCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.36, 0),
        new THREE.Vector3(0.14, 0.4, 0),
        new THREE.Vector3(0.18, 0.24, 0),
      ]);
      g.add(new THREE.Mesh(createTaperedTubeGeometry(hookCurve, 8, 0.022, 0.005, 6), pal.goldMat));
      break;
    }
    case 'axe': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.56, 7), pal.goldMat);
      shaft.position.y = 0.16;
      g.add(shaft);
      const blade = new THREE.Mesh(createLotusPetalGeometry(0.14, 0.26, 0.014), pal.accentMat);
      blade.position.set(0.02, 0.38, 0);
      blade.rotation.z = -Math.PI / 2;
      g.add(blade);
      break;
    }
    case 'gem_orb': {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), pal.gemMat);
      g.add(orb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.014, 6, 16), pal.goldMat);
      ring.rotation.x = Math.PI / 2.4;
      g.add(ring);
      break;
    }
  }
  return g;
}

function buildWeapon(
  config: LevelConfig,
  pal: DevaPalette,
  boons: Boon[]
): { pivot: THREE.Group; dynamicParts: THREE.Object3D[]; bannerMesh?: THREE.Object3D } {
  const pivot = new THREE.Group();
  const dynamicParts: THREE.Object3D[] = [];
  let bannerMesh: THREE.Object3D | undefined;

  const shaftMat = new THREE.MeshPhysicalMaterial({
    color: '#5a250a',
    roughness: 0.42,
    metalness: 0.26,
    clearcoat: 0.3,
  });

  switch (config.weaponType) {
    case 'storm_spear':
    case 'fire_spear':
    case 'divine_vel': {
      const isVel = config.weaponType === 'divine_vel';
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.036, 2.02, 12),
        isVel ? pal.goldMat : shaftMat
      );
      shaft.position.y = 0.56;
      shaft.castShadow = true;
      pivot.add(shaft);

      // Ornate lotus grip collars & spiked butt-cap
      for (const gy of [-0.4, 0.1, 0.34, 1.32, 1.44]) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(gy > 1.3 ? 0.062 : 0.048, 0.016, 6, 14),
          pal.goldMat
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = gy;
        pivot.add(collar);
      }
      const butt = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 8), pal.goldMat);
      butt.rotation.x = Math.PI;
      butt.position.y = -0.52;
      pivot.add(butt);

      // Flared lotus socket cup
      const cupProf = [
        new THREE.Vector2(0.045, 0),
        new THREE.Vector2(0.115, 0.08),
        new THREE.Vector2(0.085, 0.14),
      ];
      const cup = new THREE.Mesh(new THREE.LatheGeometry(cupProf, 12), pal.goldMat);
      cup.position.y = 1.4;
      pivot.add(cup);

      // Sculpted leaf-shaped beveled Vel / Spearhead with raised golden fuller spine
      const bladeW = isVel ? 0.24 : 0.16;
      const bladeH = isVel ? 0.72 : 0.6;
      const bladeGeo = createLotusPetalGeometry(bladeW * 1.45, bladeH, 0.026);
      const blade = new THREE.Mesh(bladeGeo, pal.accentMat);
      blade.position.y = 1.48;
      blade.castShadow = true;
      pivot.add(blade);

      // Inner gold filigree edge frame & central rune spine
      const spine = new THREE.Mesh(
        new THREE.ConeGeometry(0.028, bladeH * 0.86, 4),
        pal.goldMat
      );
      spine.position.set(0, 1.48 + bladeH * 0.42, 0);
      pivot.add(spine);

      // Graceful curved winged crossbar guard
      for (const sx of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.42, 0),
          new THREE.Vector3(sx * 0.16, 1.46, 0),
          new THREE.Vector3(sx * 0.24, 1.62, 0),
        ]);
        pivot.add(
          new THREE.Mesh(createTaperedTubeGeometry(curve, 8, 0.026, 0.006, 6), pal.goldMat)
        );
      }

      // Subtle orbiting energy halo ring around blade collar (this spins, NOT the flat blade!)
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.011, 6, 20), pal.accentMat);
      halo.position.y = 1.56;
      halo.rotation.x = Math.PI / 2.6;
      pivot.add(halo);
      dynamicParts.push(halo);
      break;
    }

    case 'twin_staffs': {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.76, 12), pal.goldMat);
      staff.position.y = 0.52;
      staff.castShadow = true;
      pivot.add(staff);

      for (const gy of [-0.34, 0.15, 1.28]) {
        const c = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.016, 6, 14), pal.bronzeMat);
        c.rotation.x = Math.PI / 2;
        c.position.y = gy;
        pivot.add(c);
      }

      // Lotus cradle holding spinning armillary dawn-orb
      const cradle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.04, 0.14, 10),
        pal.goldMat
      );
      cradle.position.y = 1.36;
      pivot.add(cradle);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), pal.accentMat);
      orb.position.y = 1.56;
      pivot.add(orb);
      dynamicParts.push(orb);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 22), pal.goldMat);
      ring.position.y = 1.56;
      pivot.add(ring);
      dynamicParts.push(ring);

      const crossRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 6, 20), pal.accentMat);
      crossRing.position.y = 1.56;
      crossRing.rotation.x = Math.PI / 2.5;
      pivot.add(crossRing);
      dynamicParts.push(crossRing);

      // Tiny twin golden dawn-wings flanking the staff head
      const wGeo = createLotusPetalGeometry(0.08, 0.24, 0.01);
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(wGeo, pal.goldMat);
        w.position.set(sx * 0.11, 1.34, 0);
        w.rotation.z = -sx * 0.65;
        pivot.add(w);
      }
      break;
    }

    case 'wind_banner': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 2.28, 12), pal.goldMat);
      pole.position.y = 0.68;
      pole.castShadow = true;
      pivot.add(pole);

      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), pal.goldMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0.15, 1.76, 0);
      pivot.add(crossbar);

      const spearTip = new THREE.Mesh(createLotusPetalGeometry(0.14, 0.34, 0.016), pal.accentMat);
      spearTip.position.y = 1.8;
      pivot.add(spearTip);

      // Sculpted wavy double-tailed silk Dhvaja pennant (flutters gently, never spins 360)
      const flagCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.03, 1.34, 0),
        new THREE.Vector3(0.38, 1.38, 0.08),
        new THREE.Vector3(0.76, 1.32, -0.06),
        new THREE.Vector3(1.06, 1.36, 0.05),
      ]);
      const flagMat = createClothMaterial(config.robeColor, '#a7f3d0');
      const flag = new THREE.Mesh(
        createRibbonGeometry(flagCurve, 12, 0.88, 0.52, 0.25, 0.18),
        flagMat
      );
      flag.castShadow = true;
      pivot.add(flag);

      // Glowing emblem ring sewn near hoist
      const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 6, 18), pal.accentMat);
      emblem.position.set(0.36, 1.36, 0.09);
      flag.add(emblem);
      bannerMesh = flag;
      break;
    }

    case 'pasha_noose': {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.56, 10), pal.goldMat);
      grip.position.y = 0.16;
      pivot.add(grip);

      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.038, 10, 32), pal.goldMat);
      rope.position.y = 0.9;
      pivot.add(rope);
      dynamicParts.push(rope);

      // Glowing braided water-energy coil interwoven with gold ring
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.34, 0.022, 48, 8, 2, 3), pal.accentMat);
      knot.position.y = 0.9;
      pivot.add(knot);
      dynamicParts.push(knot);

      // Golden serpent-clasp finial at grip join
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), pal.gemMat);
      clasp.position.y = 0.44;
      pivot.add(clasp);
      break;
    }

    case 'danda_pasha':
    case 'golden_gada': {
      const isGada = config.weaponType === 'golden_gada';
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.048, 1.62, 12),
        isGada ? pal.goldMat : pal.bronzeMat
      );
      shaft.position.y = 0.48;
      shaft.castShadow = true;
      pivot.add(shaft);

      if (isGada) {
        const gadaProf = [
          new THREE.Vector2(0.045, 0),
          new THREE.Vector2(0.2, 0.1),
          new THREE.Vector2(0.32, 0.3),
          new THREE.Vector2(0.28, 0.5),
          new THREE.Vector2(0.15, 0.62),
          new THREE.Vector2(0.006, 0.76),
        ];
        const head = new THREE.Mesh(
          createPleatedLatheGeometry(gadaProf, 24, 12, 0.032),
          pal.goldMat
        );
        head.position.y = 1.08;
        head.castShadow = true;
        pivot.add(head);

        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const gem = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.056, 0),
            i % 2 === 0 ? pal.accentMat : pal.gemMat
          );
          gem.position.set(Math.cos(a) * 0.32, 1.4, Math.sin(a) * 0.32);
          pivot.add(gem);
        }
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), pal.accentMat);
        finial.scale.set(0.75, 1.4, 0.75);
        finial.position.y = 1.9;
        pivot.add(finial);
      } else {
        // Yama's Kaladanda — gilded skull-crowned judgment mace-staff
        const skullGroup = new THREE.Group();
        skullGroup.position.y = 1.44;
        const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), pal.goldMat);
        cranium.scale.set(0.92, 1.08, 1.0);
        skullGroup.add(cranium);
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.16), pal.goldMat);
        jaw.position.set(0, -0.17, 0.05);
        skullGroup.add(jaw);
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), pal.accentMat);
          eye.position.set(sx * 0.078, 0.02, 0.17);
          skullGroup.add(eye);
          const horn = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * 0.16, 0.1, 0),
            new THREE.Vector3(sx * 0.32, 0.22, -0.02),
            new THREE.Vector3(sx * 0.26, 0.38, 0.04),
          ]);
          skullGroup.add(
            new THREE.Mesh(createTaperedTubeGeometry(horn, 7, 0.032, 0.006, 6), pal.bronzeMat)
          );
        }
        pivot.add(skullGroup);

        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 8, 20), pal.accentMat);
        crown.position.y = 1.44;
        crown.rotation.x = Math.PI / 2;
        pivot.add(crown);
        dynamicParts.push(crown);
      }
      break;
    }

    case 'solar_rays': {
      const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 1.32, 12), pal.goldMat);
      wand.position.y = 0.42;
      pivot.add(wand);

      const sunCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), pal.accentMat);
      sunCore.position.y = 1.26;
      pivot.add(sunCore);
      dynamicParts.push(sunCore);

      const chakraGroup = new THREE.Group();
      chakraGroup.position.y = 1.26;
      chakraGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.028, 8, 28), pal.goldMat));
      chakraGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 6, 22), pal.accentMat));
      const rayGeo = createLotusPetalGeometry(0.068, 0.22, 0.012);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const spike = new THREE.Mesh(rayGeo, i % 2 === 0 ? pal.accentMat : pal.goldMat);
        spike.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0);
        spike.rotation.z = a - Math.PI / 2;
        chakraGroup.add(spike);
      }
      pivot.add(chakraGroup);
      dynamicParts.push(chakraGroup);
      break;
    }

    case 'vajra': {
      // Masterpiece double-ended diamond thunderbolt forged from Dadhichi's bones
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.46, 14), pal.goldMat);
      grip.position.y = 0.42;
      grip.castShadow = true;
      pivot.add(grip);

      const centerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), pal.goldMat);
      centerOrb.position.y = 0.42;
      pivot.add(centerOrb);
      const centerBand = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 18), pal.accentMat);
      centerBand.rotation.x = Math.PI / 2;
      centerBand.position.y = 0.42;
      pivot.add(centerBand);

      const lotusPetalGeo = createLotusPetalGeometry(0.065, 0.14, 0.012);
      for (const dir of [-1, 1]) {
        const baseY = 0.42 + dir * 0.24;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 6, 16), pal.goldMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = baseY;
        pivot.add(collar);

        // 8 carved lotus petals cradling each prong head
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const p = new THREE.Mesh(lotusPetalGeo, pal.goldMat);
          p.position.set(Math.cos(a) * 0.085, baseY, Math.sin(a) * 0.085);
          p.rotation.y = -a + Math.PI / 2;
          p.rotation.x = dir > 0 ? 0.55 : Math.PI - 0.55;
          pivot.add(p);
        }

        // Razor central diamond spike
        const coreSpike = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.62, 6), pal.accentMat);
        coreSpike.position.y = 0.42 + dir * 0.64;
        coreSpike.rotation.x = dir > 0 ? 0 : Math.PI;
        pivot.add(coreSpike);

        // 4 gracefully curved, tapered gold-and-lightning makara prongs
        for (let p = 0; p < 4; p++) {
          const angle = (p / 4) * Math.PI * 2;
          const cx = Math.cos(angle);
          const cz = Math.sin(angle);
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(cx * 0.095, 0.42 + dir * 0.34, cz * 0.095),
            new THREE.Vector3(cx * 0.24, 0.42 + dir * 0.56, cz * 0.24),
            new THREE.Vector3(cx * 0.16, 0.42 + dir * 0.78, cz * 0.16),
            new THREE.Vector3(cx * 0.03, 0.42 + dir * 0.92, cz * 0.03),
          ]);
          pivot.add(
            new THREE.Mesh(
              createTaperedTubeGeometry(curve, 12, 0.034, 0.008, 7, { ridgeAmp: 0.005, ridgeFreq: 6 }),
              p % 2 === 0 ? pal.goldMat : pal.accentMat
            )
          );
        }
      }

      // Orbiting crackling storm ring around grip center
      const vRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 6, 22), pal.accentMat);
      vRing.position.y = 0.42;
      vRing.rotation.x = Math.PI / 2.2;
      pivot.add(vRing);
      dynamicParts.push(vRing);
      break;
    }
  }

  // Visible Boon Upgrades on weapon
  const weaponBoons = boons.filter((b) => b.category === 'weapon');
  weaponBoons.slice(0, 4).forEach((b, idx) => {
    const boonGlowMat = createEmissiveGlowMaterial(b.accentColor, 1.55);
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22 + idx * 0.065, 0.014, 8, 22),
      boonGlowMat
    );
    orbitRing.position.y = 1.15;
    orbitRing.rotation.x = Math.PI / 3 + idx * 0.48;
    pivot.add(orbitRing);
    dynamicParts.push(orbitRing);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), boonGlowMat);
    crystal.position.set(0.18, 0.92 + idx * 0.16, 0);
    pivot.add(crystal);
    dynamicParts.push(crystal);
  });

  return { pivot, dynamicParts, bannerMesh };
}

export function createDevaRig(config: LevelConfig, boons: Boon[]): DevaRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isKubera = config.devaId === 'kubera';
  const hasFullCuirass =
    config.devaId === 'kartikeya' ||
    config.devaId === 'indra' ||
    config.devaId === 'surya' ||
    config.devaId === 'yama';
  const isWarrior = hasFullCuirass || config.devaId === 'marut';
  const hasBootGreaves = config.devaId === 'surya' || config.devaId === 'kartikeya' || config.devaId === 'indra';
  const hasCape =
    config.devaId === 'marut' ||
    config.devaId === 'kubera' ||
    config.devaId === 'kartikeya' ||
    config.devaId === 'indra';

  const hairColors = getDevaHairColors(config.devaId);
  const earInnerCol = new THREE.Color(config.skinColor).lerp(new THREE.Color('#4a201c'), 0.42).multiplyScalar(0.62);

  const pal: DevaPalette = {
    skinMat: createSkinMaterial(config.skinColor),
    skinSculptMat: createSkinMaterial(config.skinColor, { vertexColors: true }),
    earInnerMat: new THREE.MeshStandardMaterial({ color: earInnerCol, roughness: 0.78, metalness: 0.0 }),
    lipMat: createLipMaterial(config.skinColor, false),
    robeMat: createClothMaterial(config.robeColor, '#e6b85c'),
    scarfMat: createClothMaterial(config.accentColor, '#f7e3b5'),
    goldMat: createOrnateGoldMaterial('#e6ad2e', 0.018),
    bronzeMat: createBrushedGoldMaterial(config.devaId === 'yama' ? '#6a4c3b' : '#b87d1c'),
    leatherMat: createLeatherMaterial(config.devaId === 'yama' ? '#1f191d' : '#3a2315'),
    accentMat: createEmissiveGlowMaterial(config.accentColor, 1.35),
    gemMat: createGemMaterial(config.accentColor, 0.52),
    hairMat: createHairMaterial(hairColors.base, hairColors.sheen),
    lashMat: new THREE.MeshStandardMaterial({ color: hairColors.lash, roughness: 0.56, metalness: 0.0 }),
    ivoryMat: createIvoryMaterial(),
    scleraMat: createScleraMaterial('#efe7dc', false),
    irisMat: createEyeIrisMaterial(getDevaIrisHex(config.devaId), 'deva', 0.22),
  };

  const eyelids: THREE.Group[] = [];
  const hairPivots: THREE.Group[] = [];

  // Pelvis & ornate draped silk Dhoti (feet soles flush at y = 0)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.965;
  bodyPivot.add(pelvis);

  const hipScaleX = isKubera ? 1.24 : 1.04;
  const hipScaleZ = isKubera ? 1.22 : 0.88;

  const waistMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.295, 0.26, 18),
    pal.robeMat
  );
  waistMesh.scale.set(hipScaleX, 1, hipScaleZ);
  waistMesh.castShadow = true;
  pelvis.add(waistMesh);

  // Pleated double-layered silk dhoti skirt with gold zari hem trim
  const dhotiProf = [
    new THREE.Vector2(0.26, 0.02),
    new THREE.Vector2(0.32, -0.14),
    new THREE.Vector2(0.355, -0.34),
    new THREE.Vector2(0.4, -0.56),
  ];
  const dhoti = new THREE.Mesh(
    createPleatedLatheGeometry(dhotiProf, 30, 13, 0.024),
    pal.robeMat
  );
  dhoti.scale.set(hipScaleX, 1, hipScaleZ);
  dhoti.castShadow = true;
  dhoti.receiveShadow = true;
  pelvis.add(dhoti);

  const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.015, 6, 28), pal.goldMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.position.y = -0.555;
  hemTrim.scale.set(hipScaleX, hipScaleZ, 1);
  pelvis.add(hemTrim);

  // Shorter overlapping upper draped hip-cloth (Kachha / tasset overskirt)
  const overProf = [
    new THREE.Vector2(0.275, 0.02),
    new THREE.Vector2(0.345, -0.12),
    new THREE.Vector2(0.37, -0.26),
  ];
  const overSkirt = new THREE.Mesh(
    createPleatedLatheGeometry(overProf, 24, 11, 0.018),
    pal.scarfMat
  );
  overSkirt.scale.set(hipScaleX, 1, hipScaleZ);
  pelvis.add(overSkirt);

  // Jeweled Mekhala waistband with filigree buckle & hanging pearl/gold swags
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.036, 10, 26), pal.goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.03;
  belt.scale.set(hipScaleX, hipScaleZ, 1);
  pelvis.add(belt);

  const beltLeather = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.024, 8, 24), pal.leatherMat);
  beltLeather.rotation.x = Math.PI / 2;
  beltLeather.position.y = -0.01;
  beltLeather.scale.set(hipScaleX, hipScaleZ, 1);
  pelvis.add(beltLeather);

  const buckleBezel = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 6, 14), pal.goldMat);
  buckleBezel.position.set(0, 0.02, 0.295 * hipScaleZ);
  pelvis.add(buckleBezel);
  const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), pal.gemMat);
  buckleGem.scale.set(0.92, 1.15, 0.55);
  buckleGem.position.set(0, 0.02, 0.305 * hipScaleZ);
  pelvis.add(buckleGem);

  // Articulated cascading silk front sash panel with woven gold border & hanging tassels
  const frontSashPivot = new THREE.Group();
  frontSashPivot.position.set(0, 0.0, 0.295 * hipScaleZ);
  pelvis.add(frontSashPivot);

  const frontSashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.22, 0.048),
    new THREE.Vector3(0, -0.48, 0.068),
    new THREE.Vector3(0, -0.68, 0.038),
  ]);
  const frontSash = new THREE.Mesh(
    createRibbonGeometry(frontSashCurve, 10, 0.165, 0.22, 0, 0.085),
    pal.scarfMat
  );
  frontSash.castShadow = true;
  frontSashPivot.add(frontSash);

  // Woven gold zari piping flanking the silk sash + 3 delicate hem tassels
  for (const sx of [-1, 1]) {
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.078, -0.01, 0.002),
      new THREE.Vector3(sx * 0.098, -0.22, 0.049),
      new THREE.Vector3(sx * 0.115, -0.48, 0.069),
      new THREE.Vector3(sx * 0.106, -0.675, 0.04),
    ]);
    frontSashPivot.add(
      new THREE.Mesh(createTaperedTubeGeometry(edgeCurve, 8, 0.009, 0.009, 5), pal.goldMat)
    );
  }
  for (const [tx, ty] of [
    [-0.088, -0.695],
    [0, -0.635],
    [0.088, -0.695],
  ]) {
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 6), pal.goldMat);
    tassel.position.set(tx, ty, 0.042);
    frontSashPivot.add(tassel);
  }

  // Hanging side hip-swag chains (Katisutra)
  for (const sx of [-1, 1]) {
    const swagCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.08, 0.0, 0.29 * hipScaleZ),
      new THREE.Vector3(sx * 0.24 * hipScaleX, -0.14, 0.22 * hipScaleZ),
      new THREE.Vector3(sx * 0.3 * hipScaleX, -0.02, -0.02),
    ]);
    pelvis.add(new THREE.Mesh(createTaperedTubeGeometry(swagCurve, 8, 0.013, 0.013, 5), pal.goldMat));
  }

  // Continuous Anatomically Sculpted Torso (clavicles, pecs, abs, lats, scapulae, spine groove)
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  pelvis.add(torso);

  const chestMesh = new THREE.Mesh(
    createSculptedTorsoGeometry({
      height: 0.62,
      waistRadius: isKubera ? 0.275 : 0.222,
      chestRadius: isKubera ? 0.365 : 0.332,
      shoulderRadius: isKubera ? 0.39 : 0.372,
      depthScale: isKubera ? 0.98 : 0.75,
      isPortly: isKubera,
      muscleDef: isKubera ? 0.42 : 1.0,
    }),
    pal.skinSculptMat
  );
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  torso.add(chestMesh);

  // Fitted anatomical Kavacha royal cuirass for Surya, Kartikeya, Indra, and Yama
  // (leaves upper clavicles & sculpted neck visible above the gorget!)
  if (hasFullCuirass) {
    const armorMat = config.devaId === 'yama' ? pal.bronzeMat : pal.goldMat;
    const cuirass = new THREE.Mesh(
      createSculptedTorsoGeometry({
        height: 0.54,
        waistRadius: 0.23,
        chestRadius: 0.338,
        shoulderRadius: 0.362,
        depthScale: 0.76,
        isArmored: true,
        muscleDef: 0.78,
        widthSegs: 28,
        heightSegs: 22,
      }),
      armorMat
    );
    cuirass.position.y = 0.015;
    cuirass.castShadow = true;
    cuirass.receiveShadow = true;
    torso.add(cuirass);

    // Embossed gold pectoral-line trim ridge & center sternum jewel medallion
    const sternBezel = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 6, 14), pal.goldMat);
    sternBezel.position.set(0, 0.37, 0.292);
    torso.add(sternBezel);
    const sternGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.054, 0), pal.gemMat);
    sternGem.scale.set(0.9, 1.18, 0.52);
    sternGem.position.set(0, 0.37, 0.302);
    torso.add(sternGem);

    // Collarbone gorget collar with dark leather lining
    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.028, 8, 22), pal.goldMat);
    gorget.rotation.x = Math.PI / 2.25;
    gorget.position.set(0, 0.54, 0.024);
    torso.add(gorget);

    const waistRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 22), pal.leatherMat);
    waistRim.rotation.x = Math.PI / 2;
    waistRim.scale.set(1.0, 0.78, 1);
    waistRim.position.y = 0.04;
    torso.add(waistRim);
  } else if (config.devaId === 'marut') {
    // Classic Vedic Channavira crossed leather-and-gold warrior chest harness over bare athletic torso
    for (const sx of [-1, 1]) {
      const strapC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.24, 0.57, 0.04),
        new THREE.Vector3(sx * 0.14, 0.46, 0.245),
        new THREE.Vector3(0, 0.35, 0.282),
        new THREE.Vector3(-sx * 0.14, 0.22, 0.228),
        new THREE.Vector3(-sx * 0.23, 0.07, 0.06),
      ]);
      torso.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(strapC, 12, 0.022, 0.02, 6, { flattenN: 0.42 }),
          pal.leatherMat
        )
      );
    }
    const channaBezel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 14), pal.goldMat);
    channaBezel.position.set(0, 0.35, 0.288);
    torso.add(channaBezel);
    const channaGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), pal.gemMat);
    channaGem.scale.set(0.92, 1.12, 0.48);
    channaGem.position.set(0, 0.35, 0.296);
    torso.add(channaGem);
  }

  // Anatomically sculpted neck with trapezius flare, SCM tendons, throat hollow & under-chin AO
  const neck = new THREE.Mesh(
    createAnatomicalNeckGeometry(0.185, 0.078, isKubera ? 0.132 : 0.118, false),
    pal.skinSculptMat
  );
  neck.position.set(0, 0.575, 0.0);
  neck.castShadow = true;
  neck.receiveShadow = true;
  torso.add(neck);

  // Layered ornate Hara necklaces (triple-tiered opulent garlands for Kubera & high Devas)
  const neckTiers = isKubera ? [0.535, 0.455, 0.355] : [0.535, 0.435];
  neckTiers.forEach((ny, idx) => {
    const r = 0.162 + idx * 0.056 + (isKubera ? 0.04 : 0);
    const hara = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.019 - idx * 0.0035, 8, 22),
      idx === 1 && config.devaId === 'varuna' ? pal.ivoryMat : pal.goldMat
    );
    hara.position.set(0, ny, 0.048 + idx * 0.036);
    hara.rotation.x = Math.PI / 2.65;
    torso.add(hara);
  });

  // Diagonal sacred thread (Yajnopavita) in luminous braided ivory/pearl
  const zFront = isKubera ? 0.38 : hasFullCuirass ? 0.295 : 0.278;
  const threadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.21, 0.575, 0.09),
    new THREE.Vector3(-0.04, 0.37, zFront),
    new THREE.Vector3(0.22, 0.09, 0.09),
  ]);
  torso.add(new THREE.Mesh(createTaperedTubeGeometry(threadCurve, 10, 0.011, 0.011, 6), pal.ivoryMat));

  // Long ceremonial Vanamala garland draping across chest for Kubera, Varuna, Agni, Ashvins
  if (isKubera || config.devaId === 'varuna' || config.devaId === 'agni' || config.devaId === 'ashvins') {
    const garCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.21, 0.545, 0.07),
      new THREE.Vector3(-0.24, 0.24, zFront * 0.92),
      new THREE.Vector3(0, -0.02, zFront * 1.04),
      new THREE.Vector3(0.24, 0.24, zFront * 0.92),
      new THREE.Vector3(0.21, 0.545, 0.07),
    ]);
    torso.add(
      new THREE.Mesh(
        createTaperedTubeGeometry(garCurve, 16, 0.018, 0.018, 6, { ridgeAmp: 0.007, ridgeFreq: 18 }),
        config.devaId === 'varuna' ? pal.ivoryMat : pal.gemMat
      )
    );
  }

  // Flowing sculpted tapered silk Uttariya scarf ribbons draped over both shoulders
  const scarfEnds: THREE.Object3D[] = [];
  const scarfBackCurve =
    config.devaId === 'vayu'
      ? new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.42, 0.52, 0.04),
          new THREE.Vector3(-0.56, 0.92, -0.22),
          new THREE.Vector3(0, 1.24, -0.34),
          new THREE.Vector3(0.56, 0.92, -0.22),
          new THREE.Vector3(0.42, 0.52, 0.04),
        ])
      : new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.36, 0.54, 0.06),
          new THREE.Vector3(-0.3, 0.64, -0.22),
          new THREE.Vector3(0, 0.62, -0.3),
          new THREE.Vector3(0.3, 0.64, -0.22),
          new THREE.Vector3(0.36, 0.54, 0.06),
        ]);
  torso.add(
    new THREE.Mesh(createRibbonGeometry(scarfBackCurve, 14, 0.14, 0.14, 0.35), pal.scarfMat)
  );

  for (const sx of [-1, 1]) {
    const endPivot = new THREE.Group();
    endPivot.position.set(sx * 0.36, 0.52, -0.14);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sx * 0.18, -0.28, -0.2),
      new THREE.Vector3(sx * 0.12, -0.62, -0.32),
      new THREE.Vector3(sx * 0.24, -0.96, -0.22),
    ]);
    const tailMesh = new THREE.Mesh(
      createRibbonGeometry(tailCurve, 12, 0.14, 0.2, sx * 0.9, 0.1),
      pal.scarfMat
    );
    tailMesh.castShadow = true;
    endPivot.add(tailMesh);
    torso.add(endPivot);
    scarfEnds.push(endPivot);
  }

  // Flowing royal war-cape for Marut, Kubera, Kartikeya, and Indra
  let capePivot: THREE.Object3D | undefined;
  if (hasCape) {
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.56, -0.24);
    const capeLen = config.devaId === 'indra' ? 1.32 : config.devaId === 'kartikeya' ? 1.24 : 1.12;
    const capeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -capeLen * 0.36, -0.18),
      new THREE.Vector3(0, -capeLen * 0.72, -0.3),
      new THREE.Vector3(0, -capeLen, -0.22),
    ]);
    const capeMesh = new THREE.Mesh(
      createRibbonGeometry(capeCurve, 12, 0.58, 0.96, 0, config.devaId === 'marut' ? 0.22 : 0.08),
      pal.robeMat
    );
    capeMesh.castShadow = true;
    capePivot.add(capeMesh);
    torso.add(capePivot);
  }

  // Blessing visual aura if player picked defensive boons
  if (boons.some((b) => b.category === 'blessing')) {
    const ward = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.02, 8, 28),
      createEmissiveGlowMaterial('#fbbf24', 1.45)
    );
    ward.position.set(0, 0.44, -0.2);
    torso.add(ward);
  }
  if (boons.some((b) => b.id === 'def_kavacha_mantra')) {
    const waistHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.016, 6, 24),
      createEmissiveGlowMaterial('#fcd34d', 1.55)
    );
    waistHalo.rotation.x = Math.PI / 2;
    pelvis.add(waistHalo);
  }

  // Sculpted Head + Crown + Prabhamandala
  const head = buildSculptedHead(pal, config.devaId, 1.0, true, config.level, { eyelids, hairPivots });
  head.position.set(0, 0.745, 0.022);
  torso.add(head);

  // Kartikeya's iconic Shanmukha (six-faced) flanking miniature radiant faces
  if (config.devaId === 'kartikeya') {
    for (const [sx, ang, scaleF, dx, dz] of [
      [-1, -0.58, 0.62, -0.21, -0.05],
      [1, 0.58, 0.62, 0.21, -0.05],
      [-1, -1.18, 0.48, -0.32, -0.14],
      [1, 1.18, 0.48, 0.32, -0.14],
    ]) {
      const subFace = buildSculptedHead(pal, 'kartikeya', scaleF, false, 9, { eyelids, hairPivots });
      subFace.position.set(dx, 0.01 + Math.abs(sx) * 0.0, dz);
      subFace.rotation.y = ang;
      const miniCrown = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scaleF, 0.26 * scaleF, 8), pal.goldMat);
      miniCrown.position.y = 0.2 * scaleF;
      subFace.add(miniCrown);
      head.add(subFace);
    }
  }

  let haloGroup: THREE.Group | undefined;
  let haloInnerGroup: THREE.Group | undefined;
  if (config.level >= 5 || config.devaId === 'ashvins') {
    const built = buildPrabhamandala(pal, config.devaId);
    haloGroup = built.outer;
    haloInnerGroup = built.inner;
    haloGroup.position.set(0, 0.08, -0.26);
    if (config.devaId === 'ashvins') haloGroup.scale.setScalar(0.76);
    head.add(haloGroup);
  }

  // Agni's Seven Layered Living Flame Tongues (sculpted double-layered teardrops)
  const flameTongues: THREE.Mesh[] = [];
  if (config.hasSevenFlames) {
    const outerFlameMat = createEmissiveGlowMaterial('#f97316', 1.65);
    const innerFlameMat = createEmissiveGlowMaterial('#fef08a', 2.0);
    const outerGeo = createLotusPetalGeometry(0.19, 0.56, 0.06);
    const innerGeo = createLotusPetalGeometry(0.1, 0.36, 0.04);
    for (let i = 0; i < 7; i++) {
      const angle = ((i - 3) / 3) * 1.18;
      const flame = new THREE.Mesh(outerGeo, outerFlameMat);
      flame.position.set(
        Math.sin(angle) * 0.46,
        0.52 + Math.cos(angle) * 0.26,
        -0.24
      );
      flame.rotation.z = -angle * 0.58;
      const core = new THREE.Mesh(innerGeo, innerFlameMat);
      core.position.set(0, 0.04, 0.02);
      flame.add(core);
      torso.add(flame);
      flameTongues.push(flame);
    }
  }

  // Indra's Sahasraksha (Thousand-Eyed) sculpted golden-lidded lotus eyes in a radiant nimbus
  const sahasrakshaEyes: THREE.Mesh[] = [];
  if (config.hasSahasraksha) {
    const eyeGlowMat = createEmissiveGlowMaterial('#93c5fd', 1.85);
    const lidGeo = new THREE.TorusGeometry(0.052, 0.011, 6, 14);
    const irisGeo = new THREE.SphereGeometry(0.032, 8, 8);
    for (let i = 0; i < 16; i++) {
      const theta = (i / 16) * Math.PI * 2;
      const lid = new THREE.Mesh(lidGeo, pal.goldMat);
      lid.scale.set(1.38, 0.72, 0.5);
      const iris = new THREE.Mesh(irisGeo, eyeGlowMat);
      iris.scale.set(0.75, 1.25, 0.8);
      lid.add(iris);

      const rad = 0.76 + (i % 2) * 0.14;
      lid.position.set(
        Math.cos(theta) * rad,
        0.64 + Math.sin(theta) * 0.48,
        -0.38 - (i % 3) * 0.06
      );
      lid.rotation.z = theta * 0.12;
      torso.add(lid);
      sahasrakshaEyes.push(lid);
    }
  }

  // Primary Arms with deltoid caps, Keyura pauldrons, anatomical muscles, leather-lined vambraces & articulated hands
  const armX = isKubera ? 0.43 : 0.39;
  const buildPrimaryArm = (sx: number): { shoulder: THREE.Group; forearm: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * armX, 0.525, 0);
    torso.add(shoulder);

    // Smooth sloping deltoid cap sealing shoulder joint seamlessly under pauldron
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.102, 12, 10), pal.skinMat);
    deltoid.scale.set(1.06, 1.12, 0.96);
    deltoid.position.set(-sx * 0.015, -0.02, 0);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    shoulder.add(buildPauldron(pal, isWarrior, sx));
    shoulder.add(buildAnatomicalLimb('upper_arm', 0.36, 0.088, 0.095, 0.072, pal.skinSculptMat, sx));

    // Ornate Keyura upper-arm band with gem crest
    const armBand = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.014, 6, 14), pal.goldMat);
    armBand.rotation.x = Math.PI / 2;
    armBand.position.y = -0.17;
    shoulder.add(armBand);
    const armGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), pal.gemMat);
    armGem.position.set(sx * 0.096, -0.16, 0);
    shoulder.add(armGem);

    // Rounded elbow joint cap
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), pal.skinMat);
    elbow.position.y = -0.35;
    shoulder.add(elbow);

    const forearm = new THREE.Group();
    forearm.position.y = -0.35;
    shoulder.add(forearm);
    forearm.add(buildAnatomicalLimb('forearm', 0.33, 0.072, 0.076, 0.048, pal.skinSculptMat, sx));

    // Leather-lined flared golden vambrace gauntlet (Kankana)
    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.056, 0.185, 12),
      pal.leatherMat
    );
    liner.position.y = -0.22;
    forearm.add(liner);
    const bracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.058, 0.155, 12),
      pal.goldMat
    );
    bracer.position.y = -0.22;
    bracer.castShadow = true;
    forearm.add(bracer);
    const wristGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), pal.gemMat);
    wristGem.position.set(sx * 0.07, -0.22, 0);
    forearm.add(wristGem);

    const gripCurl = sx === 1 ? 0.9 : config.devaId === 'yama' ? 0.85 : 0.42;
    const hand = buildArticulatedHand(pal.skinMat, 1.0, sx, gripCurl);
    hand.position.y = -0.325;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const { shoulder: leftShoulder, forearm: leftForearm } = buildPrimaryArm(-1);
  const { shoulder: rightShoulder, forearm: rightForearm } = buildPrimaryArm(1);

  // Off-hand Pasha coil for Yama (Kaladanda + Pasha)
  if (config.devaId === 'yama') {
    const offPasha = new THREE.Mesh(new THREE.TorusKnotGeometry(0.2, 0.018, 36, 6, 2, 3), pal.accentMat);
    offPasha.position.set(0, -0.4, 0.14);
    leftForearm.add(offPasha);
  }

  // Weapon attached to right hand
  const {
    pivot: weaponPivot,
    dynamicParts: weaponDynamicParts,
    bannerMesh,
  } = buildWeapon(config, pal, boons);
  weaponPivot.position.set(0, -0.34, 0.05);
  weaponPivot.rotation.x = Math.PI / 2.2;
  rightForearm.add(weaponPivot);

  // Sculpted Upper Extra Arms (for 4-armed Devas) with canonical sacred attributes
  let extraLeftShoulder: THREE.Group | undefined;
  let extraRightShoulder: THREE.Group | undefined;
  if (config.multiArmed) {
    const [leftAttr, rightAttr]: [
      Parameters<typeof buildSecondaryAttribute>[0],
      Parameters<typeof buildSecondaryAttribute>[0],
    ] =
      config.devaId === 'agni'
        ? ['flame', 'kalasha']
        : config.devaId === 'varuna'
        ? ['conch', 'lotus']
        : config.devaId === 'yama'
        ? ['wheel', 'kalasha']
        : config.devaId === 'kubera'
        ? ['kalasha', 'gem_orb']
        : config.devaId === 'surya'
        ? ['lotus', 'lotus']
        : config.devaId === 'kartikeya'
        ? ['axe', 'chakra']
        : ['conch', 'ankusha'];

    const buildExtraArm = (sx: number, attr: Parameters<typeof buildSecondaryAttribute>[0]) => {
      const sh = new THREE.Group();
      sh.position.set(sx * (armX - 0.04), 0.48, -0.15);
      sh.rotation.z = sx * 1.05;
      torso.add(sh);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), pal.goldMat);
      sh.add(cap);
      sh.add(buildAnatomicalLimb('upper_arm', 0.32, 0.068, 0.072, 0.054, pal.skinSculptMat, sx));

      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), pal.skinMat);
      elbowCap.position.y = -0.31;
      sh.add(elbowCap);

      const fore = new THREE.Group();
      fore.position.y = -0.31;
      fore.rotation.z = sx * 0.85;
      sh.add(fore);
      fore.add(buildAnatomicalLimb('forearm', 0.3, 0.056, 0.056, 0.042, pal.skinSculptMat, sx));

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.11, 10), pal.goldMat);
      cuff.position.y = -0.21;
      fore.add(cuff);

      const h = buildArticulatedHand(pal.skinMat, 0.84, sx, 0.68);
      h.position.y = -0.295;
      fore.add(h);

      const item = buildSecondaryAttribute(attr, pal);
      item.position.set(0, -0.39, 0.04);
      item.rotation.z = -sx * 1.9;
      fore.add(item);
      if (attr === 'chakra' || attr === 'wheel') weaponDynamicParts.push(item);

      return sh;
    };

    extraLeftShoulder = buildExtraArm(-1, leftAttr);
    extraRightShoulder = buildExtraArm(1, rightAttr);
  }

  // Sculpted Legs + knee-caps + golden anklets/greaves + grounded articulated sandal feet (soles at y = 0)
  const buildLeg = (sx: number): { hip: THREE.Group; shin: THREE.Group; foot: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx * (isKubera ? 0.18 : 0.155), -0.08, 0);
    pelvis.add(hip);
    hip.add(buildAnatomicalLimb('thigh', 0.44, 0.118, 0.114, 0.084, pal.robeMat, sx));

    const knee = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      hasBootGreaves ? pal.goldMat : pal.skinMat
    );
    knee.position.y = -0.44;
    hip.add(knee);

    const shin = new THREE.Group();
    shin.position.y = -0.44;
    hip.add(shin);
    shin.add(
      buildAnatomicalLimb(
        'shin',
        0.4,
        0.084,
        0.088,
        0.052,
        hasBootGreaves ? pal.goldMat : pal.skinSculptMat,
        sx
      )
    );

    if (hasBootGreaves) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.015, 6, 14), pal.leatherMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.035;
      shin.add(cuff);
    }

    const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.015, 6, 14), pal.goldMat);
    anklet.rotation.x = Math.PI / 2;
    anklet.position.y = -0.34;
    shin.add(anklet);

    const foot = buildSculptedFoot({
      skinMat: pal.skinMat,
      soleMat: pal.goldMat,
      strapMat: pal.leatherMat,
      bootMat: hasBootGreaves ? pal.goldMat : undefined,
      scale: 1.0,
      sx,
    });
    foot.position.y = -0.395;
    shin.add(foot);

    return { hip, shin, foot };
  };

  const { hip: leftHip, shin: leftShin, foot: leftFoot } = buildLeg(-1);
  const { hip: rightHip, shin: rightShin, foot: rightFoot } = buildLeg(1);

  // Weapon slash arc trail mesh
  const slashArcMat = new THREE.MeshBasicMaterial({
    color: config.accentColor,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 2.55, 28, 1, -Math.PI * 0.65, Math.PI * 1.3),
    slashArcMat
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.y = 1.15;
  root.add(slashArc);

  // Protective absorption ward shell (dual-layer luminous golden dome)
  const wardShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.18, 2),
    new THREE.MeshBasicMaterial({
      color: '#fcd34d',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const wardLattice = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.2, 1),
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.24,
      wireframe: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  wardShell.add(wardLattice);
  wardShell.position.y = 1.15;
  wardShell.visible = false;
  root.add(wardShell);

  // Delicate lotus-mandala ground aura disc
  const auraRing = new THREE.Mesh(
    new THREE.PlaneGeometry(1.88, 1.88),
    new THREE.MeshBasicMaterial({
      map: getAuraMandalaTexture(config.accentColor),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.032;
  root.add(auraRing);

  // Full Sculpted Twin Ashvin Companion (Dasra) for Level 2
  let twinGroup: THREE.Group | undefined;
  let twinRightArm: THREE.Group | undefined;
  let twinLeftLeg: THREE.Group | undefined;
  let twinRightLeg: THREE.Group | undefined;
  if (config.isTwin) {
    twinGroup = new THREE.Group();
    twinGroup.position.set(-1.22, 0, -0.32);
    twinGroup.scale.setScalar(0.95);
    root.add(twinGroup);

    const tTorso = new THREE.Mesh(
      createSculptedTorsoGeometry({
        height: 0.62,
        waistRadius: 0.222,
        chestRadius: 0.33,
        shoulderRadius: 0.368,
        depthScale: 0.75,
        widthSegs: 26,
        heightSegs: 20,
      }),
      pal.skinSculptMat
    );
    tTorso.position.y = 1.06;
    tTorso.castShadow = true;
    tTorso.receiveShadow = true;
    twinGroup.add(tTorso);

    const tNeck = new THREE.Mesh(
      createAnatomicalNeckGeometry(0.18, 0.076, 0.114, false),
      pal.skinSculptMat
    );
    tNeck.position.y = 1.63;
    twinGroup.add(tNeck);

    const tHara = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.019, 6, 18), pal.goldMat);
    tHara.position.set(0, 1.56, 0.05);
    tHara.rotation.x = Math.PI / 2.6;
    twinGroup.add(tHara);

    const tBelt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 22), pal.goldMat);
    tBelt.rotation.x = Math.PI / 2;
    tBelt.position.y = 0.99;
    twinGroup.add(tBelt);

    const tDhoti = new THREE.Mesh(
      createPleatedLatheGeometry(dhotiProf, 24, 11, 0.02),
      pal.robeMat
    );
    tDhoti.position.y = 0.96;
    tDhoti.castShadow = true;
    twinGroup.add(tDhoti);

    const tHead = buildSculptedHead(pal, 'ashvins', 0.98, true, 2, { eyelids, hairPivots });
    tHead.position.set(0, 1.79, 0.02);
    twinGroup.add(tHead);

    const tHalo = buildPrabhamandala(pal, 'ashvins').outer;
    tHalo.scale.setScalar(0.68);
    tHalo.position.set(0, 0.08, -0.24);
    tHead.add(tHalo);

    // Left arm cradling the golden Amrita Kalasha nectar vessel
    const tLeftArm = new THREE.Group();
    tLeftArm.position.set(-0.38, 1.56, 0);
    tLeftArm.rotation.set(-0.48, 0, -0.2);
    twinGroup.add(tLeftArm);
    tLeftArm.add(buildPauldron(pal, false, -1));
    tLeftArm.add(buildAnatomicalLimb('upper_arm', 0.34, 0.082, 0.088, 0.066, pal.skinSculptMat, -1));
    const tLElbow = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), pal.skinMat);
    tLElbow.position.y = -0.33;
    tLeftArm.add(tLElbow);
    const tLFore = buildAnatomicalLimb('forearm', 0.31, 0.066, 0.07, 0.046, pal.skinSculptMat, -1);
    tLFore.position.y = -0.33;
    tLeftArm.add(tLFore);
    const tLHand = buildArticulatedHand(pal.skinMat, 0.94, -1, 0.65);
    tLHand.position.y = -0.635;
    tLeftArm.add(tLHand);
    const kalasha = buildSecondaryAttribute('kalasha', pal);
    kalasha.position.set(0, -0.68, 0.08);
    kalasha.rotation.x = 0.55;
    tLeftArm.add(kalasha);

    // Right arm wielding matching Twin Prana Staff
    twinRightArm = new THREE.Group();
    twinRightArm.position.set(0.38, 1.56, 0);
    twinGroup.add(twinRightArm);
    twinRightArm.add(buildPauldron(pal, false, 1));
    twinRightArm.add(buildAnatomicalLimb('upper_arm', 0.34, 0.082, 0.088, 0.066, pal.skinSculptMat, 1));
    const tRElbow = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), pal.skinMat);
    tRElbow.position.y = -0.33;
    twinRightArm.add(tRElbow);
    const tRFore = buildAnatomicalLimb('forearm', 0.31, 0.066, 0.07, 0.046, pal.skinSculptMat, 1);
    tRFore.position.y = -0.33;
    twinRightArm.add(tRFore);
    const tRHand = buildArticulatedHand(pal.skinMat, 0.94, 1, 0.88);
    tRHand.position.y = -0.635;
    twinRightArm.add(tRHand);
    const { pivot: tWeapon } = buildWeapon(config, pal, []);
    tWeapon.position.set(0, -0.62, 0.06);
    tWeapon.rotation.x = Math.PI / 2.25;
    tWeapon.scale.setScalar(0.92);
    twinRightArm.add(tWeapon);

    // Sculpted twin legs
    const buildTwinLeg = (sx: number): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(sx * 0.15, 0.88, 0);
      leg.add(buildAnatomicalLimb('thigh', 0.44, 0.112, 0.106, 0.078, pal.robeMat, sx));
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.076, 8, 6), pal.skinMat);
      knee.position.y = -0.44;
      leg.add(knee);
      const shin = buildAnatomicalLimb('shin', 0.4, 0.08, 0.084, 0.05, pal.skinSculptMat, sx);
      shin.position.y = -0.44;
      leg.add(shin);
      const foot = buildSculptedFoot({
        skinMat: pal.skinMat,
        soleMat: pal.goldMat,
        strapMat: pal.leatherMat,
        scale: 0.96,
        sx,
      });
      foot.position.y = -0.835;
      leg.add(foot);
      return leg;
    };
    twinLeftLeg = buildTwinLeg(-1);
    twinGroup.add(twinLeftLeg);
    twinRightLeg = buildTwinLeg(1);
    twinGroup.add(twinRightLeg);
  }

  return {
    root,
    bodyPivot,
    pelvis,
    torso,
    head,
    leftShoulder,
    leftForearm,
    rightShoulder,
    rightForearm,
    extraLeftShoulder,
    extraRightShoulder,
    leftHip,
    leftShin,
    leftFoot,
    rightHip,
    rightShin,
    rightFoot,
    weaponPivot,
    weaponDynamicParts,
    slashArc,
    flameTongues,
    sahasrakshaEyes,
    scarfEnds,
    frontSashPivot,
    hairPivots,
    eyelids,
    haloGroup,
    haloInnerGroup,
    capePivot,
    bannerMesh,
    wardShell,
    twinGroup,
    twinRightArm,
    twinLeftLeg,
    twinRightLeg,
    auraRing,
    animState: {
      lastTime: -1,
      stridePhase: 0,
      smoothSpeed: 0,
      pelvisX: 0,
      pelvisY: 0.965,
      pelvisRotY: 0,
      pelvisRotZ: 0,
      torsoX: 0,
      torsoY: 0,
      torsoZ: 0,
      headX: 0,
      headY: 0,
      lShX: -0.08,
      lShZ: -0.22,
      lElX: -0.42,
      rShX: -0.42,
      rShZ: 0.22,
      rElX: -0.48,
      lHipX: 0,
      rHipX: 0,
      lShinX: 0,
      rShinX: 0,
      blinkSeed: 1.37,
    },
  };
}

export function animateDevaRig(
  rig: DevaRig,
  time: number,
  moveSpeedNorm: number,
  attackAnim: {
    kind: 'none' | 'light' | 'heavy' | 'special' | 'dodge';
    progress: number;
    comboStep: number;
  },
  mounted: boolean,
  hasWard = false
): void {
  const st = rig.animState;
  const rawDt = st.lastTime < 0 ? 0.016 : time - st.lastTime;
  const dt = rawDt > 0 && rawDt < 0.25 ? rawDt : 0.016;
  st.lastTime = time;

  const targetSpeed = mounted ? 0 : Math.min(1, Math.max(0, moveSpeedNorm));
  st.smoothSpeed = damp(st.smoothSpeed, targetSpeed, 10, dt);
  const spd = st.smoothSpeed;
  const idleWeight = mounted ? 0 : 1 - Math.min(1, spd * 2.4);

  // Continuous phase-accumulated stride (no jump/stutter when changing speed)
  if (spd > 0.015) {
    st.stridePhase += dt * (6.2 + spd * 5.2) * Math.min(1, spd * 3.2);
  }
  const ph = st.stridePhase;
  const sSin = Math.sin(ph);
  const sCos = Math.cos(ph);

  // Calm natural ribcage breathing (slightly deeper after sprinting)
  const bFreq = 2.05 + spd * 1.4;
  const bSin = Math.sin(time * bFreq);
  const bAmp = 0.015 + spd * 0.008;
  rig.torso.scale.set(1 + bSin * bAmp * 1.15, 1 + bSin * bAmp * 0.75, 1 + bSin * bAmp * 1.55);

  // Synced vertical gait bob + subtle contrapposto weight shift when standing idle
  const bob = (1 - Math.cos(ph * 2)) * 0.5 * 0.052 * spd;
  const sway = Math.sin(time * 0.85);
  const tPelvisX = idleWeight * sway * 0.022;
  const tPelvisY = mounted ? 1.06 + bSin * 0.01 : 0.965 + bSin * 0.01 + bob;
  const tPelvisRotY = mounted ? 0 : idleWeight * Math.sin(time * 0.68) * 0.06 - sSin * 0.12 * spd;
  const tPelvisRotZ = mounted ? Math.sin(time * 2.1) * 0.02 : -idleWeight * sway * 0.042 + sSin * 0.03 * spd;

  const stride = mounted ? 0 : sSin * spd * 0.66;
  const tLHipX = mounted ? -0.34 : stride + idleWeight * 0.03 * sway;
  const tRHipX = mounted ? -0.34 : -stride - idleWeight * 0.03 * sway;
  const tLShinX = mounted
    ? 0.54
    : Math.max(0, (-sSin * 0.58 + Math.max(0, -sCos) * 0.42)) * spd + Math.max(0, -sway) * idleWeight * 0.04;
  const tRShinX = mounted
    ? 0.54
    : Math.max(0, (sSin * 0.58 + Math.max(0, sCos) * 0.42)) * spd + Math.max(0, sway) * idleWeight * 0.04;

  // Natural heel-to-toe ankle pitch
  rig.leftFoot.rotation.x = mounted ? 0.18 : (-sCos * 0.24 - Math.max(0, sSin) * 0.14) * spd - tLShinX * 0.18;
  rig.rightFoot.rotation.x = mounted ? 0.18 : (sCos * 0.24 - Math.max(0, -sSin) * 0.14) * spd - tRShinX * 0.18;

  // Default torso & arm targets (overridden smoothly by attacks)
  let tTorsoX = mounted ? 0.04 + bSin * 0.018 : bSin * 0.018 + spd * 0.16;
  let tTorsoY = mounted ? Math.sin(time * 1.1) * 0.03 : sSin * 0.18 * spd - idleWeight * sway * 0.035;
  let tTorsoZ = -tPelvisRotZ * 0.85;
  let tLShX = mounted ? -0.52 : -stride * 0.56 - 0.08 + bSin * 0.025;
  let tLShZ = -0.2 - bSin * 0.018 - spd * 0.06;
  let tLElX = mounted ? -0.48 : -0.34 - Math.max(0, stride) * 0.35 * spd;
  let tRShX = mounted ? -0.4 : stride * 0.42 - 0.4 + bSin * 0.025;
  let tRShZ = 0.2 + bSin * 0.018 + spd * 0.05;
  let tRElX = mounted ? -0.52 : -0.46 - Math.max(0, -stride) * 0.28 * spd;
  let poseLambda = 11;

  const slashMat = rig.slashArc.material as THREE.MeshBasicMaterial;
  if (attackAnim.kind === 'light') {
    const p = attackAnim.progress;
    const ep = easeOutCubic(p);
    const isFinisher = attackAnim.comboStep === 2;
    const dir = attackAnim.comboStep % 2 === 0 ? 1 : -1;
    tTorsoX = isFinisher ? 0.2 * Math.sin(p * Math.PI) : 0.08 * ep;
    tTorsoY = dir * (-0.52 + ep * 1.08);
    tRShX = -1.42 + ep * 1.24;
    tRShZ = dir * (0.88 - ep * 1.76);
    tRElX = -0.18 - (1 - ep) * 0.35;
    tLShX = 0.28 * Math.sin(p * Math.PI);
    tLShZ = -0.38;
    poseLambda = 26;
    if (rig.twinRightArm) rig.twinRightArm.rotation.x = -1.2 + ep * 1.4;
    slashMat.opacity = Math.sin(p * Math.PI) * (isFinisher ? 0.92 : 0.72);
    rig.slashArc.scale.setScalar(isFinisher ? 1.32 : mounted ? 1.25 : 1.0);
    rig.slashArc.rotation.z = dir * (p * 1.5 - 0.75);
  } else if (attackAnim.kind === 'heavy') {
    const p = attackAnim.progress;
    const wind = p < 0.38 ? easeInOutQuad(p / 0.38) : 1;
    const strike = p < 0.38 ? 0 : easeOutCubic((p - 0.38) / 0.62);
    tTorsoX = -0.24 * wind + 0.54 * strike;
    tTorsoY = -0.28 * wind + 0.52 * strike;
    tRShX = -1.95 * wind + 2.85 * strike;
    tRShZ = 0.36 * wind - 0.2 * strike;
    tRElX = -0.58 * wind + 0.42 * strike;
    tLShX = -0.65 * wind + 0.95 * strike;
    poseLambda = 24;
    slashMat.opacity = p > 0.36 ? Math.sin(((p - 0.36) / 0.64) * Math.PI) * 0.95 : 0;
    rig.slashArc.scale.setScalar(1.38);
  } else if (attackAnim.kind === 'special') {
    const p = attackAnim.progress;
    tTorsoX = -0.18;
    tTorsoY = p * Math.PI * 2;
    tRShX = -2.35;
    tRShZ = 0.44;
    tLShX = -2.15;
    tLShZ = -0.44;
    st.torsoY = tTorsoY; // continuous full spin without damping wrap
    poseLambda = 22;
    slashMat.opacity = Math.sin(p * Math.PI) * 0.62;
    rig.slashArc.scale.setScalar(1.45);
  } else if (attackAnim.kind === 'dodge') {
    rig.bodyPivot.rotation.x = attackAnim.progress * Math.PI * 2;
    slashMat.opacity = 0;
  } else {
    rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, 0, 18, dt);
    rig.slashArc.scale.setScalar(1);
    slashMat.opacity = 0;
  }

  if (attackAnim.kind !== 'dodge') {
    rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, 0, 18, dt);
  }

  // Apply damped core pose
  st.pelvisX = damp(st.pelvisX, tPelvisX, 10, dt);
  st.pelvisY = damp(st.pelvisY, tPelvisY, 14, dt);
  st.pelvisRotY = damp(st.pelvisRotY, tPelvisRotY, 10, dt);
  st.pelvisRotZ = damp(st.pelvisRotZ, tPelvisRotZ, 10, dt);
  st.torsoX = damp(st.torsoX, tTorsoX, poseLambda, dt);
  st.torsoY = damp(st.torsoY, tTorsoY, poseLambda, dt);
  st.torsoZ = damp(st.torsoZ, tTorsoZ, 12, dt);
  st.lShX = damp(st.lShX, tLShX, poseLambda, dt);
  st.lShZ = damp(st.lShZ, tLShZ, poseLambda, dt);
  st.lElX = damp(st.lElX, tLElX, poseLambda, dt);
  st.rShX = damp(st.rShX, tRShX, poseLambda, dt);
  st.rShZ = damp(st.rShZ, tRShZ, poseLambda, dt);
  st.rElX = damp(st.rElX, tRElX, poseLambda, dt);
  st.lHipX = damp(st.lHipX, tLHipX, 16, dt);
  st.rHipX = damp(st.rHipX, tRHipX, 16, dt);
  st.lShinX = damp(st.lShinX, tLShinX, 16, dt);
  st.rShinX = damp(st.rShinX, tRShinX, 16, dt);

  rig.pelvis.position.set(st.pelvisX, st.pelvisY, 0);
  rig.pelvis.rotation.set(0, st.pelvisRotY, st.pelvisRotZ);
  rig.torso.rotation.set(st.torsoX, st.torsoY, st.torsoZ);
  rig.leftShoulder.rotation.set(st.lShX, 0, st.lShZ);
  rig.leftForearm.rotation.x = st.lElX;
  rig.rightShoulder.rotation.set(st.rShX, 0, st.rShZ);
  rig.rightForearm.rotation.x = st.rElX;
  rig.leftHip.rotation.x = st.lHipX;
  rig.rightHip.rotation.x = st.rHipX;
  rig.leftShin.rotation.x = st.lShinX;
  rig.rightShin.rotation.x = st.rShinX;

  // Serene living head gaze stabilization & subtle drift
  const tHeadY =
    Math.sin(time * 0.62) * 0.085 * (1 - spd * 0.65) -
    (attackAnim.kind === 'none' ? st.torsoY * 0.55 : st.torsoY * 0.35);
  const tHeadX = Math.sin(time * 0.94 + 1.1) * 0.032 - st.torsoX * 0.42;
  st.headX = damp(st.headX, tHeadX, 8, dt);
  st.headY = damp(st.headY, tHeadY, 8, dt);
  rig.head.rotation.set(st.headX, st.headY, -st.torsoZ * 0.45);

  // Natural periodic eyelid blinking
  const blink = sampleBlink(time, st.blinkSeed);
  const lidAngle = -0.34 + blink * 0.92;
  for (let i = 0; i < rig.eyelids.length; i++) {
    rig.eyelids[i].rotation.x = lidAngle;
  }

  // Flowing front silk sash panel sway
  if (rig.frontSashPivot) {
    rig.frontSashPivot.rotation.x =
      (mounted ? -0.18 : -spd * 0.14 - Math.abs(sSin) * spd * 0.22) + Math.sin(time * 2.8) * 0.04;
    rig.frontSashPivot.rotation.z = Math.sin(time * 2.1 + 0.5) * 0.035 + sSin * spd * 0.05;
  }

  // Layered wavy hair lock secondary motion
  const hairLift = (mounted ? 0.34 : spd * 0.24) + 0.04;
  for (let i = 0; i < rig.hairPivots.length; i++) {
    const hp = rig.hairPivots[i];
    hp.rotation.x = hairLift + Math.sin(time * (3.6 + spd * 3.2) + i * 0.72) * (0.045 + spd * 0.06);
    hp.rotation.z = Math.cos(time * 2.7 + i * 0.95) * 0.035;
  }

  // Flowing silk uttariya scarf ribbons trail backward with multi-phase drag
  const scarfLift = (mounted ? 0.74 : spd * 0.5) + 0.11;
  for (let i = 0; i < rig.scarfEnds.length; i++) {
    const end = rig.scarfEnds[i];
    end.rotation.x =
      scarfLift +
      Math.sin(time * (4.4 + spd * 3.8) + i * 1.45) * 0.15 +
      Math.sin(time * 8.1 + i * 2.3) * 0.04;
    end.rotation.z = (i === 0 ? -1 : 1) * (0.1 + Math.cos(time * 3.2 + i) * 0.09);
  }

  if (rig.capePivot) {
    rig.capePivot.rotation.x =
      (mounted ? 0.52 : spd * 0.4) + 0.08 + Math.sin(time * 3.8) * 0.075 + Math.cos(time * 7.2) * 0.02;
    rig.capePivot.rotation.z = Math.sin(time * 2.4) * 0.025;
  }

  if (rig.bannerMesh) {
    rig.bannerMesh.rotation.y = Math.sin(time * 4.8) * 0.2 + Math.cos(time * 9.2) * 0.05;
  }

  if (rig.haloGroup) rig.haloGroup.rotation.z = time * 0.34;
  if (rig.haloInnerGroup) rig.haloInnerGroup.rotation.z = -time * 0.72;
  rig.auraRing.rotation.z = time * 0.32;

  rig.wardShell.visible = hasWard;
  if (hasWard) {
    rig.wardShell.rotation.y = time * 1.05;
    rig.wardShell.rotation.x = time * 0.5;
  }

  for (let i = 0; i < rig.weaponDynamicParts.length; i++) {
    const part = rig.weaponDynamicParts[i];
    part.rotation.y = time * (2.2 + i * 0.45);
    part.rotation.z = time * (0.65 + i * 0.2);
  }

  for (let i = 0; i < rig.flameTongues.length; i++) {
    const flame = rig.flameTongues[i];
    flame.scale.y = 0.88 + Math.sin(time * 10.5 + i * 1.4) * 0.24;
    flame.scale.x = 0.94 + Math.cos(time * 8.6 + i * 1.1) * 0.09;
  }

  for (let i = 0; i < rig.sahasrakshaEyes.length; i++) {
    const orb = rig.sahasrakshaEyes[i];
    const s = 0.92 + Math.sin(time * 4.6 + i * 0.8) * 0.13;
    orb.scale.set(1.38 * s, 0.72 * s, 0.5);
  }

  if (rig.twinGroup && rig.twinLeftLeg && rig.twinRightLeg && rig.twinRightArm) {
    rig.twinGroup.visible = !mounted;
    rig.twinGroup.position.y = bSin * 0.008 + bob * 0.9;
    rig.twinLeftLeg.rotation.x = -stride;
    rig.twinRightLeg.rotation.x = stride;
    if (attackAnim.kind !== 'light') {
      rig.twinRightArm.rotation.x = -0.38 + Math.sin(time * 3.1) * 0.12 + stride * 0.35;
    }
  }

  if (rig.extraLeftShoulder && rig.extraRightShoulder) {
    rig.extraLeftShoulder.rotation.x = -0.1 + Math.sin(time * 2.15) * 0.12;
    rig.extraRightShoulder.rotation.x = -0.1 + Math.cos(time * 2.15) * 0.12;
  }
}
