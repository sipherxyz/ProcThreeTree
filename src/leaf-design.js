const { sin, cos, abs, PI, pow, exp, round, atan2, hypot, max, min } = Math
const clamp = (t) => max(0, min(1, t))
// Fast smooth peak matching exp(-z) closely for z >= 0 without transcendental overhead.
const fastExpNeg = (z) => {
  if (z <= 0) return 1
  if (z >= 10) return 0
  const d = 1 + z * (1 + z * (0.5 + z * 0.17))
  return 1 / d
}
export function edgeOffset(style, phase, depth) {
  const x = phase - Math.floor(phase)
  switch (style) {
    case 'serrate':
      return depth * (x - 0.72)
    case 'double':
      return depth * (0.66 * x + 0.34 * ((x * 3) % 1) - 0.66)
    case 'scalloped':
      return depth * (sin(x * PI) - 0.84)
    case 'spiny':
      return depth * (pow(abs(2 * x - 1), 0.62) - 0.64 + pow(abs(2 * x - 1), 14) * 0.41)
    case 'wavy':
      return depth * sin(phase * PI * 2)
    default:
      return 0
  }
}
// Shape functions work in petiole-to-apex coordinates. The mixed profile
// keeps entire, left/right mitten and three-lobed leaves on the same shoot.
export function outlineWidth(form, f, x, side, variant, profile, p, outline) {
  const arch = sin(f * PI)
  if (form === 'mixed') form = ['ellipse', 'mitten', 'lobed', 'mitten'][variant]
  switch (form) {
    case 'fiddle':
      outline = pow(arch, 0.41) * (0.72 + 0.43 * f - 0.37 * exp(-((f - 0.44) ** 2) * 48))
      break
    case 'spoon':
      outline = 0.95 * pow(arch, 0.42) * (0.25 + 1.6 * f * f)
      break
    case 'bilobed':
      outline = 0.92 * pow(arch, 0.33)
      break
    case 'mitten':
      outline = pow(arch, 0.57) * (0.64 + 0.14 * f)
      if (side === (variant === 3 ? -1 : 1))
        outline += 0.38 * exp(-((f - 0.45) ** 2) * 93) - 0.27 * exp(-((f - 0.55) ** 2) * 137)
      break
    case 'lobed': {
      if (profile.form === 'mixed') {
        outline =
          0.61 * pow(arch, 0.56) +
          0.38 * exp(-((f - 0.46) ** 2) * 98) -
          0.22 * exp(-((f - 0.57) ** 2) * 111)
        break
      }
      const count = profile.lobes ?? 2
      const dip = pow(
        0.5 +
          0.5 *
            cos((f - 0.175 * x - 0.031 * side) * PI * 2 * count + 0.54 + 0.25 * sin(18 * f + variant)),
        2.65,
      )
      outline = 0.91 * pow(arch, 0.51) * (1 - (profile.depth ?? 0.49) * dip)
      break
    }
  }
  // Triangular and rhombic blades differ mainly in where their widest
  // point falls. Keep margin, taper and tip controls downstream.
  switch (profile.blade) {
    case 'Dwarf Birch':
      outline = 0.92 * pow(arch, 0.43) * (0.91 + 0.21 * f)
      break
    case 'Cork Oak':
      outline = 0.84 * pow(arch, 0.46) * (1.07 - 0.11 * f)
      break
    case 'European Beech':
    case 'American Beech':
    case 'European Hornbeam':
      outline = 0.9 * pow(arch, 0.57) * (1.13 - 0.26 * f) * (1 - 0.4 * pow(f, 7))
      break
    case 'Lenga Beech':
      outline = 0.91 * pow(arch, 0.46) * (1.09 - 0.15 * f)
      break
    case 'Black Alder':
      outline = 0.91 * pow(arch, 0.42) * (0.71 + 0.55 * f)
      break
    case 'Black Tupelo':
    case 'Common Box':
    case 'Argan Tree':
      outline = 0.9 * pow(arch, 0.46) * (0.76 + 0.45 * f)
      break
    case 'Eastern Cottonwood':
      outline = 0.94 * pow(min(f / 0.214, (1 - f) / 0.786), 0.86)
      break
    case 'Japanese Zelkova':
    case 'Apple Tree':
      outline = 0.87 * pow(arch, 0.59) * (1.2 - 0.42 * f) * (1 - 0.34 * pow(f, 6))
      break
    case 'Sweet Orange':
      // The two wings on either side of the stalk taper into the blade.
      outline =
        f < 0.134
          ? 0.157 * sin((f * PI) / 0.134) + 0.028
          : 0.88 * pow(sin(((f - 0.134) * PI) / 0.866), 0.57)
      break
    case 'Indian Banyan':
    case 'Southern Magnolia':
    case 'Moreton Bay Fig':
      outline = 0.87 * pow(arch, 0.44) * (0.86 + 0.24 * f) * (1 - 0.33 * pow(f, 10))
      break
    case 'Big Sagebrush': {
      // Three blunt teeth at the distal end of a narrow, wedge-shaped leaf.
      const tip = 0.934 + 0.058 * cos(7.5 * x + side * 0.22)
      outline = f > tip ? 0 : 0.91 * pow(arch, 0.26) * (0.21 + 1.15 * f)
      break
    }
    case 'Rosemary':
      outline = 0.84 * pow(arch, 0.19) * (0.8 + 0.3 * f)
      break
    case 'Coast Banksia':
    case 'Old Man Banksia':
      outline = 0.92 * pow(arch, 0.32) * (0.52 + 0.81 * f)
      break
    case 'Golden Wattle':
    case 'Himalayan Rhododendron':
      outline = 0.75 * pow(arch, 0.58) * (0.69 + 0.6 * f)
      break
    case 'Lilly Pilly':
    case 'Surinam Cherry':
    case 'Chilean Firebush':
      outline = 0.86 * pow(arch, 0.59) * (1.08 - 0.2 * f) * (1 - 0.53 * pow(f, 6))
      break
    case 'Orchid Tree':
      outline = 0.92 * pow(arch, 0.4) * (1.12 - 0.2 * f)
      break
    case 'Silver Birch':
      outline = 0.91 * pow(min(f / 0.27, (1 - f) / 0.73), 0.84)
      break
    case 'River Birch':
      outline = 0.92 * pow(min(f / 0.53, (1 - f) / 0.47), 0.75)
      break
    case 'Paper Birch':
      outline = 0.89 * pow(arch, 0.5) * (1.23 - 0.46 * f) * (1 - 0.32 * pow(f, 6))
      break
    case 'Himalayan Birch':
      outline = 0.86 * pow(arch, 0.62) * (1.13 - 0.27 * f) * (1 - 0.54 * pow(f, 8))
      break
    case 'Mountain Birch':
      outline = 0.92 * pow(arch, 0.48) * (1.07 - 0.17 * f)
      break
    case 'Quaking Aspen':
      outline = 0.91 * pow(arch, 0.45) * (1.16 - 0.38 * f) * (1 - 0.49 * pow(f, 6))
      break
  }
  if (profile.blade && form === 'lance') {
    // A narrow falcate blade follows its midrib without clipping the atlas.
    outline = (0.87 - abs(profile.bend || 0) * 0.49) * pow(arch, 0.72) * (1.25 - 0.56 * f)
  }
  switch (profile.blade) {
    case 'Coconut Palm':
    case 'Cuban Royal Palm':
    case 'Chilean Wine Palm': {
      const wine = profile.blade === 'Chilean Wine Palm'
      const taper = wine ? 3.83 : profile.blade === 'Cuban Royal Palm' ? 2.37 : 1.81
      outline = (wine ? 0.89 : 0.79) * pow(1 - f ** taper, 0.69) * (0.64 + 0.36 * (1 - (1 - f) ** 9))
      // Small terminal clefts on the longer coconut leaflets.
      if (profile.blade === 'Coconut Palm' && variant % 2 && f > 0.983 - 0.138 * exp(-x * 24))
        outline = 0
      break
    }
    case 'Canary Island Date Palm':
    case 'Date Palm':
      outline = (profile.blade === 'Date Palm' ? 0.87 : 0.94) * pow(1 - f, 0.64) * (0.67 + 1.04 * f)
      break
    case 'Kauri':
      outline = 0.906 * pow(arch, 0.26) * (0.69 + 0.58 * f) * (1 - 0.135 * pow(f, 12))
      break
    case 'Outeniqua Yellowwood':
      outline = 0.823 * pow(arch, 0.44) * (1.22 - 0.59 * f) * (1 - 0.55 * pow(f, 7))
      break
  }
  if (profile.oak) {
    // The lobes turn towards the apex. Offset the sinuses on opposite sides
    // without moving the midrib, retaining broad shoulders above the bur oak waist.
    const red = profile.oak === 'pointed',
      bur = profile.oak === 'waist'
    const lobes = profile.lobes ?? (red ? 5 : 4)
    const phase =
      (f - (red ? 0.182 : 0.12) * x) * lobes +
      0.17 * side +
      0.074 * sin(16 * f + variant) +
      0.083 * variant +
      0.053 * sin(f * 27 + 1.3 * side) +
      0.036 * side * sin(f * 11 + variant)
    const d = abs(phase - round(phase)) * 2
    const wave = red
      ? pow(1 - d, 0.79) + 0.176 * sin(3.9 * PI * d) * sin(PI * d)
      : pow(max(0, 1 - d * d), 0.65)
    const depth = profile.depth ?? (bur ? 0.54 : red ? 0.57 : 0.46)
    outline = pow(arch, 0.43) * (0.73 + 0.32 * f) * (1 - depth + depth * wave)
    outline *= 1 + 0.057 * sin(11 * f + side + variant) + 0.038 * sin(23 * f + side * 2)
    if (bur) outline += 0.16 * exp(-((f - 0.732) ** 2) * 63)
    if (red) outline *= 1 - 0.28 * pow(f, 7)
    if (bur) outline *= 0.89 + 0.13 * f - 0.59 * exp(-((f - 0.46) ** 2) * 162)
    if (!red && !bur) outline += 0.18 * exp(-((f - 0.064) ** 2) * 490)
  }
  const teeth = profile.teeth || 12
  if (p.margin !== 'native') outline += edgeOffset(p.margin, f * teeth + 0.19 * side, p.toothDepth)
  outline *= 1 + p.taper * (f - 0.5) + side * p.asymmetry * arch
  if (p.apex > 0) outline *= 1 - 0.91 * clamp(((f - 1 + p.apex) * 2) / p.apex)
  return min(0.974, outline)
}

export function veinPattern(p, signed, f, outline, ribs, noise) {
  const x = abs(signed)
  const taper = 1.24 - 0.78 * f
  const mid = exp((-x * 62) / max(0.25, p.veinWidth * taper))
  const edgeRatio = outline > 0.05 ? clamp(x / outline) : 1
  const warp = (noise - 0.5) * 0.022
  let q = f - 0.27 * x - 0.14 * x * x - 0.06 * edgeRatio * edgeRatio * edgeRatio + warp
  switch (p.venation) {
    case 'parallel':
      q = x * (0.67 + 0.26 * f) + warp * 0.5
      break
    case 'palmate':
      q = atan2(signed, (f - 0.095) * 1.53) / PI + warp * 0.4
      break
    case 'arcuate':
      q = f - 0.68 * x * x - 0.14 * x + warp
      break
    case 'forked': {
      const radius = hypot(x, f)
      const angle = atan2(x, f) * ribs
      const fork1 = exp(
        (-abs(sin(angle * (radius > 0.66 ? 4 : radius > 0.31 ? 2 : 1))) * 10) / p.veinWidth,
      )
      const fork2 = exp((-abs(sin(angle * 8 + noise * 1.4)) * 7) / p.veinWidth)
      return clamp(0.84 * fork1 + 0.18 * fork2)
    }
  }
  const secDist = abs(q * ribs - round(q * ribs))
  const secTaper = (1 - 0.58 * edgeRatio) * (1.06 - 0.35 * f)
  const rib = exp((-secDist * 25) / max(0.3, p.veinWidth * secTaper)) * (1 - 0.48 * edgeRatio)
  const border = p.venation === 'marginal' ? exp((-abs(x - outline * 0.89) * 57) / p.veinWidth) : 0
  // Fine reticulate tertiary veinlets bridging between secondary ribs.
  const netA = abs(sin(q * ribs * PI * 3.0 + x * 34 + noise * 1.9))
  const netB = abs(sin(q * ribs * PI * 2.0 - x * 46 + f * 18 - noise * 1.5))
  const tertiary = (0.14 * exp(-netA * 10) + 0.11 * exp(-netB * 9)) * (1 - 0.3 * edgeRatio)
  return mid + 0.74 * rib + 0.81 * border + tertiary
}

// Compute hierarchical leaf venation, mesophyll pillowing, cuticle variation,
// and delicate dark-fantasy margin wear without allocating per-texel objects.
export function leafSurfaceDetail(
  signed,
  f,
  x,
  outline,
  ribs,
  lateral,
  mottled,
  mottling,
  speck,
  variant,
  widthScale = 1,
  out = {},
) {
  const safeOut = max(0.06, outline)
  const edgeRatio = clamp(x / safeOut)
  const w = max(0.35, widthScale)
  // Tapered primary midrib (thicker at petiole, fine at apex) + flanking trough.
  const midTaper = 1.32 - 0.84 * f
  const midArg = (x * 60) / (w * midTaper)
  const midrib = fastExpNeg(midArg) * (1 - 0.2 * f)
  const midTrough = fastExpNeg(abs(x - 0.025 * midTaper * w) * 92) * (1 - 0.52 * f)
  // Arcuate branching secondary veins curving gracefully toward the leaf margin
  // with subtle anastomosing marginal loops near edgeRatio ~ 0.86.
  const curveLat = lateral - 0.082 * edgeRatio * edgeRatio * (1 - 0.32 * f) + 0.011 * (mottling - 0.5)
  const secPhase = curveLat * ribs
  const secDist = abs(secPhase - round(secPhase))
  const secTaper = (1 - 0.48 * edgeRatio) * (1.06 - 0.26 * f)
  const secondary = fastExpNeg((secDist * 25) / max(0.3, w * secTaper)) * (1 - 0.48 * edgeRatio)
  const secLoop =
    fastExpNeg(abs(edgeRatio - 0.86) * 28) * (0.45 + 0.55 * fastExpNeg(secDist * 6)) * (1 - 0.4 * f)
  const secTrough = fastExpNeg(abs(secDist - 0.088) * 35) * (1 - 0.58 * edgeRatio) * (1 - midrib)
  // Fine reticulate tertiary vein network (dual cross-veinlets forming botanical areoles).
  const warp = 1.65 * (mottling - 0.5) + 0.85 * (speck - 0.5)
  const netA = abs(sin(secPhase * PI * 3.0 - 29 * x + warp + variant * 0.7))
  const netB = abs(sin(secPhase * PI * 2.0 + 41 * x - 14 * f - warp * 0.85))
  const tertA = fastExpNeg(netA * 10.5)
  const tertB = fastExpNeg(netB * 9.5)
  const tertiary =
    (0.58 * tertA + 0.42 * tertB + 0.28 * secLoop) * (1 - 0.34 * edgeRatio) * (1 - 0.65 * midrib)
  // Convex mesophyll areole pillowing between veins gives realistic micro-relief.
  const p0 = clamp(secDist * 2)
  const pillow = 4 * p0 * (1 - p0) * (0.55 + 0.45 * netA * netB) * (1 - 0.48 * edgeRatio)
  // Delicate serrated / withered margin & apex wear driven organically by noise.
  const rimBand = clamp((edgeRatio - 0.76) / 0.24)
  const apexBand = clamp((f - 0.78) / 0.22)
  const wearNoise = clamp((0.55 * mottled + 0.3 * mottling + 0.15 * speck - 0.36) * 2.45)
  const edgeWear = clamp(
    (rimBand * rimBand * 0.85 + apexBand * apexBand * 0.68) * (0.35 + 0.65 * wearNoise),
  )
  // Cuticle micro-sheen variation (waxy satin patches across blade).
  const cuticle = 0.55 * (mottled - 0.5) + 0.3 * (mottling - 0.5) + 0.15 * (speck - 0.5)
  // Physical translucency mask (1.0 = thin mesophyll lamina, 0.15-0.35 = thick midrib/secondary veins).
  const veinBlock = clamp(0.84 * midrib + 0.54 * secondary + 0.18 * tertiary + 0.22 * secLoop)
  const translucency = clamp(0.92 + 0.08 * pillow + 0.06 * f - 0.78 * veinBlock)
  out.midrib = midrib
  out.secondary = secondary
  out.tertiary = tertiary
  out.trough = clamp(0.68 * midTrough + 0.56 * secTrough + 0.28 * tertiary)
  out.pillow = pillow
  out.edgeWear = edgeWear
  out.cuticle = cuticle
  out.edgeRatio = edgeRatio
  out.translucency = translucency
  return out
}
