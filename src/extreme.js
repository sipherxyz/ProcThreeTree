import { Vector3 } from 'three'

// Extreme & mythic procedural tree morph parameters for S2 (Huli / Fengshen Bang).
// All values default to 0 so unaltered botanical presets remain faithful.

export const extremeDefaults = {
  spiral: 0,
  gnarl: 0,
  burls: 0,
  claw: 0,
  splitTrunk: 0,
  hollow: 0,
  snags: 0,
  thorns: 0,
  tendrils: 0,
  rootArch: 0,
  canopyWarp: 0,
  asymmetryBias: 0,
  branchDetail: 1,
}

export const extremeLimits = {
  spiral: [-2, 2],
  gnarl: [0, 2],
  burls: [0, 2],
  claw: [-1.5, 1.5],
  splitTrunk: [0, 1],
  hollow: [0, 1],
  snags: [0, 1],
  thorns: [0, 1],
  tendrils: [0, 1],
  rootArch: [0, 2],
  canopyWarp: [-1, 1],
  asymmetryBias: [0, 1],
  branchDetail: [0.5, 2.5],
}

export const extremeKeys = Object.keys(extremeDefaults)

// Deterministic burl/knot loci along a trunk or primary limb.
export function createBurlField(rng, amount, level) {
  if (!amount || level > 1) return null
  const count = level === 0 ? Math.min(12, Math.max(4, Math.round(4 + amount * 4))) : 3
  const knots = []
  for (let i = 0; i < count; i++) {
    knots.push({
      t: 0.08 + rng() * 0.78,
      a: rng() * Math.PI * 2,
      sT: 0.035 + rng() * 0.065,
      sA: 0.32 + rng() * 0.55,
      amp: (0.28 + rng() * 0.55) * amount * (level === 0 ? 1 : 0.72),
      ripple: 3 + Math.floor(rng() * 5),
    })
  }
  return knots
}

// Evaluate radial bulge + crevice darkening for burls at (t, a).
export function sampleBurls(knots, t, a) {
  if (!knots) return { bulge: 0, crevice: 0 }
  let bulge = 0
  let crevice = 0
  for (let i = 0; i < knots.length; i++) {
    const k = knots[i]
    const dt = (t - k.t) / k.sT
    if (dt * dt > 7) continue
    let da = a - k.a
    da = Math.atan2(Math.sin(da), Math.cos(da)) / k.sA
    const d2 = dt * dt + da * da
    if (d2 > 7) continue
    const g = Math.exp(-d2)
    const wart = 1 + 0.22 * Math.sin(k.ripple * (a - k.a) + t * 24)
    bulge += k.amp * g * wart
    // Ring-shaped dark crevice right around the base of each burl.
    const ring = Math.exp(-Math.pow(Math.sqrt(d2) - 1.15, 2) * 3.5)
    crevice = Math.max(crevice, Math.min(0.65, ring * k.amp * 0.45))
  }
  return { bulge, crevice }
}

// Evaluate cavernous hollow clefts and flanking skeletal ribs on trunk cross-sections.
export function sampleHollow(hollow, spiral, t, a, phase) {
  if (!hollow) return { offset: 0, cavity: 0 }
  const span = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.03) / 0.84)))
  if (span <= 0.01) return { offset: 0, cavity: 0 }
  const twist = t * (spiral * 3.4 + 0.9) + 0.35 * Math.sin(t * 9 + phase)
  const ribs = hollow > 0.65 ? 3 : hollow > 0.32 ? 2 : 1
  let offset = 0
  let cavity = 0
  for (let i = 0; i < ribs; i++) {
    const center = phase + (i * Math.PI * 2) / ribs + twist
    const diff = Math.abs(Math.atan2(Math.sin(a - center), Math.cos(a - center)))
    const width = 0.28 + 0.22 * hollow
    if (diff < width) {
      const m = Math.pow(1 - diff / width, 1.5) * span
      offset -= (0.42 + 0.3 * hollow) * m
      cavity = Math.max(cavity, m * hollow)
    } else if (diff < width * 2.1) {
      // Flanking extruded sinew ribs framing the hollow cleft.
      const r = Math.sin(((diff - width) / (width * 1.1)) * Math.PI) * span
      offset += (0.22 + 0.28 * hollow) * r
    }
  }
  return { offset, cavity }
}

const _e1 = new Vector3()
const _e2 = new Vector3()
const _mid = new Vector3()
const _sep = new Vector3()

// Curvature-bounded spline fairing: enforces kappa_max * r <= 0.56 (<= 0.6/r)
// so extreme gnarl, claw and arched-root spines never pinch or invert cross-sections.
export function fairSpine(points, baseRadius, endRatio = 0, maxKappaR = 0.56) {
  const n = points.length
  if (n < 3 || baseRadius <= 1e-4) return
  const passes = 4
  for (let pass = 0; pass < passes; pass++) {
    let adjusted = false
    for (let i = 1; i < n - 1; i++) {
      const t = i / (n - 1)
      const taper = 0.04 + 0.96 * Math.exp(-1.55 * t) * Math.pow(1 - t, 0.38)
      const r = baseRadius * (endRatio + (1 - endRatio) * taper)
      _e1.copy(points[i]).sub(points[i - 1])
      _e2.copy(points[i + 1]).sub(points[i])
      const l1 = _e1.length()
      const l2 = _e2.length()
      if (l1 < 1e-5 || l2 < 1e-5) continue
      const cosT = Math.max(-1, Math.min(1, _e1.dot(_e2) / (l1 * l2)))
      const sinHalf = Math.sqrt(Math.max(0, 0.5 * (1 - cosT)))
      const kappa = (2 * sinHalf) / (0.5 * (l1 + l2))
      const kr = kappa * r
      if (kr > maxKappaR) {
        const pull = Math.min(0.68, 1 - maxKappaR / kr)
        _mid
          .copy(points[i - 1])
          .add(points[i + 1])
          .multiplyScalar(0.5)
        points[i].lerp(_mid, pull)
        adjusted = true
      }
    }
    if (!adjusted) break
  }
}

// Lightweight spatial repulsion so sibling roots, split stems and primary limbs
// weave organically around one another instead of intersecting.
export function repelSpine(points, siblings, radius, margin = 1.35) {
  const n = points.length
  if (!siblings || !siblings.length || n < 3) return
  for (let i = 1; i < n; i++) {
    const t = i / (n - 1)
    if (t < 0.16) continue
    const blend = Math.min(1, (t - 0.16) / 0.2)
    const rA = radius * (1 - 0.65 * t)
    for (let s = 0; s < siblings.length; s++) {
      const { points: other, radius: otherR } = siblings[s]
      const m = other.length
      if (m < 2) continue
      // Sample every 2nd vertex on dense splines for O(1) fast check
      const step = m > 16 ? 2 : 1
      for (let j = 1; j < m; j += step) {
        const tj = j / (m - 1)
        if (tj < 0.14) continue
        const minDist = (rA + otherR * (1 - 0.65 * tj)) * margin
        _sep.copy(points[i]).sub(other[j])
        const d2 = _sep.lengthSq()
        if (d2 >= minDist * minDist) continue
        const d = Math.sqrt(d2)
        if (d > 1e-5) _sep.multiplyScalar(1 / d)
        else _sep.set(Math.cos(i * 2.4 + s), 0.15, Math.sin(i * 2.4 + s)).normalize()
        const push = (minDist - d) * 0.52 * blend
        // Keep ground-anchored root endpoint grounded when i === n - 1
        if (i === n - 1) _sep.y = 0
        points[i].addScaledVector(_sep, push)
      }
    }
  }
}

const barkReliefWeight = {
  furrowed: 1.0,
  ironbark: 1.05,
  reticulate: 0.96,
  cork: 1.0,
  plate: 0.88,
  block: 0.9,
  shaggy: 0.92,
  stringybark: 0.86,
  fibrous: 0.84,
  diamond: 0.82,
  box: 0.78,
  scaly: 0.74,
  ringed: 0.62,
  mottled: 0.45,
  scroll: 0.48,
  ribbon: 0.44,
  lace: 0.42,
  fine: 0.48,
  spotted: 0.4,
  paper: 0.36,
  lenticel: 0.38,
  smooth: 0.32,
  satin: 0.3,
  rainbow: 0.38,
  scribbly: 0.36,
}

// Seamless periodic vertex bark ridge relief for authentic outer silhouette depth.
// Returns signed fractional displacement relative to local radius (1.5%–4.5% amplitude).
export function barkDisplacement(u, v, barkType, ridges = 1, reliefSample = 0) {
  const tau = Math.PI * 2
  const U = u * tau
  const V = v * tau
  const typeW = barkReliefWeight[barkType] ?? 0.75
  const ridgeNorm = Math.max(0.25, Math.min(2.0, ridges)) / 2.0
  // Amplitude strictly within 1.5%–4.5% of local radius
  const amp = 0.015 + 0.03 * Math.min(1, typeW * (0.45 + 0.55 * ridgeNorm))
  // Longitudinal meandering bark ridges + secondary cross-fissure plates (100% periodic in U & V)
  const warp = 0.32 * Math.sin(2 * V + Math.sin(U)) + 0.16 * Math.cos(3 * V - 2 * U)
  const f1 = Math.sin(3 * U + warp)
  const f2 = Math.cos(5 * U - 0.8 * warp + V)
  const f3 = Math.sin(8 * U + 2 * V)
  let ridge = 0.52 * f1 + 0.32 * f2 + 0.16 * f3
  if (barkType === 'plate' || barkType === 'block' || barkType === 'scaly') {
    // Bevelled bark plates separated by crisp recessed seams
    const plateV = Math.cos(2 * V + 0.45 * Math.sin(3 * U))
    ridge = Math.tanh(ridge * 1.45) * 0.7 + Math.tanh(plateV * 1.6) * 0.3
  } else if (barkType === 'furrowed' || barkType === 'ironbark' || barkType === 'reticulate') {
    // Sharpened deep V-fissures with rounded crests
    const vCrest = 1 - 2 * Math.pow(Math.abs(Math.sin(1.5 * U + 0.5 * warp)), 0.72)
    ridge = 0.58 * vCrest + 0.42 * ridge
  }
  const combined = reliefSample
    ? 0.55 * Math.max(-1, Math.min(1, reliefSample * 1.8)) + 0.45 * ridge
    : ridge
  return amp * combined
}

// One-click dark-fantasy / Fengshen archetype overlays for the Studio UI.
export const extremeArchetypes = {
  reset: {
    label: 'Natural',
    values: { ...extremeDefaults, lean: 0, bend: 0.46, twist: 0.54, irregularity: 0.5 },
  },
  cliffDragon: {
    label: 'Cliff Dragon',
    values: {
      spiral: 1.15,
      gnarl: 1.05,
      burls: 0.65,
      claw: 0.35,
      splitTrunk: 0.25,
      hollow: 0.35,
      snags: 0.42,
      thorns: 0,
      tendrils: 0,
      rootArch: 0.95,
      canopyWarp: -0.78,
      asymmetryBias: 0.85,
      lean: 0.68,
      bend: 1.45,
      twist: 1.35,
      surfaceRoots: 1.4,
    },
  },
  hauntedClaw: {
    label: 'Haunted Claw',
    values: {
      spiral: 0.85,
      gnarl: 1.55,
      burls: 1.15,
      claw: 1.25,
      splitTrunk: 0.45,
      hollow: 0.65,
      snags: 0.55,
      thorns: 0.52,
      tendrils: 0.35,
      rootArch: 1.35,
      canopyWarp: 0.35,
      asymmetryBias: 0.25,
      bend: 1.65,
      twist: 1.75,
      irregularity: 1.45,
      surfaceRoots: 1.7,
    },
  },
  demonCage: {
    label: 'Demon Cage',
    values: {
      spiral: 1.65,
      gnarl: 1.3,
      burls: 1.4,
      claw: 1.4,
      splitTrunk: 0.92,
      hollow: 0.88,
      snags: 0.3,
      thorns: 0.45,
      tendrils: 0.78,
      rootArch: 1.75,
      canopyWarp: -0.2,
      asymmetryBias: 0.1,
      flare: 2.2,
      surfaceRoots: 2.0,
      bend: 1.4,
      twist: 1.6,
    },
  },
  tribulation: {
    label: 'Tribulation Snag',
    values: {
      spiral: -1.35,
      gnarl: 1.75,
      burls: 0.85,
      claw: 0.8,
      splitTrunk: 0.55,
      hollow: 0.92,
      snags: 0.78,
      thorns: 0.25,
      tendrils: 0,
      rootArch: 0.85,
      canopyWarp: 0.45,
      asymmetryBias: 0.48,
      lean: -0.35,
      bend: 1.55,
      twist: 1.85,
      irregularity: 1.65,
    },
  },
  mirrorInvert: {
    label: 'Mirror Invert',
    values: {
      spiral: -1.65,
      gnarl: 1.15,
      burls: 0.45,
      claw: -1.35,
      splitTrunk: 0.65,
      hollow: 0.5,
      snags: 0.25,
      thorns: 0.35,
      tendrils: 0.9,
      rootArch: 1.55,
      canopyWarp: -0.45,
      asymmetryBias: 0.2,
      droop: 1.65,
      twist: 1.55,
      bend: 1.35,
    },
  },
}
