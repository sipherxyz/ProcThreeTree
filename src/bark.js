import { evergreenBark } from './plants/evergreen-bark.js'
import { gumSkin, shedBark } from './plants/gum-bark.js'
import { structure } from './bark-patterns.js'
import { random } from './rules.js'

const { abs, floor, max, min } = Math
const clamp = (x) => max(0, min(1, x))
function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}

// Sparse healed branch sockets. Each scar fits inside its own cell, so the
// outward bend in the fibres and the raised rim both tile without seams.
function sockets(noise, amount) {
  const sites = []
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++) {
      const rand = (k) => noise((i + k * 5) / 89, (j + k * 7) / 67, 89, 67)
      const radius = (0.38 + 0.62 * rand(4)) * smooth((amount - rand(1)) * 6)
      sites.push({
        x: 0.36 + rand(2) * 0.28,
        y: 0.38 + rand(3) * 0.24,
        size: radius,
        slant: (rand(5) - 0.5) * 0.7,
        stretch: 0.81 + rand(6) * 0.34,
      })
    }
  return sites
}

// Several surfaces have species-specific grain, scars and colour patterns.
// Keep their identity local to bark generation, independent of the host crown.
export function barkSettings(p) {
  return p.barkSource && p.barkSource !== 'native' ? { ...p, species: p.barkSource } : p
}

// Evaluate the same periodic ridge field in trunk space and texture space.
// Reuse one sample per generator to avoid allocating objects for every texel.
export function barkField(type, { noise, cells }, scars, settings = {}) {
  const scale = settings.grooveScale ?? 1,
    depth = settings.grooveDepth ?? 1
  const period = (n) => min(255, max(2, Math.round(n / scale)))
  const special =
    shedBark(gumSkin(type, settings.species), { noise }, settings) ??
    evergreenBark(type, settings, { noise, cells })
  const sculpt = special ?? structure(type, { noise, cells }, settings)
  const sample = {}
  const aspen = type === 'lenticel' && settings.species === 'Quaking Aspen'
  const sites = scars && type !== 'ringed' ? sockets(noise, scars) : null
  const plate = type === 'plate'
  const fissured = !special && (type === 'furrowed' || plate)
  return (u, v) => {
    const drift = noise(u, v, 5, 3) - 0.5
    const grain = noise(u, v, 15, 8) - 0.5
    const chip = noise(u, v, 47, 31) - 0.5
    const grit = noise(u, v, 133, 119) - 0.5
    let x = u + 0.061 * drift + 0.024 * grain + 0.009 * chip + 0.003 * grit
    x += ((settings.grainLean ?? 0) * Math.sin(2 * Math.PI * v)) / 6.283185
    let y = v + 0.058 * grain + 0.016 * chip + 0.005 * grit
    let wound = 0,
      rim = 0,
      rings = 0,
      core = 0
    if (sites) {
      const sx = (u - floor(u)) * (aspen ? 2 : 4),
        sy = (v - floor(v)) * 3
      const site = sites[floor(sy) * 4 + floor(sx)]
      if (site.size > 0) {
        const dy = (sy - floor(sy) - site.y) / site.size
        const dx = (sx - floor(sx) - site.x) / site.size + dy * site.slant
        // Healed aspen branch bases leave a horizontal eye with tapered ends.
        const d2 = aspen
          ? (0.94 * abs(dx) + 1.24 * abs(dy + 0.57 * dx * dx)) ** 2
          : 1.44 * dx * dx + site.stretch * dy * dy
        if (d2 < 0.105) {
          const bend = 1 - smooth(d2 / 0.105)
          x -= dx * bend * site.size * 0.188
          y += dy * bend * site.size * 0.054
          const d = max(0, Math.sqrt(d2) * 7.6 + chip * 0.29 + grit * 0.17)
          core = 1 - smooth((d - 0.27) * 2.6)
          wound = 1 - smooth(abs(d - 0.53) * 6)
          rim = (1 - smooth(abs(d - 0.86) * 2.75)) * (0.91 + grain)
          rings = Math.sin(d * 30 + 1.9 * grit) * (1 - smooth(d * 0.74))
        }
      }
    }
    // Elongated anisotropic longitudinal plates & furrows (never isotropic cobblestone Voronoi).
    const fx = x + (plate ? 0.014 : 0.022) * grain + 0.006 * chip
    const edge = fissured ? cells(fx, y, period(plate ? 16 : 22), period(plate ? 5 : 3)) : 1
    const face = noise(fx, y, period(plate ? 14 : 24), period(plate ? 9 : 4))
    // Organic longitudinal bridging so fissures pinch, taper and fork instead of outlining polygons.
    const bridge = 0.56 + 0.56 * smooth((face + 0.36 * grain - 0.14) * 1.9)
    const groove = fissured ? (1 - smooth(edge * (plate ? 6.6 : 4.5) + 0.24 * chip)) * bridge : 0
    sample.x = x
    sample.y = y
    sample.edge = edge
    sample.face = face
    sample.groove = groove
    sample.drift = drift
    sample.grain = grain
    sample.chip = chip
    sample.grit = grit
    sample.wound = wound
    sample.core = core
    sample.rings = rings
    sample.collar = rim
    sample.scar = 0.41 * rim - 0.39 * wound - 0.32 * core
    sample.edgeWear = fissured
      ? (1 - smooth(abs(edge - (plate ? 0.13 : 0.18)) * 11)) * (1 - 0.58 * groove)
      : 0
    sample.relief =
      depth * (fissured ? 0.52 * (face - 0.5) + 0.26 * chip - 0.62 * groove : 0) + sample.scar
    if (!fissured) sculpt(sample, u, v)
    return sample
  }
}

export function paintBark(p, field, tint, { albedo, orm, height, n, emissive, emissiveCfg }) {
  p = barkSettings(p)
  const { noise, cells } = field
  const type = p.barkType
  const plate = type === 'plate'
  const sample = barkField(type, field, p.scars, p)
  const skin = gumSkin(type, p.species)
  const fineSkin =
    ['smooth', 'satin', 'lenticel', 'lace', 'spotted', 'scribbly'].includes(type) ||
    (type === 'paper' &&
      ['Silver Birch', 'Paper Birch', 'Mountain Birch', 'River Birch'].includes(p.species)) ||
    (type === 'scroll' && p.species === 'Himalayan Birch')
  const randomGrain = random(p.seed)
  const weather = p.weathering
  const juvenile = 1 - smooth(p.barkDevelopment ?? 1)
  const eMode = emissive && emissiveCfg ? emissiveCfg.mode : null
  const eThresh = emissiveCfg ? emissiveCfg.threshold : 0.55
  const eCov = emissiveCfg ? emissiveCfg.coverage : 0.3
  const eTint = emissiveCfg && emissiveCfg.tinted ? emissiveCfg.rgb : null
  // Physical moss/lichen is driven in world-space by bark-shader.js (worldNormal.y + cavity + basal height).
  // Keep 2D island evaluation only for spore emission and ultra-subtle dry pale mineral dust.
  const hasMineralDust = p.lichen > 0.45
  const needIsland = hasMineralDust || eMode === 'spores'
  const lichenSpread = hasMineralDust ? min(0.28, (p.lichen - 0.45) * 0.55) : 0
  const lichenCut = 0.78 - p.lichen * 0.22
  const mask = ['smooth', 'lenticel', 'satin', 'spotted', 'scribbly'].includes(type)
    ? 0.25
    : type === 'paper'
      ? 0.45
      : type === 'fine'
        ? 0.6
        : 1
  const t0 = tint[0],
    t1 = tint[1],
    t2 = tint[2]
  const ridges = p.ridges
  const baseRough = p.roughness
  const wearLiftScale = 0.045 + 0.055 * weather
  const rimValScale = 0.15 * (0.45 + 0.55 * weather)
  const juvMix = juvenile * (type === 'ringed' ? 0.42 : 0.92)
  // Channel multipliers keep the chosen bark tint editable across peel stages.
  const layers = [
    [0.61, 0.56, 0.77],
    [0.88, 0.53, 0.36],
    [1.09, 0.84, 0.49],
    [0.81, 1.04, 0.57],
    [0.43, 0.86, 0.69],
    [0.68, 0.81, 0.82],
  ]
  for (let j = 0, i = 0; j < n; j++)
    for (let k = 0; k < n; k++, i++) {
      const u = (k + 0.5) / n,
        v = (j + 0.5) / n
      const {
        x,
        y,
        face,
        edge,
        drift,
        grain,
        chip,
        grit,
        groove,
        relief,
        stain,
        fleck: underLayer,
        scar: socket,
        core,
        collar,
        rings,
        wound,
        edgeWear: patternRim,
      } = sample(u, v)
      const dust = randomGrain() - 0.5
      // Multi-octave domain-warped longitudinal fibers (100% seamless period-1).
      const fibre = noise(x + 0.004 * grain, y, 98, 18) - 0.5
      const thread = noise(x + 0.003 * fibre + 0.0018 * grit, y, 229, 39) - 0.5
      const microFibre = noise((x + 0.0022 * fibre + 0.0011 * thread) * 2, y * 2, 181, 29) - 0.5
      const grainFbm = 0.5 * fibre + 0.32 * thread + 0.18 * microFibre
      const flake = noise(x, y, 86, 93) - 0.5
      const pore = noise(x, y, 213, 237) - 0.5
      const streak = noise(x, y, 42, 7) - 0.5
      const mottling = noise(u, v, 7, 10) - 0.5
      let h,
        value,
        exposed = 0,
        cavity = 0,
        layerTint,
        ash = 0,
        chipRim = patternRim || 0
      if (stain === undefined && (type === 'furrowed' || plate)) {
        // Layered fibrous bark plates with bevelled chipped edges, subtle depth
        // stratification and continuous vertical wood fibers (no cobblestone outlines).
        const small = cells(x + 0.005 * flake + 0.004 * fibre, y, plate ? 34 : 52, plate ? 9 : 6)
        const fault = 1 - smooth((small + 0.032 * thread) * 8.4)
        const broken =
          fault * (1 - 0.52 * groove) * smooth(0.42 + 1.35 * grain + 0.8 * chip + 0.65 * flake)
        const cleft =
          (1 - smooth((edge + 0.032 * thread + 0.022 * pore) * 13.5)) *
          smooth(0.4 + 1.1 * grain + 0.65 * face)
        const splinter = 1 - smooth(abs(fibre + 0.18 * thread + 0.09 * microFibre + 0.05 * grit) * 14)
        const cross = noise(x, y + 0.016 * thread, plate ? 21 : 29, plate ? 124 : 152)
        const cut =
          smooth((cross + 0.19 * pore + 0.38 * chip - (plate ? 0.72 : 0.78)) * 6.5) * (1 - 0.55 * groove)
        const bevel = (1 - smooth(abs(small - 0.125) * 14)) * (1 - 0.5 * groove)
        // Subtle stratified plate tiers give exfoliating shingle/plate depth.
        const rawLayer = clamp(face * 0.82 + 0.24 * drift + 0.16 * chip) * (plate ? 3.6 : 2.8)
        const strata =
          (floor(rawLayer) + smooth((rawLayer - floor(rawLayer) - 0.72) * 3.5)) / (plate ? 3.6 : 2.8)
        const peeling = (0.52 + grain) * (0.45 + 0.68 * flake + 0.35 * thread)
        const chips = (bevel * 0.62 + cut * 0.38) * peeling
        const striation = 0.52 * grainFbm + 0.18 * streak + 0.09 * grit
        h =
          0.56 +
          relief * 0.92 +
          0.16 * (strata - 0.5) +
          striation -
          0.14 * cleft -
          0.26 * broken -
          0.115 * splinter -
          0.12 * cut +
          0.165 * chips
        cavity = clamp(0.44 * groove + 0.34 * cleft + 0.32 * broken + 0.2 * splinter + 0.14 * cut)
        exposed = clamp(0.38 * groove + 0.48 * cut + 0.3 * broken + 0.42 * streak - 0.22 * drift)
        ash = smooth(0.34 + 0.86 * drift + 0.58 * mottling + 0.93 * streak + 0.37 * flake) * (1 - cavity)
        chipRim = clamp(chipRim + 0.76 * bevel * (1 - cavity) + 0.54 * chips + 0.28 * cut * (1 - groove))
        value =
          1.01 +
          0.26 * (face - 0.5) +
          0.18 * (strata - 0.5) +
          0.19 * grain +
          0.18 * chip +
          striation +
          0.12 * flake +
          0.34 * chips
      } else if (skin) {
        // Pale new skin, grey older sheets and warm intermediate streaks.
        const warm = skin.warm * (1 - underLayer)
        const cool = skin.cool * smooth(underLayer)
        layerTint = [1 + warm - cool * 0.54, 1 - 0.4 * warm, 1 - warm + cool]
        h = 0.48 + relief - socket + 0.024 * grainFbm + 0.019 * streak + 0.017 * pore
        cavity = groove * 0.59
        exposed = 0.09 + 0.24 * groove
        value = 0.987 + stain + 0.11 * drift + 0.061 * grain + 0.052 * streak + 0.033 * chip
      } else if (stain !== undefined) {
        const roughness = fineSkin ? 0.24 : 1
        const fissure = smooth((groove - 0.34) * 2.5)
        const fibres = (0.42 * grainFbm + 0.11 * streak) * roughness
        h = 0.46 + relief - socket + fibres + 0.075 * pore - 0.15 * fissure
        cavity = clamp(0.54 * groove + 0.42 * fissure + 0.1 * roughness * flake)
        exposed = clamp(0.48 * groove + 0.72 * underLayer + 0.11 * grain)
        ash =
          clamp(0.21 + 0.29 * grain + 0.27 * drift - 0.51 * cavity) * (type === 'ironbark' ? 0.2 : 0.74)
        value =
          0.94 +
          stain +
          0.16 * grain +
          0.11 * drift +
          fibres +
          0.11 * flake +
          0.12 * chip +
          0.32 * relief
        if (type === 'smooth' && p.species === 'Quiver Tree')
          layerTint = [1.02, 0.88 + 0.21 * underLayer, 0.74 + 0.52 * underLayer]
        if (type === 'fibrous' && p.species === 'English Yew')
          layerTint = [1.08 - 0.24 * underLayer, 0.96 + 0.14 * underLayer, 0.91 + 0.24 * underLayer]
        if (type === 'paper' && p.species === 'River Birch')
          layerTint = [0.95 - 0.09 * underLayer, 1.18 - 0.38 * underLayer, 1.43 - 0.61 * underLayer]
        if (type === 'lace' || type === 'spotted')
          layerTint = [0.98 + 0.13 * underLayer, 1, 0.98 - 0.22 * underLayer]
        if (type === 'lace' && p.species === 'Kauri')
          layerTint = [0.975 + 0.041 * underLayer, 1, 0.982 + 0.041 * underLayer]
        if (type === 'lace' && p.species === 'American Sycamore')
          layerTint = [1, 0.96 + 0.071 * underLayer, 0.86 + 0.29 * underLayer]
        if (type === 'satin' && p.species === 'Tibetan Cherry')
          layerTint = [1, 0.92 + 0.75 * underLayer, 0.89 + 0.93 * underLayer]
        if (type === 'scroll' && ['Paperbark Maple', 'Andean Polylepis'].includes(p.species))
          layerTint = [0.94 + 0.092 * underLayer, 0.81 + 0.36 * underLayer, 0.78 + 0.48 * underLayer]
      } else if (type === 'paper') {
        // Dark horizontal lenticels and torn edges in overlapping pale sheets.
        const yy = v + 0.022 * drift + 0.008 * grain + 0.002 * grit
        const slit = smooth(
          (noise(u + 0.01 * chip, yy, 22, 173) + 0.1 * dust + 0.16 * flake - 0.735) * 7,
        )
        const peel = noise(x, yy, 9, 18) + 0.31 * chip + 0.21 * grit + 0.14 * pore
        const scar = smooth((peel - 0.71) * 11)
        const crease = noise(u, yy + 0.002 * pore, 7, 89)
        const strip = smooth((crease + chip * 0.24 - 0.72) * 12)
        const curl = (1 - smooth(abs(crease - 0.77) * 19)) * smooth(0.47 + grain + chip)
        const lip = 1 - smooth(abs(peel - 0.69) * 22)
        h =
          0.48 +
          0.14 * grain -
          0.31 * slit -
          0.4 * scar +
          0.2 * lip +
          0.075 * grainFbm +
          0.18 * curl -
          0.11 * strip
        cavity = clamp(0.88 * scar + 0.63 * slit + 0.24 * strip)
        exposed = 0.52 * scar + 0.24 * slit + 0.18 * strip
        chipRim = clamp(lip * 0.85 + curl * 0.65)
        value = 1.01 + 0.26 * drift + 0.13 * chip + 0.18 * lip - 0.19 * scar + 0.19 * curl
      } else if (type === 'rainbow') {
        const age =
          0.64 * noise(x, y, 14, 3) +
          0.36 * noise(x, y, 41, 5) +
          0.18 * streak +
          0.09 * fibre +
          0.062 * flake
        const layer = clamp(1.2 * age - 0.1) * 5.999
        layerTint = layers[floor(layer)]
        const edge = 1 - smooth(abs(layer - Math.round(layer)) * 5.5)
        h = 0.57 - 0.035 * floor(layer) + 0.13 * edge + 0.13 * grainFbm
        cavity = 0.21 * edge
        exposed = (0.24 * layer) / 6
        chipRim = 0.5 * edge
        value = 0.94 + 0.16 * drift + 0.14 * grain + 0.19 * streak + 0.18 * edge
      } else if (type === 'mottled') {
        const patch = 0.61 * noise(x, y, 7, 5) + 0.29 * grain + 0.097 * chip + 0.037 * grit + 0.02 * pore
        const layer = patch * 8
        const rim = 1 - smooth(abs(layer - Math.round(layer)) * 7)
        h = 0.41 + 0.062 * floor(layer) - 0.11 * rim + 0.08 * grainFbm
        exposed = 0.81 * smooth(1.5 - layer * 0.52)
        ash = 0.49 * smooth(layer - 1.8)
        chipRim = 0.55 * rim
        value = 0.61 + 0.15 * floor(layer) + 0.12 * rim + 0.1 * drift + 0.12 * flake
        cavity = 0.23 * rim
      } else if (type === 'ringed') {
        const ring =
          v * 13 +
          0.23 * Math.sin(v * 12 * Math.PI) +
          0.11 * Math.sin(v * 4 * Math.PI) +
          0.26 * drift +
          0.13 * grain +
          0.075 * chip +
          0.035 * grit
        const seam = ring - floor(ring)
        const scar = 1 - smooth(seam * 4.7)
        const tear = smooth((fibre + thread * 0.35 + 0.24 * chip - 0.27) * 8)
        h = 0.32 + 0.29 * seam - 0.39 * scar + 0.24 * grainFbm - 0.14 * tear
        cavity = clamp(0.7 * scar + 0.26 * tear)
        exposed = 0.39 * tear + 0.28 * scar
        chipRim = clamp(1 - smooth(abs(seam - 0.24) * 10))
        value = 0.79 + 0.36 * seam + 0.31 * grain + 0.18 * thread + 0.26 * fibre + 0.24 * flake
      } else {
        const line = (1 - smooth(abs(fibre + 0.05 * thread) * 14)) * smooth(2 * chip + 0.57)
        const scar = smooth((noise(x, y, 14, 92) + 0.12 * grit - 0.77) * 7)
        h = 0.44 + 0.16 * grain + 0.19 * streak + 0.21 * grainFbm - 0.18 * line - 0.15 * scar
        cavity = clamp(0.37 * line + 0.25 * scar)
        ash = 0.31 + 0.43 * drift
        value = 0.97 + 0.36 * drift + 0.2 * chip + 0.19 * grain + 0.18 * streak + 0.12 * flake
      }
      if (stain !== undefined || (type !== 'furrowed' && !plate)) h += socket
      // Short chips follow the grain. Pores and fibrous micro-splinters break through dried scales.
      const fleck = noise(x * 2, y * 2, 223, 177) - 0.5
      const fine = 0.38 * fleck + 0.36 * microFibre + 0.26 * dust
      const pit = smooth((pore + 0.63 * fine + 0.22 * grit - 0.33) * 10)
      const crack =
        (1 - smooth(abs(thread + 0.48 * microFibre + 0.12 * dust) * 11)) *
        smooth((grain + fibre + 0.34) * 2.1)
      const worn = smooth(0.48 + 0.74 * mottling + 1.1 * chip + 0.97 * streak + 0.61 * fine)
      const scuff = smooth((flake + 0.6 * pore + 0.62 * grit + fine * 0.62 - 0.31) * 10) * worn
      const splinters =
        0.38 * microFibre + 0.26 * fleck + 0.16 * dust - 0.31 * crack - 0.39 * pit + 0.3 * scuff
      const weathered = mask * (0.48 + 0.54 * worn) * (1 - 0.55 * cavity)
      const rimHighlight =
        clamp(chipRim * (0.55 + 0.45 * worn) + 0.32 * scuff) * (1 - 0.75 * cavity) * mask
      h += (0.28 * splinters + 0.12 * scuff) * weathered + 0.065 * rimHighlight + 0.09 * rings
      value +=
        (splinters + 0.13 * scuff) * weathered +
        rimHighlight * rimValScale +
        0.13 * rings +
        0.17 * collar -
        0.21 * core
      cavity = clamp(cavity + 0.44 * wound + 0.36 * core + 0.19 * pit * mask + 0.18 * crack * mask)
      exposed = clamp(exposed + 0.24 * scuff + 0.46 * core + 0.19 * collar + 0.22 * rimHighlight)
      if (juvenile) {
        // Fine longitudinal fibres and small horizontal lenticels beneath
        // the outer plates. Fade colour, relief and occlusion together.
        const lenticel = smooth((noise(u, v, 24, 180) + 0.08 * grit - 0.73) * 8)
        const skinH = 0.46 + 0.11 * grain + 0.07 * streak + 0.045 * microFibre + 0.057 * lenticel
        h += (skinH - h) * juvMix
        value += (0.88 + 0.23 * drift + 0.26 * grain + 0.24 * lenticel - value) * juvMix
        cavity *= 1 - juvMix
        exposed *= 1 - juvMix
        ash *= 1 - juvMix
      }
      // Keep 2D albedo free of spray-painted green moss; physical world-normal moss
      // is applied in bark-shader.js. Only faint dry mineral-crust speckles here when lichen is high.
      let island = 0,
        colony = 0,
        margin = 0,
        chalk = 0
      if (needIsland) {
        island = 0.61 * noise(u, v, 11, 13) + 0.24 * noise(u, v, 34, 39) + 0.15 * (flake + 0.5)
        if (hasMineralDust) {
          const border = island + 0.14 * grit + 0.11 * fine + 0.05 * pore - lichenCut
          const spread = lichenSpread * (1 - 0.82 * cavity)
          colony = smooth(border * 24) * spread
          margin = (1 - smooth(abs(border - 0.022) * 26)) * spread
          chalk = clamp(0.45 + 0.65 * flake + 0.35 * pore + 0.4 * mottling + 0.45 * fine)
        }
      }
      const texture = 0.115 * grit + 0.16 * pore + 0.09 * dust + 0.09 * flake + 0.08 * microFibre
      const faded =
        weather * smooth(0.56 + 1.4 * drift + 0.85 * mottling + 0.66 * thread - 0.61 * cavity)
      // Deep fissure core & organic dampness pockets (drier raised plates, damper crevices).
      const deepCavity = smooth((cavity - 0.36) * 2.1)
      const dampField = smooth((0.52 * (drift + 0.5) - 0.48 * mottling + 0.32 * cavity - 0.35) * 2.3)
      const damp = clamp(dampField * (0.28 + 0.72 * cavity))
      // Natural dark umber crevice falloff (never solid black outlines on pale bark;
      // true physical shadow comes from ORM.r AO + POM barkShadow).
      const cavityShade = 1 - cavity * 0.34 - deepCavity * 0.22
      const tone =
        (value + texture + 0.21 * ash + 0.17 * faded + 0.09 * rimHighlight) *
        cavityShade *
        (1 - 0.12 * damp)
      const warmth = 0.19 * exposed - 0.115 * ash - 0.21 * faded - 0.06 * deepCavity
      const index = i * 4
      const lt0 = layerTint ? layerTint[0] : 1
      const lt1 = layerTint ? layerTint[1] : 1
      const lt2 = layerTint ? layerTint[2] : 1
      const b0 = t0 * (1 + warmth) * (1 - deepCavity * 0.05) * lt0
      const b1 = t1 * (1 - deepCavity * 0.08) * lt1
      const b2 = t2 * (1 - warmth) * (1 - deepCavity * 0.03) * lt2
      const wl = rimHighlight * wearLiftScale
      if (colony > 0 || margin > 0) {
        const colW = 0.42 * colony
        const invCol = 1 - colW
        const mW = margin * 0.38
        const dustTone = 0.56 + 0.28 * chalk + 0.5 * texture
        const c0 = (tone * b0 + wl * 1.05) * invCol + colW * (dustTone * 0.96)
        const c1 = (tone * b1 + wl) * invCol + colW * dustTone
        const c2 = (tone * b2 + wl * 0.92) * invCol + colW * (dustTone * 0.9)
        const cr = 0.68 + 0.1 * fine
        albedo[index] = 255 * (c0 + (cr - c0) * mW)
        albedo[index + 1] = 255 * (c1 + (cr - c1) * mW)
        albedo[index + 2] = 255 * (c2 + (cr * 0.94 - c2) * mW)
      } else {
        albedo[index] = 255 * (tone * b0 + wl * 1.05)
        albedo[index + 1] = 255 * (tone * b1 + wl)
        albedo[index + 2] = 255 * (tone * b2 + wl * 0.92)
      }
      albedo[index + 3] = 255
      const elevation = h + 0.14 * texture + 0.084 * margin + 0.138 * colony - 0.09 * deepCavity
      height[i] = elevation * ridges
      // Micro-AO baked into ORM.r; bakeCavities in maps.js reinforces macro/medium crevices.
      orm[index] =
        255 * clamp(0.99 - 0.35 * cavity - 0.27 * deepCavity - 0.07 * crack * mask + 0.04 * grit)
      // Drier raised plates & worn rims vs damper crevices, exposed inner resin & mossy pockets.
      orm[index + 1] =
        255 *
        max(
          0.18,
          min(
            0.98,
            baseRough +
              0.09 * cavity -
              0.21 * damp -
              0.17 * exposed +
              0.12 * ash +
              0.085 * rimHighlight +
              0.065 * faded +
              0.75 * texture +
              0.11 * fine -
              0.1 * colony,
          ),
        )
      // The fourth byte is free in the packed occlusion/roughness/metallic map (used for POM).
      orm[index + 3] = 255 * clamp(0.18 + 0.68 * elevation)
      if (eMode) {
        let em = 0
        // Low-frequency seamless longitudinal ribbon suppresses uniform wallpaper tiling.
        const longBand = 0.65 * noise(u, v, 3, 2) + 0.35 * (drift + 0.5)
        const longGate = smooth((longBand - (0.28 + 0.28 * (1 - eCov))) * 4.4)
        if (longGate > 0.002) {
          if (eMode === 'fissures') {
            // Razor-narrow, deepest valley cores only (tight pow 3.2 curve).
            const deepVal = clamp(
              (deepCavity * 0.74 + groove * groove * 0.42 - 0.08 - eThresh * 0.42) * 2.4,
            )
            em = deepVal > 0.001 ? Math.pow(deepVal, 3.2) * longGate : 0
          } else if (eMode === 'veins') {
            // Fine sinuous capillary filaments along the sharpest hairline cracks & deep furrows.
            const seam = max(deepCavity * 0.92, crack * 0.95, groove * groove * 0.85)
            const rawVein = clamp((seam + 0.08 * (mottling + 0.5) - eThresh * 0.42) * 2.55)
            em = rawVein > 0.001 ? Math.pow(rawVein, 3.2) * longGate : 0
          } else if (eMode === 'spores') {
            const speckDot = smooth((island + 0.38 * pore + 0.25 * fleck - (0.7 + 0.24 * eThresh)) * 14)
            const sp = clamp(max(colony * 0.85, speckDot))
            em = sp > 0.001 ? sp * sp * longGate : 0
          } else if (eMode === 'tips' || eMode === 'rim') {
            const rimRaw = clamp((rimHighlight * 0.96 + 0.15 * exposed - eThresh * 0.56) * 2.55)
            em = rimRaw > 0.001 ? Math.pow(rimRaw, 2.6) * longGate : 0
          } else if (eMode === 'full') {
            const deepVal = clamp((deepCavity * 0.78 + groove * groove * 0.36 - eThresh * 0.36) * 2.15)
            const veinCap = clamp((crack - eThresh * 0.46) * 2.45)
            const core = max(
              deepVal > 0 ? Math.pow(deepVal, 2.8) : 0,
              veinCap > 0 ? veinCap * veinCap * 0.65 : 0,
            )
            em = clamp(core * longGate)
          }
        }
        if (eTint) {
          const hot = em * em * 0.38
          emissive[index] = 255 * clamp(em * eTint[0] + hot)
          emissive[index + 1] = 255 * clamp(em * eTint[1] + hot)
          emissive[index + 2] = 255 * clamp(em * eTint[2] + hot)
        } else {
          const vByte = 255 * clamp(em)
          emissive[index] = vByte
          emissive[index + 1] = vByte
          emissive[index + 2] = vByte
        }
        emissive[index + 3] = 255
      }
    }
}
