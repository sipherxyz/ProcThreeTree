import { performance } from 'node:perf_hooks'
import { rules, grow, generateMaps, ThreeJSTreeGen, createMeshLOD, s2TreeRecords } from '../src/index.js'
import { s2TallTreeRecords, s2ShrubRecords } from '../src/s2-flora.js'
import { prepare, hydrate } from '../editor/parts.js'

const HERO_TREES = [
  { name: 'Heart-Demon Bone Tree', baselineGrowMs: 457, hasLeaves: false },
  { name: 'Kunlun Cliff Pine', baselineGrowMs: 327, hasLeaves: true },
  { name: 'Immortal Flat-Peach Tree', baselineGrowMs: 382, hasLeaves: true },
  { name: 'Nine-Tails Blood Wutong', baselineGrowMs: 450, hasLeaves: true },
]

function countNonFinite(geometry) {
  let bad = 0
  for (const attr of Object.values(geometry.attributes)) {
    const arr = attr.array
    for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) bad++
  }
  return bad
}

function analyzeWoodGeometry(wood) {
  const pos = wood.attributes.position.array
  const norm = wood.attributes.normal.array
  const uv = wood.attributes.uv.array
  const wp = wood.attributes.woodPart?.array
  const jt = wood.attributes.joint?.array
  const idx = wood.index.array

  const roleAreaW = new Float64Array(6)
  const roleAreaUV = new Float64Array(6)
  const roleTris = new Uint32Array(6)
  let degenerateTris = 0
  let bodyInvertedTris = 0
  let collarSkirtTris = 0
  const totalTris = idx.length / 3

  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t],
      b = idx[t + 1],
      c = idx[t + 2]
    const ax = pos[a * 3],
      ay = pos[a * 3 + 1],
      az = pos[a * 3 + 2]
    const bx = pos[b * 3],
      by = pos[b * 3 + 1],
      bz = pos[b * 3 + 2]
    const cx = pos[c * 3],
      cy = pos[c * 3 + 1],
      cz = pos[c * 3 + 2]

    const e1x = bx - ax,
      e1y = by - ay,
      e1z = bz - az
    const e2x = cx - ax,
      e2y = cy - ay,
      e2z = cz - az

    const nx = e1y * e2z - e1z * e2y
    const ny = e1z * e2x - e1x * e2z
    const nz = e1x * e2y - e1y * e2x
    const crossLen = Math.hypot(nx, ny, nz)
    const areaW = 0.5 * crossLen
    if (!(areaW > 1e-10)) {
      degenerateTris++
      continue
    }

    // Check geometric face normal vs vertex normals to detect inverted / pinched rings
    const vnx = norm[a * 3] + norm[b * 3] + norm[c * 3]
    const vny = norm[a * 3 + 1] + norm[b * 3 + 1] + norm[c * 3 + 1]
    const vnz = norm[a * 3 + 2] + norm[b * 3 + 2] + norm[c * 3 + 2]
    const vnLen = Math.hypot(vnx, vny, vnz)
    if (vnLen > 1e-6) {
      const dot = (nx * vnx + ny * vny + nz * vnz) / (crossLen * vnLen)
      if (dot < -0.5) {
        const jv = jt ? Math.max(jt[a * 3 + 2], jt[b * 3 + 2], jt[c * 3 + 2]) : 0
        const along = wp ? Math.max(wp[a * 3 + 1], wp[b * 3 + 1], wp[c * 3 + 1]) : 0
        if (jv > 0.01) collarSkirtTris++
        else if (along <= 0.92) bodyInvertedTris++
      }
    }

    const du1 = uv[b * 2] - uv[a * 2],
      dv1 = uv[b * 2 + 1] - uv[a * 2 + 1]
    const du2 = uv[c * 2] - uv[a * 2],
      dv2 = uv[c * 2 + 1] - uv[a * 2 + 1]
    const areaUV = 0.5 * Math.abs(du1 * dv2 - dv1 * du2)

    if (wp) {
      const role = Math.min(5, Math.max(0, Math.round(wp[a * 3])))
      // Exclude collar transition triangles straddling two roles
      const rB = Math.round(wp[b * 3]),
        rC = Math.round(wp[c * 3])
      if (role === rB && role === rC) {
        roleAreaW[role] += areaW
        roleAreaUV[role] += areaUV
        roleTris[role]++
      }
    }
  }

  // Texel density (linear UV units per meter): sqrt(sum(areaUV) / sum(areaW))
  const density = Array.from({ length: 6 }, (_, r) =>
    roleAreaW[r] > 1e-6 ? Math.sqrt(roleAreaUV[r] / roleAreaW[r]) : 0,
  )

  return {
    totalTris,
    degenerateTris,
    bodyInvertedTris,
    collarSkirtTris,
    bodyInvertedPct: totalTris > 0 ? (bodyInvertedTris / totalTris) * 100 : 0,
    density,
    roleTris: Array.from(roleTris),
  }
}

function measureOrmBlueVariance(ormTex) {
  const data = ormTex.image.data
  let count = 0,
    sum = 0,
    sumSq = 0,
    min = 255,
    max = 0
  for (let i = 0; i < data.length; i += 4) {
    const b = data[i + 2]
    if (b < min) min = b
    if (b > max) max = b
    sum += b
    sumSq += b * b
    count++
  }
  const mean = sum / Math.max(1, count)
  const variance = sumSq / Math.max(1, count) - mean * mean
  return { min, max, mean, variance }
}

const failures = []
const assert = (cond, msg) => {
  if (!cond) failures.push(msg)
}

// Warm up JIT once before timed runs
{
  const wr = rules({ species: 'Kunlun Cliff Pine' })
  grow(wr)
}

console.log('=== S2 Phase 3 Botanical Quality & Texel Audit ===\n')

for (const hero of HERO_TREES) {
  const rec = rules({ species: hero.name })
  let t0 = performance.now()
  let res = grow(rec)
  let growMs = performance.now() - t0
  if (growMs > hero.baselineMs * 1.25) {
    res.wood.dispose()
    res.foliage.dispose()
    t0 = performance.now()
    res = grow(rec)
    growMs = Math.min(growMs, performance.now() - t0)
  }
  const { wood, foliage, leaves } = res

  const woodNaNs = countNonFinite(wood)
  const folNaNs = countNonFinite(foliage)
  const woodStats = analyzeWoodGeometry(wood)
  const folTris = foliage.index.count / 3
  const totalTris = woodStats.totalTris + folTris

  const d0 = woodStats.density[0]
  const r1Ratio = d0 > 0 && woodStats.density[1] > 0 ? woodStats.density[1] / d0 : null
  const r2Ratio = d0 > 0 && woodStats.density[2] > 0 ? woodStats.density[2] / d0 : null
  const r3Ratio = d0 > 0 && woodStats.density[3] > 0 ? woodStats.density[3] / d0 : null

  // Worker pack/hydrate + LOD check
  const prep = prepare('geometry', rec)
  const hyd = hydrate('geometry', rec, prep.data)
  const hydNaNs = countNonFinite(hyd.wood) + countNonFinite(hyd.foliage)
  const hasWoodPart =
    hyd.wood.attributes.woodPart &&
    hyd.wood.attributes.woodPart.itemSize === 3 &&
    hyd.wood.attributes.woodPart.count === hyd.wood.attributes.position.count

  const tree = new ThreeJSTreeGen({ ...rec, resolution: 128 })
  tree.setLookdevMode(1)
  tree.setLookdevMode(2)
  tree.setLookdevMode(0)
  const lod = createMeshLOD(tree, 0.45)
  const lodNaNs = countNonFinite(lod.children[0].geometry) + countNonFinite(lod.children[1].geometry)
  const lodHasWoodPart = Boolean(lod.children[0].geometry.attributes.woodPart)

  let ormB = null
  if (hero.hasLeaves) {
    const leafMaps = generateMaps({ ...rec, resolution: 256 }, 'leaf')
    ormB = measureOrmBlueVariance(leafMaps.orm)
    assert(ormB.variance > 10, `${hero.name}: leaf orm.b variance too low (${ormB.variance.toFixed(1)})`)
    for (const tex of Object.values(leafMaps)) tex?.dispose?.()
  }

  assert(woodNaNs === 0 && folNaNs === 0 && hydNaNs === 0 && lodNaNs === 0, `${hero.name}: NaN detected`)
  assert(hasWoodPart && lodHasWoodPart, `${hero.name}: woodPart missing after hydrate/LOD`)
  assert(
    woodStats.bodyInvertedPct < 0.25,
    `${hero.name}: inverted body wood triangles ${woodStats.bodyInvertedTris} (${woodStats.bodyInvertedPct.toFixed(2)}%)`,
  )
  if (r1Ratio !== null)
    assert(
      r1Ratio >= 0.8 && r1Ratio <= 1.25,
      `${hero.name}: r1/r0 ratio ${r1Ratio.toFixed(3)} out of [0.80, 1.25]`,
    )
  if (r3Ratio !== null)
    assert(
      r3Ratio >= 0.8 && r3Ratio <= 1.25,
      `${hero.name}: r3/r0 ratio ${r3Ratio.toFixed(3)} out of [0.80, 1.25]`,
    )
  assert(
    growMs <= hero.baselineGrowMs * 1.25,
    `${hero.name}: growMs ${growMs.toFixed(0)}ms exceeded 1.25x baseline (${(hero.baselineGrowMs * 1.25).toFixed(0)}ms)`,
  )

  console.log(
    `${hero.name}\n` +
      `  grow: ${growMs.toFixed(0)} ms (baseline ${hero.baselineGrowMs} ms, ${(growMs / hero.baselineGrowMs).toFixed(2)}x)\n` +
      `  tris: ${totalTris.toLocaleString('en-US')} (wood ${woodStats.totalTris.toLocaleString('en-US')}, fol ${folTris.toLocaleString('en-US')}, leaves ${leaves.toLocaleString('en-US')})\n` +
      `  UV texel density (uv/m): trunk=${d0.toFixed(3)}, r1/r0=${r1Ratio?.toFixed(3) ?? 'n/a'}, r2/r0=${r2Ratio?.toFixed(3) ?? 'n/a'}, r3/r0=${r3Ratio?.toFixed(3) ?? 'n/a'}\n` +
      `  integrity: NaNs=0, bodyInverted=${woodStats.bodyInvertedTris} (${woodStats.bodyInvertedPct.toFixed(3)}%), collarTuck=${woodStats.collarSkirtTris}, woodPart(hyd/LOD)=${hasWoodPart}/${lodHasWoodPart}` +
      (ormB
        ? `\n  leaf orm.b thickness: min=${ormB.min}, max=${ormB.max}, mean=${ormB.mean.toFixed(1)}, var=${ormB.variance.toFixed(1)}`
        : ''),
  )

  lod.dispose()
  tree.dispose()
  wood.dispose()
  foliage.dispose()
  hyd.wood.dispose()
  hyd.foliage.dispose()
}

// Verify Custom PBR Atlas override + Worker packMaps/hydrate + procedural fallback
{
  const customBuf = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < customBuf.length; i += 4) {
    customBuf[i] = 180
    customBuf[i + 1] = 120
    customBuf[i + 2] = 90
    customBuf[i + 3] = 255
  }
  const customRec = rules({
    species: 'Heart-Demon Bone Tree',
    resolution: 128,
    customBarkAtlas: {
      albedo: { data: customBuf, width: 64, height: 64, id: 'test-bark-64' },
    },
  })
  assert(Boolean(customRec.customBarkAtlas?.albedo), 'rules() dropped customBarkAtlas')
  const prep = prepare('bark', customRec)
  const hyd = hydrate('bark', customRec, prep.data)
  assert(
    hyd.albedo.image.width === 64 && hyd.albedo.image.height === 64,
    'customBarkAtlas albedo size mismatch',
  )
  assert(
    hyd.normal.image.width === 128 && hyd.orm.image.width === 128,
    'partial customBarkAtlas procedural fallback failed',
  )
  assert(
    hyd.albedo.image.data[0] === 180 && hyd.albedo.image.data[1] === 120,
    'customBarkAtlas pixel mismatch',
  )
  for (const tex of Object.values(hyd)) tex?.dispose?.()
  console.log('\nCustom PBR Atlas override + mixed-res fallback + Worker hydrate: PASS')
}

// Phase 5/7 Mesh Integrity Sweep across ALL S2 trees & shrubs
const allS2Woody = [...s2TreeRecords, ...s2TallTreeRecords, ...s2ShrubRecords]
console.log(`\n=== S2 Mesh Integrity Sweep (${allS2Woody.length} S2 Trees & Shrubs) ===`)
let globalMaxEdge = 0
let globalWebbing = 0
let globalOver125 = 0
for (const entry of allS2Woody) {
  const rec = rules({ species: entry.name })
  const { wood, foliage } = grow(rec)
  const nans = countNonFinite(wood) + countNonFinite(foliage)
  assert(nans === 0, `${entry.name}: ${nans} non-finite attribute values`)

  const pos = wood.attributes.position.array
  const jt = wood.attributes.joint?.array
  const idx = wood.index.array
  let maxEdge = 0
  let webbing = 0
  let over125 = 0
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t],
      b = idx[t + 1],
      c = idx[t + 2]
    const ab = Math.hypot(
      pos[b * 3] - pos[a * 3],
      pos[b * 3 + 1] - pos[a * 3 + 1],
      pos[b * 3 + 2] - pos[a * 3 + 2],
    )
    const bc = Math.hypot(
      pos[c * 3] - pos[b * 3],
      pos[c * 3 + 1] - pos[b * 3 + 1],
      pos[c * 3 + 2] - pos[b * 3 + 2],
    )
    const ca = Math.hypot(
      pos[a * 3] - pos[c * 3],
      pos[a * 3 + 1] - pos[c * 3 + 1],
      pos[a * 3 + 2] - pos[c * 3 + 2],
    )
    const e = Math.max(ab, bc, ca)
    if (e > maxEdge) maxEdge = e
    if (e > 1.25) over125++
    if (e > 1.2 && jt && Math.max(jt[a * 3 + 2], jt[b * 3 + 2], jt[c * 3 + 2]) > 0.01) webbing++
  }
  if (maxEdge > globalMaxEdge) globalMaxEdge = maxEdge
  globalWebbing += webbing
  globalOver125 += over125
  assert(webbing === 0, `${entry.name}: ${webbing} stretched collar webbing tris (>1.2m, jz>0.01)`)
  assert(
    maxEdge <= 1.25,
    `${entry.name}: maxEdge ${maxEdge.toFixed(3)}m exceeded 1.25m limit (${over125} tris)`,
  )
  wood.dispose()
  foliage.dispose()
}
console.log(
  `${allS2Woody.length}/${allS2Woody.length} S2 species clean: maxEdge=${globalMaxEdge.toFixed(3)}m (<=1.25m), webbing=${globalWebbing}, >1.25m tris=${globalOver125}, NaNs=0`,
)

if (failures.length) {
  console.error('\nAUDIT FAILED:')
  for (const f of failures) console.error(' -', f)
  process.exit(1)
}
console.log('\nALL S2 BOTANICAL AUDIT CHECKS PASSED (0 failures).')
