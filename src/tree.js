import { setLeafOpacity, sortLeafDraw, leafShadow } from './leaf-opacity.js'
import { leafWind } from './leaf-wind.js'
import { windUniforms, windShader, windShadows } from './wind.js'
import { leafMapKeys, barkMapKeys } from './designer.js'
import { isRigid } from './nature/catalog.js'
import { conditionMaterial } from './conditions.js'
import { isRock } from './rocks/catalog.js'
import { growthParameters } from './growth.js'
import * as T from 'three'
import { meshAtlas } from './plants/catalog.js'
import { createSpeciesPicker } from './catalog.js'
import { applyBarkShader } from './bark-shader.js'
import { sculptFoliageCards } from './branchlet.js'
import {
  applyEmissionShader,
  emissionKeys,
  hasOrganFeature,
  isEmissionActive,
  syncMaterialEmission,
} from './emission.js'
import { grow } from './grow.js'
import { rules } from './rules.js'
import { generateMaps } from './maps.js'
// GDC Barré-Brisebois & Bouchard thickness-driven backlit foliage translucency.
// Apply the key's shadow visibility before adding transmitted light.
const leafLight = T.ShaderChunk.lights_fragment_begin.replace(
  /(getDirectionalLightInfo\([\s\S]*?)(RE_Direct\()/,
  `$1
  if (uLookdevMode < 0.5) {
    vec3 sssHalf = normalize(directLight.direction + geometryNormal * 0.35);
    float sssVdotH = pow(clamp(dot(geometryViewDir, -sssHalf), 0.0, 1.0), 3.2);
    float sssWrap = max(0.0, -dot(geometryNormal, directLight.direction) * 0.55 + 0.45);
    vec3 sssTint = mix(diffuseColor.rgb, sqrt(max(vec3(0.0), diffuseColor.rgb)) * vec3(1.12, 1.06, 0.86), 0.52);
    reflectedLight.directDiffuse += directLight.color * sssTint * (leafTransmission * s2LeafThickness)
      * (0.28 * sssVdotH + 0.13 * sssWrap);
  }
  $2`,
)

export class ThreeJSTreeGen extends T.Group {
  constructor(input = {}, prepared = {}) {
    super()
    this.recipe = rules(input)
    // Shaders retain this object across editor builds. The serialised recipe
    // stays at the user's unscaled dimensions for subsequent edits.
    const p = (this.parameters = { ...growthParameters(this.recipe) })
    this.name = p.species
    const { wood, foliage, leaves } = prepared.geometry ?? grow(this.recipe)
    this.stats = { leaves, triangles: (wood.index.count + foliage.index.count) / 3 }
    sculptFoliageCards(foliage, leaves, p)
    leafWind(foliage, leaves, p)
    const wind = windUniforms()
    const emissionTime = { value: 0 }
    const lookdevMode = { value: 0 }
    const height = {
      get value() {
        return p.height
      },
    }
    this.setLookdevMode = (mode = 0) => {
      lookdevMode.value = mode === 1 || mode === 2 ? mode : 0
    }
    this.getLookdevMode = () => lookdevMode.value
    this.syncEmission = () => {
      if (p.asset === 'rock') return
      for (const mesh of this.children) {
        if (!mesh.isMesh) continue
        syncMaterialEmission(mesh.material, p, this.maps[mesh.name]?.emissive ?? null, mesh.name)
      }
    }
    this.hasEmission = () => isEmissionActive(this.parameters)
    this.updateEmission = (seconds) => {
      if (Number.isFinite(seconds)) emissionTime.value = seconds
      this.syncEmission()
    }
    this.updateWind = (seconds, amount = 0.5, options) => {
      if (Number.isFinite(seconds)) emissionTime.value = seconds
      this.syncEmission()
      return wind.update(
        seconds,
        isRigid(p) ? 0 : amount * (p.asset === 'nature' ? Math.min(1, p.height * 0.55) : 1),
        options,
      )
    }
    this.maps = {}
    this.rebuildGeometry = (next) => {
      const spec = rules({ ...this.recipe, ...next })
      const effective = growthParameters(spec)
      if (
        p.asset === 'rock' &&
        Object.keys(p).some(
          (key) => !['height', 'depth', 'width', 'detail'].includes(key) && effective[key] !== p[key],
        )
      )
        throw Error('Material changes require a new rock')
      const changedKeys = Object.keys(effective).filter((k) => effective[k] !== p[k])
      if (changedKeys.length > 0 && changedKeys.every((k) => emissionKeys.includes(k))) {
        this.syncRecipe(spec)
        return
      }
      if (
        [
          ...(Boolean(spec.epiphytes) !== Boolean(this.recipe.epiphytes) ? ['epiphytes'] : []),
          ...(meshAtlas(spec) !== meshAtlas(this.recipe) ? ['detail'] : []),
          ...leafMapKeys,
          ...barkMapKeys,
          'seed',
          ...(conditionMaterial(effective) !== effective || conditionMaterial(p) !== p ? ['habit'] : []),
          'species',
          'shape',
          'variant',
          ...(this.recipe.frondWidth ? ['frondWidth', 'frondArch', 'unfurl'] : []),
          ...(this.recipe.planes ? ['density', 'variation'] : []),
          'leaf',
          'tips',
          'bark',
          'ridges',
          'barkDevelopment',
          'scars',
          'lichen',
          'barkType',
          'weathering',
          'spots',
          'roughness',
          'veins',
          'resolution',
          'barkResolution',
        ].some((k) => effective[k] !== p[k])
      )
        throw Error('Material changes require a new tree')
      const result = grow(spec)
      sculptFoliageCards(result.foliage, result.leaves, effective)
      leafWind(result.foliage, result.leaves, effective)
      for (const mesh of this.children) {
        mesh.geometry.dispose()
        mesh.geometry = mesh.name === 'bark' ? result.wood : result.foliage
        mesh.visible = mesh.geometry.index.count > 0
      }
      this.syncRecipe(spec)
      this.stats = {
        leaves: result.leaves,
        triangles: (result.wood.index.count + result.foliage.index.count) / 3,
      }
      this.bounds.setFromObject(this, true)
    }
    for (const [kind, geo] of [
      ['bark', wood],
      ['leaf', foliage],
    ]) {
      const isLeaf = kind === 'leaf'
      const maps = (this.maps[kind] = prepared[kind] ?? generateMaps(this.recipe, kind))
      const material = new T.MeshStandardMaterial({
        name: kind,
        map: maps.albedo,
        normalMap: maps.normal,
        roughnessMap: maps.orm,
        aoMap: maps.orm,
        side: T.DoubleSide,
        alphaTest: isLeaf ? 0.43 : 0,
        vertexColors: true,
      })
      const mesh = new T.Mesh(geo, material)
      material.onBeforeCompile = (shader) => {
        if (p.asset === 'rock') return
        if (!isLeaf) {
          if (!p.asset) applyBarkShader(shader, p, lookdevMode)
          shader.uniforms.uLookdevMode = lookdevMode
        } else {
          shader.uniforms.leafTransmission = {
            get value() {
              return p.transmission ?? 1
            },
          }
          shader.uniforms.undersideMix = {
            get value() {
              return p.undersideMix ?? 0
            },
          }
          const under = new T.Color()
          shader.uniforms.underColour = {
            get value() {
              return under.set(p.underside ?? '#ffffff')
            },
          }
          shader.uniforms.uLookdevMode = lookdevMode
          shader.uniforms.uLeafIsNature = {
            get value() {
              return p.asset === 'nature' ? 1 : 0
            },
          }
          shader.uniforms.uLeafHasOrgan = {
            get value() {
              return hasOrganFeature(p) ? 1 : 0
            },
          }
          shader.uniforms.uLeafHeight = {
            get value() {
              return Math.max(0.15, p.height ?? 1)
            },
          }
          shader.vertexShader =
            `uniform float uLeafHeight;
            varying vec3 vLeafJitter;
            vec3 s2LeafHash3(vec3 q) {
              q = fract(q * vec3(0.1031, 0.1030, 0.0973));
              q += dot(q, q.yxz + 33.33);
              return fract((q.xxy + q.yxx) * q.zyx) * 2.0 - 1.0;
            }
            ` +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              float s2LeafCellScale = uLeafHeight > 4.0 ? 3.5 : 10.0;
              vLeafJitter = s2LeafHash3(floor(position * s2LeafCellScale));`,
            )
          shader.fragmentShader =
            'uniform float leafTransmission, undersideMix, uLeafIsNature, uLeafHasOrgan; uniform vec3 underColour; varying vec3 vLeafJitter;\n' +
            shader.fragmentShader
              .replace(
                '#include <map_fragment>',
                `#include <map_fragment>
           #ifdef USE_AOMAP
             vec4 s2LeafOrm = texture2D(aoMap, vAoMapUv);
           #else
             vec4 s2LeafOrm = vec4(1.0, 0.5, 0.72, 1.0);
           #endif
           float s2LeafThickness = s2LeafOrm.b > 0.02
             ? s2LeafOrm.b
             : (0.52 + 0.36 * smoothstep(0.15, 0.85, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))));
           if (uLookdevMode < 0.5) {
             if(!gl_FrontFacing && undersideMix>0.) {
               float brightness=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
               diffuseColor.rgb=mix(diffuseColor.rgb,underColour*sqrt(max(0.,brightness)),undersideMix);
             }
             // Subtle per-leaf/per-cluster hue & value variation (tactile organic canopy breakup)
             float jAmt = uLeafIsNature > 0.5 ? 0.35 : 1.0;
             vec3 warmShift = vec3(1.0 + 0.042 * vLeafJitter.x * jAmt, 1.0 + 0.028 * vLeafJitter.y * jAmt, 1.0 - 0.045 * vLeafJitter.x * jAmt);
             diffuseColor.rgb *= warmShift * (1.0 + 0.065 * vLeafJitter.y * jAmt);
           } else if (uLookdevMode < 1.5) {
             vec2 s2ChkUv = vec2(0.5);
             #ifdef USE_MAP
               s2ChkUv = vMapUv;
             #endif
             float s2GridA = mod(floor(s2ChkUv.x * 8.0) + floor(s2ChkUv.y * 8.0), 2.0);
             float s2GridB = mod(floor(s2ChkUv.x * 32.0) + floor(s2ChkUv.y * 32.0), 2.0);
             vec3 s2BaseChk = s2ChkUv.y >= 0.5 ? vec3(0.76, 0.62, 0.36) : vec3(0.32, 0.58, 0.54);
             diffuseColor.rgb = mix(s2BaseChk * 0.42, s2BaseChk * 1.15, s2GridA * 0.72 + s2GridB * 0.28);
           } else {
             diffuseColor.rgb = vec3(0.56, 0.54, 0.51) * (0.72 + 0.28 * s2LeafOrm.r);
           }`,
              )
              .replace(
                '#include <color_fragment>',
                `#if defined( USE_COLOR_ALPHA )
                  diffuseColor *= uLookdevMode < 0.5 ? vColor : vec4(1.0, 1.0, 1.0, vColor.a);
                #elif defined( USE_COLOR )
                  if (uLookdevMode < 0.5) diffuseColor.rgb *= vColor.rgb;
                #endif`,
              )
              .replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                if (uLookdevMode >= 1.5) {
                  roughnessFactor = 0.62;
                } else if (uLookdevMode < 0.5 && uLeafIsNature < 0.5) {
                  bool s2OrganPx = false;
                  #ifdef USE_MAP
                    s2OrganPx = uLeafHasOrgan > 0.5 && vMapUv.y >= 0.495;
                  #endif
                  if (s2OrganPx) {
                    roughnessFactor = clamp(roughnessFactor * 0.72 + vLeafJitter.z * 0.04, 0.28, 0.48);
                  } else if (gl_FrontFacing) {
                    roughnessFactor = clamp(roughnessFactor * 0.84 + vLeafJitter.z * 0.055, 0.36, 0.56);
                  } else {
                    roughnessFactor = clamp(roughnessFactor * 1.18 + 0.14 + vLeafJitter.z * 0.05, 0.65, 0.82);
                  }
                }`,
              )
              .replace('#include <lights_fragment_begin>', leafLight)
              // Smoothed crown normals can point past the viewer even after
              // Three flips the back face. Fade only the direct highlight
              // as it crosses that horizon, leaving transmitted light intact.
              .replace(
                '#include <lights_fragment_end>',
                `#include <lights_fragment_end>
                reflectedLight.directSpecular *= smoothstep(0., .5, dot(geometryNormal, geometryViewDir));`,
              )
              .replace(
                '#include <alphatest_fragment>',
                `#include <alphatest_fragment>
                #ifdef USE_ALPHATEST
                  diffuseColor.a = opacity;
                #endif`,
              )
        }
        applyEmissionShader(shader, p, isLeaf, emissionTime, () =>
          Boolean(mesh.geometry?.attributes?.woodPart),
        )
        if (!shader.fragmentShader.includes('uniform float uLookdevMode')) {
          shader.fragmentShader = 'uniform float uLookdevMode;\n' + shader.fragmentShader
        }
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_physical_fragment>',
          `if (uLookdevMode > 0.5) totalEmissiveRadiance = vec3(0.0);
          #include <lights_physical_fragment>`,
        )
      }
      material.customProgramCacheKey = () =>
        p.asset === 'rock' ? 'stone' : (p.asset ?? '') + kind + '-s2em3'
      if (p.asset !== 'rock') syncMaterialEmission(material, p, maps.emissive ?? null, kind)
      if (p.asset === 'rock' && !isLeaf) material.name = 'stone'
      mesh.name = kind
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.visible = geo.index.count > 0
      if (p.asset !== 'rock') {
        if (isLeaf) {
          setLeafOpacity(material, p.leafOpacity)
          sortLeafDraw(mesh)
        }
        const install = (mat) => {
          if (isLeaf && mat !== material) leafShadow(mat, p)
          windShader(mat, wind, height, isLeaf ? 'wind' : '')
        }
        install(material)
        windShadows(mesh, install)
      }
      this.add(mesh)
    }
    this.bounds = prepared.geometry?.bounds ?? new T.Box3().setFromObject(this, true)
  }
  syncRecipe(recipe) {
    const effective = growthParameters(recipe)
    for (const [target, source] of [
      [this.recipe, recipe],
      [this.parameters, effective],
    ]) {
      for (const key of Object.keys(target)) if (!(key in source)) delete target[key]
      Object.assign(target, source)
    }
    this.name = recipe.species
    if (recipe.asset !== 'rock') {
      setLeafOpacity(this.children[1].material, effective.leafOpacity)
      this.syncEmission()
    }
  }
  dispose() {
    for (const mesh of this.children) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.customDepthMaterial?.dispose()
      mesh.customDistanceMaterial?.dispose()
    }
    for (const maps of Object.values(this.maps)) for (const map of Object.values(maps)) map?.dispose?.()
  }
}
export function createTree(input) {
  return new ThreeJSTreeGen(input)
}

export function createTreeByTag(query, options = {}) {
  const next = createSpeciesPicker(query, options.seed ?? 0)
  const { species, habit, variant } = next()
  return createTree({ habit, variant, ...options, species })
}

export function createRock(input = {}) {
  const recipe = { species: 'Granite Boulder', ...input }
  if (!isRock(recipe.species)) throw new RangeError('Unknown rock preset')
  return new ThreeJSTreeGen(recipe)
}
