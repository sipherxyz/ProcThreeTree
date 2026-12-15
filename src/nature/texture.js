import { coralChannels } from './coral-pattern.js'
import { nature } from './catalog.js'
const { sin, cos, abs, exp, max, min, PI } = Math
const clamp = (x) => max(0, min(1, x))
const smooth = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

// Colours are in the mesh so stems, margins and flowers can share a single draw.
// Four relief tiles for stem, lamina, petal and fruit/cap. The border protects mip levels.
export function paintNature(p, { noise, cells }, _, { n, albedo, orm, height, emissive, emissiveCfg }) {
  const meta = nature[p.species] || {}
  const { kind = 'herb', form = '', collection, traits = '' } = meta
  const timber = kind === 'debris' || form === 'drift'
  const fungus = kind === 'fungus'
  const moss = kind === 'moss' || kind === 'liverwort'
  const lichen = kind === 'lichen'
  const tagStr = `${form} ${traits} ${p.species || ''}`.toLowerCase()
  const mold = /mold|blight|rot|mildew|slime/.test(tagStr)
  const shelfFungus = fungus && /shelf|oyster|sulphur|reishi|bracket|rot/.test(tagStr)
  const channels = form === 'brain' ? coralChannels(p.seed, meta.count) : null
  const shell = kind === 'shore' && !timber && form !== 'wrackline'
  const coral = kind === 'reef' && form !== 'bubble'
  const parallel =
    ['bamboo', 'marine', 'succulent', 'epiphyte', 'marsh'].includes(kind) ||
    ['banana', 'ti', 'cane', 'tulip', 'cattail', 'espeletia'].includes(form)
  const ribs = 6 + (p.seed % 8)
  const eMode = emissive && emissiveCfg ? emissiveCfg.mode : null
  const eThresh = emissiveCfg ? emissiveCfg.threshold : 0.55
  const eTint = emissiveCfg && emissiveCfg.tinted ? emissiveCfg.rgb : null

  for (let y = 0, k = 0; y < n; y++)
    for (let x = 0; x < n; x++, k++) {
      const tile = Number(x >= n / 2) + Number(y >= n / 2) * 2
      const u = (((x + 0.5) * 2) / n) % 1,
        v = (((y + 0.5) * 2) / n) % 1
      const q = abs(u - 0.5) * 2
      const grain = noise(u, v, 89, 101) - 0.5
      const micro = noise(u * 2, v * 2, 137, 149) - 0.5
      const warp = noise(u, v, 6, 9) - 0.5
      const cloud = noise(u, v, 12, 19) - 0.5
      let elevation = 0.49 + 0.075 * grain + 0.045 * micro + 0.14 * cloud + 0.21 * warp
      let shade = 0.945 + 0.085 * cloud + 0.068 * grain + 0.092 * warp
      let ao = 0.92
      let rough = p.roughness + 0.08 * grain + 0.11 * cloud
      let rTint = 0,
        gTint = 0.015 * cloud,
        bTint = -0.02 * warp
      let em = 0

      if (tile === 0) {
        // Stems, mushroom stipes, moss stalks & woody debris.
        const fibre = noise(u + 0.017 * warp, v, 43, 5)
        const fineFibre = noise(u + 0.008 * grain, v, 97, 13) - 0.5
        const crack = max(0, 0.35 - fibre)
        if (fungus || mold) {
          // Silky fibrous mushroom stipe striations + damp basal humus darkening.
          const stipeStr = sin(u * 2 * PI * 28 + warp * 1.6) * 0.5 + 0.5
          const baseRot = smooth((0.3 - v) * 3.8)
          const damp = smooth((cloud + 0.2 + 0.45 * baseRot) * 2.1)
          const ringBand = exp(-abs(v - 0.64) * 26) * (0.6 + 0.4 * fibre)
          elevation +=
            0.16 * (fibre - 0.5) +
            0.09 * fineFibre +
            0.075 * (stipeStr - 0.5) +
            0.11 * ringBand -
            0.18 * crack
          shade +=
            0.1 * (fibre - 0.5) +
            0.055 * (stipeStr - 0.5) +
            0.08 * ringBand -
            0.24 * baseRot -
            0.22 * crack
          ao = clamp(0.95 - 0.32 * crack - 0.28 * baseRot - 0.12 * (1 - stipeStr))
          rough = clamp(p.roughness + 0.06 * fineFibre - 0.22 * damp + 0.1 * ringBand)
          // Leave mushroom/mold stalks dark so bioluminescence concentrates in gills & cap rims.
          em = 0
        } else if (moss) {
          const velvet = 0.5 * grain + 0.5 * micro
          const damp = smooth((0.45 - v + 0.5 * cloud) * 2.2)
          elevation += 0.19 * fibre + 0.09 * velvet - 0.25 * crack
          shade += 0.12 * (fibre - 0.5) - 0.22 * crack - 0.14 * damp
          ao = clamp(0.93 - 0.34 * crack - 0.2 * damp)
          rough = clamp(0.86 + 0.09 * velvet - 0.24 * damp)
          // Keep moss stems/bases dark; glow only on upper cushion tips/spores.
          em = 0
        } else {
          elevation += 0.24 * fibre + 0.08 * fineFibre - (timber ? 1.16 : 0.36) * crack
          shade += (timber ? 0.21 : 0.11) * (fibre - 0.55) - crack * (timber ? 1.18 : 0.3)
          ao = clamp(0.96 - (timber ? 0.58 : 0.32) * crack)
          rough = clamp(p.roughness + 0.1 * fineFibre + (timber ? 0.16 * crack : 0.08 * grain))
          if (eMode) {
            const rawCrack = clamp((crack * 2.6 + 0.12 * cloud - eThresh * 0.72) * 3.5)
            if (eMode === 'fissures' || eMode === 'veins') em = rawCrack * rawCrack * rawCrack
            else if (eMode === 'full') em = rawCrack * rawCrack * 0.85
          }
        }
      } else if (tile === 1) {
        // Leaves, fronds & moss blades.
        const coord = parallel ? u * 18 + 0.13 * sin(7 * v) : v * ribs - q * 0.98 - q * q * 0.42
        const mid = exp(-q * 58)
        const sec = max(0, cos(2 * PI * coord)) ** 12 * 0.58 * (1 - 0.4 * q)
        const rib = mid + sec
        const network = exp(-cells(u, v, 27, 33) * 16)
        const veinTrough = exp(-abs(q - 0.03) * 85) * 0.55 + network * 0.35
        elevation += 0.74 * (0.27 * rib + 0.115 * network - 0.06 * veinTrough) + 0.04 * micro
        shade += p.veins * (0.13 * rib + 0.05 * network - 0.045 * veinTrough - 0.025)
        ao = clamp(0.95 - 0.18 * veinTrough - 0.12 * (1 - v))
        rough = clamp(p.roughness - 0.09 * rib + 0.09 * cloud + 0.07 * micro + (moss ? 0.18 : 0))
        if (eMode) {
          const tipM = smooth((v - (0.72 + 0.16 * eThresh)) * 6.0)
          const rimM = smooth((q - (0.78 + 0.14 * eThresh)) * 8.0)
          const fineVein = clamp((mid * mid + sec * sec * 0.85 - eThresh * 0.48) * 3.2)
          if (eMode === 'veins' || eMode === 'fissures') em = fineVein * fineVein
          else if (eMode === 'tips') em = tipM * tipM
          else if (eMode === 'rim') em = clamp(max(rimM * rimM, tipM * tipM * 0.85))
          else if (eMode === 'spores') {
            const sp = smooth((network * 0.65 + micro + 0.45 - (0.82 + 0.15 * eThresh)) * 14)
            em = sp * sp
          } else if (eMode === 'full') em = clamp(max(fineVein * 0.75, tipM * tipM * 0.8))
        }
      } else if (tile === 2) {
        // Petals, hanging fungal spines, fine filaments.
        const pleat = sin(u * 2 * PI * 16 + 5 * v + warp)
        const microPleat = sin(u * 2 * PI * 48 + 3 * v + warp * 0.5)
        elevation += pleat * 0.105 + microPleat * 0.035 + grain * 0.07
        shade += 0.05 * pleat + 0.02 * microPleat - 0.065 * (1 - v) ** 3
        ao = clamp(0.94 - 0.18 * (1 - v) ** 2 - 0.08 * (0.5 - 0.5 * pleat))
        rough = clamp(p.roughness - 0.07 * pleat + 0.09 * cloud + 0.05 * micro)
        if (collection === 'epiphytes') {
          const freckles = max(0, noise(u, v, 34, 31) - 0.61) * (1 - v) ** 2
          shade -= freckles * 1.27
        }
        if (eMode) {
          const tipM = smooth((v - (0.68 + 0.18 * eThresh)) * 5.2)
          if (eMode === 'tips' || eMode === 'rim') em = tipM * tipM
          else if (eMode === 'veins' || eMode === 'fissures') {
            const ridgeM = smooth((0.5 + 0.5 * pleat - (0.55 + 0.32 * eThresh)) * 6.5)
            em = ridgeM * ridgeM * smooth((v - 0.35) * 3.0)
          } else if (eMode === 'spores') {
            const sp = smooth((micro + 0.5 + 0.35 * cloud - (0.78 + 0.18 * eThresh)) * 13)
            em = sp * sp
          } else if (eMode === 'full') em = clamp(tipM * tipM * 0.85)
        }
      } else if (coral) {
        const cell = cells(u, v, 21, 29)
        const pores = exp(-cell * 17)
        elevation += 0.12 * cloud - 0.29 * pores + 0.05 * micro
        shade += 0.063 * cloud - 0.28 * pores
        ao = clamp(0.96 - 0.48 * pores)
        rough = clamp(p.roughness + 0.12 * pores + 0.09 * grain)
        if (channels) {
          const ch = channels((u - 0.024) / 0.952, (v - 0.024) / 0.952)
          elevation += 0.54 * (ch - 0.45)
          shade *= 0.59 + 0.7 * ch
          ao = clamp(ao * (0.65 + 0.35 * ch))
        }
        if (eMode) {
          if (eMode === 'fissures' || eMode === 'veins')
            em = smooth((pores * 0.9 + 0.2 * cloud - eThresh * 0.65) * 6)
          else if (eMode === 'spores') em = smooth((pores - eThresh * 0.6) * 8)
          else if (eMode === 'full') em = clamp(0.2 + 0.7 * pores)
          else em = smooth((v - eThresh * 0.68) * 5)
        }
      } else if (shell) {
        const lines = sin(201 * v + 2 * warp + 0.61 * sin(u * 2 * PI * 3))
        elevation += 0.085 * lines + 0.03 * micro
        shade += 0.065 * lines + 0.063 * sin(47 * v + warp)
        ao = clamp(0.95 - 0.12 * (0.5 - 0.5 * lines))
        rough = clamp(0.32 + 0.18 * (0.5 - 0.5 * lines) + 0.08 * cloud)
      } else if (lichen) {
        const cell = cells(u, v, 11, 15)
        const fineCell = cells(u, v, 29, 31)
        const ridges = exp(-cell * 9)
        const crustPore = exp(-fineCell * 15)
        elevation += 0.26 * ridges - 0.12 * crustPore + 0.06 * micro
        shade += 0.23 * ridges - 0.11 * crustPore - 0.08
        ao = clamp(0.94 - 0.32 * crustPore - 0.15 * (1 - ridges))
        rough = clamp(0.84 + 0.1 * ridges - 0.14 * crustPore + 0.07 * micro)
        if (eMode) {
          if (eMode === 'spores') em = smooth((crustPore + 0.25 * cloud - eThresh * 0.62) * 7)
          else if (eMode === 'rim' || eMode === 'tips') em = smooth((ridges - eThresh * 0.6) * 6)
          else if (eMode === 'fissures' || eMode === 'veins')
            em = smooth((1 - ridges + 0.3 * crustPore - eThresh * 0.72) * 5.5)
          else if (eMode === 'full') em = clamp(0.2 + 0.65 * ridges + 0.25 * crustPore)
        }
      } else if (fungus || mold) {
        // Realistic mushroom caps, gills, shelves, rot & mold surfaces:
        // 100% seamless around u (integer cycles) with radial striations, concentric
        // growth zones, spore specks, and mottled damp velvet / viscid slime ORM contrast.
        const cell = cells(u, v, 17, 14)
        const fineCell = cells(u, v, 37, 31)
        const radialNoise = noise(u, v, 48, 8) - 0.5
        const radialGroove = sin(u * 2 * PI * 36 + warp * 1.35 + cloud * 0.65)
        const gillLamellae = sin(u * 2 * PI * 68 + warp * 0.55)
        // Folded caps/shelves map upper surface on v < 0.5 and underside gills on v > 0.5.
        const rimFold = exp(-abs(v - 0.5) * 10)
        const outerRim = max(rimFold, smooth((v - 0.82) * 6.5))
        const gillZone = shelfFungus ? smooth((v - 0.52) * 9) : smooth((v - 0.54) * 8.5)
        // Concentric growth rings (strongly terraced on Reishi / shelf / bracket fungi).
        const zoneFreq = shelfFungus ? 13 : 6
        const zonePhase = v * zoneFreq + 0.42 * warp + 0.16 * cloud
        const zoneWave = sin(zonePhase * 2 * PI)
        const zoneTerrace = smooth(0.5 + 0.5 * zoneWave)
        const zoneCrease = exp(-abs(zoneWave + 0.88) * 6.5)
        // Organic spore specks & micro-warts scattered in damp clusters.
        const sporeCluster = smooth((cloud + 0.32 + 0.4 * warp) * 2.1)
        const sporeSpeck = smooth((0.175 - fineCell) * 15) * (0.4 + 0.6 * sporeCluster)
        const wart = smooth((0.15 - cell) * 11) * (1 - gillZone)

        if (form === 'morel') {
          // Crisp deeply pitted honeycomb morel cap.
          const pit = smooth((cell - 0.08) * 4.4)
          const ridgeLip = exp(-abs(cell - 0.14) * 18)
          elevation = 0.72 - 0.58 * pit + 0.14 * ridgeLip + 0.07 * micro + 0.06 * grain
          shade = 1.06 - 0.54 * pit + 0.11 * ridgeLip + 0.06 * grain
          ao = clamp(0.96 - 0.64 * pit)
          rough = clamp(0.76 - 0.24 * pit + 0.12 * ridgeLip + 0.08 * micro)
        } else if (mold) {
          // Mottled blight / ancient mold: powdery raised colonies + damp dark rot hollows.
          const colony = smooth((cloud + 0.48 * warp + 0.22 * grain - 0.04) * 4.8)
          const colonyRim = exp(-abs(cloud + 0.48 * warp - 0.04) * 14)
          const dampHollow = clamp((1 - colony) * (0.5 + 0.5 * smooth((0.28 - cell) * 5)))
          elevation +=
            0.22 * colony +
            0.14 * colonyRim -
            0.26 * dampHollow +
            0.09 * sporeSpeck +
            0.08 * micro -
            0.12 * zoneCrease
          shade +=
            0.14 * colony + 0.12 * colonyRim - 0.34 * dampHollow + 0.11 * sporeSpeck + 0.05 * radialNoise
          ao = clamp(0.95 - 0.52 * dampHollow - 0.22 * zoneCrease - 0.14 * (1 - colony))
          // Powdery velvety mold fuzz (high roughness) vs slimy/wet rot hollows (low roughness).
          rough = clamp(0.88 * colony + 0.34 * (1 - colony) + 0.08 * micro - 0.14 * dampHollow)
          rTint += 0.035 * dampHollow - 0.02 * colony
          gTint += 0.045 * colony - 0.02 * dampHollow
        } else {
          // Mushroom caps, gills & shelf brackets.
          const capStriation =
            (0.11 * radialGroove + 0.16 * radialNoise) * (0.3 + 0.7 * (1 - abs(v - 0.45)))
          const gillRelief = gillZone * (0.24 * gillLamellae - 0.16)
          const zoneRelief =
            (shelfFungus ? 0.22 : 0.1) * (zoneTerrace - 0.5) - (shelfFungus ? 0.19 : 0.09) * zoneCrease
          const pitDepth = (shelfFungus ? 0.16 : 0.22) * smooth((0.24 - cell) * 5.2) * (1 - gillZone)
          elevation +=
            capStriation * (1 - 0.55 * gillZone) +
            gillRelief +
            zoneRelief -
            pitDepth +
            0.1 * wart +
            0.06 * sporeSpeck +
            0.045 * micro
          shade +=
            capStriation * 0.45 +
            gillZone * (0.14 * gillLamellae - 0.18) +
            (shelfFungus ? 0.18 : 0.085) * (zoneTerrace - 0.5) -
            (shelfFungus ? 0.22 : 0.12) * zoneCrease -
            0.24 * pitDepth +
            0.12 * sporeSpeck +
            0.08 * wart
          // Crisp micro-AO in gill troughs, concentric creases & cap pits.
          const gillTrough = gillZone * smooth((0.15 - gillLamellae) * 2.2)
          ao = clamp(
            0.97 -
              0.46 * gillTrough -
              0.32 * zoneCrease -
              0.36 * pitDepth -
              0.12 * (0.5 - 0.5 * radialGroove),
          )
          // Viscid/lacquered damp cap sheen vs matte velvety rim, gills & spore specks.
          const viscid =
            (shelfFungus
              ? 0.55 * zoneTerrace + 0.25
              : 0.52 * smooth((0.6 - v) * 2.4) + 0.3 * sporeCluster) *
            (1 - gillZone) *
            (1 - 0.75 * outerRim)
          const velvet = clamp(0.65 * outerRim + 0.55 * gillZone + 0.45 * sporeSpeck)
          rough = clamp(p.roughness - 0.38 * viscid + 0.24 * velvet + 0.09 * zoneCrease + 0.07 * micro)
          // Subtle warm-ochre / cool-spore mottling so caps feel organic.
          rTint += 0.03 * zoneTerrace - 0.025 * gillTrough
          bTint += 0.025 * sporeSpeck - 0.02 * zoneTerrace
        }

        if (eMode) {
          // Concentrate luminescence on underside gills, thin translucent cap rim edge,
          // and organic spotted cap bioluminescence — never a flat uniform wash.
          const spotMod = 0.35 + 0.65 * smooth((cloud + 0.32 + 0.38 * warp) * 2.4)
          const gillTrough = clamp(0.58 - 0.48 * gillLamellae)
          const gillFade = smooth((0.95 - v) * 6.0)
          const gillCore = gillZone * gillTrough * gillTrough * gillFade * (0.55 + 0.45 * spotMod)
          const rimBand = max(exp(-abs(v - 0.5) * 14), smooth((v - 0.85) * 7.5))
          const rimEdge = rimBand * rimBand * spotMod
          const capSpots = (1 - gillZone) * clamp(sporeSpeck * 1.15 + wart * 0.9)
          const spotDot = capSpots * capSpots * (0.4 + 0.6 * spotMod)
          const seamLine = zoneCrease * zoneCrease * spotMod
          if (eMode === 'fissures') {
            em = clamp(max(gillCore * 1.05, seamLine * smooth((1.05 - eThresh) * 2.0)))
          } else if (eMode === 'rim') {
            em = clamp(max(rimEdge * 0.96, gillCore * 0.78))
          } else if (eMode === 'tips') {
            const crestRim = rimEdge * 0.92 + outerRim * zoneTerrace * zoneTerrace * 0.35 * spotMod
            em = clamp(max(crestRim, gillCore * 0.45))
          } else if (eMode === 'veins') {
            const radCap = clamp((0.5 + 0.5 * radialGroove - (0.48 + 0.35 * eThresh)) * 3.8)
            em = clamp(max(gillCore * 1.05, radCap * radCap * outerRim * spotMod))
          } else if (eMode === 'spores') {
            em = clamp(max(spotDot * 1.1, gillCore * 0.42))
          } else if (eMode === 'full') {
            em = clamp(max(gillCore * 1.05, rimEdge * 0.92, spotDot * 0.75))
          }
        }
      } else if (moss) {
        // Cushion moss: soft velvety micro-tufts, damp dark humic crevices, fine spore specks.
        const tuftCell = cells(u, v, 21, 21)
        const microTuft = cells(u, v, 47, 43)
        const mound = smooth((tuftCell - 0.06) * 3.4)
        const crevice = smooth((0.18 - tuftCell) * 6.5)
        const fuzz = 0.55 * micro + 0.45 * grain
        const dampPocket = smooth((0.45 * crevice + 0.45 * (cloud + 0.5) - 0.38) * 2.8)
        const sporeSpeck = smooth((0.14 - microTuft) * 14) * smooth((mound - 0.3) * 2.5)
        elevation += 0.24 * mound - 0.32 * crevice + 0.11 * fuzz + 0.07 * sporeSpeck
        shade += 0.15 * mound - 0.35 * crevice + 0.09 * fuzz + 0.12 * sporeSpeck - 0.1 * dampPocket
        ao = clamp(0.95 - 0.54 * crevice - 0.16 * dampPocket)
        // Velvety dry moss tips (high roughness) vs damp dark humus hollows (lower roughness).
        rough = clamp(0.89 + 0.07 * fuzz - 0.38 * dampPocket - 0.08 * sporeSpeck)
        gTint += 0.03 * mound - 0.02 * crevice
        if (eMode) {
          const patchMod = smooth((cloud + 0.35 + 0.35 * warp - (0.28 + 0.25 * eThresh)) * 3.6)
          if (eMode === 'spores') em = clamp(sporeSpeck * sporeSpeck * (0.4 + 0.6 * patchMod))
          else if (eMode === 'fissures' || eMode === 'veins') em = clamp(crevice * crevice * patchMod)
          else if (eMode === 'tips' || eMode === 'rim')
            em = clamp(max(sporeSpeck * 0.85, mound * mound * 0.55) * patchMod)
          else if (eMode === 'full') em = clamp(max(sporeSpeck * 0.95, crevice * 0.45) * patchMod)
        }
      } else if (timber) {
        const ring = sin(112 * v + 1.6 * warp + sin(u * 2 * PI * 3))
        const split = smooth((0.2 - cells(u, v, 19, 9)) * 7)
        elevation += ring * 0.18 - 0.28 * split + 0.05 * micro
        shade += ring * 0.095 - 0.26 * split
        ao = clamp(0.95 - 0.45 * split - 0.12 * (0.5 - 0.5 * ring))
        rough = clamp(p.roughness + 0.12 * split + 0.08 * micro)
        if (eMode) {
          if (eMode === 'fissures' || eMode === 'veins')
            em = smooth((split * 0.95 + 0.2 * (0.5 - 0.5 * ring) - eThresh * 0.68) * 6)
          else if (eMode === 'full') em = clamp(0.16 + 0.72 * split)
        }
      } else {
        elevation += 0.22 * grain + 0.06 * micro
        shade += 0.11 * grain + 0.04 * micro
        ao = clamp(0.94 - 0.14 * max(0, -grain))
        if (eMode) {
          if (eMode === 'tips' || eMode === 'rim') em = smooth((v - eThresh * 0.68) * 5)
          else if (eMode === 'spores')
            em = smooth((micro + 0.5 + 0.35 * cloud - (0.72 + 0.24 * eThresh)) * 11)
          else if (eMode === 'full') em = clamp(0.25 + 0.55 * v)
          else em = smooth((0.5 - grain + 0.3 * cloud - eThresh * 0.75) * 5)
        }
      }

      height[k] = clamp(0.5 + (elevation - 0.5) * (p.veins / 0.74))
      albedo[k * 4] = clamp(shade + rTint) * 255
      albedo[k * 4 + 1] = clamp(shade + gTint) * 255
      albedo[k * 4 + 2] = clamp(shade + bTint) * 255
      albedo[k * 4 + 3] = 255
      orm[k * 4] = clamp(ao * (0.82 + 0.18 * height[k])) * 255
      orm[k * 4 + 1] = clamp(max(0.18, min(0.98, rough))) * 255
      orm[k * 4 + 3] = height[k] * 255

      if (eMode) {
        const idx = k * 4
        const m = clamp(em)
        if (eTint) {
          const hot = m * m * 0.38
          emissive[idx] = 255 * clamp(m * eTint[0] + hot)
          emissive[idx + 1] = 255 * clamp(m * eTint[1] + hot)
          emissive[idx + 2] = 255 * clamp(m * eTint[2] + hot)
        } else {
          const vByte = 255 * m
          emissive[idx] = vByte
          emissive[idx + 1] = vByte
          emissive[idx + 2] = vByte
        }
        emissive[idx + 3] = 255
      }
    }
}
