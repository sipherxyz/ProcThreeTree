// Curated S2 (Huli: Nine Tails of Vengeance / Phong Thần Bảng) multi-layer forest scenes.
// Every species name comes strictly from the S2 Curated catalog (s2-presets, s2-flora, s2-catalog).

export const defaultS2ForestBiome = 'bloodGrove'

export const s2ForestOrder = [
  'bloodGrove',
  'yellowSprings',
  'kunlunCliffs',
  'qingqiuSanctuary',
  'mirrorAbyss',
  'demonWoods',
]

export const s2ForestBiomes = {
  bloodGrove: {
    id: 'bloodGrove',
    label: 'Huyết Lâm · Blood Wutong Grove',
    shortLabel: 'Huyết Lâm',
    groundPreset: 's2BloodLoam',
    defaults: {
      count: 140,
      spacing: 0.92,
      grouping: 0.82,
      relief: 0.48,
      trail: true,
      seed: 9001,
    },
    layers: {
      canopy: {
        weight: 0.42,
        species: [
          'Nine-Tails Blood Wutong',
          'Cinnabar Blood-Pagoda Tree',
          'Resentment Blood Maple',
          'Blood-Mist Weeping Cherry',
        ],
      },
      understory: {
        weight: 0.3,
        species: ['Crimson Thorn Bramble', 'Cinnabar Spirit Hydrangea', 'S2 Blood-Fern Cluster'],
      },
      floor: {
        weight: 0.28,
        species: [
          'Crimson Spirit Reishi',
          'Cinder-Ash Cup Fungus',
          'S2 Mossy Tomb Root-Log',
          'Obsidian Shard',
        ],
      },
    },
    atmosphere: {
      sky: 0x171113,
      fog: 0x1a1215,
      sunColor: 0xffb48a,
      sunIntensity: 3.4,
      sunElevation: 22,
      sunAzimuth: -38,
      hemiSky: 0x6b5a68,
      hemiGround: 0x1f1414,
      hemiIntensity: 1.15,
      rimColor: 0xd94b3b,
      rimIntensity: 0.95,
      fogNearMul: 0.48,
      fogFarMul: 2.35,
      terrainTint: [0.34, 0.25, 0.25],
    },
  },

  yellowSprings: {
    id: 'yellowSprings',
    label: 'Hoàng Tuyền · Yellow Springs Deadwood',
    shortLabel: 'Hoàng Tuyền',
    groundPreset: 's2YellowSpringsBog',
    defaults: {
      count: 136,
      spacing: 0.94,
      grouping: 0.8,
      relief: 0.44,
      trail: true,
      seed: 9003,
    },
    layers: {
      canopy: {
        weight: 0.4,
        species: [
          'Yellow Springs Ghost Willow',
          'Heart-Demon Bone Tree',
          'Yellow-Springs Corpse-Cedar',
          'Netherworld Bone-Banyan',
          'Muye Battlefield Snag',
        ],
      },
      understory: {
        weight: 0.3,
        species: ['Yellow-Springs Withered Shrub', 'Tomb Shadow Boxwood', 'S2 Ghost-Mist Reed Tuft'],
      },
      floor: {
        weight: 0.3,
        species: [
          'Yellow-Springs Rot Shelf',
          'Ancient Blight Mold',
          'S2 Mossy Tomb Root-Log',
          'Hollow Log',
        ],
      },
    },
    atmosphere: {
      sky: 0x11191b,
      fog: 0x141f22,
      sunColor: 0xaad8d2,
      sunIntensity: 2.9,
      sunElevation: 19,
      sunAzimuth: -52,
      hemiSky: 0x52737a,
      hemiGround: 0x131918,
      hemiIntensity: 1.15,
      rimColor: 0x63b8b0,
      rimIntensity: 0.85,
      fogNearMul: 0.44,
      fogFarMul: 2.15,
      terrainTint: [0.24, 0.29, 0.29],
    },
  },

  kunlunCliffs: {
    id: 'kunlunCliffs',
    label: 'Côn Lôn · Celestial Cliff Pines',
    shortLabel: 'Côn Lôn',
    groundPreset: 's2KunlunSlate',
    defaults: {
      count: 132,
      spacing: 0.96,
      grouping: 0.78,
      relief: 0.62,
      trail: true,
      seed: 9002,
    },
    layers: {
      canopy: {
        weight: 0.46,
        species: [
          'Kunlun Cliff Pine',
          'Kunlun Cloud-Dragon Pine',
          'Kunlun Sky-Piercing Pine',
          'Millennia Temple Ginkgo',
          'Golden-Lotus Bodhi Tree',
        ],
      },
      understory: {
        weight: 0.28,
        species: ['Qingqiu Spirit Azalea', 'Golden Bamboo', 'Temple Pillar Cypress'],
      },
      floor: {
        weight: 0.26,
        species: [
          'Spirit-Jade Coral Fungus',
          'White Marble',
          'Granite Boulder',
          'S2 Spirit-Vein Obsidian Cluster',
        ],
      },
    },
    atmosphere: {
      sky: 0x20272e,
      fog: 0x263038,
      sunColor: 0xffd594,
      sunIntensity: 3.8,
      sunElevation: 26,
      sunAzimuth: -32,
      hemiSky: 0x7b91a3,
      hemiGround: 0x212420,
      hemiIntensity: 1.28,
      rimColor: 0xf0be52,
      rimIntensity: 0.8,
      fogNearMul: 0.55,
      fogFarMul: 2.6,
      terrainTint: [0.34, 0.36, 0.32],
    },
  },

  qingqiuSanctuary: {
    id: 'qingqiuSanctuary',
    label: 'Thanh Khâu · Fox-Dream Sanctuary',
    shortLabel: 'Thanh Khâu',
    groundPreset: 's2QingqiuMoss',
    defaults: {
      count: 136,
      spacing: 0.92,
      grouping: 0.82,
      relief: 0.45,
      trail: true,
      seed: 9008,
    },
    layers: {
      canopy: {
        weight: 0.44,
        species: [
          'Immortal Flat-Peach Tree',
          'Qingqiu Nine-Tail Peach',
          'Qingqiu Fox-Dream Wisteria',
          'Yin-Yang Twin-Trunk Plum',
          'Sky-Pillar Ancient Ginkgo',
        ],
      },
      understory: {
        weight: 0.3,
        species: ['Qingqiu Spirit Azalea', 'S2 Ghost-Mist Reed Tuft', 'Sacred Lotus'],
      },
      floor: {
        weight: 0.26,
        species: ['Crimson Spirit Reishi', 'Spirit-Jade Coral Fungus', 'S2 Mossy Tomb Root-Log'],
      },
    },
    atmosphere: {
      sky: 0x1b141e,
      fog: 0x221926,
      sunColor: 0xffc0b4,
      sunIntensity: 3.3,
      sunElevation: 23,
      sunAzimuth: -44,
      hemiSky: 0x8a6d8e,
      hemiGround: 0x1d1f1c,
      hemiIntensity: 1.25,
      rimColor: 0xe695c0,
      rimIntensity: 0.9,
      fogNearMul: 0.5,
      fogFarMul: 2.4,
      terrainTint: [0.3, 0.28, 0.32],
    },
  },

  mirrorAbyss: {
    id: 'mirrorAbyss',
    label: 'Kính Giới · Mirror World Abyss',
    shortLabel: 'Kính Giới',
    groundPreset: 's2MirrorFrost',
    defaults: {
      count: 140,
      spacing: 0.92,
      grouping: 0.8,
      relief: 0.5,
      trail: true,
      seed: 9007,
    },
    layers: {
      canopy: {
        weight: 0.42,
        species: [
          'Mirror World Inverted Tree',
          'Frost-Mirror Crystal Willow',
          'Ironwood Spirit Fir',
          'Pale Spirit Poplar',
          'Abyssal Dragon-Scale Cypress',
        ],
      },
      understory: {
        weight: 0.28,
        species: ['Mirror Frost Shrub', 'S2 Ghost-Mist Reed Tuft'],
      },
      floor: {
        weight: 0.3,
        species: [
          'Mirror Bioluminescent Cap',
          'Abyssal Spore Cluster',
          'Spirit-Jade Coral Fungus',
          'Quartz Vein Schist',
        ],
      },
    },
    atmosphere: {
      sky: 0x0c1419,
      fog: 0x0f1b22,
      sunColor: 0x8fe8e0,
      sunIntensity: 2.8,
      sunElevation: 20,
      sunAzimuth: -58,
      hemiSky: 0x457b88,
      hemiGround: 0x0f161a,
      hemiIntensity: 1.12,
      rimColor: 0x4fe3d4,
      rimIntensity: 1.05,
      fogNearMul: 0.45,
      fogFarMul: 2.2,
      terrainTint: [0.19, 0.27, 0.3],
    },
  },

  demonWoods: {
    id: 'demonWoods',
    label: 'Yêu Lâm · Ten-Thousand Demons Woods',
    shortLabel: 'Yêu Lâm',
    groundPreset: 's2BloodLoam',
    defaults: {
      count: 144,
      spacing: 0.92,
      grouping: 0.84,
      relief: 0.54,
      trail: true,
      seed: 9004,
    },
    layers: {
      canopy: {
        weight: 0.42,
        species: [
          'Demon Banyan',
          'Ten-Thousand-Demons Cage Tree',
          'Demon-Seal Iron Cypress',
          'Thunder-Cleft Ancient Locust',
          'Shang-Ruins Scorched Camphor',
        ],
      },
      understory: {
        weight: 0.3,
        species: ['Abyssal Moss Bush', 'Tomb Shadow Boxwood', 'Crimson Thorn Bramble'],
      },
      floor: {
        weight: 0.28,
        species: [
          'Abyssal Spore Cluster',
          'Ancient Blight Mold',
          'S2 Spirit-Vein Obsidian Cluster',
          'Obsidian Shard',
        ],
      },
    },
    atmosphere: {
      sky: 0x131017,
      fog: 0x18131e,
      sunColor: 0xe69b75,
      sunIntensity: 3.1,
      sunElevation: 18,
      sunAzimuth: -48,
      hemiSky: 0x5c4c6e,
      hemiGround: 0x171316,
      hemiIntensity: 1.1,
      rimColor: 0xa855f7,
      rimIntensity: 0.9,
      fogNearMul: 0.44,
      fogFarMul: 2.15,
      terrainTint: [0.27, 0.22, 0.28],
    },
  },
}

export function getS2ForestBiome(id) {
  return id && Object.hasOwn(s2ForestBiomes, id) ? s2ForestBiomes[id] : null
}
