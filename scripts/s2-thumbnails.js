// Generate tight-framed, transparent 3D-projected SVG preview thumbnails for all
// bespoke S2 mythic trees, tall ancient trees, eerie shrubs, and fungi/mold clusters
// directly from their procedural 3D geometry (no GPU required).

import { writeFileSync } from 'node:fs'
import { grow, rules } from '../src/index.js'
import { s2TreeRecords } from '../src/s2-presets.js'
import { s2FloraRecords } from '../src/s2-flora.js'

const W = 256
const H = 256
const YAW = 0.42
const COS_Y = Math.cos(YAW)
const SIN_Y = Math.sin(YAW)

// Soft studio key light direction in camera-projected space
const LX = 0.45
const LY = 0.78
const LZ = 0.43

function makeProjector(pitch) {
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  return (x, y, z) => {
    const rx = x * COS_Y - z * SIN_Y
    const rz = x * SIN_Y + z * COS_Y
    const py = y * cp - rz * sp
    const pz = y * sp + rz * cp
    return [rx, py, pz]
  }
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)))
}

function toShortHex(r, g, b) {
  const h = (v) => Math.max(0, Math.min(15, Math.round(clampByte(v) / 17))).toString(16)
  return '#' + h(r) + h(g) + h(b)
}

function packTris(tris) {
  let out = '',
    prev = '',
    buf = ''
  const flush = () => {
    if (!buf) return
    out += `<path d="${buf}" fill="${prev}" stroke="${prev}"/>`
    buf = ''
  }
  for (const t of tris) {
    if (t.fill !== prev) {
      flush()
      prev = t.fill
    }
    buf += t.d
  }
  flush()
  return out
}

function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function faceLight(p1, p2, p3) {
  const ux = p2[0] - p1[0],
    uy = p2[1] - p1[1],
    uz = p2[2] - p1[2]
  const vx = p3[0] - p1[0],
    vy = p3[1] - p1[1],
    vz = p3[2] - p1[2]
  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const len = Math.hypot(nx, ny, nz) || 1
  nx /= len
  ny /= len
  nz /= len
  // Two-sided diffuse + gentle rim lift so dark-fantasy silhouettes remain legible
  const ndl = Math.abs(nx * LX + ny * LY + nz * LZ)
  return 0.48 + 0.62 * ndl
}

function renderNatureThumb(record, r, foliage) {
  const pos = foliage.attributes.position.array
  const col = foliage.attributes.color?.array
  const idx = foliage.index.array
  const project = makeProjector(0.44)

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity
  for (let i = 0; i < pos.length; i += 3) {
    const [px, py] = project(pos[i], pos[i + 1], pos[i + 2])
    if (px < minX) minX = px
    if (px > maxX) maxX = px
    if (py < minY) minY = py
    if (py > maxY) maxY = py
  }
  if (!Number.isFinite(minX)) {
    minX = -0.5
    maxX = 0.5
    minY = 0
    maxY = 0.5
  }
  const padX = (maxX - minX) * 0.08 + 0.01
  const padY = (maxY - minY) * 0.08 + 0.01
  const spanX = Math.max(0.02, maxX - minX + padX * 2)
  const spanY = Math.max(0.02, maxY - minY + padY * 2)
  const scale = Math.min((W * 0.88) / spanX, (H * 0.86) / spanY)
  const cx = (minX + maxX) * 0.5
  const cy = (minY + maxY) * 0.5

  const mapPt = (x, y, z) => {
    const [px, py, pz] = project(x, y, z)
    return [W * 0.5 + (px - cx) * scale, H * 0.52 - (py - cy) * scale, pz]
  }

  const baseRgb = parseHex(r.leaf || '#5a5a5a')
  const tris = []
  const triCount = idx.length / 3
  const step = Math.max(1, Math.floor(triCount / 760)) * 3
  for (let i = 0; i < idx.length; i += step) {
    const a = idx[i] * 3
    const b = idx[i + 1] * 3
    const c = idx[i + 2] * 3
    const p1 = mapPt(pos[a], pos[a + 1], pos[a + 2])
    const p2 = mapPt(pos[b], pos[b + 1], pos[b + 2])
    const p3 = mapPt(pos[c], pos[c + 1], pos[c + 2])
    // Skip tiny degenerate triangles in screen space
    const area2 = Math.abs((p2[0] - p1[0]) * (p3[1] - p1[1]) - (p3[0] - p1[0]) * (p2[1] - p1[1]))
    if (area2 < 0.8) continue
    const lit = faceLight(p1, p2, p3)
    let cr, cg, cb
    if (col) {
      // Three.js linear vertex colors -> approximate sRGB display lift
      const lr = (col[a] + col[b] + col[c]) / 3
      const lg = (col[a + 1] + col[b + 1] + col[c + 1]) / 3
      const lb = (col[a + 2] + col[b + 2] + col[c + 2]) / 3
      cr = Math.pow(Math.max(0, lr), 1 / 2.2) * 255 * lit
      cg = Math.pow(Math.max(0, lg), 1 / 2.2) * 255 * lit
      cb = Math.pow(Math.max(0, lb), 1 / 2.2) * 255 * lit
    } else {
      cr = baseRgb[0] * lit
      cg = baseRgb[1] * lit
      cb = baseRgb[2] * lit
    }
    tris.push({
      z: (p1[2] + p2[2] + p3[2]) / 3,
      fill: toShortHex(cr, cg, cb),
      d: `M${Math.round(p1[0])},${Math.round(p1[1])}L${Math.round(p2[0])},${Math.round(p2[1])}L${Math.round(p3[0])},${Math.round(p3[1])}Z`,
    })
  }
  tris.sort((a, b) => a.z - b.z)

  const paths = packTris(tris)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    `<g stroke-width="0.5" stroke-linejoin="round">${paths}</g>` +
    `</svg>`
  writeFileSync(`editor/images/${record.id}.svg`, svg)
}

function renderWoodyThumb(record, r, wood, foliage) {
  const isShrub = record.kind === 'shrub'
  const project = makeProjector(isShrub ? 0.2 : 0.06)

  const woodPos = wood.attributes.position.array
  const woodIdx = wood.index.array
  const leafPos = foliage.attributes.position.array

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity
  const scan = (arr, stride) => {
    for (let i = 0; i < arr.length; i += stride) {
      const [px, py] = project(arr[i], arr[i + 1], arr[i + 2])
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
      if (py > maxY) maxY = py
    }
  }
  scan(woodPos, 9)
  scan(leafPos, isShrub ? 15 : 27)
  if (!Number.isFinite(minX)) {
    minX = -1
    maxX = 1
    minY = 0
    maxY = 2
  }
  const padX = (maxX - minX) * 0.08 + 0.05
  const padY = (maxY - minY) * 0.08 + 0.05
  const spanX = Math.max(0.25, maxX - minX + padX * 2)
  const spanY = Math.max(0.25, maxY - minY + padY * 2)
  const scale = Math.min((W * 0.9) / spanX, (H * 0.88) / spanY)
  const cx = (minX + maxX) * 0.5
  const cy = minY

  const mapPt = (x, y, z) => {
    const [px, py, pz] = project(x, y, z)
    return [W * 0.5 + (px - cx) * scale, H * 0.93 - (py - cy) * scale, pz]
  }

  const barkRgb = parseHex(r.bark || '#5c4b3c')
  const tris = []
  const wStep = Math.max(1, Math.floor(woodIdx.length / 3 / 800)) * 3
  for (let i = 0; i < woodIdx.length; i += wStep) {
    const a = woodIdx[i] * 3
    const b = woodIdx[i + 1] * 3
    const c = woodIdx[i + 2] * 3
    const p1 = mapPt(woodPos[a], woodPos[a + 1], woodPos[a + 2])
    const p2 = mapPt(woodPos[b], woodPos[b + 1], woodPos[b + 2])
    const p3 = mapPt(woodPos[c], woodPos[c + 1], woodPos[c + 2])
    const area2 = Math.abs((p2[0] - p1[0]) * (p3[1] - p1[1]) - (p3[0] - p1[0]) * (p2[1] - p1[1]))
    if (area2 < 0.7) continue
    const lit = faceLight(p1, p2, p3)
    tris.push({
      z: (p1[2] + p2[2] + p3[2]) / 3,
      fill: toShortHex(barkRgb[0] * lit, barkRgb[1] * lit, barkRgb[2] * lit),
      d: `M${Math.round(p1[0])},${Math.round(p1[1])}L${Math.round(p2[0])},${Math.round(p2[1])}L${Math.round(p3[0])},${Math.round(p3[1])}Z`,
    })
  }
  tris.sort((a, b) => a.z - b.z)

  const leaves = []
  const lCount = leafPos.length / 3
  const lStep = Math.max(6, Math.floor(lCount / 420) * 3)
  const leafR = isShrub
    ? Math.max(2.6, Math.min(6.4, r.leafSize * 12))
    : Math.max(2.6, Math.min(8.4, r.leafSize * (r.height / 10) * scale * 0.85))
  for (let i = 0; i < lCount; i += lStep) {
    const p = mapPt(leafPos[i * 3], leafPos[i * 3 + 1], leafPos[i * 3 + 2])
    leaves.push({ z: p[2], x: p[0], y: p[1], mix: (i % 7) / 6 })
  }
  leaves.sort((a, b) => a.z - b.z)

  const woodPaths = packTris(tris)
  let baseLeafDots = '',
    tipLeafDots = ''
  for (const l of leaves) {
    const circle = `<circle cx="${Math.round(l.x)}" cy="${Math.round(l.y)}" r="${(leafR * (0.75 + 0.5 * l.mix)).toFixed(1)}"/>`
    if (l.mix > 0.55) tipLeafDots += circle
    else baseLeafDots += circle
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    `<g stroke-width="0.6" stroke-linejoin="round">${woodPaths}</g>` +
    `<g fill="${r.leaf}" fill-opacity="0.88">${baseLeafDots}</g>` +
    `<g fill="${r.tips}" fill-opacity="0.88">${tipLeafDots}</g>` +
    `</svg>`
  writeFileSync(`editor/images/${record.id}.svg`, svg)
}

function renderThumb(record) {
  const r = rules({ species: record.name })
  const { wood, foliage } = grow(r)
  if (r.asset === 'nature') renderNatureThumb(record, r, foliage)
  else renderWoodyThumb(record, r, wood, foliage)
  wood.dispose()
  foliage.dispose()
}

const allS2Records = [...s2TreeRecords, ...s2FloraRecords]
for (const rec of allS2Records) {
  renderThumb(rec)
  console.log('Generated transparent thumbnail:', rec.id, rec.name, `(${rec.kind ?? 'tree'})`)
}
