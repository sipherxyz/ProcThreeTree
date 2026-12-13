import { Box3, Group, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Imported GLB and glTF models live for the session only. Each model is
// flattened into world-space meshes so framing, shadows and comparison can
// treat it like a generated asset. glTF units are metres, like TreeGen.
export const importTypes = ['.glb', '.gltf']
export const isImportFile = (file) => importTypes.some((type) => file.name.toLowerCase().endsWith(type))

// Count unique materials and textures on any mesh hierarchy.
export function assetStats(root) {
  const materials = new Set(),
    textures = new Set()
  let triangles = 0
  root.traverse((node) => {
    if (!node.isMesh) return
    const { index, attributes } = node.geometry
    triangles += Math.floor((index ? index.count : attributes.position.count) / 3)
    for (const material of [node.material].flat()) {
      if (!material) continue
      materials.add(material)
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
      for (const uniform of Object.values(material.uniforms ?? {}))
        if (uniform.value?.isTexture) textures.add(uniform.value)
    }
  })
  return { triangles, materials: materials.size, textures: textures.size }
}

// A short note for a model without its own materials or textures.
export function missingMaps({ materials, textures, defaultMaterials = 0 }) {
  if (materials <= defaultMaterials) return 'No materials in file'
  if (!textures) return 'No textures in file'
  return ''
}

class ImportedModel extends Group {
  constructor(name, meshes, info) {
    super()
    this.name = name
    this.isImported = true
    this.add(...meshes)
    this.bounds = new Box3().setFromObject(this)
    const size = this.bounds.getSize(new Vector3())
    this.parameters = { height: Math.max(size.y, 0.01) }
    this.recipe = { species: name, imported: info.id }
    this.stats = { ...assetStats(this), defaultMaterials: info.defaultMaterials, size }
    this.notes = info.notes
  }
  // A second view of the same buffers for the pinned comparison pane.
  view() {
    const { id, defaultMaterials } = { id: this.recipe.imported, ...this.stats }
    const copy = new ImportedModel(
      this.name,
      this.children.map((mesh) => mesh.clone()),
      { id, defaultMaterials, notes: this.notes },
    )
    copy.shared = true
    return copy
  }
  dispose() {
    if (this.shared) return
    const materials = new Set()
    for (const mesh of this.children) {
      mesh.geometry.dispose()
      for (const material of [mesh.material].flat()) materials.add(material)
    }
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose()
      material.dispose()
    }
  }
}

// Refuse external buffer or image URIs so a glTF never triggers a network request.
function externalUris(json) {
  return [...(json.buffers ?? []), ...(json.images ?? [])].filter(
    (item) => item.uri && !/^data:/i.test(item.uri),
  ).length
}

let nextId = 1
export async function importModel(file) {
  if (!isImportFile(file)) throw Error('Choose a .glb or .gltf model.')
  const gltf = file.name.toLowerCase().endsWith('.gltf')
  const data = gltf ? await file.text() : await file.arrayBuffer()
  if (gltf) {
    let json
    try {
      json = JSON.parse(data)
    } catch {
      throw Error('Choose a valid glTF file.')
    }
    if (externalUris(json))
      throw Error('This glTF uses external files. Export a .glb or an embedded .gltf instead.')
  }
  const result = await new GLTFLoader().parseAsync(data, '')
  result.scene.updateMatrixWorld(true)
  const meshes = []
  let instanced = 0
  // GLTFLoader adds one shared default material for primitives without one.
  const defaultMaterials = (result.parser.json.meshes ?? []).some((mesh) =>
    mesh.primitives.some((primitive) => primitive.material === undefined),
  )
    ? 1
    : 0
  result.scene.traverse((node) => {
    if (!node.isMesh) return
    if (node.isInstancedMesh) instanced++
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld)
    const mesh = new Mesh(geometry, node.material)
    mesh.name = node.name
    mesh.castShadow = mesh.receiveShadow = true
    meshes.push(mesh)
  })
  if (!meshes.length) throw Error('This file has no meshes.')
  const notes = []
  if (instanced) notes.push('Instances shown once')
  const name = file.name.replace(/\.(glb|gltf)$/i, '')
  return new ImportedModel(name, meshes, { id: nextId++, defaultMaterials, notes })
}

export function describe(model) {
  const { triangles, materials, textures, defaultMaterials } = model.stats
  const own = materials - (defaultMaterials ?? 0)
  return [
    model.bounds.getSize(new Vector3()).y.toFixed(2) + ' m',
    triangles.toLocaleString('en') + ' tris',
    own + (own === 1 ? ' material' : ' materials'),
    textures + (textures === 1 ? ' texture' : ' textures'),
  ].join(' · ')
}
