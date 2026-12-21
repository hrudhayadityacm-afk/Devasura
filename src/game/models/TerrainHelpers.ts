import * as THREE from 'three';
import {
  getTerrainBumpTexture,
  getTerrainRoughnessTexture,
  type TerrainTextureVariant,
} from '../rendering/ProceduralTextures';
import { createTaperedTubeGeometry, weldSphereSeamNormals } from './SculptHelpers';

/**
 * Modular, deterministic 3D terrain & natural-formation builders for DEVASURA.
 * Produces polar-ring horizon landscapes, ridged crags, columnar basalt spires,
 * floating temple islets, branching coral reefs, stylized sacred flora, and
 * terrain-grounded InstancedMesh scatters — with zero external assets and
 * mathematically verified outward normals.
 */

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-8) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic Park-Miller LCG returning values in [0, 1). */
export function createTerrainRng(seedInit: number): () => number {
  let seed = (Math.floor(seedInit) >>> 0) % 2147483647;
  if (seed === 0) seed = 1337;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Deterministic 2D integer hash returning values in [0, 1]. */
export function hash2D(ix: number, iz: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Smooth 2D value noise in [0, 1]. */
export function noise2D(x: number, z: number, seed = 0): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

/** Multi-octave fractional Brownian motion normalized to [0, 1]. */
export function fbm2D(x: number, z: number, octaves = 4, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * freq, z * freq, seed + i * 31) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/** Ridged multifractal noise normalized to [0, 1] for sharp mountain crests & crags. */
export function ridgedFbm2D(x: number, z: number, octaves = 4, seed = 0): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  let weight = 1;
  for (let i = 0; i < octaves; i++) {
    const n = noise2D(x * freq, z * freq, seed + i * 53);
    let signal = 1 - Math.abs(n * 2 - 1);
    signal = signal * signal * weight;
    weight = clamp(signal * 1.4, 0.25, 1.0);
    sum += signal * amp;
    norm += amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Shortest unsigned angular distance in [0, PI]. */
export function angularDistance(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

export interface RadialTerrainOptions {
  /** Inner starting radius (usually slightly inside arena plinth skirt). */
  innerRadius: number;
  /** Outer horizon radius (e.g. 245). */
  outerRadius: number;
  /** Radius where the gentle collar begins sloping into natural terrain. */
  flatRadius: number;
  /** Baseline Y height of the collar around the arena (below y = 0 floor). */
  baseY?: number;
  /** Optional recessed moat trench between moatInnerRadius and moatOuterRadius. */
  moatInnerRadius?: number;
  moatOuterRadius?: number;
  moatDepth?: number;
  /** Broad rolling hill noise amplitude. */
  hillAmp?: number;
  hillFreq?: number;
  /** Surrounding ridged mountain amphitheater parameters. */
  ridgeStartRadius?: number;
  ridgePeakRadius?: number;
  ridgeHeight?: number;
  ridgeFreq?: number;
  /** Optional cliff drop-off for sky-island realms (negative Y past flatRadius). */
  dropOffDepth?: number;
  dropOffEndRadius?: number;
  /** Optional terrace quantization count (0 = smooth). */
  terraceSteps?: number;
  terraceStrength?: number;
  /** Angles (radians, matching atan2(z, x)) where tall ridges are dipped to frame landmarks/camera. */
  vistaClearances?: Array<{ angle: number; halfWidth: number; keepFactor?: number }>;
  /** Polar mesh resolution. */
  angularSegments?: number;
  ringSegments?: number;
  /** World-space UV density multiplier (keeps shared textures at repeat 1,1). */
  uvScale?: number;
  seed?: number;
  /** Vertex-color elevation/slope palette. */
  lowColor: string;
  baseColor: string;
  slopeColor: string;
  peakColor: string;
  moatColor?: string;
}

export interface RadialTerrainResult {
  geometry: THREE.BufferGeometry;
  sampleHeight: (x: number, z: number) => number;
  sampleSlope: (x: number, z: number) => number;
}

/**
 * Builds a seamless polar-ring terrain mesh with dense near-field detail,
 * optional moat trench or sky-abyss drop-off, terraced slopes, ridged mountain
 * amphitheater, vista clearance gaps, welded wrap normals, and slope/elevation
 * vertex colors. Returns `sampleHeight` so props sit flush on the surface.
 */
export function createRadialTerrainGeometry(
  opts: RadialTerrainOptions
): RadialTerrainResult {
  const {
    innerRadius,
    outerRadius,
    flatRadius,
    baseY = -0.65,
    moatInnerRadius = 0,
    moatOuterRadius = 0,
    moatDepth = 0,
    hillAmp = 6,
    hillFreq = 0.018,
    ridgeStartRadius = flatRadius + 28,
    ridgePeakRadius = outerRadius * 0.78,
    ridgeHeight = 42,
    ridgeFreq = 0.013,
    dropOffDepth = 0,
    dropOffEndRadius = flatRadius + 36,
    terraceSteps = 0,
    terraceStrength = 0.45,
    vistaClearances = [],
    angularSegments = 96,
    ringSegments = 48,
    uvScale = 0.045,
    seed = 101,
    lowColor,
    baseColor,
    slopeColor,
    peakColor,
    moatColor,
  } = opts;

  const hasMoat = moatDepth > 0 && moatOuterRadius > moatInnerRadius;

  const evalVista = (ang: number): number => {
    let factor = 1;
    for (let i = 0; i < vistaClearances.length; i++) {
      const vc = vistaClearances[i];
      const d = angularDistance(ang, vc.angle);
      if (d < vc.halfWidth) {
        const keep = vc.keepFactor ?? 0.28;
        const blend = smoothstep(0, vc.halfWidth, d);
        factor = Math.min(factor, lerp(keep, 1, blend));
      }
    }
    return factor;
  };

  const sampleHeight = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    let y = baseY;

    // Smooth moat depression
    if (hasMoat) {
      const mid = (moatInnerRadius + moatOuterRadius) * 0.5;
      const half = (moatOuterRadius - moatInnerRadius) * 0.5;
      const dist = Math.abs(r - mid);
      if (dist < half + 3.5) {
        const m = 1 - smoothstep(half * 0.52, half + 3.5, dist);
        y -= m * moatDepth;
      }
    }

    // Optional abyssal drop-off (for floating sky realms)
    if (dropOffDepth > 0) {
      const dropT = smoothstep(flatRadius - 1, dropOffEndRadius, r);
      y -= dropT * dropOffDepth;
    }

    // Rolling mid-field hills
    const outerMask = smoothstep(flatRadius, flatRadius + 24, r);
    const hills = (fbm2D(x * hillFreq, z * hillFreq, 4, seed) - 0.36) * hillAmp * 2;
    let relief = hills * outerMask;

    // Surrounding ridged amphitheater peaks
    if (ridgeHeight > 0) {
      const rise = smoothstep(ridgeStartRadius, ridgePeakRadius, r);
      const outerFade = 1 - smoothstep(outerRadius * 0.88, outerRadius, r) * 0.35;
      const ridge = ridgedFbm2D(x * ridgeFreq + 11.3, z * ridgeFreq - 7.1, 4, seed + 77);
      const broad = fbm2D(x * ridgeFreq * 0.45, z * ridgeFreq * 0.45, 3, seed + 141);
      const vista = evalVista(ang);
      relief += (ridge * 0.78 + broad * 0.32) * ridgeHeight * rise * outerFade * vista;
    }

    // Optional stepped mesa / alpine terracing
    if (terraceSteps > 1 && relief > 0.5) {
      const stepH = Math.max(1.5, (ridgeHeight + hillAmp) / terraceSteps);
      const q = Math.floor(relief / stepH) * stepH;
      const frac = (relief - q) / stepH;
      const stepped = q + smoothstep(0.68, 0.96, frac) * stepH;
      relief = lerp(relief, stepped, terraceStrength * outerMask);
    }

    // Never protrude above y = -0.32 right next to the arena plinth skirt
    const skirtGuard = smoothstep(innerRadius, innerRadius + 6.5, r);
    y += relief * skirtGuard;
    if (r < innerRadius + 3.5) {
      y = Math.min(y, baseY + 0.15);
    }
    return y;
  };

  const sampleSlope = (x: number, z: number): number => {
    const eps = 1.25;
    const hx = sampleHeight(x + eps, z) - sampleHeight(x - eps, z);
    const hz = sampleHeight(x, z + eps) - sampleHeight(x, z - eps);
    const grad = Math.hypot(hx, hz) / (eps * 2);
    return 1 / Math.sqrt(1 + grad * grad); // ny (1 = flat, 0 = vertical)
  };

  const stride = angularSegments + 1;
  const ringCount = ringSegments + 1;
  const vertCount = stride * ringCount;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let ri = 0; ri < ringCount; ri++) {
    const t = ri / ringSegments;
    // Concentrate vertex density near the playable sanctuary & moat edge
    const warped = Math.pow(t, 1.58);
    const rad = lerp(innerRadius, outerRadius, warped);
    for (let ai = 0; ai < stride; ai++) {
      const u = ai / angularSegments;
      const ang = u * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const y = sampleHeight(x, z);
      const idx = ri * stride + ai;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = x * uvScale;
      uvs[idx * 2 + 1] = z * uvScale;
    }
  }

  // CCW upward-facing triangles: (d - a) x (b - a) = (0, +1, 0)
  for (let ri = 0; ri < ringSegments; ri++) {
    for (let ai = 0; ai < angularSegments; ai++) {
      const a = ri * stride + ai;
      const b = (ri + 1) * stride + ai;
      const c = (ri + 1) * stride + (ai + 1);
      const d = ri * stride + (ai + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld wrap-around seam normals (ai = 0 and ai = angularSegments)
  const nrm = geo.attributes.normal;
  for (let ri = 0; ri < ringCount; ri++) {
    const i0 = ri * stride;
    const i1 = i0 + angularSegments;
    const nx = nrm.getX(i0) + nrm.getX(i1);
    const ny = nrm.getY(i0) + nrm.getY(i1);
    const nz = nrm.getZ(i0) + nrm.getZ(i1);
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      nrm.setXYZ(i0, nx / len, ny / len, nz / len);
      nrm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
  }
  nrm.needsUpdate = true;

  // Bake elevation, slope, moat-scorch, and crevice AO into vertex colors
  const cLow = new THREE.Color(lowColor);
  const cBase = new THREE.Color(baseColor);
  const cSlope = new THREE.Color(slopeColor);
  const cPeak = new THREE.Color(peakColor);
  const cMoat = moatColor ? new THREE.Color(moatColor) : cLow;
  const col = new THREE.Color();

  const maxRef = Math.max(8, ridgeHeight * 0.72 + hillAmp);
  for (let i = 0; i < vertCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = clamp(nrm.getY(i), 0, 1);
    const r = Math.hypot(x, z);

    const relH = y - baseY;
    const lowT = smoothstep(2.0, -Math.max(3.5, moatDepth + 2), relH);
    const peakT = smoothstep(maxRef * 0.42, maxRef * 0.96, relH);
    const slopeT = smoothstep(0.86, 0.56, ny);
    const micro = (fbm2D(x * 0.055, z * 0.055, 2, seed + 303) - 0.5) * 0.14;

    col.copy(cBase).lerp(cLow, lowT * 0.85);
    col.lerp(cSlope, slopeT * 0.82);
    col.lerp(cPeak, peakT * (0.45 + 0.55 * ny));

    if (hasMoat) {
      const mid = (moatInnerRadius + moatOuterRadius) * 0.5;
      const half = (moatOuterRadius - moatInnerRadius) * 0.5;
      const m = 1 - smoothstep(half * 0.45, half + 2.5, Math.abs(r - mid));
      col.lerp(cMoat, m * 0.92);
    }

    // Subtle darkening right under the temple plinth wall for grounded contact AO
    const skirtAo = lerp(0.68, 1.0, smoothstep(innerRadius, innerRadius + 6.5, r));
    const shade = clamp((1 + micro) * skirtAo, 0.45, 1.15);
    colors[i * 3] = clamp(col.r * shade, 0, 1.2);
    colors[i * 3 + 1] = clamp(col.g * shade, 0, 1.2);
    colors[i * 3 + 2] = clamp(col.b * shade, 0, 1.2);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { geometry: geo, sampleHeight, sampleSlope };
}

export interface CragRockOptions {
  radius?: number;
  height?: number;
  /** 0 = jagged sharp spire, 1 = flat-topped mesa/butte. */
  flatTop?: number;
  /** Horizontal strata ledge intensity (0..1). */
  strata?: number;
  /** Radial irregularity / cragginess (0..1). */
  jaggedness?: number;
  widthSegs?: number;
  heightSegs?: number;
  seed?: number;
}

/**
 * Builds a layered, organically fractured cliff crag or monolith spire resting at y = 0,
 * with welded seam normals and baked vertical/crevice vertex-color AO (safe for tinting
 * via `material.color` or `InstancedMesh.setColorAt` when `vertexColors: true`).
 */
export function createCragRockGeometry(opts: CragRockOptions = {}): THREE.BufferGeometry {
  const {
    radius = 4.2,
    height = 14,
    flatTop = 0.12,
    strata = 0.42,
    jaggedness = 0.48,
    widthSegs = 14,
    heightSegs = 12,
    seed = 17,
  } = opts;

  const geo = new THREE.SphereGeometry(1, widthSegs, heightSegs, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const t = 0.5 * (1 + ny); // 0 bottom .. 1 crown
    const ang = Math.atan2(nz, nx);
    const rHoriz = Math.sqrt(Math.max(1e-8, nx * nx + nz * nz));
    const ux = nx / rHoriz;
    const uz = nz / rHoriz;

    const capBot = smoothstep(0.0, 0.06, t);
    const capTop = smoothstep(1.0, flatTop > 0.4 ? 0.9 : 0.96, t);
    const cap = capBot * capTop;

    // Taper smoothly from flared talus skirt to spire or mesa crown
    const topRatio = lerp(0.14, 0.72, flatTop);
    const flare = Math.pow(1 - t, 2.2) * 0.28;
    let r = radius * (lerp(1.0, topRatio, Math.pow(t, 0.85)) + flare);

    // Directional angular fracture lobes + ridged geological ribs
    const n1 = ridgedFbm2D(ux * 1.9 + t * 0.7, uz * 1.9 - t * 0.5, 3, seed);
    const n2 = Math.sin(ang * 3 + seed * 0.7 + t * 1.4) * 0.14 + Math.cos(ang * 5 - t * 2.1) * 0.08;
    r *= 1 + (n1 - 0.45) * jaggedness * 0.95 + n2 * jaggedness;

    // Stepped horizontal sedimentary strata ledges
    if (strata > 0) {
      const band = Math.sin(t * Math.PI * 9 + n1 * 1.8);
      const ledge = Math.sign(band) * Math.pow(Math.abs(band), 0.55);
      r *= 1 + ledge * 0.11 * strata;
    }

    let y = t * height;
    if (t > 0.88) {
      const crownNoise = (noise2D(ux * 2.2, uz * 2.2, seed + 19) - 0.5) * height * 0.08 * (1 - flatTop * 0.75);
      y += crownNoise * smoothstep(0.88, 1.0, t);
    }
    // Slight lean for organic natural silhouette
    const leanX = Math.sin(seed * 1.3) * t * radius * 0.14;
    const leanZ = Math.cos(seed * 1.9) * t * radius * 0.14;

    pos.setXYZ(i, ux * r * cap + leanX, y - height * 0.03, uz * r * cap + leanZ);

    // Baked AO: dark rooted base, lighter sunlit shoulder/crest, shaded strata crevices
    const baseAo = lerp(0.56, 1.04, smoothstep(0.0, 0.42, t));
    const crestLift = smoothstep(0.68, 1.0, t) * 0.12;
    const strataAo = strata > 0 ? Math.sin(t * Math.PI * 9 + n1 * 1.8) * 0.06 * strata : 0;
    const ao = clamp(baseAo + crestLift + strataAo, 0.46, 1.12);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.99;
    colors[i * 3 + 2] = ao * 0.98;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, widthSegs, heightSegs);
  return geo;
}

/**
 * Builds a fractured hexagonal columnar basalt prism resting at y = 0 with a
 * subtly beveled, angled fracture crown and vertical vertex-color AO.
 */
export function createBasaltColumnGeometry(
  radius = 1.6,
  height = 10,
  tiltSlope = 0.22,
  sides = 6
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.94, radius, height, sides, 4, false);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp(y / height, 0, 1);

    // Subtle angled fracture plane at crown
    if (t > 0.72) {
      const k = smoothstep(0.72, 1.0, t);
      y += (x * 0.65 + z * 0.35) * tiltSlope * k;
    }
    // Slight stepped horizontal joint ring near mid-height
    const joint = Math.abs(t - 0.52) < 0.06 ? 0.97 : 1.0;
    pos.setXYZ(i, x * joint, y, z * joint);

    const ao = clamp(lerp(0.58, 1.06, smoothstep(0.0, 0.38, t)) + (t > 0.96 ? 0.06 : 0), 0.5, 1.12);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao * 1.02;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a floating celestial islet with a flat walkable terrace crown at y = 0
 * and a jagged, tapered inverted-stalactite crag hanging down to y = -depth.
 */
export function createFloatingIsletGeometry(
  radius = 6.5,
  depth = 10.5,
  seed = 41
): THREE.BufferGeometry {
  const segU = 18;
  const segV = 12;
  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const rHoriz = Math.sqrt(Math.max(1e-8, nx * nx + nz * nz));
    const ux = nx / rHoriz;
    const uz = nz / rHoriz;
    const t = 0.5 * (1 + ny); // 0 bottom stalactite tip .. 1 top terrace

    const edgeNoise = 0.8 + ridgedFbm2D(ux * 1.8, uz * 1.8, 3, seed) * 0.38;
    let x: number;
    let y: number;
    let z: number;
    let ao: number;

    if (t >= 0.62) {
      // Gently beveled flat top terrace around y = 0
      const k = (t - 0.62) / 0.38;
      const rad = radius * edgeNoise * (1 - k * k);
      const lip = Math.sin(k * Math.PI) * 0.28;
      x = ux * rad;
      z = uz * rad;
      y = -0.35 * (1 - k) + lip * 0.3;
      ao = lerp(0.92, 1.08, k);
    } else {
      // Tapered craggy underside with hanging rock ribs
      const k = t / 0.62; // 0 tip .. 1 rim
      const capBot = smoothstep(0.0, 0.08, k);
      const rib = 0.72 + ridgedFbm2D(ux * 2.6 + k * 0.9, uz * 2.6 - k * 0.6, 3, seed + 23) * 0.55;
      const rad = radius * edgeNoise * Math.pow(k, 0.72) * lerp(0.75, 1.04, k) * rib * capBot;
      x = ux * rad;
      z = uz * rad;
      y = lerp(-depth, -0.35, Math.pow(k, 0.82));
      ao = lerp(0.42, 0.86, smoothstep(0.0, 0.85, k));
    }

    pos.setXYZ(i, x, y, z);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * (t >= 0.62 ? 1.02 : 0.98);
    colors[i * 3 + 2] = ao * (t >= 0.62 ? 0.98 : 1.02);
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

/**
 * Builds an organic branching coral reef cluster using smooth tapered curves
 * (for Varuna's Cosmic Ocean sanctuary), rooted at y = 0.
 */
export function buildCoralCluster(
  coralMat: THREE.Material,
  tipMat: THREE.Material,
  scale = 1,
  seed = 7
): THREE.Group {
  const g = new THREE.Group();
  const rand = createTerrainRng(seed);
  const branches = 4 + Math.floor(rand() * 2);

  for (let b = 0; b < branches; b++) {
    const a = (b / branches) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const h = (5.2 + rand() * 5.4) * scale;
    const spread = (1.6 + rand() * 1.8) * scale;
    const r0 = (0.58 + rand() * 0.28) * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.35 * scale, 0, Math.sin(a) * 0.35 * scale),
      new THREE.Vector3(Math.cos(a) * spread * 0.45, h * 0.38, Math.sin(a) * spread * 0.45),
      new THREE.Vector3(Math.cos(a + 0.22) * spread * 0.85, h * 0.72, Math.sin(a + 0.22) * spread * 0.85),
      new THREE.Vector3(Math.cos(a - 0.08) * spread, h, Math.sin(a - 0.08) * spread),
    ]);
    const mesh = new THREE.Mesh(
      createTaperedTubeGeometry(curve, 10, r0, r0 * 0.22, 7, { ridgeAmp: r0 * 0.14, ridgeFreq: 6 }),
      coralMat
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Small glowing polyp bulb or side fork on larger branches
    const tip = curve.getPointAt(1);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.34, 7, 6), tipMat);
    bulb.position.copy(tip);
    g.add(bulb);

    if (b % 2 === 0) {
      const mid = curve.getPointAt(0.55);
      const sideA = a + (b % 4 === 0 ? 0.9 : -0.9);
      const fork = new THREE.CatmullRomCurve3([
        mid.clone(),
        mid.clone().add(new THREE.Vector3(Math.cos(sideA) * spread * 0.4, h * 0.16, Math.sin(sideA) * spread * 0.4)),
        mid.clone().add(new THREE.Vector3(Math.cos(sideA) * spread * 0.65, h * 0.32, Math.sin(sideA) * spread * 0.65)),
      ]);
      g.add(new THREE.Mesh(createTaperedTubeGeometry(fork, 6, r0 * 0.48, r0 * 0.16, 6), coralMat));
    }
  }

  return g;
}

/**
 * Builds a stylized layered sacred cypress / temple canopy tree (for dawn_meadow,
 * alakapuri_gold, and wind_spire), rooted at y = 0 with muted organic shading.
 */
export function buildSacredTree(
  barkMat: THREE.Material,
  foliageMat: THREE.Material,
  variant: 'cypress' | 'banyan' = 'cypress',
  scale = 1,
  seed = 11
): THREE.Group {
  const g = new THREE.Group();
  const rand = createTerrainRng(seed);

  if (variant === 'cypress') {
    const trunkH = 2.6 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, trunkH, 7),
      barkMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const r = lerp(1.45, 0.52, t) * scale;
      const h = lerp(2.6, 2.0, t) * scale;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), foliageMat);
      cone.position.set(
        (rand() - 0.5) * 0.12 * scale,
        trunkH * 0.85 + i * 1.45 * scale + h * 0.35,
        (rand() - 0.5) * 0.12 * scale
      );
      cone.rotation.y = rand() * Math.PI;
      cone.castShadow = true;
      g.add(cone);
    }
  } else {
    const trunkH = 3.4 * scale;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.4 * scale, trunkH * 0.5, (rand() - 0.5) * 0.4 * scale),
      new THREE.Vector3(0, trunkH, 0),
    ]);
    const trunk = new THREE.Mesh(
      createTaperedTubeGeometry(trunkCurve, 6, 0.56 * scale, 0.28 * scale, 7),
      barkMat
    );
    trunk.castShadow = true;
    g.add(trunk);

    // Wide organic multi-lobe banyan crown
    const puffs = 5;
    for (let i = 0; i < puffs; i++) {
      const a = (i / (puffs - 1)) * Math.PI * 2 + rand() * 0.5;
      const isTop = i === 0;
      const dist = isTop ? 0 : (1.55 + rand() * 0.6) * scale;
      const rad = (isTop ? 2.15 : 1.55 + rand() * 0.45) * scale;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), foliageMat);
      puff.scale.set(1.18, 0.68, 1.12);
      puff.position.set(
        Math.cos(a) * dist,
        trunkH + (isTop ? 1.45 : 0.72 + rand() * 0.4) * scale,
        Math.sin(a) * dist
      );
      puff.castShadow = true;
      g.add(puff);
    }
  }

  return g;
}

/**
 * Builds a clean smooth annular ring surface for glowing lava moats, magma chasms,
 * or sacred reflection pools with upward-facing normals.
 */
export function createMoatRingMesh(opts: {
  innerRadius: number;
  outerRadius: number;
  y: number;
  material: THREE.Material;
  segments?: number;
}): THREE.Mesh {
  const geo = new THREE.RingGeometry(opts.innerRadius, opts.outerRadius, opts.segments ?? 72, 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, opts.material);
  mesh.position.y = opts.y;
  return mesh;
}

export interface ScatterPropsOptions {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  count: number;
  minRadius: number;
  maxRadius: number;
  minScale: number;
  maxScale: number;
  /** Optional height multiplier range relative to horizontal scale. */
  heightRatioRange?: [number, number];
  /** Vertical embed offset so bases sink cleanly into sloped terrain. */
  sinkOffset?: number;
  /** Optional terrain height sampler; if omitted, sits at `fixedY`. */
  sampleHeight?: (x: number, z: number) => number;
  fixedY?: number;
  /** Optional tilt alignment toward terrain normal (0 = upright, 1 = full normal). */
  maxTiltRad?: number;
  /** Angular sectors (radians, atan2(z, x)) to leave clear (e.g. north landmark / camera lane). */
  exclusionAngles?: Array<{ angle: number; halfWidth: number; maxRadius?: number }>;
  /** Optional base hex + HSL jitter for `setColorAt`. Use `color: '#ffffff'` on `material`. */
  colorHex?: string;
  colorJitterHSL?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  seed?: number;
}

const _dummy = new THREE.Object3D();
const _instColor = new THREE.Color();

/**
 * Deterministically scatters an InstancedMesh in a radial ring band with angular
 * exclusion zones, non-uniform organic scaling, height sampling, and per-instance tinting.
 */
export function scatterInstancedProps(opts: ScatterPropsOptions): THREE.InstancedMesh {
  const {
    geometry,
    material,
    count,
    minRadius,
    maxRadius,
    minScale,
    maxScale,
    heightRatioRange = [0.85, 1.35],
    sinkOffset = -0.35,
    sampleHeight,
    fixedY = 0,
    maxTiltRad = 0.08,
    exclusionAngles = [],
    colorHex,
    colorJitterHSL = [0.015, 0.04, 0.07],
    castShadow = false,
    receiveShadow = false,
    seed = 202,
  } = opts;

  const rand = createTerrainRng(seed);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  const isExcluded = (ang: number, r: number): boolean => {
    for (let i = 0; i < exclusionAngles.length; i++) {
      const ex = exclusionAngles[i];
      if (ex.maxRadius !== undefined && r > ex.maxRadius) continue;
      if (angularDistance(ang, ex.angle) < ex.halfWidth) return true;
    }
    return false;
  };

  let placed = 0;
  let attempts = 0;
  const maxAttempts = count * 12;

  while (placed < count && attempts < maxAttempts) {
    attempts++;
    // Slightly stratified angle for balanced framing around the entire horizon
    const baseAng = (placed / count) * Math.PI * 2;
    const ang = baseAng + (rand() - 0.5) * ((Math.PI * 2) / Math.max(4, count) * 1.45);
    const radT = Math.sqrt(rand()); // uniform-ish area distribution
    const r = lerp(minRadius, maxRadius, radT);

    if (isExcluded(ang, r)) continue;

    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const sw = lerp(minScale, maxScale, rand());
    const sd = sw * lerp(0.82, 1.18, rand());
    const sh = sw * lerp(heightRatioRange[0], heightRatioRange[1], rand());
    const y = (sampleHeight ? sampleHeight(x, z) : fixedY) + sinkOffset * sh;

    _dummy.position.set(x, y, z);
    _dummy.rotation.set(
      (rand() - 0.5) * 2 * maxTiltRad,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 2 * maxTiltRad
    );
    _dummy.scale.set(sw, sh, sd);
    _dummy.updateMatrix();
    mesh.setMatrixAt(placed, _dummy.matrix);

    if (colorHex) {
      _instColor.set(colorHex).offsetHSL(
        (rand() - 0.5) * 2 * colorJitterHSL[0],
        (rand() - 0.5) * 2 * colorJitterHSL[1],
        (rand() - 0.5) * 2 * colorJitterHSL[2]
      );
      mesh.setColorAt(placed, _instColor);
    }
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export type TerrainProfileKind =
  | 'plateau'
  | 'meadow'
  | 'sky_islands'
  | 'volcanic'
  | 'ocean_islands'
  | 'basalt'
  | 'terrace'
  | 'solar_peaks'
  | 'crags'
  | 'cloud_peaks';

export interface HorizonTerrainOptions {
  profile: TerrainProfileKind;
  arenaRadius: number;
  groundColor: string;
  stoneColor: string;
  accentColor: string;
  hemiGroundColor: string;
  /** Optional moat surface material (lava for volcanic/crags, water for meadow/terrace). */
  moatMaterial?: THREE.Material;
  /** Outer moat radial offset beyond arenaRadius. Defaults to 9.2 (volcanic) or 6.4 (others). */
  moatOuterOffset?: number;
  /** Depth of recessed moat trench below terrain baseY. Defaults to 3.2 (lava) or 2.0 (water). */
  moatDepth?: number;
  /** Vertex tint color for recessed moat floor. */
  moatColor?: string;
  /** World Y height of the moat water/lava surface plane. */
  moatY?: number;
  seed?: number;
}

export interface HorizonTerrainResult {
  group: THREE.Group;
  sampleHeight: (x: number, z: number) => number;
  floatingIslets: Array<{ obj: THREE.Object3D; baseY: number; phase: number; speed: number }>;
}

/**
 * High-level modular composer building a cohesive surrounding landscape for a
 * sanctuary arena: sculpted polar-ring terrain (omitted for `ocean_islands`),
 * layered crag cliffs, basalt columns, scattered boulders, and floating islets.
 */
export function buildHorizonTerrain(opts: HorizonTerrainOptions): HorizonTerrainResult {
  const {
    profile,
    arenaRadius: R,
    groundColor,
    stoneColor,
    accentColor,
    hemiGroundColor,
    moatMaterial,
    moatOuterOffset: moatOuterOffsetOpt,
    moatDepth: moatDepthOpt,
    moatColor: moatColorOpt,
    moatY: moatYOpt,
    seed = 701,
  } = opts;

  const group = new THREE.Group();
  const floatingIslets: HorizonTerrainResult['floatingIslets'] = [];
  const baseC = new THREE.Color(hemiGroundColor);
  const stoneC = new THREE.Color(stoneColor);
  const groundC = new THREE.Color(groundColor);
  const accentC = new THREE.Color(accentColor);

  const hex = (c: THREE.Color) => `#${c.getHexString()}`;

  const textureVariant: TerrainTextureVariant =
    profile === 'meadow' || profile === 'terrace'
      ? 'meadow'
      : profile === 'volcanic' || profile === 'crags' || profile === 'basalt'
      ? 'volcanic'
      : profile === 'cloud_peaks' || profile === 'sky_islands'
      ? 'cloud'
      : profile === 'solar_peaks'
      ? 'sand'
      : 'rock';

  // Keep north landmark (-Z, -PI/2) and south diorama/spawn camera lane (+Z, +PI/2) cleanly framed
  const vistaClearances = [
    { angle: -Math.PI / 2, halfWidth: 0.38, keepFactor: 0.22 },
    { angle: Math.PI / 2, halfWidth: 0.42, keepFactor: 0.26 },
  ];
  const nearExclusions = [
    { angle: -Math.PI / 2, halfWidth: 0.34, maxRadius: R + 42 },
    { angle: Math.PI / 2, halfWidth: 0.32, maxRadius: R + 28 },
    { angle: 0, halfWidth: 0.16, maxRadius: R + 18 },
    { angle: Math.PI, halfWidth: 0.16, maxRadius: R + 18 },
  ];

  let sampleHeight: (x: number, z: number) => number = () => -1.4;
  const isLavaProfile = profile === 'volcanic' || profile === 'crags';
  const hasMoat = profile !== 'ocean_islands' && (isLavaProfile || Boolean(moatMaterial));
  const moatOuterOffset = moatOuterOffsetOpt ?? (profile === 'volcanic' ? 9.2 : isLavaProfile ? 6.4 : 7.8);
  const moatDepth = moatDepthOpt ?? (isLavaProfile ? 3.2 : 2.05);
  const moatSurfaceY = moatYOpt ?? (isLavaProfile ? -1.18 : -1.04);

  if (profile !== 'ocean_islands') {
    const isSky = profile === 'sky_islands' || profile === 'solar_peaks' || profile === 'cloud_peaks';
    const isMoat = hasMoat;
    const lowCol = baseC.clone().multiplyScalar(isSky ? 0.62 : 0.72);
    const midCol =
      profile === 'meadow'
        ? new THREE.Color('#3b4d33').lerp(groundC, 0.35)
        : profile === 'terrace'
        ? new THREE.Color('#364935').lerp(groundC, 0.45)
        : baseC.clone().lerp(groundC, 0.42);
    const slopeCol = stoneC.clone().lerp(baseC, 0.28);
    const peakCol =
      profile === 'cloud_peaks' || profile === 'terrace'
        ? stoneC.clone().lerp(new THREE.Color('#cbd5e1'), 0.38)
        : profile === 'solar_peaks'
        ? stoneC.clone().lerp(new THREE.Color('#d6a85a'), 0.32)
        : profile === 'volcanic' || profile === 'crags'
        ? stoneC.clone().lerp(new THREE.Color('#4a1d1f'), 0.35)
        : stoneC.clone().lerp(accentC, 0.14);

    const flatPad = isMoat
      ? Math.max(13, moatOuterOffset + 4.2)
      : profile === 'solar_peaks' || profile === 'cloud_peaks'
      ? 16
      : isSky
      ? 7
      : 11;
    const terrain = createRadialTerrainGeometry({
      innerRadius: R - 0.5,
      outerRadius: 248,
      flatRadius: R + flatPad,
      baseY: isSky ? -1.4 : -0.82,
      moatInnerRadius: isMoat ? R + 1.4 : 0,
      moatOuterRadius: isMoat ? R + moatOuterOffset : 0,
      moatDepth: isMoat ? moatDepth : 0,
      hillAmp: isSky ? 4.5 : profile === 'meadow' ? 8.5 : 6.2,
      hillFreq: profile === 'meadow' ? 0.015 : 0.02,
      ridgeStartRadius: R + (isSky ? 52 : 28),
      ridgePeakRadius: isSky ? 210 : 185,
      ridgeHeight:
        profile === 'crags'
          ? 64
          : profile === 'cloud_peaks' || profile === 'plateau'
          ? 56
          : profile === 'volcanic' || profile === 'basalt'
          ? 50
          : profile === 'terrace'
          ? 44
          : isSky
          ? 34
          : 30,
      ridgeFreq: profile === 'crags' ? 0.016 : 0.012,
      dropOffDepth: isSky ? 28 : 0,
      dropOffEndRadius: R + 38,
      terraceSteps:
        profile === 'terrace' ? 8 : profile === 'plateau' || profile === 'basalt' ? 5 : 0,
      terraceStrength: profile === 'terrace' ? 0.62 : 0.38,
      vistaClearances,
      angularSegments: 96,
      ringSegments: 48,
      uvScale: 0.04,
      seed,
      lowColor: hex(lowCol),
      baseColor: hex(midCol),
      slopeColor: hex(slopeCol),
      peakColor: hex(peakCol),
      moatColor: isMoat ? (moatColorOpt ?? (isLavaProfile ? '#2b0d0a' : '#0f2b2a')) : undefined,
    });
    sampleHeight = terrain.sampleHeight;

    const terrainMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      bumpMap: getTerrainBumpTexture(textureVariant),
      bumpScale: textureVariant === 'cloud' ? 0.25 : 0.55,
      roughnessMap: getTerrainRoughnessTexture(textureVariant),
      roughness: 1.0,
      metalness: profile === 'basalt' ? 0.14 : 0.05,
    });
    const terrainMesh = new THREE.Mesh(terrain.geometry, terrainMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    if (isMoat && moatMaterial) {
      group.add(
        createMoatRingMesh({
          innerRadius: R + 0.9,
          outerRadius: R + moatOuterOffset + 0.55,
          y: moatSurfaceY,
          material: moatMaterial,
          segments: 80,
        })
      );
    }
  }

  // Shared rock material (white base + vertexColors AO so setColorAt never double-darkens)
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    bumpMap: getTerrainBumpTexture(textureVariant === 'meadow' ? 'rock' : textureVariant),
    bumpScale: 0.42,
    roughnessMap: getTerrainRoughnessTexture(textureVariant === 'meadow' ? 'rock' : textureVariant),
    roughness: 1.0,
    metalness: profile === 'basalt' || profile === 'crags' ? 0.12 : 0.06,
  });

  // 1. Primary sculpted cliff monoliths / sea stacks / distant crags
  const cragGeoA = createCragRockGeometry({
    radius: 4.4,
    height: profile === 'meadow' ? 11 : profile === 'crags' ? 19 : 15,
    flatTop: profile === 'plateau' || profile === 'terrace' ? 0.48 : profile === 'meadow' ? 0.28 : 0.08,
    strata: profile === 'plateau' || profile === 'solar_peaks' ? 0.62 : 0.36,
    jaggedness: profile === 'crags' || profile === 'volcanic' ? 0.62 : 0.42,
    seed: seed + 13,
  });
  const isSkyProfile = profile === 'sky_islands' || profile === 'solar_peaks' || profile === 'cloud_peaks';
  if (!isSkyProfile) {
    const cragCount = profile === 'ocean_islands' ? 24 : 34;
    group.add(
      scatterInstancedProps({
        geometry: cragGeoA,
        material: rockMat,
        count: cragCount,
        minRadius: R + (profile === 'ocean_islands' ? 20 : 19),
        maxRadius: R + (profile === 'ocean_islands' ? 92 : 84),
        minScale: 0.72,
        maxScale: 1.75,
        heightRatioRange: [0.78, 1.48],
        sinkOffset: profile === 'ocean_islands' ? -0.95 : -0.55,
        sampleHeight: profile === 'ocean_islands' ? undefined : sampleHeight,
        fixedY: -1.1,
        maxTiltRad: 0.1,
        exclusionAngles: nearExclusions,
        colorHex: stoneColor,
        colorJitterHSL: [0.015, 0.05, 0.08],
        seed: seed + 29,
      })
    );

    // 2. Foreground grounded weathered boulders (medium detail layer)
    const boulderGeo = createCragRockGeometry({
      radius: 1.4,
      height: 1.6,
      flatTop: 0.52,
      strata: 0.24,
      jaggedness: 0.38,
      widthSegs: 10,
      heightSegs: 8,
      seed: seed + 47,
    });
    group.add(
      scatterInstancedProps({
        geometry: boulderGeo,
        material: rockMat,
        count: profile === 'ocean_islands' ? 18 : 28,
        minRadius: R + (hasMoat ? moatOuterOffset + 2.6 : 8.5),
        maxRadius: R + 32,
        minScale: 0.55,
        maxScale: 1.45,
        heightRatioRange: [0.52, 0.95],
        sinkOffset: -0.25,
        sampleHeight: profile === 'ocean_islands' ? undefined : sampleHeight,
        fixedY: -0.8,
        maxTiltRad: 0.18,
        exclusionAngles: nearExclusions,
        colorHex: hex(stoneC.clone().lerp(baseC, 0.22)),
        colorJitterHSL: [0.01, 0.04, 0.07],
        receiveShadow: true,
        seed: seed + 61,
      })
    );
  }

  // 3. Columnar basalt clusters for dramatic rocky/storm/underworld realms
  if (
    profile === 'plateau' ||
    profile === 'basalt' ||
    profile === 'volcanic' ||
    profile === 'crags'
  ) {
    const basaltGeo = createBasaltColumnGeometry(1.75, 11.5, 0.28, 6);
    group.add(
      scatterInstancedProps({
        geometry: basaltGeo,
        material: rockMat,
        count: profile === 'basalt' ? 42 : 24,
        minRadius: R + 13.5,
        maxRadius: R + 58,
        minScale: 0.65,
        maxScale: 1.65,
        heightRatioRange: [0.55, 1.55],
        sinkOffset: -0.6,
        sampleHeight,
        maxTiltRad: 0.04,
        exclusionAngles: nearExclusions,
        colorHex: hex(stoneC.clone().multiplyScalar(0.84)),
        colorJitterHSL: [0.01, 0.03, 0.06],
        seed: seed + 89,
      })
    );
  }

  // 4. Drifting terraced floating islets for celestial sky realms
  if (isSkyProfile) {
    const rand = createTerrainRng(seed + 113);
    const isletCount = profile === 'sky_islands' ? 10 : 8;
    const isletGeoA = createFloatingIsletGeometry(6.8, 11.5, seed + 127);
    const isletGeoB = createFloatingIsletGeometry(4.8, 8.8, seed + 151);
    const isletMat = new THREE.MeshStandardMaterial({
      color: stoneColor,
      vertexColors: true,
      bumpMap: getTerrainBumpTexture('rock'),
      bumpScale: 0.35,
      roughness: 0.88,
      metalness: 0.08,
    });
    for (let i = 0; i < isletCount; i++) {
      let ang = (i / isletCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      // Nudge clear of north landmark center axis
      if (angularDistance(ang, -Math.PI / 2) < 0.28) {
        ang += ang >= -Math.PI / 2 ? 0.32 : -0.32;
      }
      const dist = R + 22 + rand() * 52;
      const baseIsletY = -2 + rand() * 14;
      const s = 0.72 + rand() * 1.1;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(ang) * dist, baseIsletY, Math.sin(ang) * dist);
      holder.rotation.y = rand() * Math.PI * 2;
      const body = new THREE.Mesh(i % 2 === 0 ? isletGeoA : isletGeoB, isletMat);
      body.scale.set(s, s * (0.85 + rand() * 0.3), s);
      holder.add(body);
      group.add(holder);
      floatingIslets.push({
        obj: holder,
        baseY: baseIsletY,
        phase: i * 1.17,
        speed: 0.45 + rand() * 0.35,
      });
    }
  }

  return { group, sampleHeight, floatingIslets };
}

export interface CloudBankRingOptions {
  innerRadius: number;
  outerRadius: number;
  y: number;
  ySpread?: number;
  count?: number;
  colorHex: string;
  rimHex?: string;
  opacity?: number;
  seed?: number;
}

/**
 * Builds a slow-orbiting annular sea of soft, layered translucent cloud puffs
 * beneath celestial sky-realms (Wind Spire, Solar Skybridge, Swarga Tempest).
 * Uses white base material with per-instance colors so tinting never double-darkens.
 */
export function buildCloudBankRing(opts: CloudBankRingOptions): {
  pivot: THREE.Group;
  mesh: THREE.InstancedMesh;
} {
  const {
    innerRadius,
    outerRadius,
    y,
    ySpread = 5.5,
    count = 96,
    colorHex,
    rimHex,
    opacity = 0.72,
    seed = 404,
  } = opts;
  const rand = createTerrainRng(seed);
  const pivot = new THREE.Group();
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity,
    depthWrite: false,
    emissive: new THREE.Color(rimHex ?? colorHex),
    emissiveIntensity: 0.24,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const baseC = new THREE.Color(colorHex);
  const rimC = new THREE.Color(rimHex ?? colorHex);
  const tmpC = new THREE.Color();
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const t = rand();
    const r = lerp(innerRadius, outerRadius, Math.sqrt(t));
    const py = y + (rand() - 0.5) * 2 * ySpread;
    const sx = 9 + rand() * 14 + t * 8;
    const sy = 2.6 + rand() * 3.8;
    const sz = sx * (0.62 + rand() * 0.45);
    dummy.position.set(Math.cos(a) * r, py, Math.sin(a) * r);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    const mixT = clamp((py - (y - ySpread)) / Math.max(0.01, ySpread * 2), 0, 1);
    tmpC.copy(baseC).lerp(rimC, mixT * 0.85);
    mesh.setColorAt(i, tmpC);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  pivot.add(mesh);
  return { pivot, mesh };
}

/**
 * Generates a logarithmic-spiral sacred Shankha conch shell monolith geometry
 * rising vertically along +Y with outward normals and gentle vertex-color AO.
 */
export function createConchShellGeometry(height = 8.5, maxRadius = 2.1): THREE.BufferGeometry {
  const turns = 3.2;
  const pts: THREE.Vector3[] = [];
  const sampleCount = 34;
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount; // 0 = flared base aperture, 1 = sharp spire apex
    const ang = t * turns * Math.PI * 2;
    const swell = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.68) * (1 - t * 0.72);
    const orbitR = maxRadius * 0.48 * swell * (1 - t * 0.82);
    const py = t * height;
    pts.push(new THREE.Vector3(Math.cos(ang) * orbitR, py, Math.sin(ang) * orbitR));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = createTaperedTubeGeometry(curve, 36, maxRadius * 0.64, maxRadius * 0.08, 11, {
    ridgeAmp: maxRadius * 0.075,
    ridgeFreq: 9,
    taperCurve: 1.25,
    flattenN: 1.12,
    flattenB: 0.92,
  });
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ty = clamp(pos.getY(i) / Math.max(0.01, height), 0, 1);
    const shade = lerp(0.76, 1.0, Math.sqrt(ty));
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.99;
    colors[i * 3 + 2] = shade * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a faceted elongated hexagonal crystal spire cluster rising from a
 * small rocky cradle (for Alakapuri emerald vaults and Krauncha crimson ridges).
 */
export function buildCrystalCluster(
  gemMat: THREE.Material,
  baseMat: THREE.Material,
  scale = 1,
  seed = 77
): THREE.Group {
  const rand = createTerrainRng(seed);
  const g = new THREE.Group();
  const cradle = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.92 * scale, 0),
    baseMat
  );
  cradle.scale.set(1.18, 0.42, 1.12);
  cradle.position.y = 0.28 * scale;
  g.add(cradle);

  const spireCount = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < spireCount; i++) {
    const isHero = i === 0;
    const h = (isHero ? 2.8 : 1.3 + rand() * 1.6) * scale;
    const r = (isHero ? 0.42 : 0.2 + rand() * 0.19) * scale;
    const holder = new THREE.Group();
    const ang = (i / spireCount) * Math.PI * 2 + rand() * 0.4;
    const off = isHero ? 0 : (0.32 + rand() * 0.36) * scale;
    holder.position.set(Math.cos(ang) * off, 0.28 * scale, Math.sin(ang) * off);
    holder.rotation.y = ang;
    holder.rotation.z = isHero ? (rand() - 0.5) * 0.1 : -(0.22 + rand() * 0.42);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 1.06, h * 0.72, 6), gemMat);
    shaft.position.y = h * 0.36;
    holder.add(shaft);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.88, h * 0.34, 6), gemMat);
    tip.position.y = h * 0.72 + h * 0.17;
    holder.add(tip);

    g.add(holder);
  }
  return g;
}

/**
 * Builds a notched floating lily pad cradling a stylized blooming lotus blossom
 * (for Dawn Meadow reflecting lotus pools). Sits flat at local y = 0.
 */
export function buildFloatingLotusPad(
  padMat: THREE.Material,
  petalMat: THREE.Material,
  centerMat: THREE.Material,
  scale = 1,
  withFlower = true
): THREE.Group {
  const g = new THREE.Group();
  const padGeo = new THREE.CylinderGeometry(0.95 * scale, 0.92 * scale, 0.05 * scale, 16, 1, false, 0.25, Math.PI * 2 - 0.46);
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.02 * scale;
  g.add(pad);

  if (withFlower) {
    const outerGeo = new THREE.ConeGeometry(0.22 * scale, 0.56 * scale, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(outerGeo, petalMat);
      p.scale.set(1.0, 1.0, 0.38);
      p.position.set(Math.cos(a) * 0.24 * scale, 0.16 * scale, Math.sin(a) * 0.24 * scale);
      p.rotation.order = 'YXZ';
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = 0.92;
      g.add(p);
    }
    const innerGeo = new THREE.ConeGeometry(0.16 * scale, 0.44 * scale, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const p = new THREE.Mesh(innerGeo, petalMat);
      p.scale.set(0.95, 1.0, 0.42);
      p.position.set(Math.cos(a) * 0.12 * scale, 0.22 * scale, Math.sin(a) * 0.12 * scale);
      p.rotation.order = 'YXZ';
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = 0.48;
      g.add(p);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 6), centerMat);
    core.scale.set(1, 0.65, 1);
    core.position.y = 0.22 * scale;
    g.add(core);
  }
  return g;
}
