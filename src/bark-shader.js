import { coarse } from './designer.js'
import { ShaderChunk } from 'three'

const barkHelpers = /* glsl */ `
#define S2_BARK_PARALLAX 1
varying float vSkin;
varying vec3 vJoint;
varying vec3 vBarkWorldPos;
varying vec3 vBarkWorldNormal;
varying vec3 vBarkLocalPos;
uniform float barkDepth;
uniform float uBarkLichen;
uniform float uBarkWeathering;
uniform float uBarkHeight;
uniform float uLookdevMode;

float barkHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float barkNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(barkHash31(i + vec3(0.0, 0.0, 0.0)), barkHash31(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(barkHash31(i + vec3(0.0, 1.0, 0.0)), barkHash31(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(barkHash31(i + vec3(0.0, 0.0, 1.0)), barkHash31(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(barkHash31(i + vec3(0.0, 1.0, 1.0)), barkHash31(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

float barkFbm3(vec3 p) {
  float a = barkNoise3(p);
  float b = barkNoise3(p * 2.07 + vec3(13.7, 7.3, 19.1));
  return a * 0.65 + b * 0.35;
}

vec2 barkMicroGrainGrad(vec2 uv) {
  // Anisotropic longitudinal bark micro-fibers (6x horizontal, 2x vertical UV scale).
  vec2 p1 = uv * vec2(40.84, 12.56);
  vec2 p2 = uv * vec2(87.96, 25.13);
  float w = 0.65 * sin(p1.y * 0.7 + 0.4 * sin(p1.x * 0.35));
  float g1x = cos(p1.x + w) * 0.65 + cos(p2.x - 0.5 * w) * 0.35;
  float g1y = sin(p1.y * 1.3 + 0.5 * sin(p1.x)) * 0.32;
  return vec2(g1x, g1y);
}

vec3 barkRoleTint(float role) {
  if (role < 0.5) return vec3(1.00, 0.98, 0.94); // Trunk: neutral warm ivory
  if (role < 1.5) return vec3(0.84, 0.98, 0.86); // Primary branches: soft sage
  if (role < 2.5) return vec3(0.82, 0.91, 1.00); // Secondary twigs: soft sky
  if (role < 3.5) return vec3(1.00, 0.87, 0.78); // Roots: warm terracotta
  if (role < 4.5) return vec3(0.95, 0.84, 1.00); // Tendrils: soft lavender
  return vec3(0.86, 0.86, 0.88);                 // Snags / thorns: cool ash
}
`

// Keep the normal frame and mip gradients from the undisplaced UV. Differencing
// the ray hits themselves would blur the texture where one lip hides another.
const trace = /* glsl */ `
vec2 barkUV = vMapUv;
vec2 barkDx = dFdx(barkUV), barkDy = dFdy(barkUV);
float barkShadow = 1.0;
float footprint = max(length(barkDx),length(barkDy));
float detail = (1.0-vSkin) * (1.0 - smoothstep(0.0025, 0.009, footprint));
if (uLookdevMode < 0.5 && detail > 0.0 && barkDepth > 0.0 && gl_FrontFacing) {
  vec3 viewRay = (isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)) * tbn;
  float depth = barkDepth * detail * smoothstep(0.08,0.38,viewRay.z);
  vec2 slope = viewRay.xy * depth / max(viewRay.z,0.32);
  // Trace from the crest down, then interpolate the last two samples.
  vec2 start = barkUV + 0.45 * slope;
  float prev = 1.0 - textureGrad(aoMap,start,barkDx,barkDy).a;
  float hit = 1.0;
  for(int i = 1; i <= 12; ++i) {
    float layer = float(i) / 12.0;
    float gap = 1.0 - layer - textureGrad(aoMap,start-slope*layer,barkDx,barkDy).a;
    if(gap <= 0.0) {
      hit = layer + (gap / max(prev - gap, 0.0001)) / 12.0;
      break;
    }
    prev = gap;
  }
  barkUV = start - slope * hit;
  #if NUM_DIR_LIGHTS > 0
    // Walk toward the key light to catch overhanging scales and fissure walls.
    vec3 lightRay = directionalLights[0].direction * tbn;
    if (lightRay.z > 0.0) {
      float blocked = 0.0;
      for (int j = 1; j <= 5; ++j) {
        float d = float(j*j) * 0.052;
        vec2 uv = barkUV + lightRay.xy * (depth*d);
        float blocker = textureGrad(aoMap,uv,barkDx,barkDy).a;
        blocked = max(blocked, (blocker - (1.0-hit) - lightRay.z*d - 0.045)/(d+0.08));
      }
      barkShadow = 1.0 - 0.78 * detail * smoothstep(0.0,0.48,blocked);
    }
  #endif
}
vec4 barkPacked = textureGrad(aoMap,barkUV,barkDx,barkDy);
vec4 albedo = textureGrad(map,barkUV,barkDx,barkDy);
vec4 barkN = textureGrad(normalMap,barkUV,barkDx,barkDy);
vec2 dx = dFdx(vJoint.xy), dy = dFdy(vJoint.xy);
vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
float barkJointBlend = 0.0;
vec2 barkParentUV = barkUV;
if(vJoint.z > 0.0) {
  float blend = smoothstep(0.,1.,vJoint.z + (barkPacked.a-0.5)*vJoint.z*(1.0-vJoint.z)*2.5);
  barkJointBlend = blend;
  vec2 parentUV = vJoint.xy;
  barkParentUV = parentUV;
  albedo = mix(albedo, textureGrad(map,parentUV,dx,dy),blend);
  barkPacked = mix(barkPacked,textureGrad(aoMap,parentUV,dx,dy),blend);
  vec3 mapped = textureGrad(normalMap,parentUV,dx,dy).xyz * 2.0 - 1.0;
  vec3 axis = cross(dpdy,normal)*dx.x + cross(normal,dpdx)*dy.x;
  if(dot(axis,axis)>1e-20) {
    vec3 x = normalize(axis);
    mapped = (mat3(x,cross(normal,x),normal) * mapped) * tbn;
  }
  barkN.xyz = mix(barkN.xyz, mapped*0.5+0.5,blend);
  barkShadow = mix(barkShadow,1.0,blend);
}
if(vSkin>0.0) {
 // Coarser mips suppress mature fissures on the softer, younger bark.
 vec4 soft = textureGrad(map,barkUV,barkDx*12.0,barkDy*12.0);
 albedo = mix(albedo,soft,vSkin);
 barkN.xyz = mix(barkN.xyz,vec3(.5,.5,1.),.93*vSkin);
 barkPacked.rg = mix(barkPacked.rg,vec2(.97,.58),.8*vSkin);
}
float barkRole = uEmissiveHasWoodPart > 0.5 ? floor(vS2WoodPart.x + 0.5) : 0.0;
if (uLookdevMode < 0.5) {
  // 1) Macro 3D world-space breakup (anti-tiling across tall trunks & arched roots).
  float macroLow = barkFbm3(vBarkWorldPos * 0.42);
  float macroMid = barkNoise3(vBarkWorldPos * 1.18 + vec3(3.1, 1.7, 5.3));
  float macroVal = 1.0 + (macroLow - 0.5) * 0.22 + (macroMid - 0.5) * 0.08;
  vec3 macroTint = vec3(1.0 + 0.055 * (macroMid - 0.5), 1.0, 1.0 - 0.055 * (macroMid - 0.5));
  albedo.rgb *= macroVal * macroTint;
  barkPacked.g = clamp(barkPacked.g + (macroLow - 0.5) * 0.14, 0.22, 0.98);

  // 2) Distance-faded micro bark fiber normal perturbation & roughness micro-variation (3m-12m).
  float microFade = (1.0 - vSkin) * (1.0 - smoothstep(0.0016, 0.0072, footprint));
  if (microFade > 0.002) {
    vec2 mfGrad = barkMicroGrainGrad(barkUV);
    vec3 tn = barkN.xyz * 2.0 - 1.0;
    tn.xy += mfGrad * (0.14 * microFade);
    barkN.xyz = normalize(tn) * 0.5 + 0.5;
    barkPacked.g = clamp(barkPacked.g + mfGrad.x * (0.055 * microFade), 0.22, 0.98);
  }

  // 3) Exposed Heartwood / Shari & Deadwood Snag Layering + Bevel Edge-Wear.
  float snagMask = smoothstep(4.4, 4.6, barkRole);
  float ridgeBevel = smoothstep(0.56, 0.86, barkPacked.a) * barkPacked.r;
  float shariMask = clamp(snagMask * 0.85 + ridgeBevel * uBarkWeathering * 0.25, 0.0, 1.0);
  if (shariMask > 0.01) {
    float heartLuma = dot(albedo.rgb, vec3(0.299, 0.587, 0.114));
    vec3 heartwood = mix(albedo.rgb, vec3(heartLuma * 1.16, heartLuma * 1.08, heartLuma * 0.98), 0.55);
    albedo.rgb = mix(albedo.rgb, heartwood, shariMask * 0.48);
    float heartRough = clamp(0.56 + 0.15 * macroMid, 0.55, 0.72);
    barkPacked.g = mix(barkPacked.g, heartRough, shariMask * 0.72);
  }
  albedo.rgb += vec3(ridgeBevel * (0.025 + 0.055 * uBarkWeathering));

  // 4) Physical World-Normal Moss, Lichen & Basal Moisture (replaces UV-tiled green paint).
  vec3 wNorm = normalize(vBarkWorldNormal);
  float upFace = smoothstep(0.45, 0.72, wNorm.y);
  float cavityMask = clamp(1.0 - barkPacked.r, 0.0, 1.0);
  float basalMask = 1.0 - smoothstep(0.0, max(1.5, uBarkHeight * 0.16), max(0.0, vBarkLocalPos.y));
  float mossNoise = barkFbm3(vBarkWorldPos * 1.55 + vec3(7.4, 2.1, 4.9));
  float mossDrive = uBarkLichen * (upFace * 0.88 + upFace * cavityMask * 0.52 + basalMask * 0.45 * (0.3 + 0.7 * upFace));
  float mossMask = smoothstep(0.44, 0.74, mossDrive + (mossNoise - 0.48) * 0.52) * smoothstep(0.02, 0.08, uBarkLichen) * (1.0 - snagMask * 0.78);
  if (mossMask > 0.005) {
    vec3 mossCol = vec3(0.095, 0.145, 0.062) * (0.72 + 0.56 * mossNoise) * mix(0.62, 1.05, barkPacked.r);
    albedo.rgb = mix(albedo.rgb, mossCol, mossMask * 0.82);
    barkPacked.g = mix(barkPacked.g, clamp(0.88 + 0.07 * mossNoise, 0.86, 0.96), mossMask);
    barkN.xyz = mix(barkN.xyz, vec3(0.5, 0.5, 1.0), mossMask * 0.35);
  }
  // Subtle damp soil/humus darkening in basal crevices.
  float basalDamp = basalMask * cavityMask * (1.0 - mossMask * 0.6);
  albedo.rgb *= 1.0 - 0.18 * basalDamp;
  barkPacked.g = clamp(barkPacked.g - 0.12 * basalDamp, 0.22, 0.98);
} else if (uLookdevMode < 1.5) {
  // Lookdev Mode 1: Crisp 1.0 / 0.25 World/UV Texel Checker + subtle anatomical role tint.
  vec2 uvCheck = vMapUv;
  vec2 majorCell = floor(uvCheck);
  float majorParity = mod(majorCell.x + majorCell.y, 2.0);
  vec2 subCell = floor(uvCheck * 4.0);
  float subParity = mod(subCell.x + subCell.y, 2.0);
  vec2 fw = max(fwidth(uvCheck), vec2(0.0005));
  vec2 majorDist = abs(fract(uvCheck + 0.5) - 0.5) / fw;
  float majorLine = 1.0 - smoothstep(0.6, 1.8, min(majorDist.x, majorDist.y));
  vec2 subDist = abs(fract(uvCheck * 4.0 + 0.5) - 0.5) / (fw * 4.0);
  float subLine = 1.0 - smoothstep(0.5, 1.5, min(subDist.x, subDist.y));
  vec3 lightTile = mix(vec3(0.76, 0.74, 0.69), vec3(0.64, 0.62, 0.58), subParity);
  vec3 darkTile = mix(vec3(0.24, 0.26, 0.29), vec3(0.16, 0.18, 0.21), subParity);
  vec3 checker = mix(darkTile, lightTile, majorParity) * barkRoleTint(barkRole);
  checker = mix(checker, vec3(0.08, 0.09, 0.10), subLine * 0.35);
  checker = mix(checker, vec3(0.92, 0.68, 0.24), majorLine * 0.85);
  albedo.rgb = checker;
  barkN.xyz = vec3(0.5, 0.5, 1.0);
  barkPacked.rg = vec2(1.0, 0.76);
  barkShadow = 1.0;
} else {
  // Lookdev Mode 2: Neutral warm-grey Sculpt Clay + Cavity AO + Tangent Normal.
  float clayAo = mix(0.42, 1.0, barkPacked.r);
  albedo.rgb = vec3(0.56, 0.53, 0.49) * clayAo;
  barkPacked.rg = vec2(clayAo, 0.62);
}
diffuseColor *= albedo;
`

export function applyBarkShader(shader, recipe, lookdevUniform = null) {
  shader.uniforms.barkDepth = {
    get value() {
      const rough = coarse.has(recipe.barkType)
      return (rough ? 0.022 : 0.011) * recipe.ridges
    },
  }
  shader.uniforms.uBarkLichen = {
    get value() {
      return recipe.lichen ?? 0
    },
  }
  shader.uniforms.uBarkWeathering = {
    get value() {
      return recipe.weathering ?? 0.5
    },
  }
  shader.uniforms.uBarkHeight = {
    get value() {
      return Math.max(0.5, recipe.height ?? 10)
    },
  }
  shader.uniforms.uLookdevMode = lookdevUniform ?? { value: 0 }

  const normal = ShaderChunk.normal_fragment_maps.replaceAll(
    'texture2D( normalMap, vNormalMapUv )',
    'barkN',
  )
  const ao = ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'barkPacked')
  const key = 'getDirectionalLightInfo( directionalLight, directLight );'
  const lights = ShaderChunk.lights_fragment_begin.replace(
    key,
    key + '\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= barkShadow;\n#endif\n',
  )
  const colorChunk = 'if (uLookdevMode < 0.5) {\n' + ShaderChunk.color_fragment + '\n}\n'

  shader.vertexShader =
    'attribute vec3 joint; attribute float youngSkin; varying float vSkin; varying vec3 vJoint; varying vec3 vBarkWorldPos; varying vec3 vBarkWorldNormal; varying vec3 vBarkLocalPos;\n' +
    shader.vertexShader
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvJoint = joint; vSkin=youngSkin; vBarkLocalPos = position;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 s2BarkWp = vec4(transformed, 1.0);
        vec3 s2BarkWn = objectNormal;
        #ifdef USE_INSTANCING
          s2BarkWp = instanceMatrix * s2BarkWp;
          s2BarkWn = mat3(instanceMatrix) * s2BarkWn;
        #endif
        vBarkWorldPos = (modelMatrix * s2BarkWp).xyz;
        vBarkWorldNormal = normalize(mat3(modelMatrix) * s2BarkWn);`,
      )

  shader.fragmentShader =
    barkHelpers +
    shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '')
      .replace('#include <map_fragment>', '#include <normal_fragment_begin>\n' + trace)
      .replace('#include <color_fragment>', colorChunk)
      .replace('#include <normal_fragment_maps>', normal)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * barkPacked.g;')
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', ao)
}
