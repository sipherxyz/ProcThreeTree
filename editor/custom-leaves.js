import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { createLeafInstances } from '../src/leaf-transforms.js'
import { createMeshLOD, planTreeLODs } from '../src/lod.js'
import { customLeafGLB, download } from './export.js'
import { leafDocument } from './leaf-files.js'
import { drawnLeaf, importLeaf } from './leaf-shape.js'
import { meshPreview } from './mesh-preview.js'
import { svg } from './icons.js'
import './custom-leaves.css'

const initialProfile = () =>
  Array.from({ length: 17 }, (_, i) => 0.83 * Math.sin((i / 16) * Math.PI) ** 0.78 * (1.2 - i / 40))

// Keep the replacement preview separate from the editable source and its undo history.
export function customLeaves(tree, options, filename) {
  const dialog = document.createElement('dialog')
  dialog.id = 'leafStudio'
  dialog.setAttribute('aria-labelledby', 'leafStudioTitle')
  dialog.innerHTML = `
    <div class="studyHeader">
      <div><small></small><h2 id="leafStudioTitle">Custom leaves</h2></div>
      <button data-ref="close" aria-label="Close custom leaves">${svg('X')}</button>
    </div>
    <div class="leafWorkspace">
      <div class="leafStage">
        <div class="leafOrbit" data-ref="orbit"></div>
        <div class="leafLevel">
          <select data-ref="level" aria-label="Mesh level"></select>
          <span data-ref="stats"></span>
        </div>
      </div>
      <div class="leafControls">
        <div class="leafRow"><strong>Blade outline</strong><button data-ref="reset">Reset</button></div>
        <canvas data-ref="outline" width="560" height="420" aria-label="Draw the blade edge on either side of the midrib"></canvas>
        <p>Drag along one edge from base to tip. The opposite edge mirrors your stroke.</p>
        <label>Fold <input data-ref="fold" type="range" min="0" max="0.55" step="0.01" value="0.22"></label>
        <label>Leaf colour <input data-ref="tint" type="color"></label>
        <input data-ref="file" type="file" hidden accept=".obj,.glb">
        <button data-ref="load">${svg('Box')} Import leaf · GLB / OBJ</button>
        <p data-ref="hint">The first mesh is fitted to each leaf. Point the tip along +Y and the width along X. The preview uses the colour above.</p>
      </div>
    </div>
    <div class="leafActions">
      <button data-ref="json">Transforms · JSON</button>
      <button data-ref="leaf">Leaf · GLB</button>
      <button data-ref="save" class="primary">${svg('Download')} Tree · GLB</button>
    </div>`
  const el = (id) => dialog.querySelector('[data-ref="' + id + '"]')
  const select = el('level'),
    canvas = el('outline'),
    ctx = canvas.getContext('2d')
  const hint = el('hint'),
    initialHint = hint.textContent
  const plan = planTreeLODs(tree, options)
  const levels = plan.levels.filter((l) => !l.impostor)
  for (const { level } of levels) select.add(new Option('LOD ' + level, level))
  const start = levels.find((l) => l.leaves < 30000) ?? levels.at(-1)
  select.value = start.level
  dialog.querySelector('small').textContent = tree.recipe.species + ' · ' + plan.profile
  document.body.append(dialog)
  dialog.showModal()
  const view = meshPreview(el('orbit'))
  const group = new Group()
  const mat = new MeshStandardMaterial({ color: tree.recipe.leaf, roughness: 0.75, side: DoubleSide })
  el('tint').value = '#' + mat.color.getHexString()
  let profile = initialProfile(),
    shape,
    instances,
    model,
    previous
  function draw() {
    const { width: w, height: h } = canvas
    ctx.clearRect(0, 0, w, h)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#84968b38'
    for (let i = 1; i < 12; i++) {
      ctx.beginPath()
      ctx.moveTo(0, (i * h) / 12)
      ctx.lineTo(w, (i * h) / 12)
      ctx.stroke()
    }
    ctx.beginPath()
    for (const side of [1, -1])
      for (let i = 0; i < profile.length; i++) {
        const j = side === 1 ? i : profile.length - 1 - i
        ctx.lineTo(w / 2 + side * profile[j] * w * 0.45, h - 22 - (j * (h - 44)) / (profile.length - 1))
      }
    ctx.closePath()
    ctx.fillStyle = el('tint').value
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(w / 2, 12)
    ctx.lineTo(w / 2, h - 12)
    ctx.strokeStyle = '#c6d1ad'
    ctx.lineWidth = 4
    ctx.stroke()
  }
  function updateStats() {
    const count = instances.leafIds.length
    const triangles = (shape.index?.count ?? shape.attributes.position.count) / 3
    // Bound preview work on high-poly imports. Export keeps the whole selected LOD.
    instances.count = Math.min(count, Math.max(1, Math.floor(4000000 / triangles)))
    el('stats').textContent =
      (instances.count < count ? instances.count.toLocaleString() + ' shown of ' : '') +
      count.toLocaleString() +
      ' instances'
    el('save').disabled = !count
    if (!count) hint.textContent = 'This level has no leaf or shoot attachments.'
  }
  function replaceShape(next, fromFile = false) {
    shape?.dispose()
    shape = next
    el('fold').disabled = fromFile
    canvas.hidden = fromFile
    canvas.nextElementSibling.hidden = fromFile
    if (instances) {
      instances.geometry = shape
      instances.boundingSphere = null
      updateStats()
      view.render()
    }
  }
  function rebuild() {
    group.clear()
    instances?.dispose()
    if (model && model !== tree) model.dispose()
    const { factor } = levels[select.selectedIndex]
    model = factor === 1 ? tree : createMeshLOD(tree, factor)
    instances = createLeafInstances(model, shape, mat)
    instances.name = 'Custom leaves'
    group.add(model.children[0].clone(false), instances)
    updateStats()
    view.show({ object: group, bounds: tree.bounds })
  }
  function redraw() {
    draw()
    const fold = el('fold')
    fold.style.setProperty('--pct', (100 * fold.value) / fold.max + '%')
    replaceShape(drawnLeaf(profile, +fold.value))
  }
  function stroke(e) {
    const rect = canvas.getBoundingClientRect()
    const x = Math.min(1, Math.abs((e.clientX - rect.left) / rect.width - 0.5) / 0.45)
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height
    const i = Math.max(
      1,
      Math.min(
        profile.length - 2,
        Math.round(((canvas.height - 22 - y) / (canvas.height - 44)) * (profile.length - 1)),
      ),
    )
    if (previous && previous.i !== i) {
      for (let j = Math.min(i, previous.i); j <= Math.max(i, previous.i); j++)
        profile[j] = previous.x + ((x - previous.x) * (j - previous.i)) / (i - previous.i)
    } else profile[i] = x
    previous = { i, x }
    draw()
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    stroke(e)
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) stroke(e)
  }
  canvas.onlostpointercapture = () => {
    previous = null
    redraw()
  }
  el('reset').onclick = () => {
    profile = initialProfile()
    el('fold').value = el('fold').defaultValue
    hint.textContent = initialHint
    redraw()
  }
  el('fold').oninput = redraw
  el('tint').oninput = () => {
    mat.color.set(el('tint').value)
    draw()
    view.render()
  }
  select.onchange = rebuild
  el('close').onclick = () => dialog.close()
  el('load').onclick = () => el('file').click()
  async function perform(task) {
    dialog.inert = true
    try {
      await task()
    } catch (error) {
      hint.textContent = error.message
    } finally {
      dialog.inert = false
    }
  }
  el('file').onchange = () =>
    perform(async () => {
      const file = el('file').files[0]
      if (!file) return
      el('file').value = ''
      const geometry = await importLeaf(file)
      if (!dialog.open) return geometry.dispose()
      hint.textContent = file.name + ' · First mesh. Reset to draw a new leaf.'
      replaceShape(geometry, true)
    })
  el('json').onclick = () =>
    perform(() => download(JSON.stringify(leafDocument(tree, options)), filename + '-leaves.json'))
  el('leaf').onclick = () =>
    perform(async () => {
      const data = await new GLTFExporter().parseAsync(new Mesh(shape, mat), { binary: true })
      download(data, filename + '-leaf.glb')
    })
  el('save').onclick = () =>
    perform(async () => {
      const data = await customLeafGLB(model, instances)
      download(data, filename + '-custom-lod' + select.value + '.glb')
    })
  dialog.oncancel = (e) => {
    if (dialog.inert) e.preventDefault()
  }
  dialog.onclose = () => {
    view.dispose()
    instances?.dispose()
    mat.dispose()
    shape?.dispose()
    if (model && model !== tree) model.dispose()
    dialog.remove()
  }
  redraw()
  rebuild()
}

export const ATLAS_CHANNELS = Object.freeze([
  ['albedo', 'Albedo'],
  ['normal', 'Normal'],
  ['orm', 'ORM'],
])

let atlasSeq = 0

// Prototype toJSON keeps undo snapshots (JSON.stringify in app.js) and localStorage
// O(1) while structuredClone / worker.postMessage cleanly clones own data/width/height.
const atlasSlotProto = {
  toJSON() {
    return { id: this.id, width: this.width, height: this.height, name: this.name }
  },
}

function decodeImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(Error('Could not decode image: ' + (file.name || 'file')))
    }
    img.src = url
  })
}

/**
 * Decode an uploaded PNG/JPG/WebP file into a Worker-safe RGBA8 custom PBR atlas slot
 * matching src/maps.js (`{ data: Uint8Array, width, height, thumbUrl, name, id }`).
 */
export async function loadAtlasImageFile(file, { maxSize = 4096 } = {}) {
  if (!file) throw Error('No image file selected')
  let source = null
  let closeBitmap = false
  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file)
      closeBitmap = true
    } else {
      source = await decodeImageElement(file)
    }
    const rawW = source.naturalWidth ?? source.width
    const rawH = source.naturalHeight ?? source.height
    if (!rawW || !rawH) throw Error('Image has invalid dimensions')
    const scale = Math.min(1, maxSize / Math.max(rawW, rawH))
    const width = Math.max(1, Math.round(rawW * scale))
    const height = Math.max(1, Math.round(rawH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(source, 0, 0, width, height)
    const rgba = ctx.getImageData(0, 0, width, height).data
    // Copy into plain Uint8Array for fast structured cloning to Web Worker
    const data = new Uint8Array(rgba.buffer.slice(0))

    // Build a lightweight 96x96 thumbnail DataURL for snappy Inspector rendering
    const thumbCanvas = document.createElement('canvas')
    const thumbSize = 96
    thumbCanvas.width = thumbSize
    thumbCanvas.height = thumbSize
    const tctx = thumbCanvas.getContext('2d')
    tctx.drawImage(canvas, 0, 0, thumbSize, thumbSize)
    const thumbUrl = thumbCanvas.toDataURL('image/png')

    return Object.assign(Object.create(atlasSlotProto), {
      data,
      width,
      height,
      thumbUrl,
      name: file.name || 'custom-map',
      id: `${++atlasSeq}:${width}x${height}:${file.size || data.byteLength}:${file.lastModified || 0}`,
    })
  } finally {
    if (closeBitmap && source?.close) source.close()
  }
}

export function hasCustomAtlas(atlas) {
  if (!atlas || typeof atlas !== 'object') return false
  return ATLAS_CHANNELS.some(([key]) => Boolean(atlas[key]))
}

export function formatAtlasResolution(atlas) {
  if (!hasCustomAtlas(atlas)) return 'Procedural'
  let maxW = 0,
    maxH = 0,
    count = 0
  for (const [key] of ATLAS_CHANNELS) {
    const slot = atlas[key]
    if (!slot) continue
    count++
    const w = slot.width ?? slot.naturalWidth ?? slot.image?.width ?? 0
    const h = slot.height ?? slot.naturalHeight ?? slot.image?.height ?? 0
    if (w * h > maxW * maxH) {
      maxW = w
      maxH = h
    }
  }
  const dims = maxW && maxH ? `${maxW}×${maxH}` : 'Custom'
  return `${dims} · ${count}/3`
}

export function atlasCacheSignature(atlas) {
  if (!hasCustomAtlas(atlas)) return ''
  return ATLAS_CHANNELS.map(([key]) => {
    const slot = atlas[key]
    if (!slot) return ''
    if (typeof slot === 'string') return `${key}:${slot.length}:${slot.slice(0, 24)}:${slot.slice(-16)}`
    return `${key}:${slot.id ?? `${slot.width || 0}x${slot.height || 0}`}`
  })
    .filter(Boolean)
    .join(',')
}
