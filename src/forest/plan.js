import { footprints } from '../nature/footprints.js'
import { epiphyteSettings } from '../epiphyte-settings.js'
import { growthSettings } from '../growth-settings.js'
import { cardLayouts } from '../plants/catalog.js'
import { findSpecies, findAssets, assetVariants, variantRecipe, assetCatalog } from '../catalog.js'
import { resolveSpecies } from '../plants/kutch.js'
import { random, rules } from '../rules.js'
import { defaultS2ForestBiome, s2ForestOrder, s2ForestBiomes, getS2ForestBiome } from './s2-forest.js'

export { defaultS2ForestBiome, s2ForestOrder, s2ForestBiomes, getS2ForestBiome }

export const forestDefaults = Object.freeze({
  seed: 734,
  variant: '',
  planes: '',
  count: 96,
  speciesLimit: 4,
  variants: 2,
  spacing: 1,
  grouping: 0.8,
  variation: 0.7,
  relief: 0.42,
  trail: true,
})
export const maxForestTrees = 100000
const ranges = {
  seed: [0, 999999],
  count: [1, maxForestTrees],
  speciesLimit: [1, assetCatalog.length],
  variants: [1, 8],
  spacing: [0.6, 2],
  grouping: [0, 1],
  variation: [0, 1],
  relief: [0, 1],
}
export function forestSettings(input) {
  const config = {}
  for (const [key, defaultValue] of Object.entries(forestDefaults)) {
    const value = input[key] === undefined ? defaultValue : input[key]
    if (key === 'planes') {
      if (value !== '' && !Object.hasOwn(cardLayouts, value)) throw RangeError('Invalid card layout')
    } else if (key === 'variant') {
      if (value !== '' && !Object.values(assetVariants).some((v) => v.includes(value)))
        throw RangeError('Invalid variant')
    } else if (key === 'trail') {
      if (typeof value !== 'boolean') throw TypeError('Expected a boolean trail option')
    } else {
      const [lo, hi] = ranges[key]
      if (!Number.isFinite(value) || value < lo || value > hi || (hi > 2 && !Number.isInteger(value)))
        throw RangeError('Invalid forest ' + key)
    }
    config[key] = value
  }
  if (input.epiphytes != null && input.epiphytes !== false)
    config.epiphytes = epiphyteSettings(input.epiphytes)
  if (input.growth != null && input.growth !== false) config.growth = growthSettings(input.growth)
  return config
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const signed = (rng) => rng() * 2 - 1
const choose = (items, rng) => items[Math.floor(rng() * items.length)]

// Match every required tag first. Within a broad query favour species with
// shared habitats and regions, keeping the result independent of UI ordering.
function palette(query, names, limit, rng, variant) {
  const allowed = names && new Set(Array.from(names, resolveSpecies))
  // Preserve the distribution of existing plant-only scenes unless a
  // list of assets or a geology filter explicitly requests rocks.
  const plants = names || query?.anyTags ? [] : findSpecies(query)
  const pool = (plants.length ? plants : findAssets(query))
    .filter((s) => (!allowed || allowed.has(s.name)) && (!variant || s.variants.includes(variant)))
    .sort((a, b) => a.id - b.id)
  if (!pool.length) throw RangeError('No species match the forest filters')
  // Keep broad forest presets anchored by a canopy when one is available.
  // Groundcover queries retain their full pool, including mixed meadows.
  const trees = pool.filter((item) => item.isTree)
  const anchor = choose(trees.length ? trees : pool, rng)
  const overlap = (a, b) => a.some((tag) => b.includes(tag))
  const ranked = pool.map((item) => ({
    item,
    score:
      item === anchor
        ? Infinity
        : 1.2 * overlap(item.regions, anchor.regions) +
          1.8 * overlap(item.habitats, anchor.habitats) +
          1.7 * Number(item.habitats.includes(anchor.habitats[0])) +
          0.5 * overlap(item.traits, anchor.traits) +
          (item.isTree && anchor.isTree ? 1.7 : 0) +
          rng(),
  }))
  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

// Ground and tree bases are evaluated from the same continuous height field.
export function forestHeight(site, x, z) {
  const { radius, phase, amplitude } = site
  const u = x / radius,
    v = z / radius
  return (
    amplitude *
    (0.6 * Math.sin(3.1 * u + phase) * Math.cos(3.7 * v - phase) +
      0.28 * Math.sin(5 * v + 2 * u + phase) +
      0.12 * Math.cos(7 * u - 5 * v + phase))
  )
}
export function trailCentre(site, z) {
  const v = z / site.radius
  return site.radius * (0.094 * Math.sin(v * 4 + site.phase) + 0.048 * Math.sin(v * 8 - site.phase))
}
export function trailDistance(site, x, z) {
  return site.trailWidth ? Math.abs(x - trailCentre(site, z)) : Infinity
}

function makeSite(species, config, rng) {
  const widths = species.map(({ name, kind, tags }) => {
    const p = rules({ species: name })
    // Prostrate shrubs extend laterally from long, low canes. Their
    // measured crown diameter is about three times the usual spacing.
    if (
      kind === 'shrub' &&
      (config.variant === 'prostrate' ||
        (tags.includes('prostrate') &&
          ['', 'natural', 'sparse', 'spreading', 'compact'].includes(config.variant)))
    )
      return p.height * p.spread * 3.45
    // Low carpets and fallen logs can span many times their height.
    if (p.asset === 'nature')
      return (
        (footprints[name] ?? p.height) *
        (config.variant === 'compact' ? 0.67 : config.variant === 'spreading' ? 1.42 : 1)
      )
    return p.height * (p.asset === 'rock' ? Math.max(p.width, p.depth) : p.spread)
  })
  const typical = widths.reduce((sum, n) => sum + n, 0) / widths.length
  const spacing = typical * config.spacing * 1.12
  const radius = Math.max(1.3, Math.sqrt(config.count / Math.PI) * 1.08) * spacing
  return {
    radius,
    spacing,
    plantHeight: Math.max(...species.map((item) => item.height)),
    rockOnly: species.every((item) => item.kind === 'rock'),
    phase: rng() * Math.PI * 2,
    amplitude: radius * 0.19 * config.relief,
    trailWidth: config.trail ? Math.min(radius * 0.08, spacing * 0.32) : 0,
  }
}

// Best-candidate sampling avoids rows and individual trunk intersections.
// Only the neighbouring grid cells can affect the capped separation score.
function scatter(site, config, groupCount, rng) {
  const { spacing, radius } = site
  // A dense grid with linked point indices avoids allocating buckets and
  // hashing keys for the millions of candidate checks in large forests.
  const cellSize = 1.25 * spacing
  const edge = Math.ceil(radius / cellSize) + 1
  const stride = edge * 2 + 1
  const heads = new Int32Array(stride * stride).fill(-1)
  const next = new Int32Array(config.count)
  const cell = ({ x, z }) => Math.floor(x / cellSize) + edge + stride * (Math.floor(z / cellSize) + edge)
  function clearance(point) {
    const index = cell(point)
    let closest = cellSize ** 2
    for (let row = index - stride; row <= index + stride; row += stride) {
      for (let k = row - 1; k <= row + 1; k++) {
        for (let id = heads[k]; id !== -1; id = next[id]) {
          const other = points[id]
          closest = Math.min(closest, (other.x - point.x) ** 2 + (other.z - point.z) ** 2)
        }
      }
    }
    return Math.sqrt(closest) / spacing
  }
  const points = []
  for (let i = 0; i < config.count; i++) {
    let best,
      score = -Infinity
    // Each group starts with a well separated mother tree. Later trees
    // compete for space near those centres and occasionally fill the gaps.
    const mother = i < groupCount
    const centre = mother ? null : points[Math.floor(rng() * groupCount)]
    for (let attempt = 0; attempt < 256; attempt++) {
      const local = !mother && rng() < config.grouping && attempt < 24
      const a = rng() * Math.PI * 2
      const r = local
        ? ((1 - Math.sqrt(rng())) * radius * 2.2) / Math.sqrt(groupCount)
        : Math.sqrt(rng()) * radius
      const point = {
        x: Math.cos(a) * r + (local ? centre.x : 0),
        z: Math.sin(a) * r + (local ? centre.z : 0),
      }
      if (
        Math.hypot(point.x, point.z) > radius ||
        trailDistance(site, point.x, point.z) < site.trailWidth + spacing * 0.21
      )
        continue
      const gap = mother
        ? points.reduce((d, p) => Math.min(d, distance(p, point) / spacing), Infinity)
        : clearance(point)
      if (gap < 0.52) continue
      const rank = gap + (local ? config.grouping * 0.54 : 0)
      if (rank > score) {
        best = point
        score = rank
      }
      if (attempt >= 12 && best) break
    }
    if (!best) throw Error('Could not place all trees with the requested spacing')
    const index = cell(best)
    next[i] = heads[index]
    heads[index] = i
    points.push(best)
  }
  return points
}

function nearestGroup(groups, point) {
  let best,
    nearest = Infinity
  for (const group of groups) {
    const d = (group.x - point.x) ** 2 + (group.z - point.z) ** 2
    if (d < nearest) {
      nearest = d
      best = group
    }
  }
  return best
}

function populate(points, groups, config, site, rng, species) {
  const { grouping, variation, variants } = config
  // A family owns 100 adjacent seeds. Continuous phase offsets produce
  // related specimens without changing the species map or consuming the
  // placement RNG when someone adjusts the variation slider.
  const phase = ((config.seed % 100) * 3 * Math.PI) / 50
  return points.map((point, i) => {
    const closest = nearestGroup(groups, point)
    const group = i < groups.length || rng() < grouping ? closest : choose(groups, rng)
    const sibling = rng() < grouping * 0.65 ? group.sibling : Math.floor(rng() * variants)
    const wave = Math.sin(phase + 6.28 * rng())
    const age = i >= groups.length && rng() < 0.19 ? 0.51 : 1
    const stature = age * (group.stature + 0.26 * signed(rng) + 0.095 * wave)
    const scale = 1 + variation * (stature - 1)
    const width = scale * (1 + variation * (0.21 * signed(rng) + 0.09 * wave))
    const warmth = variation * (group.warmth + 0.07 * signed(rng) + wave * 0.045)
    const value = 1 + variation * (0.2 * signed(rng) + 0.12 * wave)
    const { x, z } = point
    const rotation = rng()
    // Neighbouring windswept trees share a prevailing wind.
    const yaw = species[group.species].tags.includes('windswept')
      ? variation * (rotation - 0.5) * 0.48
      : Math.PI * 2 * rotation + variation * wave * 0.42
    return {
      group: group.id,
      model: group.species * variants + sibling,
      x,
      y:
        forestHeight(site, x, z) -
        (species[group.species].kind === 'rock' ? species[group.species].height * scale * 0.12 : 0),
      z,
      yaw,
      height: scale,
      width,
      depth: width * (1 + variation * 0.12 * signed(rng)),
      tint: [value * (1 + warmth), value, value * (1 - warmth * 0.78)],
    }
  })
}

function pickLayerSpecies(names, byName, limit, rng) {
  const pool = names.map((n) => byName.get(resolveSpecies(n))).filter(Boolean)
  if (pool.length <= limit) return pool
  // Always retain the signature hero species first, then shuffle remaining deterministically.
  const rest = pool.slice(1)
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  return [pool[0], ...rest.slice(0, limit - 1)]
}

function planS2Forest(biome, options, query) {
  const merged = { ...biome.defaults, variant: query?.variant ?? '' }
  for (const [k, v] of Object.entries(options)) if (v !== undefined) merged[k] = v
  const config = forestSettings(merged)
  config.s2Biome = biome.id

  const family = Math.floor(config.seed / 100)
  const rng = random(family + 38177)
  const byName = new Map(assetCatalog.map((item) => [item.name, item]))

  const canopyLimit = Math.max(2, Math.min(3, Math.ceil(config.speciesLimit * 0.65)))
  const canopyItems = pickLayerSpecies(biome.layers.canopy.species, byName, canopyLimit, rng)
  const understoryItems = pickLayerSpecies(biome.layers.understory.species, byName, 2, rng)
  const floorItems = pickLayerSpecies(biome.layers.floor.species, byName, 2, rng)
  if (!canopyItems.length) throw RangeError('No S2 canopy species available for ' + biome.id)

  const total = config.count
  let canopyCount = total <= 3 ? total : Math.max(1, Math.round(total * biome.layers.canopy.weight))
  let understoryCount =
    total <= 3 || !understoryItems.length
      ? 0
      : Math.max(0, Math.round(total * biome.layers.understory.weight))
  let floorCount = floorItems.length ? Math.max(0, total - canopyCount - understoryCount) : 0
  if (canopyCount + understoryCount + floorCount < total)
    canopyCount += total - (canopyCount + understoryCount + floorCount)

  // Anchor site radius and spacing strictly to the canopy layer so shrubs & fungi never shrink the forest.
  const site = makeSite(canopyItems, { ...config, count: canopyCount }, rng)
  const canopyVariants = Math.min(config.variants, 2)
  const models = []
  const layerMeta = []
  const addLayerModels = (items, layer, variantsPerSpecies) => {
    const startIndex = layerMeta.length
    for (const item of items) {
      const modelBase = models.length
      const genes = random(1000003 * family + item.id * 4729 + 983)
      for (let v = 0; v < variantsPerSpecies; v++) {
        models.push({
          species: item.name,
          layer,
          ...variantRecipe(item, config.variant),
          ...(item.isTree && config.epiphytes && { epiphytes: config.epiphytes }),
          ...(item.isTree && config.growth && { growth: config.growth }),
          ...(['grass', 'flower', 'crop', 'fern'].includes(item.kind) &&
            config.planes && { planes: config.planes }),
          seed: Math.floor(genes() * 1000000),
        })
      }
      layerMeta.push({ item, layer, modelBase, variants: variantsPerSpecies })
    }
    return layerMeta.slice(startIndex)
  }

  const canopyMeta = addLayerModels(canopyItems, 'canopy', canopyVariants)
  const understoryMeta = addLayerModels(understoryItems, 'understory', 1)
  const floorMeta = addLayerModels(floorItems, 'floor', 1)

  const phase = ((config.seed % 100) * 3 * Math.PI) / 50
  const instances = []

  // 1. Canopy trees — Poisson scattered respecting the winding trail.
  const canopyGroupCount = Math.max(
    canopyMeta.length,
    Math.min(canopyCount, Math.round(Math.sqrt(canopyCount) * 0.95)),
  )
  const canopyPoints = scatter(site, { ...config, count: canopyCount }, canopyGroupCount, rng)
  const canopyGroups = canopyPoints.slice(0, canopyGroupCount).map((centre, id) => ({
    ...centre,
    id,
    metaIndex: id % canopyMeta.length,
    sibling: Math.floor(rng() * canopyVariants),
    warmth: signed(rng) * 0.2,
    stature: 0.94 + signed(rng) * 0.18,
  }))

  for (let i = 0; i < canopyPoints.length; i++) {
    const point = canopyPoints[i]
    const closest = nearestGroup(canopyGroups, point)
    const group =
      i < canopyGroups.length || rng() < config.grouping ? closest : choose(canopyGroups, rng)
    const meta = canopyMeta[group.metaIndex]
    const sibling = rng() < config.grouping * 0.65 ? group.sibling : Math.floor(rng() * meta.variants)
    const wave = Math.sin(phase + 6.28 * rng())
    const age = i >= canopyGroups.length && rng() < 0.18 ? 0.62 : 1
    const stature = age * (group.stature + 0.22 * signed(rng) + 0.08 * wave)
    const scale = 1 + config.variation * (stature - 1)
    const width = scale * (1 + config.variation * (0.18 * signed(rng) + 0.08 * wave))
    const warmth = config.variation * (group.warmth + 0.06 * signed(rng) + wave * 0.04)
    const value = 1 + config.variation * (0.18 * signed(rng) + 0.1 * wave)
    const rotation = rng()
    const yaw = meta.item.tags.includes('windswept')
      ? config.variation * (rotation - 0.5) * 0.48
      : Math.PI * 2 * rotation + config.variation * wave * 0.42
    instances.push({
      group: group.id,
      layer: 'canopy',
      model: meta.modelBase + sibling,
      x: point.x,
      y: forestHeight(site, point.x, point.z),
      z: point.z,
      yaw,
      height: scale,
      width,
      depth: width * (1 + config.variation * 0.1 * signed(rng)),
      tint: [value * (1 + warmth), value, value * (1 - warmth * 0.78)],
    })
  }

  // Helper to check distance to existing points in a set
  const farEnough = (x, z, list, minD) => {
    const d2 = minD * minD
    for (let i = 0; i < list.length; i++) {
      const dx = list[i].x - x,
        dz = list[i].z - z
      if (dx * dx + dz * dz < d2) return false
    }
    return true
  }

  // 2. Understory shrubs, ferns & reeds — clustered around canopy drip-lines and trail borders.
  const understoryPlaced = []
  const minTrailUnder = site.trailWidth + Math.min(1.1, site.spacing * 0.08)
  for (let i = 0; i < understoryCount; i++) {
    const meta = understoryMeta[i % understoryMeta.length]
    const anchor = canopyPoints[Math.floor(rng() * canopyPoints.length)]
    let placed = null
    for (let attempt = 0; attempt < 48; attempt++) {
      let x, z
      if (site.trailWidth > 0 && attempt < 16 && rng() < 0.38) {
        // Frame the winding trail organically
        z = (rng() * 1.75 - 0.875) * site.radius
        const side = rng() < 0.5 ? -1 : 1
        x = trailCentre(site, z) + side * (minTrailUnder + (0.4 + rng() * 3.2))
      } else if (attempt < 36) {
        // Cluster around a canopy tree's outer drip-line
        const a = rng() * Math.PI * 2
        const d = site.spacing * (0.24 + rng() * 0.56)
        x = anchor.x + Math.cos(a) * d
        z = anchor.z + Math.sin(a) * d
      } else {
        const a = rng() * Math.PI * 2
        const r = Math.sqrt(rng()) * site.radius * 0.95
        x = Math.cos(a) * r
        z = Math.sin(a) * r
      }
      if (Math.hypot(x, z) > site.radius * 0.98) continue
      if (site.trailWidth > 0 && trailDistance(site, x, z) <= minTrailUnder) continue
      if (attempt < 32 && !farEnough(x, z, canopyPoints, Math.min(1.8, site.spacing * 0.14))) continue
      if (attempt < 32 && !farEnough(x, z, understoryPlaced, Math.min(1.4, site.spacing * 0.12)))
        continue
      placed = { x, z }
      break
    }
    if (!placed) {
      const a = rng() * Math.PI * 2
      const r = Math.min(site.radius * 0.92, site.trailWidth + 2 + rng() * site.radius * 0.7)
      placed = { x: Math.cos(a) * r, z: Math.sin(a) * r }
      if (site.trailWidth > 0 && trailDistance(site, placed.x, placed.z) <= site.trailWidth + 0.5)
        placed.x =
          trailCentre(site, placed.z) +
          (placed.x >= trailCentre(site, placed.z) ? 1 : -1) * (site.trailWidth + 1.4)
    }
    understoryPlaced.push(placed)
    const wave = Math.sin(phase + 6.28 * rng())
    const baseBoost = meta.item.kind === 'shrub' ? 1.05 : 1.25
    const scale = baseBoost * (0.78 + rng() * 0.52) * (1 + config.variation * 0.15 * wave)
    const width = scale * (0.9 + rng() * 0.26)
    const warmth = config.variation * (0.08 * signed(rng) + wave * 0.04)
    const value = 0.92 + config.variation * (0.16 * signed(rng) + 0.08 * wave)
    instances.push({
      group: canopyGroupCount + (i % Math.max(1, understoryMeta.length)),
      layer: 'understory',
      model: meta.modelBase,
      x: placed.x,
      y: forestHeight(site, placed.x, placed.z),
      z: placed.z,
      yaw: rng() * Math.PI * 2,
      height: scale,
      width,
      depth: width * (0.92 + rng() * 0.16),
      tint: [value * (1 + warmth), value, value * (1 - warmth * 0.72)],
    })
  }

  // 3. Floor fungi, deadwood logs & cliff rocks — nestled near trunk roots, hollows, and trail edges.
  const floorPlaced = []
  const minTrailFloor = site.trailWidth + 0.35
  let lastFungusSpot = null
  for (let i = 0; i < floorCount; i++) {
    const meta = floorMeta[i % floorMeta.length]
    const isFungus = meta.item.kind === 'fungus' || meta.item.kind === 'moss'
    const isRock = meta.item.kind === 'rock'
    const anchor =
      canopyPoints.length && rng() < 0.72
        ? canopyPoints[Math.floor(rng() * canopyPoints.length)]
        : understoryPlaced.length
          ? understoryPlaced[Math.floor(rng() * understoryPlaced.length)]
          : { x: 0, z: 0 }
    let placed = null
    for (let attempt = 0; attempt < 48; attempt++) {
      let x, z
      if (isFungus && lastFungusSpot && attempt < 12 && rng() < 0.45) {
        // Organic fairy-ring / deadwood colony cluster
        const a = rng() * Math.PI * 2
        const d = 0.55 + rng() * 1.15
        x = lastFungusSpot.x + Math.cos(a) * d
        z = lastFungusSpot.z + Math.sin(a) * d
      } else if (site.trailWidth > 0 && attempt < 18 && rng() < 0.42) {
        // Trailside glowing caps, mossy logs & cliff boulders
        z = (rng() * 1.65 - 0.825) * site.radius
        const side = rng() < 0.5 ? -1 : 1
        x = trailCentre(site, z) + side * (minTrailFloor + (0.25 + rng() * 2.4))
      } else if (attempt < 36) {
        // Nestled near trunk root collar / shaded hollow
        const a = rng() * Math.PI * 2
        const d = (isRock ? 1.8 : 1.05) + rng() * Math.min(4.2, site.spacing * 0.32)
        x = anchor.x + Math.cos(a) * d
        z = anchor.z + Math.sin(a) * d
      } else {
        const a = rng() * Math.PI * 2
        const r = Math.sqrt(rng()) * site.radius * 0.94
        x = Math.cos(a) * r
        z = Math.sin(a) * r
      }
      if (Math.hypot(x, z) > site.radius * 0.98) continue
      if (site.trailWidth > 0 && trailDistance(site, x, z) <= minTrailFloor) continue
      if (attempt < 30 && !farEnough(x, z, canopyPoints, isRock ? 1.5 : 0.9)) continue
      if (attempt < 24 && !farEnough(x, z, floorPlaced, isFungus ? 0.42 : 1.1)) continue
      placed = { x, z }
      break
    }
    if (!placed) {
      const z = (rng() * 1.4 - 0.7) * site.radius
      const side = rng() < 0.5 ? -1 : 1
      placed = {
        x: Math.max(
          -site.radius * 0.9,
          Math.min(site.radius * 0.9, trailCentre(site, z) + side * (minTrailFloor + 0.9 + rng() * 2.0)),
        ),
        z,
      }
    }
    floorPlaced.push(placed)
    if (isFungus) lastFungusSpot = placed
    const wave = Math.sin(phase + 6.28 * rng())
    // Generous human-readable scale on forest floor fungi/molds so bioluminescent caps read cleanly on trail!
    const baseScale = isFungus ? 1.45 + rng() * 1.15 : isRock ? 0.78 + rng() * 0.72 : 0.85 + rng() * 0.55
    const scale = baseScale * (1 + config.variation * 0.14 * wave)
    const width = scale * (0.9 + rng() * 0.24)
    const warmth = config.variation * (0.06 * signed(rng) + wave * 0.035)
    const value = 0.94 + config.variation * (0.14 * signed(rng) + 0.07 * wave)
    instances.push({
      group: canopyGroupCount + understoryMeta.length + (i % Math.max(1, floorMeta.length)),
      layer: 'floor',
      model: meta.modelBase,
      x: placed.x,
      y: forestHeight(site, placed.x, placed.z) - (isRock ? meta.item.height * scale * 0.14 : 0),
      z: placed.z,
      yaw: rng() * Math.PI * 2,
      height: scale,
      width,
      depth: width * (0.9 + rng() * 0.2),
      tint: [value * (1 + warmth), value, value * (1 - warmth * 0.72)],
    })
  }

  return {
    config,
    site,
    models,
    instances,
    s2Biome: {
      id: biome.id,
      label: biome.label,
      shortLabel: biome.shortLabel,
      groundPreset: biome.groundPreset,
      atmosphere: { ...biome.atmosphere },
    },
  }
}

export function planForest(query = {}, options = {}) {
  if (options.s2Biome) {
    const biome = getS2ForestBiome(options.s2Biome)
    if (!biome) throw RangeError('Unknown S2 forest biome: ' + options.s2Biome)
    return planS2Forest(biome, options, query)
  }
  const config = forestSettings({ variant: query?.variant ?? '', ...options })
  const family = Math.floor(config.seed / 100)
  const rng = random(family + 38177)
  const species = palette(
    query,
    options.species,
    Math.min(config.count, config.speciesLimit),
    rng,
    config.variant,
  )
  const site = makeSite(species, config, rng)
  const groupCount = Math.max(species.length, Math.round(Math.sqrt(config.count) * 0.91))
  const points = scatter(site, config, groupCount, rng)
  const groups = points.slice(0, groupCount).map((centre, id) => ({
    ...centre,
    id,
    species: id % species.length,
    sibling: Math.floor(rng() * config.variants),
    warmth: signed(rng) * 0.23,
    stature: 0.95 + signed(rng) * 0.19,
  }))
  const models = species.flatMap((item) => {
    const genes = random(1000003 * family + item.id * 4729 + 983)
    return Array.from({ length: config.variants }, () => ({
      species: item.name,
      ...variantRecipe(item, config.variant),
      ...(item.isTree && config.epiphytes && { epiphytes: config.epiphytes }),
      ...(item.isTree && config.growth && { growth: config.growth }),
      ...(['grass', 'flower', 'crop', 'fern'].includes(item.kind) &&
        config.planes && { planes: config.planes }),
      seed: Math.floor(genes() * 1000000),
    }))
  })
  const instances = populate(points, groups, config, site, rng, species)
  return { config, site, models, instances }
}
