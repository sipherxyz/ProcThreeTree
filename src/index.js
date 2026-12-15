export { foliageProfile, foliageProfiles } from './foliage.js'
export { simulateGrowth } from './growth.js'
export { growthDefaults, growthLimits, growthSettings } from './growth-settings.js'
export { grow } from './grow.js'
export { sculptFoliageCards } from './branchlet.js'
export { getLeafTransforms, createLeafInstances } from './leaf-transforms.js'
export { generateMaps, generateEmissiveMap } from './maps.js'
export { rules, presets, limits, options, plantLimits } from './rules.js'
export * from './tree.js'
export * from './catalog.js'
export { brazilBiomes, brazilSource, madagascarCollections, ecuadorCollections } from './catalog.js'
export { nativeCountries, countrySource } from './plants/countries.js'
export * from './impostor.js'
export * from './lod.js'
export * from './forest/plan.js'
export * from './forest/meshlets.js'
export { createForest, assembleForest } from './forest/render.js'
export { createForestModel } from './forest/model.js'
export { getForestBuffers } from './forest/buffers.js'
export { plantVariants, cardLayouts, isCard } from './plants/catalog.js'
export {
  attachmentSpecies,
  epiphyteDefaults,
  epiphyteLimits,
  epiphyteOptions,
  epiphyteSettings,
} from './epiphyte-settings.js'
export { createTreeColliders, testCapsuleCollision } from './colliders.js'

export { rockPresets, rockLimits, rockVariants, isRock } from './rocks/catalog.js'
export { createTreeRig } from './rig.js'
export { createWindClip, createSkinnedInstances } from './skin-motion.js'
export { createToolRegistry } from './webmcp.js'
export { attachTreeWind } from './wind.js'
export {
  grassPresets,
  groundSettings,
  groundSample,
  generateGroundMaps,
  soils as groundSoils,
} from './ground.js'
export { createGrassTile } from './grass.js'
export { studyReference, compareStudy } from './studies/index.js'
export { extremeDefaults, extremeLimits, extremeKeys, extremeArchetypes } from './extreme.js'
export {
  emissionDefaults,
  emissionLimits,
  emissionOptions,
  emissionKeys,
  emissionPresets,
  isEmissionActive,
  isEmissionAnimated,
  hasOrganFeature,
  resolveEmissiveTarget,
  isPartEmissive,
  computeVertexEmissiveMask,
} from './emission.js'
export { s2TreeRecords, s2Presets, s2DefaultSpecies } from './s2-presets.js'
export {
  s2FloraTrees,
  s2FloraShrubs,
  s2FloraShrubDefs,
  s2FloraNature,
  s2FloraRecords,
} from './s2-flora.js'
export { s2Groups, s2AllowedNames } from './s2-catalog.js'
