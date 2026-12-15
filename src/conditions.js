import { Vector3 } from 'three'
import { toppleLeaves } from './leaf-transforms.js'
const { max, min, sin, cos } = Math
const clamp = (x) => min(1, max(0, x))

// Modify the evaluated specimen only. The saved recipe always contains the
// unconditioned growth settings so switching back restores the original tree.
export function conditionShape(p) {
  switch (p.habit) {
    case 'winter':
      p.density = 0
      break
    case 'dead':
      p.density = 0
      p.forks = Math.max(3, p.forks - 3)
      p.bend *= 1.29
      p.twist *= 1.33
      break
    case 'charred':
      p.density = 0
      p.forks = 3
      p.radius *= 0.91
      break
    case 'lightning':
      p.density *= 0.55
      p.lean -= 0.065
      break
    case 'storm':
      p.lean += 0.19
      p.droop += 0.21
      p.density *= 0.62
      break
    case 'snow':
      p.droop += 0.13
      break
    case 'moss':
      p.flare *= 1.17
      break
    case 'pollarded':
      p.start = 0.58
      p.branches = Math.max(5, Math.round(p.branches * 0.48))
      break
    case 'pruned':
      p.start = Math.max(0.43, p.start)
      p.spread *= 0.8
      p.irregularity *= 0.19
      p.twist *= 0.75
      p.density *= 1.21
      break
    case 'uprooted':
      p.density *= 0.59
      p.flare *= 1.4
      break
    case 'gnarled':
      p.radius *= 1.32
      p.bend = Math.max(p.bend * 1.5, 1.15)
      p.twist = Math.max(p.twist * 1.55, 1.25)
      p.flare = Math.max(p.flare * 1.6, 1.35)
      p.surfaceRoots = Math.max(p.surfaceRoots ?? 0, 1.2)
      p.irregularity = Math.max(p.irregularity, 1.25)
      p.spiral = Math.abs(p.spiral ?? 0) > 0.2 ? p.spiral : 0.95
      p.gnarl = Math.max(p.gnarl ?? 0, 1.15)
      p.burls = Math.max(p.burls ?? 0, 1.0)
      p.claw = Math.abs(p.claw ?? 0) > 0.2 ? p.claw : 0.65
      p.hollow = Math.max(p.hollow ?? 0, 0.48)
      p.snags = Math.max(p.snags ?? 0, 0.28)
      p.rootArch = Math.max(p.rootArch ?? 0, 0.85)
      p.density *= 0.76
      break
    case 'cliff':
      p.lean = Math.abs(p.lean) > 0.35 ? p.lean : 0.62
      p.bend = Math.max(p.bend * 1.45, 1.2)
      p.twist = Math.max(p.twist * 1.4, 1.15)
      p.lift *= 0.52
      p.spiral = Math.abs(p.spiral ?? 0) > 0.2 ? p.spiral : 0.85
      p.gnarl = Math.max(p.gnarl ?? 0, 0.95)
      p.snags = Math.max(p.snags ?? 0, 0.36)
      p.canopyWarp = Math.min(p.canopyWarp ?? 0, -0.68)
      p.asymmetryBias = Math.max(p.asymmetryBias ?? 0, 0.82)
      p.surfaceRoots = Math.max(p.surfaceRoots ?? 0, 1.35)
      p.rootArch = Math.max(p.rootArch ?? 0, 0.9)
      break
    case 'blighted':
      p.bend = Math.max(p.bend * 1.5, 1.25)
      p.twist = Math.max(p.twist * 1.65, 1.4)
      p.irregularity = Math.max(p.irregularity, 1.35)
      p.gnarl = Math.max(p.gnarl ?? 0, 1.4)
      p.burls = Math.max(p.burls ?? 0, 1.15)
      p.claw = Math.abs(p.claw ?? 0) > 0.2 ? p.claw : 1.05
      p.hollow = Math.max(p.hollow ?? 0, 0.72)
      p.splitTrunk = Math.max(p.splitTrunk ?? 0, 0.5)
      p.snags = Math.max(p.snags ?? 0, 0.45)
      p.thorns = Math.max(p.thorns ?? 0, 0.55)
      p.tendrils = Math.max(p.tendrils ?? 0, 0.55)
      p.rootArch = Math.max(p.rootArch ?? 0, 1.15)
      p.density *= 0.48
      break
    case 'spectral':
      p.bend = Math.max(p.bend * 1.4, 1.1)
      p.twist = Math.max(p.twist * 1.5, 1.25)
      p.droop = Math.max(p.droop, 1.25)
      p.spiral = Math.abs(p.spiral ?? 0) > 0.2 ? p.spiral : -1.3
      p.gnarl = Math.max(p.gnarl ?? 0, 0.85)
      p.claw = Math.abs(p.claw ?? 0) > 0.2 ? p.claw : -0.95
      p.splitTrunk = Math.max(p.splitTrunk ?? 0, 0.58)
      p.hollow = Math.max(p.hollow ?? 0, 0.45)
      p.tendrils = Math.max(p.tendrils ?? 0, 0.78)
      p.rootArch = Math.max(p.rootArch ?? 0, 1.25)
      p.density *= 0.72
      break
  }
}

// Decide where a fracture cuts a scaffold before growing its dependent shoots.
// A lightning scar follows the front of the trunk. Storm damage favours one side.
export function fracture(habit, u, angle, rank) {
  switch (habit) {
    case 'dead':
      return rank < 0.51
    case 'charred':
      return rank < 0.75
    case 'lightning':
      return u > 0.74 || sin(angle) > 0.51
    case 'storm':
      return cos(angle) > 0.22 || u > 0.91
    default:
      return false
  }
}

export function conditionMaterial(p) {
  if (p.habit === 'dead')
    return { ...p, bark: '#897b66', weathering: 0.97, scars: 1, lichen: 0.66, roughness: 0.95 }
  if (p.habit === 'charred')
    return {
      ...p,
      bark: '#342e2b',
      weathering: 0.09,
      lichen: 0,
      scars: 0.81,
      ridges: 1.88,
      barkType: 'plate',
      roughness: 0.97,
    }
  if (p.habit === 'moss') return { ...p, lichen: 1, weathering: 1, roughness: 0.91 }
  if (p.habit === 'snow')
    return { ...p, leaf: '#e7edf3', tips: '#f7fcff', bark: '#c9c9c2', roughness: 0.93 }
  if (p.habit === 'gnarled')
    return {
      ...p,
      weathering: Math.max(p.weathering ?? 0.4, 0.78),
      scars: Math.max(p.scars ?? 0.4, 0.82),
      ridges: Math.max(p.ridges ?? 1, 1.65),
    }
  if (p.habit === 'blighted')
    return {
      ...p,
      bark: '#2c2529',
      youngBark: '#5b4b52',
      leaf: '#4d141c',
      tips: '#b9222f',
      weathering: 0.75,
      scars: 0.95,
      lichen: 0.12,
      ridges: 1.85,
      roughness: 0.94,
    }
  if (p.habit === 'spectral')
    return {
      ...p,
      bark: '#485260',
      youngBark: '#8ca1b6',
      leaf: '#365468',
      tips: '#a9dce8',
      weathering: 0.55,
      lichen: 0.45,
      ridges: 1.45,
      roughness: 0.72,
    }
  return p
}

// Bake deposition into positions and vertex colours. Upward-facing surfaces
// receive snow, while sheltered, low branches retain the most moss.
export function deposit(p, g, foliage) {
  if (
    p.habit !== 'snow' &&
    p.habit !== 'blighted' &&
    p.habit !== 'spectral' &&
    (foliage || p.habit !== 'moss')
  )
    return
  const { position: pos, color, normal } = g.attributes
  const h = p.height
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / h,
      y = pos.getY(i) / h,
      z = pos.getZ(i) / h
    const grain = sin(67 * x + 19 * z + sin(47 * y)) * cos(36 * z + 8 * y) + 0.38 * sin(145 * z + 39 * x)
    const ny = normal.getY(i)
    if (p.habit === 'blighted' || p.habit === 'spectral') {
      const spectral = p.habit === 'spectral'
      const vein = clamp(0.45 + 0.55 * sin(26 * y + 18 * x - 14 * z + 2.4 * grain))
      const mask = spectral
        ? clamp((0.35 + 0.55 * y + 0.35 * grain) * vein)
        : clamp((0.68 - 0.55 * y + 0.38 * grain) * vein)
      if (spectral) {
        color.setXYZ(
          i,
          color.getX(i) * (0.68 + 0.25 * mask) + mask * 0.24,
          color.getY(i) * (0.86 + 0.25 * mask) + mask * 0.44,
          color.getZ(i) * (1.08 + 0.25 * mask) + mask * 0.62,
        )
      } else if (!foliage) {
        // Darkened crimson-ashen corruption creeping up bark fissures.
        color.setXYZ(
          i,
          color.getX(i) * (0.55 + 0.35 * mask) + mask * 0.22,
          color.getY(i) * (0.42 - 0.18 * mask),
          color.getZ(i) * (0.46 - 0.15 * mask),
        )
      }
      continue
    }
    const frost = p.habit === 'snow'
    const mask = frost
      ? clamp((ny + (foliage ? 0.09 : -0.24) + 0.26 * grain) * 2.6)
      : clamp(0.68 - y * 1.23 + 0.57 * ny + 0.72 * grain + 0.24 * normal.getZ(i))
    const thickness = mask * (frost ? 0.0031 : 0.0018) * h
    if (y > 0.002)
      pos.setXYZ(
        i,
        pos.getX(i) + thickness * normal.getX(i),
        pos.getY(i) + thickness * max(0, ny),
        pos.getZ(i) + thickness * normal.getZ(i),
      )
    const fade = 1 - mask
    const light = clamp(0.84 + grain * 0.13 + 0.22 * y)
    if (frost) {
      const tint = mask * light * (foliage ? 0.94 : 1.31)
      color.setXYZ(
        i,
        fade * color.getX(i) * (foliage ? 0.095 : 0.28) + tint,
        fade * color.getY(i) * 0.21 + tint,
        fade * color.getZ(i) * (foliage ? 0.06 : 0.145) + tint * 1.07,
      )
    } else
      color.setXYZ(
        i,
        fade * color.getX(i) + mask * 0.51,
        fade * color.getY(i) + mask * light * 1.55,
        fade * color.getZ(i) + mask * 0.29,
      )
  }
  g.computeBoundingSphere()
}

export function topple(p, wood, foliage) {
  // Rotate the whole skeleton with its root plate. Compress branches that are
  // in contact with the soil instead of leaving most of the crown below it.
  const angle = -1.32,
    c = cos(angle),
    s = sin(angle),
    height = p.height
  const lift = Math.max(0.075 * height, 1.35 * p.radius)
  const point = new Vector3()
  const place = (x, y, z) => {
    const ground = x * s + y * c + lift
    return point.set(
      x * c - y * s,
      ground < 0.015 * height ? 0.015 * height * Math.exp(ground / (0.015 * height) - 1) : ground,
      z,
    )
  }
  for (const g of [wood, foliage]) {
    if (g.leafFrames) toppleLeaves(g.leafFrames, place, angle)
    for (const site of g.userData.epiphytes ?? []) site.root = place(...site.root).toArray()
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, ...place(position.getX(i), position.getY(i), position.getZ(i)))
      const x = normal.getX(i),
        y = normal.getY(i)
      normal.setXY(i, x * c - y * s, x * s + y * c)
    }
    for (const key of ['barkFocus', 'forkFocus', 'leafFocus', 'organFocus']) {
      const focus = g.userData[key]
      if (!focus) continue
      focus.splice(0, 3, ...place(...focus))
      if (focus.length === 7) {
        const [x, y] = focus.slice(4)
        focus[4] = x * c - y * s
        focus[5] = x * s + y * c
      }
    }
    g.computeBoundingSphere()
  }
}
