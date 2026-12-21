import * as THREE from 'three';

/**
 * Generates crisp procedural CanvasTextures with SRGBColorSpace (color) or
 * NoColorSpace (linear data maps) and anisotropy. Zero external files or URLs.
 */
export function createArenaFloorTexture(
  baseHex: string,
  accentHex: string,
  maxAnisotropy: number,
  themeKind?: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(255,255,255,0.038)' : 'rgba(0,0,0,0.085)';
    ctx.fillRect(x, y, r, r);
  }

  const cx = size / 2;
  const cy = size / 2;

  const radGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 256);
  radGrad.addColorStop(0, 'rgba(255,255,255,0.05)');
  radGrad.addColorStop(0.75, 'rgba(0,0,0,0)');
  radGrad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 3;

  // Radial ashlar flagstone block joints for realistic grounded masonry
  const stoneRings =
    themeKind === 'dharma_obsidian'
      ? [68, 124, 178, 224]
      : themeKind === 'dawn_meadow' || themeKind === 'alakapuri_gold'
      ? [56, 108, 158, 204, 240]
      : [62, 118, 172, 220];
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.72;
  for (let ri = 0; ri < stoneRings.length; ri++) {
    const r0 = ri === 0 ? 28 : stoneRings[ri - 1];
    const r1 = stoneRings[ri];
    const segs = 12 + ri * 8;
    const off = (ri % 2) * (Math.PI / segs);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2 + off;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle metallic/contrasting concentric inlaid rings
  const rings =
    themeKind === 'solar_skybridge'
      ? [40, 88, 144, 198, 238]
      : themeKind === 'dharma_obsidian'
      ? [54, 116, 178, 234]
      : themeKind === 'swarga_tempest'
      ? [48, 104, 162, 212, 240]
      : [62, 124, 188, 236];

  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.lineWidth = i === rings.length - 1 || i === 0 ? 4 : 2.5;
    ctx.arc(cx, cy, rings[i], 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central luminous medallion core
  const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rings[0]);
  coreGrad.addColorStop(0, accentHex);
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = themeKind === 'solar_skybridge' || themeKind === 'swarga_tempest' ? 0.24 : 0.14;
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, rings[0], 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.34;
  const spokes =
    themeKind === 'solar_skybridge'
      ? 12
      : themeKind === 'sacred_hearth' || themeKind === 'krauncha_peak' || themeKind === 'dharma_obsidian'
      ? 8
      : themeKind === 'swarga_tempest'
      ? 24
      : 16;

  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.lineWidth = themeKind === 'solar_skybridge' && i % 2 === 0 ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rings[0], cy + Math.sin(a) * rings[0]);
    ctx.lineTo(cx + Math.cos(a) * rings[rings.length - 1], cy + Math.sin(a) * rings[rings.length - 1]);
    ctx.stroke();
  }

  // Bespoke realm-specific sacred floor motifs
  if (themeKind === 'dawn_meadow' || themeKind === 'alakapuri_gold') {
    // 16-petal double blooming lotus mandala
    const petals = 16;
    ctx.lineWidth = 2.6;
    for (const [rIn, rOut, alpha] of [[42, 128, 0.32], [110, 198, 0.26]] as const) {
      ctx.globalAlpha = alpha;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        const a1 = a - Math.PI / petals;
        const a2 = a + Math.PI / petals;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn);
        ctx.quadraticCurveTo(cx + Math.cos(a - 0.14) * rOut, cy + Math.sin(a - 0.14) * rOut, cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
        ctx.quadraticCurveTo(cx + Math.cos(a + 0.14) * rOut, cy + Math.sin(a + 0.14) * rOut, cx + Math.cos(a2) * rIn, cy + Math.sin(a2) * rIn);
        ctx.stroke();
      }
    }
  } else if (themeKind === 'wind_spire') {
    // Sweeping spiral gale currents carved into jade marble
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const base = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const rad = 36 + t * 198;
        const ang = base + t * 1.15;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (themeKind === 'storm_plateau') {
    // Jagged radial lightning-rune cracks
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 8; i++) {
      const base = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        const rad = 52 + t * 180;
        const jag = (s % 2 === 0 ? 1 : -1) * 0.065 * (1 - Math.abs(t - 0.5));
        const px = cx + Math.cos(base + jag) * rad;
        const py = cy + Math.sin(base + jag) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (themeKind === 'sacred_hearth' || themeKind === 'krauncha_peak') {
    // Nested Sri-Yantra fire triangles + glowing magma border fracture veins
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 3;
    for (const [rad, sides, rotCount] of [[126, 3, 2], [178, 3, 2]] as const) {
      for (let rot = 0; rot < rotCount; rot++) {
        ctx.beginPath();
        const off = rot * (Math.PI / sides);
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * Math.PI * 2 + off;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  } else if (themeKind === 'dharma_obsidian') {
    // Sharp rotated squares (octagram Dharma court yantra)
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 3;
    for (const rad of [118, 178]) {
      for (let rot = 0; rot < 2; rot++) {
        ctx.beginPath();
        const off = rot * (Math.PI / 4);
        for (let s = 0; s <= 4; s++) {
          const a = (s / 4) * Math.PI * 2 + off;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  } else if (themeKind === 'cosmic_ocean') {
    // Concentric dashed tidal current rings & scalloped wave border
    ctx.globalAlpha = 0.28;
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = 2.6;
    for (const rad of [84, 144, 198, 224]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else if (themeKind === 'solar_skybridge') {
    // 24-hour sundial tick marks & radiant alternating wedge highlights
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = accentHex;
    for (let i = 0; i < 12; i += 2) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 0.5) / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * 40, cy + Math.sin(a0) * 40);
      ctx.arc(cx, cy, 198, a0, a1);
      ctx.lineTo(cx + Math.cos(a1) * 40, cy + Math.sin(a1) * 40);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.44;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const inner = i % 4 === 0 ? 198 : 216;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * 236, cy + Math.sin(a) * 236);
      ctx.stroke();
    }
  } else if (themeKind === 'swarga_tempest') {
    // Imperial Sahasraksha (thousand-eye) almond motif ring & double star-yantra
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ex = cx + Math.cos(a) * 186;
      const ey = cy + Math.sin(a) * 186;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.quadraticCurveTo(0, -10, 16, 0);
      ctx.quadraticCurveTo(0, 10, -16, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      ctx.restore();
    }
    for (let rot = 0; rot < 2; rot++) {
      ctx.beginPath();
      const off = rot * (Math.PI / 3);
      for (let s = 0; s <= 3; s++) {
        const a = (s / 3) * Math.PI * 2 + off;
        const px = cx + Math.cos(a) * 138;
        const py = cy + Math.sin(a) * 138;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createStoneBlockTexture(
  baseHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 3;
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const offset = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = offset; x < size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const _sharedTextureCache = new Map<string, THREE.CanvasTexture>();

function makeSeededRand(seedInit: number): () => number {
  let seed = (seedInit >>> 0) || 1337;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function registerSharedTexture(
  key: string,
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.userData = { shared: true };
  _sharedTextureCache.set(key, tex);
  return tex;
}

/** Draws a radial circle wrapped seamlessly across tile edges. */
function drawWrappedBlob(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  r: number,
  innerRgba: string,
  outerRgba: string
): void {
  for (let ox = -1; ox <= 1; ox++) {
    const px = x + ox * size;
    if (px + r < 0 || px - r > size) continue;
    for (let oy = -1; oy <= 1; oy++) {
      const py = y + oy * size;
      if (py + r < 0 || py - r > size) continue;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, innerRgba);
      g.addColorStop(1, outerRgba);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWrappedStroke(
  ctx: CanvasRenderingContext2D,
  size: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number
): void {
  for (let ox = -1; ox <= 1; ox++) {
    const dx = ox * size;
    for (let oy = -1; oy <= 1; oy++) {
      const dy = oy * size;
      ctx.beginPath();
      ctx.moveTo(x0 + dx, y0 + dy);
      ctx.quadraticCurveTo(cx + dx, cy + dy, x1 + dx, y1 + dy);
      ctx.stroke();
    }
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/**
 * Seamless organic skin albedo texture with subtle melanin, capillary warmth,
 * cool undertone mottling, fine dermal pores, and (for Asuras) veins & scars.
 */
export function getSkinAlbedoTexture(
  baseHex: string,
  variant: 'deva' | 'asura' = 'deva'
): THREE.CanvasTexture {
  const key = `skin_albedo_${variant}_${baseHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const [br, bg, bb] = hexToRgb(baseHex);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle multi-scale natural complexion mottling (never flat vinyl)
  const warmTint =
    variant === 'deva'
      ? `rgba(${Math.min(255, br + 30)},${Math.max(0, bg - 8)},${Math.max(0, bb - 14)},`
      : `rgba(${Math.min(255, br + 24)},${Math.max(0, bg - 14)},${Math.max(0, bb - 12)},`;
  const coolTint =
    variant === 'deva'
      ? `rgba(${Math.max(0, br - 20)},${Math.max(0, bg - 14)},${Math.min(255, bb + 14)},`
      : `rgba(${Math.max(0, br - 28)},${Math.max(0, bg - 26)},${Math.max(0, bb - 18)},`;
  const liftTint = `rgba(${Math.min(255, br + 28)},${Math.min(255, bg + 24)},${Math.min(255, bb + 18)},`;

  // Broad subsurface tone patches
  const macroCount = variant === 'asura' ? 58 : 44;
  for (let i = 0; i < macroCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 22 + rand() * 44;
    const pick = rand();
    const alpha = (variant === 'asura' ? 0.14 : 0.085) * (0.5 + rand() * 0.5);
    const col = pick < 0.42 ? warmTint : pick < 0.78 ? coolTint : liftTint;
    drawWrappedBlob(ctx, size, x, y, r, `${col}${alpha.toFixed(3)})`, `${col}0)`);
  }

  // Medium capillary / dermal mottling
  const midCount = variant === 'asura' ? 140 : 110;
  for (let i = 0; i < midCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 14;
    const alpha = (variant === 'asura' ? 0.11 : 0.055) * rand();
    const col = rand() > 0.5 ? warmTint : coolTint;
    drawWrappedBlob(ctx, size, x, y, r, `${col}${alpha.toFixed(3)})`, `${col}0)`);
  }

  // Fine organic pores & natural micro-grain
  const poreCount = variant === 'asura' ? 2200 : 1500;
  for (let i = 0; i < poreCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * (variant === 'asura' ? 1.5 : 1.0);
    ctx.fillStyle =
      rand() > 0.44
        ? `rgba(0,0,0,${(variant === 'asura' ? 0.095 : 0.048) * rand()})`
        : `rgba(255,245,232,${(variant === 'asura' ? 0.04 : 0.036) * rand()})`;
    ctx.fillRect(x, y, r, r);
  }

  if (variant === 'asura') {
    // Faint branching subcutaneous dark veins
    ctx.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 28 + rand() * 52;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      const cx = (x0 + x1) * 0.5 + (rand() - 0.5) * 20;
      const cy = (y0 + y1) * 0.5 + (rand() - 0.5) * 20;
      ctx.strokeStyle = 'rgba(20, 8, 18, 0.22)';
      ctx.lineWidth = 1.1 + rand() * 1.1;
      drawWrappedStroke(ctx, size, x0, y0, cx, cy, x1, y1);
      // Secondary fork
      if (rand() > 0.45) {
        const bx = cx + Math.cos(ang + (rand() > 0.5 ? 0.65 : -0.65)) * (len * 0.45);
        const by = cy + Math.sin(ang + (rand() > 0.5 ? 0.65 : -0.65)) * (len * 0.45);
        ctx.lineWidth = 0.8;
        drawWrappedStroke(ctx, size, cx, cy, (cx + bx) * 0.5, (cy + by) * 0.5, bx, by);
      }
    }
    // Subtle healed battle scars
    for (let i = 0; i < 8; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const ang = rand() * Math.PI;
      const len = 18 + rand() * 34;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      const cx = (x0 + x1) * 0.5 + (rand() - 0.5) * 6;
      const cy = (y0 + y1) * 0.5 + (rand() - 0.5) * 6;
      ctx.strokeStyle = 'rgba(18, 8, 10, 0.28)';
      ctx.lineWidth = 2.0;
      drawWrappedStroke(ctx, size, x0, y0, cx, cy, x1, y1);
      ctx.strokeStyle = `rgba(${Math.min(255, br + 46)},${Math.min(255, bg + 34)},${Math.min(255, bb + 30)},0.24)`;
      ctx.lineWidth = 0.9;
      drawWrappedStroke(ctx, size, x0 + 0.8, y0 - 0.8, cx + 0.8, cy - 0.8, x1 + 0.8, y1 - 0.8);
    }
  }

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Seamless linear dermal pore & micro-relief bump map (and raised veins/scars when coarse).
 */
export function getSkinBumpTexture(coarse = false): THREE.CanvasTexture {
  const key = coarse ? 'bump_skin_coarse' : 'bump_skin_fine';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(coarse ? 6113 : 5119);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Soft dermal skin-grain undulation
  for (let i = 0; i < (coarse ? 260 : 180); i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = coarse ? 5 + rand() * 14 : 4 + rand() * 10;
    const v = rand() > 0.5 ? 148 : 108;
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${v},${v},${v},0.22)`, `rgba(${v},${v},${v},0)`);
  }

  // Fine intersecting Langer's skin micro-creases
  for (let i = 0; i < (coarse ? 420 : 280); i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = coarse ? 10 + rand() * 20 : 7 + rand() * 14;
    const ang = (rand() > 0.5 ? 0.55 : -0.55) + (rand() - 0.5) * 0.4;
    ctx.strokeStyle = 'rgba(72,72,72,0.18)';
    ctx.lineWidth = coarse ? 1.1 : 0.7;
    drawWrappedStroke(
      ctx,
      size,
      x,
      y,
      x + Math.cos(ang) * len * 0.5,
      y + Math.sin(ang) * len * 0.5,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
  }

  // Fine circular pores
  const pores = coarse ? 1800 : 1400;
  for (let i = 0; i < pores; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = coarse ? 0.9 + rand() * 1.4 : 0.7 + rand() * 0.9;
    ctx.fillStyle = rand() > 0.25 ? 'rgba(56,56,56,0.28)' : 'rgba(182,182,182,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (coarse) {
    // Raised branching veins & recessed scar grooves
    for (let i = 0; i < 18; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 30 + rand() * 52;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      const cx = (x0 + x1) * 0.5 + (rand() - 0.5) * 18;
      const cy = (y0 + y1) * 0.5 + (rand() - 0.5) * 18;
      ctx.strokeStyle = 'rgba(208,208,208,0.34)';
      ctx.lineWidth = 2.0 + rand() * 1.6;
      drawWrappedStroke(ctx, size, x0, y0, cx, cy, x1, y1);
    }
    for (let i = 0; i < 8; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const ang = rand() * Math.PI;
      const len = 20 + rand() * 32;
      ctx.strokeStyle = 'rgba(34,34,34,0.48)';
      ctx.lineWidth = 1.8;
      drawWrappedStroke(
        ctx,
        size,
        x0,
        y0,
        x0 + Math.cos(ang) * len * 0.5,
        y0 + Math.sin(ang) * len * 0.5,
        x0 + Math.cos(ang) * len,
        y0 + Math.sin(ang) * len
      );
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear skin roughness map (deva: 0.48..0.72, asura: 0.58..0.86)
 * so specular highlights break up like living skin instead of smooth vinyl.
 */
export function getSkinRoughnessTexture(coarse = false): THREE.CanvasTexture {
  const key = coarse ? 'rough_skin_coarse' : 'rough_skin_fine';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(coarse ? 7307 : 6701);

  const baseVal = coarse ? 182 : 150;
  ctx.fillStyle = `rgb(${baseVal},${baseVal},${baseVal})`;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 26;
    const delta = (rand() - 0.5) * (coarse ? 54 : 46);
    const v = Math.max(115, Math.min(226, Math.round(baseVal + delta)));
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${v},${v},${v},0.34)`, `rgba(${v},${v},${v},0)`);
  }

  for (let i = 0; i < 1600; i++) {
    const v = Math.max(110, Math.min(235, Math.round(baseVal + (rand() - 0.45) * 44)));
    ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless directional hair-strand albedo texture (runs along V axis for TaperedTube locks).
 */
export function getHairTexture(baseHex: string, sheenHex = '#3a2b22'): THREE.CanvasTexture {
  const key = `hair_albedo_${baseHex}_${sheenHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const [br, bg, bb] = hexToRgb(baseHex);
  const [sr, sg, sb] = hexToRgb(sheenHex);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle root-to-tip depth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(0,0,0,0.34)');
  grad.addColorStop(0.35, 'rgba(0,0,0,0)');
  grad.addColorStop(0.75, `rgba(${sr},${sg},${sb},0.16)`);
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const wave = (rand() - 0.5) * 5;
    const bright = rand();
    ctx.strokeStyle =
      bright > 0.68
        ? `rgba(${sr},${sg},${sb},${(0.28 + rand() * 0.25).toFixed(2)})`
        : bright > 0.28
        ? `rgba(${Math.max(0, br - 16)},${Math.max(0, bg - 16)},${Math.max(0, bb - 16)},0.42)`
        : 'rgba(0,0,0,0.52)';
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Seamless linear parallel wavy hair-strand bump map.
 */
export function getHairBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_hair_strands';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(8123);

  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const wave = (rand() - 0.5) * 4.5;
    const v = rand() > 0.45 ? 185 + Math.round(rand() * 55) : 32 + Math.round(rand() * 48);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.48)`;
    ctx.lineWidth = 1.0 + rand() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Detailed painted realistic iris texture with outer limbal ring, radially striated
 * stroma fibers, warm inner collarette, deep pupil (round or slit), and crisp catchlight.
 */
export function getEyeIrisTexture(
  irisHex: string,
  style: 'deva' | 'asura' | 'dragon' = 'deva'
): THREE.CanvasTexture {
  const key = `eye_iris_${style}_${irisHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const [ir, ig, ib] = hexToRgb(irisHex);
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.48;

  ctx.fillStyle = style === 'deva' ? '#141118' : '#090408';
  ctx.fillRect(0, 0, size, size);

  // Outer soft dark limbal ring transitioning into rich iris base
  const baseGrad = ctx.createRadialGradient(cx, cy, outerR * 0.16, cx, cy, outerR);
  if (style === 'deva') {
    baseGrad.addColorStop(0, `rgb(${Math.min(255, ir + 48)},${Math.min(255, ig + 42)},${Math.min(255, ib + 26)})`);
    baseGrad.addColorStop(0.45, irisHex);
    baseGrad.addColorStop(0.82, `rgb(${Math.round(ir * 0.48)},${Math.round(ig * 0.48)},${Math.round(ib * 0.56)})`);
    baseGrad.addColorStop(1, '#0d0c14');
  } else {
    baseGrad.addColorStop(0, '#fff7cc');
    baseGrad.addColorStop(0.32, irisHex);
    baseGrad.addColorStop(0.76, `rgb(${Math.round(ir * 0.52)},${Math.round(ig * 0.28)},${Math.round(ib * 0.22)})`);
    baseGrad.addColorStop(1, '#120306');
  }
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Radial fibrous iris stroma filaments
  const fibers = 190;
  for (let i = 0; i < fibers; i++) {
    const a = (i / fibers) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const r0 = outerR * (0.24 + rand() * 0.14);
    const r1 = outerR * (0.78 + rand() * 0.18);
    const isLight = rand() > 0.38;
    ctx.strokeStyle = isLight
      ? `rgba(${Math.min(255, ir + 72)},${Math.min(255, ig + 68)},${Math.min(255, ib + 52)},${(0.18 + rand() * 0.24).toFixed(2)})`
      : `rgba(8,6,14,${(0.2 + rand() * 0.26).toFixed(2)})`;
    ctx.lineWidth = 0.9 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(
      cx + Math.cos(a + (rand() - 0.5) * 0.08) * r1,
      cy + Math.sin(a + (rand() - 0.5) * 0.08) * r1
    );
    ctx.stroke();
  }

  // Subtle warm golden collarette ring around pupil
  if (style === 'deva') {
    const colGrad = ctx.createRadialGradient(cx, cy, outerR * 0.3, cx, cy, outerR * 0.52);
    colGrad.addColorStop(0, 'rgba(255, 224, 152, 0.42)');
    colGrad.addColorStop(1, 'rgba(255, 224, 152, 0)');
    ctx.fillStyle = colGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle upper-eyelid cast shadow across top 25% of iris for instant lifelike depth
  const lidShadow = ctx.createLinearGradient(0, cy - outerR, 0, cy + outerR * 0.15);
  lidShadow.addColorStop(0, 'rgba(4,4,10,0.68)');
  lidShadow.addColorStop(0.55, 'rgba(4,4,10,0.22)');
  lidShadow.addColorStop(1, 'rgba(4,4,10,0)');
  ctx.fillStyle = lidShadow;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Deep velvety black pupil
  ctx.fillStyle = '#040408';
  ctx.beginPath();
  if (style === 'deva') {
    ctx.arc(cx, cy, outerR * 0.39, 0, Math.PI * 2);
  } else if (style === 'dragon') {
    ctx.ellipse(cx, cy, outerR * 0.13, outerR * 0.72, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(cx, cy, outerR * 0.2, outerR * 0.58, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Crisp subtle natural corneal catchlights
  ctx.fillStyle = 'rgba(255, 252, 244, 0.9)';
  ctx.beginPath();
  ctx.ellipse(cx - outerR * 0.28, cy - outerR * 0.26, outerR * 0.12, outerR * 0.085, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235, 245, 255, 0.45)';
  ctx.beginPath();
  ctx.arc(cx + outerR * 0.22, cy + outerR * 0.24, outerR * 0.055, 0, Math.PI * 2);
  ctx.fill();

  return registerSharedTexture(key, canvas, true, false);
}

/**
 * Soft off-white realistic eyeball sclera with gentle corner warmth/shading (and veins for Asuras).
 */
export function getScleraTexture(tintHex = '#eee7dd', veined = false): THREE.CanvasTexture {
  const key = `eye_sclera_${tintHex}_${veined ? 'v' : 'n'}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, size, size);

  // Soft warm-rose/dusky corner vignette & upper-lid occlusion
  const rad = ctx.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.55);
  rad.addColorStop(0, 'rgba(255,255,255,0)');
  rad.addColorStop(1, veined ? 'rgba(92,14,18,0.62)' : 'rgba(148,108,102,0.34)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  if (veined) {
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 2;
      const r0 = size * 0.52;
      const r1 = size * (0.24 + rand() * 0.16);
      ctx.strokeStyle = 'rgba(130, 18, 22, 0.45)';
      ctx.lineWidth = 0.8 + rand() * 0.7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + (rand() - 0.5) * 0.35) * ((r0 + r1) * 0.5),
        cy + Math.sin(a + (rand() - 0.5) * 0.35) * ((r0 + r1) * 0.5),
        cx + Math.cos(a) * r1,
        cy + Math.sin(a) * r1
      );
      ctx.stroke();
    }
  }

  return registerSharedTexture(key, canvas, true, false);
}

/**
 * Seamless pebble-grain worn leather albedo & linear bump maps.
 */
export function getLeatherAlbedoTexture(baseHex = '#2c1e16'): THREE.CanvasTexture {
  const key = `leather_albedo_${baseHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const [r, g, b] = hexToRgb(baseHex);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 8 + rand() * 24;
    const lighter = rand() > 0.48;
    const col = lighter
      ? `rgba(${Math.min(255, r + 32)},${Math.min(255, g + 22)},${Math.min(255, b + 14)},`
      : 'rgba(6,3,2,';
    drawWrappedBlob(ctx, size, x, y, rad, `${col}0.16)`, `${col}0)`);
  }

  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1.2 + rand() * 2.4;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, true, true);
}

export function getLeatherBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_leather';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(9241);

  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.8 + rand() * 3.0;
    const gr = ctx.createRadialGradient(x, y, 0.2, x, y, r);
    gr.addColorStop(0, '#c8c8c8');
    gr.addColorStop(0.75, '#7a7a7a');
    gr.addColorStop(1, '#303030');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear woven silk-slub cloth bump & roughness maps (matching getSilkBrocadeTexture).
 */
export function getClothBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_cloth_weave';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(3181);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(182,182,182,0.28)' : 'rgba(62,62,62,0.26)';
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(168,168,168,0.22)' : 'rgba(72,72,72,0.22)';
    ctx.fillRect(x, 0, 1.5, size);
  }
  // Subtle raw-silk slub threads
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(205,205,205,0.24)' : 'rgba(55,55,55,0.22)';
    ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 22, 1.2);
  }

  return registerSharedTexture(key, canvas, false, true);
}

export function getClothRoughnessTexture(): THREE.CanvasTexture {
  const key = 'rough_cloth_brocade';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(3557);

  // Soft matte-lustrous silk field (~0.74)
  ctx.fillStyle = 'rgb(190,190,190)';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    const v = 178 + Math.round(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 2);
  }

  // More lustrous woven zari borders at top & bottom (~0.42)
  ctx.fillStyle = 'rgb(108,108,108)';
  ctx.fillRect(0, 0, size, 22);
  ctx.fillRect(0, size - 22, size, 22);

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Shared linear roughness map complementing getFiligreeGoldBumpTexture so recessed
 * crevices stay slightly tarnished/matte (~0.48) while raised medallions gleam (~0.18).
 */
export function getGoldRoughnessTexture(): THREE.CanvasTexture {
  const key = 'rough_filigree_gold';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(9007);

  ctx.fillStyle = 'rgb(84,84,84)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 9;
    const v = rand() > 0.45 ? 116 : 56;
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${v},${v},${v},0.34)`, `rgba(${v},${v},${v},0)`);
  }

  ctx.strokeStyle = 'rgb(44,44,44)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const cy = row * 64 + 32;
    for (let col = 0; col < 4; col++) {
      const cx = col * 64 + (row % 2 === 0 ? 32 : 0);
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Dedicated hammered/pitted lamellar armor linear bump & roughness maps.
 */
export function getArmorBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_asura_armor';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(4817);

  ctx.fillStyle = '#848484';
  ctx.fillRect(0, 0, size, size);

  // Forged hammer dimples
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 8;
    const v = rand() > 0.5 ? 148 : 96;
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${v},${v},${v},0.32)`, `rgba(${v},${v},${v},0)`);
  }

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
    grad.addColorStop(0, 'rgba(206,206,206,0.35)');
    grad.addColorStop(0.82, 'rgba(128,128,128,0)');
    grad.addColorStop(1, 'rgba(24,24,24,0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, size, rowH);

    const off = r % 2 === 0 ? 0 : 16;
    for (let x = off; x < size; x += 32) {
      const rg = ctx.createRadialGradient(x + 8, y + 8, 0.5, x + 8, y + 8, 3.6);
      rg.addColorStop(0, '#f5f5f5');
      rg.addColorStop(1, '#4a4a4a');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x + 8, y + 8, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Battle scratches
  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI;
    const len = 8 + rand() * 26;
    ctx.strokeStyle = 'rgba(30,30,30,0.42)';
    ctx.lineWidth = 0.9;
    drawWrappedStroke(ctx, size, x, y, x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  }

  return registerSharedTexture(key, canvas, false, true);
}

export function getArmorRoughnessTexture(): THREE.CanvasTexture {
  const key = 'rough_asura_armor';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(4831);

  ctx.fillStyle = 'rgb(112,112,112)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const v = rand() > 0.5 ? 168 : 74;
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${v},${v},${v},0.34)`, `rgba(${v},${v},${v},0)`);
  }

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Polished worn top lip
    ctx.fillStyle = 'rgb(62,62,62)';
    ctx.fillRect(0, y, size, 3);
    // Oxidized dark matte seam
    ctx.fillStyle = 'rgb(198,198,198)';
    ctx.fillRect(0, y + rowH - 4, size, 4);
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Striated keratin horn bump map (longitudinal grooves + transverse growth rings).
 */
export function getHornBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_horn_keratin';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(5503);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Transverse growth ridges along V
  for (let y = 0; y < size; y += 8) {
    const v = y % 16 === 0 ? 185 : 58;
    ctx.fillStyle = `rgba(${v},${v},${v},0.36)`;
    ctx.fillRect(0, y, size, 3);
  }
  // Fine longitudinal keratin striations
  for (let i = 0; i < 280; i++) {
    const x = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(210,210,210,0.28)' : 'rgba(34,34,34,0.34)';
    ctx.lineWidth = 0.8 + rand() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 4, size);
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Organic ivory/tusk dentine texture with subtle root-to-tip warming and fine grain.
 */
export function getIvoryTexture(): THREE.CanvasTexture {
  const key = 'ivory_dentine';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(2909);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c8b082');
  grad.addColorStop(0.28, '#ebe0c5');
  grad.addColorStop(1, '#f8f2e2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(130,104,64,0.14)' : 'rgba(255,255,250,0.18)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 3, size);
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, true, true);
}

export function createSpottedDeerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(4049);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#7c3f18');
  grad.addColorStop(0.28, '#b4692c');
  grad.addColorStop(0.65, '#c98442');
  grad.addColorStop(1, '#e8c99b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 8;
    ctx.strokeStyle =
      rand() > 0.48 ? 'rgba(255,238,205,0.09)' : 'rgba(62,28,8,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 2.5, y + len);
    ctx.stroke();
  }

  for (let i = 0; i < 62; i++) {
    const x = rand() * size;
    const y = 26 + rand() * (size - 82);
    const rx = 4 + rand() * 5.2;
    const ry = rx * (0.72 + rand() * 0.36);
    const spotGrad = ctx.createRadialGradient(x, y, 0.5, x, y, rx);
    spotGrad.addColorStop(0, 'rgba(255, 246, 224, 0.92)');
    spotGrad.addColorStop(0.65, 'rgba(248, 228, 190, 0.72)');
    spotGrad.addColorStop(1, 'rgba(201, 132, 66, 0)');
    ctx.fillStyle = spotGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPeacockFeatherTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 160;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h * 0.3;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, 12);
  ctx.bezierCurveTo(cx + 68, 26, cx + 66, 152, cx + 22, 248);
  ctx.quadraticCurveTo(cx + 8, 294, cx, h - 6);
  ctx.quadraticCurveTo(cx - 8, 294, cx - 22, 248);
  ctx.bezierCurveTo(cx - 66, 152, cx - 68, 26, cx, 12);
  ctx.closePath();

  const bodyGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy + 40, 145);
  bodyGrad.addColorStop(0, '#34d399');
  bodyGrad.addColorStop(0.38, '#059669');
  bodyGrad.addColorStop(0.72, '#047857');
  bodyGrad.addColorStop(1, '#064e3b');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(251, 191, 36, 0.34)' : 'rgba(52, 211, 153, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 180);
    ctx.stroke();
  }
  ctx.restore();

  for (let i = -18; i <= 18; i++) {
    const t = i / 18;
    const baseY = 18 + Math.abs(t) * 210;
    const spreadX = Math.sin((1 - Math.abs(t) * 0.72) * Math.PI * 0.5) * 58;
    for (const sx of [-1, 1]) {
      ctx.strokeStyle =
        Math.abs(i) % 2 === 0 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(217, 169, 46, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + sx * spreadX * 0.72, baseY + 12);
      ctx.lineTo(cx + sx * (spreadX + 10), baseY - 4);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = '#d9f99d';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, h - 4);
  ctx.lineTo(cx, cy + 20);
  ctx.stroke();

  const goldGrad = ctx.createRadialGradient(cx, cy, 14, cx, cy, 42);
  goldGrad.addColorStop(0, '#fde047');
  goldGrad.addColorStop(0.65, '#d97706');
  goldGrad.addColorStop(1, '#92400e');
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 38, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  const turqGrad = ctx.createRadialGradient(cx, cy + 2, 6, cx, cy + 2, 28);
  turqGrad.addColorStop(0, '#67e8f9');
  turqGrad.addColorStop(0.7, '#06b6d4');
  turqGrad.addColorStop(1, '#0e7490');
  ctx.fillStyle = turqGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 26, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 17, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#070b18';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 9, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy - 2, 3.2, 4.4, -0.35, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Cached Indian silk brocade texture with subtle warp-weft shimmer, natural fold tint,
 * delicate woven lotus butti motifs, and antique golden zari borders.
 */
export function getSilkBrocadeTexture(
  baseHex: string,
  zariHex = '#e6b85c'
): THREE.CanvasTexture {
  const key = `silk_${baseHex}_${zariHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic dye & vertical drape depth variation
  for (let x = 0; x < size; x += 2) {
    const fold = Math.sin((x / size) * Math.PI * 8) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(0,0,0,${(0.11 * (1 - fold)).toFixed(3)})`;
    ctx.fillRect(x, 0, 2, size);
  }

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,250,235,0.042)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,214,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 18, 1);
  }

  // Woven diamond/lotus butti motifs across the field
  ctx.strokeStyle = zariHex;
  ctx.fillStyle = zariHex;
  const step = 32;
  for (let row = 1; row < size / step - 1; row++) {
    for (let col = 0; col < size / step; col++) {
      const cx = col * step + (row % 2 === 0 ? 16 : 0);
      const cy = row * step + 16;
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx + 6, cy);
      ctx.lineTo(cx, cy + 8);
      ctx.lineTo(cx - 6, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const drawBorder = (yTop: number, flip: boolean) => {
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = zariHex;
    ctx.fillRect(0, yTop, size, 18);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#3b1d06';
    ctx.fillRect(0, yTop + 4, size, 2);
    ctx.fillRect(0, yTop + 12, size, 2);

    ctx.globalAlpha = 0.74;
    ctx.fillStyle = zariHex;
    const base = flip ? yTop : yTop + 18;
    const dir = flip ? -1 : 1;
    for (let x = 0; x < size; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.lineTo(x + 8, base + dir * 9);
      ctx.lineTo(x + 16, base);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.7;
    for (let x = 8; x < size; x += 16) {
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(x, yTop + 9, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawBorder(0, false);
  drawBorder(size - 18, true);

  ctx.globalAlpha = 1;
  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Cached embossed Indian temple filigree / repousse bump map (linear NoColorSpace).
 */
export function getFiligreeGoldBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_filigree_gold';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(9001);

  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 7;
    const bright = rand() > 0.5 ? 148 : 96;
    drawWrappedBlob(ctx, size, x, y, r, `rgba(${bright},${bright},${bright},0.35)`, 'rgba(120,120,120,0)');
  }

  ctx.strokeStyle = '#d8d8d8';
  ctx.lineWidth = 2.5;
  for (let row = 0; row < 4; row++) {
    const cy = row * 64 + 32;
    for (let col = 0; col < 4; col++) {
      const cx = col * 64 + (row % 2 === 0 ? 32 : 0);
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.stroke();
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        ctx.fillStyle = '#efefef';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#e2e2e2';
    for (let x = 4; x < size; x += 12) {
      ctx.beginPath();
      ctx.arc(x, row * 64 + 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Cached hammered Asura plate armor albedo with beveled scale-seams, patina, scratches, and rivets.
 */
export function getAsuraArmorTexture(
  baseHex: string,
  trimHex = '#7c4a21'
): THREE.CanvasTexture {
  const key = `asura_armor_${baseHex}_${trimHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle oxidized grime & hammer-blushed steel variation
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 16;
    const col = rand() > 0.5 ? 'rgba(200,210,225,' : 'rgba(8,6,10,';
    drawWrappedBlob(ctx, size, x, y, r, `${col}0.12)`, `${col}0)`);
  }

  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2 + rand() * 3, 2);
  }

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
    grad.addColorStop(0, 'rgba(255,250,240,0.14)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, size, rowH);

    ctx.strokeStyle = 'rgba(0,0,0,0.58)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y + rowH - 1);
    ctx.lineTo(size, y + rowH - 1);
    ctx.stroke();

    ctx.fillStyle = trimHex;
    ctx.globalAlpha = 0.56;
    const off = r % 2 === 0 ? 0 : 16;
    for (let x = off; x < size; x += 32) {
      ctx.beginPath();
      ctx.arc(x + 8, y + 8, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Fine metallic battle edge scratches
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI;
    const len = 6 + rand() * 22;
    ctx.strokeStyle = 'rgba(220,226,236,0.16)';
    ctx.lineWidth = 0.8;
    drawWrappedStroke(ctx, size, x, y, x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  }

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Cached keeled dragon / serpent / makara overlapping scale bump map (linear).
 */
export function getScaleBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_scales_keeled';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, size, size);

  const dx = 28;
  const dy = 18;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      const g = ctx.createRadialGradient(cx, cy - 2, 1.5, cx, cy, 16);
      g.addColorStop(0, '#ededed');
      g.addColorStop(0.65, '#8c8c8c');
      g.addColorStop(1, '#1a1a1a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.quadraticCurveTo(cx + 15, cy, cx, cy + 12);
      ctx.quadraticCurveTo(cx - 15, cy, cx, cy - 11);
      ctx.fill();

      // Central dorsal keel ridge
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 9);
      ctx.stroke();
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

export function getSerpentRoughnessTexture(): THREE.CanvasTexture {
  const key = 'rough_serpent_scales';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte dark interstitial skin between scales
  ctx.fillStyle = 'rgb(205,205,205)';
  ctx.fillRect(0, 0, size, size);

  const dx = 28;
  const dy = 18;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      const g = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy, 13);
      g.addColorStop(0, 'rgb(68,68,68)');
      g.addColorStop(0.75, 'rgb(118,118,118)');
      g.addColorStop(1, 'rgb(198,198,198)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Cached overlapping keeled scale albedo texture with natural per-scale variation.
 */
export function getSerpentScaleTexture(
  baseHex: string,
  highlightHex: string
): THREE.CanvasTexture {
  const key = `serpent_scale_${baseHex}_${highlightHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const [br, bg, bb] = hexToRgb(baseHex);

  ctx.fillStyle = `rgb(${Math.round(br * 0.45)},${Math.round(bg * 0.45)},${Math.round(bb * 0.52)})`;
  ctx.fillRect(0, 0, size, size);

  const dx = 28;
  const dy = 18;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      const tone = 0.84 + rand() * 0.34;
      ctx.fillStyle = `rgb(${Math.min(255, Math.round(br * tone))},${Math.min(255, Math.round(bg * tone))},${Math.min(255, Math.round(bb * tone))})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.quadraticCurveTo(cx + 15, cy, cx, cy + 12);
      ctx.quadraticCurveTo(cx - 15, cy, cx, cy - 11);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = highlightHex;
      ctx.globalAlpha = 0.14 + rand() * 0.14;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 3.6, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Cached organic wrinkled hide bump map (linear) for Airavata, buffalo, ram, and dragon wings.
 */
export function getHideBumpTexture(): THREE.CanvasTexture {
  const key = 'bump_hide';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(7723);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 34;
    const ang = (rand() - 0.5) * 0.65;
    ctx.strokeStyle =
      rand() > 0.45 ? 'rgba(42,42,42,0.34)' : 'rgba(205,205,205,0.22)';
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.5,
      y + Math.sin(ang) * len * 0.5 + (rand() - 0.5) * 6,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Cached subtle iridescent peacock scallop-plumage texture for Paravani's body & wings.
 */
export function getPeacockPlumageTexture(): THREE.CanvasTexture {
  const key = 'peacock_plumage';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#046c4e';
  ctx.fillRect(0, 0, size, size);

  const dx = 24;
  const dy = 14;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      const g = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy, 13);
      g.addColorStop(0, '#2dd4bf');
      g.addColorStop(0.55, '#059669');
      g.addColorStop(1, '#064e3b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Cached carved temple-relief bronze/gold panel texture for chariot decks & prow aprons.
 */
export function getChariotPanelTexture(accentHex: string): THREE.CanvasTexture {
  const key = `chariot_panel_${accentHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#d99b26');
  g.addColorStop(0.5, '#b7791f');
  g.addColorStop(1, '#7c4a0e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, size - 24, size - 24);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  for (const cx of [64, 128, 192]) {
    const cy = 128;
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? '#fcd34d' : accentHex;
      ctx.globalAlpha = p % 2 === 0 ? 0.72 : 0.45;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 10, 5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return registerSharedTexture(key, canvas, true, true);
}

/**
 * Cached delicate translucent lotus-mandala ground aura texture beneath the Deva.
 */
export function getAuraMandalaTexture(accentHex: string): THREE.CanvasTexture {
  const key = `aura_mandala_${accentHex}`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 52, cx, cy, 124);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(0.65, `${accentHex}44`);
  glow.addColorStop(0.84, `${accentHex}6e`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.68;
  ctx.beginPath();
  ctx.arc(cx, cy, 104, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.strokeStyle = i % 2 === 0 ? '#fef3c7' : accentHex;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(86, -8);
    ctx.quadraticCurveTo(108, 0, 118, 0);
    ctx.quadraticCurveTo(108, 0, 86, 8);
    ctx.stroke();
    ctx.restore();
  }

  ctx.globalAlpha = 1;
  return registerSharedTexture(key, canvas, true, false);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    6,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type TerrainTextureVariant = 'rock' | 'meadow' | 'volcanic' | 'sand' | 'cloud';

/**
 * Seamless linear bump map for dressed ashlar temple masonry: recessed mortar joints,
 * beveled block edges, directional chisel strokes, and subtle weathered pitting.
 */
export function getStoneBumpTexture(): THREE.CanvasTexture {
  const key = 'stone_ashlar_bump_v1';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = 'rgb(148,148,148)';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  const cols = 2;
  const colW = size / cols;

  // Individual block tonal height variation & beveled rims
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const tone = Math.round(138 + rand() * 34);
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Soft bright top/left chisel bevel, recessed bottom/right edge
      ctx.strokeStyle = `rgba(220,220,220,0.34)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + rowH - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + colW - 4, y + 4);
      ctx.stroke();

      ctx.strokeStyle = `rgba(60,60,60,0.36)`;
      ctx.beginPath();
      ctx.moveTo(x + colW - 4, y + 4);
      ctx.lineTo(x + colW - 4, y + rowH - 4);
      ctx.lineTo(x + 4, y + rowH - 4);
      ctx.stroke();

      // Fine hand-dressed chisel lines inside block
      ctx.strokeStyle = 'rgba(205,205,205,0.09)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 14; k++) {
        const lx = x + 6 + rand() * (colW - 18);
        const ly = y + 6 + rand() * (rowH - 12);
        const len = 8 + rand() * 14;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + len, ly + (rand() - 0.5) * 2.5);
        ctx.stroke();
      }
    }
  }

  // Soft mineral pitting and weathered grain (wrapped seamlessly)
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 4 + rand() * 14;
    const dark = rand() > 0.42;
    drawWrappedBlob(
      ctx,
      size,
      x,
      y,
      rad,
      dark ? 'rgba(55,55,55,0.16)' : 'rgba(225,225,225,0.12)',
      'rgba(128,128,128,0)'
    );
  }

  // Deep recessed mortar courses
  ctx.strokeStyle = 'rgb(28,28,28)';
  ctx.lineWidth = 4;
  for (let r = 0; r <= rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let x = offset; x <= size; x += colW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  // Fine surface micro-pitting
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(24,24,24,0.22)' : 'rgba(235,235,235,0.14)';
    ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear roughness map matching `getStoneBumpTexture`: matte recessed mortar
 * joints and moderately weathered, slightly smoother worn stone faces.
 */
export function getStoneRoughnessTexture(): THREE.CanvasTexture {
  const key = 'stone_ashlar_rough_v1';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = 'rgb(206,206,206)';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  const cols = 2;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const v = Math.round(178 + rand() * 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  for (let i = 0; i < 80; i++) {
    drawWrappedBlob(
      ctx,
      size,
      rand() * size,
      rand() * size,
      10 + rand() * 28,
      rand() > 0.5 ? 'rgba(148,148,148,0.18)' : 'rgba(238,238,238,0.18)',
      'rgba(200,200,200,0)'
    );
  }

  ctx.strokeStyle = 'rgb(246,246,246)';
  ctx.lineWidth = 5;
  for (let r = 0; r <= rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let x = offset; x <= size; x += colW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear relief bump map for carved Vedic temple friezes, plinth bands,
 * and shikhara/gopuram cornices (padma lotus petals, ratna bead rows, and kudu arches).
 */
export function getCarvedReliefBumpTexture(): THREE.CanvasTexture {
  const key = 'temple_carved_relief_bump_v1';
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = 'rgb(78,78,78)';
  ctx.fillRect(0, 0, size, size);

  // Horizontal molding fillet bands
  const fillets: Array<[number, number, number]> = [
    [0, 14, 185],
    [14, 6, 42],
    [52, 8, 198],
    [60, 5, 38],
    [118, 12, 208],
    [130, 5, 40],
    [194, 8, 198],
    [202, 5, 38],
    [242, 14, 185],
  ];
  for (const [y, h, tone] of fillets) {
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    ctx.fillRect(0, y, size, h);
  }

  // Upper & lower repeating ratna bead rows
  const beadCount = 16;
  for (const by of [36, 224]) {
    for (let i = 0; i < beadCount; i++) {
      const bx = (i + 0.5) * (size / beadCount);
      drawWrappedBlob(ctx, size, bx, by, 7.5, 'rgba(240,240,240,0.95)', 'rgba(62,62,62,0)');
    }
  }

  // Upper band: downward-pointing carved padma lotus petals (y = 65..118)
  const petalCount = 8;
  const pw = size / petalCount;
  for (let i = 0; i < petalCount; i++) {
    const cx = (i + 0.5) * pw;
    const grad = ctx.createLinearGradient(cx, 66, cx, 114);
    grad.addColorStop(0, 'rgb(228,228,228)');
    grad.addColorStop(0.65, 'rgb(186,186,186)');
    grad.addColorStop(1, 'rgb(96,96,96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - pw * 0.44, 66);
    ctx.quadraticCurveTo(cx - pw * 0.36, 102, cx, 115);
    ctx.quadraticCurveTo(cx + pw * 0.36, 102, cx + pw * 0.44, 66);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgb(34,34,34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Central raised spine rib
    ctx.strokeStyle = 'rgb(245,245,245)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, 68);
    ctx.lineTo(cx, 108);
    ctx.stroke();
  }

  // Lower band: arched kudu / horseshoe chaitya frieze niches (y = 135..194)
  const nicheCount = 4;
  const nw = size / nicheCount;
  for (let i = 0; i < nicheCount; i++) {
    const cx = (i + 0.5) * nw;
    ctx.strokeStyle = 'rgb(225,225,225)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, 168, 19, Math.PI * 0.92, Math.PI * 0.08, false);
    ctx.stroke();

    ctx.fillStyle = 'rgb(36,36,36)';
    ctx.beginPath();
    ctx.arc(cx, 170, 12, Math.PI, 0, false);
    ctx.lineTo(cx + 12, 190);
    ctx.lineTo(cx - 12, 190);
    ctx.closePath();
    ctx.fill();

    // Center raised rosette diamond
    ctx.fillStyle = 'rgb(218,218,218)';
    ctx.beginPath();
    ctx.moveTo(cx, 158);
    ctx.lineTo(cx + 6, 170);
    ctx.lineTo(cx, 182);
    ctx.lineTo(cx - 6, 170);
    ctx.closePath();
    ctx.fill();

    // Flanking pilaster rib
    ctx.fillStyle = 'rgb(190,190,190)';
    ctx.fillRect(cx - nw * 0.5 - 3, 136, 6, 56);
    ctx.fillRect(cx + nw * 0.5 - 3, 136, 6, 56);
  }

  // Fine weathered sandstone grain
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear bump map for outer realm terrain surfaces and crag cliffs.
 */
export function getTerrainBumpTexture(
  variant: TerrainTextureVariant = 'rock'
): THREE.CanvasTexture {
  const key = `terrain_bump_${variant}_v1`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);

  const blobCount = variant === 'cloud' ? 75 : variant === 'sand' ? 60 : 120;
  for (let i = 0; i < blobCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r =
      variant === 'cloud'
        ? 18 + rand() * 38
        : variant === 'meadow'
        ? 8 + rand() * 20
        : 10 + rand() * 30;
    const light = rand() > 0.48;
    const alpha = variant === 'cloud' ? 0.14 : variant === 'sand' ? 0.1 : 0.18;
    drawWrappedBlob(
      ctx,
      size,
      x,
      y,
      r,
      light ? `rgba(232,232,232,${alpha})` : `rgba(34,34,34,${alpha})`,
      'rgba(128,128,128,0)'
    );
  }

  // Directional geological strata, sand ripples, or volcanic fractures
  const strokeCount = variant === 'volcanic' ? 56 : variant === 'meadow' ? 95 : 42;
  for (let i = 0; i < strokeCount; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    if (variant === 'meadow') {
      const len = 5 + rand() * 10;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(210,210,210,0.16)' : 'rgba(52,52,52,0.16)';
      ctx.lineWidth = 1.2;
      drawWrappedStroke(ctx, size, x0, y0, x0 + (rand() - 0.5) * 4, y0 - len * 0.5, x0 + (rand() - 0.5) * 8, y0 - len);
    } else if (variant === 'volcanic') {
      const ang = rand() * Math.PI * 2;
      const len = 24 + rand() * 58;
      ctx.strokeStyle = 'rgba(18,18,18,0.42)';
      ctx.lineWidth = 1.4 + rand() * 1.8;
      drawWrappedStroke(
        ctx,
        size,
        x0,
        y0,
        x0 + Math.cos(ang + 0.35) * len * 0.5,
        y0 + Math.sin(ang + 0.35) * len * 0.5,
        x0 + Math.cos(ang) * len,
        y0 + Math.sin(ang) * len
      );
    } else {
      // Strata / ripple lines
      const len = 48 + rand() * 96;
      const drift = (rand() - 0.5) * (variant === 'sand' ? 6 : 16);
      ctx.strokeStyle = rand() > 0.45 ? 'rgba(220,220,220,0.14)' : 'rgba(42,42,42,0.16)';
      ctx.lineWidth = variant === 'sand' ? 2.5 : 1.8 + rand() * 2.2;
      drawWrappedStroke(ctx, size, x0, y0, x0 + len * 0.5, y0 + drift, x0 + len, y0 + drift * 0.4);
    }
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Seamless linear roughness map paired with `getTerrainBumpTexture`.
 */
export function getTerrainRoughnessTexture(
  variant: TerrainTextureVariant = 'rock'
): THREE.CanvasTexture {
  const key = `terrain_rough_${variant}_v1`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));

  const base =
    variant === 'volcanic'
      ? 188
      : variant === 'cloud'
      ? 228
      : variant === 'meadow'
      ? 222
      : 212;
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 85; i++) {
    drawWrappedBlob(
      ctx,
      size,
      rand() * size,
      rand() * size,
      14 + rand() * 34,
      rand() > 0.5 ? 'rgba(246,246,246,0.2)' : 'rgba(148,148,148,0.18)',
      `rgba(${base},${base},${base},0)`
    );
  }

  return registerSharedTexture(key, canvas, false, true);
}

/**
 * Shared linear radial stone-flagstone bump map paired with `createArenaFloorTexture`
 * (clamped radial paving with recessed mortar rings and carved radial grooves).
 */
export function getArenaFloorBumpTexture(themeKind = 'default'): THREE.CanvasTexture {
  const key = `arena_floor_bump_${themeKind}_v1`;
  const cached = _sharedTextureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(hashString(key));
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgb(154,154,154)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 176 : 126;
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
  }

  const rings =
    themeKind === 'dharma_obsidian'
      ? [68, 124, 178, 224]
      : themeKind === 'dawn_meadow' || themeKind === 'alakapuri_gold'
      ? [56, 108, 158, 204, 240]
      : [62, 118, 172, 220];

  ctx.strokeStyle = 'rgb(42,42,42)';
  ctx.lineWidth = 3;
  for (let ri = 0; ri < rings.length; ri++) {
    const r0 = ri === 0 ? 28 : rings[ri - 1];
    const r1 = rings[ri];
    const segs = 12 + ri * 8;
    const off = (ri % 2) * (Math.PI / segs);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2 + off;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Raised subtle inlaid medallion rim
  ctx.strokeStyle = 'rgb(218,218,218)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.stroke();

  return registerSharedTexture(key, canvas, false, false);
}


