import * as THREE from 'three';

/**
 * Shared geometric & anatomical sculpting helpers for Devas, Asuras, and Vahanas.
 * Pure procedural BufferGeometry builders with mathematically outward-facing normals,
 * welded UV seams, and baked anatomical vertex-color ambient occlusion / blush zones.
 */

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gauss(x: number, s: number): number {
  const k = x / s;
  return Math.exp(-0.5 * k * k);
}

function gauss2(dx: number, dy: number, sx: number, sy: number): number {
  const a = dx / sx;
  const b = dy / sy;
  return Math.exp(-0.5 * (a * a + b * b));
}

/**
 * Averages computed vertex normals along the UV seam (col 0 and col widthSegs)
 * of a SphereGeometry so there is zero visible vertical shading crease.
 */
export function weldSphereSeamNormals(
  geo: THREE.BufferGeometry,
  widthSegs: number,
  heightSegs: number
): void {
  const nrm = geo.attributes.normal;
  if (!nrm) return;
  const stride = widthSegs + 1;
  for (let r = 0; r <= heightSegs; r++) {
    const i0 = r * stride;
    const i1 = i0 + widthSegs;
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
}

export interface TaperedTubeOptions {
  /** Optional radial ridge amplitude for organic horns, tusks, and elephant trunks. */
  ridgeAmp?: number;
  /** Number of sinusoidal rings along the full tube length. */
  ridgeFreq?: number;
  /** Exponent controlling how quickly radius tapers (1 = linear, <1 stays fuller longer, >1 narrows early). */
  taperCurve?: number;
  /** Adds a subtle rounded cap at the start. */
  capStart?: boolean;
  /** Adds a subtle pointed/rounded cap at the end. */
  capEnd?: boolean;
  /** Cross-section ellipse scale along normal N (default 1). Use <1 for flat ribbon-like hair locks. */
  flattenN?: number;
  /** Cross-section ellipse scale along binormal B (default 1). */
  flattenB?: number;
}

/**
 * Builds a smooth tapered, optionally ridged or elliptical tube along a 3D curve.
 * Uses right-handed Frenet frames (T x N = B) with outward CCW winding.
 */
export function createTaperedTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 8,
  opts: TaperedTubeOptions = {}
): THREE.BufferGeometry {
  const {
    ridgeAmp = 0,
    ridgeFreq = 10,
    taperCurve = 1,
    capStart = true,
    capEnd = true,
    flattenN = 1,
    flattenB = 1,
  } = opts;

  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const stride = radialSegments + 1;
  const ringCount = tubularSegments + 1;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const off = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    const eased = Math.pow(t, taperCurve);
    let r = lerp(radiusStart, radiusEnd, eased);
    if (ridgeAmp > 0) {
      const ridgeFade = Math.sin(Math.min(1, t * 1.05) * Math.PI) * (1 - t * 0.45);
      r = Math.max(0.001, r + Math.sin(t * Math.PI * 2 * ridgeFreq) * ridgeAmp * ridgeFade);
    }
    r = Math.max(0.001, r);

    for (let j = 0; j < stride; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta) * flattenN;
      const sin = Math.sin(theta) * flattenB;

      off.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z);
      nrm.copy(off).normalize();

      positions.push(pt.x + r * off.x, pt.y + r * off.y, pt.z + r * off.z);
      normals.push(nrm.x, nrm.y, nrm.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  if (capStart) {
    const startIdx = positions.length / 3;
    const p0 = curve.getPointAt(0);
    const t0 = frames.tangents[0];
    const r0 = Math.max(0.001, radiusStart);
    positions.push(p0.x - t0.x * r0 * 0.25, p0.y - t0.y * r0 * 0.25, p0.z - t0.z * r0 * 0.25);
    normals.push(-t0.x, -t0.y, -t0.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(j + 1, j, startIdx);
    }
  }

  if (capEnd) {
    const endIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    const t1 = frames.tangents[tubularSegments];
    const r1 = Math.max(0.001, radiusEnd);
    const tipExtend = radiusEnd <= 0.015 ? r1 * 1.4 : r1 * 0.4;
    positions.push(p1.x + t1.x * tipExtend, p1.y + t1.y * tipExtend, p1.z + t1.z * tipExtend);
    normals.push(t1.x, t1.y, t1.z);
    uvs.push(0.5, 1);
    const base = tubularSegments * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(base + j, base + j + 1, endIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a graceful wide tapered silk ribbon along a 3D curve.
 */
export function createRibbonGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  widthStart: number,
  widthEnd: number,
  twistRadians = 0,
  swallowtailDepth = 0
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const T = frames.tangents[i];
    const ang = t * twistRadians;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    side.set(c * B.x + s * N.x, c * B.y + s * N.y, c * B.z + s * N.z).normalize();

    const swell = 1 + Math.sin(t * Math.PI) * 0.22;
    const halfW = lerp(widthStart, widthEnd, t) * swell * 0.5;
    const centerPull = i === segments ? -swallowtailDepth : 0;

    positions.push(pt.x - side.x * halfW, pt.y - side.y * halfW, pt.z - side.z * halfW);
    uvs.push(0, t);

    positions.push(
      pt.x + T.x * centerPull + (c * N.x - s * B.x) * halfW * 0.14,
      pt.y + T.y * centerPull + (c * N.y - s * B.y) * halfW * 0.14,
      pt.z + T.z * centerPull + (c * N.z - s * B.z) * halfW * 0.14
    );
    uvs.push(0.5, t);

    positions.push(pt.x + side.x * halfW, pt.y + side.y * halfW, pt.z + side.z * halfW);
    uvs.push(1, t);
  }

  for (let i = 0; i < segments; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1);
    indices.push(r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2);
    indices.push(r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a LatheGeometry modulated with layered harmonic radial pleats (for silk dhotis).
 */
export function createPleatedLatheGeometry(
  points: THREE.Vector2[],
  radialSegments: number,
  pleatCount: number,
  pleatDepth: number
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(points, radialSegments);
  const pos = geo.attributes.position;
  const rows = points.length;
  for (let j = 0; j <= radialSegments; j++) {
    const angle = (j / radialSegments) * Math.PI * 2;
    // Layered organic drape: primary pleats + subtle secondary cloth ripple + fuller front gathering
    const frontGather = 0.8 + 0.55 * Math.pow(Math.max(0, Math.cos(angle - Math.PI * 0.5)), 2);
    const wave =
      (Math.sin(angle * pleatCount) * 0.72 +
        Math.sin(angle * pleatCount * 2 + 0.9) * 0.28) *
      frontGather;
    for (let i = 0; i < rows; i++) {
      const idx = j * rows + i;
      const t = i / Math.max(1, rows - 1);
      const amp = pleatDepth * (0.15 * t + 0.85 * t * t);
      const x = pos.getX(idx);
      const z = pos.getZ(idx);
      const r = Math.hypot(x, z);
      if (r > 0.0005) {
        const scale = (r + wave * amp) / r;
        pos.setX(idx, x * scale);
        pos.setZ(idx, z * scale);
      }
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted curved lotus petal mesh using beveled ExtrudeGeometry.
 */
export function createLotusPetalGeometry(
  width: number,
  height: number,
  depth = 0.016
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.65, height * 0.16, width * 0.56, height * 0.68, 0, height);
  shape.bezierCurveTo(-width * 0.56, height * 0.68, -width * 0.65, height * 0.16, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: depth * 0.28,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

// ---------------------------------------------------------------------------
// Parametric Anatomical Sculptors (Heads, Torsos, Necks, Limbs, Eyes, Hands)
// ---------------------------------------------------------------------------

export interface SculptedHeadOptions {
  radius?: number;
  isAsura?: boolean;
  jawWidth?: number; // 1 = normal noble, >1 broader/heavier (Kubera, Yama, Asura)
  browStrength?: number; // 1 = normal
  cheekboneStrength?: number; // 1 = normal
  widthSegs?: number;
  heightSegs?: number;
}

export interface HeadLandmarks {
  eyePos: THREE.Vector3; // positive-X eye center (mirror X for negative side)
  eyeRadius: number;
  browInner: THREE.Vector3;
  browMid: THREE.Vector3;
  browOuter: THREE.Vector3;
  foreheadPos: THREE.Vector3;
  noseTip: THREE.Vector3;
  mouthCenter: THREE.Vector3;
  chinPos: THREE.Vector3;
  earPos: THREE.Vector3;
  crownY: number;
}

/**
 * Creates a continuous, anatomically sculpted head (Deva or Asura) by deforming a
 * back-seamed SphereGeometry with cranial vault, temples, brow ridge, recessed orbits,
 * cheekbones, continuous nasal bridge & nostril wings, philtrum, mouth plane/cavity,
 * jaw angles, and chin — plus softly baked anatomical vertex-color AO & warmth.
 */
export function createSculptedHeadGeometry(opts: SculptedHeadOptions = {}): {
  geometry: THREE.BufferGeometry;
  landmarks: HeadLandmarks;
} {
  const R = opts.radius ?? 0.2;
  const isAsura = Boolean(opts.isAsura);
  const jawW = opts.jawWidth ?? (isAsura ? 1.18 : 1.0);
  const browS = opts.browStrength ?? 1.0;
  const cheekS = opts.cheekboneStrength ?? 1.0;
  const segU = opts.widthSegs ?? (isAsura ? 28 : 34);
  const segV = opts.heightSegs ?? (isAsura ? 24 : 28);

  // phiStart = -PI/2 puts the UV seam squarely on the back (-Z)
  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const evalPoint = (nx: number, ny: number, nz: number, outPos: THREE.Vector3, outCol?: [number, number, number]) => {
    const az = Math.atan2(nx, nz); // 0 = front (+Z), +-PI = back (-Z)
    const absAz = Math.abs(az);
    const front = smoothstep(-0.18, 0.36, nz);

    // Base cranial egg proportions (slightly elongated noble vault, fuller occiput)
    const lowerT = smoothstep(0.18, -0.82, ny);
    let sx = isAsura ? 0.96 : 0.91;
    let sy = isAsura ? 1.06 : 1.15;
    let sz = isAsura ? 1.02 : 1.0;

    // Gentle cranial parietal fullness above ears & recessed temples
    sx += 0.06 * gauss(ny - 0.38, 0.26) * smoothstep(0.55, 1.35, absAz);
    sx -= (isAsura ? 0.075 : 0.055) * gauss2(absAz - 1.08, ny - 0.28, 0.3, 0.22);

    // Rounded back occiput (skull extends cleanly behind neck)
    const backMask = smoothstep(1.3, 2.35, absAz);
    sz += (isAsura ? 0.1 : 0.12) * backMask * gauss(ny - 0.16, 0.34);
    // Tuck nape under occiput
    sz -= 0.18 * backMask * smoothstep(-0.15, -0.72, ny);

    // Taper smoothly toward mandible & chin
    const jawTaper = lerp(1.0, (isAsura ? 0.66 : 0.56) * jawW, lowerT * lowerT * 0.72 + lowerT * 0.28);
    sx *= jawTaper;

    // Defined gonial jaw corner (sides of lower jaw)
    sx += (isAsura ? 0.13 : 0.055) * jawW * gauss2(absAz - 0.92, ny + 0.44, 0.3, 0.22);

    // Slightly pull lower face slightly forward (human facial angle; prognathic for Asura)
    let x = nx * sx;
    let y = ny * sy;
    let z = nz * sz + (isAsura ? 0.14 : 0.065) * front * smoothstep(0.05, -0.75, ny);

    // Slightly steeper refined forehead
    z -= (isAsura ? 0.09 : 0.03) * front * smoothstep(0.28, 0.78, ny) * gauss(absAz, 0.72);
    // Soft frontal brow bossing
    z += 0.035 * front * gauss2(absAz, ny - 0.54, 0.55, 0.18);

    // Supraorbital brow ridge (serene subtle arch vs. heavy overhanging Asura ridge)
    const browArchY = isAsura
      ? 0.24 - 0.08 * gauss(absAz, 0.24) + 0.07 * gauss(absAz - 0.52, 0.22)
      : 0.26 + 0.045 * gauss(absAz - 0.4, 0.26);
    const browRidge =
      (isAsura ? 0.175 : 0.068) *
      browS *
      front *
      gauss2(ny - browArchY, Math.max(0, absAz - 0.14), 0.1, isAsura ? 0.42 : 0.34);
    z += browRidge;
    y += isAsura ? 0.015 * browRidge : 0;

    // Vertical glabella frown furrow (fierce on Asura)
    const glabella = gauss2(absAz, ny - 0.24, 0.075, 0.12) * front;
    z -= (isAsura ? 0.068 : 0.012) * glabella;

    // Recessed orbital eye sockets
    const eyeAz = isAsura ? 0.4 : 0.36;
    const eyeY = isAsura ? 0.09 : 0.095;
    const orbit = gauss2(absAz - eyeAz, ny - eyeY, isAsura ? 0.19 : 0.175, isAsura ? 0.105 : 0.1) * front;
    z -= (isAsura ? 0.19 : 0.125) * orbit;

    // Sculpted zygomatic cheekbones
    const cheek = gauss2(absAz - 0.64, ny + 0.07, 0.23, 0.13) * front * cheekS;
    z += (isAsura ? 0.11 : 0.062) * cheek;
    x += Math.sign(nx) * (isAsura ? 0.095 : 0.05) * cheek;

    // Soft buccal cheek hollow below cheekbones
    const buccal = gauss2(absAz - 0.56, ny + 0.34, 0.2, 0.14) * front;
    z -= (isAsura ? 0.065 : 0.032) * buccal;
    x -= Math.sign(nx) * (isAsura ? 0.045 : 0.022) * buccal;

    // Continuous sculpted nose (nasion dip -> aquiline bridge -> sculpted tip -> alar wings)
    const noseSpan = smoothstep(0.24, 0.08, ny) * smoothstep(-0.27, -0.14, ny);
    const bridgeWidth = isAsura ? 0.13 : 0.088;
    const bridgeRamp = lerp(0.32, 1.0, smoothstep(0.18, -0.15, ny));
    const noseBridge = gauss(absAz, bridgeWidth * lerp(0.82, 1.18, bridgeRamp)) * noseSpan * front;
    const noseProj = (isAsura ? 0.145 : 0.165) * noseBridge * bridgeRamp;
    z += noseProj;
    // Slight nasion indent between eyes
    z -= 0.024 * gauss2(absAz, ny - 0.16, 0.09, 0.06) * front;
    // Soft rounded nasal tip
    const tip = gauss2(absAz, ny + 0.16, isAsura ? 0.13 : 0.09, 0.062) * front;
    z += (isAsura ? 0.052 : 0.058) * tip;
    y -= 0.015 * tip;
    // Alar nostril wings
    const wingAz = isAsura ? 0.175 : 0.118;
    const alar = gauss2(absAz - wingAz, ny + 0.19, 0.065, 0.048) * front;
    z += (isAsura ? 0.072 : 0.048) * alar;
    x += Math.sign(nx) * (isAsura ? 0.036 : 0.018) * alar;
    // Subtle nostril undercut shadow cavity
    const nostrilPit = gauss2(absAz - wingAz * 0.72, ny + 0.235, 0.045, 0.03) * front;
    z -= 0.045 * nostrilPit;

    // Philtrum & oral mound (or recessed snarling mouth cavity for Asura)
    const philtrum = gauss2(absAz, ny + 0.295, 0.042, 0.055) * front;
    z -= 0.022 * philtrum;

    const mouthY = isAsura ? -0.41 : -0.39;
    const oralMound = gauss2(absAz, ny - mouthY, isAsura ? 0.34 : 0.25, 0.12) * front;
    const mouthCleft = gauss2(absAz, ny - mouthY, isAsura ? 0.29 : 0.2, isAsura ? 0.06 : 0.028) * front;
    if (isAsura) {
      z += 0.095 * oralMound;
      z -= 0.175 * mouthCleft;
      // Lateral muscular tusk-bulges on corners of lower jaw
      const tuskBulge = gauss2(absAz - 0.32, ny + 0.45, 0.11, 0.085) * front;
      z += 0.075 * tuskBulge;
    } else {
      z += 0.07 * oralMound;
      z -= 0.028 * mouthCleft;
    }

    // Mentolabial crease & sculpted chin
    const mentoFold = gauss2(absAz, ny + 0.54, 0.18, 0.055) * front;
    z -= (isAsura ? 0.05 : 0.038) * mentoFold;

    const chin = gauss2(absAz, ny + 0.7, isAsura ? 0.28 : 0.19, 0.13) * front;
    z += (isAsura ? 0.165 : 0.095) * chin;
    y -= (isAsura ? 0.05 : 0.06) * chin;

    // Softly flatten underside of chin/jaw so neck meets cleanly
    const underJaw = smoothstep(-0.62, -0.96, ny);
    y += 0.07 * underJaw * (1 - front * 0.55);

    outPos.set(x * R, y * R, z * R);

    if (outCol) {
      // Soft anatomical vertex-color AO + subtle facial temperature shift (warm cheeks/nose, cool-umber hollows)
      let ao = 1.0;
      ao -= (isAsura ? 0.34 : 0.24) * orbit;
      ao -= (isAsura ? 0.22 : 0.06) * glabella;
      ao -= 0.28 * nostrilPit;
      ao -= (isAsura ? 0.42 : 0.14) * mouthCleft;
      ao -= (isAsura ? 0.12 : 0.08) * mentoFold;
      ao -= (isAsura ? 0.1 : 0.06) * buccal;
      ao -= 0.18 * smoothstep(-0.55, -0.95, ny); // under-chin shadow
      ao -= 0.1 * gauss2(absAz - 1.08, ny - 0.28, 0.32, 0.22); // temples
      ao -= 0.12 * backMask * smoothstep(0.0, -0.65, ny); // nape
      // Subtle warm highlight lift on forehead, brow ridge, nose bridge, cheekbones, chin
      const hi =
        0.04 * gauss2(absAz, ny - 0.52, 0.45, 0.18) * front +
        (isAsura ? 0.055 : 0.03) * browRidge * 3.0 +
        0.045 * tip +
        0.04 * cheek +
        0.04 * chin;
      ao = clamp(ao + hi, 0.52, 1.08);

      // Subtle rose-warmth on cheeks, nose tip, and brow (more subtle on Asura)
      const blush =
        (gauss2(absAz - 0.54, ny + 0.06, 0.26, 0.15) * 0.65 +
          tip * 0.8 +
          gauss2(absAz, ny + 0.02, 0.22, 0.12) * 0.2) *
        front *
        (isAsura ? 0.06 : 0.075);

      outCol[0] = clamp(ao + blush * 0.85, 0.46, 1.12);
      outCol[1] = clamp(ao - blush * 0.22, 0.44, 1.08);
      outCol[2] = clamp(ao - blush * 0.38, 0.44, 1.08);
    }
  };

  const tmp = new THREE.Vector3();
  const col: [number, number, number] = [1, 1, 1];
  for (let i = 0; i < pos.count; i++) {
    evalPoint(pos.getX(i), pos.getY(i), pos.getZ(i), tmp, col);
    pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
    colors[i * 3] = col[0];
    colors[i * 3 + 1] = col[1];
    colors[i * 3 + 2] = col[2];
  }
  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);

  const sample = (az: number, ny: number): THREE.Vector3 => {
    const rHoriz = Math.sqrt(Math.max(0, 1 - ny * ny));
    const v = new THREE.Vector3();
    evalPoint(Math.sin(az) * rHoriz, ny, Math.cos(az) * rHoriz, v);
    return v;
  };

  const eyeSurf = sample(isAsura ? 0.4 : 0.36, isAsura ? 0.09 : 0.095);
  // Seat eyeball just inside the sculpted orbital cavity so upper lid & iris sit flush
  eyeSurf.z += R * (isAsura ? 0.038 : 0.045);

  const landmarks: HeadLandmarks = {
    eyePos: eyeSurf,
    eyeRadius: R * (isAsura ? 0.165 : 0.155),
    browInner: sample(0.14, isAsura ? 0.21 : 0.275),
    browMid: sample(isAsura ? 0.42 : 0.39, isAsura ? 0.28 : 0.31),
    browOuter: sample(0.68, isAsura ? 0.295 : 0.255),
    foreheadPos: sample(0, 0.42),
    noseTip: sample(0, -0.16),
    mouthCenter: sample(0, isAsura ? -0.41 : -0.39),
    chinPos: sample(0, -0.7),
    earPos: sample(1.48, 0.02),
    crownY: R * (isAsura ? 0.62 : 0.72),
  };

  return { geometry: geo, landmarks };
}

export interface SculptedTorsoOptions {
  height?: number;
  waistRadius?: number;
  chestRadius?: number;
  shoulderRadius?: number;
  depthScale?: number;
  isAsura?: boolean;
  isPortly?: boolean; // Kubera regal robust silhouette
  isArmored?: boolean; // Inflated anatomical Kavacha/cuirass shell
  muscleDef?: number; // 0..1.5
  widthSegs?: number;
  heightSegs?: number;
}

/**
 * Creates a continuous, anatomically sculpted torso spanning pelvis (y = 0) to
 * neck base (y = height), with sloping trapezius muscles, clavicles, suprasternal notch,
 * pectorals, sternum furrow, ribcage/serratus, natural abs/obliques, latissimus dorsi
 * V-taper, scapulae, and spinal groove — plus baked vertex-color anatomical AO.
 */
export function createSculptedTorsoGeometry(opts: SculptedTorsoOptions = {}): THREE.BufferGeometry {
  const H = opts.height ?? 0.62;
  const waistR = opts.waistRadius ?? 0.22;
  const chestR = opts.chestRadius ?? 0.33;
  const shR = opts.shoulderRadius ?? 0.36;
  const depthScale = opts.depthScale ?? 0.74;
  const isAsura = Boolean(opts.isAsura);
  const isPortly = Boolean(opts.isPortly);
  const isArmored = Boolean(opts.isArmored);
  const def = (opts.muscleDef ?? (isAsura ? 1.28 : isPortly ? 0.42 : 1.0)) * (isArmored ? 0.68 : 1.0);
  const segU = opts.widthSegs ?? (isAsura ? 28 : 34);
  const segV = opts.heightSegs ?? (isAsura ? 22 : 26);

  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const armorPad = isArmored ? 0.022 : 0;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const az = Math.atan2(nx, nz); // 0 front, +-PI/2 side, +-PI back
    const absAz = Math.abs(az);

    // Remap vertical coordinate for dense uniform rings through waist, chest, clavicles & traps
    const signedPow = Math.sign(ny) * Math.pow(Math.abs(ny), 0.74);
    const t = 0.5 * (1 + signedPow); // 0 bottom (pelvis) .. 1 top (neck base)
    const capBottom = smoothstep(0.0, 0.07, t);
    const capTop = smoothstep(1.0, 0.91, t);
    const cap = capBottom * capTop;

    const front = smoothstep(1.35, 0.55, absAz);
    const back = smoothstep(1.65, 2.45, absAz);
    const side = gauss(absAz - Math.PI * 0.5, 0.55);

    // Base lateral & depth silhouette profile
    let rx: number;
    if (t < 0.25) {
      rx = lerp(waistR * 1.02, waistR, t / 0.25);
    } else if (t < 0.7) {
      const k = (t - 0.25) / 0.45;
      rx = lerp(waistR, chestR, smoothstep(0, 1, k));
    } else if (t < 0.86) {
      const k = (t - 0.7) / 0.16;
      rx = lerp(chestR, shR, Math.sin(k * Math.PI * 0.5));
    } else {
      // Smooth trapezius slope into neck base
      const k = (t - 0.86) / 0.14;
      rx = lerp(shR, waistR * (isAsura ? 0.62 : 0.48), k * k * 0.75 + k * 0.25);
    }

    let rz = rx * depthScale;
    if (isPortly) {
      const belly = gauss(t - 0.34, 0.26);
      rx *= 1 + 0.2 * belly;
      rz *= 1 + 0.46 * belly * (0.45 + 0.55 * front);
    }

    // Natural subtle anatomical S-curve of human spine (lumbar lordosis, thoracic kyphosis)
    let zShift = Math.sin((t - 0.12) * Math.PI * 1.75) * (isAsura ? -0.022 : 0.016);
    if (isAsura) {
      // Aggressive hunched upper back
      zShift += smoothstep(0.55, 0.96, t) * 0.048;
      rz *= 1 + smoothstep(0.55, 0.9, t) * back * 0.26;
    }

    const rHoriz = Math.sqrt(Math.max(1e-8, nx * nx + nz * nz));
    const ux = nx / rHoriz;
    const uz = nz / rHoriz;

    let x = ux * (rx + armorPad) * cap;
    let z = uz * (rz + armorPad) * cap + zShift;
    let y = lerp(-0.04 * H, H * 1.04, t);

    // Sculpted trapezius rise on upper shoulders (back & sides sloping smoothly toward neck)
    const trap = gauss(t - 0.88, 0.1) * smoothstep(0.2, 0.85, absAz) * smoothstep(2.9, 1.5, absAz);
    y += trap * H * (isAsura ? 0.15 : 0.095) * (0.65 + 0.35 * back);

    // Anatomical surface relief (in radial meters scaled to chestR)
    const s = chestR;
    let dr = 0;
    let ao = 1.0;

    // Pectoralis major (fanning from sternum toward shoulder)
    const pec =
      gauss(absAz - 0.48, 0.36) *
      smoothstep(0.46, 0.62, t) *
      smoothstep(0.84, 0.72, t) *
      front;
    const pecUnderCrease =
      gauss(t - 0.51, 0.042) * gauss(absAz - 0.46, 0.36) * front;
    const sternum =
      gauss(absAz, 0.1) * smoothstep(0.42, 0.62, t) * smoothstep(0.88, 0.72, t) * front;
    dr += pec * 0.115 * s * def;
    dr -= sternum * 0.048 * s * def;
    dr -= pecUnderCrease * 0.022 * s * def;
    ao -= sternum * 0.18 * def;
    ao -= pecUnderCrease * 0.16 * def;
    ao += pec * 0.035;

    // Clavicles (collarbones) & suprasternal notch
    if (!isArmored) {
      const clavY = 0.84 + 0.025 * smoothstep(0.25, 0.9, absAz);
      const clav = gauss(t - clavY, 0.032) * smoothstep(0.08, 0.25, absAz) * smoothstep(1.12, 0.78, absAz) * front;
      const notch = gauss2(absAz, t - 0.84, 0.16, 0.045) * front;
      const infraClav = gauss(t - (clavY - 0.048), 0.03) * smoothstep(0.18, 0.45, absAz) * smoothstep(1.05, 0.75, absAz) * front;
      dr += clav * 0.038 * s;
      dr -= notch * 0.052 * s;
      ao -= notch * 0.18;
      ao -= infraClav * 0.09;
      ao += clav * 0.045;
    }

    // Rectus abdominis (subtle realistic 3-pair athletic definition) + linea alba
    const abMask = gauss(absAz - 0.22, 0.15) * smoothstep(0.08, 0.18, t) * smoothstep(0.54, 0.44, t) * front;
    const abWave = Math.sin(((t - 0.12) / 0.38) * Math.PI * 3);
    const lineaAlba = gauss(absAz, 0.065) * smoothstep(0.06, 0.18, t) * smoothstep(0.55, 0.46, t) * front;
    const navel = gauss2(absAz, t - 0.17, 0.055, 0.028) * front;
    if (!isPortly) {
      dr += abMask * (0.042 + 0.02 * Math.max(0, abWave)) * s * def;
      dr -= abMask * Math.max(0, -abWave) * 0.012 * s * def;
      dr -= lineaAlba * 0.028 * s * def;
      ao -= lineaAlba * 0.12 * def;
      ao -= abMask * Math.max(0, -abWave) * 0.09 * def;
    } else {
      dr += gauss2(absAz, t - 0.32, 0.75, 0.24) * front * 0.16 * s;
    }
    if (!isArmored) {
      dr -= navel * 0.032 * s;
      ao -= navel * 0.22;
    }

    // External obliques & serratus rib ripples along flanks
    const oblique = gauss2(absAz - 0.76, t - 0.22, 0.22, 0.14) * front;
    dr += oblique * 0.048 * s * def;
    const serratus = gauss(absAz - 0.96, 0.2) * smoothstep(0.36, 0.46, t) * smoothstep(0.68, 0.56, t) * side;
    const serrWave = Math.sin(t * 36) * 0.5 + 0.5;
    dr += serratus * (0.024 + 0.018 * serrWave) * s * def;
    ao -= serratus * (1 - serrWave) * 0.07 * def;

    // Back anatomy (visible constantly in 3rd-person view!)
    // Latissimus dorsi (V-taper wing muscles)
    const lats = gauss2(absAz - 2.18, t - 0.62, 0.38, 0.18) * back;
    dr += lats * 0.105 * s * def;
    // Scapulae (shoulder blades)
    const scap = gauss2(absAz - 2.58, t - 0.74, 0.26, 0.12) * back;
    dr += scap * 0.068 * s * def;
    // Erector spinae ridges & central spinal furrow
    const erector = gauss(absAz - 2.88, 0.14) * smoothstep(0.08, 0.22, t) * smoothstep(0.88, 0.72, t) * back;
    const spineGroove = gauss(Math.PI - absAz, 0.085) * smoothstep(0.06, 0.2, t) * smoothstep(0.92, 0.76, t) * back;
    dr += erector * 0.055 * s * def;
    dr -= spineGroove * 0.048 * s * def;
    ao -= spineGroove * 0.22 * def;
    ao -= gauss(absAz - 2.42, 0.14) * gauss(t - 0.66, 0.08) * back * 0.09 * def;

    // Armpit / under-pectoral & waist crease AO
    ao -= gauss2(absAz - Math.PI * 0.5, t - 0.68, 0.28, 0.1) * 0.2;
    ao -= smoothstep(0.14, 0.0, t) * 0.22; // tuck into dhoti/belt
    ao -= smoothstep(0.9, 1.0, t) * 0.14; // neck base collar
    ao += trap * 0.05; // top of shoulders catch sky light

    x += ux * dr * cap;
    z += uz * dr * cap;

    pos.setXYZ(i, x, y, z);
    ao = clamp(ao, 0.56, 1.08);
    // Very faint warm tint in shaded muscle crevices for living subsurface feel
    const shade = 1 - Math.min(1, ao);
    colors[i * 3] = clamp(ao + shade * 0.06, 0.52, 1.08);
    colors[i * 3 + 1] = clamp(ao - shade * 0.02, 0.5, 1.06);
    colors[i * 3 + 2] = clamp(ao - shade * 0.04, 0.5, 1.06);
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

/**
 * Sculpted anatomical neck spanning y = 0 (collar) to y = height (skull base),
 * with flared trapezius base, sternocleidomastoid (SCM) V-tendons, slight forward
 * cervical lean, Adam's apple contour, and under-chin occlusion vertex colors.
 */
export function createAnatomicalNeckGeometry(
  height: number,
  rTop: number,
  rBot: number,
  isAsura = false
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
    const t = 0.5 * (1 + ny); // 0 base .. 1 skull
    const az = Math.atan2(nx, nz);
    const absAz = Math.abs(az);
    const rHoriz = Math.sqrt(Math.max(1e-8, nx * nx + nz * nz));
    const ux = nx / rHoriz;
    const uz = nz / rHoriz;

    const cap = smoothstep(0, 0.06, t) * smoothstep(1, 0.94, t);
    // Graceful concave flare into collarbones & broad trapezius base
    const flare = Math.pow(1 - t, 1.85);
    const rx = lerp(rTop, rBot, flare) * (1 + (isAsura ? 0.34 : 0.2) * flare);
    const rz = lerp(rTop * 1.04, rBot * 1.12, flare) * (1 + (isAsura ? 0.28 : 0.14) * flare * smoothstep(1.2, 2.4, absAz));

    // Sternocleidomastoid (SCM) V-tendons running from behind ear to sternum
    const scmAz = lerp(0.28, 1.18, t);
    const scm = gauss(absAz - scmAz, 0.18) * smoothstep(0.05, 0.22, t) * smoothstep(0.95, 0.72, t);
    const throatHollow = gauss(absAz, 0.26) * smoothstep(0.55, 0.12, t);
    const larynx = gauss2(absAz, t - 0.52, 0.18, 0.12);
    const dr = (scm * (isAsura ? 0.18 : 0.11) - throatHollow * 0.1 + larynx * 0.08) * rTop;

    // Natural slight forward cervical tilt
    const zShift = t * height * (isAsura ? 0.28 : 0.14);
    pos.setXYZ(i, ux * (rx + dr) * cap, t * height, uz * (rz + dr) * cap + zShift);

    // Rich cast-shadow darkening directly under the chin & in throat hollow
    const underChin = smoothstep(0.45, 0.98, t) * smoothstep(1.5, 0.25, absAz);
    const ao = clamp(1.0 - underChin * 0.28 - throatHollow * 0.14 + scm * 0.04, 0.62, 1.04);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.98;
    colors[i * 3 + 2] = ao * 0.97;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

export type LimbKind = 'upper_arm' | 'forearm' | 'thigh' | 'shin';

/**
 * Directional anatomical limb segment hanging from y = 0 to y = -length,
 * with asymmetric muscle bellies (bicep/tricep, brachioradialis, quad/hamstring,
 * twin-head gastrocnemius calf + Achilles tendon) and baked joint crease AO.
 */
export function createAnatomicalLimbGeometry(
  kind: LimbKind,
  length: number,
  rTop: number,
  rMid: number,
  rBot: number,
  sx = 1, // -1 right/left side indicator for subtle anatomical asymmetry
  isAsura = false
): THREE.BufferGeometry {
  const segU = isAsura ? 14 : 18;
  const segV = isAsura ? 12 : 14;
  const geo = new THREE.SphereGeometry(1, segU, segV, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const def = isAsura ? 1.32 : 1.0;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const t = 0.5 * (1 - ny); // 0 top (proximal joint) .. 1 bottom (distal joint)
    const az = Math.atan2(nx, nz); // 0 = anterior (+Z), PI = posterior (-Z)
    const rHoriz = Math.sqrt(Math.max(1e-8, nx * nx + nz * nz));
    const ux = nx / rHoriz;
    const uz = nz / rHoriz;

    const cap = smoothstep(0, 0.06, t) * smoothstep(1, 0.94, t);
    const front = smoothstep(1.3, 0.35, Math.abs(az));
    const back = smoothstep(1.8, 2.75, Math.abs(az));
    const lat = smoothstep(0.6, 1.5, az * sx); // outer side
    const med = smoothstep(0.6, 1.5, -az * sx); // inner side

    // Smooth baseline taper with proximal muscle fullness
    let r: number;
    const peakT = kind === 'forearm' ? 0.28 : kind === 'shin' ? 0.32 : 0.42;
    if (t < peakT) {
      r = lerp(rTop, rMid, smoothstep(0, peakT, t));
    } else {
      r = lerp(rMid, rBot, smoothstep(peakT, 1.0, t));
    }

    let rx = r;
    let rz = r;
    let dr = 0;
    let ao = 1.0;

    if (kind === 'upper_arm') {
      // Slightly wider front-to-back than side-to-side (bicep + tricep)
      rx *= 0.88;
      rz *= 1.08;
      const deltoid = gauss(t - 0.14, 0.14) * lat;
      const bicep = gauss(t - 0.48, 0.2) * front;
      const tricep = gauss(t - 0.36, 0.18) * back;
      dr += (deltoid * 0.28 + bicep * 0.2 + tricep * 0.22) * rMid * def;
      ao -= gauss(t - 0.28, 0.06) * lat * 0.12 * def; // deltoid insertion
      ao -= smoothstep(0.16, 0, t) * med * 0.18; // armpit
    } else if (kind === 'forearm') {
      // Oval wrist taper
      const wristOval = smoothstep(0.65, 0.98, t);
      rx *= lerp(0.96, 1.12, wristOval);
      rz *= lerp(1.06, 0.78, wristOval);
      const brachio = gauss(t - 0.24, 0.16) * (0.6 * lat + 0.5 * front);
      const flexor = gauss(t - 0.34, 0.18) * (0.55 * back + 0.5 * med);
      dr += (brachio * 0.22 + flexor * 0.16) * rMid * def;
      ao -= smoothstep(0.14, 0, t) * front * 0.14; // elbow crease
    } else if (kind === 'thigh') {
      rx *= 0.98;
      rz *= 1.08;
      const quad = gauss(t - 0.44, 0.24) * front;
      const vastusLat = gauss(t - 0.38, 0.22) * lat;
      const vastusMed = gauss(t - 0.72, 0.14) * (0.7 * med + 0.4 * front); // teardrop above knee
      const ham = gauss(t - 0.48, 0.22) * back;
      dr += (quad * 0.2 + vastusLat * 0.18 + vastusMed * 0.16 + ham * 0.18) * rMid * def;
      ao -= smoothstep(0.15, 0, t) * 0.16;
      ao -= smoothstep(0.86, 1, t) * back * 0.14;
    } else {
      // Shin: twin-head gastrocnemius calf + sharp anterior tibia + slender Achilles
      rx *= 0.92;
      rz *= 1.08;
      const gastroLat = gauss(t - 0.28, 0.15) * (0.65 * back + 0.55 * lat);
      const gastroMed = gauss(t - 0.34, 0.16) * (0.7 * back + 0.55 * med); // medial head slightly lower
      const tibia = gauss(az, 0.22) * smoothstep(0.1, 0.25, t) * smoothstep(0.9, 0.7, t);
      const achillesPinch = gauss(t - 0.78, 0.14) * (lat + med);
      dr += (gastroLat * 0.26 + gastroMed * 0.28 + tibia * 0.1 - achillesPinch * 0.16) * rMid * def;
      ao -= gauss(t - 0.52, 0.08) * back * 0.12 * def; // under-calf shadow
      ao -= smoothstep(0.12, 0, t) * back * 0.16; // behind knee
    }

    pos.setXYZ(i, ux * (rx + dr) * cap, -t * length, uz * (rz + dr) * cap);
    ao = clamp(ao, 0.66, 1.04);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.98;
    colors[i * 3 + 2] = ao * 0.97;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  weldSphereSeamNormals(geo, segU, segV);
  return geo;
}

/**
 * Builds a realistic articulated-looking eye seated inside a sculpted orbital cavity,
 * returning the eye group and the pivotable upper eyelid for real-time natural blinking.
 */
export function buildRealisticEye(opts: {
  radius: number;
  sx: number;
  scleraMat: THREE.Material;
  irisMat: THREE.Material;
  lidMat: THREE.Material;
  lashMat: THREE.Material;
  isAsura?: boolean;
}): { group: THREE.Group; upperLid: THREE.Group } {
  const { radius: r, sx, scleraMat, irisMat, lidMat, lashMat, isAsura = false } = opts;
  const group = new THREE.Group();

  // Slightly oval almond eyeball
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), scleraMat);
  sclera.scale.set(1.16, 0.92, 0.88);
  group.add(sclera);

  // Detailed textured glossy iris cap sitting flush on the front of the eyeball
  const irisGeo = new THREE.CircleGeometry(r * (isAsura ? 0.62 : 0.56), 16);
  // Gently bow iris forward like a curved cornea
  const iPos = irisGeo.attributes.position;
  for (let i = 0; i < iPos.count; i++) {
    const x = iPos.getX(i);
    const y = iPos.getY(i);
    const d = Math.hypot(x, y) / (r * 0.62);
    iPos.setZ(i, (1 - d * d) * r * 0.16);
  }
  iPos.needsUpdate = true;
  irisGeo.computeVertexNormals();
  const iris = new THREE.Mesh(irisGeo, irisMat);
  iris.position.z = r * 0.8;
  group.add(iris);

  // Lower sculpted eyelid rim (delicate cushion catching light under the eye)
  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-sx * r * 1.15, -r * 0.1, r * 0.42),
    new THREE.Vector3(0, -r * (isAsura ? 0.42 : 0.52), r * 0.88),
    new THREE.Vector3(sx * r * 1.18, r * (isAsura ? 0.08 : -0.02), r * 0.34),
  ]);
  group.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(lowerCurve, 8, r * 0.11, r * 0.1, 6, { flattenN: 0.7 }),
      lidMat
    )
  );

  // Pivotable upper eyelid hood + dark kohl/lash line (rotates +X to blink closed!)
  const upperLid = new THREE.Group();
  const hoodGeo = new THREE.SphereGeometry(r * 1.07, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const hood = new THREE.Mesh(hoodGeo, lidMat);
  hood.scale.set(1.2, 0.96, 0.95);
  upperLid.add(hood);

  const lashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-sx * r * 1.2, -r * 0.06, r * 0.48),
    new THREE.Vector3(0, r * (isAsura ? 0.22 : 0.34), r * 1.0),
    new THREE.Vector3(sx * r * 1.25, r * (isAsura ? 0.12 : 0.06), r * 0.38),
  ]);
  upperLid.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(lashCurve, 8, r * 0.095, r * 0.08, 5, { flattenN: 0.65 }),
      lashMat
    )
  );

  // Slight fierce downward tilt for Asuras, serene gentle open hood for Devas
  upperLid.rotation.x = isAsura ? -0.18 : -0.34;
  upperLid.rotation.z = isAsura ? sx * 0.18 : -sx * 0.05;
  group.add(upperLid);

  // Slight inward natural gaze alignment following facial curve
  group.rotation.y = sx * 0.22;

  return { group, upperLid };
}

/**
 * Builds a layered sculpted ear with outer helix rim, recessed darker concha, and lobe.
 */
export function buildSculptedEar(
  skinMat: THREE.Material,
  innerMat: THREE.Material,
  scale: number,
  sx: number,
  pointed = false
): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.032 * scale, 10, 8), skinMat);
  shell.scale.set(0.36, pointed ? 1.55 : 1.38, 0.72);
  if (pointed) {
    shell.rotation.z = -sx * 0.38;
    shell.position.y = 0.012 * scale;
  }
  g.add(shell);

  // Outer curled helix rim
  const helixCurve = pointed
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.028 * scale, 0.016 * scale),
        new THREE.Vector3(sx * 0.018 * scale, 0.058 * scale, -0.008 * scale),
        new THREE.Vector3(sx * 0.042 * scale, 0.075 * scale, -0.034 * scale),
        new THREE.Vector3(sx * 0.016 * scale, -0.008 * scale, -0.022 * scale),
        new THREE.Vector3(0.002 * sx * scale, -0.036 * scale, 0.002 * scale),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.028 * scale, 0.016 * scale),
        new THREE.Vector3(sx * 0.012 * scale, 0.042 * scale, -0.004 * scale),
        new THREE.Vector3(sx * 0.014 * scale, 0.01 * scale, -0.022 * scale),
        new THREE.Vector3(sx * 0.008 * scale, -0.028 * scale, -0.01 * scale),
        new THREE.Vector3(0, -0.046 * scale, 0.004 * scale),
      ]);
  g.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(helixCurve, 10, 0.009 * scale, pointed ? 0.007 * scale : 0.008 * scale, 5),
      skinMat
    )
  );

  // Subtle recessed inner concha hollow
  const concha = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 8, 6), innerMat);
  concha.scale.set(0.32, 1.15, 0.65);
  concha.position.set(sx * 0.007 * scale, 0.002 * scale, -0.002 * scale);
  g.add(concha);

  // Slight natural backward angle hugging the skull
  g.rotation.y = -sx * 0.28;
  return g;
}

/**
 * Builds an articulated-looking sculpted hand with beveled metacarpal palm,
 * knuckle ridge, 4 individually proportioned & naturally curled tapered fingers,
 * and an opposed thumb + thenar pad. Mirror X with `sx` (`-1` or `1`).
 */
export function buildArticulatedHand(
  skinMat: THREE.Material,
  scale = 1,
  sx = 1,
  curl = 0.68, // 0 = relaxed open, 1 = gripping weapon fist
  clawMat?: THREE.Material
): THREE.Group {
  const h = new THREE.Group();

  // Sculpted metacarpal palm
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.046 * scale, 10, 8), skinMat);
  palm.scale.set(0.86, 1.14, 0.56);
  palm.position.set(0, -0.038 * scale, 0.004 * scale);
  palm.castShadow = true;
  h.add(palm);

  // Thenar thumb-base muscle pad
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.024 * scale, 7, 6), skinMat);
  thenar.scale.set(0.85, 1.25, 0.85);
  thenar.position.set(-sx * 0.022 * scale, -0.036 * scale, 0.016 * scale);
  h.add(thenar);

  // 4 distinct tapered fingers (index, middle, ring, pinky)
  const fingerSpecs: Array<[number, number, number]> = [
    [-0.026, 0.068, 0.0095], // index (inner, closest to thumb)
    [-0.009, 0.074, 0.01], // middle
    [0.009, 0.069, 0.0094], // ring
    [0.025, 0.056, 0.0082], // pinky
  ];
  const bend = lerp(0.35, 1.35, clamp(curl, 0, 1));
  for (let i = 0; i < fingerSpecs.length; i++) {
    const [fx, fLen, fRad] = fingerSpecs[i];
    const xPos = sx * fx * scale;
    const len = fLen * scale;
    const r = fRad * scale;
    // Slight knuckle bump
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 6, 5), skinMat);
    knuckle.position.set(xPos, -0.08 * scale, 0.008 * scale);
    h.add(knuckle);

    const fCurl = bend + i * 0.08;
    const midY = -0.08 * scale - Math.cos(fCurl * 0.5) * len * 0.54;
    const midZ = 0.008 * scale + Math.sin(fCurl * 0.5) * len * 0.54;
    const tipY = midY - Math.cos(fCurl * 1.15) * len * 0.48;
    const tipZ = midZ + Math.sin(fCurl * 1.15) * len * 0.48;

    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xPos, -0.078 * scale, 0.008 * scale),
      new THREE.Vector3(xPos, midY, midZ),
      new THREE.Vector3(xPos, tipY, tipZ),
    ]);
    h.add(new THREE.Mesh(createTaperedTubeGeometry(fCurve, 5, r, r * 0.62, 5), skinMat));

    if (clawMat) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, r * 2.6, 4), clawMat);
      claw.position.set(xPos, tipY - r * 0.7, tipZ + r * 0.6);
      claw.rotation.x = Math.PI - fCurl * 0.9;
      h.add(claw);
    }
  }

  // Opposed 2-segment thumb
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-sx * 0.028 * scale, -0.028 * scale, 0.016 * scale),
    new THREE.Vector3(-sx * 0.044 * scale, -0.056 * scale, 0.036 * scale),
    new THREE.Vector3(-sx * lerp(0.036, 0.012, curl) * scale, -0.076 * scale, lerp(0.048, 0.058, curl) * scale),
  ]);
  h.add(new THREE.Mesh(createTaperedTubeGeometry(tCurve, 5, 0.0125 * scale, 0.008 * scale, 5), skinMat));

  return h;
}

/**
 * Builds a realistic sculpted arched foot with heel, instep, tapered toe-box,
 * curved Paduka sandal sole & leather/gold strap (or armored war-boot).
 */
export function buildSculptedFoot(opts: {
  skinMat: THREE.Material;
  soleMat: THREE.Material;
  strapMat: THREE.Material;
  bootMat?: THREE.Material;
  scale?: number;
  sx?: number;
}): THREE.Group {
  const { skinMat, soleMat, strapMat, bootMat, scale = 1, sx = 1 } = opts;
  const f = new THREE.Group();
  const bodyMat = bootMat ?? skinMat;

  // Heel pad
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 10, 8), bodyMat);
  heel.scale.set(0.95, 0.72, 1.05);
  heel.position.set(0, -0.014 * scale, -0.012 * scale);
  f.add(heel);

  // Sculpted arched midfoot / instep
  const instep = new THREE.Mesh(new THREE.SphereGeometry(0.046 * scale, 10, 8), bodyMat);
  instep.scale.set(1.0, 0.68, 1.85);
  instep.position.set(0, -0.012 * scale, 0.052 * scale);
  instep.rotation.x = 0.08;
  instep.castShadow = true;
  f.add(instep);

  // Rounded contoured sole (instead of a sharp BoxGeometry!)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(0, -0.062 * scale);
  soleShape.quadraticCurveTo(0.048 * scale, -0.058 * scale, 0.044 * scale, 0.01 * scale);
  soleShape.quadraticCurveTo(0.058 * scale, 0.088 * scale, 0.036 * scale, 0.148 * scale);
  soleShape.quadraticCurveTo(0, 0.168 * scale, -0.036 * scale, 0.148 * scale);
  soleShape.quadraticCurveTo(-0.058 * scale, 0.088 * scale, -0.044 * scale, 0.01 * scale);
  soleShape.quadraticCurveTo(-0.048 * scale, -0.058 * scale, 0, -0.062 * scale);
  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.016 * scale,
    bevelEnabled: true,
    bevelThickness: 0.005 * scale,
    bevelSize: 0.005 * scale,
    bevelSegments: 2,
    curveSegments: 8,
  });
  soleGeo.rotateX(Math.PI / 2);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.set(0, -0.024 * scale, 0);
  sole.castShadow = true;
  f.add(sole);

  if (!bootMat) {
    // Subtle natural sculpted toes (big toe medial)
    for (let i = 0; i < 4; i++) {
      const tx = sx * (-0.026 + i * 0.018) * scale;
      const tr = (i === 0 ? 0.0135 : 0.01 - i * 0.0012) * scale;
      const tz = (0.128 - i * 0.009) * scale;
      const toe = new THREE.Mesh(new THREE.SphereGeometry(tr, 7, 6), skinMat);
      toe.scale.set(0.95, 0.72, 1.35);
      toe.position.set(tx, -0.02 * scale, tz);
      f.add(toe);
    }
    // Crossed arched Paduka sandal straps
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.048 * scale, 0.0085 * scale, 6, 14, Math.PI), strapMat);
    strap.position.set(0, -0.014 * scale, 0.066 * scale);
    strap.rotation.x = 0.22;
    f.add(strap);
    const toePeg = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * scale, 0.005 * scale, 0.024 * scale, 6), soleMat);
    toePeg.position.set(-sx * 0.016 * scale, -0.016 * scale, 0.108 * scale);
    f.add(toePeg);
  } else {
    // Rounded armored toe cap & instep guard
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.048 * scale, 10, 8), soleMat);
    cap.scale.set(1.06, 0.58, 1.05);
    cap.position.set(0, -0.018 * scale, 0.118 * scale);
    f.add(cap);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056 * scale, 0.01 * scale, 6, 14), strapMat);
    cuff.rotation.x = Math.PI / 2.2;
    cuff.position.set(0, 0.022 * scale, 0.01 * scale);
    f.add(cuff);
  }

  return f;
}

/**
 * Builds a lush layered feathered wing (for Paravani the peacock, Uchchaihshravas,
 * and the Ashvins' celestial steeds). Pivot is at the shoulder root (0, 0, 0).
 */
export function buildFeatheredWing(
  sx: number,
  span: number,
  chord: number,
  primaryMat: THREE.Material,
  covertMat: THREE.Material,
  tipMat: THREE.Material
): THREE.Group {
  const wing = new THREE.Group();

  const archShape = new THREE.Shape();
  archShape.moveTo(0, 0.04 * chord);
  archShape.quadraticCurveTo(sx * span * 0.36, 0.34 * chord, sx * span * 0.72, 0.12 * chord);
  archShape.quadraticCurveTo(sx * span * 0.5, -0.18 * chord, 0, -0.22 * chord);
  archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.06 * chord,
    bevelEnabled: true,
    bevelThickness: 0.025 * chord,
    bevelSize: 0.02 * chord,
    bevelSegments: 2,
    curveSegments: 8,
  });
  archGeo.rotateX(-Math.PI / 2);
  archGeo.translate(0, 0.03 * chord, 0);
  const arch = new THREE.Mesh(archGeo, covertMat);
  arch.castShadow = true;
  wing.add(arch);

  const boneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.03 * chord, 0.08 * chord),
    new THREE.Vector3(sx * span * 0.38, 0.12 * chord, 0.24 * chord),
    new THREE.Vector3(sx * span * 0.86, 0.06 * chord, 0.1 * chord),
  ]);
  wing.add(
    new THREE.Mesh(
      createTaperedTubeGeometry(boneCurve, 8, 0.055 * chord, 0.014 * chord, 6),
      tipMat
    )
  );

  const featherCount = 6;
  const featherGeo = createLotusPetalGeometry(0.18 * chord, 1, 0.014 * chord);
  featherGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < featherCount; i++) {
    const t = i / (featherCount - 1);
    const len = lerp(chord * 0.62, span * 0.72, Math.sin(t * Math.PI * 0.72 + 0.28));
    const f = new THREE.Mesh(featherGeo, i >= featherCount - 2 ? tipMat : primaryMat);
    f.position.set(
      sx * (span * (0.12 + t * 0.62)),
      (1 - t) * 0.02 * chord + Math.sin(t * Math.PI) * 0.04 * chord,
      -0.02 * chord + t * 0.14 * chord
    );
    f.scale.set(1.0 + t * 0.35, 1, len);
    f.rotation.y = Math.PI + sx * (-0.28 - t * 0.78);
    f.rotation.z = sx * (0.04 + t * 0.08);
    f.castShadow = true;
    wing.add(f);
  }

  return wing;
}

/**
 * Recursively toggles castShadow and receiveShadow on all meshes in a group.
 */
export function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}
