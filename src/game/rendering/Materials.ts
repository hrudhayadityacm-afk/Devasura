import * as THREE from 'three';
import type { ArenaTheme } from '../../types/game';
import {
  getArmorBumpTexture,
  getArmorRoughnessTexture,
  getAsuraArmorTexture,
  getClothBumpTexture,
  getClothRoughnessTexture,
  getEyeIrisTexture,
  getFiligreeGoldBumpTexture,
  getGoldRoughnessTexture,
  getHairBumpTexture,
  getHairTexture,
  getHornBumpTexture,
  getIvoryTexture,
  getLeatherAlbedoTexture,
  getLeatherBumpTexture,
  getScaleBumpTexture,
  getScleraTexture,
  getSerpentRoughnessTexture,
  getSerpentScaleTexture,
  getSilkBrocadeTexture,
  getSkinAlbedoTexture,
  getSkinBumpTexture,
  getSkinRoughnessTexture,
} from './ProceduralTextures';

/**
 * Creates a procedural GLSL Sky Dome tailored to each of the 10 mythological realms:
 * animated clouds, per-realm sun placement, crepuscular dawn/solar rays, twilight
 * nebula, aurora borealis, underworld eclipse corona, swirling celestial storm eye,
 * underlit volcanic ash clouds, stars, and storm lightning flashes.
 * Uses strictly GLSL-ES safe exponentiation (no pow() on negative or zero bases).
 */
export function createProceduralSkyMaterial(
  arena: ArenaTheme
): THREE.ShaderMaterial {
  const k = arena.themeKind;
  // Mode encodes realm-specific sky phenomena:
  // 0=storm, 1=dawn rays, 2=wind vortex, 3=volcanic ash, 4=ocean nebula,
  // 5=eclipse corona, 6=aurora, 7=solar corona, 8=krauncha sunset, 9=swarga supercell
  const modeMap: Record<ArenaTheme['themeKind'], number> = {
    storm_plateau: 0,
    dawn_meadow: 1,
    wind_spire: 2,
    sacred_hearth: 3,
    cosmic_ocean: 4,
    dharma_obsidian: 5,
    alakapuri_gold: 6,
    solar_skybridge: 7,
    krauncha_peak: 8,
    swarga_tempest: 9,
  };
  const sunDirMap: Record<ArenaTheme['themeKind'], [number, number, number]> = {
    storm_plateau: [0.35, 0.42, -0.84],
    dawn_meadow: [0.18, 0.16, -0.97],
    wind_spire: [-0.28, 0.48, -0.83],
    sacred_hearth: [0.22, 0.24, -0.94],
    cosmic_ocean: [-0.24, 0.42, -0.87],
    dharma_obsidian: [0.0, 0.36, -0.93],
    alakapuri_gold: [0.46, 0.28, -0.84],
    solar_skybridge: [0.0, 0.22, -0.975],
    krauncha_peak: [0.0, 0.2, -0.98],
    swarga_tempest: [0.0, 0.72, -0.69],
  };
  const sd = sunDirMap[k];

  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: modeMap[k] },
      uTopColor: { value: new THREE.Color(arena.skyTop) },
      uHorizonColor: { value: new THREE.Color(arena.skyHorizon) },
      uSunColor: { value: new THREE.Color(arena.sunColor) },
      uAccentColor: { value: new THREE.Color(arena.accentColor) },
      uSunDir: { value: new THREE.Vector3(sd[0], sd[1], sd[2]).normalize() },
      uLightning: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform int uMode;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uAccentColor;
      uniform vec3 uSunDir;
      uniform float uLightning;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      float safePow(float x, float e) {
        return pow(max(x, 0.0001), e);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float gradExp = (uMode == 1 || uMode == 7 || uMode == 8) ? 0.44 : (uMode == 4 || uMode == 5) ? 0.62 : 0.55;
        vec3 sky = mix(uHorizonColor, uTopColor, safePow(h, gradExp));

        // Subtle below-horizon darkening for deep chasm/sky realms
        if (dir.y < 0.0) {
          sky = mix(uHorizonColor, uTopColor * 0.45, clamp(-dir.y * 2.2, 0.0, 1.0));
        }

        vec3 sunDir = normalize(uSunDir);
        float sunAmt = clamp(dot(dir, sunDir), 0.0, 1.0);
        float az = atan(dir.x, -dir.z);

        // Realm-specific celestial disc & atmospheric sky motifs
        if (uMode == 5) {
          // Dharma Obsidian: dark eclipse disc ringed by sharp violet corona
          float corona = smoothstep(0.965, 0.992, sunAmt) * (1.0 - smoothstep(0.992, 0.996, sunAmt));
          float halo = safePow(sunAmt, 14.0) * 0.55;
          sky += uAccentColor * (halo + corona * 2.1);
          float disc = smoothstep(0.9935, 0.9965, sunAmt);
          sky = mix(sky, vec3(0.02, 0.01, 0.04), disc);
        } else if (uMode == 7) {
          // Solar Skybridge: colossal blazing sun with 12-spoke crepuscular rays
          vec3 upRef = vec3(0.0, 1.0, 0.0);
          vec3 sRight = normalize(cross(upRef, sunDir));
          vec3 sUp = cross(sunDir, sRight);
          float rAng = atan(dot(dir, sUp), dot(dir, sRight)) + uTime * 0.05;
          float rays = 0.5 + 0.5 * cos(rAng * 12.0);
          float rayMask = safePow(sunAmt, 4.0) * (1.0 - smoothstep(0.985, 0.995, sunAmt));
          sky += uSunColor * rays * rayMask * 0.58;
          sky += uSunColor * safePow(sunAmt, 6.0) * 0.62;
          sky += vec3(1.0, 0.97, 0.88) * smoothstep(0.978, 0.988, sunAmt) * 1.45;
        } else if (uMode == 1) {
          // Dawn Meadow: soft warm fan of golden morning rays
          float rays = 0.5 + 0.5 * sin(az * 9.0 + uTime * 0.08);
          sky += uSunColor * rays * safePow(sunAmt, 5.0) * 0.28 * smoothstep(0.0, 0.18, h);
          sky += uSunColor * safePow(sunAmt, 7.0) * 0.52;
          sky += vec3(1.0, 0.96, 0.86) * smoothstep(0.990, 0.996, sunAmt) * 1.35;
        } else if (uMode == 9) {
          // Swarga Tempest: muted bright moon-eye inside the zenith cyclone
          sky += uSunColor * safePow(sunAmt, 5.0) * 0.34;
          sky += uSunColor * smoothstep(0.992, 0.998, sunAmt) * 0.95;
        } else {
          // Standard soft celestial sun / moon halo
          float discSize = (uMode == 8 || uMode == 3) ? 0.988 : 0.993;
          sky += uSunColor * safePow(sunAmt, 7.0) * (uMode == 8 ? 0.58 : 0.42);
          sky += uSunColor * smoothstep(discSize, discSize + 0.0055, sunAmt) * (uMode == 0 ? 0.72 : 1.25);
        }

        // Cosmic Ocean: tilted shimmering nebula band
        if (uMode == 4 && dir.y > 0.02) {
          float bd = (dir.x * 0.62 - dir.y * 0.72 + dir.z * 0.25 + 0.22) * 3.8;
          float band = exp(-(bd * bd));
          float neb = fbm(dir.xz * 3.2 + vec2(dir.y * 2.0, uTime * 0.01));
          sky += mix(uAccentColor, uSunColor, neb) * band * smoothstep(0.32, 0.82, neb) * 0.42 * smoothstep(0.02, 0.25, h);
        }

        // Alakapuri Gold: rippling emerald-gold Himalayan aurora ribbons
        if (uMode == 6 && dir.y > 0.08) {
          float wave1 = sin(az * 4.5 + uTime * 0.42 + fbm(vec2(az * 2.0, uTime * 0.08)) * 3.0);
          float curtain = smoothstep(0.18, 0.68, h) * (1.0 - smoothstep(0.55, 0.92, h));
          float ribbon = smoothstep(0.25, 0.95, 0.5 + 0.5 * wave1) * curtain;
          float streak = 0.65 + 0.35 * sin(az * 26.0 - uTime * 0.9);
          vec3 aurCol = mix(uAccentColor, uSunColor, smoothstep(0.22, 0.62, h));
          sky += aurCol * ribbon * streak * 0.46;
        }

        // Cloud layer (swirling cyclone eye for Wind Spire & Swarga Tempest, linear drift elsewhere)
        vec2 cloudUv;
        float cloudMask = 0.0;
        if (uMode == 2 || uMode == 9) {
          float rXZ = length(dir.xz) / (abs(dir.y) + 0.28);
          float swirl = (uMode == 9 ? 2.1 : 1.35) * rXZ + uTime * (uMode == 2 ? 0.28 : 0.16);
          float ca = az + swirl;
          cloudUv = vec2(cos(ca), sin(ca)) * rXZ * 0.85;
          float c = fbm(cloudUv);
          float eyeClear = (uMode == 9) ? smoothstep(0.18, 0.52, length(dir.xz)) : smoothstep(0.12, 0.42, length(dir.xz));
          cloudMask = smoothstep(0.4, 0.76, c) * smoothstep(0.02, 0.32, h) * eyeClear;
        } else {
          float speed = (uMode == 0 || uMode == 8) ? 0.038 : 0.015;
          cloudUv = dir.xz / (abs(dir.y) + 0.34) * (uMode == 0 ? 1.75 : 1.35) + vec2(uTime * speed, uTime * speed * 0.45);
          float c = fbm(cloudUv);
          float lo = (uMode == 0 || uMode == 3 || uMode == 8) ? 0.36 : 0.48;
          cloudMask = smoothstep(lo, lo + 0.34, c) * smoothstep(0.02, 0.34, h);
        }

        if (uMode == 3 || uMode == 8) {
          // Underlit volcanic fireglow clouds (dark tops, glowing embers beneath)
          vec3 cloudCol = mix(uAccentColor * 1.15, uTopColor * 0.55, smoothstep(0.06, 0.48, h));
          sky = mix(sky, cloudCol, cloudMask * 0.56);
        } else {
          vec3 cloudTint = mix(uHorizonColor, uSunColor, (uMode == 1 || uMode == 7) ? 0.62 : 0.34);
          sky = mix(sky, cloudTint, cloudMask * (uMode == 0 || uMode == 9 ? 0.52 : 0.34));
        }

        // Distant storm lightning illumination
        sky += uSunColor * uLightning * (0.25 + cloudMask * 0.95);

        // Starfield (brighter in twilight/night realms, hidden in blazing solar/volcanic daytime)
        float starStrength = (uMode == 4 || uMode == 5 || uMode == 6) ? 0.85 : (uMode == 9) ? 0.7 : (uMode == 0) ? 0.22 : (uMode == 1 || uMode == 7 || uMode == 3) ? 0.06 : 0.3;
        if (starStrength > 0.01 && h > 0.14) {
          float starField = step(0.9945, hash(floor(dir.xz / (h + 0.22) * 180.0)));
          float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + hash(floor(dir.xz * 90.0)) * 18.0);
          sky += uSunColor * starField * twinkle * smoothstep(0.16, 0.72, h) * starStrength * (1.0 - cloudMask * 0.85);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Ground-projected AoE danger zone shader.
 */
export function createAoETelegraphMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.NormalBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#ef4444') },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uOpacity: { value: 0.92 },
      uHalfAngle: { value: Math.PI },
      uDoubleRing: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      void main() {
        vLocal = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uHalfAngle;
      uniform float uDoubleRing;
      varying vec2 vLocal;

      void main() {
        float r = length(vLocal);
        if (r > 1.0) discard;

        float ang = abs(atan(vLocal.x, vLocal.y));
        if (ang > uHalfAngle) discard;

        float edgeMask = 1.0;
        if (uHalfAngle < 3.1) {
          edgeMask = smoothstep(uHalfAngle, uHalfAngle - 0.04, ang);
        }

        float outerRing = smoothstep(0.92, 0.96, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float innerWarnRing = uDoubleRing * smoothstep(0.82, 0.85, r) * (1.0 - smoothstep(0.87, 0.9, r)) * 0.7;

        float prog = clamp(uProgress, 0.0, 1.0);
        float fillBody = 1.0 - smoothstep(prog - 0.025, prog + 0.01, r);
        float fillRim = smoothstep(prog - 0.055, prog - 0.01, r) * (1.0 - smoothstep(prog, prog + 0.02, r));

        float coneLine = 0.0;
        if (uHalfAngle < 3.1) {
          coneLine = smoothstep(uHalfAngle - 0.06, uHalfAngle - 0.015, ang) * smoothstep(0.08, 0.14, r) * 0.65;
        }

        float pulse = 0.85 + 0.15 * sin(uTime * (12.0 + prog * 18.0));
        float urgent = smoothstep(0.72, 1.0, prog);

        float alpha = (0.14 + fillBody * (0.28 + urgent * 0.18) + fillRim * 0.65 + outerRing * 0.9 + innerWarnRing + coneLine) * edgeMask * uOpacity * pulse;
        vec3 col = mix(uColor, vec3(1.0, 0.95, 0.82), (fillRim * 0.5 + urgent * 0.35 + outerRing * 0.25));

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
      }
    `,
  });
}

/**
 * Animated PBR wave-displaced ocean material for Varuna's Cosmic Ocean horizon.
 */
export function createOceanHorizonMaterial(
  baseHex: string,
  crestHex: string
): { material: THREE.MeshStandardMaterial; updateTime: (t: number) => void } {
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseHex),
    roughness: 0.22,
    metalness: 0.55,
  });
  const timeUniform = { value: 0 };
  const crestColor = new THREE.Color(crestHex);

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveTime = timeUniform;
    shader.uniforms.uCrestColor = { value: crestColor };
    shader.vertexShader =
      `uniform float uWaveTime;\nvarying float vWaveH;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float w1 = sin(transformed.x * 0.14 + uWaveTime * 1.6) * cos(transformed.z * 0.12 - uWaveTime * 1.2);
         float w2 = sin((transformed.x + transformed.z) * 0.24 - uWaveTime * 2.1) * 0.45;
         float waveH = (w1 + w2) * 0.32;
         transformed.y += waveH;
         vWaveH = waveH;`
      );
    shader.fragmentShader =
      `uniform vec3 uCrestColor;\nvarying float vWaveH;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float foam = smoothstep(0.18, 0.42, vWaveH);
         diffuseColor.rgb = mix(diffuseColor.rgb, uCrestColor, foam * 0.42);`
      );
  };
  material.customProgramCacheKey = () => 'devasura_ocean_horizon_v1';

  return {
    material,
    updateTime: (t: number) => {
      timeUniform.value = t;
    },
  };
}

/**
 * Animated molten lava/magma shader with dark cooled basalt crust plates and
 * glowing flowing incandescent fissure veins (for Sacred Hearth & Krauncha Peak moats).
 */
export function createLavaMaterial(
  crustHex = '#2a0f0c',
  magmaHex = '#f97316',
  coreHex = '#fef08a'
): { material: THREE.ShaderMaterial; updateTime: (t: number) => void } {
  const timeUniform = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uCrust: { value: new THREE.Color(crustHex) },
      uMagma: { value: new THREE.Color(magmaHex) },
      uCore: { value: new THREE.Color(coreHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCrust;
      uniform vec3 uMagma;
      uniform vec3 uCore;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        vec2 p = vWorldPos.xz * 0.22;
        float warp = noise(p * 0.8 + vec2(uTime * 0.14, -uTime * 0.1));
        float n1 = noise(p + vec2(warp * 1.4, uTime * 0.18));
        float n2 = noise(p * 2.3 - vec2(uTime * 0.22, warp * 1.1));
        float vein = 1.0 - abs((n1 * 0.65 + n2 * 0.35) * 2.0 - 1.0);
        float pulse = 0.88 + 0.12 * sin(uTime * 1.8 + warp * 5.0);
        float glow = smoothstep(0.44, 0.86, vein) * pulse;
        float hot = smoothstep(0.76, 0.96, vein);
        vec3 col = mix(uCrust, uMagma * 1.25, glow);
        col = mix(col, uCore * 1.45, hot * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return {
    material,
    updateTime: (t: number) => {
      timeUniform.value = t;
    },
  };
}

/**
 * Animated shimmering sacred water shader with delicate golden/jade caustic ripples
 * for reflecting lotus ponds (Dawn Meadow), palace moats (Alakapuri), and foam rings.
 */
export function createSacredWaterMaterial(
  deepHex = '#11423e',
  shimmerHex = '#6ee7b7',
  opacity = 0.88
): { material: THREE.ShaderMaterial; updateTime: (t: number) => void } {
  const timeUniform = { value: 0 };
  const material = new THREE.ShaderMaterial({
    transparent: opacity < 0.99,
    depthWrite: opacity >= 0.95,
    uniforms: {
      uTime: timeUniform,
      uDeep: { value: new THREE.Color(deepHex) },
      uShimmer: { value: new THREE.Color(shimmerHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShimmer;
      uniform float uOpacity;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float r = length(p);
        float w1 = sin(p.x * 0.72 + uTime * 1.4) * cos(p.y * 0.64 - uTime * 1.1);
        float w2 = sin(r * 1.35 - uTime * 2.1 + atan(p.y, p.x) * 4.0) * 0.5;
        float caustic = smoothstep(0.45, 1.05, (w1 + w2) * 0.6 + 0.45);
        float ringShimmer = 0.5 + 0.5 * sin(r * 2.2 - uTime * 1.6);
        vec3 col = mix(uDeep, uShimmer, caustic * 0.44 + ringShimmer * 0.08);
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
  return {
    material,
    updateTime: (t: number) => {
      timeUniform.value = t;
    },
  };
}

/**
 * Translucent Fresnel vertical beam shader for Yama's Dharma Judgment and Indra's Vajra pillars.
 */
export function createSkyPillarMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 1.0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        float core = pow(abs(dot(n, v)), 1.35);
        float verticalFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float streak = 0.78 + 0.22 * sin(vUv.y * 28.0 - uTime * 22.0 + vUv.x * 12.0);
        vec3 col = mix(uColor, vec3(1.0), core * 0.65);
        float a = (0.28 + core * 0.72) * verticalFade * streak * uOpacity;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

/**
 * Injects physically inspired warm subsurface-scattering (SSS) terminator wrap
 * and gentle grazing backlighting into a PBR skin material while preserving full
 * Three.js lighting, shadows, IBL, and vertex-color ambient occlusion.
 */
function applySkinSubsurfaceShader(
  mat: THREE.MeshPhysicalMaterial,
  sssColorHex: string,
  strength = 0.28,
  rimStrength = 0.14
): void {
  const sssColor = new THREE.Color(sssColorHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: strength };
    shader.uniforms.uSssRim = { value: rimStrength };
    shader.fragmentShader =
      `uniform vec3 uSssColor;\nuniform float uSssStrength;\nuniform float uSssRim;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         #if NUM_DIR_LIGHTS > 0
           vec3 sssL = normalize(directionalLights[0].direction);
           float sssNdotL = dot(geometryNormal, sssL);
           float sssDist = (sssNdotL + 0.12) / 0.42;
           float sssBand = exp(-(sssDist * sssDist));
           float sssB = clamp(dot(geometryViewDir, normalize(-sssL + geometryNormal * 0.45)), 0.0, 1.0);
           float sssBack = sssB * sssB * sssB;
           float sssF = 1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
           float sssFres = sssF * sssF * sssF;
           vec3 sssLight = directionalLights[0].color * uSssColor * diffuseColor.rgb;
           reflectedLight.directDiffuse += sssLight * (sssBand * uSssStrength + sssBack * uSssRim);
           reflectedLight.indirectDiffuse += uSssColor * diffuseColor.rgb * (sssFres * uSssRim * 0.55);
         #endif`
      );
  };
  mat.customProgramCacheKey = () => 'devasura_skin_sss_v2';
}

function deriveDefaultSssHex(colorHex: string, isAsura: boolean): string {
  const c = new THREE.Color(colorHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (isAsura) {
    // Cool teal-slate Jalandhara/Vritra gets subtle deep cerulean-rose scatter; others muted blood-crimson
    if (hsl.h > 0.42 && hsl.h < 0.72) return '#2d6b7c';
    return '#962b2b';
  }
  if (hsl.h > 0.42 && hsl.h < 0.72) return '#5f87b8'; // Marut / Varuna / Vayu cool luminous skin
  if (hsl.s < 0.16 && hsl.l < 0.4) return '#6c5875'; // Yama dusk-slate skin
  return '#d64e2e'; // Warm blood-subsurface scatter for golden/amber/copper/sandalwood skin
}

export interface SkinMaterialOptions {
  vertexColors?: boolean;
  sssColor?: string;
  sssStrength?: number;
  roughness?: number;
  bumpScale?: number;
}

export function createSkinMaterial(
  colorHex: string,
  opts: SkinMaterialOptions = {}
): THREE.MeshPhysicalMaterial {
  const base = new THREE.Color(colorHex);
  const sssHex = opts.sssColor ?? deriveDefaultSssHex(colorHex, false);
  const sheenCol = base.clone().lerp(new THREE.Color('#fff2dc'), 0.45);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getSkinAlbedoTexture(colorHex, 'deva'),
    bumpMap: getSkinBumpTexture(false),
    bumpScale: opts.bumpScale ?? 0.0045,
    roughnessMap: getSkinRoughnessTexture(false),
    roughness: opts.roughness ?? 1.0,
    metalness: 0.0,
    specularIntensity: 0.4,
    sheen: 0.22,
    sheenRoughness: 0.74,
    sheenColor: sheenCol,
    clearcoat: 0.08,
    clearcoatRoughness: 0.54,
    envMapIntensity: 0.72,
    vertexColors: Boolean(opts.vertexColors),
  });
  applySkinSubsurfaceShader(mat, sssHex, opts.sssStrength ?? 0.3, 0.16);
  return mat;
}

/**
 * Rugged, veined, matte-organic Asura skin (extends MeshStandardMaterial so it works
 * seamlessly with EnemyAI.hitFlashMaterials without altering emissive on hit reset).
 */
export function createAsuraSkinMaterial(
  colorHex: string,
  opts: SkinMaterialOptions = {}
): THREE.MeshPhysicalMaterial {
  const base = new THREE.Color(colorHex);
  const sssHex = opts.sssColor ?? deriveDefaultSssHex(colorHex, true);
  const sheenCol = base.clone().lerp(new THREE.Color('#d8b4a6'), 0.32);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getSkinAlbedoTexture(colorHex, 'asura'),
    bumpMap: getSkinBumpTexture(true),
    bumpScale: opts.bumpScale ?? 0.011,
    roughnessMap: getSkinRoughnessTexture(true),
    roughness: opts.roughness ?? 1.0,
    metalness: 0.01,
    specularIntensity: 0.34,
    sheen: 0.18,
    sheenRoughness: 0.82,
    sheenColor: sheenCol,
    clearcoat: 0.04,
    clearcoatRoughness: 0.68,
    envMapIntensity: 0.62,
    emissive: new THREE.Color('#000000'),
    vertexColors: Boolean(opts.vertexColors),
  });
  applySkinSubsurfaceShader(mat, sssHex, opts.sssStrength ?? 0.22, 0.12);
  return mat;
}

export function createLipMaterial(
  skinHex: string,
  isAsura = false
): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(skinHex);
  const target = isAsura ? new THREE.Color('#3b1820') : new THREE.Color('#9c4b47');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const blended =
    hsl.h > 0.45 && hsl.h < 0.72
      ? c.clone().lerp(new THREE.Color('#5a4668'), isAsura ? 0.58 : 0.48)
      : c.clone().lerp(target, isAsura ? 0.62 : 0.46);
  blended.multiplyScalar(isAsura ? 0.78 : 0.88);
  return new THREE.MeshPhysicalMaterial({
    color: blended,
    roughness: isAsura ? 0.5 : 0.38,
    metalness: 0.0,
    clearcoat: isAsura ? 0.14 : 0.22,
    clearcoatRoughness: 0.34,
    specularIntensity: 0.48,
  });
}

export function createHairMaterial(
  baseHex = '#15131c',
  sheenHex = '#3d2e26'
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getHairTexture(baseHex, sheenHex),
    bumpMap: getHairBumpTexture(),
    bumpScale: 0.016,
    roughness: 0.46,
    metalness: 0.04,
    anisotropy: 0.78,
    sheen: 0.38,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(sheenHex),
    clearcoat: 0.16,
    clearcoatRoughness: 0.4,
  });
}

export function createEyeIrisMaterial(
  irisHex: string,
  style: 'deva' | 'asura' | 'dragon' = 'deva',
  emissiveIntensity = 0.24
): THREE.MeshPhysicalMaterial {
  const map = getEyeIrisTexture(irisHex, style);
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    emissive: new THREE.Color(style === 'deva' ? irisHex : irisHex),
    emissiveMap: map,
    emissiveIntensity,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 0.9,
  });
}

export function createScleraMaterial(
  tintHex = '#efe7dc',
  veined = false
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getScleraTexture(tintHex, veined),
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
  });
}

export function createLeatherMaterial(
  baseHex = '#2c1d15'
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: getLeatherAlbedoTexture(baseHex),
    bumpMap: getLeatherBumpTexture(),
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.04,
  });
}

export function createBrushedGoldMaterial(
  colorHex = '#d99e26'
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.88,
    roughnessMap: getGoldRoughnessTexture(),
    roughness: 1.0,
    bumpMap: getFiligreeGoldBumpTexture(),
    bumpScale: 0.008,
    anisotropy: 0.65,
    clearcoat: 0.24,
    clearcoatRoughness: 0.28,
  });
}

export function createClothMaterial(
  colorHex: string,
  zariHex = '#e6b85c'
): THREE.MeshPhysicalMaterial {
  const map = getSilkBrocadeTexture(colorHex, zariHex);
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    bumpMap: getClothBumpTexture(),
    bumpScale: 0.012,
    roughnessMap: getClothRoughnessTexture(),
    roughness: 1.0,
    metalness: 0.06,
    sheen: 0.72,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(zariHex),
    side: THREE.DoubleSide,
  });
}

export function createOrnateGoldMaterial(
  colorHex = '#e5ab2e',
  bumpScale = 0.018
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.9,
    roughnessMap: getGoldRoughnessTexture(),
    roughness: 1.0,
    anisotropy: 0.55,
    clearcoat: 0.28,
    clearcoatRoughness: 0.24,
    bumpMap: getFiligreeGoldBumpTexture(),
    bumpScale,
  });
}

export function createGemMaterial(
  colorHex: string,
  emissiveIntensity = 0.48
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(colorHex),
    emissiveIntensity,
    metalness: 0.12,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.45,
    iridescenceIOR: 1.48,
  });
}

export function createIvoryMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getIvoryTexture(),
    roughness: 0.3,
    metalness: 0.02,
    clearcoat: 0.34,
    clearcoatRoughness: 0.26,
  });
}

export function createHornMaterial(colorHex = '#231e24'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
    bumpMap: getHornBumpTexture(),
    bumpScale: 0.022,
  });
}

export function createIridescentPlumageMaterial(
  colorHex: string,
  map?: THREE.Texture
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(map ? '#ffffff' : colorHex),
    map: map ?? null,
    roughness: 0.34,
    metalness: 0.28,
    clearcoat: 0.3,
    clearcoatRoughness: 0.26,
    iridescence: 0.78,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [180, 480],
  });
}

export function createAsuraArmorMaterial(
  colorHex = '#2a2638',
  trimHex = '#9a6324'
): THREE.MeshStandardMaterial {
  const lifted = new THREE.Color(colorHex).lerp(new THREE.Color('#475569'), 0.16);
  const map = getAsuraArmorTexture(`#${lifted.getHexString()}`, trimHex);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    bumpMap: getArmorBumpTexture(),
    bumpScale: 0.022,
    roughnessMap: getArmorRoughnessTexture(),
    roughness: 1.0,
    metalness: 0.78,
  });
}

export function createSerpentScaleMaterial(
  baseHex = '#153052',
  highlightHex = '#38bdf8'
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: getSerpentScaleTexture(baseHex, highlightHex),
    bumpMap: getScaleBumpTexture(),
    bumpScale: 0.036,
    roughnessMap: getSerpentRoughnessTexture(),
    roughness: 1.0,
    metalness: 0.26,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
    iridescence: 0.38,
    iridescenceIOR: 1.36,
    emissive: new THREE.Color('#000000'),
  });
}

export function createEmissiveGlowMaterial(
  colorHex: string,
  intensity = 1.35
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: intensity,
    roughness: 0.24,
    metalness: 0.08,
  });
}
