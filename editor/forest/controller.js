import { defaultGround } from './ground.js'
import { grassPresets, groundSettings } from '../../src/ground.js'
import { spanDistance } from '../framing.js'
import { epiphytePanel, epiphytesFromURL } from '../epiphytes.js'
import { growthPanel, growthFromURL } from '../growth.js'
import { forestDefaults, maxForestTrees } from '../../src/forest/plan.js'
import { s2ForestBiomes, s2ForestOrder, defaultS2ForestBiome } from '../../src/forest/s2-forest.js'
import { assembleForest, needsForestAtlas, groundCoverOnly } from '../../src/forest/render.js'
import { plantKind } from '../../src/catalog.js'
import { forestScene, forestView } from './landscape.js'
import { forestNavigation } from './navigation.js'
import { modelCache } from './cache.js'
import { forestGLB, meshletBundle } from './export.js'
import { download } from '../export.js'
import { closeExportMenu } from '../export-menu.js'
import { section, slider, choice, cardOptions } from '../controls.js'
import { svg } from '../icons.js'
import './style.css'

const $ = (id) => document.getElementById(id)
const fields = [
  ['Instances', 'count', 1, 1, maxForestTrees],
  ['Asset limit', 'speciesLimit', 1, 1, 6],
  ['Variants each', 'variants', 1, 1, 3],
  ['Grouping', 'grouping', 0.01, 0, 1],
  ['Variation', 'variation', 0.01, 0, 1],
  ['Spacing', 'spacing', 0.01, 0.6, 2],
  ['Terrain relief', 'relief', 0.01, 0, 1],
]
const quality = {
  mobile: { detail: 0.023, resolution: 128 },
  game: { detail: 0.12, resolution: 256 },
  high: { detail: 0.32, resolution: 256 },
}

const LAYER_LABELS = { canopy: 'Canopy', understory: 'Understory', floor: 'Floor' }
const LAYER_ORDER = { canopy: 0, understory: 1, floor: 2 }

function resolveLayer(plan, model) {
  if (model?.layer && LAYER_LABELS[model.layer]) return model.layer
  const biome = plan.s2Biome?.id ? s2ForestBiomes[plan.s2Biome.id] : null
  if (!biome) return null
  const name = model?.species
  if (biome.layers?.canopy?.species?.includes(name) || biome.canopy?.includes(name)) return 'canopy'
  if (biome.layers?.understory?.species?.includes(name) || biome.understory?.includes(name))
    return 'understory'
  if (biome.layers?.floor?.species?.includes(name) || biome.floor?.includes(name)) return 'floor'
  return null
}

function legend(plan) {
  const counts = new Map()
  const layers = new Map()
  for (const instance of plan.instances) {
    const model = plan.models[instance.model]
    const { species } = model
    counts.set(species, (counts.get(species) || 0) + 1)
    if (plan.s2Biome && !layers.has(species)) layers.set(species, resolveLayer(plan, model))
  }
  const rows = [...counts].sort((a, b) => {
    if (plan.s2Biome) {
      const la = LAYER_ORDER[layers.get(a[0])] ?? 9
      const lb = LAYER_ORDER[layers.get(b[0])] ?? 9
      if (la !== lb) return la - lb
    }
    return b[1] - a[1]
  })
  const total = Math.max(1, plan.instances.length || plan.config.count)
  $('mix').innerHTML = rows
    .map(([name, n]) => {
      const layer = plan.s2Biome ? layers.get(name) : null
      const badge = layer ? `<em class="s2Layer" data-layer="${layer}">${LAYER_LABELS[layer]}</em>` : ''
      return `<div${layer ? ' class="hasLayer"' : ''}><span>${name}</span>${badge}<i style="--share:${(100 * n) / total}%"></i><b>${n}</b></div>`
    })
    .join('')
}

export function forestController({
  openGrass,
  camera,
  controls,
  renderer,
  filters,
  onBuilt,
  setTags,
  syncLibrary,
  notify,
  busy,
  redraw,
}) {
  let ground
  let cache,
    scene,
    forest,
    timer,
    revision = 0,
    view = 'canopy',
    preset = 'game',
    savedPool,
    s2Biome = null
  const config = { ...forestDefaults }
  const growth = growthFromURL(new URLSearchParams(location.search))
  if (growth) config.growth = growth
  const epiphytes = epiphytesFromURL(new URLSearchParams(location.search))
  if (epiphytes) config.epiphytes = epiphytes
  const planes = new URLSearchParams(location.search).get('planes')
  if (cardOptions.some(([key]) => key === planes)) config.planes = planes
  const navigation = forestNavigation(camera, controls, renderer.domElement, redraw)
  const seed = $('forestSeed')
  const scaleMenu = $('viewScale')

  // Mount the "S2 Curated Forest Scenes" selector strip right below .forestIntro
  const s2Section = document.createElement('div')
  s2Section.className = 's2ForestScenes'
  s2Section.innerHTML =
    '<div class="s2ForestHead"><h3>S2 Curated Forest Scenes</h3><small id="s2ForestBadge">S2 Only</small></div>' +
    '<p class="s2ForestSub" id="s2ForestSubtitle">Curated multi-layer canopy, understory &amp; floor assets.</p>' +
    '<div class="s2ForestGrid" role="group" aria-label="S2 curated forest scenes"></div>'
  const s2Grid = s2Section.querySelector('.s2ForestGrid')
  const s2Badge = s2Section.querySelector('#s2ForestBadge')
  const s2Subtitle = s2Section.querySelector('#s2ForestSubtitle')
  const s2Buttons = []
  for (const id of s2ForestOrder) {
    const biome = s2ForestBiomes[id]
    if (!biome) continue
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.s2Forest = id
    btn.title = biome.label ?? id
    btn.textContent = biome.shortLabel ?? (biome.label ? biome.label.split('·')[0].trim() : id)
    btn.setAttribute('aria-pressed', 'false')
    btn.onclick = () => setBiome(id)
    s2Grid.append(btn)
    s2Buttons.push(btn)
  }
  const manualBtn = document.createElement('button')
  manualBtn.type = 'button'
  manualBtn.dataset.s2Forest = ''
  manualBtn.title = 'Build forest manually from Asset Library filters and tags'
  manualBtn.textContent = 'Library filter (manual)'
  manualBtn.setAttribute('aria-pressed', 'true')
  manualBtn.onclick = () => setBiome(null)
  s2Grid.append(manualBtn)
  s2Buttons.push(manualBtn)
  const forestIntro = document.querySelector('#forestPanel .forestIntro')
  if (forestIntro) forestIntro.after(s2Section)
  else $('forestPanel')?.prepend(s2Section)

  function syncS2SceneUi() {
    const active = s2Biome && s2ForestBiomes[s2Biome] ? s2Biome : ''
    for (const btn of s2Buttons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.s2Forest === active))
    }
    if (active) {
      const biome = s2ForestBiomes[active]
      s2Badge.textContent = 'S2 Curated'
      s2Subtitle.textContent = biome.label ?? active
    } else {
      s2Badge.textContent = 'Manual'
      s2Subtitle.textContent = 'Using Asset Library filters, tags & species mix below.'
    }
  }

  function applyS2BiomeDefaults(biomeId, overrideSeed, overrideCount) {
    const biome = s2ForestBiomes[biomeId]
    if (!biome) return
    s2Biome = biomeId
    savedPool = undefined
    ground = undefined
    if (biome.defaults) Object.assign(config, biome.defaults)
    config.s2Biome = biomeId
    if (overrideSeed != null && /^\d{1,6}$/.test(String(overrideSeed))) config.seed = +overrideSeed
    if (
      overrideCount != null &&
      /^\d+$/.test(String(overrideCount)) &&
      +overrideCount >= 1 &&
      +overrideCount <= maxForestTrees
    )
      config.count = +overrideCount
    seed.value = config.seed
    syncS2SceneUi()
  }

  function setBiome(biomeId) {
    if (biomeId && Object.hasOwn(s2ForestBiomes, biomeId)) {
      applyS2BiomeDefaults(biomeId)
    } else {
      s2Biome = null
      delete config.s2Biome
      ground = undefined
      syncS2SceneUi()
    }
    if (cache) {
      panel()
      schedule(0)
    }
    return s2Biome
  }
  // Forest scale is independent of the specimen. Keep the current trail
  // or canopy target and flight direction when selecting a world span.
  let fixedSpan
  function setScale(span) {
    if (!span) return frame('overview')
    if (!forest) return
    const distance = spanDistance(camera, camera.aspect, span)
    fixedSpan = span
    camera.position.sub(controls.target).setLength(distance).add(controls.target)
    camera.near = Math.min(camera.near, distance * 0.01)
    camera.far = Math.max(camera.far, distance + forest.plan.site.radius * 5)
    camera.updateProjectionMatrix()
    controls.minDistance = Math.min(controls.minDistance, distance * 0.25)
    controls.maxDistance = Math.max(controls.maxDistance, distance * 2)
    if (controls.enabled) controls.update()
    navigation.sync()
    redraw()
  }
  function frame(mode = view) {
    view = mode
    fixedSpan = undefined
    scaleMenu.value = mode === 'overview' ? '0' : 'custom'
    scaleMenu.disabled = !forest
    for (const btn of document.querySelectorAll('[data-forest-view]'))
      btn.setAttribute('aria-pressed', String(btn.dataset.forestView === mode))
    if (!forest) return
    controls.target.copy(forestView(forest, camera, view))
    controls.minDistance = Math.min(0.24, forest.plan.site.spacing * 0.2)
    controls.maxDistance = Math.max(
      camera.position.distanceTo(controls.target) * 2,
      forest.plan.site.radius * 5,
    )
    if (controls.enabled) controls.update()
    navigation.frame(forest.plan.site, view)
    redraw()
  }
  function updateCounts() {
    const entry = (icon, n, label) =>
      `<span>${svg(icon)}<strong>${n.toLocaleString('en-US')}</strong> ${label}</span>`
    const { trees, triangles, drawCalls } = forest.stats
    $('stats').innerHTML =
      entry('Trees', trees, 'instances') +
      entry('Triangle', triangles, 'tris') +
      entry('Boxes', drawCalls, 'draws')
  }
  function showStats(time) {
    updateCounts()
    const { meshlets } = forest.stats
    $('timing').textContent = Math.round(time) + ' ms build'
    $('timing').title = meshlets.toLocaleString() + ' instanced meshlets'
    $('status').textContent = 'Forest'
    $('forestInfo').textContent =
      new Set(forest.plan.instances.map((item) => item.model)).size +
      (forest.updateLOD ? ' models · Auto LOD · ' : ' shared models · ') +
      (forest.plan.site.radius * 2).toFixed(forest.plan.site.radius < 1 ? 2 : 0) +
      ' m across'
  }
  function disposeScene() {
    forest?.dispose()
    scene?.dispose()
    scene = forest = null
  }
  function schedule(delay = 120) {
    if (!cache) return
    clearTimeout(timer)
    const id = ++revision
    cache.cancel()
    busy(true)
    $('busy').textContent = 'Planning forest'
    for (const id of ['forestBuffers', 'forestGLB', 'save', 'snap']) $(id).disabled = true
    timer = setTimeout(async () => {
      const start = performance.now()
      try {
        const { tags, species, variant, kind } = filters()
        config.variant = variant
        syncS2SceneUi()
        $('forestGrowth').parentElement.hidden = s2Biome
          ? false
          : !(savedPool ?? species).some((name) => plantKind[name] === 'tree')
        $('forestEpiphytes').parentElement.hidden = $('forestGrowth').parentElement.hidden
        for (const btn of document.querySelectorAll('[data-biome]'))
          btn.setAttribute(
            'aria-pressed',
            String(
              !s2Biome &&
                (btn.dataset.biome
                  ? tags.length === 1 && tags[0] === btn.dataset.biome
                  : !tags.length && !kind && !variant),
            ),
          )
        const planOptions = { ...config, species: savedPool ?? species }
        if (s2Biome) planOptions.s2Biome = s2Biome
        else delete planOptions.s2Biome
        const plan = await cache.plan(tags, planOptions)
        if (id !== revision) return
        const models = await cache.load(
          plan,
          quality[preset],
          (i, n) => ($('busy').textContent = 'Growing model ' + i + ' / ' + n),
        )
        if (id !== revision) return
        const atlases = needsForestAtlas(plan)
          ? await cache.bake(
              renderer,
              models,
              (i, n) => ($('busy').textContent = 'Baking distant assets ' + i + ' / ' + n),
            )
          : null
        if (id !== revision) return
        const previous = forest?.plan
        // Within a seed family, wind, tint and tree size can change without
        // invalidating the trail, grass, contact shade or shadow target.
        if (
          previous &&
          previous.s2Biome?.id === plan.s2Biome?.id &&
          previous.site.phase === plan.site.phase &&
          previous.site.rockOnly === plan.site.rockOnly &&
          groundCoverOnly(previous) === groundCoverOnly(plan) &&
          previous.site.radius === plan.site.radius &&
          ['count', 'spacing', 'grouping', 'trail', 'relief', 'speciesLimit'].every(
            (key) => previous.config[key] === plan.config[key],
          )
        ) {
          scene.remove(forest)
          forest.dispose()
        } else disposeScene()
        cache.retain(models)
        forest = assembleForest(plan, models, atlases)
        scene ??= forestScene(forest, ground)
        scene.add(forest)
        if (
          !previous ||
          previous.site.radius !== plan.site.radius ||
          previous.site.phase !== plan.site.phase ||
          previous.site.amplitude !== plan.site.amplitude
        )
          frame()
        legend(plan)
        showStats(performance.now() - start)
        for (const id of ['forestBuffers', 'forestGLB', 'save', 'snap']) $(id).disabled = false
        onBuilt()
      } catch (error) {
        if (id !== revision) return
        disposeScene()
        scaleMenu.disabled = true
        cache.retain([])
        $('mix').textContent = ''
        $('stats').textContent = $('timing').textContent = ''
        $('forestInfo').textContent = error.message
        notify(error.message)
      } finally {
        if (id === revision) {
          syncLibrary()
          renderer.shadowMap.needsUpdate = true
          busy(false)
          redraw()
        }
      }
    }, delay)
  }
  function setGround(settings) {
    ground = settings ? groundSettings(settings) : undefined
    if (scene && forest) {
      scene.setGround(forest.plan, ground)
      renderer.shadowMap.needsUpdate = true
      redraw()
      onBuilt()
    }
    panel()
  }
  function panel() {
    const root = $('forestFields')
    root.replaceChildren()
    seed.value = config.seed
    const layout = section(root, 'Distribution', 'Waypoints')
    choice(layout, 'Ground cards', config.planes, [['', 'Preset default'], ...cardOptions], (v) => {
      config.planes = v
      schedule()
    })
    for (const [label, key, step, min, max] of fields) {
      slider(layout, label, key, step, '', config, [min, max], (v) => {
        config[key] = v
        schedule(key === 'count' ? 250 : 120)
      })
      if (key === 'count') {
        const row = layout.lastElementChild
        row.classList.add('treeCount')
        const number = row.querySelector('input[type=number]')
        number.id = 'forestCount'
        number.title = 'Enter an exact tree count from 1 to 100,000'
        const presets = document.createElement('div')
        presets.className = 'countPresets'
        for (const n of [100, 1000, 10000, 50000, maxForestTrees]) {
          const button = document.createElement('button')
          button.textContent = n >= 1000 ? n / 1000 + 'k' : n
          button.title = n.toLocaleString('en-US') + ' instances'
          button.onclick = () => {
            number.value = n
            number.onchange()
          }
          presets.append(button)
        }
        layout.append(presets)
      }
    }
    choice(
      layout,
      'Path',
      config.trail,
      [
        [true, 'Winding trail'],
        [false, 'None'],
      ],
      (v) => {
        config.trail = v
        schedule()
      },
    )
    choice(
      layout,
      'Geometry',
      preset,
      [
        ['mobile', 'Mobile · low poly'],
        ['game', 'Game'],
        ['high', 'High detail'],
      ],
      (v) => {
        preset = v
        schedule()
      },
    )
    const surface = section(root, 'Grass and ground', 'Leaf')
    choice(
      surface,
      'Surface',
      ground?.preset ?? 'auto',
      [['auto', 'Automatic'], ...Object.entries(grassPresets).map(([key, item]) => [key, item.name])],
      (value) => setGround(value === 'auto' ? null : { preset: value, seed: config.seed }),
    )
    const edit = document.createElement('button')
    edit.className = 'grassLaunch'
    edit.textContent = 'Edit grass tile and soil'
    edit.onclick = () => {
      if (forest) openGrass(ground ?? defaultGround(forest.plan))
      else notify('Wait for forest generation to finish.')
    }
    surface.append(edit)
    epiphytePanel(root, config, { forest: true, change: (done) => schedule(done ? 0 : 280) })
    growthPanel(root, config, { forest: true, change: (done) => schedule(done ? 0 : 280) })
  }
  function changeSeed(value) {
    config.seed = value
    seed.value = value
    schedule()
  }
  seed.onchange = () => changeSeed(seed.value && seed.checkValidity() ? +seed.value : config.seed)
  $('related').onclick = () => changeSeed(config.seed % 100 === 99 ? config.seed - 99 : config.seed + 1)
  $('newLayout').onclick = () => changeSeed((config.seed + 100) % 1000000)
  for (const btn of document.querySelectorAll('[data-forest-view]'))
    btn.onclick = () => frame(btn.dataset.forestView)
  for (const btn of document.querySelectorAll('[data-biome]'))
    btn.onclick = () => {
      if (s2Biome) {
        s2Biome = null
        delete config.s2Biome
        ground = undefined
        syncS2SceneUi()
      }
      setTags(btn.dataset.biome ? [btn.dataset.biome] : [])
    }
  $('forestBuffers').onclick = () => {
    closeExportMenu()
    try {
      download(meshletBundle(forest), 'forest-' + config.seed + '-meshlets.zip')
    } catch (error) {
      notify(error.message)
    }
  }
  $('forestGLB').onclick = async () => {
    closeExportMenu()
    if (!forest || $('forestGLB').disabled || document.body.inert) return
    $('forestGLB').disabled = true
    document.body.inert = true
    notify('Preparing forest GLB…', true)
    try {
      const data = await forestGLB(forest, {
        ground: scene.getObjectByName('Ground'),
        progress: (i, n) => notify('Preparing forest model ' + i + ' / ' + n + '…', true),
      })
      download(data, 'forest-' + config.seed + '.glb')
      notify('Forest GLB exported')
    } catch (error) {
      notify('Forest GLB export failed. ' + error.message)
    } finally {
      $('forestGLB').disabled = false
      document.body.inert = false
    }
  }
  const api = {
    get active() {
      return !!cache
    },
    get scene() {
      return scene
    },
    get forest() {
      return forest
    },
    get moving() {
      return navigation.moving
    },
    update: navigation.update,
    setScale,
    resize() {
      if (fixedSpan) setScale(fixedSpan)
    },
    orbitChanged() {
      if (
        fixedSpan &&
        Math.abs(controls.getDistance() - spanDistance(camera, camera.aspect, fixedSpan)) > 1e-6
      ) {
        fixedSpan = undefined
        scaleMenu.value = 'custom'
      }
    },
    setGround,
    setBiome,
    getBiome: () => s2Biome,
    isS2Forest: () => Boolean(forest?.plan?.s2Biome),
    render(time = 0, wind = 0, draw) {
      if (!scene) {
        renderer.clear()
        return
      }
      const r = forest.plan.site.radius
      const offset = Math.max(0, camera.position.length() - 1.65 * r)
      const atmo = forest.plan.s2Biome?.atmosphere
      scene.fog.near = (atmo?.fogNearMul ?? 0.75) * r + offset
      scene.fog.far = (atmo?.fogFarMul ?? 3.45) * r + offset
      if (forest.updateLOD?.(camera)) updateCounts()
      scene.updateGround(camera, time, wind)
      if (draw) draw(scene, camera)
      else renderer.render(scene, camera)
    },
    get name() {
      return (s2Biome ? 's2-' + s2Biome + '-' : 'forest-') + config.seed
    },
    frame,
    filtersChanged() {
      savedPool = undefined
      if (s2Biome) {
        s2Biome = null
        delete config.s2Biome
        ground = undefined
        syncS2SceneUi()
      }
      schedule()
    },
    enter(file, initialSeed, initialCount) {
      ground = file?.ground
      const urlParams = new URLSearchParams(location.search)
      const urlBiome = urlParams.get('s2Biome')
      if (file) {
        const { tags, species, preset: qualityName, config: settings } = file
        delete config.epiphytes
        delete config.growth
        delete config.s2Biome
        Object.assign(config, settings)
        preset = qualityName
        s2Biome =
          settings?.s2Biome && Object.hasOwn(s2ForestBiomes, settings.s2Biome) ? settings.s2Biome : null
        setTags(tags, settings.variant, file.plantKind)
        savedPool = s2Biome ? undefined : species
      } else {
        const { tags, kind, variant } = filters()
        const hasSearch = Boolean($('search')?.value?.trim())
        const catVal = $('category')?.value ?? ''
        const hasCategory = Boolean(catVal && catVal !== 's2All')
        const hasUrlFilter =
          urlParams.has('tags') || urlParams.has('species') || urlParams.has('collection')
        if (urlBiome && Object.hasOwn(s2ForestBiomes, urlBiome)) {
          applyS2BiomeDefaults(urlBiome, initialSeed, initialCount)
        } else if (!tags.length && !kind && !variant && !hasSearch && !hasCategory && !hasUrlFilter) {
          applyS2BiomeDefaults(defaultS2ForestBiome, initialSeed, initialCount)
        } else {
          s2Biome = null
          delete config.s2Biome
          if (initialSeed != null && /^\d{1,6}$/.test(initialSeed)) config.seed = +initialSeed
          if (/^\d+$/.test(initialCount) && +initialCount >= 1 && +initialCount <= maxForestTrees)
            config.count = +initialCount
        }
      }
      syncS2SceneUi()
      cache ??= modelCache()
      document.body.classList.add('forest')
      $('forest').classList.add('active')
      $('mesh').classList.remove('active')
      $('status').textContent = 'Forest'
      $('stats').textContent = $('timing').textContent = ''
      panel()
      navigation.enter()
      const start = urlParams.get('start')
      frame(['trail', 'overview'].includes(start) ? start : 'canopy')
      schedule(0)
    },
    project() {
      if (!forest || $('save').disabled) return null
      const { tags, species, kind } = filters()
      return {
        kind: 'treegen-forest',
        plantKind: kind,
        version: 1,
        tags,
        species: savedPool ?? species,
        config: { ...config, ...(s2Biome ? { s2Biome } : {}) },
        ...(ground && { ground: { ...ground } }),
        preset,
      }
    },
    exit() {
      ++revision
      clearTimeout(timer)
      navigation.exit()
      scaleMenu.disabled = false
      cache.dispose()
      cache = savedPool = null
      s2Biome = null
      delete config.s2Biome
      syncS2SceneUi()
      disposeScene()
      document.body.classList.remove('forest')
      $('forest').classList.remove('active')
      $('forestInfo').textContent = $('mix').textContent = ''
      $('save').disabled = $('snap').disabled = false
      $('busy').textContent = 'Generating'
      $('timing').textContent = ''
      $('timing').title = ''
      busy(false)
      camera.fov = 28
      syncLibrary()
    },
  }
  window.__s2Forest = {
    setBiome: (id) => setBiome(id),
    getBiome: () => s2Biome,
    frame: (mode) => frame(mode),
    listBiomes: () => [...s2ForestOrder],
    getMix: () =>
      forest?.plan
        ? [...new Set(forest.plan.instances.map((i) => forest.plan.models[i.model].species))]
        : [],
  }
  return api
}
