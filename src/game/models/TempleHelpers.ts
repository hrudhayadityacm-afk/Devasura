import * as THREE from 'three';
import type { ArenaTheme } from '../../types/game';
import {
  createBrushedGoldMaterial,
  createEmissiveGlowMaterial,
} from '../rendering/Materials';
import {
  createStoneBlockTexture,
  getCarvedReliefBumpTexture,
  getStoneBumpTexture,
  getStoneRoughnessTexture,
} from '../rendering/ProceduralTextures';
import {
  createLotusPetalGeometry,
  createRibbonGeometry,
  createTaperedTubeGeometry,
  enableShadows,
} from './SculptHelpers';

/**
 * Modular, reusable procedural 3D Vedic/Indian temple architecture builders.
 * Inspired by Sanchi, Konark, Khajuraho, Brihadisvara, and Ellora — pairing
 * stepped adhishthana plinths, carved vedika balustrades, fluted stambha pillars,
 * curved torana gateways, Nagara shikhara shrines, Dravida gopuram gatehouses,
 * open pillared mandapa pavilions, deepastambha braziers, Konark sun wheels,
 * and ceremonial dhvaja banners. Zero external assets; clean subtree disposal.
 */

export interface TempleAnimSpec {
  obj: THREE.Object3D;
  speed: number;
  kind: 'spinY' | 'spinZ' | 'bob' | 'flicker' | 'swayZ';
  baseY: number;
  phase: number;
  amp?: number;
}

export interface TempleMaterialSet {
  stone: THREE.MeshStandardMaterial;
  carvedStone: THREE.MeshStandardMaterial;
  darkStone: THREE.MeshStandardMaterial;
  gold: THREE.Material;
  accent: THREE.Material;
  flame: THREE.Material;
  flameCore: THREE.Material;
}

/**
 * Creates a cohesive PBR temple material set for any `ArenaTheme`, reusing cached
 * linear bump/roughness maps (tagged `shared: true` so `disposeObjectSubtree` keeps them).
 */
export function createTempleMaterialSet(
  arena: ArenaTheme,
  maxAnisotropy: number
): TempleMaterialSet {
  const stoneTex = createStoneBlockTexture(arena.stoneColor, maxAnisotropy);
  const darkHex = `#${new THREE.Color(arena.stoneColor).multiplyScalar(0.68).getHexString()}`;
  const darkTex = createStoneBlockTexture(darkHex, maxAnisotropy);
  const reliefTint = new THREE.Color(arena.stoneColor).lerp(new THREE.Color('#e2d5be'), 0.14);

  const stone = new THREE.MeshStandardMaterial({
    map: stoneTex,
    bumpMap: getStoneBumpTexture(),
    bumpScale: 0.045,
    roughnessMap: getStoneRoughnessTexture(),
    roughness: 1.0,
    metalness: arena.themeKind === 'dharma_obsidian' ? 0.2 : 0.08,
  });

  const carvedStone = new THREE.MeshStandardMaterial({
    color: reliefTint,
    bumpMap: getCarvedReliefBumpTexture(),
    bumpScale: 0.068,
    roughnessMap: getStoneRoughnessTexture(),
    roughness: 0.94,
    metalness: arena.themeKind === 'alakapuri_gold' ? 0.22 : 0.1,
  });

  const darkStone = new THREE.MeshStandardMaterial({
    map: darkTex,
    bumpMap: getStoneBumpTexture(),
    bumpScale: 0.055,
    roughnessMap: getStoneRoughnessTexture(),
    roughness: 1.0,
    metalness: arena.themeKind === 'dharma_obsidian' ? 0.26 : 0.1,
  });

  const gold = createBrushedGoldMaterial(
    arena.themeKind === 'dharma_obsidian'
      ? '#b38228'
      : arena.themeKind === 'cosmic_ocean'
      ? '#d4a64a'
      : '#d99b26'
  );

  const accent = createEmissiveGlowMaterial(arena.accentColor, 1.35);
  const flameHex =
    arena.themeKind === 'dharma_obsidian'
      ? '#c084fc'
      : arena.themeKind === 'krauncha_peak'
      ? '#fb7185'
      : arena.themeKind === 'cosmic_ocean'
      ? '#22d3ee'
      : '#fb923c';
  const flame = createEmissiveGlowMaterial(flameHex, 1.85);
  const flameCore = createEmissiveGlowMaterial('#fef3c7', 2.0);

  return { stone, carvedStone, darkStone, gold, accent, flame, flameCore };
}

/**
 * Classic ribbed *amalaka* lotus-cushion + turned *kalasha* vase + glowing *bindu*
 * bud temple finial. Origin sits at the base (`y = 0`).
 */
export function buildKalashaFinial(
  goldMat: THREE.Material,
  accentMat: THREE.Material,
  scale = 1,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();

  // Ribbed amalaka disc cushion
  const amalaka = new THREE.Mesh(
    new THREE.TorusGeometry(0.42 * scale, 0.16 * scale, 8, 14),
    goldMat
  );
  amalaka.rotation.x = Math.PI / 2;
  amalaka.scale.set(1, 1, 0.72);
  amalaka.position.y = 0.12 * scale;
  g.add(amalaka);

  // Turned kalasha vase profile
  const prof = [
    new THREE.Vector2(0.0, 0.18 * scale),
    new THREE.Vector2(0.32 * scale, 0.22 * scale),
    new THREE.Vector2(0.18 * scale, 0.42 * scale),
    new THREE.Vector2(0.34 * scale, 0.72 * scale),
    new THREE.Vector2(0.28 * scale, 0.94 * scale),
    new THREE.Vector2(0.11 * scale, 1.12 * scale),
    new THREE.Vector2(0.16 * scale, 1.24 * scale),
    new THREE.Vector2(0.05 * scale, 1.48 * scale),
    new THREE.Vector2(0.0, 1.72 * scale),
  ];
  const vase = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), goldMat);
  vase.castShadow = true;
  g.add(vase);

  // Glowing bindu jewel tip
  const bud = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * scale, 0), accentMat);
  bud.scale.set(0.75, 1.45, 0.75);
  bud.position.y = 1.92 * scale;
  g.add(bud);

  if (animated) {
    animated.push({ obj: bud, speed: 1.6, kind: 'spinY', baseY: bud.position.y, phase });
  }
  return g;
}

export interface SteppedPlinthOptions {
  radius: number;
  floorMaterial: THREE.Material;
  mats: TempleMaterialSet;
  segments?: number;
  /** Depth of the stepped foundation skirt reaching down into terrain/moat. */
  skirtDepth?: number;
  /** Optional circular combat-boundary rune ring radius (defaults to radius). */
  runeRadius?: number;
  /** Optional Y rotation applied to the polygonal skirt/curb so flat faces align with cardinals. */
  plinthRotationY?: number;
}

/**
 * Builds a multi-tiered sacred adhishthana platform whose top combat floor sits
 * strictly flush at y = 0 inside radius, with carved kantha frieze band,
 * rounded kumbha torus molding, overhanging kapota cornice lip, and luminous
 * inner boundary ring.
 */
export function buildSteppedPlinth(opts: SteppedPlinthOptions): THREE.Group {
  const {
    radius: R,
    floorMaterial,
    mats,
    segments = 64,
    skirtDepth = 2.6,
    runeRadius = R,
    plinthRotationY = 0,
  } = opts;
  const g = new THREE.Group();

  // Playable sanctuary top disc (top face flush at y = 0)
  const topDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 0.25, 0.36, segments),
    floorMaterial
  );
  topDisc.position.y = -0.18;
  topDisc.rotation.y = plinthRotationY;
  topDisc.receiveShadow = true;
  g.add(topDisc);

  // Sculpted outer adhishthana profile (LatheGeometry, y <= 0.14 outside R)
  const prof = [
    new THREE.Vector2(R + 3.2, -skirtDepth),
    new THREE.Vector2(R + 2.85, -skirtDepth + 0.55), // lowest jagati footing
    new THREE.Vector2(R + 2.1, -skirtDepth * 0.62),
    new THREE.Vector2(R + 2.1, -1.25), // stepped broad terrace
    new THREE.Vector2(R + 1.48, -1.15),
    new THREE.Vector2(R + 1.62, -0.82), // rounded kumbha torus swell
    new THREE.Vector2(R + 1.28, -0.58), // recessed kantha neck
    new THREE.Vector2(R + 1.28, -0.28),
    new THREE.Vector2(R + 1.56, -0.12), // projecting kapota cornice lip
    new THREE.Vector2(R + 0.85, 0.04),
    new THREE.Vector2(R - 0.02, 0.0),
  ];
  const skirtGeo = new THREE.LatheGeometry(prof, segments);
  const uv = skirtGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * Math.round(R * 0.65), uv.getY(i) * 1.4);
  }
  uv.needsUpdate = true;
  const skirt = new THREE.Mesh(skirtGeo, mats.stone);
  skirt.rotation.y = plinthRotationY;
  skirt.receiveShadow = true;
  g.add(skirt);

  // Carved relief frieze collar around the recessed kantha waist
  const friezeGeo = new THREE.CylinderGeometry(R + 1.34, R + 1.34, 0.34, segments, 1, true);
  const fUv = friezeGeo.attributes.uv;
  for (let i = 0; i < fUv.count; i++) {
    fUv.setXY(i, fUv.getX(i) * Math.round(R * 0.9), fUv.getY(i));
  }
  fUv.needsUpdate = true;
  const frieze = new THREE.Mesh(friezeGeo, mats.carvedStone);
  frieze.position.y = -0.44;
  frieze.rotation.y = plinthRotationY;
  frieze.receiveShadow = true;
  g.add(frieze);

  // Low beveled outer curb ring framing the plinth perimeter
  const curb = new THREE.Mesh(new THREE.TorusGeometry(R + 0.36, 0.24, 8, segments), mats.darkStone);
  curb.rotation.order = 'YXZ';
  curb.rotation.y = plinthRotationY;
  curb.rotation.x = Math.PI / 2;
  curb.scale.set(1, 1, 0.62);
  curb.position.y = 0.04;
  curb.receiveShadow = true;
  g.add(curb);

  // Thin metallic brass inlay collar + glowing combat-boundary rune ring
  const brass = new THREE.Mesh(new THREE.RingGeometry(R - 0.14, R + 0.06, segments), mats.gold);
  brass.rotation.order = 'YXZ';
  brass.rotation.y = plinthRotationY;
  brass.rotation.x = -Math.PI / 2;
  brass.position.y = 0.016;
  g.add(brass);

  const runeSegs = Math.abs(runeRadius - R) > 0.05 ? 64 : segments;
  const runeRing = new THREE.Mesh(new THREE.RingGeometry(runeRadius - 0.62, runeRadius - 0.42, runeSegs), mats.accent);
  runeRing.rotation.order = 'YXZ';
  runeRing.rotation.y = runeSegs === segments ? plinthRotationY : 0;
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.018;
  g.add(runeRing);

  return g;
}

export interface StoneStaircaseOptions {
  width?: number;
  depth?: number;
  dropHeight?: number;
  steps?: number;
  mats: TempleMaterialSet;
}

/**
 * Builds a ceremonial temple staircase (*sopana*) descending along local `+Z`
 * from `(0, 0, 0)` down to `(0, -dropHeight, depth)`, flanked by curved
 * *hastihasta* balustrade cheeks. Place outside `arena.radius`.
 */
export function buildStoneStaircase(opts: StoneStaircaseOptions): THREE.Group {
  const { width = 5.4, depth = 5.8, dropHeight = 2.0, steps = 6, mats } = opts;
  const g = new THREE.Group();
  const treadD = depth / steps;
  const riserH = dropHeight / steps;

  for (let i = 0; i < steps; i++) {
    const h = dropHeight - i * riserH;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.6, h + 0.35, treadD + 0.14),
      i % 2 === 0 ? mats.stone : mats.carvedStone
    );
    step.position.set(0, -i * riserH - (h + 0.35) * 0.5, (i + 0.5) * treadD);
    step.receiveShadow = true;
    step.castShadow = true;
    g.add(step);
  }

  // Sculpted curved hastihasta balustrade side-cheeks
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(-0.35, -dropHeight - 0.4);
  cheekShape.lineTo(depth + 0.85, -dropHeight - 0.4);
  cheekShape.lineTo(depth + 0.85, -dropHeight + 0.55);
  cheekShape.bezierCurveTo(
    depth + 0.35,
    -dropHeight + 0.95,
    depth * 0.45,
    -dropHeight * 0.25 + 0.55,
    0.15,
    0.68
  );
  cheekShape.lineTo(-0.35, 0.68);
  cheekShape.closePath();

  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 10,
  });
  cheekGeo.translate(0, 0, -0.23);
  cheekGeo.rotateY(-Math.PI / 2);

  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, mats.carvedStone);
    cheek.position.x = sx * (width * 0.5 - 0.12);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    g.add(cheek);

    // Golden lotus finial orb at the lower newel end
    const newel = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), mats.gold);
    newel.position.set(sx * (width * 0.5 - 0.12), -dropHeight + 0.68, depth + 0.56);
    g.add(newel);
  }

  return g;
}

export type PillarVariant = 'lotus' | 'fluted' | 'octagonal' | 'obelisk';

export interface TemplePillarOptions {
  height?: number;
  radius?: number;
  variant?: PillarVariant;
  mats: TempleMaterialSet;
  /** Optional crowning element. */
  crown?: 'kalasha' | 'orb' | 'flame' | 'none';
  animated?: TempleAnimSpec[];
  phase?: number;
  castShadow?: boolean;
}

/**
 * Builds an articulated temple column (*stambha*) resting at `y = 0` with stepped
 * *pitha* plinth, *kumbha* lotus base, profiled shaft with mid-band collar ring,
 * bracketed *potika* capital, and optional finial/orb/flame crown.
 */
export function buildTemplePillar(opts: TemplePillarOptions): THREE.Group {
  const {
    height = 5.4,
    radius = 0.56,
    variant = 'lotus',
    mats,
    crown = 'orb',
    animated,
    phase = 0,
    castShadow = true,
  } = opts;
  const g = new THREE.Group();

  // Stepped square/octagonal pitha pedestal
  const baseH = Math.min(0.95, height * 0.16);
  const plinth1 = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 3.1, baseH * 0.55, radius * 3.1),
    mats.darkStone
  );
  plinth1.position.y = baseH * 0.275;
  g.add(plinth1);

  const plinth2 = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 2.55, baseH * 0.45, radius * 2.55),
    mats.carvedStone
  );
  plinth2.position.y = baseH * 0.775;
  g.add(plinth2);

  if (variant === 'obelisk') {
    const shaftH = height - baseH;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.34, radius * 1.12, shaftH, 6),
      mats.stone
    );
    shaft.position.y = baseH + shaftH * 0.5;
    g.add(shaft);

    // Three bronze conduit collar bands along the obelisk
    for (const frac of [0.28, 0.58, 0.84]) {
      const rr = THREE.MathUtils.lerp(radius * 1.12, radius * 0.34, frac);
      const band = new THREE.Mesh(new THREE.TorusGeometry(rr * 1.06, radius * 0.1, 6, 12), mats.gold);
      band.rotation.x = Math.PI / 2;
      band.position.y = baseH + shaftH * frac;
      g.add(band);
    }

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.36, Math.max(1.2, height * 0.2), 6),
      mats.gold
    );
    cap.position.y = height + Math.max(1.2, height * 0.2) * 0.5;
    g.add(cap);
  } else {
    // Turned column shaft (kumbha base -> entasis shaft -> necking -> mandi capital)
    const shaftH = height - baseH;
    const prof = [
      new THREE.Vector2(radius * 1.24, 0),
      new THREE.Vector2(radius * 1.32, shaftH * 0.06),
      new THREE.Vector2(radius * 0.96, shaftH * 0.13),
      new THREE.Vector2(radius * 0.98, shaftH * 0.45),
      new THREE.Vector2(radius * 0.82, shaftH * 0.84),
      new THREE.Vector2(radius * 0.72, shaftH * 0.88),
      new THREE.Vector2(radius * 1.16, shaftH * 0.93),
      new THREE.Vector2(radius * 1.28, shaftH * 0.98),
      new THREE.Vector2(0, shaftH),
    ];
    const radialSegs = variant === 'octagonal' ? 8 : variant === 'fluted' ? 16 : 12;
    const shaftGeo = new THREE.LatheGeometry(prof, radialSegs);

    if (variant === 'fluted') {
      const pos = shaftGeo.attributes.position;
      const rows = prof.length;
      for (let j = 0; j <= radialSegs; j++) {
        const ang = (j / radialSegs) * Math.PI * 2;
        const flute = 1 - Math.abs(Math.sin(ang * 4)) * 0.12;
        for (let i = 2; i <= 4; i++) {
          const idx = j * rows + i;
          pos.setX(idx, pos.getX(idx) * flute);
          pos.setZ(idx, pos.getZ(idx) * flute);
        }
      }
      pos.needsUpdate = true;
      shaftGeo.computeVertexNormals();
    }

    const shaft = new THREE.Mesh(shaftGeo, mats.stone);
    shaft.position.y = baseH;
    g.add(shaft);

    // Ornamental golden mid-shaft mala collar ring
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.99, radius * 0.1, 6, 14),
      mats.gold
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = baseH + shaftH * 0.56;
    g.add(collar);

    // Bracketed potika abacus slab at top of capital
    const abacusH = Math.min(0.36, shaftH * 0.08);
    const abacus = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.85, abacusH, radius * 2.85),
      mats.carvedStone
    );
    abacus.position.y = height - abacusH * 0.25;
    g.add(abacus);

    if (variant === 'lotus') {
      const petalGeo = createLotusPetalGeometry(radius * 0.65, radius * 0.92, radius * 0.08);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(petalGeo, mats.gold);
        petal.position.set(
          Math.cos(a) * radius * 0.92,
          baseH + shaftH * 0.87,
          Math.sin(a) * radius * 0.92
        );
        petal.rotation.y = -a + Math.PI / 2;
        petal.rotation.x = 0.58;
        g.add(petal);
      }
    }
  }

  // Optional crowning ornament
  if (crown === 'kalasha') {
    const fin = buildKalashaFinial(mats.gold, mats.accent, radius * 1.15, animated, phase);
    fin.position.y = height + 0.08;
    g.add(fin);
  } else if (crown === 'orb') {
    const cradle = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.92, radius * 0.45, radius * 0.45, 8),
      mats.gold
    );
    cradle.position.y = height + radius * 0.24;
    g.add(cradle);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.68, 0), mats.accent);
    orb.position.y = height + radius * 1.28;
    g.add(orb);
    if (animated) {
      animated.push({ obj: orb, speed: 1.35 + (phase % 3) * 0.25, kind: 'bob', baseY: orb.position.y, phase, amp: 0.16 });
    }
  } else if (crown === 'flame') {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.05, radius * 0.48, radius * 0.42, 10),
      mats.gold
    );
    bowl.position.y = height + radius * 0.22;
    g.add(bowl);
    const flame = buildLayeredFlame(mats.flame, mats.flameCore, radius * 1.1, animated, phase);
    flame.position.y = height + radius * 0.36;
    g.add(flame);
  }

  enableShadows(g, castShadow, true);
  return g;
}

/**
 * Curved perimeter *vedika* stone balustrade segment between `startAngle` and
 * `endAngle` at `radius` (low ~0.95m profile so combat sightlines stay open).
 */
export function buildBalustradeArc(opts: {
  radius: number;
  startAngle: number;
  endAngle: number;
  height?: number;
  postCount?: number;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { radius: R, startAngle, endAngle, height = 0.92, postCount = 5, mats } = opts;
  const g = new THREE.Group();
  const arcLen = endAngle - startAngle;
  if (Math.abs(arcLen) < 0.04) return g;

  const segs = Math.max(8, Math.round(Math.abs(arcLen) * R * 0.6));
  const coping = new THREE.Mesh(new THREE.TorusGeometry(R, 0.18, 7, segs, arcLen), mats.carvedStone);
  coping.rotation.x = Math.PI / 2;
  coping.rotation.z = startAngle;
  coping.scale.set(1, 1, 0.72);
  coping.position.y = height;
  coping.receiveShadow = true;
  coping.castShadow = true;
  g.add(coping);

  const midRail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.075, 5, segs, arcLen), mats.stone);
  midRail.rotation.x = Math.PI / 2;
  midRail.rotation.z = startAngle;
  midRail.position.y = height * 0.52;
  g.add(midRail);

  const baseRail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 5, segs, arcLen), mats.darkStone);
  baseRail.rotation.x = Math.PI / 2;
  baseRail.rotation.z = startAngle;
  baseRail.scale.set(1, 1, 0.55);
  baseRail.position.y = 0.08;
  g.add(baseRail);

  const postGeo = new THREE.BoxGeometry(0.24, height, 0.24);
  for (let i = 0; i < postCount; i++) {
    const t = postCount === 1 ? 0.5 : i / (postCount - 1);
    const a = startAngle + arcLen * t;
    const post = new THREE.Mesh(postGeo, mats.stone);
    post.position.set(Math.cos(a) * R, height * 0.5, Math.sin(a) * R);
    post.rotation.y = -a;
    post.castShadow = true;
    g.add(post);
  }

  return g;
}

/**
 * Multi-layered sculpted flickering flame (outer tapered tongue + bright inner core).
 */
export function buildLayeredFlame(
  outerMat: THREE.Material,
  coreMat: THREE.Material,
  scale = 1,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(createLotusPetalGeometry(0.85 * scale, 2.0 * scale, 0.36 * scale), outerMat);
  outer.scale.set(1, 1, 1.35);
  g.add(outer);

  const outerCross = new THREE.Mesh(createLotusPetalGeometry(0.75 * scale, 1.75 * scale, 0.28 * scale), outerMat);
  outerCross.rotation.y = Math.PI / 2;
  g.add(outerCross);

  const core = new THREE.Mesh(createLotusPetalGeometry(0.42 * scale, 1.18 * scale, 0.18 * scale), coreMat);
  core.position.y = 0.08 * scale;
  g.add(core);

  if (animated) {
    animated.push({ obj: g, speed: 8.8, kind: 'flicker', baseY: g.position.y, phase });
  }
  return g;
}

export interface ToranaGatewayOptions {
  height?: number;
  span?: number;
  tiers?: 2 | 3;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
  phase?: number;
}

/**
 * Builds an ornate Sanchi/Mukteshwara-inspired monumental *torana* ceremonial archway
 * facing local `+Z`: twin sculpted fluted stambha pillars, diagonal bracket corbels,
 * gracefully arched lintel architraves with spiral volute ends, vertical *stambhika*
 * spacer blocks, and a central chakra-lotus crest with `buildKalashaFinial`.
 */
export function buildToranaGateway(opts: ToranaGatewayOptions): THREE.Group {
  const { height = 9.0, span = 7.4, tiers = 2, mats, animated, phase = 0 } = opts;
  const g = new THREE.Group();
  const half = span * 0.5;

  for (const sx of [-1, 1]) {
    const pillar = buildTemplePillar({
      height,
      radius: 0.58,
      variant: 'fluted',
      mats,
      crown: 'none',
      castShadow: true,
    });
    pillar.position.x = sx * half;
    g.add(pillar);

    // Sculpted curved bracket corbel (salabhanjika strut) bracing the lower lintel
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (half + 0.32), height * 0.68, 0),
      new THREE.Vector3(sx * (half + 1.05), height * 0.78, 0),
      new THREE.Vector3(sx * (half + 1.38), height - 0.15, 0),
    ]);
    g.add(new THREE.Mesh(createTaperedTubeGeometry(strutCurve, 8, 0.22, 0.14, 6), mats.gold));

    // Inner lotus hanging bracket under the lower architrave
    const innerStrut = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (half - 0.36), height * 0.8, 0),
      new THREE.Vector3(sx * (half - 0.95), height * 0.9, 0),
      new THREE.Vector3(sx * (half - 1.45), height - 0.05, 0),
    ]);
    g.add(new THREE.Mesh(createTaperedTubeGeometry(innerStrut, 7, 0.18, 0.12, 6), mats.gold));
  }

  // Stacked arched lintel architraves with spiral volute scrolls at both ends
  const spacing = 1.25;
  for (let t = 0; t < tiers; t++) {
    const yBase = height + 0.15 + t * spacing;
    const beamHalf = half + 2.05 - t * 0.38;
    const archRise = 0.52 + t * 0.14;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-beamHalf, yBase - 0.16, 0),
      new THREE.Vector3(-beamHalf * 0.62, yBase + archRise * 0.55, 0),
      new THREE.Vector3(0, yBase + archRise, 0),
      new THREE.Vector3(beamHalf * 0.62, yBase + archRise * 0.55, 0),
      new THREE.Vector3(beamHalf, yBase - 0.16, 0),
    ]);
    const beam = new THREE.Mesh(
      createTaperedTubeGeometry(curve, 18, 0.42, 0.42, 8, { flattenN: 0.72, flattenB: 1.05 }),
      t % 2 === 0 ? mats.carvedStone : mats.gold
    );
    beam.castShadow = true;
    g.add(beam);

    // Upturned spiral volute end-scrolls
    for (const sx of [-1, 1]) {
      const volute = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 6, 12, Math.PI * 1.65), mats.gold);
      volute.position.set(sx * (beamHalf + 0.12), yBase - 0.12, 0);
      volute.rotation.z = sx > 0 ? -0.3 : Math.PI + 0.3;
      g.add(volute);
    }

    // Vertical decorative stambhika spacer posts between tiers
    if (t < tiers - 1) {
      for (const frac of [-0.62, -0.28, 0, 0.28, 0.62]) {
        const px = frac * half * 1.1;
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(frac === 0 ? 0.42 : 0.28, spacing * 0.82, 0.42),
          frac === 0 ? mats.gold : mats.stone
        );
        post.position.set(px, yBase + spacing * 0.55, 0);
        g.add(post);
      }
    }
  }

  // Central Dharma-chakra medallion & flanking kalasha finials crowning top architrave
  const topY = height + 0.15 + (tiers - 1) * spacing + 0.52 + (tiers - 1) * 0.14;
  const chakra = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.11, 8, 18), mats.gold);
  chakra.position.y = topY + 0.92;
  g.add(chakra);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mats.accent);
  core.position.y = topY + 0.92;
  g.add(core);
  if (animated) {
    animated.push({ obj: core, speed: 1.5, kind: 'spinY', baseY: core.position.y, phase });
  }

  for (const sx of [-1, 1]) {
    const fin = buildKalashaFinial(mats.gold, mats.accent, 0.48, animated, phase + sx);
    fin.position.set(sx * half, topY + 0.12, 0);
    g.add(fin);
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds an ornate *deepastambha* fire brazier on a stepped octagonal plinth with
 * a sculpted lotus oil bowl, ember bed, and layered flickering multi-tongue flame.
 */
export function buildDeepastambhaBrazier(opts: {
  height?: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
  phase?: number;
  flameMat?: THREE.Material;
}): THREE.Group {
  const { height = 3.8, mats, animated, phase = 0, flameMat } = opts;
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.38, 0.58, 8), mats.darkStone);
  plinth.position.y = 0.29;
  g.add(plinth);

  const standH = height - 0.58;
  const prof = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.86, 0),
    new THREE.Vector2(0.68, standH * 0.16),
    new THREE.Vector2(0.38, standH * 0.34),
    new THREE.Vector2(0.46, standH * 0.52),
    new THREE.Vector2(0.32, standH * 0.72),
    new THREE.Vector2(0.64, standH * 0.84),
    new THREE.Vector2(1.16, standH),
    new THREE.Vector2(1.04, standH + 0.2),
    new THREE.Vector2(0.76, standH + 0.04),
    new THREE.Vector2(0.0, standH - 0.02),
  ];
  const stand = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), mats.gold);
  stand.position.y = 0.58;
  g.add(stand);

  // Decorative outward lotus petals cupping the bowl rim
  const petalGeo = createLotusPetalGeometry(0.48, 0.64, 0.06);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(petalGeo, mats.carvedStone);
    p.position.set(Math.cos(a) * 0.94, height - 0.08, Math.sin(a) * 0.94);
    p.rotation.y = -a + Math.PI / 2;
    p.rotation.x = 0.68;
    g.add(p);
  }

  // Glowing ember bed + multi-tongue flame
  const outerMat = flameMat ?? mats.flame;
  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 6), outerMat);
  embers.scale.set(1, 0.26, 1);
  embers.position.y = height + 0.06;
  g.add(embers);

  const flame = buildLayeredFlame(outerMat, mats.flameCore, 0.95, animated, phase);
  flame.position.y = height + 0.08;
  g.add(flame);

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a Nagara/Vesara curvilinear *shikhara* temple tower shrine resting at `y = 0`,
 * featuring a stepped *adhishthana* base, recessed glowing *garbhagriha* doorway porch,
 * parabolically tapering tiered *bhumi* spire, miniature corner *urushringa* turrets,
 * and a golden *amalaka* + `buildKalashaFinial`.
 */
export function buildShikharaShrine(opts: {
  baseWidth?: number;
  height?: number;
  tiers?: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
  phase?: number;
}): THREE.Group {
  const { baseWidth = 6.2, height = 14.5, tiers = 6, mats, animated, phase = 0 } = opts;
  const g = new THREE.Group();

  // Stepped cruciform base plinth
  const baseH = height * 0.14;
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(baseWidth * 1.24, baseH * 0.55, baseWidth * 1.24), mats.darkStone);
  p1.position.y = baseH * 0.275;
  g.add(p1);
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(baseWidth * 1.08, baseH * 0.45, baseWidth * 1.08), mats.carvedStone);
  p2.position.y = baseH * 0.775;
  g.add(p2);

  // Sanctum cube (mandovara / garbhagriha) with projecting central ratha offsets
  const cellH = height * 0.24;
  const cellW = baseWidth * 0.86;
  const cell = new THREE.Mesh(new THREE.BoxGeometry(cellW, cellH, cellW), mats.stone);
  cell.position.y = baseH + cellH * 0.5;
  g.add(cell);

  const ratha = new THREE.Mesh(new THREE.BoxGeometry(cellW * 0.56, cellH, cellW * 1.12), mats.carvedStone);
  ratha.position.y = baseH + cellH * 0.5;
  g.add(ratha);
  const rathaCross = new THREE.Mesh(new THREE.BoxGeometry(cellW * 1.12, cellH, cellW * 0.56), mats.carvedStone);
  rathaCross.position.y = baseH + cellH * 0.5;
  g.add(rathaCross);

  // Front glowing recessed garbhagriha doorway facing +Z
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(cellW * 0.36, cellH * 0.68, 0.35), mats.gold);
  doorFrame.position.set(0, baseH + cellH * 0.34, cellW * 0.56 + 0.04);
  g.add(doorFrame);
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(cellW * 0.24, cellH * 0.56), mats.accent);
  doorGlow.position.set(0, baseH + cellH * 0.34, cellW * 0.56 + 0.23);
  g.add(doorGlow);

  // Curvilinear stacked rekha-prasada spire tiers
  const spireBaseY = baseH + cellH;
  const spireH = height * 0.48;
  const tierH = spireH / tiers;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    // Convex parabolic Nagara curve (stays fuller near bottom, curves sharply at crown)
    const curve = Math.cos(t * Math.PI * 0.44);
    const w = cellW * (0.28 + 0.72 * curve);
    const y = spireBaseY + (i + 0.5) * tierH;

    const block = new THREE.Mesh(
      new THREE.BoxGeometry(w, tierH * 0.78, w),
      i % 2 === 0 ? mats.carvedStone : mats.stone
    );
    block.position.y = y;
    g.add(block);

    const eave = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.12, tierH * 0.24, w * 1.12),
      i % 3 === 1 ? mats.gold : mats.darkStone
    );
    eave.position.y = y + tierH * 0.38;
    g.add(eave);

    // Miniature corner urushringa turrets on lower 2 tiers
    if (i < 2) {
      const tw = w * 0.22;
      const th = tierH * 2.1;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const turret = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.78, th, 4), mats.gold);
          turret.rotation.y = Math.PI / 4;
          turret.position.set(sx * w * 0.46, y + th * 0.32, sz * w * 0.46);
          g.add(turret);
        }
      }
    }
  }

  // Crowning amalaka & kalasha finial
  const fin = buildKalashaFinial(mats.gold, mats.accent, baseWidth * 0.16, animated, phase);
  fin.position.y = spireBaseY + spireH;
  g.add(fin);

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a monumental Dravida pyramidal *gopuram* celestial gatehouse facing local `+Z`:
 * battered stone base with a true recessed glowing arched central portal, stacked
 * tapering *tala* tiers adorned with overhanging *kapota* eaves and miniature kuta/shala
 * pavilion shrines, a vaulted *shala* barrel roof with *kudu* horseshoe end-gables,
 * and a row of golden `buildKalashaFinial` crowns.
 */
export function buildGopuramGatehouse(opts: {
  width?: number;
  depth?: number;
  height?: number;
  tiers?: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
}): THREE.Group {
  const { width = 18.5, depth = 7.2, height = 21.5, tiers = 4, mats, animated } = opts;
  const g = new THREE.Group();

  // Monumental battered base with genuine central arched portal opening (2 side piers + lintel)
  const baseH = height * 0.27;
  const portalW = width * 0.26;
  const pierW = (width - portalW) * 0.5;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, baseH, depth), mats.stone);
    pier.position.set(sx * (portalW * 0.5 + pierW * 0.5), baseH * 0.5, 0);
    g.add(pier);

    // Carved decorative pilasters flanking the portal and outer corners
    for (const px of [portalW * 0.5 + 0.45, width * 0.5 - 0.55]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.68, baseH * 0.94, depth + 0.45), mats.carvedStone);
      pil.position.set(sx * px, baseH * 0.47, 0);
      g.add(pil);
    }
  }
  const lintelH = baseH * 0.26;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(portalW + 1.2, lintelH, depth + 0.3), mats.carvedStone);
  lintel.position.set(0, baseH - lintelH * 0.5, 0);
  g.add(lintel);

  // Subtle shadowed celestial sanctum portal recessed inside gateway
  const portalArch = new THREE.Mesh(
    new THREE.TorusGeometry(portalW * 0.46, 0.24, 6, 16, Math.PI),
    mats.gold
  );
  portalArch.position.set(0, baseH - lintelH - portalW * 0.12, depth * 0.5 + 0.08);
  g.add(portalArch);
  const portalVeil = new THREE.Mesh(
    new THREE.PlaneGeometry(portalW * 0.88, baseH - lintelH),
    mats.darkStone
  );
  portalVeil.position.set(0, (baseH - lintelH) * 0.5, -depth * 0.22);
  g.add(portalVeil);

  // Broad base cornice platform
  const baseCornice = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.65, depth + 1.1), mats.gold);
  baseCornice.position.y = baseH + 0.32;
  g.add(baseCornice);

  // Stacked tapering tala tiers with overhanging kapota eaves & miniature kuta/shala shrines
  const stackStart = baseH + 0.65;
  const stackH = height * 0.52;
  const tierH = stackH / tiers;
  for (let t = 0; t < tiers; t++) {
    const frac = t / tiers;
    const w = THREE.MathUtils.lerp(width * 0.88, width * 0.42, frac);
    const d = THREE.MathUtils.lerp(depth * 0.88, depth * 0.48, frac);
    const y = stackStart + t * tierH;

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(w, tierH * 0.78, d),
      t % 2 === 0 ? mats.carvedStone : mats.stone
    );
    core.position.y = y + tierH * 0.39;
    g.add(core);

    const eave = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.05, tierH * 0.22, d + 0.95),
      t % 2 === 0 ? mats.gold : mats.darkStone
    );
    eave.position.y = y + tierH * 0.88;
    g.add(eave);

    // Central illuminated gopura-window niche on front (+Z) and back (-Z)
    for (const sz of [-1, 1]) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.14, tierH * 0.52, 0.24),
        mats.accent
      );
      win.position.set(0, y + tierH * 0.38, sz * (d * 0.5 + 0.06));
      g.add(win);
    }

    // Miniature corner kuta shrine pavilions & mid-wall shala roofs along front/back ledges
    const kutaCount = Math.max(2, 4 - Math.floor(t / 2));
    for (const sz of [-1, 1]) {
      for (let k = 0; k < kutaCount; k++) {
        const kf = kutaCount === 1 ? 0 : (k / (kutaCount - 1)) * 2 - 1;
        if (Math.abs(kf) < 0.22) continue; // leave central window open
        const kx = kf * (w * 0.42);
        const isCorner = k === 0 || k === kutaCount - 1;
        const sh = new THREE.Mesh(
          isCorner
            ? new THREE.ConeGeometry(0.68, tierH * 0.62, 4)
            : new THREE.BoxGeometry(1.15, tierH * 0.48, 0.68),
          isCorner ? mats.gold : mats.carvedStone
        );
        if (isCorner) sh.rotation.y = Math.PI / 4;
        sh.position.set(kx, y + tierH * 0.44, sz * (d * 0.5 + 0.26));
        g.add(sh);
      }
    }
  }

  // Vaulted shala barrel roof crowning the top tier (ExtrudeGeometry horseshoe arch!)
  const roofY = stackStart + stackH;
  const roofW = width * 0.46;
  const roofR = depth * 0.26;
  const archShape = new THREE.Shape();
  archShape.moveTo(-roofR * 1.15, 0);
  archShape.quadraticCurveTo(-roofR * 1.25, roofR * 0.95, 0, roofR * 1.48);
  archShape.quadraticCurveTo(roofR * 1.25, roofR * 0.95, roofR * 1.15, 0);
  archShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: roofW,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 2,
    curveSegments: 12,
  });
  roofGeo.translate(0, 0, -roofW * 0.5);
  roofGeo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, mats.gold);
  roof.position.y = roofY;
  g.add(roof);

  // Ornamental kudu horseshoe bargeboards on left/right roof gables
  for (const sx of [-1, 1]) {
    const gable = new THREE.Mesh(new THREE.TorusGeometry(roofR * 0.95, 0.18, 6, 14, Math.PI), mats.carvedStone);
    gable.rotation.y = Math.PI / 2;
    gable.position.set(sx * (roofW * 0.5 + 0.12), roofY + 0.28, 0);
    g.add(gable);
  }

  // Row of 5 golden kalasha finials along the barrel roof ridge
  const kalashaCount = 5;
  for (let i = 0; i < kalashaCount; i++) {
    const kf = (i / (kalashaCount - 1)) * 2 - 1;
    const isCenter = i === 2;
    const fin = buildKalashaFinial(mats.gold, mats.accent, isCenter ? 0.95 : 0.72, animated, i * 0.8);
    fin.position.set(kf * (roofW * 0.42), roofY + roofR * 1.42, 0);
    g.add(fin);
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds an open pillared octagonal *mandapa* / *chhatri* lotus-dome pavilion resting
 * at `y = 0` with stepped plinth, 6 slender columns, overhanging *chhajja* eave,
 * fluted onion/lotus dome, golden `buildKalashaFinial`, and optional hovering inner gem.
 */
export function buildMandapaPavilion(opts: {
  radius?: number;
  height?: number;
  pillars?: number;
  mats: TempleMaterialSet;
  hasInnerGem?: boolean;
  animated?: TempleAnimSpec[];
  phase?: number;
}): THREE.Group {
  const { radius = 4.2, height = 11.2, pillars = 6, mats, hasInnerGem = true, animated, phase = 0 } = opts;
  const g = new THREE.Group();

  const plinthH = 1.25;
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.14, radius * 1.28, plinthH * 0.55, 8), mats.darkStone);
  p1.position.y = plinthH * 0.275;
  g.add(p1);
  const p2 = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, plinthH * 0.45, 8), mats.carvedStone);
  p2.position.y = plinthH * 0.775;
  g.add(p2);

  const colH = height * 0.44;
  const colRingR = radius * 0.76;
  for (let i = 0; i < pillars; i++) {
    const a = (i / pillars) * Math.PI * 2;
    const col = buildTemplePillar({
      height: colH,
      radius: radius * 0.085,
      variant: 'octagonal',
      mats,
      crown: 'none',
    });
    col.position.set(Math.cos(a) * colRingR, plinthH, Math.sin(a) * colRingR);
    col.rotation.y = -a;
    g.add(col);
  }

  // Entablature ring & sloping overhanging chhajja eave
  const eaveY = plinthH + colH;
  const entab = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.88, 0.56, 8), mats.carvedStone);
  entab.position.y = eaveY + 0.28;
  g.add(entab);
  const chhajja = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 1.24, 0.42, 8), mats.stone);
  chhajja.position.y = eaveY + 0.06;
  g.add(chhajja);

  // Fluted lotus stupi dome
  const domeH = height * 0.34;
  const prof = [
    new THREE.Vector2(radius * 0.86, 0),
    new THREE.Vector2(radius * 0.92, domeH * 0.22),
    new THREE.Vector2(radius * 0.78, domeH * 0.52),
    new THREE.Vector2(radius * 0.48, domeH * 0.78),
    new THREE.Vector2(radius * 0.2, domeH * 0.94),
    new THREE.Vector2(0, domeH),
  ];
  const domeGeo = new THREE.LatheGeometry(prof, 16);
  const pos = domeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const rib = 1 + Math.cos(a * 8) * 0.045;
    pos.setX(i, x * rib);
    pos.setZ(i, z * rib);
  }
  pos.needsUpdate = true;
  domeGeo.computeVertexNormals();
  const dome = new THREE.Mesh(domeGeo, mats.gold);
  dome.position.y = eaveY + 0.54;
  g.add(dome);

  // Inverted lotus cap + kalasha crown
  const fin = buildKalashaFinial(mats.gold, mats.accent, radius * 0.22, animated, phase);
  fin.position.y = eaveY + 0.54 + domeH - 0.1;
  g.add(fin);

  if (hasInnerGem) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.26, 0), mats.accent);
    gem.scale.set(0.75, 1.55, 0.75);
    gem.position.y = plinthH + colH * 0.5;
    g.add(gem);
    if (animated) {
      animated.push({ obj: gem, speed: 1.25, kind: 'bob', baseY: gem.position.y, phase, amp: 0.28 });
    }
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a carved blooming multi-tier *padma* lotus pedestal resting at `y = 0`.
 */
export function buildSacredLotusPedestal(opts: {
  radius?: number;
  mats: TempleMaterialSet;
  withFlame?: boolean;
  animated?: TempleAnimSpec[];
  phase?: number;
}): THREE.Group {
  const { radius = 1.4, mats, withFlame = false, animated, phase = 0 } = opts;
  const g = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 1.15, 0.36 * radius, 12), mats.carvedStone);
  base.position.y = 0.18 * radius;
  g.add(base);

  const outerPetal = createLotusPetalGeometry(radius * 0.62, radius * 0.92, radius * 0.08);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const p = new THREE.Mesh(outerPetal, mats.gold);
    p.position.set(Math.cos(a) * radius * 0.55, 0.32 * radius, Math.sin(a) * radius * 0.55);
    p.rotation.y = -a + Math.PI / 2;
    p.rotation.x = 0.95;
    g.add(p);
  }

  const innerPetal = createLotusPetalGeometry(radius * 0.44, radius * 0.72, radius * 0.06);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const p = new THREE.Mesh(innerPetal, mats.carvedStone);
    p.position.set(Math.cos(a) * radius * 0.34, 0.38 * radius, Math.sin(a) * radius * 0.34);
    p.rotation.y = -a + Math.PI / 2;
    p.rotation.x = 0.48;
    g.add(p);
  }

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.38, 0.18 * radius, 12), mats.gold);
  pad.position.y = 0.42 * radius;
  g.add(pad);

  if (withFlame) {
    const flame = buildLayeredFlame(mats.flame, mats.flameCore, radius * 0.45, animated, phase);
    flame.position.y = 0.48 * radius;
    g.add(flame);
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a tall ceremonial *dhvajastambha* banner mast with a curved flowing
 * swallowtail ribbon pennant (using `createRibbonGeometry` instead of a flat plane).
 */
export function buildDharmaDhvajaBanner(opts: {
  height?: number;
  pennantLength?: number;
  mats: TempleMaterialSet;
  clothMat?: THREE.Material;
  animated?: TempleAnimSpec[];
  phase?: number;
}): THREE.Group {
  const { height = 12.5, pennantLength = 4.6, mats, clothMat, animated, phase = 0 } = opts;
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, 0.65, 8), mats.darkStone);
  plinth.position.y = 0.325;
  g.add(plinth);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, height, 10), mats.gold);
  mast.position.y = 0.65 + height * 0.5;
  g.add(mast);

  const fin = buildKalashaFinial(mats.gold, mats.accent, 0.42);
  fin.position.y = 0.65 + height;
  g.add(fin);

  const pivot = new THREE.Group();
  pivot.position.set(0, height - 0.6, 0);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0, 0),
    new THREE.Vector3(pennantLength * 0.35, -0.18, 0.28),
    new THREE.Vector3(pennantLength * 0.72, -0.58, -0.22),
    new THREE.Vector3(pennantLength, -0.82, 0.16),
  ]);
  const ribbonMat = clothMat ?? mats.accent;
  const pennant = new THREE.Mesh(
    createRibbonGeometry(curve, 12, 1.55, 0.32, 0.24, 0.55),
    ribbonMat
  );
  if ('side' in ribbonMat) {
    (ribbonMat as THREE.Material).side = THREE.DoubleSide;
  }
  pivot.add(pennant);
  g.add(pivot);

  if (animated) {
    animated.push({ obj: pivot, speed: 2.6, kind: 'swayZ', baseY: pivot.position.y, phase, amp: 0.12 });
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a monumental carved Konark-style 12-spoke solar chariot wheel mounted on
 * a grounded stepped sanctuary cradle pedestal, facing local `+Z`.
 */
export function buildKonarkSunWheel(opts: {
  radius?: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
}): THREE.Group {
  const { radius = 11.2, mats, animated } = opts;
  const g = new THREE.Group();
  const centerY = radius + 1.8;

  // Grounded carved stone cradle pedestal supporting the wheel
  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.18, 2.2, 4.4), mats.darkStone);
  base.position.y = 1.1;
  g.add(base);
  for (const sx of [-1, 1]) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 2.6), mats.carvedStone);
    buttress.position.set(sx * radius * 0.42, 3.2, -0.2);
    buttress.rotation.z = sx * 0.24;
    g.add(buttress);
  }

  const wheel = new THREE.Group();
  wheel.position.y = centerY;

  // Outer carved stone rim + golden inner beaded torus + glowing halo ring
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.68, 10, 48), mats.carvedStone));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.26, 8, 42), mats.gold));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.24, 8, 36), mats.accent));

  // 24 beaded outer rim medallions
  const beadGeo = new THREE.SphereGeometry(0.32, 7, 6);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = new THREE.Mesh(beadGeo, i % 2 === 0 ? mats.gold : mats.accent);
    b.position.set(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96, 0.48);
    wheel.add(b);
  }

  // Alternating thick carved primary spokes (12) with lotus medallion bosses
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2;
    const isMajor = s % 2 === 0;
    const spoke = new THREE.Mesh(
      new THREE.CylinderGeometry(isMajor ? 0.26 : 0.14, isMajor ? 0.34 : 0.18, radius * 0.92, 7),
      isMajor ? mats.gold : mats.carvedStone
    );
    spoke.position.set(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheel.add(spoke);

    if (isMajor) {
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.56, 10), mats.gold);
      boss.rotation.x = Math.PI / 2;
      boss.position.set(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62, 0.1);
      wheel.add(boss);
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.accent);
      jewel.position.set(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62, 0.42);
      wheel.add(jewel);
    }
  }

  // Central sculpted lotus axle hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 1.4, 16), mats.gold);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const hubCore = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), mats.accent);
  hubCore.scale.set(1, 1, 0.55);
  hubCore.position.z = 0.62;
  wheel.add(hubCore);

  g.add(wheel);
  if (animated) {
    animated.push({ obj: wheel, speed: 0.18, kind: 'spinZ', baseY: centerY, phase: 0 });
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds Yama's monumental carved obsidian Dharma justice-scale monument resting
 * at `y = 0` with stepped podium, fluted stambha mast, curved arched golden beam,
 * triple suspension rods, and glowing lotus-cupped judgment pans.
 */
export function buildDharmaScaleMonument(opts: {
  height?: number;
  beamSpan?: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
}): THREE.Group {
  const { height = 16.5, beamSpan = 15.2, mats, animated } = opts;
  const g = new THREE.Group();

  const podium = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.1, 1.4, 8), mats.darkStone);
  podium.position.y = 0.7;
  g.add(podium);

  const mast = buildTemplePillar({
    height: height - 1.4,
    radius: 0.88,
    variant: 'fluted',
    mats,
    crown: 'kalasha',
    animated,
    phase: 0.4,
  });
  mast.position.y = 1.4;
  g.add(mast);

  const beamPivot = new THREE.Group();
  beamPivot.position.y = height - 0.8;
  const half = beamSpan * 0.5;
  const beamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-half, -0.35, 0),
    new THREE.Vector3(-half * 0.5, 0.35, 0),
    new THREE.Vector3(0, 0.65, 0),
    new THREE.Vector3(half * 0.5, 0.35, 0),
    new THREE.Vector3(half, -0.35, 0),
  ]);
  beamPivot.add(new THREE.Mesh(createTaperedTubeGeometry(beamCurve, 18, 0.28, 0.28, 8), mats.gold));

  for (const sx of [-1, 1]) {
    const px = sx * (half - 0.35);
    const drop = 5.2;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 10), mats.gold);
    hook.position.set(px, -0.52, 0);
    beamPivot.add(hook);

    // Three suspension chains fanning to the pan rim
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px, -0.68, 0),
        new THREE.Vector3(px + Math.cos(ca) * 1.72, -drop, Math.sin(ca) * 1.72),
      ]);
      beamPivot.add(new THREE.Mesh(createTaperedTubeGeometry(chainCurve, 4, 0.06, 0.06, 5), mats.gold));
    }

    const pan = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 0.95, 0.52, 14), mats.carvedStone);
    pan.position.set(px, -drop - 0.24, 0);
    beamPivot.add(pan);
    const panGlow = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 0.9, 0.22, 14), mats.accent);
    panGlow.position.set(px, -drop + 0.04, 0);
    beamPivot.add(panGlow);
  }

  g.add(beamPivot);
  if (animated) {
    animated.push({ obj: beamPivot, speed: 0.95, kind: 'swayZ', baseY: beamPivot.position.y, phase: 0, amp: 0.1 });
  }

  enableShadows(g, true, true);
  return g;
}

/**
 * Builds a weathered ruined temple colonnade fragment (broken lintel + partial pillar)
 * for subtle environmental storytelling on outer terrain slopes.
 */
export function buildRuinedArchFragment(
  mats: TempleMaterialSet,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.4 * scale, 0.45 * scale, 1.5 * scale), mats.darkStone);
  base.position.y = 0.22 * scale;
  g.add(base);

  const tall = buildTemplePillar({
    height: 4.8 * scale,
    radius: 0.42 * scale,
    variant: 'octagonal',
    mats,
    crown: 'none',
    castShadow: false,
  });
  tall.position.set(-1.35 * scale, 0.4 * scale, 0);
  g.add(tall);

  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * scale, 0.44 * scale, 2.1 * scale, 8), mats.stone);
  stump.position.set(1.35 * scale, 1.45 * scale, 0);
  stump.rotation.z = -0.1;
  g.add(stump);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.6 * scale, 0.42 * scale, 0.88 * scale), mats.carvedStone);
  lintel.position.set(-0.55 * scale, 5.25 * scale, 0);
  lintel.rotation.z = -0.14;
  g.add(lintel);

  return g;
}

/** Deterministic local PRNG helper for jagged architectural elements. */
function localRng(seedInit: number): () => number {
  let s = (Math.floor(seedInit) >>> 0) % 2147483647;
  if (s === 0) s = 919;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Builds a jagged 3D crackling lightning conduit mesh linking two world-space points.
 */
export function buildLightningArc(
  start: THREE.Vector3,
  end: THREE.Vector3,
  mat: THREE.Material,
  segments = 14,
  jitter = 1.4,
  seed = 17,
  radius = 0.14
): THREE.Mesh {
  const rand = localRng(seed);
  const pts: THREE.Vector3[] = [];
  const dir = end.clone().sub(start).normalize();
  const upRef = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3().crossVectors(dir, upRef).normalize();
  const sideB = new THREE.Vector3().crossVectors(dir, sideA).normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    const env = Math.sin(t * Math.PI);
    if (i > 0 && i < segments) {
      p.addScaledVector(sideA, (rand() - 0.5) * 2 * jitter * env);
      p.addScaledVector(sideB, (rand() - 0.5) * 2 * jitter * env);
    }
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.15);
  const geo = createTaperedTubeGeometry(curve, segments * 2, radius * 0.65, radius * 0.65, 5, {
    ridgeAmp: radius * 0.35,
    ridgeFreq: segments,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a graceful arched garden footbridge running along local +Z from z = 0
 * to z = length, with curved stone deck, low gilded parapets, and lotus finial posts.
 */
export function buildArchedFootbridge(opts: {
  width: number;
  length: number;
  archHeight: number;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { width, length, archHeight, mats } = opts;
  const g = new THREE.Group();
  const steps = 11;
  const plankLen = (length / steps) * 1.12;
  const plankGeo = new THREE.BoxGeometry(width, 0.34, plankLen);
  const curbGeo = new THREE.BoxGeometry(0.32, 0.28, plankLen);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = t * length;
    const y = Math.sin(t * Math.PI) * archHeight - 0.32;
    const slope = (Math.cos(t * Math.PI) * Math.PI * archHeight) / length;
    const pitch = -Math.atan(slope);

    const plank = new THREE.Mesh(plankGeo, mats.stone);
    plank.position.set(0, y, z);
    plank.rotation.x = pitch;
    plank.receiveShadow = true;
    plank.castShadow = true;
    g.add(plank);

    for (const sx of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, mats.carvedStone);
      curb.position.set(sx * (width * 0.5 - 0.12), y + 0.24, z);
      curb.rotation.x = pitch;
      g.add(curb);
    }
  }

  const railPtsL: THREE.Vector3[] = [];
  const railPtsR: THREE.Vector3[] = [];
  const postCount = 6;
  const postGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.92, 6);
  const capGeo = new THREE.OctahedronGeometry(0.14, 0);
  for (let i = 0; i <= postCount; i++) {
    const t = i / postCount;
    const z = t * length;
    const y = Math.sin(t * Math.PI) * archHeight - 0.08;
    railPtsL.push(new THREE.Vector3(-width * 0.5 + 0.12, y + 0.86, z));
    railPtsR.push(new THREE.Vector3(width * 0.5 - 0.12, y + 0.86, z));
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, mats.carvedStone);
      post.position.set(sx * (width * 0.5 - 0.12), y + 0.44, z);
      g.add(post);
      if (i === 0 || i === postCount || i === Math.floor(postCount / 2)) {
        const cap = new THREE.Mesh(capGeo, mats.gold);
        cap.position.set(sx * (width * 0.5 - 0.12), y + 0.98, z);
        g.add(cap);
      }
    }
  }
  const railL = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(railPtsL), 16, 0.09, 0.09, 6),
    mats.gold
  );
  const railR = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(railPtsR), 16, 0.09, 0.09, 6),
    mats.gold
  );
  g.add(railL, railR);

  // Twin abutment piers dipping cleanly into the water
  const pierGeo = new THREE.BoxGeometry(width * 0.86, 2.8, 1.4);
  for (const pz of [0.8, length - 0.8]) {
    const pier = new THREE.Mesh(pierGeo, mats.darkStone);
    pier.position.set(0, -1.65, pz);
    g.add(pier);
  }
  return g;
}

/**
 * Builds a monumental arched stone skybridge viaduct extending along local +Z
 * with tall tapered piers plunging into the clouds below (for Solar Skybridge).
 */
export function buildSkybridgeViaduct(opts: {
  width: number;
  length: number;
  spanCount?: number;
  dropDepth?: number;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { width, length, spanCount = 5, dropDepth = 34, mats } = opts;
  const g = new THREE.Group();

  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.85, length), mats.stone);
  deck.position.set(0, -0.45, length * 0.5);
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  // Golden centerline solar inlay runner
  const runner = new THREE.Mesh(new THREE.BoxGeometry(width * 0.22, 0.04, length - 0.4), mats.gold);
  runner.position.set(0, -0.01, length * 0.5);
  g.add(runner);

  // Flanking carved low parapets + gilded rails
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, length), mats.carvedStone);
    wall.position.set(sx * (width * 0.5 - 0.2), 0.3, length * 0.5);
    g.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, length), mats.gold);
    rail.position.set(sx * (width * 0.5 - 0.2), 0.7, length * 0.5);
    g.add(rail);
  }

  const spanLen = length / spanCount;
  const archGeo = new THREE.TorusGeometry(spanLen * 0.42, 0.42, 7, 16, Math.PI);
  for (let i = 0; i <= spanCount; i++) {
    const pz = i * spanLen;
    const pier = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.42, width * 0.22, dropDepth, 8),
      mats.darkStone
    );
    pier.position.set(0, -0.8 - dropDepth * 0.5, pz);
    g.add(pier);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 1.1, 2.2), mats.carvedStone);
    collar.position.set(0, -1.35, pz);
    g.add(collar);

    // Lamp obelisk stubs along each pier
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.85, 6), mats.stone);
      post.position.set(sx * (width * 0.5 - 0.2), 1.55, pz);
      g.add(post);
      const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.accent);
      glow.position.set(sx * (width * 0.5 - 0.2), 2.75, pz);
      g.add(glow);
    }

    if (i < spanCount) {
      for (const sx of [-1, 1]) {
        const arch = new THREE.Mesh(archGeo, mats.carvedStone);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(sx * (width * 0.34), -4.2, pz + spanLen * 0.5);
        g.add(arch);
      }
    }
  }
  return g;
}

/**
 * Builds a curved arched colonnade entablature span linking paired perimeter
 * pillars into an imperial prakara arcade (for Swarga Tempest).
 */
export function buildColonnadeSpan(opts: {
  radius: number;
  startAngle: number;
  endAngle: number;
  height: number;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { radius, startAngle, endAngle, height, mats } = opts;
  const g = new THREE.Group();
  const segs = 12;
  const topPts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = THREE.MathUtils.lerp(startAngle, endAngle, i / segs);
    topPts.push(new THREE.Vector3(Math.cos(a) * radius, height, Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(topPts);
  const beam = new THREE.Mesh(
    createTaperedTubeGeometry(curve, segs * 2, 0.44, 0.44, 6, { flattenN: 0.72, flattenB: 1.15 }),
    mats.carvedStone
  );
  g.add(beam);

  const cornicePts = topPts.map((p) => new THREE.Vector3(p.x, p.y + 0.52, p.z));
  const cornice = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(cornicePts), segs * 2, 0.22, 0.22, 6),
    mats.gold
  );
  g.add(cornice);

  // Decorative miniature kudu finials along the entablature crest
  const finialCount = 5;
  const finGeo = new THREE.ConeGeometry(0.18, 0.56, 6);
  for (let i = 1; i < finialCount; i++) {
    const a = THREE.MathUtils.lerp(startAngle, endAngle, i / finialCount);
    const fin = new THREE.Mesh(finGeo, mats.gold);
    fin.position.set(Math.cos(a) * radius, height + 0.92, Math.sin(a) * radius);
    g.add(fin);
  }

  // Hanging central arch swag beneath the lintel
  const archPts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = THREE.MathUtils.lerp(startAngle + 0.015, endAngle - 0.015, t);
    const drop = Math.sin(t * Math.PI) * 1.15;
    archPts.push(new THREE.Vector3(Math.cos(a) * radius, height - 1.35 + drop, Math.sin(a) * radius));
  }
  const swag = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(archPts), segs * 2, 0.16, 0.16, 6),
    mats.gold
  );
  g.add(swag);
  return g;
}

/**
 * Builds an angular obsidian iron-lance perimeter fence arc (for Dharma Obsidian).
 */
export function buildSpikedFenceArc(opts: {
  radius: number;
  startAngle: number;
  endAngle: number;
  height?: number;
  postCount?: number;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { radius, startAngle, endAngle, height = 1.65, postCount = 9, mats } = opts;
  const g = new THREE.Group();
  const shaftGeo = new THREE.CylinderGeometry(0.065, 0.09, height, 6);
  const spearGeo = new THREE.ConeGeometry(0.14, 0.56, 4);
  const plinthPts: THREE.Vector3[] = [];
  const railPts: THREE.Vector3[] = [];

  for (let i = 0; i <= postCount; i++) {
    const t = i / postCount;
    const a = THREE.MathUtils.lerp(startAngle, endAngle, t);
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;
    plinthPts.push(new THREE.Vector3(cx, 0.18, cz));
    railPts.push(new THREE.Vector3(cx, height * 0.68, cz));

    const isTall = i % 2 === 0;
    const hScale = isTall ? 1.18 : 0.88;
    const shaft = new THREE.Mesh(shaftGeo, mats.darkStone);
    shaft.scale.y = hScale;
    shaft.position.set(cx, height * hScale * 0.5 + 0.15, cz);
    g.add(shaft);

    const spear = new THREE.Mesh(spearGeo, isTall ? mats.gold : mats.accent);
    spear.position.set(cx, height * hScale + 0.42, cz);
    g.add(spear);
  }
  const base = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(plinthPts), postCount * 2, 0.28, 0.28, 4),
    mats.darkStone
  );
  const rail = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(railPts), postCount * 2, 0.09, 0.09, 5),
    mats.gold
  );
  g.add(base, rail);
  return g;
}

/**
 * Builds rugged dark basalt fortress crenellation merlon teeth along an arc
 * (for Storm Plateau and Krauncha Peak rims, replacing delicate balustrades).
 */
export function buildCrenellationArc(opts: {
  radius: number;
  startAngle: number;
  endAngle: number;
  toothCount?: number;
  broken?: boolean;
  mats: TempleMaterialSet;
}): THREE.Group {
  const { radius, startAngle, endAngle, toothCount = 7, broken = false, mats } = opts;
  const g = new THREE.Group();
  const basePts: THREE.Vector3[] = [];
  for (let i = 0; i <= toothCount; i++) {
    const a = THREE.MathUtils.lerp(startAngle, endAngle, i / toothCount);
    basePts.push(new THREE.Vector3(Math.cos(a) * radius, 0.28, Math.sin(a) * radius));
    if (i < toothCount) {
      if (broken && i % 3 === 1) continue;
      const ma = THREE.MathUtils.lerp(startAngle, endAngle, (i + 0.5) / toothCount);
      const mh = broken ? 0.65 + (i % 3) * 0.34 : 1.05;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.18, mh, 0.74), mats.darkStone);
      merlon.position.set(Math.cos(ma) * radius, 0.42 + mh * 0.5, Math.sin(ma) * radius);
      merlon.rotation.y = -ma + Math.PI / 2;
      if (broken) merlon.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.14);
      merlon.castShadow = true;
      merlon.receiveShadow = true;
      g.add(merlon);
    }
  }
  const sill = new THREE.Mesh(
    createTaperedTubeGeometry(new THREE.CatmullRomCurve3(basePts), toothCount * 2, 0.38, 0.38, 4),
    mats.stone
  );
  g.add(sill);
  return g;
}

/**
 * Builds a flared obsidian Kaladanda lantern pillar with cantilevered bronze
 * bracket arm pointing toward local +Z (inward) and swaying glowing lantern cage.
 */
export function buildHangingLanternPillar(opts: {
  height: number;
  radius: number;
  mats: TempleMaterialSet;
  animated?: TempleAnimSpec[];
  phase?: number;
}): THREE.Group {
  const { height, radius, mats, animated, phase = 0 } = opts;
  const g = new THREE.Group();
  const body = buildTemplePillar({
    height,
    radius,
    variant: 'fluted',
    mats,
    crown: 'none',
    castShadow: true,
  });
  g.add(body);

  // Tapered obsidian spike finial atop the column
  const finial = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.58, height * 0.24, 6), mats.darkStone);
  finial.position.y = height + height * 0.12;
  g.add(finial);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.1, 6, 12), mats.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = height - 0.55;
  g.add(collar);

  // Cantilevered curved bronze bracket arm reaching inward (+Z)
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.65, radius * 0.6),
    new THREE.Vector3(0, height - 0.15, radius * 2.2),
    new THREE.Vector3(0, height - 0.55, radius * 3.3),
  ]);
  const arm = new THREE.Mesh(createTaperedTubeGeometry(armCurve, 10, 0.12, 0.06, 6), mats.gold);
  g.add(arm);

  // Swaying hanging lantern cage
  const pivot = new THREE.Group();
  pivot.position.set(0, height - 0.62, radius * 3.25);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), mats.gold);
  chain.position.y = -0.45;
  pivot.add(chain);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.36, 6), mats.gold);
  cap.position.y = -0.95;
  pivot.add(cap);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), mats.flame);
  orb.scale.set(0.85, 1.25, 0.85);
  orb.position.y = -1.48;
  pivot.add(orb);

  const base = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.32, 6), mats.gold);
  base.rotation.x = Math.PI;
  base.position.y = -2.02;
  pivot.add(base);

  g.add(pivot);
  if (animated) {
    animated.push({ obj: pivot, speed: 1.4, kind: 'swayZ', baseY: pivot.position.y, phase, amp: 0.12 });
  }
  return g;
}

/**
 * Builds a monumental sculpted double-pronged Vajra thunderbolt monument on a
 * stepped circular lotus pedestal (for Swarga Tempest).
 */
export function buildVajraPylon(
  mats: TempleMaterialSet,
  scale = 1,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();
  const plinth = buildSacredLotusPedestal({ radius: 1.65 * scale, mats });
  g.add(plinth);

  const vajra = new THREE.Group();
  vajra.position.y = 4.6 * scale;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * scale, 0.34 * scale, 1.6 * scale, 10), mats.gold);
  vajra.add(grip);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.56 * scale, 12, 10), mats.accent);
  vajra.add(hub);

  for (const sy of [-1, 1]) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 2.7 * scale, 8), mats.gold);
    spike.position.y = sy * 2.1 * scale;
    if (sy < 0) spike.rotation.x = Math.PI;
    vajra.add(spike);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const prongCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.28 * scale, sy * 0.72 * scale, Math.sin(a) * 0.28 * scale),
        new THREE.Vector3(Math.cos(a) * 1.15 * scale, sy * 1.95 * scale, Math.sin(a) * 1.15 * scale),
        new THREE.Vector3(Math.cos(a) * 0.45 * scale, sy * 3.15 * scale, Math.sin(a) * 0.45 * scale),
        new THREE.Vector3(Math.cos(a) * 0.08 * scale, sy * 3.45 * scale, Math.sin(a) * 0.08 * scale),
      ]);
      const prong = new THREE.Mesh(
        createTaperedTubeGeometry(prongCurve, 12, 0.14 * scale, 0.06 * scale, 6),
        mats.gold
      );
      vajra.add(prong);
    }
  }
  g.add(vajra);

  if (animated) {
    animated.push({ obj: vajra, speed: 0.75, kind: 'spinY', baseY: vajra.position.y, phase });
    animated.push({ obj: hub, speed: 2.1, kind: 'flicker', baseY: 0, phase });
  }
  return g;
}

/**
 * Builds a colossal angled leaf-bladed Vel war lance driven into a basalt mound
 * with a flowing crimson silk war ribbon (for Krauncha Peak).
 */
export function buildVelBannerPylon(
  mats: TempleMaterialSet,
  clothMat: THREE.Material,
  scale = 1,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * scale, 0), mats.darkStone);
  mound.scale.set(1.25, 0.55, 1.25);
  mound.position.y = 0.45 * scale;
  g.add(mound);

  const lance = new THREE.Group();
  lance.position.y = 0.5 * scale;
  lance.rotation.x = -0.18; // leans heroically forward/inward
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.19 * scale, 8.8 * scale, 8), mats.gold);
  shaft.position.y = 4.4 * scale;
  lance.add(shaft);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32 * scale, 0.1 * scale, 6, 12), mats.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 8.4 * scale;
  lance.add(collar);

  // Leaf-shaped Vel blade
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.78 * scale, 3.1 * scale, 6), mats.accent);
  blade.scale.set(1.0, 1.0, 0.24);
  blade.position.y = 10.1 * scale;
  lance.add(blade);

  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1 * scale, 2.9 * scale, 0.26 * scale), mats.gold);
  rib.position.y = 9.95 * scale;
  lance.add(rib);

  // Flowing war ribbon tied below collar
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1.1 * scale, -0.5 * scale, -0.35 * scale),
    new THREE.Vector3(2.3 * scale, -0.25 * scale, 0.4 * scale),
    new THREE.Vector3(3.6 * scale, -0.95 * scale, -0.2 * scale),
  ]);
  const ribbon = new THREE.Mesh(createRibbonGeometry(ribCurve, 14, 0.62 * scale, 0.12 * scale, 0.35, 0.25), clothMat);
  ribbon.position.set(0, 8.2 * scale, 0);
  lance.add(ribbon);

  if (animated) {
    animated.push({ obj: ribbon, speed: 2.2, kind: 'swayZ', baseY: ribbon.position.y, phase, amp: 0.12 });
  }
  g.add(lance);
  return g;
}

/**
 * Builds an open fluted giant clam shell cradling a luminous ocean pearl
 * (for Cosmic Ocean).
 */
export function buildPearlClamShell(
  shellMat: THREE.Material,
  pearlMat: THREE.Material,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  const valveGeo = new THREE.SphereGeometry(1.45 * scale, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const pos = valveGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const flute = 1 + Math.sin(ang * 10) * 0.08 * (1 - y / (1.5 * scale));
    pos.setXYZ(i, x * flute * 1.18, y * 0.52, z * flute);
  }
  valveGeo.computeVertexNormals();

  const lower = new THREE.Mesh(valveGeo, shellMat);
  lower.rotation.x = Math.PI;
  lower.position.y = 0.72 * scale;
  g.add(lower);

  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.74 * scale, -1.25 * scale);
  upperPivot.rotation.x = -0.95; // hinged open toward local +Z (inward)
  const upper = new THREE.Mesh(valveGeo, shellMat);
  upper.position.set(0, 0, 1.25 * scale);
  upperPivot.add(upper);
  g.add(upperPivot);

  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.58 * scale, 16, 14), pearlMat);
  pearl.position.set(0, 0.92 * scale, 0.1 * scale);
  g.add(pearl);

  return g;
}

/**
 * Builds twin sweeping obsidian buffalo-horn ceremonial gateway arches framing
 * a hanging glowing soul-emblem (for Dharma Obsidian).
 */
export function buildHornedArch(opts: {
  span: number;
  height: number;
  mats: TempleMaterialSet;
  hornMat: THREE.Material;
}): THREE.Group {
  const { span, height, mats, hornMat } = opts;
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), mats.darkStone);
    base.position.set(sx * span * 0.5, 0.8, 0);
    g.add(base);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * span * 0.5, 1.4, 0),
      new THREE.Vector3(sx * span * 0.62, height * 0.48, 0.3),
      new THREE.Vector3(sx * span * 0.36, height * 0.86, 0),
      new THREE.Vector3(sx * span * 0.08, height * 1.04, -0.2),
    ]);
    const horn = new THREE.Mesh(
      createTaperedTubeGeometry(curve, 18, 0.72, 0.1, 8, { ridgeAmp: 0.05, ridgeFreq: 14 }),
      hornMat
    );
    horn.castShadow = true;
    g.add(horn);

    // Gilded ceremonial horn bands
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 6, 12), mats.gold);
    band.position.set(sx * span * 0.56, height * 0.3, 0.16);
    band.rotation.z = sx * 0.28;
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), mats.accent);
  crest.scale.set(0.8, 1.45, 0.8);
  crest.position.set(0, height * 0.88, 0);
  g.add(crest);
  return g;
}

/**
 * Builds Agni's curved Sapta-Jihva crescent altar featuring 7 graduated blazing
 * sacrificial flame tongues atop a stepped sandstone fire-dais (local +Z inward).
 */
export function buildSaptaJihvaAltar(
  radius: number,
  mats: TempleMaterialSet,
  animated?: TempleAnimSpec[]
): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const startA = -Math.PI * 0.84;
  const endA = -Math.PI * 0.16;
  const outerR = radius * 1.02;
  const innerR = radius * 0.42;
  shape.absarc(0, 0, outerR, startA, endA, false);
  shape.absarc(0, 0, innerR, endA, startA, true);
  shape.closePath();
  const daisGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.15, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2, curveSegments: 20 });
  daisGeo.rotateX(Math.PI / 2);
  const dais = new THREE.Mesh(daisGeo, mats.darkStone);
  dais.position.set(0, 1.15, radius * 0.45);
  dais.receiveShadow = true;
  g.add(dais);

  const count = 7;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const a = THREE.MathUtils.lerp(-Math.PI * 0.78, -Math.PI * 0.22, t);
    const centerFactor = 1 - Math.abs(t - 0.5) * 1.35;
    const pedH = 1.6 + centerFactor * 3.2;
    const cx = Math.cos(a) * (radius * 0.72);
    const cz = Math.sin(a) * (radius * 0.72) + radius * 0.45;

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.95, pedH, 8), mats.carvedStone);
    ped.position.set(cx, pedH * 0.5 + 0.9, cz);
    ped.castShadow = true;
    g.add(ped);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.58, 0.52, 10), mats.gold);
    bowl.position.set(cx, pedH + 1.16, cz);
    g.add(bowl);

    const flame = buildLayeredFlame(mats.flame, mats.flameCore, 1.2 + centerFactor * 1.45, animated, i * 0.55);
    flame.position.set(cx, pedH + 1.4, cz);
    g.add(flame);
  }
  return g;
}

/**
 * Builds a recessed octagonal glowing amethyst spirit well with gently bobbing
 * hovering soul wisps (for Dharma Obsidian).
 */
export function buildSoulWell(
  radius: number,
  mats: TempleMaterialSet,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();
  const wallProf = [
    new THREE.Vector2(radius * 0.84, 0.0),
    new THREE.Vector2(radius * 1.18, 0.0),
    new THREE.Vector2(radius * 1.06, 0.85),
    new THREE.Vector2(radius * 0.86, 0.85),
    new THREE.Vector2(radius * 0.84, 0.25),
  ];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(wallProf, 8), mats.darkStone);
  g.add(rim);

  const coping = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.22, 6, 8), mats.gold);
  coping.rotation.x = Math.PI / 2;
  coping.position.y = 0.85;
  g.add(coping);

  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.94, 8), mats.flame);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.35;
  g.add(pool);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const wisp = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.accent);
    const by = 1.65 + i * 0.72;
    wisp.position.set(Math.cos(a) * radius * 0.45, by, Math.sin(a) * radius * 0.45);
    g.add(wisp);
    if (animated) {
      animated.push({ obj: wisp, speed: 1.5 + i * 0.3, kind: 'bob', baseY: by, phase: phase + i * 1.1, amp: 0.45 });
    }
  }
  return g;
}

/**
 * Builds a counter-rotating dual concentric wind-prayer gyroscope ring with 4
 * sculpted golden feather vanes (for Wind Spire).
 */
export function buildGyroWindRing(
  radius: number,
  mats: TempleMaterialSet,
  animated?: TempleAnimSpec[],
  phase = 0
): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Group();
  outer.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.16, 8, 32), mats.accent));
  const vaneGeo = createLotusPetalGeometry(0.55, 1.45, 0.08);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const v = new THREE.Mesh(vaneGeo, mats.gold);
    v.position.set(Math.cos(a) * (radius + 0.45), Math.sin(a) * (radius + 0.45), 0);
    v.rotation.z = a - Math.PI / 2;
    outer.add(v);
  }
  g.add(outer);

  const inner = new THREE.Group();
  inner.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.11, 7, 26), mats.gold));
  inner.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mats.accent));
  g.add(inner);

  if (animated) {
    animated.push({ obj: outer, speed: 0.72, kind: 'spinZ', baseY: 0, phase });
    animated.push({ obj: inner, speed: -1.15, kind: 'spinY', baseY: 0, phase: phase + 0.8 });
  }
  return g;
}

/**
 * Builds a grand triple counter-rotating horizontal gilded celestial astrolabe
 * ring with 12 pendant glowing star-lanterns (wrapped in pivot groups so spinY
 * remains perfectly flat overhead in Swarga Tempest).
 */
export function buildSkyAstrolabe(
  outerRadius: number,
  mats: TempleMaterialSet,
  animated?: TempleAnimSpec[]
): THREE.Group {
  const g = new THREE.Group();

  const makeFlatRing = (r: number, tube: number, mat: THREE.Material, yOff: number, segs: number, speed: number, lanterns: number) => {
    const pivot = new THREE.Group();
    pivot.position.y = yOff;
    const torus = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, segs), mat);
    torus.rotation.x = Math.PI / 2;
    pivot.add(torus);
    for (let i = 0; i < lanterns; i++) {
      const a = (i / lanterns) * Math.PI * 2;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 5), mats.gold);
      rod.position.set(Math.cos(a) * r, -0.7, Math.sin(a) * r);
      pivot.add(rod);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mats.accent);
      star.position.set(Math.cos(a) * r, -1.55, Math.sin(a) * r);
      pivot.add(star);
    }
    g.add(pivot);
    if (animated) {
      animated.push({ obj: pivot, speed, kind: 'spinY', baseY: yOff, phase: lanterns });
    }
  };

  makeFlatRing(outerRadius, 0.36, mats.gold, 0, 56, 0.14, 12);
  makeFlatRing(outerRadius * 0.74, 0.24, mats.accent, 1.15, 48, -0.22, 8);
  makeFlatRing(outerRadius * 0.48, 0.18, mats.gold, 2.1, 36, 0.34, 4);
  return g;
}
