import * as THREE from 'three';
import type { VahanaType } from '../../types/game';
import {
  createBrushedGoldMaterial,
  createClothMaterial,
  createEmissiveGlowMaterial,
  createGemMaterial,
  createHornMaterial,
  createIridescentPlumageMaterial,
  createIvoryMaterial,
  createOrnateGoldMaterial,
  createSkinMaterial,
} from '../rendering/Materials';
import {
  createPeacockFeatherTexture,
  createSpottedDeerTexture,
  getChariotPanelTexture,
  getHideBumpTexture,
  getPeacockPlumageTexture,
  getScaleBumpTexture,
  getSerpentScaleTexture,
} from '../rendering/ProceduralTextures';
import {
  buildFeatheredWing,
  createLotusPetalGeometry,
  createRibbonGeometry,
  createTaperedTubeGeometry,
  enableShadows,
} from './SculptHelpers';

export interface VahanaRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Object3D[];
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  tailFan?: THREE.Object3D;
  trunk?: THREE.Object3D;
  rotors: THREE.Object3D[];
  charioteer?: THREE.Object3D;
  pennants?: THREE.Object3D[];
  bells?: THREE.Object3D[];
  seatHeight: number;
  seatOffsetZ: number;
}

type QuadrupedSpecies = 'deer' | 'horse' | 'ram' | 'buffalo';

interface QuadrupedOptions {
  species: QuadrupedSpecies;
  bodyMat: THREE.Material;
  goldMat: THREE.Material;
  ornateGoldMat: THREE.Material;
  clothMat: THREE.Material;
  hornMat: THREE.Material;
  accentMat: THREE.Material;
  gemMat: THREE.Material;
  hoofMat: THREE.Material;
  eyeMat: THREE.Material;
  maneMat?: THREE.Material;
  scale?: number;
  winged?: boolean;
  saddle?: boolean;
  lean?: boolean;
  bellsOut?: THREE.Object3D[];
}

function addCurvedRein(
  parent: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  sag: number,
  mat: THREE.Material,
  radius = 0.011
): void {
  const mid1 = new THREE.Vector3().lerpVectors(from, to, 0.35);
  const mid2 = new THREE.Vector3().lerpVectors(from, to, 0.7);
  mid1.y -= sag;
  mid2.y -= sag * 0.75;
  const curve = new THREE.CatmullRomCurve3([from, mid1, mid2, to]);
  parent.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(curve, 10, radius, radius * 0.85, 5, {
        capStart: false,
        capEnd: false,
      }),
      mat
    )
  );
}

function addTempleBell(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  size: number,
  goldMat: THREE.Material,
  gemMat: THREE.Material,
  bellsOut?: THREE.Object3D[]
): void {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const prof = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(size * 0.36, -size * 0.16),
    new THREE.Vector2(size * 0.44, -size * 0.62),
    new THREE.Vector2(size * 0.72, -size * 1.05),
    new THREE.Vector2(size * 0.56, -size * 1.12),
  ];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(prof, 8), goldMat);
  pivot.add(bell);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(size * 0.22, 6, 5), gemMat);
  clapper.position.y = -size * 1.16;
  pivot.add(clapper);
  parent.add(pivot);
  if (bellsOut) bellsOut.push(pivot);
}

function buildQuadruped(opts: QuadrupedOptions): {
  group: THREE.Group;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  bridleAnchorL: THREE.Vector3;
  bridleAnchorR: THREE.Vector3;
} {
  const {
    species,
    bodyMat,
    goldMat,
    ornateGoldMat,
    clothMat,
    hornMat,
    accentMat,
    gemMat,
    hoofMat,
    eyeMat,
    maneMat,
    scale = 1,
    winged = false,
    saddle = true,
    lean = false,
    bellsOut,
  } = opts;

  const g = new THREE.Group();
  const s = scale;
  const seg = lean ? 8 : 12;
  const isBuffalo = species === 'buffalo';
  const isRam = species === 'ram';
  const isDeer = species === 'deer';
  const isHorse = species === 'horse';

  const bulkX = isBuffalo ? 1.32 : isRam ? 1.12 : isDeer ? 0.84 : 1.0;
  const bulkY = isBuffalo ? 1.24 : isRam ? 1.08 : isDeer ? 0.9 : 1.0;

  // Multi-part contoured torso (chest, barrel, hindquarters)
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, seg, seg - 2), bodyMat);
  chest.scale.set(bulkX * 1.06, bulkY * 1.08, 1.05);
  chest.position.set(0, 0.94 * s, 0.34 * s);
  chest.castShadow = true;
  g.add(chest);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * s, 0.31 * s, 0.72 * s, seg),
    bodyMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.scale.set(bulkX, 1, bulkY * 0.98);
  barrel.position.set(0, 0.92 * s, 0.0);
  barrel.castShadow = true;
  g.add(barrel);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, seg, seg - 2), bodyMat);
  rump.scale.set(bulkX * 0.98, bulkY * 1.02, 1.12);
  rump.position.set(0, 0.93 * s, -0.34 * s);
  rump.castShadow = true;
  g.add(rump);

  // Species-specific torso sculpting
  if (isBuffalo) {
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.28 * s, seg, seg - 2), bodyMat);
    hump.scale.set(0.95, 0.85, 1.25);
    hump.position.set(0, 1.24 * s, 0.32 * s);
    hump.castShadow = true;
    g.add(hump);

    const dewlap = new THREE.Mesh(new THREE.ConeGeometry(0.16 * s, 0.36 * s, 8), bodyMat);
    dewlap.rotation.x = Math.PI - 0.3;
    dewlap.position.set(0, 0.72 * s, 0.6 * s);
    g.add(dewlap);

    // Spiked bronze chest barding
    const barding = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36 * s, 0.3 * s, 0.34 * s, 10, 1, true, -0.95, 1.9),
      ornateGoldMat
    );
    barding.position.set(0, 0.88 * s, 0.38 * s);
    barding.rotation.x = 0.25;
    g.add(barding);
    for (const sx of [-1, 0, 1]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.036 * s, 0.14 * s, 6), goldMat);
      sp.position.set(sx * 0.16 * s, 0.88 * s, 0.72 * s);
      sp.rotation.x = Math.PI / 2;
      g.add(sp);
    }
  } else if (isRam) {
    const fleeceMat =
      maneMat ??
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        roughness: 0.88,
        metalness: 0.04,
        bumpMap: getHideBumpTexture(),
        bumpScale: 0.025,
      });
    const ruffCount = 7;
    for (let i = 0; i < ruffCount; i++) {
      const a = (i / ruffCount) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 * s, 8, 6), fleeceMat);
      puff.position.set(
        Math.cos(a) * 0.24 * s,
        1.02 * s + Math.sin(a) * 0.18 * s,
        0.52 * s + Math.abs(Math.cos(a)) * 0.04 * s
      );
      g.add(puff);
    }
  }

  // Draped curved silk brocade caparison / saddlecloth & contoured saddle
  if (saddle) {
    const drapeR = 0.325 * s * bulkX;
    const drape = new THREE.Mesh(
      new THREE.CylinderGeometry(drapeR, drapeR * 1.03, 0.56 * s, 14, 1, true, -Math.PI * 0.62, Math.PI * 1.24),
      clothMat
    );
    drape.rotation.x = Math.PI / 2;
    drape.rotation.y = Math.PI; // open gap underneath
    drape.rotation.z = Math.PI;
    drape.position.set(0, 0.94 * s, -0.02 * s);
    drape.scale.set(1, 1, (bulkY / bulkX) * 0.98);
    g.add(drape);

    // Ornate golden girth band & raised saddle cantle
    const girth = new THREE.Mesh(
      new THREE.TorusGeometry(0.305 * s * bulkX, 0.024 * s, 6, 16),
      ornateGoldMat
    );
    girth.scale.set(1, bulkY / bulkX, 1);
    girth.position.set(0, 0.92 * s, 0.06 * s);
    g.add(girth);

    const cantle = new THREE.Mesh(
      new THREE.TorusGeometry(0.2 * s * bulkX, 0.032 * s, 6, 12, Math.PI),
      ornateGoldMat
    );
    cantle.position.set(0, 1.18 * s * bulkY, -0.18 * s);
    cantle.rotation.x = -0.45;
    g.add(cantle);

    const pommel = new THREE.Mesh(
      new THREE.TorusGeometry(0.18 * s * bulkX, 0.028 * s, 6, 12, Math.PI),
      ornateGoldMat
    );
    pommel.position.set(0, 1.18 * s * bulkY, 0.16 * s);
    pommel.rotation.x = 0.45;
    g.add(pommel);

    if (isBuffalo && bellsOut) {
      for (const sx of [-1, 1]) {
        addTempleBell(g, sx * 0.41 * s, 0.72 * s, -0.04 * s, 0.065 * s, goldMat, gemMat, bellsOut);
      }
    }
  }

  // Tapered graceful S-curved neck
  const neckPts = isBuffalo
    ? [
        new THREE.Vector3(0, 0.98 * s, 0.44 * s),
        new THREE.Vector3(0, 1.14 * s, 0.68 * s),
        new THREE.Vector3(0, 1.24 * s, 0.88 * s),
      ]
    : isDeer
    ? [
        new THREE.Vector3(0, 1.02 * s, 0.4 * s),
        new THREE.Vector3(0, 1.32 * s, 0.54 * s),
        new THREE.Vector3(0, 1.56 * s, 0.62 * s),
      ]
    : isHorse
    ? [
        new THREE.Vector3(0, 1.02 * s, 0.4 * s),
        new THREE.Vector3(0, 1.36 * s, 0.58 * s),
        new THREE.Vector3(0, 1.54 * s, 0.72 * s),
      ]
    : [
        new THREE.Vector3(0, 1.02 * s, 0.42 * s),
        new THREE.Vector3(0, 1.26 * s, 0.6 * s),
        new THREE.Vector3(0, 1.42 * s, 0.74 * s),
      ];
  const neckCurve = new THREE.CatmullRomCurve3(neckPts);
  const neckR0 = (isBuffalo ? 0.27 : isDeer ? 0.16 : 0.22) * s;
  const neckR1 = (isBuffalo ? 0.2 : isDeer ? 0.105 : 0.14) * s;
  const neckMesh = new THREE.Mesh(
    createTaperedTubeGeometry(neckCurve, lean ? 7 : 10, neckR0, neckR1, lean ? 7 : 10),
    bodyMat
  );
  neckMesh.castShadow = true;
  g.add(neckMesh);

  // Jeweled breastplate collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(neckR0 * 0.96, 0.028 * s, 6, 14),
    ornateGoldMat
  );
  collar.position.set(0, 1.04 * s, 0.5 * s);
  collar.rotation.x = 0.62;
  g.add(collar);
  const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.058 * s, 0), gemMat);
  medallion.position.set(0, 0.89 * s, 0.66 * s);
  g.add(medallion);

  // Sculpted head group at neck tip
  const headTip = neckPts[neckPts.length - 1];
  const head = new THREE.Group();
  head.position.copy(headTip);
  head.rotation.x = isBuffalo ? 0.35 : isHorse ? 0.42 : 0.22;
  g.add(head);

  const headR = (isBuffalo ? 0.22 : isDeer ? 0.14 : 0.175) * s;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(headR, seg - 2, seg - 4), bodyMat);
  cranium.scale.set(0.92, 0.88, 1.12);
  cranium.position.set(0, 0.04 * s, 0.04 * s);
  cranium.castShadow = true;
  head.add(cranium);

  const muzzleLen = (isHorse ? 0.34 : isDeer ? 0.28 : isBuffalo ? 0.28 : 0.26) * s;
  const muzzle = new THREE.Mesh(
    new THREE.CylinderGeometry(headR * 0.44, headR * 0.68, muzzleLen, 8),
    bodyMat
  );
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, -0.02 * s, headR * 0.9 + muzzleLen * 0.38);
  head.add(muzzle);

  // Glossy nose tip
  const nose = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.38, 7, 6), hoofMat);
  nose.scale.set(1.15, 0.8, 0.72);
  nose.position.set(0, -0.015 * s, headR * 0.9 + muzzleLen * 0.86);
  head.add(nose);

  // Golden bridle noseband & cheek straps
  const noseBand = new THREE.Mesh(
    new THREE.TorusGeometry(headR * 0.56, 0.016 * s, 5, 10),
    goldMat
  );
  noseBand.position.set(0, -0.015 * s, headR * 0.9 + muzzleLen * 0.42);
  head.add(noseBand);

  const browBand = new THREE.Mesh(
    new THREE.TorusGeometry(headR * 0.88, 0.016 * s, 5, 10, Math.PI),
    goldMat
  );
  browBand.position.set(0, 0.09 * s, headR * 0.42);
  browBand.rotation.x = 0.5;
  head.add(browBand);

  const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036 * s, 0), gemMat);
  browGem.position.set(0, 0.14 * s, headR * 0.78);
  head.add(browGem);

  // Expressive eyes & cupped ears
  const earLen = (isDeer ? 0.22 : isHorse ? 0.15 : 0.13) * s;
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028 * s, 6, 6), eyeMat);
    eye.position.set(sx * headR * 0.76, 0.055 * s, headR * 0.54);
    head.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, earLen, 6), bodyMat);
    ear.scale.set(1, 1, 0.52);
    ear.position.set(sx * headR * 0.72, headR * 0.95, -0.02 * s);
    ear.rotation.z = sx * (isBuffalo ? -1.05 : -0.45);
    ear.rotation.x = -0.25;
    head.add(ear);
  }

  // Species crown/mane/horns
  if (isHorse) {
    const mMat = maneMat ?? ornateGoldMat;
    const maneCount = lean ? 5 : 7;
    for (let i = 0; i < maneCount; i++) {
      const t = i / (maneCount - 1);
      const p = neckCurve.getPointAt(t);
      const tuft = new THREE.Mesh(
        new THREE.ConeGeometry((0.055 - t * 0.015) * s, (0.2 + Math.sin(t * Math.PI) * 0.1) * s, 5),
        mMat
      );
      tuft.position.set(0, p.y + 0.08 * s, p.z - 0.12 * s);
      tuft.rotation.x = -1.15 - t * 0.35;
      g.add(tuft);
    }
    // Forelock plume
    const forelock = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, 0.18 * s, 5), mMat);
    forelock.position.set(0, headR * 1.12, headR * 0.3);
    forelock.rotation.x = 0.55;
    head.add(forelock);
  } else if (isDeer) {
    for (const sx of [-1, 1]) {
      const antlerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.06 * s, headR * 0.95, 0.0),
        new THREE.Vector3(sx * 0.18 * s, headR * 2.1, -0.1 * s),
        new THREE.Vector3(sx * 0.28 * s, headR * 3.4, -0.02 * s),
        new THREE.Vector3(sx * 0.22 * s, headR * 4.4, 0.12 * s),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(antlerCurve, 9, 0.026 * s, 0.006 * s, 6),
          hornMat
        )
      );
      const tineA = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.16 * s, headR * 2.0, -0.08 * s),
        new THREE.Vector3(sx * 0.14 * s, headR * 2.6, 0.14 * s),
      ]);
      const tineB = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.26 * s, headR * 3.1, -0.03 * s),
        new THREE.Vector3(sx * 0.38 * s, headR * 3.85, 0.06 * s),
      ]);
      head.add(new THREE.Mesh(createTaperedTubeGeometry(tineA, 5, 0.016 * s, 0.005 * s, 5), hornMat));
      head.add(new THREE.Mesh(createTaperedTubeGeometry(tineB, 5, 0.015 * s, 0.005 * s, 5), hornMat));
    }
  } else if (isRam) {
    for (const sx of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.09 * s, headR * 0.92, -0.02 * s),
        new THREE.Vector3(sx * 0.24 * s, headR * 1.15, -0.18 * s),
        new THREE.Vector3(sx * 0.28 * s, headR * 0.35, -0.22 * s),
        new THREE.Vector3(sx * 0.25 * s, -0.06 * s, -0.02 * s),
        new THREE.Vector3(sx * 0.3 * s, 0.06 * s, 0.14 * s),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(hCurve, 14, 0.062 * s, 0.012 * s, 7, {
            ridgeAmp: 0.008 * s,
            ridgeFreq: 14,
          }),
          hornMat
        )
      );
    }
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.055 * s, 0.2 * s, 6), accentMat);
    crest.position.set(0, headR * 1.32, 0.04 * s);
    head.add(crest);
  } else if (isBuffalo) {
    for (const sx of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.14 * s, headR * 0.85, -0.04 * s),
        new THREE.Vector3(sx * 0.42 * s, headR * 0.78, -0.14 * s),
        new THREE.Vector3(sx * 0.62 * s, headR * 1.45, -0.02 * s),
        new THREE.Vector3(sx * 0.48 * s, headR * 2.35, 0.18 * s),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(hCurve, 14, 0.072 * s, 0.01 * s, 7, {
            ridgeAmp: 0.009 * s,
            ridgeFreq: 12,
          }),
          hornMat
        )
      );
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.048 * s, 0.014 * s, 6, 10), goldMat);
      band.position.set(sx * 0.46 * s, headR * 0.96, -0.1 * s);
      band.rotation.y = Math.PI / 2;
      head.add(band);
    }
    // Golden nose ring
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.058 * s, 0.013 * s, 6, 12), goldMat);
    noseRing.position.set(0, -0.09 * s, headR * 0.9 + muzzleLen * 0.92);
    head.add(noseRing);
  }

  // Optional feathered wings (for Uchchaihshravas & Ashvins' dawn steeds)
  const wings: THREE.Object3D[] = [];
  if (winged) {
    for (const sx of [-1, 1]) {
      const wp = new THREE.Group();
      wp.position.set(sx * 0.28 * s, 1.12 * s, 0.16 * s);
      const wing = buildFeatheredWing(sx, 0.88 * s, 0.56 * s, bodyMat, ornateGoldMat, accentMat);
      wp.add(wing);
      wp.userData = { baseRotZ: sx * 0.22 };
      wp.rotation.z = sx * 0.22;
      wp.rotation.x = -0.12;
      g.add(wp);
      wings.push(wp);
    }
  }

  // Tapered flowing tail
  const tailMat = isHorse || isRam ? (maneMat ?? ornateGoldMat) : bodyMat;
  const tailCurve = isDeer
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.98 * s, -0.56 * s),
        new THREE.Vector3(0, 1.08 * s, -0.7 * s),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.98 * s, -0.58 * s),
        new THREE.Vector3(0, 0.8 * s, -0.84 * s),
        new THREE.Vector3(0, 0.44 * s, -0.92 * s),
      ]);
  g.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(tailCurve, 7, (isHorse ? 0.062 : 0.04) * s, (isDeer ? 0.015 : 0.018) * s, 6),
      tailMat
    )
  );

  // Articulated 3-segment legs grounded precisely at y = 0
  const legs: THREE.Object3D[] = [];
  const legSpreadX = 0.185 * bulkX;
  const legOffsets: [number, number][] = [
    [-legSpreadX, 0.4],
    [legSpreadX, 0.4],
    [-legSpreadX, -0.4],
    [legSpreadX, -0.4],
  ];
  const legR = (isBuffalo ? 1.24 : isDeer ? 0.82 : 1.0) * s;
  for (const [lx, lz] of legOffsets) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx * s, 0.74 * s, lz * s);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088 * legR, 0.06 * legR, 0.36 * s, lean ? 6 : 8),
      bodyMat
    );
    upper.position.y = -0.17 * s;
    upper.castShadow = true;
    legPivot.add(upper);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.058 * legR, 6, 6), bodyMat);
    knee.position.y = -0.35 * s;
    legPivot.add(knee);

    const cannon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054 * legR, 0.042 * legR, 0.31 * s, lean ? 6 : 7),
      bodyMat
    );
    cannon.position.y = -0.505 * s;
    cannon.castShadow = true;
    legPivot.add(cannon);

    const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.048 * legR, 0.013 * s, 5, 8), goldMat);
    anklet.rotation.x = Math.PI / 2;
    anklet.position.y = -0.62 * s;
    legPivot.add(anklet);

    const hoof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044 * legR, 0.058 * legR, 0.08 * s, 7),
      hoofMat
    );
    hoof.position.y = -0.7 * s;
    legPivot.add(hoof);

    g.add(legPivot);
    legs.push(legPivot);
  }

  // Approximate bridle anchor coordinates in group local space
  const bridleZ = headTip.z + (headR * 0.9 + muzzleLen * 0.42) * 0.92;
  const bridleY = headTip.y - (headR * 0.9 + muzzleLen * 0.42) * 0.32;
  const bridleAnchorL = new THREE.Vector3(-headR * 0.62, bridleY, bridleZ);
  const bridleAnchorR = new THREE.Vector3(headR * 0.62, bridleY, bridleZ);

  return { group: g, legs, wings, bridleAnchorL, bridleAnchorR };
}

function buildChariotDeck(
  goldMat: THREE.Material,
  ornateGoldMat: THREE.Material,
  accentMat: THREE.Material,
  gemMat: THREE.Material,
  clothMat: THREE.Material,
  accentColor: string,
  opts: { threeWheeled?: boolean; singleWheel?: boolean; solar?: boolean } = {}
): { deck: THREE.Group; wheels: THREE.Object3D[]; pennants: THREE.Object3D[] } {
  const deck = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const pennants: THREE.Object3D[] = [];

  const panelMat = new THREE.MeshStandardMaterial({
    map: getChariotPanelTexture(accentColor),
    metalness: 0.78,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });

  // Beveled lotus-edged ratha platform (open at rear so Deva silhouette stays clear)
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.78, -0.82);
  deckShape.lineTo(0.78, -0.82);
  deckShape.lineTo(0.84, 0.12);
  deckShape.quadraticCurveTo(0.82, 0.88, 0, 1.02);
  deckShape.quadraticCurveTo(-0.82, 0.88, -0.84, 0.12);
  deckShape.closePath();

  const platGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 10,
  });
  platGeo.rotateX(Math.PI / 2); // XY -> XZ, +Y maps to +Z
  const platform = new THREE.Mesh(platGeo, panelMat);
  platform.position.y = 0.76;
  platform.castShadow = true;
  platform.receiveShadow = true;
  deck.add(platform);

  // Decorative stepped gold under-trim skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 1.56), ornateGoldMat);
  skirt.position.set(0, 0.56, -0.02);
  deck.add(skirt);

  // Double-sided curved prow apron shield with carved panel relief
  const prow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.74, 0.64, 18, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
    panelMat
  );
  prow.position.set(0, 1.06, 0.14);
  prow.castShadow = true;
  deck.add(prow);

  // Glowing central prow sunburst / emblem medallion
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), ornateGoldMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 1.06, 0.95);
  deck.add(emblem);
  const emblemGem = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), opts.solar ? accentMat : gemMat);
  emblemGem.scale.set(1, 1, 0.5);
  emblemGem.position.set(0, 1.06, 0.98);
  deck.add(emblemGem);

  const rayCount = opts.solar ? 12 : 8;
  const rayPetal = createLotusPetalGeometry(0.06, opts.solar ? 0.22 : 0.14, 0.01);
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    const ray = new THREE.Mesh(rayPetal, i % 2 === 0 ? goldMat : accentMat);
    ray.position.set(Math.cos(a) * 0.15, 1.06 + Math.sin(a) * 0.15, 0.96);
    ray.rotation.z = a - Math.PI / 2;
    deck.add(ray);
  }

  // Sculpted double top rail over prow
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 8, 22, Math.PI), ornateGoldMat);
  rail.position.set(0, 1.38, 0.14);
  rail.rotation.x = Math.PI / 2;
  deck.add(rail);
  const innerRail = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.02, 6, 18, Math.PI), accentMat);
  innerRail.position.set(0, 1.39, 0.14);
  innerRail.rotation.x = Math.PI / 2;
  deck.add(innerRail);

  // Sweeping side-wing fenders & lotus finial posts
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(0, 0);
  fenderShape.quadraticCurveTo(0.32, 0.52, 0.92, 0.42);
  fenderShape.lineTo(0.92, 0);
  fenderShape.closePath();
  const fenderGeo = new THREE.ExtrudeGeometry(fenderShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  fenderGeo.rotateY(-Math.PI / 2); // +X -> +Z

  for (const sx of [-1, 1]) {
    const fender = new THREE.Mesh(fenderGeo, panelMat);
    fender.position.set(sx * 0.78, 0.76, -0.74);
    deck.add(fender);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.78, 8), ornateGoldMat);
    post.position.set(sx * 0.76, 1.12, 0.24);
    deck.add(post);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), gemMat);
    finial.position.set(sx * 0.76, 1.56, 0.24);
    deck.add(finial);
  }

  // Flowing royal silk pennant on front-right standard staff
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.55, 6), goldMat);
  staff.position.set(0.76, 1.9, 0.24);
  deck.add(staff);
  const staffTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 6), accentMat);
  staffTip.position.set(0.76, 2.74, 0.24);
  deck.add(staffTip);

  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0.76, 2.48, 0.22);
  const penCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, -0.04, -0.34),
    new THREE.Vector3(-0.04, -0.1, -0.72),
    new THREE.Vector3(0.02, -0.14, -1.06),
  ]);
  const pennantMesh = new THREE.Mesh(
    createRibbonGeometry(penCurve, 10, 0.26, 0.06, 0.15, 0.14),
    clothMat
  );
  pennantPivot.add(pennantMesh);
  deck.add(pennantPivot);
  pennants.push(pennantPivot);

  // Konark-style ornate temple Chakra wheels
  const makeWheel = (x: number, y: number, z: number, r: number, spokeCount: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.052, 8, 28), ornateGoldMat);
    outerRim.rotation.y = Math.PI / 2;
    outerRim.castShadow = true;
    wg.add(outerRim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.024, 6, 24), goldMat);
    innerRim.rotation.y = Math.PI / 2;
    wg.add(innerRim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.2, 12), ornateGoldMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    // Conical jeweled hub-caps on both sides
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 8), gemMat);
      cap.rotation.z = -side * (Math.PI / 2);
      cap.position.x = side * 0.15;
      wg.add(cap);
    }

    const halfSpokes = Math.floor(spokeCount / 2);
    for (let s = 0; s < halfSpokes; s++) {
      const ang = (s / halfSpokes) * Math.PI;
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(s % 2 === 0 ? 0.022 : 0.013, s % 2 === 0 ? 0.022 : 0.013, r * 1.94, 6),
        s % 2 === 0 ? goldMat : accentMat
      );
      spoke.rotation.x = ang;
      wg.add(spoke);
    }

    // Outer boss studs along the felloe
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), gemMat);
      stud.position.set(0, Math.cos(a) * r, Math.sin(a) * r);
      wg.add(stud);
    }

    deck.add(wg);
    wheels.push(wg);
  };

  if (opts.singleWheel) {
    makeWheel(0, 0.72, -0.88, 0.67, 16);
  } else {
    makeWheel(-0.96, 0.63, -0.1, 0.58, 12);
    makeWheel(0.96, 0.63, -0.1, 0.58, 12);
    // Solid golden axle beam
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.96, 8), ornateGoldMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.63, -0.1);
    deck.add(axle);

    if (opts.threeWheeled) {
      makeWheel(0, 0.53, 1.0, 0.48, 12);
    }
  }

  return { deck, wheels, pennants };
}

function addHarness(
  parent: THREE.Object3D,
  fromZ: number,
  toZ: number,
  y: number,
  yokeWidth: number,
  goldMat: THREE.Material,
  gemMat: THREE.Material
): void {
  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, y - 0.14, fromZ),
    new THREE.Vector3(0, y + 0.02, (fromZ + toZ) * 0.5),
    new THREE.Vector3(0, y + 0.08, toZ),
  ]);
  parent.add(new THREE.Mesh(createTaperedTubeGeometry(poleCurve, 8, 0.04, 0.026, 6), goldMat));

  const yokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-yokeWidth * 0.5, y + 0.06, toZ),
    new THREE.Vector3(-yokeWidth * 0.25, y + 0.14, toZ + 0.04),
    new THREE.Vector3(0, y + 0.08, toZ),
    new THREE.Vector3(yokeWidth * 0.25, y + 0.14, toZ + 0.04),
    new THREE.Vector3(yokeWidth * 0.5, y + 0.06, toZ),
  ]);
  parent.add(new THREE.Mesh(createTaperedTubeGeometry(yokeCurve, 12, 0.028, 0.028, 6), goldMat));

  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), gemMat);
    cap.position.set(sx * yokeWidth * 0.52, y + 0.06, toZ);
    parent.add(cap);
  }
}

function buildCharioteer(
  robeColor: string,
  skinHex: string,
  goldMat: THREE.Material,
  accentMat: THREE.Material,
  withHalo = false
): THREE.Group {
  const c = new THREE.Group();
  const robeMat = createClothMaterial(robeColor, '#f6c85f');
  const skinMat = createSkinMaterial(skinHex);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15 });

  // Sculpted tapered torso in silk tunic
  const torsoProf = [
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.18, 0.28),
    new THREE.Vector2(0.23, 0.54),
    new THREE.Vector2(0.11, 0.66),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProf, 12), robeMat);
  torso.castShadow = true;
  c.add(torso);

  // Diagonal sacred golden shawl & belt
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.026, 6, 14), goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.28;
  c.add(belt);
  const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 12), goldMat);
  necklace.rotation.x = Math.PI / 2;
  necklace.position.y = 0.58;
  c.add(necklace);

  // Both arms reaching forward toward the reins
  for (const sx of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.21, 0.54, 0.0),
      new THREE.Vector3(sx * 0.22, 0.42, 0.18),
      new THREE.Vector3(sx * 0.14, 0.44, 0.36),
    ]);
    c.add(new THREE.Mesh(createTaperedTubeGeometry(armCurve, 7, 0.056, 0.036, 7), skinMat));
    const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 5, 8), goldMat);
    bangle.position.set(sx * 0.15, 0.44, 0.33);
    c.add(bangle);
  }

  // Sculpted head with eyes & tiered golden crown
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 0.78;
  head.castShadow = true;
  c.add(head);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
    eye.position.set(sx * 0.048, 0.79, 0.115);
    c.add(eye);
  }

  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10), goldMat);
  crownBase.position.y = 0.91;
  c.add(crownBase);
  const crownSpire = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.2, 8), goldMat);
  crownSpire.position.y = 1.05;
  c.add(crownSpire);

  if (withHalo) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 6, 20), accentMat);
    halo.position.set(0, 0.84, -0.14);
    c.add(halo);
  }

  return c;
}

export function createVahanaRig(
  type: VahanaType,
  accentColor: string,
  maxAnisotropy: number,
  contactShadowTex?: THREE.CanvasTexture
): VahanaRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const wheels: THREE.Object3D[] = [];
  const legs: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const rotors: THREE.Object3D[] = [];
  const pennants: THREE.Object3D[] = [];
  const bells: THREE.Object3D[] = [];

  const goldMat = createBrushedGoldMaterial('#f5b82e');
  const ornateGoldMat = createOrnateGoldMaterial('#e6a520', 0.02);
  const accentMat = createEmissiveGlowMaterial(accentColor, 1.38);
  const gemMat = createGemMaterial(accentColor, 0.85);
  const ivoryMat = createIvoryMaterial();
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.42, metalness: 0.18 });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: '#090d16',
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  let tailFan: THREE.Object3D | undefined;
  let trunk: THREE.Object3D | undefined;
  let charioteer: THREE.Object3D | undefined;
  let seatHeight = 1.05;
  let seatOffsetZ = 0;

  switch (type) {
    case 'deer_chariot': {
      const deerTex = createSpottedDeerTexture(maxAnisotropy);
      const deerMat = new THREE.MeshStandardMaterial({
        map: deerTex,
        roughness: 0.62,
        metalness: 0.04,
      });
      const clothMat = createClothMaterial('#1d4ed8', '#f6c85f');
      const { deck, wheels: cw, pennants: cp } = buildChariotDeck(
        goldMat,
        ornateGoldMat,
        accentMat,
        gemMat,
        clothMat,
        accentColor
      );
      deck.position.z = -0.65;
      bodyPivot.add(deck);
      wheels.push(...cw);
      pennants.push(...cp);

      addHarness(bodyPivot, 0.18, 1.48, 0.9, 1.24, goldMat, gemMat);

      for (const sx of [-0.56, 0.56]) {
        const deer = buildQuadruped({
          species: 'deer',
          bodyMat: deerMat,
          goldMat,
          ornateGoldMat,
          clothMat,
          hornMat: ivoryMat,
          accentMat,
          gemMat,
          hoofMat,
          eyeMat,
          scale: 0.85,
          saddle: false,
        });
        deer.group.position.set(sx, 0, 1.35);
        bodyPivot.add(deer.group);
        legs.push(...deer.legs);

        const toL = deer.bridleAnchorL.clone().add(deer.group.position);
        const toR = deer.bridleAnchorR.clone().add(deer.group.position);
        addCurvedRein(bodyPivot, new THREE.Vector3(sx * 0.45, 1.38, -0.05), toL, 0.24, goldMat);
        addCurvedRein(bodyPivot, new THREE.Vector3(sx * 0.45, 1.38, -0.05), toR, 0.24, goldMat);
      }
      seatHeight = 0.82;
      seatOffsetZ = -0.68;
      break;
    }

    case 'golden_tri_chariot': {
      const clothMat = createClothMaterial('#be123c', '#fde68a');
      const steedMat = new THREE.MeshPhysicalMaterial({
        color: '#fef6df',
        roughness: 0.46,
        metalness: 0.06,
        sheen: 0.45,
        sheenColor: new THREE.Color('#fde68a'),
      });
      const { deck, wheels: cw, pennants: cp } = buildChariotDeck(
        goldMat,
        ornateGoldMat,
        accentMat,
        gemMat,
        clothMat,
        accentColor,
        { threeWheeled: true }
      );
      deck.position.z = -0.58;
      bodyPivot.add(deck);
      wheels.push(...cw);
      pennants.push(...cp);

      addHarness(bodyPivot, 0.24, 1.56, 0.94, 1.38, goldMat, gemMat);

      for (const sx of [-0.62, 0.62]) {
        const steed = buildQuadruped({
          species: 'horse',
          bodyMat: steedMat,
          goldMat,
          ornateGoldMat,
          clothMat,
          hornMat: ivoryMat,
          accentMat,
          gemMat,
          hoofMat: ornateGoldMat,
          eyeMat,
          maneMat: goldMat,
          scale: 0.9,
          winged: true,
          saddle: false,
        });
        steed.group.position.set(sx, 0, 1.45);
        bodyPivot.add(steed.group);
        legs.push(...steed.legs);
        wings.push(...steed.wings);

        const toL = steed.bridleAnchorL.clone().add(steed.group.position);
        const toR = steed.bridleAnchorR.clone().add(steed.group.position);
        addCurvedRein(bodyPivot, new THREE.Vector3(sx * 0.45, 1.38, 0.02), toL, 0.24, goldMat);
        addCurvedRein(bodyPivot, new THREE.Vector3(sx * 0.45, 1.38, 0.02), toR, 0.24, goldMat);
      }
      seatHeight = 0.82;
      seatOffsetZ = -0.62;
      break;
    }

    case 'wind_deer': {
      const coatMat = new THREE.MeshPhysicalMaterial({
        color: '#a7f3d0',
        roughness: 0.38,
        metalness: 0.14,
        sheen: 0.65,
        sheenColor: new THREE.Color('#ecfdf5'),
        iridescence: 0.35,
      });
      const clothMat = createClothMaterial('#047857', '#fde68a');
      const deer = buildQuadruped({
        species: 'deer',
        bodyMat: coatMat,
        goldMat,
        ornateGoldMat,
        clothMat,
        hornMat: accentMat,
        accentMat,
        gemMat,
        hoofMat: ornateGoldMat,
        eyeMat,
        scale: 1.18,
      });
      bodyPivot.add(deer.group);
      legs.push(...deer.legs);

      // Subtle glowing chest gale-ring
      const galeRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 6, 22), accentMat);
      galeRing.position.set(0, 1.1, 0.72);
      galeRing.rotation.x = 0.42;
      bodyPivot.add(galeRing);

      // Twin flowing silk wind-ribbon streamers
      const streamMat = createClothMaterial('#34d399', '#fef3c7');
      for (const sx of [-1, 1]) {
        const sp = new THREE.Group();
        sp.position.set(sx * 0.32, 1.32, 0.46);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(sx * 0.24, 0.16, -0.58),
          new THREE.Vector3(sx * 0.16, -0.06, -1.24),
          new THREE.Vector3(sx * 0.32, 0.1, -1.86),
        ]);
        sp.add(new THREE.Mesh(createRibbonGeometry(curve, 12, 0.14, 0.04, sx * 0.5, 0.1), streamMat));
        bodyPivot.add(sp);
        pennants.push(sp);
      }

      seatHeight = 1.22;
      break;
    }

    case 'ram': {
      const coatMat = new THREE.MeshStandardMaterial({
        color: '#b91c1c',
        roughness: 0.68,
        metalness: 0.06,
        bumpMap: getHideBumpTexture(),
        bumpScale: 0.016,
      });
      const fleeceMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        roughness: 0.86,
        metalness: 0.04,
      });
      const clothMat = createClothMaterial('#7f1d1d', '#fbbf24');
      const ram = buildQuadruped({
        species: 'ram',
        bodyMat: coatMat,
        goldMat,
        ornateGoldMat,
        clothMat,
        hornMat: ornateGoldMat,
        accentMat,
        gemMat,
        hoofMat,
        eyeMat,
        maneMat: fleeceMat,
        scale: 1.18,
      });
      bodyPivot.add(ram.group);
      legs.push(...ram.legs);
      seatHeight = 1.22;
      break;
    }

    case 'makara': {
      const scaleTex = getSerpentScaleTexture('#0e7490', '#67e8f9');
      scaleTex.repeat.set(2, 3);
      const scaleMat = createIridescentPlumageMaterial('#0e7490', scaleTex);
      scaleMat.bumpMap = getScaleBumpTexture();
      scaleMat.bumpScale = 0.022;

      const bellyMat = new THREE.MeshStandardMaterial({
        color: '#d9b978',
        roughness: 0.42,
        metalness: 0.28,
      });
      const coralCloth = createClothMaterial('#0f766e', '#fde68a');

      // Sinuous tapered crocodilian-dragon body
      const bodyCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.78, -0.96),
        new THREE.Vector3(0, 0.74, -0.24),
        new THREE.Vector3(0, 0.78, 0.5),
        new THREE.Vector3(0, 0.9, 1.06),
      ]);
      const bodyMesh = new THREE.Mesh(
        createTaperedTubeGeometry(bodyCurve, 14, 0.34, 0.42, 12, { taperCurve: 0.75 }),
        scaleMat
      );
      bodyMesh.scale.set(1.12, 0.92, 1);
      bodyMesh.castShadow = true;
      bodyPivot.add(bodyMesh);

      // Gilded segmented belly scutes
      for (let i = 0; i < 6; i++) {
        const z = -0.68 + i * 0.32;
        const scute = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 6), bellyMat);
        scute.scale.set(1.12, 0.36, 0.55);
        scute.position.set(0, 0.44, z);
        bodyPivot.add(scute);
      }

      // Coral-and-gold saddle throne
      const saddleBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.46, 0.14, 10),
        ornateGoldMat
      );
      saddleBase.position.set(0, 1.12, 0.04);
      bodyPivot.add(saddleBase);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.08, 10), coralCloth);
      cushion.position.set(0, 1.21, 0.04);
      bodyPivot.add(cushion);
      const saddleArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.04, 6, 14, Math.PI),
        ornateGoldMat
      );
      saddleArch.position.set(0, 1.24, -0.22);
      saddleArch.rotation.x = -0.35;
      bodyPivot.add(saddleArch);

      // Glowing dorsal fin crest (skipping middle saddle seat)
      const finGeo = createLotusPetalGeometry(0.18, 0.42, 0.02);
      for (const fz of [-0.74, -0.44, 0.62, 0.9]) {
        const fin = new THREE.Mesh(finGeo, fz > 0 ? accentMat : goldMat);
        fin.position.set(0, 1.08, fz);
        fin.rotation.y = Math.PI / 2;
        fin.rotation.z = 0.25;
        bodyPivot.add(fin);
      }

      // Sculpted snarling crocodilian head & upward-curled elephantine trunk-snout
      const head = new THREE.Group();
      head.position.set(0, 0.92, 1.06);
      bodyPivot.add(head);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), scaleMat);
      skull.scale.set(1.06, 0.78, 1.2);
      skull.castShadow = true;
      head.add(skull);

      const upperJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.76, 8), scaleMat);
      upperJaw.rotation.x = Math.PI / 2;
      upperJaw.scale.set(1.15, 1, 0.56);
      upperJaw.position.set(0, 0.04, 0.58);
      head.add(upperJaw);

      const lowerJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.68, 8), bellyMat);
      lowerJaw.rotation.x = Math.PI / 2 + 0.16;
      lowerJaw.scale.set(1.08, 1, 0.45);
      lowerJaw.position.set(0, -0.14, 0.5);
      head.add(lowerJaw);

      // Ivory teeth & twin curved fangs
      for (const sx of [-1, 1]) {
        for (let t = 0; t < 3; t++) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.085, 5), ivoryMat);
          tooth.rotation.x = Math.PI;
          tooth.position.set(sx * (0.14 - t * 0.02), -0.04, 0.42 + t * 0.16);
          head.add(tooth);
        }
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 6), ivoryMat);
        fang.rotation.x = Math.PI - 0.15;
        fang.position.set(sx * 0.15, -0.08, 0.8);
        head.add(fang);

        // Glowing amber eye + golden brow crest
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 8, 6),
          createGemMaterial('#fbbf24', 1.1)
        );
        eye.position.set(sx * 0.27, 0.16, 0.22);
        head.add(eye);
        const brow = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), ornateGoldMat);
        brow.position.set(sx * 0.28, 0.26, 0.1);
        brow.rotation.x = -0.9;
        brow.rotation.z = -sx * 0.4;
        head.add(brow);
      }

      // Iconic curled Makara snout with golden rings
      const snoutCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.08, 0.88),
        new THREE.Vector3(0, 0.22, 1.18),
        new THREE.Vector3(0, 0.48, 1.24),
        new THREE.Vector3(0, 0.62, 1.04),
        new THREE.Vector3(0, 0.52, 0.92),
      ]);
      head.add(
        new THREE.Mesh(
          createTaperedTubeGeometry(snoutCurve, 12, 0.12, 0.032, 8, {
            ridgeAmp: 0.008,
            ridgeFreq: 10,
          }),
          scaleMat
        )
      );
      for (const rt of [0.3, 0.62]) {
        const rp = snoutCurve.getPointAt(rt);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.092 - rt * 0.04, 0.018, 6, 10), goldMat);
        ring.position.copy(rp);
        head.add(ring);
      }

      // 7-frond ornate curved foliate Makara tailFan
      const fanGroup = new THREE.Group();
      fanGroup.position.set(0, 0.78, -0.92);
      const tailPetal = createLotusPetalGeometry(0.28, 0.92, 0.022);
      for (let i = -3; i <= 3; i++) {
        const abs = Math.abs(i);
        const frond = new THREE.Mesh(tailPetal, abs % 2 === 0 ? accentMat : ornateGoldMat);
        frond.scale.set(1 - abs * 0.12, 1.15 - abs * 0.14, 1);
        frond.rotation.x = -0.95 - abs * 0.06;
        frond.rotation.z = -i * 0.26;
        fanGroup.add(frond);
      }
      bodyPivot.add(fanGroup);
      tailFan = fanGroup;

      // 4 muscular webbed clawed flipper-limbs
      for (const [fx, fz] of [
        [-0.46, 0.52],
        [0.46, 0.52],
        [-0.46, -0.48],
        [0.46, -0.48],
      ]) {
        const sx = Math.sign(fx);
        const fp = new THREE.Group();
        fp.position.set(fx, 0.56, fz);
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.42, 8), scaleMat);
        limb.position.set(sx * 0.06, -0.22, 0);
        limb.rotation.z = sx * 0.25;
        fp.add(limb);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 6, 10), goldMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(sx * 0.1, -0.4, 0);
        fp.add(cuff);
        const web = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.07, 6), ornateGoldMat);
        web.scale.set(1.1, 1, 1.35);
        web.position.set(sx * 0.12, -0.5, 0.08);
        fp.add(web);
        bodyPivot.add(fp);
        legs.push(fp);
      }

      seatHeight = 1.16;
      break;
    }

    case 'buffalo': {
      const hideMat = new THREE.MeshStandardMaterial({
        color: '#232833',
        roughness: 0.62,
        metalness: 0.12,
        bumpMap: getHideBumpTexture(),
        bumpScale: 0.022,
      });
      const clothMat = createClothMaterial('#4c1d95', '#f59e0b');
      const buf = buildQuadruped({
        species: 'buffalo',
        bodyMat: hideMat,
        goldMat,
        ornateGoldMat,
        clothMat,
        hornMat: createHornMaterial('#17141d'),
        accentMat,
        gemMat,
        hoofMat,
        eyeMat: createGemMaterial('#ef4444', 0.8),
        scale: 1.36,
        bellsOut: bells,
      });
      bodyPivot.add(buf.group);
      legs.push(...buf.legs);
      seatHeight = 1.42;
      break;
    }

    case 'vimana': {
      const emeraldVelvet = createClothMaterial('#065f46', '#fde68a');
      // Sculpted central golden lotus bowl hull
      const hullProf = [
        new THREE.Vector2(0.0, 0.34),
        new THREE.Vector2(0.58, 0.44),
        new THREE.Vector2(1.18, 0.8),
        new THREE.Vector2(1.38, 1.06),
        new THREE.Vector2(1.22, 1.24),
        new THREE.Vector2(0.0, 1.24),
      ];
      const hull = new THREE.Mesh(new THREE.LatheGeometry(hullProf, 20), ornateGoldMat);
      hull.castShadow = true;
      hull.receiveShadow = true;
      bodyPivot.add(hull);

      // Emerald-velvet inlaid circular throne deck
      const deckInlay = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.03, 20), emeraldVelvet);
      deckInlay.position.y = 1.25;
      bodyPivot.add(deckInlay);

      // 16-petal double-tiered blooming lotus hull
      const outerPetal = createLotusPetalGeometry(0.46, 0.88, 0.025);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const p = new THREE.Mesh(outerPetal, i % 2 === 0 ? goldMat : ornateGoldMat);
        p.position.set(Math.cos(a) * 0.92, 0.72, Math.sin(a) * 0.92);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = 0.68;
        p.castShadow = true;
        bodyPivot.add(p);
      }
      const innerPetal = createLotusPetalGeometry(0.32, 0.56, 0.02);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
        const p = new THREE.Mesh(innerPetal, i % 2 === 0 ? accentMat : goldMat);
        p.position.set(Math.cos(a) * 0.68, 0.54, Math.sin(a) * 0.68);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = 0.92;
        bodyPivot.add(p);
      }

      // Glowing emerald propulsion core underneath
      const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.28, 0.34, 14), accentMat);
      coreGlow.position.y = 0.34;
      bodyPivot.add(coreGlow);

      // Open balustrade rim & 4 slender corner pillars with lotus finials (keeps rear sightline clear)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.042, 8, 28), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.48;
      bodyPivot.add(rim);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(a) * 1.12;
        const pz = Math.sin(a) * 1.12;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.72, 8), ornateGoldMat);
        pillar.position.set(px, 1.58, pz);
        bodyPivot.add(pillar);
        const kalasha = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), gemMat);
        kalasha.position.set(px, 2.0, pz);
        bodyPivot.add(kalasha);

        // Strut arm extending to shrouded spinning lotus rotor
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.72, 7), ornateGoldMat);
        strut.position.set(Math.cos(a) * 1.38, 0.94, Math.sin(a) * 1.38);
        strut.rotation.z = Math.PI / 2;
        strut.rotation.y = -a;
        bodyPivot.add(strut);

        const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 18), ornateGoldMat);
        shroud.rotation.x = Math.PI / 2;
        shroud.position.set(Math.cos(a) * 1.66, 0.94, Math.sin(a) * 1.66);
        bodyPivot.add(shroud);

        const rotorGroup = new THREE.Group();
        rotorGroup.rotation.x = Math.PI / 2;
        rotorGroup.position.set(Math.cos(a) * 1.66, 0.94, Math.sin(a) * 1.66);
        const bladeGeo = createLotusPetalGeometry(0.11, 0.34, 0.012);
        for (let b = 0; b < 6; b++) {
          const ba = (b / 6) * Math.PI * 2;
          const blade = new THREE.Mesh(bladeGeo, b % 2 === 0 ? accentMat : goldMat);
          blade.rotation.z = ba;
          rotorGroup.add(blade);
        }
        const rotorHub = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), gemMat);
        rotorGroup.add(rotorHub);
        bodyPivot.add(rotorGroup);
        rotors.push(rotorGroup);
      }

      // Twin sculpted golden swan-head (Hamsa) prow figureheads
      for (const sx of [-0.52, 0.52]) {
        const neckCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, 1.18, 1.06),
          new THREE.Vector3(sx * 1.04, 1.48, 1.34),
          new THREE.Vector3(sx * 1.0, 1.72, 1.24),
        ]);
        bodyPivot.add(new THREE.Mesh(createTaperedTubeGeometry(neckCurve, 9, 0.068, 0.036, 7), goldMat));
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), goldMat);
        head.position.set(sx, 1.74, 1.28);
        bodyPivot.add(head);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 5), accentMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(sx, 1.73, 1.37);
        bodyPivot.add(beak);
      }

      seatHeight = 1.32;
      break;
    }

    case 'seven_horse_chariot': {
      const clothMat = createClothMaterial('#c2410c', '#fde68a');
      const { deck, wheels: cw, pennants: cp } = buildChariotDeck(
        goldMat,
        ornateGoldMat,
        accentMat,
        gemMat,
        clothMat,
        accentColor,
        { singleWheel: true, solar: true }
      );
      deck.position.z = -0.82;
      bodyPivot.add(deck);
      wheels.push(...cw);
      pennants.push(...cp);

      addHarness(bodyPivot, 0.02, 1.56, 0.88, 2.74, goldMat, gemMat);

      // Aruna, dawn charioteer, holding 7 fanned golden reins
      charioteer = buildCharioteer('#ea580c', '#f59e6c', goldMat, accentMat, true);
      charioteer.position.set(0, 0.78, -0.14);
      bodyPivot.add(charioteer);

      // Subtle prismatic dawn tints for the 7 Sapta-Ashva horses
      const dawnTints = [
        '#fef2f2',
        '#fff7ed',
        '#fefce8',
        '#ffffff',
        '#f0fdf4',
        '#eff6ff',
        '#f5f3ff',
      ];
      for (let i = 0; i < 7; i++) {
        const offset = i - 3;
        const hMat = new THREE.MeshStandardMaterial({
          color: dawnTints[i],
          roughness: 0.44,
          metalness: 0.08,
        });
        const horse = buildQuadruped({
          species: 'horse',
          bodyMat: hMat,
          goldMat,
          ornateGoldMat,
          clothMat,
          hornMat: ivoryMat,
          accentMat,
          gemMat,
          hoofMat: ornateGoldMat,
          eyeMat,
          maneMat: goldMat,
          scale: 0.78,
          saddle: false,
          lean: true,
        });
        horse.group.position.set(offset * 0.44, 0, 1.55 - Math.abs(offset) * 0.14);
        horse.group.rotation.y = offset * 0.05;
        bodyPivot.add(horse.group);
        legs.push(...horse.legs);

        const target = new THREE.Vector3(
          horse.group.position.x,
          horse.group.position.y + 1.12,
          horse.group.position.z + 0.68
        );
        addCurvedRein(
          bodyPivot,
          new THREE.Vector3(offset < 0 ? -0.12 : 0.12, 1.22, 0.22),
          target,
          0.22,
          goldMat,
          0.009
        );
      }

      seatHeight = 0.85;
      seatOffsetZ = -0.9;
      break;
    }

    case 'peacock': {
      const plumageTex = getPeacockPlumageTexture();
      plumageTex.repeat.set(2, 2);
      const bodyMat = createIridescentPlumageMaterial('#047857', plumageTex);
      const neckMat = createIridescentPlumageMaterial('#1d4ed8');
      const crimsonCloth = createClothMaterial('#9f1239', '#fde68a');

      // Streamlined teardrop torso
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), bodyMat);
      body.scale.set(0.84, 0.82, 1.36);
      body.position.set(0, 0.96, 0.02);
      body.castShadow = true;
      bodyPivot.add(body);

      // Crimson-gold saddlecloth & jeweled collar
      const drape = new THREE.Mesh(
        new THREE.CylinderGeometry(0.412, 0.428, 0.48, 14, 1, true, -Math.PI * 0.52, Math.PI * 1.04),
        crimsonCloth
      );
      drape.rotation.x = Math.PI / 2;
      drape.rotation.y = Math.PI;
      drape.rotation.z = Math.PI;
      drape.position.set(0, 0.98, -0.02);
      bodyPivot.add(drape);

      // Tapered S-curved iridescent royal-sapphire neck
      const neckCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.06, 0.42),
        new THREE.Vector3(0, 1.36, 0.64),
        new THREE.Vector3(0, 1.66, 0.54),
        new THREE.Vector3(0, 1.84, 0.6),
      ]);
      const neck = new THREE.Mesh(
        createTaperedTubeGeometry(neckCurve, 12, 0.16, 0.088, 10),
        neckMat
      );
      neck.castShadow = true;
      bodyPivot.add(neck);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.024, 6, 14), ornateGoldMat);
      collar.position.set(0, 1.12, 0.48);
      collar.rotation.x = 0.7;
      bodyPivot.add(collar);

      // Sculpted head with white cheek patches, glossy eyes, curved gold beak & 5-plume crest
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), neckMat);
      head.scale.set(0.88, 0.92, 1.12);
      head.position.set(0, 1.86, 0.62);
      bodyPivot.add(head);

      const cheekMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), cheekMat);
        cheek.scale.set(0.45, 0.62, 1.05);
        cheek.position.set(sx * 0.1, 1.85, 0.66);
        bodyPivot.add(cheek);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
        eye.position.set(sx * 0.106, 1.88, 0.68);
        bodyPivot.add(eye);
      }

      const beakCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.86, 0.74),
        new THREE.Vector3(0, 1.85, 0.86),
        new THREE.Vector3(0, 1.8, 0.94),
      ]);
      bodyPivot.add(new THREE.Mesh(createTaperedTubeGeometry(beakCurve, 6, 0.04, 0.008, 6), goldMat));

      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.2;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 5), goldMat);
        stem.position.set(Math.sin(ang) * 0.08, 2.04, 0.56 - Math.abs(i) * 0.015);
        stem.rotation.z = -ang;
        bodyPivot.add(stem);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), i === 0 ? accentMat : gemMat);
        tip.position.set(Math.sin(ang) * 0.11, 2.15, 0.56 - Math.abs(i) * 0.015);
        bodyPivot.add(tip);
      }

      // Layered feathered wings
      for (const sx of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(sx * 0.36, 1.06, 0.12);
        wp.add(buildFeatheredWing(sx, 1.08, 0.64, bodyMat, neckMat, goldMat));
        wp.userData = { baseRotZ: sx * 0.18 };
        wp.rotation.z = sx * 0.18;
        bodyPivot.add(wp);
        wings.push(wp);
      }

      // Double-tiered arched peacock tailFan using alpha-cutout ocellus feather texture
      const featherTex = createPeacockFeatherTexture(maxAnisotropy);
      const fanMat = new THREE.MeshPhysicalMaterial({
        map: featherTex,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.34,
        metalness: 0.26,
        iridescence: 0.72,
        iridescenceIOR: 1.38,
      });
      const fanGroup = new THREE.Group();
      fanGroup.position.set(0, 1.08, -0.52);

      const outerPlumeGeo = new THREE.PlaneGeometry(0.46, 1.56);
      outerPlumeGeo.translate(0, 0.78, 0);
      for (let i = -5; i <= 5; i++) {
        const t = i / 5;
        const plume = new THREE.Mesh(outerPlumeGeo, fanMat);
        const scaleLen = 1.08 - Math.abs(t) * 0.26;
        plume.scale.set(1, scaleLen, 1);
        plume.rotation.z = -t * 1.12;
        plume.rotation.x = -0.34 - Math.abs(t) * 0.1;
        plume.position.z = -Math.abs(t) * 0.1;
        fanGroup.add(plume);
      }

      const innerPlumeGeo = new THREE.PlaneGeometry(0.38, 1.08);
      innerPlumeGeo.translate(0, 0.54, 0);
      for (let i = -3; i <= 3; i++) {
        const t = i / 3;
        const plume = new THREE.Mesh(innerPlumeGeo, fanMat);
        plume.rotation.z = -t * 0.88;
        plume.rotation.x = -0.22 - Math.abs(t) * 0.08;
        plume.position.set(0, 0.04, 0.08 - Math.abs(t) * 0.06);
        fanGroup.add(plume);
      }

      bodyPivot.add(fanGroup);
      tailFan = fanGroup;

      // Feathered thighs & 3-toed golden taloned feet grounded at y = 0
      for (const sx of [-0.2, 0.2]) {
        const lp = new THREE.Group();
        lp.position.set(sx, 0.68, -0.02);
        const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bodyMat);
        thigh.scale.set(0.85, 1.25, 0.95);
        thigh.position.y = -0.08;
        lp.add(thigh);
        const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.56, 8), goldMat);
        tarsus.position.y = -0.38;
        lp.add(tarsus);
        for (const ta of [-0.48, 0, 0.48]) {
          const toe = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 5), goldMat);
          toe.rotation.x = Math.PI / 2;
          toe.rotation.z = ta;
          toe.position.set(Math.sin(ta) * 0.06, -0.66, Math.cos(ta) * 0.07);
          lp.add(toe);
        }
        const spur = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.11, 5), goldMat);
        spur.rotation.x = -Math.PI / 2;
        spur.position.set(0, -0.66, -0.05);
        lp.add(spur);
        bodyPivot.add(lp);
        legs.push(lp);
      }

      seatHeight = 1.24;
      break;
    }

    case 'airavata_and_chariot': {
      // Hero mount featured prominently on the title screen showcase
      const whiteHide = new THREE.MeshPhysicalMaterial({
        color: '#f8f6f0',
        roughness: 0.56,
        metalness: 0.04,
        sheen: 0.32,
        sheenColor: new THREE.Color('#ffffff'),
        bumpMap: getHideBumpTexture(),
        bumpScale: 0.02,
      });
      const blushMat = new THREE.MeshStandardMaterial({
        color: '#f5d0c5',
        roughness: 0.72,
        metalness: 0.02,
      });
      const crimsonSilk = createClothMaterial('#9f1239', '#fbbf24');
      const sapphireSilk = createClothMaterial('#1e3a8a', '#fde68a');
      const sapphireGem = createGemMaterial('#38bdf8', 0.95);

      // Broad high-shouldered contoured elephant torso
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 16), whiteHide);
      shoulder.scale.set(0.96, 0.94, 0.98);
      shoulder.position.set(0, 1.38, 0.34);
      shoulder.castShadow = true;
      bodyPivot.add(shoulder);

      const midBody = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 16), whiteHide);
      midBody.scale.set(0.94, 0.88, 1.12);
      midBody.position.set(0, 1.32, -0.08);
      midBody.castShadow = true;
      bodyPivot.add(midBody);

      const hind = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 14), whiteHide);
      hind.scale.set(0.9, 0.88, 0.94);
      hind.position.set(0, 1.24, -0.58);
      hind.castShadow = true;
      bodyPivot.add(hind);

      // Royal crimson-gold brocade Jhul caparison draped gracefully over back
      const jhul = new THREE.Mesh(
        new THREE.CylinderGeometry(0.82, 0.86, 1.14, 20, 1, true, -Math.PI * 0.62, Math.PI * 1.24),
        crimsonSilk
      );
      jhul.rotation.x = Math.PI / 2;
      jhul.rotation.y = Math.PI;
      jhul.rotation.z = Math.PI;
      jhul.position.set(0, 1.38, -0.06);
      jhul.scale.set(0.96, 1, 0.92);
      bodyPivot.add(jhul);

      // Hanging golden temple bells along both Jhul hems
      for (const sx of [-1, 1]) {
        for (const bz of [-0.42, -0.06, 0.3]) {
          addTempleBell(bodyPivot, sx * 0.78, 1.0, bz, 0.082, goldMat, sapphireGem, bells);
        }
      }

      // Sculpted golden filigree Howdah throne-platform
      const howdahBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.12), ornateGoldMat);
      howdahBase.position.set(0, 1.98, -0.06);
      howdahBase.castShadow = true;
      bodyPivot.add(howdahBase);

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.92), sapphireSilk);
      cushion.position.set(0, 2.09, -0.06);
      bodyPivot.add(cushion);

      // Open side balustrades & 4 corner kalasha finials (rear kept low for clean sightline)
      for (const sx of [-0.52, 0.52]) {
        const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.04), ornateGoldMat);
        sideRail.position.set(sx, 2.16, -0.06);
        bodyPivot.add(sideRail);
        for (const sz of [-0.52, 0.42]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.38, 8), goldMat);
          post.position.set(sx, 2.24, sz);
          bodyPivot.add(post);
          const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), sapphireGem);
          finial.position.set(sx, 2.48, sz);
          bodyPivot.add(finial);
        }
      }
      const frontRail = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.08), ornateGoldMat);
      frontRail.position.set(0, 2.16, 0.44);
      bodyPivot.add(frontRail);

      // Golden girth & breast chains
      const girthChain = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.036, 7, 22), goldMat);
      girthChain.scale.set(0.96, 0.92, 1);
      girthChain.position.set(0, 1.32, -0.06);
      bodyPivot.add(girthChain);

      const breastCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.74, 1.48, 0.36),
        new THREE.Vector3(-0.48, 1.18, 0.96),
        new THREE.Vector3(0, 1.06, 1.18),
        new THREE.Vector3(0.48, 1.18, 0.96),
        new THREE.Vector3(0.74, 1.48, 0.36),
      ]);
      bodyPivot.add(new THREE.Mesh(createTaperedTubeGeometry(breastCurve, 14, 0.034, 0.034, 6), goldMat));

      // Noble sculpted elephant head with twin-domed Asian crown
      const head = new THREE.Group();
      head.position.set(0, 1.62, 0.98);
      bodyPivot.add(head);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 14), whiteHide);
      skull.scale.set(0.94, 1.02, 0.96);
      skull.castShadow = true;
      head.add(skull);

      for (const sx of [-1, 1]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), whiteHide);
        dome.position.set(sx * 0.2, 0.36, -0.02);
        head.add(dome);
      }

      // Ornate Kerala-style Nettipattam golden forehead caparison
      const nettiShape = new THREE.Shape();
      nettiShape.moveTo(0, 0.42);
      nettiShape.quadraticCurveTo(0.4, 0.36, 0.34, -0.02);
      nettiShape.quadraticCurveTo(0.18, -0.44, 0, -0.62);
      nettiShape.quadraticCurveTo(-0.18, -0.44, -0.34, -0.02);
      nettiShape.quadraticCurveTo(-0.4, 0.36, 0, 0.42);
      const nettiGeo = new THREE.ExtrudeGeometry(nettiShape, {
        depth: 0.03,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      const netti = new THREE.Mesh(nettiGeo, ornateGoldMat);
      netti.position.set(0, 0.12, 0.55);
      netti.rotation.x = -0.16;
      head.add(netti);

      // Nettipattam boss studs & central sapphire medallion
      const centerJewel = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), sapphireGem);
      centerJewel.scale.set(1, 1.2, 0.52);
      centerJewel.position.set(0, 0.22, 0.585);
      head.add(centerJewel);
      for (const [bx, by] of [
        [-0.2, 0.28],
        [0.2, 0.28],
        [-0.18, 0.06],
        [0.18, 0.06],
        [0, -0.14],
        [0, -0.34],
      ]) {
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), goldMat);
        boss.position.set(bx, by, 0.575 - by * 0.14);
        head.add(boss);
      }

      // Miniature tiered royal crown tiara
      const tiaraBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.12, 12), ornateGoldMat);
      tiaraBase.position.set(0, 0.58, 0.08);
      head.add(tiaraBase);
      const tiaraSpire = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 10), goldMat);
      tiaraSpire.position.set(0, 0.8, 0.08);
      head.add(tiaraSpire);
      const tiaraGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), sapphireGem);
      tiaraGem.position.set(0, 1.0, 0.08);
      head.add(tiaraGem);

      // Gentle dark glossy eyes with eyelids
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
        eye.position.set(sx * 0.42, 0.06, 0.3);
        head.add(eye);
        const brow = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.015, 5, 10, Math.PI), whiteHide);
        brow.position.set(sx * 0.42, 0.08, 0.3);
        brow.rotation.y = sx * 0.8;
        head.add(brow);
      }

      // Four iconic gracefully tapered curved ivory tusks with gold Kappu sheath rings
      for (const sx of [-1, 1]) {
        const tuskConfigs: [number, number, number][] = [
          [-0.24, 0.24, 0.068],
          [-0.08, 0.38, 0.056],
        ];
        for (const [ty, spread, r0] of tuskConfigs) {
          const tCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * spread, ty, 0.32),
            new THREE.Vector3(sx * (spread + 0.14), ty - 0.1, 0.78),
            new THREE.Vector3(sx * (spread + 0.1), ty + 0.08, 1.18),
            new THREE.Vector3(sx * (spread + 0.02), ty + 0.34, 1.38),
          ]);
          const tusk = new THREE.Mesh(
            createTaperedTubeGeometry(tCurve, 14, r0, 0.008, 9, { taperCurve: 0.9 }),
            ivoryMat
          );
          tusk.castShadow = true;
          head.add(tusk);

          // Gold Kappu rings along each tusk
          for (const rt of [0.22, 0.56]) {
            const rp = tCurve.getPointAt(rt);
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(THREE.MathUtils.lerp(r0, 0.01, rt) * 1.08, 0.015, 6, 10),
              goldMat
            );
            ring.position.copy(rp);
            ring.rotation.x = rt * 0.6;
            head.add(ring);
          }
        }
      }

      // Smoothly tapered wrinkled articulated trunk
      const trunkPivot = new THREE.Group();
      trunkPivot.position.set(0, -0.22, 0.44);
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.08, 0),
        new THREE.Vector3(0, -0.4, 0.2),
        new THREE.Vector3(0, -0.82, 0.08),
        new THREE.Vector3(0, -1.0, 0.24),
        new THREE.Vector3(0, -0.92, 0.36),
      ]);
      const trunkMesh = new THREE.Mesh(
        createTaperedTubeGeometry(trunkCurve, 18, 0.19, 0.068, 11, {
          ridgeAmp: 0.011,
          ridgeFreq: 16,
          taperCurve: 0.92,
        }),
        whiteHide
      );
      trunkMesh.castShadow = true;
      trunkPivot.add(trunkMesh);
      const trunkBand = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 12), ornateGoldMat);
      trunkBand.position.set(0, -0.68, 0.12);
      trunkBand.rotation.x = Math.PI / 2 - 0.3;
      trunkPivot.add(trunkBand);
      head.add(trunkPivot);
      trunk = trunkPivot;

      // Scalloped lotus ears with warm rose-blush inner ear & gold tassel
      const earShape = new THREE.Shape();
      earShape.moveTo(0, 0.3);
      earShape.bezierCurveTo(0.46, 0.46, 0.68, 0.18, 0.56, -0.14);
      earShape.quadraticCurveTo(0.46, -0.34, 0.26, -0.44);
      earShape.quadraticCurveTo(0.1, -0.46, 0, -0.28);
      earShape.closePath();
      const earGeo = new THREE.ExtrudeGeometry(earShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.024,
        bevelSegments: 2,
        curveSegments: 10,
      });
      const innerEarGeo = new THREE.ShapeGeometry(earShape, 8);
      for (const sx of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(sx * 0.46, 0.06, -0.06);
        const earMesh = new THREE.Mesh(earGeo, whiteHide);
        earMesh.scale.x = sx;
        earMesh.castShadow = true;
        earPivot.add(earMesh);

        const inner = new THREE.Mesh(innerEarGeo, blushMat);
        inner.scale.set(sx * 0.72, 0.72, 1);
        inner.position.set(sx * 0.06, -0.02, 0.078);
        earPivot.add(inner);

        const earRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 10), goldMat);
        earRing.position.set(sx * 0.26, -0.42, 0.02);
        earPivot.add(earRing);

        earPivot.userData = { isEar: true, baseRotY: -sx * 0.28 };
        earPivot.rotation.y = -sx * 0.28;
        head.add(earPivot);
        wings.push(earPivot);
      }

      // 4 majestic columnar legs with ivory toenails & jeweled gold anklets grounded at y = 0
      for (const [lx, lz] of [
        [-0.46, 0.5],
        [0.46, 0.5],
        [-0.46, -0.58],
        [0.46, -0.58],
      ]) {
        const lp = new THREE.Group();
        lp.position.set(lx, 0.9, lz);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.195, 0.48, 12), whiteHide);
        upper.position.y = -0.24;
        upper.castShadow = true;
        lp.add(upper);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), whiteHide);
        knee.position.y = -0.46;
        lp.add(knee);
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.215, 0.44, 12), whiteHide);
        lower.position.y = -0.68;
        lower.castShadow = true;
        lp.add(lower);
        const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.036, 7, 14), ornateGoldMat);
        anklet.rotation.x = Math.PI / 2;
        anklet.position.y = -0.76;
        lp.add(anklet);
        for (let n = -1.5; n <= 1.5; n += 1) {
          const na = n * 0.34;
          const nail = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), ivoryMat);
          nail.scale.set(1, 0.72, 0.68);
          nail.position.set(Math.sin(na) * 0.21, -0.87, Math.cos(na) * 0.21);
          lp.add(nail);
        }
        bodyPivot.add(lp);
        legs.push(lp);
      }

      // Tufted elephant tail
      const eTailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.18, -1.24),
        new THREE.Vector3(0, 0.84, -1.36),
        new THREE.Vector3(0, 0.48, -1.32),
      ]);
      bodyPivot.add(new THREE.Mesh(createTaperedTubeGeometry(eTailCurve, 8, 0.048, 0.02, 6), whiteHide));
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.2, 6), goldMat);
      tuft.rotation.x = Math.PI;
      tuft.position.set(0, 0.4, -1.31);
      bodyPivot.add(tuft);

      // Escort Uchchaihshravas chariot & Matali (kept at exact escort offset x = 2.45, scale = 0.78)
      const { deck, wheels: cw, pennants: cp } = buildChariotDeck(
        goldMat,
        ornateGoldMat,
        accentMat,
        sapphireGem,
        sapphireSilk,
        accentColor
      );
      deck.position.set(2.45, 0, -1.25);
      deck.scale.setScalar(0.78);
      bodyPivot.add(deck);
      wheels.push(...cw);
      pennants.push(...cp);

      const escortHarness = new THREE.Group();
      escortHarness.position.x = 2.45;
      addHarness(escortHarness, -0.58, 0.48, 0.78, 0.72, goldMat, sapphireGem);
      bodyPivot.add(escortHarness);

      charioteer = buildCharioteer('#1d4ed8', '#e5a87a', goldMat, accentMat);
      charioteer.position.set(2.45, 0.62, -0.96);
      charioteer.scale.setScalar(0.78);
      bodyPivot.add(charioteer);

      const pearlSteedMat = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.36,
        metalness: 0.06,
        sheen: 0.55,
        sheenColor: new THREE.Color('#e0f2fe'),
        iridescence: 0.28,
      });
      const uchchaihshravas = buildQuadruped({
        species: 'horse',
        bodyMat: pearlSteedMat,
        goldMat,
        ornateGoldMat,
        clothMat: sapphireSilk,
        hornMat: ivoryMat,
        accentMat,
        gemMat: sapphireGem,
        hoofMat: goldMat,
        eyeMat,
        maneMat: goldMat,
        scale: 0.85,
        winged: true,
        saddle: false,
      });
      uchchaihshravas.group.position.set(2.45, 0, 0.4);
      bodyPivot.add(uchchaihshravas.group);
      legs.push(...uchchaihshravas.legs);
      wings.push(...uchchaihshravas.wings);

      addCurvedRein(
        bodyPivot,
        new THREE.Vector3(2.34, 0.96, -0.68),
        uchchaihshravas.bridleAnchorL.clone().add(uchchaihshravas.group.position),
        0.18,
        goldMat
      );
      addCurvedRein(
        bodyPivot,
        new THREE.Vector3(2.56, 0.96, -0.68),
        uchchaihshravas.bridleAnchorR.clone().add(uchchaihshravas.group.position),
        0.18,
        goldMat
      );

      seatHeight = 2.02;
      break;
    }
  }

  enableShadows(bodyPivot, true, true);
  if (tailFan && type === 'peacock') {
    tailFan.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = false;
      }
    });
  }

  // Shared radial contact shadow beneath the vahana
  if (contactShadowTex) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.8),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.42,
      })
    );
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.018;
    root.add(s);
  }

  return {
    root,
    bodyPivot,
    wheels,
    legs,
    wings,
    tailFan,
    trunk,
    rotors,
    charioteer,
    pennants,
    bells,
    seatHeight,
    seatOffsetZ,
  };
}

/**
 * Animates vahana limbs, wings, trunk, pennants, bells, and rotors using frame-rate
 * independent `dt` plus optional roll banking during steerable riding turns.
 */
export function animateVahanaRig(
  rig: VahanaRig,
  time: number,
  speedNorm: number,
  dt = 0.016,
  bankAngle = 0,
  attackPitch = 0
): void {
  const moving = speedNorm > 0.03;
  const rate = 6 + speedNorm * 9;
  const wheelSpin = moving ? (1.4 + speedNorm * 11.8) * dt : 0;
  const attackBoost = Math.min(1, Math.abs(attackPitch) * 3.2);

  for (let i = 0; i < rig.wheels.length; i++) {
    rig.wheels[i].rotation.x += wheelSpin;
  }

  const strideAmp = moving ? 0.14 + speedNorm * 0.52 : 0.022;
  const strideRate = moving ? rate : 2.1;
  for (let i = 0; i < rig.legs.length; i++) {
    // Natural diagonal gait phase (FL=0, FR=PI, RL=0.75*PI, RR=1.75*PI)
    const idx = i % 4;
    const phase = idx === 0 ? 0 : idx === 1 ? Math.PI : idx === 2 ? Math.PI * 0.72 : Math.PI * 1.72;
    const mountOffset = Math.floor(i / 4) * 0.45;
    rig.legs[i].rotation.x = Math.sin(time * strideRate + phase + mountOffset) * strideAmp;
  }

  for (let i = 0; i < rig.wings.length; i++) {
    const w = rig.wings[i];
    const sign = i % 2 === 0 ? 1 : -1;
    if (w.userData?.isEar) {
      const baseY = typeof w.userData.baseRotY === 'number' ? w.userData.baseRotY : 0;
      w.rotation.y =
        baseY + sign * Math.sin(time * (2.2 + speedNorm * 1.8 + attackBoost * 4)) * (0.16 + attackBoost * 0.22);
    } else {
      const baseZ = typeof w.userData?.baseRotZ === 'number' ? w.userData.baseRotZ : 0;
      const amp = (moving ? 0.34 : 0.1) + attackBoost * 0.28;
      w.rotation.z = baseZ + sign * Math.sin(time * (4.2 + speedNorm * 4.5 + attackBoost * 5)) * amp;
    }
  }

  if (rig.tailFan) {
    rig.tailFan.rotation.x = Math.sin(time * (2.8 + attackBoost * 4)) * (moving ? 0.16 : 0.06) - attackBoost * 0.22;
  }

  if (rig.trunk) {
    rig.trunk.rotation.x = Math.sin(time * 2.4) * 0.22 - 0.1 - attackBoost * 0.48;
  }

  const rotorSpin = (4.2 + speedNorm * 9.5 + attackBoost * 10) * dt;
  for (let i = 0; i < rig.rotors.length; i++) {
    rig.rotors[i].rotation.z += rotorSpin;
  }

  if (rig.pennants) {
    for (let i = 0; i < rig.pennants.length; i++) {
      const p = rig.pennants[i];
      p.rotation.y = Math.sin(time * (4.8 + speedNorm * 5.2) + i * 1.4) * (0.14 + speedNorm * 0.16);
      p.rotation.x = Math.cos(time * 3.4 + i) * 0.05;
    }
  }

  if (rig.bells) {
    for (let i = 0; i < rig.bells.length; i++) {
      rig.bells[i].rotation.z = Math.sin(time * (4.5 + speedNorm * 4.0) + i * 1.1) * (0.06 + speedNorm * 0.22 + attackBoost * 0.18);
    }
  }

  // Gentle banking lean during turns & attack rear/lunge pitch
  rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, bankAngle, 9, dt);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, attackPitch, 14, dt);
}
