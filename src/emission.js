import * as T from 'three'
import { customOrgan, organShape } from './designer.js'
import { floweringShape, fruitShape } from './plants/catalog.js'

// S2 Spirit Emission v2 (Huli: Nine Tails of Vengeance — seam-free, woodPart-targeted,
// 80/20 focal-contrast flowing dark-fantasy spirit energy with soft sub-bark penumbra,
// rich saturated HDR radiance for Bloom, and UE 5.8 _S2_EMISSIVE_MASK export parity).

export const emissionDefaults = {
  emissiveMode: 'none',
  emissiveTarget: 'auto',
  emissiveColor: '#e84a36',
  emissiveIntensity: 0,
  emissivePulse: 0.4,
  emissiveThreshold: 0.55,
  emissiveCoverage: 0.3,
}

export const emissionLimits = {
  emissiveIntensity: [0, 6],
  emissivePulse: [0, 2],
  emissiveThreshold: [0, 1],
  emissiveCoverage: [0.05, 1],
}

export const emissionOptions = {
  emissiveMode: ['none', 'fissures', 'tips', 'veins', 'spores', 'rim', 'full'],
  emissiveTarget: ['auto', 'trunk', 'branches', 'roots', 'tendrils', 'leaves', 'organs', 'fungi', 'all'],
}

export const emissionKeys = Object.keys(emissionDefaults)

export const emissionPresets = {
  off: {
    label: 'Off',
    shortLabel: 'Off',
    swatch: null,
    values: {
      emissiveMode: 'none',
      emissiveIntensity: 0,
    },
  },
  foxfire: {
    label: 'Foxfire Heartwood',
    shortLabel: 'Foxfire Heartwood',
    swatch: '#e84a36',
    values: {
      emissiveMode: 'fissures',
      emissiveTarget: 'trunk',
      emissiveColor: '#e84a36',
      emissiveIntensity: 2.4,
      emissivePulse: 0.5,
      emissiveThreshold: 0.62,
      emissiveCoverage: 0.28,
    },
  },
  lantern: {
    label: 'Spirit Lantern Blooms',
    shortLabel: 'Lantern Blooms',
    swatch: '#ff9068',
    values: {
      emissiveMode: 'full',
      emissiveTarget: 'organs',
      emissiveColor: '#ff9068',
      emissiveIntensity: 1.85,
      emissivePulse: 0.38,
      emissiveThreshold: 0.42,
      emissiveCoverage: 0.42,
    },
  },
  mirror: {
    label: 'Mirror Bioluminescence',
    shortLabel: 'Mirror Jade',
    swatch: '#4fe3d4',
    values: {
      emissiveMode: 'tips',
      emissiveTarget: 'auto',
      emissiveColor: '#4fe3d4',
      emissiveIntensity: 1.9,
      emissivePulse: 0.45,
      emissiveThreshold: 0.58,
      emissiveCoverage: 0.28,
    },
  },
  celestial: {
    label: 'Celestial Veins',
    shortLabel: 'Celestial Veins',
    swatch: '#f0be52',
    values: {
      emissiveMode: 'veins',
      emissiveTarget: 'trunk',
      emissiveColor: '#f0be52',
      emissiveIntensity: 2.1,
      emissivePulse: 0.35,
      emissiveThreshold: 0.64,
      emissiveCoverage: 0.25,
    },
  },
  abyssal: {
    label: 'Abyssal Spore',
    shortLabel: 'Abyssal Spore',
    swatch: '#a855f7',
    values: {
      emissiveMode: 'spores',
      emissiveTarget: 'auto',
      emissiveColor: '#a855f7',
      emissiveIntensity: 2.15,
      emissivePulse: 0.6,
      emissiveThreshold: 0.58,
      emissiveCoverage: 0.32,
    },
  },
}

const MODE_INDEX = {
  none: 0,
  fissures: 1,
  tips: 2,
  veins: 3,
  spores: 4,
  rim: 5,
  full: 6,
}

const TARGET_INDEX = {
  auto: 0,
  trunk: 1,
  branches: 2,
  roots: 3,
  tendrils: 4,
  leaves: 5,
  organs: 6,
  fungi: 7,
  all: 8,
}

const WOOD_TARGETS = new Set(['trunk', 'branches', 'roots', 'tendrils', 'all'])

export function hasOrganFeature(p) {
  if (!p || p.asset === 'rock' || p.asset === 'nature' || p.planes) return false
  if (customOrgan(p)) return true
  const organ = organShape(p)
  return Boolean(floweringShape(organ) || fruitShape(organ) || organ === 'cone')
}

export function resolveEmissiveTarget(p) {
  const target = p?.emissiveTarget ?? 'auto'
  if (target !== 'auto') return target
  if (p?.asset === 'nature') return 'fungi'
  const mode = p?.emissiveMode ?? 'none'
  if (hasOrganFeature(p) && ['tips', 'spores', 'rim', 'full'].includes(mode)) return 'organs'
  if (mode === 'fissures' || mode === 'veins') return 'trunk'
  if (mode === 'tips' || mode === 'spores') return 'leaves'
  return 'all'
}

export function isEmissionActive(p) {
  return Boolean(p && p.emissiveMode && p.emissiveMode !== 'none' && (p.emissiveIntensity ?? 0) > 0)
}

export function isPartEmissive(p, kind = 'bark') {
  if (!isEmissionActive(p) || p?.asset === 'rock') return false
  const eff = resolveEmissiveTarget(p)
  if (kind === 'bark') {
    if (p.asset === 'nature' || p.planes) return false
    return WOOD_TARGETS.has(eff)
  }
  if (p.asset === 'nature') return eff === 'fungi' || eff === 'all'
  if (eff === 'trunk' || eff === 'branches' || eff === 'roots' || eff === 'tendrils' || eff === 'fungi')
    return false
  if (eff === 'organs' && !hasOrganFeature(p)) return false
  return true
}

export function isEmissionAnimated(p) {
  return isEmissionActive(p) && (p.emissivePulse ?? 0) > 0
}

export function isImageTinted(image) {
  const data = image?.data
  if (!data) return false
  const step = Math.max(4, Math.floor(data.length / 4096) * 4)
  for (let i = 0; i < data.length; i += step) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2]
    if (Math.abs(r - g) > 3 || Math.abs(g - b) > 3 || Math.abs(r - b) > 3) return true
  }
  return false
}

// Keep standard MeshStandardMaterial emissive properties synced so GLTFExporter / GLB
// exports carry real PBR emissiveFactor, KHR_materials_emissive_strength, and emissiveTexture
// into Unreal Engine 5.8, Blender, and Unity — strictly honoring anatomical emissiveTarget.
export function syncMaterialEmission(material, p, emissiveMap = null, kind = material?.name || 'bark') {
  if (!material || p?.asset === 'rock') return
  const active = isPartEmissive(p, kind)
  const nextMap = active ? (emissiveMap ?? null) : null
  const hadMap = Boolean(material.emissiveMap)
  const hasMap = Boolean(nextMap)
  if (active) {
    const tinted = Boolean(nextMap?.userData?.s2EmissiveTinted) || isImageTinted(nextMap?.image)
    material.emissive.set(tinted ? '#ffffff' : (p.emissiveColor ?? emissionDefaults.emissiveColor))
    material.emissiveIntensity = p.emissiveIntensity ?? 0
  } else {
    material.emissive.setHex(0x000000)
    material.emissiveIntensity = 0
  }
  if (material.emissiveMap !== nextMap) {
    material.emissiveMap = nextMap
    if (hadMap !== hasMap) material.needsUpdate = true
  }
}

const EMISSION_PARS = /* glsl */ `
uniform float uEmissiveMode;
uniform float uEmissiveTarget;
uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uEmissivePulse;
uniform float uEmissiveThreshold;
uniform float uEmissiveCoverage;
uniform float uEmissiveTime;
uniform float uEmissiveHeight;
uniform float uEmissiveRadius;
uniform float uEmissiveIsLeaf;
uniform float uEmissiveIsNature;
uniform float uEmissiveHasOrgan;
uniform float uEmissiveIsCloseup;
uniform float uEmissiveHasWoodPart;
varying vec3 vS2LocalPos;
varying vec3 vS2WorldPos;
varying vec3 vS2ObjNormal;
varying vec3 vS2WoodPart;

float s2Hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 s2Hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float s2Noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(s2Hash31(i + vec3(0.0, 0.0, 0.0)), s2Hash31(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(s2Hash31(i + vec3(0.0, 1.0, 0.0)), s2Hash31(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(s2Hash31(i + vec3(0.0, 0.0, 1.0)), s2Hash31(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(s2Hash31(i + vec3(0.0, 1.0, 1.0)), s2Hash31(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

float s2Fbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    sum += amp * s2Noise3(p);
    p = p * 2.04 + vec3(13.7, 29.1, 7.3);
    amp *= 0.5;
  }
  // Normalize 3-octave sum (max 0.875) and stretch bell-curve range to [0, 1]
  return clamp((sum / 0.875 - 0.16) / 0.68, 0.0, 1.0);
}

vec2 s2Voronoi3(vec3 p) {
  vec3 n = floor(p);
  vec3 f = fract(p);
  float md = 8.0;
  float id = 0.0;
  for (int k = -1; k <= 1; k++) {
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec3 g = vec3(float(i), float(j), float(k));
        vec3 o = s2Hash33(n + g);
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < md) {
          md = d;
          id = o.x;
        }
      }
    }
  }
  return vec2(sqrt(md), id);
}
`

const EMISSION_FRAGMENT = /* glsl */ `
totalEmissiveRadiance = vec3(0.0);
if (uEmissiveMode > 0.5 && uEmissiveIntensity > 0.0001) {
  // Resolve 'auto' (0) into an anatomical target:
  // 1=trunk, 2=branches, 3=roots, 4=tendrils, 5=leaves, 6=organs, 7=fungi, 8=all
  float s2EffTarget = uEmissiveTarget;
  if (s2EffTarget < 0.5) {
    if (uEmissiveIsNature > 0.5) {
      s2EffTarget = 7.0;
    } else if (
      uEmissiveHasOrgan > 0.5 &&
      ((uEmissiveMode > 1.5 && uEmissiveMode < 2.5) || uEmissiveMode > 3.5)
    ) {
      s2EffTarget = 6.0;
    } else if (uEmissiveMode < 1.5 || (uEmissiveMode > 2.5 && uEmissiveMode < 3.5)) {
      s2EffTarget = 1.0;
    } else if (uEmissiveMode < 2.5 || (uEmissiveMode > 3.5 && uEmissiveMode < 4.5)) {
      s2EffTarget = 5.0;
    } else {
      s2EffTarget = 8.0;
    }
  }

  bool s2AllowPart = true;
  if (uEmissiveIsLeaf < 0.5) {
    // Bark: strictly silent when targeting leaves (5), organs (6), or fungi (7)
    if (s2EffTarget > 4.5 && s2EffTarget < 7.5) s2AllowPart = false;
  } else if (uEmissiveIsNature < 0.5) {
    // Leaves / organs: strictly silent when targeting wood parts (1..4) or fungi (7)
    if (s2EffTarget < 4.5 || (s2EffTarget > 6.5 && s2EffTarget < 7.5)) s2AllowPart = false;
  } else {
    // Fungi / nature: strictly silent when targeting wood/foliage/organ targets (1..6)
    if (s2EffTarget < 6.5) s2AllowPart = false;
  }

  if (s2AllowPart) {
    float s2Scale = max(uEmissiveHeight, 0.12);
    float s2HNorm = clamp(vS2LocalPos.y / s2Scale, 0.0, 1.0);
    float s2Radial = length(vS2LocalPos.xz) / max(uEmissiveRadius, 0.15);
    float s2Angle = atan(vS2LocalPos.z, vS2LocalPos.x + 1e-6);
    float s2Cov = clamp(uEmissiveCoverage, 0.05, 1.0);
    vec3 s2PNorm = vS2LocalPos / s2Scale;
    vec3 s2PDetail = vS2LocalPos / clamp(s2Scale, 0.22, 5.5);
    vec3 s2ObjN = normalize(vS2ObjNormal + vec3(0.0, 1e-5, 0.0));
    vec3 s2ViewN = normalize(normal + vec3(0.0, 0.0, 1e-5));
    vec3 s2ViewV = normalize(vViewPosition + vec3(0.0, 0.0, 1e-5));
    float s2NdotV = clamp(abs(dot(s2ViewN, s2ViewV)), 0.0, 1.0);
    float s2Fresnel = pow(max(0.0, 1.0 - s2NdotV), 2.35);

    vec2 s2Uv = vec2(0.5);
    #ifdef USE_MAP
      s2Uv = vMapUv;
    #endif
    #ifdef S2_BARK_PARALLAX
      s2Uv = barkUV;
      vec4 s2Orm = barkPacked;
      float s2YoungSkin = vSkin;
      float s2JointBlend = barkJointBlend;
    #else
      #ifdef USE_AOMAP
        vec4 s2Orm = texture2D(aoMap, vAoMapUv);
      #else
        vec4 s2Orm = vec4(1.0, 0.7, 0.0, 0.5);
      #endif
      float s2YoungSkin = 0.0;
      float s2JointBlend = 0.0;
    #endif

    float s2VertLuma = 1.0;
    #ifdef USE_COLOR
      s2VertLuma = clamp(dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.5);
    #endif
    float s2Crevice = clamp(0.64 * (1.0 - s2Orm.a) + 0.54 * clamp((0.88 - s2Orm.r) * 2.25, 0.0, 1.0), 0.0, 1.0);

    float s2TexMask = -1.0;
    #ifdef USE_EMISSIVEMAP
      #ifdef S2_BARK_PARALLAX
        vec3 s2TexEm = textureGrad(emissiveMap, barkUV, barkDx, barkDy).rgb;
        if (barkJointBlend > 0.001) {
          vec3 s2ParentEm = textureGrad(emissiveMap, barkParentUV, dx, dy).rgb;
          s2TexEm = mix(s2TexEm, s2ParentEm, barkJointBlend);
        }
      #else
        vec3 s2TexEm = texture2D(emissiveMap, vEmissiveMapUv).rgb;
      #endif
      s2TexMask = sqrt(max(0.0, max(s2TexEm.r, max(s2TexEm.g, s2TexEm.b))));
    #endif

    float s2Macro = 0.0;
    float s2Micro = 0.0;
    float s2SporeTwinkle = 1.0;

    if (uEmissiveIsLeaf < 0.5) {
      // ================================================================
      // BARK — TRUE woodPart ANATOMICAL TARGETING & SEAM-FREE FLOWING ENERGY
      // woodPart: x=role (0 trunk, 1 primary, 2 fork/twig, 3 root, 4 tendril, 5 snag/thorn),
      //           y=alongT (0..1), z=limbSeed (0..1)
      // ================================================================
      float s2Role = floor(vS2WoodPart.x + 0.5);
      float s2AlongT = clamp(vS2WoodPart.y, 0.0, 1.0);
      float s2LimbSeed = clamp(vS2WoodPart.z, 0.0, 1.0);

      float s2PartEnv = 0.0;
      if (uEmissiveHasWoodPart > 0.5) {
        if (s2EffTarget < 1.5) {
          // 1: TRUNK — strictly role 0 (main trunk + braided split-trunk stems) + smooth socket bleed into primary branch collars
          if (s2Role < 0.5) {
            s2PartEnv = smoothstep(0.012, 0.075, s2HNorm) * smoothstep(0.96, 0.58, s2AlongT) * (1.0 - 0.78 * s2YoungSkin);
          } else if (s2Role < 1.5 && s2JointBlend > 0.01) {
            // Organic collar bleed ONLY right at trunk-branch sockets so zero hard cutoff seam!
            s2PartEnv = smoothstep(0.16, 0.86, s2JointBlend) * smoothstep(0.20, 0.0, s2AlongT) * 0.85;
          }
        } else if (s2EffTarget < 2.5) {
          // 2: BRANCHES — strictly role 1 & 2 (primary scaffolds & forks), flowing along alongT with per-branch hero selectivity
          if (s2Role >= 0.5 && s2Role < 2.5) {
            float s2BranchPick = smoothstep(0.74 - 0.66 * s2Cov, 0.94 - 0.52 * s2Cov, s2LimbSeed);
            float s2AlongEnv = smoothstep(0.0, 0.12, s2AlongT) * smoothstep(0.92, 0.24, s2AlongT);
            s2PartEnv = s2AlongEnv * (0.14 + 0.86 * s2BranchPick) * (s2Role < 1.5 ? 1.0 : 0.74);
          }
        } else if (s2EffTarget < 3.5) {
          // 3: ROOTS — strictly role 3, flowing out from trunk collar and tapering smoothly toward root tips
          if (s2Role >= 2.5 && s2Role < 3.5) {
            float s2RootPick = smoothstep(0.72 - 0.64 * s2Cov, 0.94 - 0.52 * s2Cov, s2LimbSeed);
            s2PartEnv = smoothstep(0.88, 0.12, s2AlongT) * (0.20 + 0.80 * s2RootPick);
          }
        } else if (s2EffTarget < 4.5) {
          // 4: TENDRILS — strictly role 4 (hanging aerial vines & banyan drops)
          if (s2Role >= 3.5 && s2Role < 4.5) {
            float s2TendrilPick = smoothstep(0.70 - 0.62 * s2Cov, 0.92 - 0.50 * s2Cov, s2LimbSeed);
            s2PartEnv = smoothstep(0.02, 0.16, s2AlongT) * (0.45 + 0.55 * smoothstep(0.25, 0.92, s2AlongT)) * (0.22 + 0.78 * s2TendrilPick);
          }
        } else {
          // 8: ALL — trunk + branches primary, roots/tendrils heavily attenuated by collar taper, snags dark
          if (s2Role < 0.5) {
            s2PartEnv = smoothstep(0.012, 0.075, s2HNorm) * (1.0 - 0.55 * s2YoungSkin);
          } else if (s2Role < 2.5) {
            s2PartEnv = 0.72 * smoothstep(0.92, 0.24, s2AlongT);
          } else if (s2Role < 3.5) {
            s2PartEnv = 0.26 * smoothstep(0.52, 0.05, s2AlongT);
          } else if (s2Role < 4.5) {
            s2PartEnv = 0.22 * smoothstep(0.62, 0.08, s2AlongT);
          }
        }
      } else {
        // Legacy geometry fallback (no woodPart attribute)
        float s2NearGround = 1.0 - smoothstep(0.03, 0.16, s2HNorm);
        float s2RootSuppress = mix(1.0, smoothstep(2.45, 1.15, s2Radial), s2NearGround);
        float s2GroundFade = smoothstep(0.015, 0.085, s2HNorm) * s2RootSuppress;
        if (s2EffTarget < 1.5) s2PartEnv = s2GroundFade * smoothstep(0.92, 0.48, s2HNorm) * (1.0 - 0.88 * s2YoungSkin);
        else if (s2EffTarget < 2.5) s2PartEnv = smoothstep(0.18, 0.44, s2HNorm) * smoothstep(0.98, 0.72, s2HNorm) * (1.0 - 0.42 * s2YoungSkin);
        else if (s2EffTarget < 3.5) s2PartEnv = s2NearGround * smoothstep(1.05, 2.2, s2Radial);
        else if (s2EffTarget < 4.5) s2PartEnv = 0.0;
        else s2PartEnv = s2GroundFade * (1.0 - 0.55 * s2YoungSkin);
      }

      if (s2PartEnv > 0.001) {
        float s2MacroFbm = s2Fbm3(s2PNorm * vec3(2.6, 1.75, 2.6) + vec3(1.7, 0.4, 4.3));
        float s2PatchGate = smoothstep(0.76 - 0.58 * s2Cov, 0.94 - 0.46 * s2Cov, s2MacroFbm);
        float s2HollowCore = smoothstep(0.76, 0.32, s2VertLuma) * smoothstep(0.32 - 0.20 * s2Cov, 0.68 - 0.18 * s2Cov, s2MacroFbm);

        if (uEmissiveMode < 1.5 || (uEmissiveMode > 2.5 && uEmissiveMode < 3.5)) {
          // FISSURES (1) & VEINS (3):
          // Strictly C-infinity seamless 3D coordinates + integer-only azimuth harmonics (1.0 & 2.0 — ZERO +-PI seam!)
          float s2Drift = uEmissiveTime * uEmissivePulse * 0.08;
          float s2Warp = (s2Fbm3(vec3(s2PNorm.x * 2.4, s2HNorm * 3.0 - s2Drift, s2PNorm.z * 2.4)) - 0.5) * 2.6;
          float s2SharpA = mix(9.0, 2.2, s2Cov);
          float s2SharpB = mix(11.5, 2.8, s2Cov);
          float s2HelixA = pow(max(0.0, 1.0 - abs(sin(s2Angle - s2HNorm * 4.2 + s2Warp))), s2SharpA);
          float s2HelixB = pow(max(0.0, 1.0 - abs(cos(2.0 * s2Angle + s2HNorm * 2.8 - s2Warp * 0.75 + 2.1))), s2SharpB) * 0.76;
          // Pure 3D domain-warped spirit ribbon (seamless on bent trunks, horizontal limbs, roots & tendrils!)
          float s2Ribbon3D = pow(
            clamp(1.0 - abs(s2Fbm3(s2PNorm * vec3(2.3, 1.25, 2.3) + vec3(s2Warp * 0.55, -s2Drift, -s2Warp * 0.45)) * 2.0 - 1.0), 0.0, 1.0),
            mix(5.2, 1.8, s2Cov)
          );
          float s2ChannelGate = smoothstep(0.26 - 0.18 * s2Cov, 0.64 - 0.22 * s2Cov, s2MacroFbm);
          float s2Channels = (s2EffTarget < 1.5 || s2EffTarget >= 7.5)
            ? max(max(s2HelixA, s2HelixB), s2Ribbon3D * 0.85) * (0.28 + 0.85 * s2ChannelGate)
            : max(s2Ribbon3D, 0.35 + 0.65 * s2PatchGate);
          s2Macro = clamp(max(s2Channels, s2HollowCore * 1.18) * s2PartEnv, 0.0, 1.0);

          // Flowing organic 3D spirit rivers sculpted by deep bark crevices (NOT flat Voronoi mud-cracks!)
          vec3 s2Vp = vec3(s2PDetail.x * 2.9, s2PDetail.y * 0.95, s2PDetail.z * 2.9);
          float s2Vw = s2Fbm3(s2Vp + vec3(0.0, -s2Drift * 1.35, 0.0));
          float s2R1 = 1.0 - abs(s2Fbm3(s2Vp * 1.55 + vec3(s2Vw * 1.35)) * 2.0 - 1.0);
          float s2R2 = 1.0 - abs(s2Fbm3(s2Vp * 3.1 - vec3(s2Vw * 0.85)) * 2.0 - 1.0);
          float s2FlowRiver = max(pow(clamp(s2R1, 0.0, 1.0), 2.8), 0.72 * pow(clamp(s2R2, 0.0, 1.0), 3.4));
          float s2DeepCrack = pow(s2Crevice, 1.7);

          if (uEmissiveMode < 1.5) {
            // Fissures: flowing energy rivers peeking vividly through deep sculpted bark cracks
            s2Micro = clamp(0.65 * s2FlowRiver * mix(0.45, 1.35, s2DeepCrack) + 0.55 * s2DeepCrack * (0.45 + 0.55 * s2FlowRiver), 0.0, 1.0);
          } else {
            // Veins: razor-crisp continuous flowing spirit meridians seated along wood grain
            s2Micro = clamp(s2FlowRiver * mix(0.60, 1.38, s2DeepCrack), 0.0, 1.0);
          }
          if (s2TexMask >= 0.0) {
            // Sculpt with branch-blended emissiveMap while preserving flowing 3D rivers (never mud-crack wallpaper!)
            s2Micro = clamp(mix(s2Micro, max(s2Micro * 0.75, s2TexMask * (0.45 + 0.55 * s2FlowRiver)), 0.55), 0.0, 1.0);
          }
        } else if (uEmissiveMode < 2.5) {
          // TIPS (2) on wood: upper/distal segment highlights
          s2Macro = clamp(s2PatchGate * s2PartEnv, 0.0, 1.0);
          s2Micro = clamp(0.48 * s2Crevice + 0.58 * s2Fresnel, 0.0, 1.0);
          if (s2TexMask >= 0.0) s2Micro = max(s2Micro * 0.75, s2TexMask);
        } else if (uEmissiveMode < 4.5) {
          // SPORES (4) on wood: localized mossy spore pockets
          vec2 s2CellA = s2Voronoi3(s2PNorm * 6.5);
          vec2 s2CellB = s2Voronoi3(s2PNorm * 13.5 + vec3(4.3, 1.7, 9.1));
          float s2DotA = smoothstep(0.38, 0.05, s2CellA.x) * step(0.38, s2CellA.y);
          float s2DotB = smoothstep(0.32, 0.04, s2CellB.x) * step(0.52, s2CellB.y) * 0.82;
          s2Macro = clamp(s2PatchGate * s2PartEnv, 0.0, 1.0);
          s2Micro = clamp(max(s2DotA, s2DotB) * mix(0.65, 1.25, s2Crevice), 0.0, 1.0);
          if (s2TexMask >= 0.0) s2Micro = max(s2Micro, s2TexMask * 0.85);
          if (uEmissivePulse > 0.001) {
            s2SporeTwinkle = 0.62 + 0.38 * sin(uEmissiveTime * uEmissivePulse * 2.8 + (s2CellA.y + s2CellB.y) * 6.28318);
          }
        } else if (uEmissiveMode < 5.5) {
          // RIM (5) on wood: localized spectral edge glow on gnarled knots/ridges
          float s2Mist = 0.68 + 0.32 * s2Fbm3(s2PDetail * 2.4 + vec3(0.0, -uEmissiveTime * uEmissivePulse * 0.14, 0.0));
          s2Macro = clamp(max(s2PatchGate, s2HollowCore) * s2PartEnv, 0.0, 1.0);
          s2Micro = clamp((s2Fresnel * 0.95 + s2Crevice * 0.28) * s2Mist, 0.0, 1.0);
        } else {
          // FULL (6) on wood: sculpted focal heartwood radiance
          s2Macro = clamp(mix(s2PatchGate, 1.0, smoothstep(0.75, 1.0, s2Cov)) * s2PartEnv, 0.0, 1.0);
          s2Micro = clamp(0.42 + 0.36 * s2Orm.r + 0.28 * s2Fresnel, 0.0, 1.0);
        }
      }
    } else if (uEmissiveIsNature < 0.5) {
      // ================================================================
      // LEAVES (5) vs FLOWERS & FRUIT / ORGANS (6)
      // ================================================================
      float s2IsOrganTile = step(0.495, s2Uv.y);
      if (uEmissiveIsCloseup > 0.5 && s2Uv.x >= 0.5 && s2Uv.x < 0.75 && s2Uv.y >= 0.5 && s2Uv.y < 0.75) {
        s2IsOrganTile = 0.0;
      }
      vec2 s2Tile = fract(s2Uv * 2.0);
      float s2CrownFbm = s2Fbm3(s2PNorm * 3.5 + vec3(2.3, 0.9, 5.1));
      float s2OuterCrown = 0.35 + 0.65 * smoothstep(0.16, 0.88, s2HNorm);

      if (s2EffTarget > 5.5 && s2EffTarget < 6.5) {
        // 6: ORGANS ONLY (blossoms, flowers, fruit, cones): leaves & trunk stay 100% dark realistic PBR!
        if (uEmissiveHasOrgan > 0.5 && s2IsOrganTile > 0.5) {
          float s2OrgCluster = smoothstep(0.72 - 0.62 * s2Cov, 0.94 - 0.46 * s2Cov, s2CrownFbm * 0.78 + 0.22 * s2OuterCrown);
          vec2 s2OrgD = (s2Tile - vec2(0.5, 0.52)) * vec2(1.15, 1.0);
          float s2OrgRad = length(s2OrgD);
          float s2Subsurface = clamp(exp(-s2OrgRad * 2.4) * 0.88 + smoothstep(0.18, 0.65, s2OrgRad) * 0.36 * s2Fresnel + 0.24, 0.0, 1.0);
          if (uEmissiveMode < 2.5 && uEmissiveMode > 1.5) {
            s2Micro = clamp(smoothstep(0.26, 0.88, s2Tile.y) * 0.78 + s2Subsurface * 0.48, 0.0, 1.0);
          } else if (uEmissiveMode > 3.5 && uEmissiveMode < 4.5) {
            vec2 s2Cell = s2Voronoi3(s2PNorm * 11.0);
            s2Micro = clamp(exp(-s2OrgRad * 3.0) + smoothstep(0.36, 0.05, s2Cell.x) * 0.78, 0.0, 1.0);
            if (uEmissivePulse > 0.001) {
              s2SporeTwinkle = 0.68 + 0.32 * sin(uEmissiveTime * uEmissivePulse * 2.6 + s2Cell.y * 6.28318);
            }
          } else if (uEmissiveMode > 4.5 && uEmissiveMode < 5.5) {
            s2Micro = clamp(s2Fresnel * 0.86 + exp(-s2OrgRad * 2.6) * 0.52, 0.0, 1.0);
          } else {
            s2Micro = s2Subsurface;
          }
          if (s2TexMask >= 0.0) s2Micro = clamp(mix(s2Micro, max(s2Micro * 0.55, s2TexMask), 0.55), 0.0, 1.0);
          s2Macro = mix(0.16 * smoothstep(0.30, 0.85, s2Cov), 1.0, s2OrgCluster);
        }
      } else {
        // 5: LEAVES (or 8: ALL): strict 3D macro crown-cluster sparsity so 70–85% stays dark PBR!
        float s2LeafMask = (s2EffTarget < 5.5 && uEmissiveHasOrgan > 0.5) ? (1.0 - s2IsOrganTile) : 1.0;
        if (s2LeafMask > 0.5) {
          s2Macro = smoothstep(0.76 - 0.60 * s2Cov, 0.94 - 0.46 * s2Cov, s2CrownFbm * (0.72 + 0.38 * s2OuterCrown));
          if (uEmissiveMode < 1.5) {
            float s2Mid = exp(-abs(s2Tile.x - 0.5) * 18.0) * smoothstep(0.05, 0.25, s2Tile.y);
            s2Micro = clamp(max(s2Mid * 0.92, pow(s2Crevice, 1.5) * 0.72), 0.0, 1.0);
          } else if (uEmissiveMode < 2.5) {
            float s2BladeTip = smoothstep(0.56, 0.96, s2Tile.y);
            float s2Margin = smoothstep(0.54, 0.95, abs(s2Tile.x - 0.5) * 2.0) * smoothstep(0.35, 0.78, s2Tile.y);
            s2Micro = clamp(max(s2BladeTip, s2Margin * 0.68), 0.0, 1.0);
          } else if (uEmissiveMode < 3.5) {
            float s2Lx = abs(s2Tile.x - 0.5) * 2.0;
            float s2Ly = s2Tile.y;
            float s2Midrib = exp(-s2Lx * 18.0) * smoothstep(0.04, 0.18, s2Ly) * smoothstep(1.0, 0.72, s2Ly);
            float s2LatCoord = (s2Ly - 0.35 * s2Lx - 0.08 * s2Lx * s2Lx) * 8.0;
            float s2Lateral = exp(-abs(fract(s2LatCoord + 0.5) - 0.5) * 20.0) * (1.0 - 0.55 * s2Lx) * smoothstep(0.10, 0.28, s2Ly);
            s2Micro = clamp(max(s2Midrib, s2Lateral * 0.85), 0.0, 1.0);
          } else if (uEmissiveMode < 4.5) {
            vec2 s2Cell = s2Voronoi3(s2PNorm * 11.5);
            s2Micro = smoothstep(0.36, 0.04, s2Cell.x) * step(0.42, s2Cell.y);
            if (uEmissivePulse > 0.001) {
              s2SporeTwinkle = 0.64 + 0.36 * sin(uEmissiveTime * uEmissivePulse * 2.8 + s2Cell.y * 6.28318);
            }
          } else if (uEmissiveMode < 5.5) {
            s2Micro = clamp(s2Fresnel * (0.76 + 0.24 * s2Tile.y), 0.0, 1.0);
          } else {
            s2Micro = clamp(0.48 + 0.34 * s2Orm.r + 0.22 * s2Fresnel, 0.0, 1.0);
          }
          if (s2TexMask >= 0.0) s2Micro = clamp(max(s2Micro * 0.78, s2TexMask), 0.0, 1.0);
        }
      }
    } else {
      // ================================================================
      // FUNGI & MOLD (asset === 'nature', target 7) — dark stalks, luminous gills & cap rims, colony variation
      // ================================================================
      float s2StalkSuppress = smoothstep(0.14, 0.40, s2HNorm);
      vec2 s2Colony = s2Voronoi3(s2PNorm * 3.2 + vec3(0.7, 1.3, 2.9));
      float s2ColonyGate = smoothstep(0.72 - 0.64 * s2Cov, 0.94 - 0.50 * s2Cov, s2Colony.y * 0.72 + 0.28 * s2Noise3(s2PNorm * 4.2));
      float s2CapLuma = mix(0.24, 1.0, s2ColonyGate);
      s2Macro = clamp(s2StalkSuppress * s2CapLuma, 0.0, 1.0);

      float s2Underside = smoothstep(0.28, -0.32, s2ObjN.y);
      float s2GillTile = (s2Uv.x < 0.5 && s2Uv.y >= 0.5) ? 1.0 : 0.0;
      float s2GillRibs = 0.58 + 0.42 * abs(sin(s2Angle * 24.0 + s2Noise3(s2PNorm * 7.0) * 1.4));
      float s2Gills = max(s2Underside, s2GillTile * 0.9) * s2GillRibs;
      float s2ThinRim = pow(max(0.0, 1.0 - abs(s2ObjN.y)), 1.55) * smoothstep(0.26, 0.82, s2HNorm);

      if (uEmissiveMode < 1.5) {
        s2Micro = clamp(max(s2Gills, pow(s2Crevice, 1.7) * 0.78), 0.0, 1.0);
      } else if (uEmissiveMode < 2.5) {
        s2Micro = clamp(max(s2ThinRim * 0.98, s2Gills * 0.88) + 0.20 * s2Fresnel * s2StalkSuppress, 0.0, 1.0);
      } else if (uEmissiveMode < 3.5) {
        float s2Rad = length(vS2LocalPos.xz) / s2Scale;
        float s2Rings = pow(abs(sin(s2Rad * 24.0 + s2HNorm * 9.0 + s2Noise3(s2PNorm * 5.0) * 1.4)), 4.0);
        s2Micro = clamp(max(s2Gills * 0.95, s2Rings * 0.78 * s2StalkSuppress), 0.0, 1.0);
      } else if (uEmissiveMode < 4.5) {
        vec2 s2CellA = s2Voronoi3(s2PNorm * 12.5);
        vec2 s2CellB = s2Voronoi3(s2PNorm * 24.0 + vec3(3.1, 2.7, 6.4));
        float s2Spots = max(
          smoothstep(0.36, 0.04, s2CellA.x) * step(0.38, s2CellA.y),
          smoothstep(0.30, 0.04, s2CellB.x) * step(0.52, s2CellB.y) * 0.82
        );
        s2Micro = clamp(max(s2Spots, max(s2Gills * 0.92, s2ThinRim * 0.84)), 0.0, 1.0);
        if (uEmissivePulse > 0.001) {
          s2SporeTwinkle = 0.66 + 0.34 * sin(uEmissiveTime * uEmissivePulse * 2.8 + (s2CellA.y + s2CellB.y) * 6.28318);
        }
      } else if (uEmissiveMode < 5.5) {
        s2Micro = clamp(max(s2ThinRim * 0.95 + s2Fresnel * 0.45, s2Gills * 0.90), 0.0, 1.0);
      } else {
        float s2TopMottle = 0.25 + 0.35 * s2Noise3(s2PNorm * 6.0);
        s2Micro = clamp(max(max(s2Gills * 0.98, s2ThinRim * 0.88), s2TopMottle * s2Orm.a), 0.0, 1.0);
      }
      if (s2TexMask >= 0.0) s2Micro = clamp(max(s2Micro * 0.82, s2TexMask), 0.0, 1.0);
    }

    // Threshold MICRO detail FIRST + add soft sub-bark scatter penumbra, then multiply by strict 3D MACRO envelope!
    if (s2Macro > 0.001 && s2Micro > 0.001) {
      float s2Thresh = clamp(uEmissiveThreshold, 0.0, 1.0);
      float s2Lo = mix(0.05, 0.68, s2Thresh);
      float s2Hi = min(0.995, s2Lo + mix(0.30, 0.14, s2Thresh));
      float s2MicroCore = uEmissiveMode > 5.5
        ? smoothstep(mix(0.04, 0.48, s2Thresh), 0.94, s2Micro)
        : smoothstep(s2Lo, s2Hi, s2Micro);
      float s2CoreMask = clamp(s2MicroCore * s2Macro, 0.0, 1.0);
      // Warm subsurface scatter penumbra bleeding gently into adjacent wood fibers / petals / caps
      float s2Penumbra = smoothstep(max(0.0, s2Lo - 0.24), s2Hi, s2Micro) * s2Macro * 0.34;
      float s2FinalMask = clamp(max(s2CoreMask, s2Penumbra), 0.0, 1.0);

      if (s2FinalMask > 0.0005) {
        float s2Breath = 1.0;
        if (uEmissivePulse > 0.001) {
          float s2Wave = uEmissiveTime * uEmissivePulse * 2.1 - s2HNorm * 3.4 + s2Noise3(s2PNorm * 2.2) * 1.4;
          s2Breath = (0.74 + 0.26 * (0.65 * sin(s2Wave) + 0.35 * sin(s2Wave * 1.73 + 1.17))) * s2SporeTwinkle;
        }
        // Preserve pure saturated chromatic hue (NEVER square dark!) + incandescent warm HDR core (> 1.0 for Bloom!)
        float s2Core = pow(max(0.0, s2CoreMask), 1.85);
        vec3 s2Hot = mix(uEmissiveColor, mix(uEmissiveColor, vec3(1.0, 0.94, 0.84), 0.38), s2Core * 0.68);
        float s2HdrScale = 0.85 + 1.65 * s2Core;
        totalEmissiveRadiance = s2Hot * (uEmissiveIntensity * s2FinalMask * s2HdrScale * s2Breath);
      }
    }
  }
}
`

export function applyEmissionShader(shader, p, isLeaf, timeUniform, hasWoodPartFn = null) {
  const color = new T.Color()
  const useWoodPartAttr = !isLeaf && !p.asset
  shader.uniforms.uEmissiveMode = {
    get value() {
      return MODE_INDEX[p.emissiveMode] ?? 0
    },
  }
  shader.uniforms.uEmissiveTarget = {
    get value() {
      return TARGET_INDEX[p.emissiveTarget] ?? 0
    },
  }
  shader.uniforms.uEmissiveColor = {
    get value() {
      return color.set(p.emissiveColor ?? emissionDefaults.emissiveColor)
    },
  }
  shader.uniforms.uEmissiveIntensity = {
    get value() {
      return p.emissiveIntensity ?? 0
    },
  }
  shader.uniforms.uEmissivePulse = {
    get value() {
      return p.emissivePulse ?? emissionDefaults.emissivePulse
    },
  }
  shader.uniforms.uEmissiveThreshold = {
    get value() {
      return p.emissiveThreshold ?? emissionDefaults.emissiveThreshold
    },
  }
  shader.uniforms.uEmissiveCoverage = {
    get value() {
      return p.emissiveCoverage ?? emissionDefaults.emissiveCoverage
    },
  }
  shader.uniforms.uEmissiveTime = timeUniform ?? { value: 0 }
  shader.uniforms.uEmissiveHeight = {
    get value() {
      return Math.max(0.12, p.height ?? 1)
    },
  }
  shader.uniforms.uEmissiveRadius = {
    get value() {
      return Math.max(0.05, p.radius ?? (p.height ?? 1) * 0.04)
    },
  }
  shader.uniforms.uEmissiveIsLeaf = { value: isLeaf ? 1 : 0 }
  shader.uniforms.uEmissiveIsNature = {
    get value() {
      return p.asset === 'nature' ? 1 : 0
    },
  }
  shader.uniforms.uEmissiveHasOrgan = {
    get value() {
      return hasOrganFeature(p) ? 1 : 0
    },
  }
  shader.uniforms.uEmissiveIsCloseup = {
    get value() {
      return !p.asset && p.detail === 'closeup' ? 1 : 0
    },
  }
  shader.uniforms.uEmissiveHasWoodPart = {
    get value() {
      return useWoodPartAttr && (hasWoodPartFn ? hasWoodPartFn() : true) ? 1 : 0
    },
  }

  const vertDecl =
    (useWoodPartAttr ? 'attribute vec3 woodPart;\n' : '') +
    'uniform float uEmissiveHeight; uniform float uEmissiveHasWoodPart;\n' +
    'varying vec3 vS2LocalPos; varying vec3 vS2WorldPos; varying vec3 vS2ObjNormal; varying vec3 vS2WoodPart;\n'

  const vertWoodPartAssign = useWoodPartAttr
    ? 'vS2WoodPart = uEmissiveHasWoodPart > 0.5 ? woodPart : vec3(0.0, clamp(position.y / max(uEmissiveHeight, 0.12), 0.0, 1.0), 0.5);'
    : 'vS2WoodPart = vec3(0.0, clamp(position.y / max(uEmissiveHeight, 0.12), 0.0, 1.0), 0.5);'

  shader.vertexShader =
    vertDecl +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vS2LocalPos = position;
      vS2ObjNormal = normal;
      ${vertWoodPartAssign}
      vec4 s2Wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        s2Wp = instanceMatrix * s2Wp;
      #endif
      vS2WorldPos = (modelMatrix * s2Wp).xyz;`,
    )

  shader.fragmentShader =
    EMISSION_PARS + shader.fragmentShader.replace('#include <emissivemap_fragment>', EMISSION_FRAGMENT)
}

// ============================================================================
// CPU Mirror of 3D Anatomical Macro Mask for UE 5.8 glTF _S2_EMISSIVE_MASK
// ============================================================================
const fract = (x) => x - Math.floor(x)
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const mix1 = (a, b, t) => a + (b - a) * t
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (Math.abs(e1 - e0) < 1e-6 ? 1e-6 : e1 - e0))
  return t * t * (3 - 2 * t)
}
function hash31(x, y, z) {
  let px = fract(x * 0.1031)
  let py = fract(y * 0.1031)
  let pz = fract(z * 0.1031)
  const d = px * (py + 33.33) + py * (pz + 33.33) + pz * (px + 33.33)
  px += d
  py += d
  pz += d
  return fract((px + py) * pz)
}
function noise3(x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy),
    uz = fz * fz * (3 - 2 * fz)
  const c000 = hash31(ix, iy, iz)
  const c100 = hash31(ix + 1, iy, iz)
  const c010 = hash31(ix, iy + 1, iz)
  const c110 = hash31(ix + 1, iy + 1, iz)
  const c001 = hash31(ix, iy, iz + 1)
  const c101 = hash31(ix + 1, iy, iz + 1)
  const c011 = hash31(ix, iy + 1, iz + 1)
  const c111 = hash31(ix + 1, iy + 1, iz + 1)
  return mix1(
    mix1(mix1(c000, c100, ux), mix1(c010, c110, ux), uy),
    mix1(mix1(c001, c101, ux), mix1(c011, c111, ux), uy),
    uz,
  )
}
function fbm3(x, y, z) {
  let sum = 0
  let amp = 0.5
  let px = x,
    py = y,
    pz = z
  for (let i = 0; i < 3; i++) {
    sum += amp * noise3(px, py, pz)
    px = px * 2.04 + 13.7
    py = py * 2.04 + 29.1
    pz = pz * 2.04 + 7.3
    amp *= 0.5
  }
  return clamp01((sum / 0.875 - 0.16) / 0.68)
}
function voronoiId3(x, y, z) {
  const nx = Math.floor(x),
    ny = Math.floor(y),
    nz = Math.floor(z)
  const fx = x - nx,
    fy = y - ny,
    fz = z - nz
  let md = 8
  let id = 0
  for (let k = -1; k <= 1; k++)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = nx + i,
          cy = ny + j,
          cz = nz + k
        let ox = fract(cx * 0.1031),
          oy = fract(cy * 0.103),
          oz = fract(cz * 0.0973)
        const d0 = ox * (oy + 33.33) + oy * (ox + 33.33) + oz * (oz + 33.33)
        ox += d0
        oy += d0
        oz += d0
        const hx = fract((ox + oy) * oz)
        const hy = fract((ox + ox) * oy)
        const hz = fract((oy + ox) * ox)
        const rx = i + hx - fx,
          ry = j + hy - fy,
          rz = k + hz - fz
        const dist = rx * rx + ry * ry + rz * rz
        if (dist < md) {
          md = dist
          id = hx
        }
      }
  return id
}

// Evaluates the 3D anatomical focal macro mask per vertex (0..1) so UE 5.8 / glTF
// materials reading _S2_EMISSIVE_MASK * EmissiveMap match the exact Studio focal zones.
export function computeVertexEmissiveMask(geometry, recipe, kind = 'bark') {
  const pos = geometry?.attributes?.position
  if (!pos) return null
  const count = pos.count
  const out = new Float32Array(count)
  if (!isPartEmissive(recipe, kind)) return out

  const woodPart = geometry.attributes.woodPart
  const youngSkin = geometry.attributes.youngSkin
  const joint = geometry.attributes.joint
  const uv = geometry.attributes.uv
  const color = geometry.attributes.color
  const normal = geometry.attributes.normal

  const mode = recipe.emissiveMode ?? 'none'
  const effTarget = resolveEmissiveTarget(recipe)
  const scale = Math.max(0.12, recipe.height ?? 1)
  const radius = Math.max(0.15, recipe.radius ?? scale * 0.04)
  const cov = clamp01(Math.max(0.05, recipe.emissiveCoverage ?? emissionDefaults.emissiveCoverage))
  const isLeaf = kind === 'leaf'
  const isNature = recipe.asset === 'nature'
  const hasOrgan = hasOrganFeature(recipe)
  const isCloseup = !recipe.asset && recipe.detail === 'closeup'

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i),
      py = pos.getY(i),
      pz = pos.getZ(i)
    const hNorm = clamp01(py / scale)
    const nx = px / scale,
      ny = py / scale,
      nz = pz / scale
    const radial = Math.hypot(px, pz) / radius
    const angle = Math.atan2(pz, px + 1e-6)
    const vertLuma = color
      ? clamp01(color.getX(i) * 0.2126 + color.getY(i) * 0.7152 + color.getZ(i) * 0.0722)
      : 1

    let macro = 0
    if (!isLeaf) {
      const role = woodPart ? Math.round(woodPart.getX(i)) : 0
      const alongT = woodPart ? clamp01(woodPart.getY(i)) : hNorm
      const limbSeed = woodPart ? clamp01(woodPart.getZ(i)) : 0.5
      const skin = youngSkin ? clamp01(youngSkin.getX(i)) : 0
      const jz = joint ? clamp01(joint.getZ(i)) : 0

      let partEnv = 0
      if (woodPart) {
        if (effTarget === 'trunk') {
          if (role === 0)
            partEnv =
              smoothstep(0.012, 0.075, hNorm) * smoothstep(0.96, 0.58, alongT) * (1 - 0.78 * skin)
          else if (role === 1 && jz > 0.01)
            partEnv = smoothstep(0.16, 0.86, jz) * smoothstep(0.2, 0, alongT) * 0.85
        } else if (effTarget === 'branches') {
          if (role === 1 || role === 2) {
            const pick = smoothstep(0.74 - 0.66 * cov, 0.94 - 0.52 * cov, limbSeed)
            partEnv =
              smoothstep(0, 0.12, alongT) *
              smoothstep(0.92, 0.24, alongT) *
              (0.14 + 0.86 * pick) *
              (role === 1 ? 1 : 0.74)
          }
        } else if (effTarget === 'roots') {
          if (role === 3) {
            const pick = smoothstep(0.72 - 0.64 * cov, 0.94 - 0.52 * cov, limbSeed)
            partEnv = smoothstep(0.88, 0.12, alongT) * (0.2 + 0.8 * pick)
          }
        } else if (effTarget === 'tendrils') {
          if (role === 4) {
            const pick = smoothstep(0.7 - 0.62 * cov, 0.92 - 0.5 * cov, limbSeed)
            partEnv =
              smoothstep(0.02, 0.16, alongT) *
              (0.45 + 0.55 * smoothstep(0.25, 0.92, alongT)) *
              (0.22 + 0.78 * pick)
          }
        } else {
          if (role === 0) partEnv = smoothstep(0.012, 0.075, hNorm) * (1 - 0.55 * skin)
          else if (role === 1 || role === 2) partEnv = 0.72 * smoothstep(0.92, 0.24, alongT)
          else if (role === 3) partEnv = 0.26 * smoothstep(0.52, 0.05, alongT)
          else if (role === 4) partEnv = 0.22 * smoothstep(0.62, 0.08, alongT)
        }
      } else {
        const nearGround = 1 - smoothstep(0.03, 0.16, hNorm)
        const rootSuppress = mix1(1, smoothstep(2.45, 1.15, radial), nearGround)
        const groundFade = smoothstep(0.015, 0.085, hNorm) * rootSuppress
        partEnv =
          effTarget === 'trunk'
            ? groundFade * smoothstep(0.92, 0.48, hNorm) * (1 - 0.88 * skin)
            : groundFade
      }

      if (partEnv > 0.001) {
        const macroFbm = fbm3(nx * 2.6 + 1.7, ny * 1.75 + 0.4, nz * 2.6 + 4.3)
        const patchGate = smoothstep(0.76 - 0.58 * cov, 0.94 - 0.46 * cov, macroFbm)
        const hollowCore =
          smoothstep(0.76, 0.32, vertLuma) * smoothstep(0.32 - 0.2 * cov, 0.68 - 0.18 * cov, macroFbm)
        if (mode === 'fissures' || mode === 'veins') {
          const warp = (fbm3(nx * 2.4, hNorm * 3.0, nz * 2.4) - 0.5) * 2.6
          const helixA = Math.pow(
            Math.max(0, 1 - Math.abs(Math.sin(angle - hNorm * 4.2 + warp))),
            mix1(9, 2.2, cov),
          )
          const helixB =
            Math.pow(
              Math.max(0, 1 - Math.abs(Math.cos(2 * angle + hNorm * 2.8 - warp * 0.75 + 2.1))),
              mix1(11.5, 2.8, cov),
            ) * 0.76
          const ribbon3D = Math.pow(
            clamp01(
              1 - Math.abs(fbm3(nx * 2.3 + warp * 0.55, ny * 1.25, nz * 2.3 - warp * 0.45) * 2 - 1),
            ),
            mix1(5.2, 1.8, cov),
          )
          const channelGate = smoothstep(0.26 - 0.18 * cov, 0.64 - 0.22 * cov, macroFbm)
          const channels =
            effTarget === 'trunk' || effTarget === 'all'
              ? Math.max(Math.max(helixA, helixB), ribbon3D * 0.85) * (0.28 + 0.85 * channelGate)
              : Math.max(ribbon3D, 0.35 + 0.65 * patchGate)
          macro = clamp01(Math.max(channels, hollowCore * 1.18) * partEnv)
        } else if (mode === 'full') {
          macro = clamp01(mix1(patchGate, 1, smoothstep(0.75, 1, cov)) * partEnv)
        } else {
          macro = clamp01(Math.max(patchGate, hollowCore) * partEnv)
        }
      }
    } else if (!isNature) {
      const u = uv ? uv.getX(i) : 0.5
      const v = uv ? uv.getY(i) : 0.5
      let isOrganTile = v >= 0.495
      if (isCloseup && u >= 0.5 && u < 0.75 && v >= 0.5 && v < 0.75) isOrganTile = false
      const crownFbm = fbm3(nx * 3.5 + 2.3, ny * 3.5 + 0.9, nz * 3.5 + 5.1)
      const outerCrown = 0.35 + 0.65 * smoothstep(0.16, 0.88, hNorm)
      if (effTarget === 'organs') {
        if (hasOrgan && isOrganTile) {
          const cluster = smoothstep(
            0.72 - 0.62 * cov,
            0.94 - 0.46 * cov,
            crownFbm * 0.78 + 0.22 * outerCrown,
          )
          macro = mix1(0.16 * smoothstep(0.3, 0.85, cov), 1, cluster)
        }
      } else if (!(effTarget === 'leaves' && hasOrgan && isOrganTile)) {
        macro = smoothstep(0.76 - 0.6 * cov, 0.94 - 0.46 * cov, crownFbm * (0.72 + 0.38 * outerCrown))
      }
    } else {
      const stalkSuppress = smoothstep(0.14, 0.4, hNorm)
      const colId = voronoiId3(nx * 3.2 + 0.7, ny * 3.2 + 1.3, nz * 3.2 + 2.9)
      const colGate = smoothstep(
        0.72 - 0.64 * cov,
        0.94 - 0.5 * cov,
        colId * 0.72 + 0.28 * noise3(nx * 4.2, ny * 4.2, nz * 4.2),
      )
      const nyObj = normal ? normal.getY(i) : 0
      const gillBoost = 0.65 + 0.35 * smoothstep(0.3, -0.3, nyObj)
      macro = clamp01(stalkSuppress * mix1(0.24, 1, colGate) * gillBoost)
    }

    out[i] = Number.isFinite(macro) ? clamp01(macro) : 0
  }
  return out
}

// Fast CPU emissive map baker fallback for GLB/PBR ZIP exports whenever a caller or
// incremental edit did not already attach maps.emissive from generateMaps.
export function bakeEmissiveImage(maps, recipe, kind = 'bark') {
  if (!isPartEmissive(recipe, kind)) return null
  const ormImg = maps?.orm?.image
  const albImg = maps?.albedo?.image
  if (!ormImg?.data || !albImg?.data) return null
  const width = ormImg.width
  const height = ormImg.height
  const out = new Uint8ClampedArray(width * height * 4)
  const orm = ormImg.data
  const alb = albImg.data
  const mode = recipe.emissiveMode ?? 'none'
  const effTarget = resolveEmissiveTarget(recipe)
  const threshold = clamp01(recipe.emissiveThreshold ?? emissionDefaults.emissiveThreshold)
  const coverage = Math.max(0.05, clamp01(recipe.emissiveCoverage ?? emissionDefaults.emissiveCoverage))
  const lo = 0.05 + (0.68 - 0.05) * threshold
  const hi = Math.min(0.995, lo + (0.3 - 0.16 * threshold))
  const isLeaf = kind === 'leaf'
  const isNature = recipe.asset === 'nature'
  const hasOrgan = hasOrganFeature(recipe)
  const tint = new T.Color(recipe.emissiveColor ?? emissionDefaults.emissiveColor).convertLinearToSRGB()
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    const tileV = (v * 2) % 1
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const alpha = alb[idx + 3] / 255
      if (isLeaf && !isNature && alpha < 0.43) {
        out[idx + 3] = 255
        continue
      }
      const u = (x + 0.5) / width
      const tileU = (u * 2) % 1
      if (isLeaf && !isNature && effTarget === 'organs' && v < 0.5) {
        out[idx + 3] = 255
        continue
      }
      if (isLeaf && !isNature && effTarget === 'leaves' && hasOrgan && v >= 0.5) {
        out[idx + 3] = 255
        continue
      }
      const ao = orm[idx] / 255
      const h = orm[idx + 3] / 255
      const crevice = Math.min(1, 0.64 * (1 - h) + 0.54 * Math.max(0, (0.88 - ao) * 2.25))
      const macroWave = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 + Math.sin(v * Math.PI * 2) * 1.4)
      const macroGate = smoothstep(0.75 - 0.6 * coverage, 0.95 - 0.45 * coverage, macroWave)
      let signal = 0
      if (!isLeaf) {
        if (mode === 'fissures') signal = Math.pow(crevice, 2.2) * macroGate
        else if (mode === 'veins') signal = Math.pow(crevice, 2.6) * macroGate
        else if (mode === 'spores') {
          const sx = Math.sin(u * 47.1 + Math.cos(v * 31.7) * 1.4)
          const sy = Math.cos(v * 53.3 - Math.sin(u * 29.3) * 1.3)
          signal = Math.pow(Math.max(0, sx * sy), 2.8) * crevice * macroGate
        } else signal = (0.35 + 0.65 * crevice) * macroGate
      } else if (isNature) {
        const isGill = u < 0.5 && v >= 0.5
        const isCap = u >= 0.5 && v >= 0.5
        const isStalk = u < 0.5 && v < 0.5
        if (isStalk) signal = 0
        else if (mode === 'fissures' || mode === 'veins')
          signal = isGill ? 0.85 : isCap ? Math.pow(crevice, 1.8) * 0.65 : 0.25 * h
        else if (mode === 'spores') {
          const sx = Math.sin(u * 53.1 + Math.cos(v * 37.7) * 1.4)
          const sy = Math.cos(v * 59.3 - Math.sin(u * 31.3) * 1.3)
          signal = isCap ? Math.pow(Math.max(0, sx * sy), 2.8) : isGill ? 0.85 : 0
        } else signal = isGill ? 0.92 : isCap ? smoothstep(0.25, 0.88, h) * 0.78 : 0.2 * h
      } else if (effTarget === 'organs') {
        const dx = (tileU - 0.5) * 1.15
        const dy = tileV - 0.52
        const r = Math.hypot(dx, dy)
        signal = Math.min(1, Math.exp(-r * 2.4) * 0.9 + 0.25)
      } else {
        if (mode === 'tips') signal = smoothstep(0.6, 0.96, tileV)
        else if (mode === 'veins') {
          const lx = Math.abs(tileU - 0.5) * 2
          const lat = (tileV - 0.35 * lx) * 8
          signal = Math.max(
            Math.exp(-lx * 18) * tileV,
            Math.exp(-Math.abs(lat + 0.5 - Math.round(lat + 0.5)) * 20) * (1 - 0.55 * lx),
          )
        } else if (mode === 'spores') {
          const sx = Math.sin(u * 57.1 + Math.cos(v * 41.7) * 1.4)
          const sy = Math.cos(v * 61.3 - Math.sin(u * 35.3) * 1.3)
          signal = Math.pow(Math.max(0, sx * sy), 2.6)
        } else signal = 0.45 + 0.55 * h
      }
      const mask =
        mode === 'full' ? smoothstep(0.04 + 0.44 * threshold, 0.94, signal) : smoothstep(lo, hi, signal)
      out[idx] = Math.round(Math.min(1, tint.r * mask) * 255)
      out[idx + 1] = Math.round(Math.min(1, tint.g * mask) * 255)
      out[idx + 2] = Math.round(Math.min(1, tint.b * mask) * 255)
      out[idx + 3] = 255
    }
  }
  return { data: out, width, height }
}
