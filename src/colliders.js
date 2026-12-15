import { Box3, Vector3 } from 'three'
import { assetKind, plantKind } from './catalog.js'

const SOLID_PARTS = new Set(['trunk', 'branch', 'rock', 'stem'])

// Sample the original growth rings, including bend and taper. The last vertex
// repeats the seam and must not bias the estimated centre or radius.
function ring(position, offset, sides) {
  const centre = new Vector3()
  const point = new Vector3()
  for (let j = 0; j < sides; j++) centre.add(point.fromBufferAttribute(position, offset + j))
  centre.divideScalar(sides)
  let radius = 0
  for (let j = 0; j < sides; j++)
    radius += centre.distanceTo(point.fromBufferAttribute(position, offset + j))
  return { centre, radius: radius / sides }
}

function extractTreeWoodCapsules(tree, includeBranches) {
  const geometry = tree.children[0]?.geometry
  const grids = geometry?.lodGrids
  if (!grids?.length) throw Error('Collision requires the original tree before LOD reduction')
  const position = geometry.getAttribute('position')
  const capsules = []
  const limbs = []
  const height = Math.max(1e-4, tree.bounds.max.y)
  let offset = 0
  for (let i = 0; i < grids.length; i += 3) {
    const rows = grids[i],
      sides = grids[i + 1],
      level = grids[i + 2]
    const start = offset
    offset += (rows + 1) * (sides + 1)
    if (level > 1 || (level && !includeBranches)) continue
    const sample = (t) => ring(position, start + Math.round(t * rows) * (sides + 1), sides)
    // Skip flared branch collars, fine tips and surface roots.
    const fractions = level ? [0.17, 0.46, 0.78] : [0, 0.12, 0.28, 0.46, 0.64, 0.8, 0.94]
    const rings = fractions.map(sample)
    if (level && Math.max(...rings.map((r) => r.centre.y)) < height * 0.14) continue
    const segments = []
    let score = 0
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1],
        b = rings[j]
      const radius = (a.radius + b.radius) / 2
      const length = a.centre.distanceTo(b.centre)
      if (length < 1e-5 || radius < 1e-5) continue
      if (!level && j === 1) a.centre.lerp(b.centre, Math.min(0.8, radius / length))
      segments.push({
        part: level ? 'branch' : 'trunk',
        start: a.centre.toArray(),
        end: b.centre.toArray(),
        radius,
      })
      score += length * radius * radius
    }
    if (!level) capsules.push(...segments)
    else if (segments.length && segments[0].radius >= height * 0.002) limbs.push({ score, segments })
  }
  limbs.sort((a, b) => b.score - a.score)
  for (const limb of limbs.slice(0, 8)) capsules.push(...limb.segments)
  return capsules
}

function sampleMeshStats(mesh, maxSamples = 1800) {
  const pos = mesh?.geometry?.getAttribute?.('position')
  if (!pos || !pos.count) return null
  const stride = Math.max(1, Math.floor(pos.count / maxSamples))
  const box = new Box3()
  const p = new Vector3()
  let count = 0
  let cx = 0,
    cy = 0,
    cz = 0
  for (let i = 0; i < pos.count; i += stride) {
    p.fromBufferAttribute(pos, i)
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue
    box.expandByPoint(p)
    cx += p.x
    cy += p.y
    cz += p.z
    count++
  }
  if (!count || box.isEmpty()) return null
  const mean = new Vector3(cx / count, cy / count, cz / count)
  let rSum = 0
  let rMax = 0
  for (let i = 0; i < pos.count; i += stride) {
    p.fromBufferAttribute(pos, i)
    if (!Number.isFinite(p.x)) continue
    const r = Math.hypot(p.x - mean.x, p.z - mean.z)
    rSum += r
    if (r > rMax) rMax = r
  }
  return {
    box,
    mean,
    avgRadial: rSum / count,
    maxRadial: rMax,
  }
}

function makeBoxCapsule(box, part, solid, shrink = 0.84) {
  const size = box.getSize(new Vector3())
  const centre = box.getCenter(new Vector3())
  if (size.x < 1e-4 && size.y < 1e-4 && size.z < 1e-4) return null
  // Align capsule along the dominant axis so fallen logs get horizontal capsules
  // while upright bushes/crowns get vertical capsules.
  if (size.x >= size.y * 1.45 && size.x >= size.z * 1.2) {
    const radius = Math.max(0.03, Math.max(size.y, size.z) * 0.5 * shrink)
    const half = Math.max(0, size.x * 0.5 * shrink - radius)
    return {
      part,
      solid,
      start: [centre.x - half, centre.y, centre.z],
      end: [centre.x + half, centre.y, centre.z],
      radius,
    }
  }
  if (size.z >= size.y * 1.45 && size.z > size.x * 1.2) {
    const radius = Math.max(0.03, Math.max(size.y, size.x) * 0.5 * shrink)
    const half = Math.max(0, size.z * 0.5 * shrink - radius)
    return {
      part,
      solid,
      start: [centre.x, centre.y, centre.z - half],
      end: [centre.x, centre.y, centre.z + half],
      radius,
    }
  }
  const radius = Math.max(0.03, Math.max(size.x, size.z) * 0.5 * shrink)
  const minY = box.min.y + Math.min(radius, size.y * 0.45)
  const maxY = box.max.y - Math.min(radius, size.y * 0.45)
  const y0 = Math.min(minY, maxY)
  const y1 = Math.max(minY, maxY)
  return {
    part,
    solid,
    start: [centre.x, y0, centre.z],
    end: [centre.x, y1, centre.z],
    radius,
  }
}

function buildFoliageProxies(tree, kind) {
  const capsules = []
  const wood = tree.children[0]
  const foliage = tree.children[1]
  const foliageStats = sampleMeshStats(foliage)
  const woodStats = sampleMeshStats(wood)

  if (kind === 'tree') {
    if (!foliageStats) return capsules
    const { box, mean, avgRadial } = foliageStats
    const size = box.getSize(new Vector3())
    // Main crown soft-foliage proxy capsule
    const radius = Math.max(0.18, Math.min(Math.max(size.x, size.z) * 0.46, avgRadial * 1.28))
    const halfY = Math.max(0, size.y * 0.5 - radius * 0.72)
    const midY = (box.min.y + box.max.y) * 0.5
    capsules.push({
      part: 'foliage',
      solid: false,
      start: [mean.x, Math.max(box.min.y + 0.05, midY - halfY), mean.z],
      end: [mean.x, Math.min(box.max.y, midY + halfY), mean.z],
      radius,
    })
    // If weeping tendrils or low boughs reach character height (< 2.5m), add a lower brush skirt volume.
    if (box.min.y < 2.2 && size.y > 2.8) {
      const pos = foliage.geometry.getAttribute('position')
      const lowBox = new Box3()
      const p = new Vector3()
      const stride = Math.max(1, Math.floor(pos.count / 1600))
      let lowCount = 0
      for (let i = 0; i < pos.count; i += stride) {
        p.fromBufferAttribute(pos, i)
        if (p.y <= 2.6 && Number.isFinite(p.x)) {
          lowBox.expandByPoint(p)
          lowCount++
        }
      }
      if (lowCount >= 12) {
        const lowCap = makeBoxCapsule(lowBox, 'foliage', false, 0.88)
        if (lowCap) capsules.push(lowCap)
      }
    }
    return capsules
  }

  if (kind === 'shrub') {
    const combined = new Box3()
    if (woodStats) combined.union(woodStats.box)
    if (foliageStats) combined.union(foliageStats.box)
    if (combined.isEmpty() && tree.bounds && !tree.bounds.isEmpty()) combined.copy(tree.bounds)
    if (combined.isEmpty()) return capsules

    const size = combined.getSize(new Vector3())
    const centre = combined.getCenter(new Vector3())
    const horizSpan = Math.max(size.x, size.z)
    // Primary bush soft-foliage volume
    const radius = Math.max(
      0.12,
      Math.min(horizSpan * 0.48, (foliageStats?.avgRadial ?? horizSpan * 0.35) * 1.38),
    )
    const y0 = combined.min.y + Math.min(radius * 0.72, size.y * 0.42)
    const y1 = Math.max(y0, combined.max.y - Math.min(radius * 0.72, size.y * 0.42))
    capsules.push({
      part: 'bush',
      solid: false,
      start: [centre.x, y0, centre.z],
      end: [centre.x, y1, centre.z],
      radius,
    })
    // Wide spreading bushes get flanking lobe proxies so grazing the perimeter feels accurate.
    if (horizSpan > Math.max(1.1, size.y * 1.25)) {
      const majorX = size.x >= size.z
      const lobeRadius = Math.max(0.14, Math.min(size.y * 0.46, (majorX ? size.z : size.x) * 0.42))
      const offset = Math.max(lobeRadius * 0.6, horizSpan * 0.5 - lobeRadius * 0.92)
      const lobeY = combined.min.y + Math.min(size.y * 0.48, lobeRadius)
      for (const sign of [-1, 1]) {
        const lx = centre.x + (majorX ? sign * offset : 0)
        const lz = centre.z + (majorX ? 0 : sign * offset)
        capsules.push({
          part: 'bush',
          solid: false,
          start: [lx, lobeY, lz],
          end: [lx, Math.max(lobeY, combined.max.y - lobeRadius * 0.75), lz],
          radius: lobeRadius,
        })
      }
    }
    // Optional thin woody core collider if the shrub has a substantial central trunk/cane bundle
    if (woodStats) {
      const wSize = woodStats.box.getSize(new Vector3())
      const coreR = Math.min(wSize.x, wSize.z) * 0.16
      if (coreR >= 0.08 && wSize.y >= 0.55) {
        capsules.unshift({
          part: 'trunk',
          solid: true,
          start: [woodStats.mean.x, woodStats.box.min.y + coreR, woodStats.mean.z],
          end: [woodStats.mean.x, woodStats.box.min.y + Math.min(wSize.y * 0.65, 1.4), woodStats.mean.z],
          radius: Math.min(coreR, 0.28),
        })
      }
    }
    return capsules
  }

  // Nature, rocks, fungi, bamboo, debris, ferns, grasses, flowers
  const box = new Box3()
  if (woodStats) box.union(woodStats.box)
  if (foliageStats) box.union(foliageStats.box)
  if (box.isEmpty() && tree.bounds && !tree.bounds.isEmpty()) box.copy(tree.bounds)
  if (box.isEmpty()) return capsules

  if (kind === 'rock' || kind === 'debris') {
    const cap = makeBoxCapsule(box, kind === 'rock' ? 'rock' : 'trunk', true, 0.86)
    if (cap) capsules.push(cap)
    return capsules
  }

  if (kind === 'bamboo') {
    const size = box.getSize(new Vector3())
    const centre = box.getCenter(new Vector3())
    const coreR = Math.max(0.08, Math.min(0.45, Math.min(size.x, size.z) * 0.24))
    capsules.push({
      part: 'trunk',
      solid: true,
      start: [centre.x, box.min.y + coreR, centre.z],
      end: [centre.x, Math.max(box.min.y + coreR, box.max.y * 0.78), centre.z],
      radius: coreR,
    })
    if (foliageStats) {
      const canopy = makeBoxCapsule(foliageStats.box, 'foliage', false, 0.86)
      if (canopy) capsules.push(canopy)
    }
    return capsules
  }

  // Fungi, mold, moss, grasses, flowers, ferns, herbs, climbers, etc.
  const part = kind === 'fungus' || kind === 'moss' ? 'fungus' : 'foliage'
  const cap = makeBoxCapsule(box, part, false, 0.88)
  if (cap) capsules.push(cap)
  return capsules
}

// Each pair of endpoints describes the centres of the two hemispheres.
// Compute once from the full tree, then reuse across the entire LOD chain.
// Modes:
// - 'none': returns null
// - 'trunk': legacy trunk-only capsules for trees (100% backwards-compatible)
// - 'branches': legacy trunk + major limb capsules for trees (100% backwards-compatible)
// - 'bushes': full collision + soft-foliage/bush/fungus proxy volumes across all asset types
export function createTreeColliders(tree, mode = 'trunk') {
  if (!['none', 'trunk', 'branches', 'bushes'].includes(mode)) throw RangeError('Invalid collision mode')
  if (mode === 'none' || !tree?.recipe) return null
  const species = tree.recipe.species
  const isTree = plantKind[species] === 'tree'
  if (mode === 'trunk' || mode === 'branches') {
    if (!isTree) return null
    const capsules = extractTreeWoodCapsules(tree, mode === 'branches')
    return { version: 1, mode, units: 'metres', space: 'local', up: 'Y', capsules }
  }

  // mode === 'bushes': works for trees, shrubs/bushes, fungi/mold, bamboo, rocks, and scenery
  const kind =
    assetKind[species] ?? plantKind[species] ?? (tree.recipe.asset === 'rock' ? 'rock' : 'tree')
  const capsules = []
  if (isTree && tree.children[0]?.geometry?.lodGrids?.length) {
    for (const seg of extractTreeWoodCapsules(tree, true)) {
      capsules.push({ ...seg, solid: true })
    }
  }
  capsules.push(...buildFoliageProxies(tree, kind))
  return { version: 1, mode: 'bushes', units: 'metres', space: 'local', up: 'Y', capsules }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

// Exact shortest distance and closest points between 3D segments [A, B] and [C, D].
// Ericson, Real-Time Collision Detection, Section 5.1.9.
function closestPointsOnSegments(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
  const d1x = bx - ax,
    d1y = by - ay,
    d1z = bz - az
  const d2x = dx - cx,
    d2y = dy - cy,
    d2z = dz - cz
  const rx = ax - cx,
    ry = ay - cy,
    rz = az - cz
  const a = d1x * d1x + d1y * d1y + d1z * d1z
  const e = d2x * d2x + d2y * d2y + d2z * d2z
  const f = d2x * rx + d2y * ry + d2z * rz
  const eps = 1e-10
  let s = 0,
    t = 0
  if (a <= eps && e <= eps) {
    s = 0
    t = 0
  } else if (a <= eps) {
    s = 0
    t = clamp01(f / e)
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz
    if (e <= eps) {
      t = 0
      s = clamp01(-c / a)
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z
      const denom = a * e - b * b
      s = denom > eps ? clamp01((b * f - c * e) / denom) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp01(-c / a)
      } else if (t > 1) {
        t = 1
        s = clamp01((b - c) / a)
      }
    }
  }
  return {
    p1x: ax + d1x * s,
    p1y: ay + d1y * s,
    p1z: az + d1z * s,
    p2x: cx + d2x * t,
    p2y: cy + d2y * t,
    p2z: cz + d2z * t,
  }
}

function readVec3(v) {
  if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0]
  return [Number(v?.x) || 0, Number(v?.y) || 0, Number(v?.z) || 0]
}

/**
 * Analytical capsule-vs-capsules collision query.
 * @param {{ capsules?: Array } | Array | null} colliders Result of createTreeColliders() or raw capsule list.
 * @param {Vector3 | { x: number, y: number, z: number } | [number, number, number]} probePos Ground/feet position of probe capsule.
 * @param {number} [probeRadius=0.35] Probe capsule radius in metres.
 * @param {number} [probeHeight=1.8] Total probe capsule height in metres (feet to crown).
 * @returns {{ hit: boolean, depth: number, normal: [number, number, number], closestPoint: [number, number, number], kind: string | null, capsuleIndex: number, solid: boolean, hitIndices: number[] }}
 */
export function testCapsuleCollision(colliders, probePos, probeRadius = 0.35, probeHeight = 1.8) {
  const list = Array.isArray(colliders) ? colliders : colliders?.capsules
  const miss = {
    hit: false,
    depth: 0,
    normal: [0, 1, 0],
    closestPoint: [0, 0, 0],
    kind: null,
    capsuleIndex: -1,
    solid: false,
    hitIndices: [],
  }
  if (!list?.length || !probePos) return miss

  const [px, py, pz] = readVec3(probePos)
  const r = Math.max(1e-4, Number(probeRadius) || 0.35)
  const h = Math.max(0, Number(probeHeight) || 0)
  const a0y = py + Math.min(r, h * 0.5)
  const a1y = py + Math.max(r, h - r)

  let best = null
  const hitIndices = []

  for (let i = 0; i < list.length; i++) {
    const cap = list[i]
    if (!cap?.start || !cap?.end || !(cap.radius > 0)) continue
    const [sx, sy, sz] = cap.start
    const [ex, ey, ez] = cap.end
    const cp = closestPointsOnSegments(px, a0y, pz, px, a1y, pz, sx, sy, sz, ex, ey, ez)
    const dx = cp.p1x - cp.p2x
    const dy = cp.p1y - cp.p2y
    const dz = cp.p1z - cp.p2z
    const distSq = dx * dx + dy * dy + dz * dz
    const sumR = r + cap.radius
    if (distSq >= sumR * sumR) continue

    const dist = Math.sqrt(distSq)
    const depth = sumR - dist
    let nx, ny, nz
    if (dist > 1e-6) {
      nx = dx / dist
      ny = dy / dist
      nz = dz / dist
    } else {
      // Degenerate exact axis overlap: push horizontally away from capsule midpoint.
      const hx = px - (sx + ex) * 0.5
      const hz = pz - (sz + ez) * 0.5
      const hLen = Math.hypot(hx, hz)
      nx = hLen > 1e-6 ? hx / hLen : 1
      ny = 0
      nz = hLen > 1e-6 ? hz / hLen : 0
    }
    const solid = cap.solid !== undefined ? Boolean(cap.solid) : SOLID_PARTS.has(cap.part)
    hitIndices.push(i)

    // Prioritise solid trunk/limb collisions over soft foliage/bush brushes; break ties by penetration depth.
    if (!best || (solid && !best.solid) || (solid === best.solid && depth > best.depth)) {
      best = {
        hit: true,
        depth,
        normal: [nx, ny, nz],
        closestPoint: [cp.p2x + nx * cap.radius, cp.p2y + ny * cap.radius, cp.p2z + nz * cap.radius],
        kind: cap.part ?? 'trunk',
        capsuleIndex: i,
        solid,
      }
    }
  }

  if (!best) return miss
  best.hitIndices = hitIndices
  return best
}
