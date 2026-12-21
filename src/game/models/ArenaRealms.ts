import * as THREE from 'three';
import type { ArenaTheme } from '../../types/game';
import {
  createClothMaterial,
  createEmissiveGlowMaterial,
  createGemMaterial,
  createHornMaterial,
  createSacredWaterMaterial,
} from '../rendering/Materials';
import { getTerrainBumpTexture } from '../rendering/ProceduralTextures';
import {
  buildArchedFootbridge,
  buildBalustradeArc,
  buildColonnadeSpan,
  buildCrenellationArc,
  buildDeepastambhaBrazier,
  buildDharmaDhvajaBanner,
  buildDharmaScaleMonument,
  buildGopuramGatehouse,
  buildGyroWindRing,
  buildHangingLanternPillar,
  buildHornedArch,
  buildKonarkSunWheel,
  buildLightningArc,
  buildMandapaPavilion,
  buildPearlClamShell,
  buildRuinedArchFragment,
  buildSacredLotusPedestal,
  buildSaptaJihvaAltar,
  buildShikharaShrine,
  buildSkyAstrolabe,
  buildSkybridgeViaduct,
  buildSoulWell,
  buildSpikedFenceArc,
  buildStoneStaircase,
  buildTemplePillar,
  buildToranaGateway,
  buildVajraPylon,
  buildVelBannerPylon,
  type PillarVariant,
  type TempleAnimSpec,
  type TempleMaterialSet,
} from './TempleHelpers';
import {
  buildCloudBankRing,
  buildCoralCluster,
  buildCrystalCluster,
  buildFloatingLotusPad,
  buildSacredTree,
  createConchShellGeometry,
  createCragRockGeometry,
  createFloatingIsletGeometry,
  createMoatRingMesh,
  type HorizonTerrainResult,
} from './TerrainHelpers';

export interface RealmBuildContext {
  group: THREE.Group;
  arena: ArenaTheme;
  /** Gameplay combat radius R. All 3D obstacles must sit strictly at r >= R + 0.4. */
  radius: number;
  /** Outer plinth radius (may exceed R for circumscribed polygonal courts). */
  plinthRadius: number;
  mats: TempleMaterialSet;
  terrain: HorizonTerrainResult;
  animated: TempleAnimSpec[];
  updaters: Array<(dt: number, elapsed: number) => void>;
  groundAt: (r: number, a: number, sink?: number) => number;
  placeRadial: (obj: THREE.Object3D, r: number, a: number, y?: number, faceInward?: boolean) => void;
}

const NORTH = -Math.PI / 2;
const CARDINALS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

function addCardinalStairs(ctx: RealmBuildContext, startRadius: number, width = 5.4, depth = 5.4, dropHeight = 1.9): void {
  for (const sa of CARDINALS) {
    const stair = buildStoneStaircase({
      width,
      depth,
      dropHeight,
      steps: 6,
      mats: ctx.mats,
    });
    ctx.placeRadial(stair, startRadius, sa, 0, false);
    ctx.group.add(stair);
  }
}

function addMoatCauseway(
  ctx: RealmBuildContext,
  angles: number[],
  length: number,
  width = 5.8,
  withOuterBraziers = false
): void {
  const { radius: R, mats, group, placeRadial, animated } = ctx;
  for (let i = 0; i < angles.length; i++) {
    const sa = angles[i];
    const bridge = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.72, length), mats.stone);
    deck.position.set(0, -0.36, length * 0.5);
    deck.receiveShadow = true;
    deck.castShadow = true;
    bridge.add(deck);

    for (const sx of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, length), mats.carvedStone);
      curb.position.set(sx * (width * 0.5 - 0.14), 0.22, length * 0.5);
      curb.castShadow = true;
      bridge.add(curb);
      if (withOuterBraziers) {
        const b = buildDeepastambhaBrazier({ height: 2.8, mats, animated, phase: i * 1.1 + sx });
        b.position.set(sx * (width * 0.5 + 0.55), -0.78, length - 0.4);
        bridge.add(b);
      }
    }
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 3.6, 2.2), mats.darkStone);
    pier.position.set(0, -2.1, length * 0.52);
    bridge.add(pier);

    placeRadial(bridge, R + 0.4, sa, 0, false);
    group.add(bridge);
  }
}

function isCardinalSpan(a: number, nextA: number): boolean {
  const mid = (a + nextA) * 0.5;
  for (const c of CARDINALS) {
    let d = (mid - c) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) < 0.08) return true;
  }
  return false;
}

function addStandardBalustradeRim(
  ctx: RealmBuildContext,
  count: number,
  pillarRadiusDist: number,
  variant: PillarVariant,
  crown: 'kalasha' | 'orb' | 'flame',
  pillarHeight = 5.0,
  cardinalGap = 0.115
): void {
  const { mats, group, placeRadial, animated } = ctx;
  const step = (Math.PI * 2) / count;
  const offset = step * 0.5;
  const footingGeo = new THREE.BoxGeometry(1.72, 1.5, 1.72);

  for (let i = 0; i < count; i++) {
    const a = i * step + offset;
    const pillar = buildTemplePillar({
      height: pillarHeight,
      radius: 0.5,
      variant,
      mats,
      crown,
      animated,
      phase: i * 0.7,
    });
    const footing = new THREE.Mesh(footingGeo, mats.darkStone);
    footing.position.y = -0.74;
    footing.receiveShadow = true;
    pillar.add(footing);
    placeRadial(pillar, pillarRadiusDist, a, -0.06, true);
    group.add(pillar);

    const nextA = a + step;
    const midA = (a + nextA) * 0.5;
    if (isCardinalSpan(a, nextA)) {
      if (midA - cardinalGap > a + 0.06) {
        const arcL = buildBalustradeArc({
          radius: pillarRadiusDist,
          startAngle: a + 0.055,
          endAngle: midA - cardinalGap,
          height: 0.86,
          postCount: 2,
          mats,
        });
        arcL.position.y = -0.06;
        group.add(arcL);
      }
      if (nextA - 0.06 > midA + cardinalGap) {
        const arcR = buildBalustradeArc({
          radius: pillarRadiusDist,
          startAngle: midA + cardinalGap,
          endAngle: nextA - 0.055,
          height: 0.86,
          postCount: 2,
          mats,
        });
        arcR.position.y = -0.06;
        group.add(arcR);
      }
    } else {
      const arc = buildBalustradeArc({
        radius: pillarRadiusDist,
        startAngle: a + 0.055,
        endAngle: nextA - 0.055,
        height: 0.86,
        postCount: count >= 12 ? 4 : 6,
        mats,
      });
      arc.position.y = -0.06;
      group.add(arc);
    }
  }
}

/** 1. Storm Plateau (Marut) — crenellated basalt fortress & crackling lightning-rod obelisks. */
function buildStormPlateauRealm(ctx: RealmBuildContext): void {
  const { radius: R, plinthRadius, mats, group, groundAt, placeRadial, animated, updaters } = ctx;
  const rimR = plinthRadius + 0.85;
  addCardinalStairs(ctx, R + 0.75, 5.4, 5.6, 1.9);

  const count = 8;
  const step = (Math.PI * 2) / count;
  const footingGeo = new THREE.BoxGeometry(1.9, 1.6, 1.9);
  for (let i = 0; i < count; i++) {
    const a = i * step + step * 0.5;
    const pillar = buildTemplePillar({
      height: 5.5,
      radius: 0.56,
      variant: 'octagonal',
      mats,
      crown: 'orb',
      animated,
      phase: i * 0.9,
    });
    const foot = new THREE.Mesh(footingGeo, mats.darkStone);
    foot.position.y = -0.78;
    pillar.add(foot);
    placeRadial(pillar, rimR, a, -0.06, true);
    group.add(pillar);

    const nextA = a + step;
    const midA = (a + nextA) * 0.5;
    if (isCardinalSpan(a, nextA)) {
      const gap = 0.13;
      const cL = buildCrenellationArc({ radius: rimR, startAngle: a + 0.07, endAngle: midA - gap, toothCount: 3, mats });
      const cR = buildCrenellationArc({ radius: rimR, startAngle: midA + gap, endAngle: nextA - 0.07, toothCount: 3, mats });
      cL.position.y = -0.06;
      cR.position.y = -0.06;
      group.add(cL, cR);
    } else {
      const c = buildCrenellationArc({ radius: rimR, startAngle: a + 0.07, endAngle: nextA - 0.07, toothCount: 7, mats });
      c.position.y = -0.06;
      group.add(c);
    }
  }

  // 6 towering staggered lightning-rod obelisks linked by animated crackling conduits
  const obTips: THREE.Vector3[] = [];
  const obAngles = [-Math.PI * 0.72, -Math.PI * 0.28, 0.18, Math.PI * 0.34, Math.PI * 0.66, Math.PI - 0.18];
  const obHeights = [14.8, 15.2, 12.2, 11.4, 11.8, 12.6];
  for (let i = 0; i < obAngles.length; i++) {
    const a = obAngles[i];
    const h = obHeights[i];
    const dist = R + 9.8;
    const gy = groundAt(dist, a, 0.25);
    const ob = buildTemplePillar({
      height: h,
      radius: 0.96,
      variant: 'obelisk',
      mats,
      crown: 'none',
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.095, 7, 22), mats.accent);
    ring.position.y = h - 2.2;
    ring.rotation.x = Math.PI / 2.3;
    ob.add(ring);
    animated.push({ obj: ring, speed: 1.85, kind: 'spinZ', baseY: h - 2.2, phase: i * 1.1 });
    placeRadial(ob, dist, a, gy, true);
    group.add(ob);
    obTips.push(new THREE.Vector3(Math.cos(a) * dist, gy + h - 0.6, Math.sin(a) * dist));
  }

  const arcMat = createEmissiveGlowMaterial('#7dd3fc', 2.4);
  const arcs: Array<{ mesh: THREE.Mesh; phase: number; speed: number }> = [];
  const pairs: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [4, 5],
    [5, 0],
  ];
  for (let i = 0; i < pairs.length; i++) {
    const [ia, ib] = pairs[i];
    const arc = buildLightningArc(obTips[ia], obTips[ib], arcMat, 14, 1.55, 101 + i * 37, 0.14);
    group.add(arc);
    arcs.push({ mesh: arc, phase: i * 1.7, speed: 2.3 + (i % 3) * 0.9 });
  }
  updaters.push((_dt, elapsed) => {
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i];
      const wave = Math.sin(elapsed * a.speed + a.phase) * Math.sin(elapsed * (a.speed * 3.1) + a.phase * 0.5);
      a.mesh.visible = wave > -0.18;
    }
  });

  // Grand north twin-obelisk storm gate
  const northGate = buildToranaGateway({ height: 10.6, span: 8.4, tiers: 2, mats, animated });
  placeRadial(northGate, R + 7.4, NORTH, groundAt(R + 7.4, NORTH, 0.2), true);
  group.add(northGate);
  for (const sx of [-1, 1]) {
    const sa = NORTH + sx * 0.16;
    const sent = buildTemplePillar({ height: 13.6, radius: 0.72, variant: 'obelisk', mats, crown: 'orb', animated, phase: sx });
    placeRadial(sent, R + 8.6, sa, groundAt(R + 8.6, sa, 0.2), true);
    group.add(sent);
  }

  // Weathered outer ruined colonnade arches
  for (const [ra, sc] of [
    [-Math.PI * 0.85, 1.2],
    [-Math.PI * 0.14, 1.15],
    [Math.PI * 0.14, 1.05],
    [Math.PI * 0.86, 1.25],
  ] as const) {
    const ruin = buildRuinedArchFragment(mats, sc);
    placeRadial(ruin, R + 21, ra, groundAt(R + 21, ra, 0.25), true);
    group.add(ruin);
  }
}

/** 2. Dawn Meadow (Ashvins) — lotus reflecting pool, arched footbridges, Sanchi toranas & sacred grove. */
function buildDawnMeadowRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, groundAt, placeRadial, animated } = ctx;
  addStandardBalustradeRim(ctx, 12, R + 1.28, 'lotus', 'kalasha', 4.6, 0.11);

  // Four arched golden-sandstone footbridges spanning the lotus reflecting pool
  for (const sa of CARDINALS) {
    const bridge = buildArchedFootbridge({ width: 5.4, length: 9.0, archHeight: 1.08, mats });
    placeRadial(bridge, R + 0.55, sa, 0.1, false);
    group.add(bridge);

    const arch = buildToranaGateway({
      height: sa === NORTH ? 10.6 : 8.6,
      span: sa === NORTH ? 8.2 : 6.8,
      tiers: sa === NORTH ? 3 : 2,
      mats,
      animated,
      phase: sa,
    });
    placeRadial(arch, R + 10.4, sa, groundAt(R + 10.4, sa, 0.18), true);
    group.add(arch);
  }

  // Floating blooming lotus pads drifting in the sunlit moat
  const padMat = new THREE.MeshStandardMaterial({ color: '#2f6f44', roughness: 0.72, metalness: 0.05 });
  const petalMat = new THREE.MeshStandardMaterial({
    color: '#fbcfe8',
    emissive: '#f472b6',
    emissiveIntensity: 0.22,
    roughness: 0.45,
  });
  const centerMat = createEmissiveGlowMaterial('#fde047', 1.15);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.14;
    let nearBridge = false;
    for (const c of CARDINALS) {
      let d = (a - c) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < 0.14) nearBridge = true;
    }
    if (nearBridge) continue;
    const rad = R + 3.4 + ((i * 37) % 100) / 100 * 3.8;
    const pad = buildFloatingLotusPad(padMat, petalMat, centerMat, 0.85 + (i % 4) * 0.22, i % 3 !== 2);
    pad.position.set(Math.cos(a) * rad, -0.98, Math.sin(a) * rad);
    pad.rotation.y = i * 1.13;
    group.add(pad);
    animated.push({ obj: pad, speed: 0.9 + (i % 3) * 0.25, kind: 'bob', baseY: -0.98, phase: i * 0.8, amp: 0.035 });
  }

  // Eight blooming lotus pedestals around the outer bank
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lotus = buildSacredLotusPedestal({ radius: 1.45, mats, withFlame: i % 2 === 0, animated, phase: i });
    placeRadial(lotus, R + 10.2, a, groundAt(R + 10.2, a, 0.18), true);
    group.add(lotus);
  }

  // Lush ring of stylized cypress & banyan trees framing the meadow
  const barkMat = new THREE.MeshStandardMaterial({ color: '#523a28', roughness: 0.92 });
  const foliageA = new THREE.MeshStandardMaterial({ color: '#3b6434', roughness: 0.84 });
  const foliageB = new THREE.MeshStandardMaterial({ color: '#4d7c3f', roughness: 0.84 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    if (Math.abs(Math.sin(a) - 1) < 0.06 && Math.abs(Math.cos(a)) < 0.22) continue;
    const dist = R + 16.5 + (i % 3) * 7.5;
    const tree = buildSacredTree(
      barkMat,
      i % 2 === 0 ? foliageA : foliageB,
      i % 3 === 0 ? 'banyan' : 'cypress',
      1.18 + (i % 4) * 0.24,
      207 + i * 19
    );
    tree.position.set(Math.cos(a) * dist, groundAt(dist, a, 0.35), Math.sin(a) * dist);
    tree.rotation.y = i * 1.4;
    group.add(tree);
  }
}

/** 3. Wind Spire (Vayu) — open sky-citadel with outward wind fins, gyro rings & floating sky-sanctum. */
function buildWindSpireRealm(ctx: RealmBuildContext): void {
  const { radius: R, arena, mats, group, terrain, placeRadial, animated, updaters } = ctx;
  const bannerCloth = createClothMaterial('#0f766e', '#6ee7b7');

  // 8 sleek outward-jutting brass & stone wind-fin stabilizers (no heavy railing!)
  const finGeo = new THREE.ConeGeometry(0.95, 5.2, 4);
  finGeo.rotateX(Math.PI / 2);
  finGeo.scale(1.0, 0.24, 1.0);
  const footingGeo = new THREE.CylinderGeometry(0.75, 0.42, 3.2, 8);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? mats.gold : mats.carvedStone);
    fin.rotation.order = 'YXZ';
    placeRadial(fin, R + 3.4, a, -0.35, false);
    fin.rotation.x = -0.14;
    group.add(fin);

    const anchor = new THREE.Mesh(footingGeo, mats.darkStone);
    placeRadial(anchor, R + 1.35, a, -1.6, true);
    group.add(anchor);

    if (i % 2 === 0) {
      const mast = buildTemplePillar({
        height: 8.2,
        radius: 0.44,
        variant: 'fluted',
        mats,
        crown: 'orb',
        animated,
        phase: i,
      });
      placeRadial(mast, R + 1.38, a, -0.05, true);
      group.add(mast);
    } else {
      const banner = buildDharmaDhvajaBanner({
        height: 14.5,
        pennantLength: 5.8,
        mats,
        clothMat: bannerCloth,
        animated,
        phase: i * 1.15,
      });
      placeRadial(banner, R + 1.48, a, -0.05, false);
      group.add(banner);
    }
  }

  // 4 counter-rotating gyroscopic wind-prayer rings suspended around the rim
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const gyro = buildGyroWindRing(3.9, mats, animated, i * 1.2);
    gyro.position.set(Math.cos(a) * (R + 10.6), 9.4, Math.sin(a) * (R + 10.6));
    gyro.lookAt(0, 9.4, 0);
    group.add(gyro);
  }

  // North hovering stepping-stone monolith bridge leading to floating sky-sanctum
  for (let i = 0; i < 4; i++) {
    const dist = R + 2.8 + i * 2.9;
    const by = -0.35 + i * 0.48;
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.75 - i * 0.08, 1.1, 0.72, 6), mats.carvedStone);
    slab.position.set(Math.cos(NORTH) * dist, by, Math.sin(NORTH) * dist);
    slab.receiveShadow = true;
    group.add(slab);
    animated.push({ obj: slab, speed: 1.35, kind: 'bob', baseY: by, phase: i * 0.7, amp: 0.22 });
  }
  const northIsletHolder = new THREE.Group();
  northIsletHolder.position.set(0, 1.45, -(R + 17.8));
  const isletMat = new THREE.MeshStandardMaterial({
    color: arena.stoneColor,
    vertexColors: true,
    bumpMap: getTerrainBumpTexture('rock'),
    bumpScale: 0.35,
    roughness: 0.86,
  });
  northIsletHolder.add(new THREE.Mesh(createFloatingIsletGeometry(6.8, 12.2, 319), isletMat));
  const sanctum = buildMandapaPavilion({
    radius: 4.6,
    height: 12.4,
    pillars: 8,
    mats,
    hasInnerGem: true,
    animated,
    phase: 0.4,
  });
  sanctum.position.y = -0.15;
  northIsletHolder.add(sanctum);
  group.add(northIsletHolder);
  animated.push({ obj: northIsletHolder, speed: 0.52, kind: 'bob', baseY: 1.45, phase: 0, amp: 0.45 });

  // Crown 3 drifting islets with miniature mandapa shrines
  for (let i = 0; i < Math.min(3, terrain.floatingIslets.length); i++) {
    const shrine = buildMandapaPavilion({
      radius: 2.8,
      height: 7.4,
      pillars: 6,
      mats,
      hasInnerGem: true,
      animated,
      phase: i * 1.4,
    });
    shrine.position.y = -0.15;
    terrain.floatingIslets[i].obj.add(shrine);
  }

  // Slow-orbiting sea of soft mint-ivory clouds beneath
  const clouds = buildCloudBankRing({
    innerRadius: R + 8,
    outerRadius: 195,
    y: -18,
    ySpread: 6.0,
    count: 92,
    colorHex: '#94c5b8',
    rimHex: '#ecfdf5',
    opacity: 0.72,
    seed: 313,
  });
  group.add(clouds.pivot);
  updaters.push((dt) => {
    clouds.pivot.rotation.y += dt * 0.022;
  });
}

/** 4. Sacred Hearth (Agni) — lava moat, Sapta-Jihva 7-flame crescent altar & volcanic shrines. */
function buildSacredHearthRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, groundAt, placeRadial, animated } = ctx;
  addMoatCauseway(ctx, CARDINALS, 10.6, 5.8, true);

  // Heavy dark volcanic octagonal fire pillars & stout stone parapet blocks
  const count = 8;
  const step = (Math.PI * 2) / count;
  const footingGeo = new THREE.BoxGeometry(1.9, 1.8, 1.9);
  const blockGeo = new THREE.BoxGeometry(1.95, 1.02, 0.92);
  for (let i = 0; i < count; i++) {
    const a = i * step + step * 0.5;
    const pillar = buildTemplePillar({
      height: 5.8,
      radius: 0.56,
      variant: 'octagonal',
      mats,
      crown: 'flame',
      animated,
      phase: i * 0.75,
    });
    const foot = new THREE.Mesh(footingGeo, mats.darkStone);
    foot.position.y = -0.88;
    pillar.add(foot);
    placeRadial(pillar, R + 1.32, a, -0.06, true);
    group.add(pillar);

    const nextA = a + step;
    const midA = (a + nextA) * 0.5;
    if (!isCardinalSpan(a, nextA)) {
      for (let k = 1; k <= 3; k++) {
        const ba = THREE.MathUtils.lerp(a + 0.09, nextA - 0.09, k / 4);
        const blk = new THREE.Mesh(blockGeo, mats.darkStone);
        blk.castShadow = true;
        blk.receiveShadow = true;
        placeRadial(blk, R + 1.32, ba, 0.45, true);
        group.add(blk);
      }
    } else {
      for (const s of [-1, 1]) {
        const ba = midA + s * 0.21;
        const blk = new THREE.Mesh(blockGeo, mats.darkStone);
        blk.scale.x = 0.78;
        placeRadial(blk, R + 1.32, ba, 0.45, true);
        group.add(blk);
      }
    }
  }

  // Grand north 3-tier fiery torana backed by Agni's Sapta-Jihva 7-flame crescent altar
  const northArch = buildToranaGateway({ height: 11.4, span: 9.2, tiers: 3, mats, animated });
  placeRadial(northArch, R + 11.4, NORTH, groundAt(R + 11.4, NORTH, 0.2), true);
  group.add(northArch);

  const altar = buildSaptaJihvaAltar(9.4, mats, animated);
  placeRadial(altar, R + 19.6, NORTH, groundAt(R + 19.6, NORTH, 0.25), true);
  group.add(altar);

  // Twin flanking 6-tier volcanic shikhara shrines
  for (const sx of [-1, 1]) {
    const a = NORTH + sx * 0.44;
    const shrine = buildShikharaShrine({
      baseWidth: 6.2,
      height: 15.2,
      tiers: 6,
      mats,
      animated,
      phase: sx,
    });
    placeRadial(shrine, R + 16.5, a, groundAt(R + 16.5, a, 0.3), true);
    group.add(shrine);
  }

  // 8 outer deepastambha braziers around the caldera bank
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const b = buildDeepastambhaBrazier({ height: 4.4, mats, animated, phase: i * 0.8 });
    placeRadial(b, R + 11.2, a, groundAt(R + 11.2, a, 0.18), true);
    group.add(b);
  }
}

/** 5. Cosmic Ocean (Varuna) — open sea sanctuary, giant Shankha conch monoliths, coral & pearl clams. */
function buildCosmicOceanRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, placeRadial, animated, updaters } = ctx;
  addCardinalStairs(ctx, R + 0.5, 5.4, 5.6, 1.85);

  // Open sea-sanctuary perimeter: 8 lotus pillars without heavy blocking walls
  const footingGeo = new THREE.CylinderGeometry(0.95, 1.15, 2.2, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pillar = buildTemplePillar({
      height: 4.9,
      radius: 0.52,
      variant: 'lotus',
      mats,
      crown: 'orb',
      animated,
      phase: i * 0.85,
    });
    const foot = new THREE.Mesh(footingGeo, mats.darkStone);
    foot.position.y = -1.1;
    pillar.add(foot);
    placeRadial(pillar, R + 1.32, a, -0.06, true);
    group.add(pillar);
  }

  // Translucent shimmering shoreline foam halo around the plinth skirt
  const foam = createSacredWaterMaterial('#0e7490', '#e0f2fe', 0.58);
  group.add(createMoatRingMesh({ innerRadius: R + 2.2, outerRadius: R + 9.2, y: -0.78, material: foam.material, segments: 72 }));
  updaters.push((_dt, elapsed) => foam.updateTime(elapsed));

  // 6 towering spiral Shankha conch shell monoliths
  const conchGeo = createConchShellGeometry(9.6, 2.35);
  const conchMat = new THREE.MeshStandardMaterial({
    color: '#e6f4f7',
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.16,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const conch = new THREE.Mesh(conchGeo, conchMat);
    const sc = 0.88 + (i % 3) * 0.18;
    conch.scale.setScalar(sc);
    conch.castShadow = true;
    placeRadial(conch, R + 12.2, a, -1.25, true);
    group.add(conch);
  }

  // 8 branching turquoise coral clusters
  const coralMat = new THREE.MeshStandardMaterial({
    color: '#0d9488',
    emissive: '#0891b2',
    emissiveIntensity: 0.32,
    bumpMap: getTerrainBumpTexture('rock'),
    bumpScale: 0.14,
    roughness: 0.44,
    metalness: 0.22,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.12;
    const cluster = buildCoralCluster(coralMat, mats.accent, 0.95 + (i % 3) * 0.22, 523 + i * 29);
    placeRadial(cluster, R + 9.2, a, -1.35, true);
    group.add(cluster);
  }

  // 6 open fluted giant clam shells cradling glowing luminous pearls
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.38,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const pearlMat = createEmissiveGlowMaterial('#e0f2fe', 1.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    if (Math.abs(Math.sin(a) - 1) < 0.08) continue;
    const clam = buildPearlClamShell(shellMat, pearlMat, 1.05 + (i % 2) * 0.22);
    placeRadial(clam, R + 6.0, a, -1.05, true);
    group.add(clam);
  }

  // 4 glowing sacred lotus pedestals
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lotus = buildSacredLotusPedestal({ radius: 1.85, mats, withFlame: true, animated, phase: i });
    placeRadial(lotus, R + 5.6, a, -1.0, true);
    group.add(lotus);
  }

  // Monumental north torana crowned by counter-rotating twin-ring tidal halo
  const northGate = buildToranaGateway({ height: 10.2, span: 8.8, tiers: 2, mats, animated });
  placeRadial(northGate, R + 6.8, NORTH, -0.9, true);
  group.add(northGate);

  const haloOuter = new THREE.Group();
  haloOuter.position.set(0, 15.2, -(R + 8.8));
  haloOuter.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.4, 0.36, 9, 44), mats.accent));
  group.add(haloOuter);
  animated.push({ obj: haloOuter, speed: 0.32, kind: 'spinZ', baseY: 15.2, phase: 0 });

  const haloInner = new THREE.Group();
  haloInner.position.set(0, 15.2, -(R + 8.8));
  haloInner.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.32, 0.18, 7, 36), mats.gold));
  group.add(haloInner);
  animated.push({ obj: haloInner, speed: -0.48, kind: 'spinZ', baseY: 15.2, phase: 1.1 });
}

/** 6. Dharma Obsidian (Yama) — 8-sided octagonal court, swaying lantern pillars, spiked fences & horned arches. */
function buildDharmaObsidianRealm(ctx: RealmBuildContext): void {
  const { radius: R, plinthRadius, mats, group, groundAt, placeRadial, animated } = ctx;
  const apothem = R + 0.8;
  addCardinalStairs(ctx, apothem + 0.45, 5.4, 5.4, 1.9);

  // 8 towering hanging-lantern Kaladanda pillars on the 8 octagon vertices
  const count = 8;
  const step = (Math.PI * 2) / count;
  const footingGeo = new THREE.BoxGeometry(2.1, 1.7, 2.1);
  for (let i = 0; i < count; i++) {
    const a = i * step + Math.PI / 8;
    const lp = buildHangingLanternPillar({ height: 7.4, radius: 0.54, mats, animated, phase: i * 0.85 });
    const foot = new THREE.Mesh(footingGeo, mats.darkStone);
    foot.position.y = -0.82;
    lp.add(foot);
    placeRadial(lp, plinthRadius + 0.1, a, -0.05, true);
    group.add(lp);

    // Angular obsidian iron-lance fence along the octagon perimeter (open around cardinal stairs)
    const nextA = a + step;
    const midA = (a + nextA) * 0.5;
    if (isCardinalSpan(a, nextA)) {
      const gap = 0.14;
      const fL = buildSpikedFenceArc({ radius: apothem + 0.75, startAngle: a + 0.06, endAngle: midA - gap, postCount: 4, mats });
      const fR = buildSpikedFenceArc({ radius: apothem + 0.75, startAngle: midA + gap, endAngle: nextA - 0.06, postCount: 4, mats });
      group.add(fL, fR);
    } else {
      const f = buildSpikedFenceArc({ radius: apothem + 0.75, startAngle: a + 0.06, endAngle: nextA - 0.06, postCount: 9, mats });
      group.add(f);
    }
  }

  // Monumental north Dharma justice-scale flanked by twin slender 7-tier dark shikhara spires
  const scaleMon = buildDharmaScaleMonument({ height: 18.8, beamSpan: 16.6, mats, animated });
  placeRadial(scaleMon, apothem + 9.4, NORTH, groundAt(apothem + 9.4, NORTH, 0.2), true);
  group.add(scaleMon);

  for (const sx of [-1, 1]) {
    const a = NORTH + sx * 0.42;
    const spire = buildShikharaShrine({
      baseWidth: 5.5,
      height: 17.5,
      tiers: 7,
      mats,
      animated,
      phase: sx * 1.4,
    });
    const dist = apothem + 15.2;
    placeRadial(spire, dist, a, groundAt(dist, a, 0.3), true);
    group.add(spire);
  }

  // Twin sweeping east & west obsidian buffalo-horn gateways
  const hornMat = createHornMaterial('#1a1622');
  for (const a of [0, Math.PI]) {
    const arch = buildHornedArch({ span: 8.6, height: 11.4, mats, hornMat });
    placeRadial(arch, apothem + 7.2, a, groundAt(apothem + 7.2, a, 0.2), true);
    group.add(arch);
  }

  // 4 recessed glowing amethyst soul wells with hovering spirit wisps
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dist = apothem + 10.6;
    const well = buildSoulWell(2.45, mats, animated, i * 1.3);
    placeRadial(well, dist, a, groundAt(dist, a, 0.16), true);
    group.add(well);
  }
}

/** 7. Alakapuri Gold (Kubera) — emerald moat, 3-tower Nava-Nidhi palace, mandapas & emerald crystals. */
function buildAlakapuriGoldRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, groundAt, placeRadial, animated } = ctx;
  addStandardBalustradeRim(ctx, 12, R + 1.3, 'lotus', 'kalasha', 5.4, 0.11);

  // 4 ornate arched footbridges spanning the emerald-jade palace moat
  for (const sa of CARDINALS) {
    const bridge = buildArchedFootbridge({ width: 5.8, length: 9.0, archHeight: 1.12, mats });
    placeRadial(bridge, R + 0.55, sa, 0.1, false);
    group.add(bridge);
  }

  // Grand north Nava-Nidhi 3-tower shikhara palace complex
  const centerShrine = buildShikharaShrine({
    baseWidth: 7.4,
    height: 19.6,
    tiers: 7,
    mats,
    animated,
  });
  placeRadial(centerShrine, R + 13.8, NORTH, groundAt(R + 13.8, NORTH, 0.25), true);
  group.add(centerShrine);

  for (const sx of [-1, 1]) {
    const fa = NORTH + sx * 0.23;
    const flank = buildShikharaShrine({
      baseWidth: 5.2,
      height: 13.8,
      tiers: 5,
      mats,
      animated,
      phase: sx * 1.2,
    });
    placeRadial(flank, R + 14.4, fa, groundAt(R + 14.4, fa, 0.25), true);
    group.add(flank);
  }

  // 4 open pillared golden mandapa pavilions housing rotating emerald gems
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dist = R + 14.8;
    const pav = buildMandapaPavilion({
      radius: 4.5,
      height: 12.6,
      pillars: 6,
      mats,
      hasInnerGem: true,
      animated,
      phase: i * 1.2,
    });
    placeRadial(pav, dist, a, groundAt(dist, a, 0.3), true);
    group.add(pav);
  }

  // 6 lotus pedestals overflowing with faceted emerald crystal clusters
  const emeraldMat = createGemMaterial('#10b981');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    const ped = buildSacredLotusPedestal({ radius: 1.65, mats });
    const crystals = buildCrystalCluster(emeraldMat, mats.gold, 0.92, 739 + i * 31);
    crystals.position.y = 1.75;
    ped.add(crystals);
    placeRadial(ped, R + 10.6, a, groundAt(R + 10.6, a, 0.2), true);
    group.add(ped);
  }

  // Majestic Himalayan cypress accents
  const barkMat = new THREE.MeshStandardMaterial({ color: '#453022', roughness: 0.92 });
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#214e3a', roughness: 0.85 });
  for (const a of [-Math.PI * 0.64, -Math.PI * 0.36, 0.22, Math.PI * 0.36, Math.PI * 0.64, Math.PI - 0.22]) {
    const dist = R + 21.5;
    const tree = buildSacredTree(barkMat, cedarMat, 'cypress', 1.35, Math.round(Math.abs(a) * 100));
    tree.position.set(Math.cos(a) * dist, groundAt(dist, a, 0.35), Math.sin(a) * dist);
    group.add(tree);
  }
}

/** 8. Solar Skybridge (Surya) — 12-hour sundial obelisks, dramatic skybridge viaducts & Konark wheel. */
function buildSolarSkybridgeRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, groundAt, placeRadial, animated, updaters } = ctx;

  // Flush 3D golden radial sundial compass inlay spokes inside the combat circle (y = 0.015)
  const spokeLen = R - 8.2;
  const spokeGeo = new THREE.PlaneGeometry(0.22, spokeLen);
  spokeGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, i % 3 === 0 ? mats.gold : mats.accent);
    const midR = 6.5 + spokeLen * 0.5;
    spoke.position.set(Math.cos(a) * midR, 0.015, Math.sin(a) * midR);
    spoke.rotation.y = -a + Math.PI / 2;
    group.add(spoke);
  }
  const innerSunRing = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.75, 48), mats.gold);
  innerSunRing.rotation.x = -Math.PI / 2;
  innerSunRing.position.y = 0.016;
  group.add(innerSunRing);

  // 12 graduated gilded obelisk-gnomon sundial pillars
  const count = 12;
  const step = (Math.PI * 2) / count;
  const footingGeo = new THREE.BoxGeometry(1.75, 2.2, 1.75);
  for (let i = 0; i < count; i++) {
    const a = i * step + step * 0.5;
    const isNS = Math.abs(Math.sin(a)) > 0.85;
    const isEW = Math.abs(Math.cos(a)) > 0.85;
    const h = isNS ? 9.2 : isEW ? 7.0 : 4.8;
    const ob = buildTemplePillar({
      height: h,
      radius: isNS ? 0.56 : 0.44,
      variant: 'obelisk',
      mats,
      crown: isNS ? 'flame' : 'none',
      animated,
      phase: i * 0.55,
    });
    const foot = new THREE.Mesh(footingGeo, mats.darkStone);
    foot.position.y = -1.1;
    ob.add(foot);
    placeRadial(ob, R + 1.32, a, -0.06, true);
    group.add(ob);

    const nextA = a + step;
    if (!isCardinalSpan(a, nextA)) {
      const rail = buildBalustradeArc({
        radius: R + 1.32,
        startAngle: a + 0.055,
        endAngle: nextA - 0.055,
        height: 0.82,
        postCount: 3,
        mats,
      });
      rail.position.y = -0.06;
      group.add(rail);
    }
  }

  // Dramatic long North & South arched skybridge viaducts plunging into golden clouds
  for (const sa of [NORTH, Math.PI / 2]) {
    const viaduct = buildSkybridgeViaduct({ width: 7.6, length: 64, spanCount: 5, dropDepth: 36, mats });
    placeRadial(viaduct, R + 0.5, sa, 0, false);
    group.add(viaduct);
  }

  // Monumental carved 12-spoke Konark sun-chariot wheel aligned dead-center with the blazing sky sun
  const wheel = buildKonarkSunWheel({ radius: 12.6, mats, animated });
  placeRadial(wheel, R + 9.2, NORTH, -0.1, true);
  group.add(wheel);

  // Twin ornate 3-tier east & west torana gateways
  for (const a of [0, Math.PI]) {
    const arch = buildToranaGateway({ height: 9.8, span: 7.6, tiers: 3, mats, animated, phase: a });
    placeRadial(arch, R + 6.4, a, groundAt(R + 6.4, a, 0.2), true);
    group.add(arch);
  }

  // 4 crimson-gold solar silk banners & 7 blazing solar braziers (echoing Surya's 7 steeds)
  const solarCloth = createClothMaterial('#991b1b', '#fde047');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const banner = buildDharmaDhvajaBanner({
      height: 12.2,
      pennantLength: 4.6,
      mats,
      clothMat: solarCloth,
      animated,
      phase: i,
    });
    placeRadial(banner, R + 4.8, a, groundAt(R + 4.8, a, 0.2), false);
    group.add(banner);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.25;
    if (Math.abs(Math.sin(a) - 1) < 0.06 || Math.abs(Math.sin(a) + 1) < 0.06) continue;
    const b = buildDeepastambhaBrazier({ height: 3.9, mats, animated, phase: i * 0.65 });
    placeRadial(b, R + 7.2, a, groundAt(R + 7.2, a, 0.2), true);
    group.add(b);
  }

  // Glowing golden cloud sea drifting beneath
  const clouds = buildCloudBankRing({
    innerRadius: R + 10,
    outerRadius: 205,
    y: -19,
    ySpread: 5.5,
    count: 96,
    colorHex: '#d97706',
    rimHex: '#fef3c7',
    opacity: 0.72,
    seed: 853,
  });
  group.add(clouds.pivot);
  updaters.push((dt) => {
    clouds.pivot.rotation.y += dt * 0.015;
  });
}

/** 9. Krauncha Peak (Kartikeya) — shattered basalt rim, lava chasm, cleft mountain & Vel war lances. */
function buildKraunchaPeakRealm(ctx: RealmBuildContext): void {
  const { radius: R, plinthRadius, arena, mats, group, groundAt, placeRadial, animated } = ctx;
  addMoatCauseway(ctx, [NORTH, Math.PI / 2], 7.8, 5.8, false);

  // Rugged broken crenellated rim with alternating intact & dramatically tilted shattered pillars
  const rimR = plinthRadius + 0.8;
  const count = 8;
  const step = (Math.PI * 2) / count;
  const footingGeo = new THREE.BoxGeometry(1.9, 1.8, 1.9);
  for (let i = 0; i < count; i++) {
    const a = i * step + step * 0.5;
    if (i % 2 === 0) {
      const pillar = buildTemplePillar({
        height: 5.8,
        radius: 0.56,
        variant: 'octagonal',
        mats,
        crown: 'flame',
        animated,
        phase: i,
      });
      const foot = new THREE.Mesh(footingGeo, mats.darkStone);
      foot.position.y = -0.88;
      pillar.add(foot);
      placeRadial(pillar, rimR, a, -0.06, true);
      group.add(pillar);
    } else {
      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.62, 2.4 + (i % 3) * 0.7, 7),
        mats.darkStone
      );
      stump.castShadow = true;
      stump.rotation.order = 'YXZ';
      placeRadial(stump, rimR, a, 1.15, true);
      stump.rotation.z = i % 4 === 1 ? 0.22 : -0.19;
      group.add(stump);
    }

    const nextA = a + step;
    const isNS = Math.abs(Math.sin((a + nextA) * 0.5)) > 0.92;
    if (!isNS) {
      const c = buildCrenellationArc({
        radius: rimR,
        startAngle: a + 0.07,
        endAngle: nextA - 0.07,
        toothCount: 7,
        broken: true,
        mats,
      });
      c.position.y = -0.06;
      group.add(c);
    }
  }

  // Iconic north Cleft Krauncha Mountain split by a blazing Vel fissure + hovering shards
  const cleftMat = new THREE.MeshStandardMaterial({
    color: arena.stoneColor,
    vertexColors: true,
    bumpMap: getTerrainBumpTexture('volcanic'),
    bumpScale: 0.55,
    roughness: 0.88,
    metalness: 0.14,
  });
  const cleft = new THREE.Group();
  for (const sx of [-1, 1]) {
    const halfGeo = createCragRockGeometry({
      radius: 9.2,
      height: 29,
      flatTop: 0.04,
      strata: 0.52,
      jaggedness: 0.68,
      widthSegs: 16,
      heightSegs: 14,
      seed: sx > 0 ? 911 : 947,
    });
    const half = new THREE.Mesh(halfGeo, cleftMat);
    half.position.set(sx * 6.2, -0.8, 0);
    half.rotation.z = -sx * 0.25;
    half.castShadow = true;
    cleft.add(half);
  }
  const fissureMat = createEmissiveGlowMaterial('#f43f5e', 2.25);
  const fissure = new THREE.Mesh(new THREE.ConeGeometry(2.6, 28, 6), fissureMat);
  fissure.scale.set(0.65, 1.0, 0.45);
  fissure.position.set(0, 14.2, 0.9);
  cleft.add(fissure);
  const fissureCore = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.4, 24, 8), createEmissiveGlowMaterial('#fecdd3', 2.4));
  fissureCore.position.set(0, 12.2, 1.15);
  cleft.add(fissureCore);

  // 8 levitating slowly rotating shattered rock shards around the cleft
  const shardGeo = new THREE.DodecahedronGeometry(1.15, 0);
  for (let i = 0; i < 8; i++) {
    const shard = new THREE.Mesh(shardGeo, mats.darkStone);
    const sx = (i % 2 === 0 ? -1 : 1) * (1.8 + (i % 4) * 1.45);
    const sy = 5.5 + i * 2.75;
    const sz = 1.6 + ((i * 19) % 10) / 10 * 2.8;
    shard.position.set(sx, sy, sz);
    shard.scale.set(0.6 + (i % 3) * 0.35, 1.25, 0.55);
    cleft.add(shard);
    animated.push({ obj: shard, speed: 0.7 + (i % 3) * 0.28, kind: 'bob', baseY: sy, phase: i * 0.9, amp: 0.68 });
    animated.push({ obj: shard, speed: 0.45 * (i % 2 === 0 ? 1 : -1), kind: 'spinY', baseY: sy, phase: i });
  }
  placeRadial(cleft, R + 15.2, NORTH, groundAt(R + 15.2, NORTH, 0.25), true);
  group.add(cleft);

  // 4 colossal angled Vel war lances with billowing crimson silk ribbons
  const warCloth = createClothMaterial('#9f1239', '#fda4af');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const vel = buildVelBannerPylon(mats, warCloth, 1.18, animated, i * 1.1);
    placeRadial(vel, R + 10.2, a, groundAt(R + 10.2, a, 0.2), true);
    group.add(vel);
  }

  // Twin flanking 6-tier war shrines, crimson crystal clusters & war braziers
  for (const sx of [-1, 1]) {
    const a = NORTH + sx * 0.48;
    const shrine = buildShikharaShrine({
      baseWidth: 5.8,
      height: 14.6,
      tiers: 6,
      mats,
      animated,
      phase: sx,
    });
    placeRadial(shrine, R + 14.8, a, groundAt(R + 14.8, a, 0.3), true);
    group.add(shrine);
  }
  const rubyMat = createEmissiveGlowMaterial('#e11d48', 1.45);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const cr = buildCrystalCluster(rubyMat, mats.darkStone, 1.05, 967 + i * 23);
    placeRadial(cr, R + 11.4, a, groundAt(R + 11.4, a, 0.2), true);
    group.add(cr);

    const ba = (i / 6) * Math.PI * 2;
    const b = buildDeepastambhaBrazier({ height: 4.1, mats, animated, phase: i });
    placeRadial(b, R + 8.9, ba, groundAt(R + 8.9, ba, 0.2), true);
    group.add(b);
  }
}

/** 10. Swarga Tempest (Indra) — imperial 12-pillar colonnade, Gopuram, Vajra pylons & triple sky astrolabe. */
function buildSwargaTempestRealm(ctx: RealmBuildContext): void {
  const { radius: R, mats, group, terrain, groundAt, placeRadial, animated, updaters } = ctx;
  addCardinalStairs(ctx, R + 0.55, 6.2, 5.8, 2.0);
  addStandardBalustradeRim(ctx, 12, R + 1.32, 'lotus', 'kalasha', 6.6, 0.115);

  // Curved imperial prakara colonnade entablature arcs linking non-cardinal pillar spans
  const count = 12;
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const a = i * step + step * 0.5;
    const nextA = a + step;
    if (!isCardinalSpan(a, nextA)) {
      const span = buildColonnadeSpan({
        radius: R + 1.32,
        startAngle: a,
        endAngle: nextA,
        height: 6.1,
        mats,
      });
      group.add(span);
    }
  }

  // Colossal 4-tier Dravida golden Gopuram gatehouse on north rim
  const gopuram = buildGopuramGatehouse({
    width: 21.0,
    depth: 7.6,
    height: 24.0,
    tiers: 4,
    mats,
    animated,
  });
  placeRadial(gopuram, R + 9.6, NORTH, groundAt(R + 9.6, NORTH, 0.25), true);
  group.add(gopuram);

  // Flanking twin 6-tier royal shikhara towers
  for (const sx of [-1, 1]) {
    const a = NORTH + sx * 0.44;
    const shrine = buildShikharaShrine({
      baseWidth: 6.4,
      height: 16.5,
      tiers: 6,
      mats,
      animated,
      phase: sx,
    });
    placeRadial(shrine, R + 11.8, a, groundAt(R + 11.8, a, 0.25), true);
    group.add(shrine);
  }

  // 4 corner sculpted double-pronged Vajra thunderbolt monuments
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const vajra = buildVajraPylon(mats, 1.05, animated, i * 1.1);
    placeRadial(vajra, R + 8.6, a, groundAt(R + 8.6, a, 0.2), true);
    group.add(vajra);
  }

  // Twin ornate 3-tier east & west entrance toranas
  for (const a of [0, Math.PI]) {
    const gate = buildToranaGateway({ height: 10.2, span: 7.8, tiers: 3, mats, animated, phase: a });
    placeRadial(gate, R + 6.8, a, groundAt(R + 6.8, a, 0.2), true);
    group.add(gate);
  }

  // Crown 3 drifting sky islets with miniature golden mandapa pavilions
  for (let i = 0; i < Math.min(3, terrain.floatingIslets.length); i++) {
    const pav = buildMandapaPavilion({
      radius: 3.1,
      height: 8.4,
      pillars: 6,
      mats,
      hasInnerGem: true,
      animated,
      phase: i * 1.7,
    });
    pav.position.y = -0.15;
    terrain.floatingIslets[i].obj.add(pav);
  }

  // Swirling dark-sapphire & indigo-silver storm cloud bank beneath
  const clouds = buildCloudBankRing({
    innerRadius: R + 12,
    outerRadius: 215,
    y: -17,
    ySpread: 6.5,
    count: 104,
    colorHex: '#1e293b',
    rimHex: '#7dd3fc',
    opacity: 0.78,
    seed: 1087,
  });
  group.add(clouds.pivot);
  updaters.push((dt) => {
    clouds.pivot.rotation.y += dt * 0.028;
  });

  // Overhead triple counter-rotating horizontal gilded celestial astrolabe
  const astrolabe = buildSkyAstrolabe(R * 0.62, mats, animated);
  astrolabe.position.y = 25;
  group.add(astrolabe);
}

/** Dispatches to the bespoke 3D architectural builder for any of the 10 realms. */
export function buildRealmArchitecture(ctx: RealmBuildContext): void {
  switch (ctx.arena.themeKind) {
    case 'storm_plateau':
      buildStormPlateauRealm(ctx);
      break;
    case 'dawn_meadow':
      buildDawnMeadowRealm(ctx);
      break;
    case 'wind_spire':
      buildWindSpireRealm(ctx);
      break;
    case 'sacred_hearth':
      buildSacredHearthRealm(ctx);
      break;
    case 'cosmic_ocean':
      buildCosmicOceanRealm(ctx);
      break;
    case 'dharma_obsidian':
      buildDharmaObsidianRealm(ctx);
      break;
    case 'alakapuri_gold':
      buildAlakapuriGoldRealm(ctx);
      break;
    case 'solar_skybridge':
      buildSolarSkybridgeRealm(ctx);
      break;
    case 'krauncha_peak':
      buildKraunchaPeakRealm(ctx);
      break;
    case 'swarga_tempest':
      buildSwargaTempestRealm(ctx);
      break;
  }
}
