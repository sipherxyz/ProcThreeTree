// Import GLB fixture: drop models on the viewport, browse them and compare with a species.
// Set SAMPLES to a folder of .glb files to import those as well. They are never committed.
const report = (name, body) => fetch('/' + name, { method: 'POST', body })
window.onerror = (message, url, line, col, error) =>
  report('result', 'FAIL ' + message + ' ' + error?.stack)
window.onunhandledrejection = (e) => report('result', 'FAIL ' + String(e.reason))
console.error = (...args) => report('result', 'FAIL ' + args.join(' '))

// A 1 x 2 m quad with no materials or textures.
function quad(uri, material) {
  const bytes = new Uint8Array(60)
  new Float32Array(bytes.buffer, 0, 12).set([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0])
  new Uint16Array(bytes.buffer, 48, 6).set([0, 1, 2, 0, 2, 3])
  return {
    asset: { version: '2.0' },
    ...(material !== undefined && { materials: [{ name: 'plain' }] }),
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material }] }],
    buffers: [
      {
        byteLength: 60,
        uri: uri ?? 'data:application/octet-stream;base64,' + btoa(String.fromCharCode(...bytes)),
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 48 },
      { buffer: 0, byteOffset: 48, byteLength: 12 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 0] },
      { bufferView: 1, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  }
}

window.addEventListener('load', async () => {
  const el = (id) => document.getElementById(id)
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const frame = () => new Promise(requestAnimationFrame)
  const idle = async () => {
    for (let i = 0; i < 4; i++) await frame()
    while (!el('busy').hidden) await frame()
  }
  const until = async (test, msg) => {
    for (let i = 0; i < 600 && !test(); i++) await frame()
    check(test(), msg + ' · ' + el('toast').innerText)
  }
  const drop = (file) => {
    const data = new DataTransfer()
    data.items.add(file)
    el('stage').dispatchEvent(
      new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }),
    )
  }
  const text = (id) => el(id).innerText
  await idle()
  check(el('importGlb') && el('glbFile').accept === '.glb,.gltf', 'Import button')

  drop(new File([JSON.stringify(quad())], 'quad.gltf'))
  await until(() => el('status').textContent === 'Imported', 'Imported status')
  check(document.querySelector('#trees .libraryGroup')?.textContent === 'Imported', 'Imported group')
  const item = () => document.querySelector('#trees .tree.imported')
  check(item().classList.contains('selected') && item().innerText.includes('quad'), 'Imported item')
  check(
    text('name') === 'quad' && text('latin').includes('2.00 m'),
    'Imported identity ' + text('latin'),
  )
  check(
    /\b2\s+tris/.test(text('stats')) && /\b0\s+materials/.test(text('stats')),
    'Stats ' + text('stats'),
  )
  check(text('toast').includes('No materials in file'), 'Missing materials note')

  for (const view of ['listView', 'detailView', 'gridView']) {
    el(view).click()
    await frame()
    check(item(), 'Imported item in ' + view)
    if (view === 'detailView')
      check(item().querySelector('.cell.height')?.innerText.includes('2.00 m'), 'Imported details')
  }

  el('glb').click()
  await frame()
  check(text('toast').includes('Exports use TreeGen assets'), 'Export guard')

  el('compare').click()
  await until(() => !el('comparison').hidden, 'Comparison opened')
  await idle()
  const pinned = text('pinLabel')
  check(pinned.includes('quad') && pinned.includes('2.00 m') && pinned.includes('No materials'), pinned)
  document.querySelector('#trees .tree:not(.imported)').click()
  await idle()
  await until(() => /textures/.test(text('liveLabel')), 'Species pane stats')
  const species = text('liveLabel')
  check(/ m · [\d,]+ tris · \d+ materials? · \d+ textures?/.test(species), 'Species pane ' + species)
  check(!el('comparison').hidden, 'Comparison closed after selecting a species')
  item().click()
  await until(() => text('liveLabel').includes('quad'), 'Imported model as B')
  el('viewScale').value = '4'
  el('viewScale').dispatchEvent(new Event('change'))
  el('trueScale').click()
  await idle()
  el('closeCompare').click()
  await idle()
  check(el('comparison').hidden && el('status').textContent === 'Imported', 'Close comparison')

  drop(new File([JSON.stringify(quad('quad.bin'))], 'external.gltf'))
  await until(() => text('toast').includes('external files'), 'External glTF refused')

  drop(new File([JSON.stringify(quad(undefined, 0))], 'plain.gltf'))
  await until(() => text('name') === 'plain', 'Material without textures')
  check(
    /\b1\s+materials/.test(text('stats')) && text('toast').includes('No textures in file'),
    'No textures note',
  )

  const samples = []
  let names = []
  try {
    names = JSON.parse(await (await fetch('/samples')).text())
  } catch {}
  for (const name of names) {
    const bytes = await (await fetch('/samples/' + encodeURIComponent(name))).arrayBuffer()
    drop(new File([bytes], name))
    const base = name.replace(/\.glb$/i, '')
    await until(() => text('name') === base && el('status').textContent === 'Imported', 'Sample ' + name)
    samples.push(base + ': ' + text('latin').replace('Imported model · ', '') + ' · ' + text('toast'))
  }
  if (names.length) {
    el('compare').click()
    await until(() => !el('comparison').hidden, 'Sample comparison')
    const items = [...document.querySelectorAll('#trees .tree.imported')]
    const other = items.find((b) => !b.classList.contains('selected') && b.innerText.includes('_'))
    const label = other.innerText.split('\n')[0]
    other.click()
    await until(() => text('liveLabel').includes(label), 'Sample B')
    el('trueScale').click()
    await idle()
    samples.push(
      'A ' + text('pinLabel').replace(/\n/g, ' '),
      'B ' + text('liveLabel').replace(/\n/g, ' '),
    )
    // Save the comparison view as dist/test/import-compare.png.
    const create = URL.createObjectURL
    let shot
    URL.createObjectURL = (blob) => ((shot = blob), create(blob))
    el('snap').click()
    await until(() => shot, 'Comparison snapshot')
    URL.createObjectURL = create
    const reader = new FileReader()
    await new Promise((resolve) => ((reader.onload = resolve), reader.readAsDataURL(shot)))
    await report('import-compare', reader.result)
    el('closeCompare').click()
    await idle()
  }
  check(document.querySelectorAll('#trees .tree.imported').length === 2 + names.length, 'Imported count')

  document.querySelector('#trees .tree:not(.imported)').click()
  await idle()
  check(
    el('status').textContent !== 'Imported' && !document.querySelector('.tree.imported.selected'),
    'Back to species',
  )
  check(text('stats').includes('tris'), 'Species stats')
  await report('result', 'PASS import ' + JSON.stringify({ species, samples }, null, 1))
})
