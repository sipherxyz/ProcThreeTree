import assert from 'node:assert/strict'
import test from 'node:test'
import { describe, importModel, isImportFile, missingMaps } from '../editor/imported.js'

// three's FileLoader reports progress for embedded data URIs.
globalThis.ProgressEvent ??= class extends Event {
  constructor(type, init = {}) {
    super(type)
    Object.assign(this, init)
  }
}

// A 1 x 2 m quad, optionally with one untextured material.
function quad(material, uri) {
  const bytes = new Uint8Array(60)
  new Float32Array(bytes.buffer, 0, 12).set([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0])
  new Uint16Array(bytes.buffer, 48, 6).set([0, 1, 2, 0, 2, 3])
  const gltf = {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, translation: [0, 1, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material }] }],
    ...(material !== undefined && { materials: [{ name: 'plain' }] }),
    buffers: [
      {
        byteLength: 60,
        uri: uri ?? 'data:application/octet-stream;base64,' + Buffer.from(bytes).toString('base64'),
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
  return { name: 'Quad.gltf', text: async () => JSON.stringify(gltf) }
}

test('imported glTF models report measured metres, triangles and missing materials', async () => {
  assert.ok(isImportFile({ name: 'Spruce.GLB' }) && isImportFile({ name: 'a.gltf' }))
  assert.ok(!isImportFile({ name: 'recipe.json' }))
  const bare = await importModel(quad())
  assert.equal(bare.name, 'Quad')
  assert.equal(bare.bounds.min.y, 1, 'node transforms are baked into world space')
  assert.equal(describe(bare), '2.00 m · 2 tris · 0 materials · 0 textures')
  assert.equal(missingMaps(bare.stats), 'No materials in file')
  const plain = await importModel(quad(0))
  assert.equal(describe(plain), '2.00 m · 2 tris · 1 material · 0 textures')
  assert.equal(missingMaps(plain.stats), 'No textures in file')
  const view = plain.view()
  assert.equal(view.children[0].geometry, plain.children[0].geometry)
  view.dispose()
  assert.ok(plain.children[0].geometry.attributes.position, 'pinned views leave shared buffers alone')
})

test('imports refuse external glTF files and other formats without loading them', async () => {
  await assert.rejects(importModel(quad(undefined, 'quad.bin')), /external files/)
  await assert.rejects(importModel({ name: 'tree.fbx' }), /\.glb or \.gltf/)
})
