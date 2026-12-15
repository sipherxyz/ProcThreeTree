import * as T from 'three'

// Photorealistic HDR Bloom + ACES-shoulder Filmic Tone-Mapping post-process
// pipeline for S2 TreeGen Studio (Three.js r187 WebGL2).
// Preserves full transparent canvas alpha (premultiplied sRGB) so HDR glow
// halos bleed cleanly onto the CSS #stage backdrop and PNG snapshots with
// zero dark-box artifact or non-emissive color shift.

export const bloomDefaults = {
  enabled: true,
  strength: 0.85,
  threshold: 0.75,
  radius: 0.72,
}

export const bloomLimits = {
  strength: [0, 2.2],
  threshold: [0.4, 2.0],
  radius: [0.1, 1.2],
}

const LEVELS = 6
const SOFT_KNEE = 0.45

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

// Pass 2: 4-tap per-sample soft-knee bright-pass extraction.
// Thresholding BEFORE averaging preserves razor-thin 1px glowing bark fissures
// and leaf vein tips without firefly aliasing or hazy midtone bleed.
const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform vec2 uTexelSize;
uniform float uThreshold;
uniform float uSoftKnee;
varying vec2 vUv;

vec3 extractBright(vec3 c) {
  c = clamp(c, vec3(0.0), vec3(32.0));
  float br = max(c.r, max(c.g, c.b));
  float knee = max(uThreshold * uSoftKnee, 1e-4);
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
  return c * contrib;
}

void main() {
  vec2 d = uTexelSize * 0.5;
  vec3 a = extractBright(texture2D(uScene, vUv + vec2(-d.x, -d.y)).rgb);
  vec3 b = extractBright(texture2D(uScene, vUv + vec2( d.x, -d.y)).rgb);
  vec3 c = extractBright(texture2D(uScene, vUv + vec2(-d.x,  d.y)).rgb);
  vec3 e = extractBright(texture2D(uScene, vUv + vec2( d.x,  d.y)).rgb);
  // Max-preserving energy tap keeps 1-2px glowing bark fissures alive into mip 0
  // while remaining energy-preserving on broad blossoms and fungal caps.
  vec3 avg4 = (a + b + c + e) * 0.25;
  vec3 max4 = max(max(a, b), max(c, e));
  gl_FragColor = vec4(mix(avg4, max4, 0.42), 1.0);
}
`

// Pass 3a: Jimenez 13-tap energy-preserving downsample filter (isotropic, zero
// blocky artifacts, optional Karis weighting on the first mip to suppress shimmer).
const DOWNSAMPLE_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexelSize;
uniform float uKaris;
varying vec2 vUv;

float karisWeight(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  return 1.0 / (1.0 + 0.28 * peak);
}

void main() {
  vec2 t = uTexelSize;
  vec3 a = texture2D(uSrc, vUv + vec2(-2.0 * t.x,  2.0 * t.y)).rgb;
  vec3 b = texture2D(uSrc, vUv + vec2( 0.0,        2.0 * t.y)).rgb;
  vec3 c = texture2D(uSrc, vUv + vec2( 2.0 * t.x,  2.0 * t.y)).rgb;

  vec3 d = texture2D(uSrc, vUv + vec2(-2.0 * t.x,  0.0)).rgb;
  vec3 e = texture2D(uSrc, vUv).rgb;
  vec3 f = texture2D(uSrc, vUv + vec2( 2.0 * t.x,  0.0)).rgb;

  vec3 g = texture2D(uSrc, vUv + vec2(-2.0 * t.x, -2.0 * t.y)).rgb;
  vec3 h = texture2D(uSrc, vUv + vec2( 0.0,       -2.0 * t.y)).rgb;
  vec3 i = texture2D(uSrc, vUv + vec2( 2.0 * t.x, -2.0 * t.y)).rgb;

  vec3 j = texture2D(uSrc, vUv + vec2(-t.x,  t.y)).rgb;
  vec3 k = texture2D(uSrc, vUv + vec2( t.x,  t.y)).rgb;
  vec3 l = texture2D(uSrc, vUv + vec2(-t.x, -t.y)).rgb;
  vec3 m = texture2D(uSrc, vUv + vec2( t.x, -t.y)).rgb;

  vec3 g0 = (j + k + l + m) * 0.25;
  vec3 g1 = (a + b + d + e) * 0.25;
  vec3 g2 = (b + c + e + f) * 0.25;
  vec3 g3 = (d + e + g + h) * 0.25;
  vec3 g4 = (e + f + h + i) * 0.25;

  vec3 outColor;
  if (uKaris > 0.5) {
    float w0 = karisWeight(g0) * 0.5;
    float w1 = karisWeight(g1) * 0.125;
    float w2 = karisWeight(g2) * 0.125;
    float w3 = karisWeight(g3) * 0.125;
    float w4 = karisWeight(g4) * 0.125;
    outColor = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-5);
  } else {
    outColor = g0 * 0.5 + (g1 + g2 + g3 + g4) * 0.125;
  }
  gl_FragColor = vec4(max(outColor, vec3(0.0)), 1.0);
}
`

// Pass 3b: 9-tap tent-filter progressive ADDITIVE upsample accumulation.
// Preserves full wide atmospheric aura across all 6 mip levels while keeping
// a crisp tight inner corona around razor-thin bark fissures and leaf veins.
const UPSAMPLE_FRAG = /* glsl */ `
uniform sampler2D uLow;
uniform sampler2D uHigh;
uniform vec2 uTexelSize;
uniform float uSpread;
uniform float uScatter;
varying vec2 vUv;

void main() {
  vec2 d = uTexelSize * uSpread;
  vec3 low =
    texture2D(uLow, vUv + vec2(-d.x,  d.y)).rgb * 1.0 +
    texture2D(uLow, vUv + vec2( 0.0,  d.y)).rgb * 2.0 +
    texture2D(uLow, vUv + vec2( d.x,  d.y)).rgb * 1.0 +
    texture2D(uLow, vUv + vec2(-d.x,  0.0)).rgb * 2.0 +
    texture2D(uLow, vUv).rgb * 4.0 +
    texture2D(uLow, vUv + vec2( d.x,  0.0)).rgb * 2.0 +
    texture2D(uLow, vUv + vec2(-d.x, -d.y)).rgb * 1.0 +
    texture2D(uLow, vUv + vec2( 0.0, -d.y)).rgb * 2.0 +
    texture2D(uLow, vUv + vec2( d.x, -d.y)).rgb * 1.0;
  low *= (1.0 / 16.0);

  vec3 high = texture2D(uHigh, vUv).rgb;
  gl_FragColor = vec4(max(high + low * uScatter, vec3(0.0)), 1.0);
}
`

// Pass 4: HDR Composite + ACES-shoulder Filmic Tone-Mapping + Premultiplied
// Transparent Alpha Resolve.
// - Non-emissive PBR values (<= 0.78 linear) pass through with zero tonal shift
//   so tree bark, leaves, and ground shadows match Bloom OFF faithfully.
// - HDR emissives (> 0.78 linear) roll off with C1-continuous ACES-inspired
//   filmic highlight compression & hot-core desaturation.
// - Surface (alpha = a) and air halo (1 - a) are composited in premultiplied
//   sRGB space with outRGB <= outAlpha everywhere so the glow halo bleeds
//   cleanly over dark or light CSS backdrops and PNG exports without dark edges.
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uBloomTexelSize;
uniform float uStrength;
uniform float uSpread;
varying vec2 vUv;

float filmicShoulder(float x, float s) {
  if (x <= s) return x;
  float m = 1.0 - s;
  float d = x - s;
  return s + (m * d) / (m + d);
}

vec3 filmicToneMap(vec3 c) {
  c = max(c, vec3(0.0));
  const float s = 0.78;
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= s) return c;
  float newPeak = filmicShoulder(peak, s);
  vec3 huePreserved = c * (newPeak / max(peak, 1e-5));
  vec3 perChannel = vec3(
    filmicShoulder(c.r, s),
    filmicShoulder(c.g, s),
    filmicShoulder(c.b, s)
  );
  // ACES-style path-to-white desaturation on super-hot HDR cores
  float desat = 1.0 - exp(-(peak - s) * 0.36);
  vec3 mapped = mix(huePreserved, perChannel, 0.65);
  return mix(mapped, vec3(newPeak), desat * 0.30);
}

vec3 linearToSRGB(vec3 c) {
  c = clamp(c, vec3(0.0), vec3(1.0));
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  vec3 lo = c * 12.92;
  return mix(hi, lo, vec3(lessThanEqual(c, vec3(0.0031308))));
}

float ignDither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
}

void main() {
  vec4 sceneSample = texture2D(uScene, vUv);
  float a = clamp(sceneSample.a, 0.0, 1.0);
  vec3 scenePremul = max(sceneSample.rgb, vec3(0.0));

  // Final smooth 4-tap tent reconstruction from half-res bloom pyramid
  vec2 bd = uBloomTexelSize * (0.5 * uSpread);
  vec3 bloomLin =
    (texture2D(uBloom, vUv + vec2(-bd.x, -bd.y)).rgb +
     texture2D(uBloom, vUv + vec2( bd.x, -bd.y)).rgb +
     texture2D(uBloom, vUv + vec2(-bd.x,  bd.y)).rgb +
     texture2D(uBloom, vUv + vec2( bd.x,  bd.y)).rgb) * 0.25;
  bloomLin = max(bloomLin, vec3(0.0)) * uStrength;

  // Surface layer (un-premultiplied linear HDR -> tone-map -> sRGB)
  vec3 surfSRGB = vec3(0.0);
  if (a > 1e-4) {
    vec3 surfLin = scenePremul / a;
    surfSRGB = linearToSRGB(filmicToneMap(surfLin + bloomLin));
  }

  // Empty-air halo layer: soft bloom bleeding into transparent canvas
  vec3 haloSRGB = linearToSRGB(filmicToneMap(bloomLin));
  // Smoothly taper ultra-faint tail below 1/255 so the halo reaches exact 0 cleanly
  float haloPeak = max(haloSRGB.r, max(haloSRGB.g, haloSRGB.b));
  float haloFade = smoothstep(0.0015, 0.012, haloPeak);
  haloSRGB *= haloFade;
  float haloAlpha = clamp(haloPeak * haloFade, 0.0, 1.0);

  // Premultiplied sRGB composite: Surface OVER Air-Halo
  vec3 outRGB = surfSRGB * a + haloSRGB * (1.0 - a);
  float outAlpha = clamp(a + haloAlpha * (1.0 - a), 0.0, 1.0);

  // Subtle 1-LSB dithering on luminous pixels eliminates dark-backdrop halo
  // banding while keeping pure black ground shadows and empty air exact.
  if (max(outRGB.r, max(outRGB.g, outRGB.b)) > 0.002) {
    outRGB = clamp(outRGB + vec3(ignDither(gl_FragCoord.xy) / 255.0), vec3(0.0), vec3(outAlpha));
  }

  gl_FragColor = vec4(outRGB, outAlpha);
}
`

function detectHalfFloatMsaa(renderer) {
  const gl = renderer.getContext()
  if (!renderer.capabilities.isWebGL2 || !renderer.capabilities.maxSamples) return 0
  if (renderer.getContextAttributes?.()?.antialias === false) return 0
  try {
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
    if (samples && samples.length > 0) {
      let best = 0
      for (let i = 0; i < samples.length; i++) if (samples[i] > best) best = samples[i]
      return Math.min(4, best)
    }
  } catch {
    return 0
  }
  return 0
}

function makeTarget(w, h, opts = {}) {
  const rt = new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: T.HalfFloatType,
    format: T.RGBAFormat,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.ClampToEdgeWrapping,
    wrapT: T.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    ...opts,
  })
  rt.texture.generateMipmaps = false
  return rt
}

function makePassMaterial(fragmentShader, uniforms, extra = {}) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T.NoBlending,
    ...extra,
  })
}

export function createBloomPass(renderer) {
  const supported = Boolean(
    renderer.capabilities.isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float')),
  )

  const sceneSamples = supported ? detectHalfFloatMsaa(renderer) : 0
  const drawSize = new T.Vector2()
  const prevViewport = new T.Vector4()
  const prevScissor = new T.Vector4()
  const prevClearColor = new T.Color()

  let resources = null
  let allocatedW = 0
  let allocatedH = 0

  function ensureResources(w, h) {
    if (!resources) {
      const quadGeo = new T.PlaneGeometry(2, 2)
      const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
      const quadMesh = new T.Mesh(quadGeo)
      quadMesh.frustumCulled = false
      const quadScene = new T.Scene()
      quadScene.add(quadMesh)

      const sceneRT = makeTarget(w, h, {
        depthBuffer: true,
        samples: sceneSamples,
        resolveDepthBuffer: false,
      })

      const downRTs = []
      const upRTs = []
      let mw = w
      let mh = h
      for (let i = 0; i < LEVELS; i++) {
        mw = Math.max(1, mw >> 1)
        mh = Math.max(1, mh >> 1)
        downRTs.push(makeTarget(mw, mh))
        if (i < LEVELS - 1) upRTs.push(makeTarget(mw, mh))
      }

      const brightMat = makePassMaterial(BRIGHT_FRAG, {
        uScene: { value: sceneRT.texture },
        uTexelSize: { value: new T.Vector2(1 / w, 1 / h) },
        uThreshold: { value: bloomDefaults.threshold },
        uSoftKnee: { value: SOFT_KNEE },
      })

      const downMat = makePassMaterial(DOWNSAMPLE_FRAG, {
        uSrc: { value: null },
        uTexelSize: { value: new T.Vector2() },
        uKaris: { value: 0 },
      })

      const upMat = makePassMaterial(UPSAMPLE_FRAG, {
        uLow: { value: null },
        uHigh: { value: null },
        uTexelSize: { value: new T.Vector2() },
        uSpread: { value: 1 },
        uScatter: { value: 0.85 },
      })

      const compositeMat = makePassMaterial(COMPOSITE_FRAG, {
        uScene: { value: sceneRT.texture },
        uBloom: { value: upRTs[0].texture },
        uBloomTexelSize: { value: new T.Vector2(1 / downRTs[0].width, 1 / downRTs[0].height) },
        uStrength: { value: bloomDefaults.strength },
        uSpread: { value: 1 },
      })

      resources = {
        quadGeo,
        quadCam,
        quadMesh,
        quadScene,
        sceneRT,
        downRTs,
        upRTs,
        brightMat,
        downMat,
        upMat,
        compositeMat,
      }
      allocatedW = w
      allocatedH = h
      return resources
    }

    if (allocatedW !== w || allocatedH !== h) {
      resources.sceneRT.setSize(w, h)
      let mw = w
      let mh = h
      for (let i = 0; i < LEVELS; i++) {
        mw = Math.max(1, mw >> 1)
        mh = Math.max(1, mh >> 1)
        resources.downRTs[i].setSize(mw, mh)
        if (i < LEVELS - 1) resources.upRTs[i].setSize(mw, mh)
      }
      allocatedW = w
      allocatedH = h
    }
    return resources
  }

  function render(drawFn, options = bloomDefaults) {
    const enabled = options?.enabled ?? bloomDefaults.enabled
    if (!supported || !enabled) {
      drawFn()
      return
    }

    const strength = T.MathUtils.clamp(
      options?.strength ?? bloomDefaults.strength,
      bloomLimits.strength[0],
      bloomLimits.strength[1],
    )
    const threshold = T.MathUtils.clamp(
      options?.threshold ?? bloomDefaults.threshold,
      bloomLimits.threshold[0],
      bloomLimits.threshold[1],
    )
    const radius = T.MathUtils.clamp(
      options?.radius ?? bloomDefaults.radius,
      bloomLimits.radius[0],
      bloomLimits.radius[1],
    )

    renderer.getDrawingBufferSize(drawSize)
    const w = Math.max(1, Math.round(drawSize.x))
    const h = Math.max(1, Math.round(drawSize.y))
    const res = ensureResources(w, h)
    const {
      quadCam,
      quadMesh,
      quadScene,
      sceneRT,
      downRTs,
      upRTs,
      brightMat,
      downMat,
      upMat,
      compositeMat,
    } = res

    const prevTarget = renderer.getRenderTarget()
    const prevAutoClear = renderer.autoClear
    const prevClearAlpha = renderer.getClearAlpha()
    renderer.getClearColor(prevClearColor)
    const prevScissorTest = renderer.getScissorTest()
    renderer.getScissor(prevScissor)
    renderer.getViewport(prevViewport)
    const prevShadowEnabled = renderer.shadowMap.enabled

    try {
      // Pass 1: Render full scene into linear HDR HalfFloat sceneRT (transparent clear)
      sceneRT.scissorTest = false
      renderer.setRenderTarget(sceneRT)
      renderer.setClearColor(0x000000, 0)
      renderer.clear(true, true, false)
      drawFn()

      // Disable shadow map updates while running fullscreen post-process passes
      renderer.shadowMap.enabled = false
      renderer.autoClear = false

      // Pass 2: Bright-pass soft-knee threshold extraction -> mip 0 (half-res)
      brightMat.uniforms.uScene.value = sceneRT.texture
      brightMat.uniforms.uTexelSize.value.set(1 / w, 1 / h)
      brightMat.uniforms.uThreshold.value = threshold
      brightMat.uniforms.uSoftKnee.value = SOFT_KNEE
      quadMesh.material = brightMat
      renderer.setRenderTarget(downRTs[0])
      renderer.render(quadScene, quadCam)

      // Pass 3a: 6-level Jimenez 13-tap downsample pyramid
      quadMesh.material = downMat
      for (let i = 1; i < LEVELS; i++) {
        const src = downRTs[i - 1]
        const dst = downRTs[i]
        downMat.uniforms.uSrc.value = src.texture
        downMat.uniforms.uTexelSize.value.set(1 / src.width, 1 / src.height)
        downMat.uniforms.uKaris.value = i === 1 ? 1 : 0
        renderer.setRenderTarget(dst)
        renderer.render(quadScene, quadCam)
      }

      // Pass 3b: 9-tap tent progressive ADDITIVE upsample across 5 steps.
      // Accumulates both tight inner corona (mip 0-1) and wide atmospheric aura (mip 3-5).
      const radiusNorm = T.MathUtils.clamp(
        (radius - bloomLimits.radius[0]) / (bloomLimits.radius[1] - bloomLimits.radius[0]),
        0,
        1,
      )
      const spread = 0.72 + radiusNorm * 1.08
      const scatter = 0.68 + radiusNorm * 0.34

      quadMesh.material = upMat
      upMat.uniforms.uSpread.value = spread
      upMat.uniforms.uScatter.value = scatter

      for (let i = LEVELS - 2; i >= 0; i--) {
        const low = i === LEVELS - 2 ? downRTs[LEVELS - 1] : upRTs[i + 1]
        const high = downRTs[i]
        const dst = upRTs[i]
        upMat.uniforms.uLow.value = low.texture
        upMat.uniforms.uHigh.value = high.texture
        upMat.uniforms.uTexelSize.value.set(1 / low.width, 1 / low.height)
        renderer.setRenderTarget(dst)
        renderer.render(quadScene, quadCam)
      }

      // Pass 4: HDR Composite + Filmic ACES-shoulder Tone-Map + Transparent Alpha Resolve
      renderer.setRenderTarget(prevTarget)
      if (!prevTarget) {
        renderer.setViewport(prevViewport)
        renderer.setScissor(prevScissor)
        renderer.setScissorTest(prevScissorTest)
      }
      compositeMat.uniforms.uScene.value = sceneRT.texture
      compositeMat.uniforms.uBloom.value = upRTs[0].texture
      compositeMat.uniforms.uBloomTexelSize.value.set(1 / upRTs[0].width, 1 / upRTs[0].height)
      // Normalize 6-mip additive accumulation cleanly once at composite
      compositeMat.uniforms.uStrength.value = strength * 0.32
      compositeMat.uniforms.uSpread.value = spread
      quadMesh.material = compositeMat
      renderer.render(quadScene, quadCam)
    } finally {
      renderer.shadowMap.enabled = prevShadowEnabled
      renderer.autoClear = prevAutoClear
      renderer.setRenderTarget(prevTarget)
      if (!prevTarget) {
        renderer.setViewport(prevViewport)
        renderer.setScissor(prevScissor)
        renderer.setScissorTest(prevScissorTest)
      }
      renderer.setClearColor(prevClearColor, prevClearAlpha)
    }
  }

  function dispose() {
    if (!resources) return
    resources.sceneRT.dispose()
    for (const rt of resources.downRTs) rt.dispose()
    for (const rt of resources.upRTs) rt.dispose()
    resources.brightMat.dispose()
    resources.downMat.dispose()
    resources.upMat.dispose()
    resources.compositeMat.dispose()
    resources.quadGeo.dispose()
    resources = null
    allocatedW = 0
    allocatedH = 0
  }

  return {
    render,
    dispose,
    supported,
  }
}
