import { up, polar, shift, shade, mix, colour, turn, pi, tau, clamp } from './brush.js'
import { tuft } from './carpets.js'
const { sin, cos, abs, sqrt } = Math

function cup(b, root, a, r, h, nest) {
  const { patch, bead, accent, base, close, rng } = b
  const pt = shift(root, up, h * (nest ? 0.046 : 0.13))
  b.stem(root, pt, r * 0.25, r * 0.313, base)
  // Trace a closed section from the foot, over the rim and back to the bowl.
  const wall = nest ? 0.13 : 0.089
  patch(
    close ? 32 : 20,
    close ? 60 : 32,
    3,
    (u, t) => {
      const theta = tau * u
      const outside = t < 0.5,
        k = 1 - abs(2 * t - 1)
      const ripple = nest
        ? 0.039 * cos(19 * theta)
        : 0.081 * cos(5 * theta + a) + 0.044 * sin(11 * theta - a)
      const span =
        r * (0.006 + k ** 0.42 * (0.92 + 0.08 * k + ripple) * (outside ? 1 : 1 - wall * (1 - k) ** 0.3))
      const y = h * (0.69 * k ** (nest ? 1 : 1.63) + (outside ? 0 : 0.14 * (1 - k)) + 0.13 * ripple)
      const edge = mix(outside ? base : accent, colour('#f4d4ad'), k ** 15 * 0.73)
      const tint = shade(edge, 0.45 + 0.67 * k + (nest ? 0.12 * cos(19 * theta) : 0))
      return [shift(pt, polar(theta), span).addScaledVector(up, y + 0.072 * span * cos(a + theta)), tint]
    },
    { wrap: true, minRows: 8, minCols: 12 },
  )
  if (nest)
    for (let j = 0; j < 5; j++) {
      const loc = shift(pt, polar(j * turn), r * 0.26 * sqrt(j)).addScaledVector(
        up,
        h * (0.35 + 0.08 * rng()),
      )
      bead(loc, r * 0.235, h * 0.084, b.varied(colour('#aba691')), {
        axis: polar(j * turn, 0.37, 0.929).normalize(),
        cols: 9,
        rows: 5,
      })
    }
}
function shelf(b) {
  const {
    patch,
    phase,
    rng,
    random,
    close,
    base,
    accent,
    m: { count, width },
  } = b
  for (let j = 0; j < count; j++) {
    const a = phase + j * turn + 0.16 * random(),
      size = width * (0.71 + 0.35 * rng())
    const root = polar(a, 0.085, j * 0.052)
    patch(
      close ? 28 : 18,
      close ? 52 : 32,
      3,
      (u, t) => {
        const d = a + (u - 0.5) * 2.538
        const k = 1 - abs(2 * t - 1)
        const fold = 0.16 * sin(5 * d) + 0.041 * cos(21 * d + k)
        const at = shift(root, polar(d), size * (0.009 + k * (1 + fold)))
        at.y += size * (k * (0.19 + fold * 0.53) + 0.082 * sin(2 * pi * t))
        const c =
          t < 0.5 ? mix(base, accent, clamp(0.18 + 0.12 * cos(k * 31 + fold * 3) + k ** 6)) : accent
        return [at, shade(c, 0.5 + k * 0.57)]
      },
      { minRows: 6, minCols: 10 },
    )
  }
}
function reishi(b) {
  const {
    patch,
    sweep,
    bead,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  const rimGlow = mix(accent, colour('#ffd89a'), 0.45)
  const poreTint = mix(colour('#d8c8a8'), accent, 0.22)
  // Knotty lacquered basal mycelium mat
  for (let m = 0; m < 4; m++) {
    const ma = phase + m * turn
    bead(polar(ma, 0.09 * (m ? 1 : 0), 0.04), 0.14 + 0.05 * rng(), 0.055, shade(base, 0.72), {
      rows: 5,
      cols: 9,
      shape: (z, x) => 1 + 0.12 * sin(5 * x + z * 3),
    })
  }
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.24 * random()
    const q = sqrt((i + 0.2) / count)
    const h = (0.46 + 0.56 * (1 - 0.35 * q)) * (0.86 + 0.24 * rng())
    const reach = (0.18 + 0.32 * q) * (0.85 + 0.3 * rng())
    const root = polar(a, 0.06 * q, 0.02)
    const path = (t) =>
      shift(root, polar(a + 0.25 * sin(t * pi + i)), reach * t ** 1.15).addScaledVector(
        up,
        h * t ** 0.85,
      )
    const stalkR = width * (0.11 + 0.04 * (1 - q))
    sweep(path, (t) => stalkR * (1.28 - 0.38 * t + 0.12 * sin(t * 9)), shade(base, 0.82), {
      rows: close ? 10 : 7,
      cols: close ? 10 : 7,
      tile: 0,
      minRows: 4,
      paint: (t) => mix(shade(base, 0.72), varied(base, 0.15), t),
    })
    const tip = path(1)
    const fanSize = width * (0.78 + 0.42 * (1 - 0.3 * q)) * (0.88 + 0.24 * rng())
    const capHue = varied(accent, 0.16)
    patch(
      close ? 24 : 16,
      close ? 44 : 28,
      3,
      (u, t) => {
        const fanAng = (u - 0.5) * 3.5
        const d = a + fanAng
        const k = 1 - abs(2 * t - 1)
        const outside = t < 0.5
        // Reniform (kidney-shaped) Ganoderma fan silhouette with wavy lobe margin
        const kidney =
          0.78 + 0.22 * cos(fanAng * 0.9) + 0.08 * cos(5 * fanAng + i) + 0.035 * sin(11 * fanAng)
        const radialSpan = fanSize * (0.04 + k ** 0.82 * kidney)
        const ringWave = 0.028 * sin(k * 26 + 1.5 * cos(3 * fanAng))
        const thick = fanSize * (0.11 * (1 - 0.45 * k) + 0.055 * sin(pi * k))
        const liftY =
          fanSize * (0.14 * k * (1 - 0.35 * k) + 0.045 * cos(4 * fanAng) * k) +
          (outside ? thick * 0.65 + fanSize * ringWave : -thick * 0.48)
        const at = shift(tip, polar(d), radialSpan).addScaledVector(up, liftY)
        const ringBand = clamp(0.5 + 0.45 * cos(k * 28 + 1.6 * sin(3 * fanAng)))
        const upperCol =
          k > 0.84
            ? mix(capHue, rimGlow, clamp((k - 0.84) / 0.16))
            : mix(base, capHue, clamp(0.18 + 0.74 * k * (0.72 + 0.28 * ringBand)))
        const c = outside ? shade(upperCol, 0.78 + 0.36 * k) : shade(poreTint, 0.58 + 0.46 * k)
        return [at, c]
      },
      { minRows: 6, minCols: 10 },
    )
  }
}

function biolumCap(b) {
  const {
    patch,
    sweep,
    bead,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  // Damp mossy mycelium cushion at base
  bead(polar(0, 0, 0.035), 0.32, 0.055, shade(base, 0.65), {
    rows: 5,
    cols: 12,
    shape: (z, x) => 1 + 0.14 * cos(5 * x),
  })
  const glowTip = mix(accent, colour('#e4fffc'), 0.35)
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.2 * random()
    const q = sqrt((i + 0.15) / count)
    const h = (0.36 + 0.68 * (1 - 0.42 * q)) * (0.82 + 0.3 * rng())
    const r = width * (0.62 + 0.46 * (1 - 0.35 * q)) * (0.85 + 0.28 * rng())
    const foot = polar(a, q * 0.36, 0.02)
    const leanOut = (0.12 + 0.26 * q) * (0.8 + 0.35 * rng())
    const path = (t) =>
      shift(foot, polar(a + 0.28 * sin(t * 3.2 + i)), leanOut * t + 0.04 * sin(t * pi)).addScaledVector(
        up,
        h * t,
      )
    const stipeR = r * 0.088
    sweep(path, (t) => stipeR * (1.35 - 0.55 * t + 0.08 * sin(t * 7)), base, {
      rows: close ? 12 : 8,
      cols: close ? 9 : 6,
      tile: 0,
      minRows: 4,
      paint: (t) => mix(shade(base, 0.7), mix(base, accent, 0.65), t * t),
    })
    const tip = path(1)
    const capCol = varied(base, 0.15)
    // Upper translucent bell cap
    patch(
      close ? 18 : 11,
      close ? 48 : 28,
      3,
      (u, t) => {
        const d = u * tau
        const flute = 0.072 * cos(d * 16 + i) + 0.04 * sin(d * 7 - i)
        const rad = r * (0.015 + t ** 0.85 * (1 + flute * t))
        const bellY = r * (0.58 * (1 - t ** 1.55) - 0.08 * t + 0.045 * flute * t)
        const at = shift(tip, polar(d), rad).addScaledVector(up, bellY)
        const c = mix(capCol, glowTip, clamp(t ** 1.8 * 0.92 + 0.08 * cos(d * 16)))
        return [at, shade(c, 0.72 + 0.48 * t)]
      },
      { wrap: true, minRows: 5, minCols: 10 },
    )
    // Luminous fluted gill underside
    patch(
      close ? 12 : 8,
      close ? 48 : 28,
      2,
      (u, t) => {
        const d = u * tau
        const gill = 0.036 * sin(d * 32) * (1 - 0.25 * t)
        const flute = 0.072 * cos(d * 16 + i) + 0.04 * sin(d * 7 - i)
        const rad = r * (0.04 + 0.96 * t * (1 + flute * t))
        const y = r * (-0.06 * (1 - t) - 0.08 * t + gill)
        const at = shift(tip, polar(d), rad).addScaledVector(up, y)
        const c = mix(accent, glowTip, clamp(0.35 + 0.55 * t + gill * 6))
        return [at, shade(c, 0.82 + 0.35 * t)]
      },
      { wrap: true, minRows: 4, minCols: 10 },
    )
    // Tiny glowing spore droplets beneath the cap rim
    if (i < 7) {
      for (let s = 0; s < 3; s++) {
        const sa = a + s * turn + i
        const sp = shift(tip, polar(sa), r * (0.45 + 0.42 * rng())).addScaledVector(
          up,
          -r * (0.14 + 0.16 * rng()),
        )
        bead(sp, r * 0.055, r * 0.065, glowTip, { cols: 5, rows: 3, fine: true })
      }
    }
  }
}

function rotShelf(b) {
  const {
    patch,
    sweep,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  const darkRot = shade(base, 0.55)
  const paleEdge = mix(accent, colour('#d7dec2'), 0.38)
  // Gnarled decaying vertical anchor spine
  const spinePath = (t) => polar(phase + 0.5 * sin(t * 4), 0.045 * sin(t * pi), t * 0.96)
  sweep(spinePath, (t) => 0.085 * (1.25 - 0.45 * t) * (1 + 0.12 * sin(t * 15)), darkRot, {
    rows: close ? 12 : 8,
    cols: close ? 10 : 7,
    tile: 0,
    minRows: 4,
    paint: (t, a) => shade(darkRot, 0.72 + 0.28 * cos(a * 5 + t * 9)),
  })
  for (let j = 0; j < count; j++) {
    const frac = j / Math.max(1, count - 1)
    const a = phase + (frac - 0.5) * 3.4 + 0.55 * sin(j * 2.1) + 0.16 * random()
    const size = width * (0.52 + 0.56 * sin(frac * pi * 0.85 + 0.25)) * (0.82 + 0.32 * rng())
    const root = spinePath(0.08 + frac * 0.82)
    const shelfTint = varied(base, 0.2)
    patch(
      close ? 20 : 14,
      close ? 40 : 26,
      3,
      (u, t) => {
        const d = a + (u - 0.5) * 2.65
        const k = 1 - abs(2 * t - 1)
        const outside = t < 0.5
        const tatter = 0.15 * sin(6 * d + j) + 0.07 * cos(15 * d - k * 4) + 0.035 * sin(27 * d)
        const span = size * (0.03 + k * (0.96 + tatter))
        const curlY =
          size *
          (0.12 * k - 0.18 * k * k + 0.085 * tatter * k + (outside ? 0.065 : -0.045) * (1 - 0.5 * k))
        const at = shift(root, polar(d), span).addScaledVector(up, curlY)
        const band = clamp(0.35 + 0.35 * cos(k * 29 + tatter * 4) + 0.3 * k ** 3)
        const c = outside
          ? mix(mix(darkRot, shelfTint, band), paleEdge, clamp((k - 0.72) / 0.28))
          : mix(darkRot, accent, 0.25 + 0.5 * k)
        return [at, shade(c, outside ? 0.62 + 0.48 * k : 0.45 + 0.38 * k)]
      },
      { minRows: 5, minCols: 8 },
    )
    // Hanging decay/mycelial drips beneath larger brackets
    if (j % 3 === 1) {
      const dripRoot = shift(root, polar(a), size * 0.58).addScaledVector(up, -size * 0.05)
      const dripLen = size * (0.28 + 0.22 * rng())
      sweep(
        (t) =>
          shift(dripRoot, polar(a + 0.5 * t), dripLen * 0.1 * sin(t * 4)).addScaledVector(
            up,
            -dripLen * t,
          ),
        (t) => size * 0.032 * (1 - 0.85 * t),
        shade(accent, 0.78),
        { rows: 5, cols: 5, tile: 0, fine: true, minRows: 2 },
      )
    }
  }
}

function sporeCluster(b) {
  const {
    sweep,
    bead,
    blade,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  const poreGlow = mix(accent, colour('#f4d8ff'), 0.42)
  // Swollen mycelial base mound
  bead(polar(0, 0, 0.05), 0.28, 0.075, shade(base, 0.7), {
    rows: 6,
    cols: 12,
    shape: (z, x) => 1 + 0.15 * sin(6 * x + z * 4),
  })
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.22 * random()
    const q = sqrt((i + 0.15) / count)
    const h = (0.42 + 0.58 * (1 - 0.38 * q)) * (0.82 + 0.3 * rng())
    const sacR = width * (0.64 + 0.42 * (1 - 0.3 * q)) * (0.85 + 0.28 * rng())
    const foot = polar(a, q * 0.34, 0.02)
    const path = (t) =>
      shift(foot, polar(a + 0.42 * sin(t * 4.5 + i)), (0.14 + 0.24 * q) * t).addScaledVector(
        up,
        h * 0.62 * t,
      )
    sweep(path, (t) => sacR * (0.34 - 0.12 * t + 0.07 * cos(t * 8)), shade(base, 0.85), {
      rows: close ? 10 : 7,
      cols: close ? 10 : 7,
      tile: 0,
      minRows: 3,
      paint: (t) => mix(shade(base, 0.72), base, t),
    })
    const top = path(1)
    // Volva / sinewy calyx lobes cradling the spore sac
    for (let k = 0; k < 4; k++) {
      blade(top, a + (k * tau) / 4 + 0.3 * i, sacR * 1.15, sacR * 0.55, sacR * 0.42, shade(base, 0.85), {
        rows: 7,
        cols: 4,
        tile: 1,
        fold: 0.35,
        arch: sacR * 0.25,
        minRows: 3,
        paint: (t, x, c) => mix(c, accent, t * 0.45),
      })
    }
    // Ribbed bulbous spore sac
    const sacCenter = shift(top, up, sacR * 0.88)
    const sacCol = varied(accent, 0.18)
    bead(sacCenter, sacR, sacR * 1.05, sacCol, {
      rows: close ? 18 : 12,
      cols: close ? 24 : 16,
      tile: 3,
      shape: (z, x) => 1 + 0.14 * cos(z * pi) + 0.085 * sin(9 * x + z * 3.5),
      paint: (t, x) => {
        const rib = 0.5 + 0.5 * sin(9 * x + t * 5)
        return shade(
          mix(base, mix(sacCol, poreGlow, clamp((t - 0.55) / 0.45)), clamp(0.18 + 0.82 * t)),
          0.72 + 0.36 * rib,
        )
      },
    })
    // Apical ruptured spore chimney
    const crown = shift(sacCenter, up, sacR * 0.96)
    sweep(
      (t) => shift(crown, up, sacR * 0.36 * t),
      (t) => sacR * (0.34 - 0.1 * t + 0.08 * t * t),
      poreGlow,
      { rows: 5, cols: 12, tile: 3, minRows: 2 },
    )
    // Budding spore pustules
    for (let pIdx = 0; pIdx < 5; pIdx++) {
      const pa = a + pIdx * turn + i
      const py = 0.15 + 0.55 * rng()
      const pustule = shift(
        sacCenter,
        polar(pa),
        sacR * sqrt(Math.max(0.05, 1 - py * py)) * 0.98,
      ).addScaledVector(up, sacR * py)
      bead(pustule, sacR * 0.14, sacR * 0.14, poreGlow, { cols: 6, rows: 4, fine: true })
    }
  }
}

function blightMold(b) {
  const {
    bead,
    blade,
    stem,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  const mildew = mix(accent, colour('#dce3c0'), 0.35)
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.25 * random()
    const q = sqrt((i + 0.1) / count)
    const r = width * (0.58 + 0.48 * (1 - 0.35 * q)) * (0.8 + 0.35 * rng())
    const foot = polar(a, q * 0.95, 0)
    const h = (0.34 + 0.42 * (1 - 0.3 * q)) * (0.78 + 0.4 * rng())
    const matCol = varied(base, 0.24)
    // Undulating velvety mycelial mold mound
    bead(shift(foot, up, h * 0.32), r * 1.15, h * 0.44, matCol, {
      rows: close ? 10 : 6,
      cols: close ? 14 : 9,
      tile: 3,
      shape: (z, x) => 1 + 0.16 * sin(5 * x + i) + 0.09 * cos(9 * x - z * 4),
      paint: (t, x, c) =>
        mix(shade(c, 0.65 + 0.45 * t), mildew, clamp((t - 0.55) * 1.8) * (0.5 + 0.5 * cos(7 * x))),
    })
    // Ruffled foliose blight crust lobes creeping outward
    const lobes = close ? 4 : 3
    for (let j = 0; j < lobes; j++) {
      const la = a + (j * tau) / lobes + 0.35 * random()
      const len = r * (1.25 + 0.55 * rng())
      blade(shift(foot, up, h * 0.12), la, len, h * 0.16, r * 0.62, matCol, {
        rows: close ? 10 : 6,
        cols: close ? 6 : 4,
        tile: 1,
        fold: 0.18,
        ripple: 0.16,
        flare: 0.55,
        arch: h * 0.14,
        minRows: 3,
        edge: (t) => 0.85 + 0.24 * sin(6 * pi * t + j),
        paint: (t, x, c) => mix(c, mildew, clamp(0.18 + 0.68 * t * t + 0.25 * abs(x))),
      })
    }
    // Pin-mold fruiting stalks with tiny terminal sporangia heads
    const pins = close ? 5 : 3
    for (let pIdx = 0; pIdx < pins; pIdx++) {
      const pa = a + pIdx * turn + i * 0.7
      const start = shift(foot, polar(pa), r * 0.55 * rng()).addScaledVector(up, h * 0.48)
      const end = shift(start, polar(pa + 0.4 * random()), r * 0.28).addScaledVector(
        up,
        h * (0.42 + 0.46 * rng()),
      )
      stem(start, end, r * 0.028, r * 0.014, shade(accent, 0.78), { cols: 4, fine: true })
      bead(end, r * 0.088, r * 0.088, mildew, { rows: 4, cols: 6, fine: true })
    }
  }
}

function coralAntler(b, root, a, len, r, depth, lean, tint, tipGlow) {
  const bend = b.random() * 0.36
  const path = (t) =>
    shift(root, polar(a + bend * t), lean * len * t * (0.7 + 0.3 * t)).addScaledVector(
      up,
      len * t * (1 + 0.12 * sin(t * pi)),
    )
  const end = path(1)
  b.sweep(path, (t) => r * (1.05 - (depth ? 0.32 : 0.72 * t) * t), tint, {
    rows: b.close ? 7 : 5,
    cols: b.close ? 8 : 5,
    minRows: 2,
    tile: 3,
    fine: depth === 0,
    paint: (t) => mix(tint, depth === 0 ? tipGlow : b.accent, t * (depth ? 0.36 : 0.92)),
  })
  if (depth === 0) {
    // Swollen glowing apical coral bead
    b.bead(end, r * 0.55, r * 0.75, tipGlow, { rows: 4, cols: 6, fine: true })
    return
  }
  const forks = depth >= 2 ? 3 : 2
  for (let i = 0; i < forks; i++) {
    const angle = a + turn * i + 0.48 * b.random()
    coralAntler(
      b,
      i === 0 ? end : path(0.72 + 0.18 * b.rng()),
      angle,
      len * (0.56 + 0.28 * b.rng()),
      r * 0.7,
      depth - 1,
      0.34 + 0.44 * b.rng(),
      mix(tint, b.accent, 0.3),
      tipGlow,
    )
  }
}

function jadeCoral(b) {
  const {
    bead,
    phase,
    rng,
    random,
    base,
    accent,
    m: { count, width },
  } = b
  const tipGlow = mix(accent, colour('#e5fff6'), 0.42)
  // Fleshy celadon-jade basal mycelium cluster
  bead(polar(0, 0, 0.09), 0.24, 0.12, shade(base, 0.85), {
    rows: 6,
    cols: 12,
    shape: (z, x) => 1 + 0.14 * sin(5 * x),
  })
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.18 * random()
    const q = sqrt((i + 0.15) / count)
    const h = (0.32 + 0.24 * (1 - 0.35 * q)) * (0.85 + 0.25 * rng())
    const r = width * (0.9 + 0.35 * (1 - q))
    coralAntler(b, polar(a, 0.16 * q, 0.08), a, h, r, 3, 0.24 + 0.42 * q, base, tipGlow)
  }
}

function emberCinder(b) {
  const {
    patch,
    bead,
    blade,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    varied,
    m: { count, width },
  } = b
  const emberCore = mix(accent, colour('#ffe27a'), 0.42)
  const charCrust = shade(base, 0.72)
  // Charred mycelial crust scales around base
  for (let s = 0; s < 8; s++) {
    const sa = phase + (s * tau) / 8 + 0.2 * random()
    blade(polar(sa, 0.1, 0.01), sa, 0.36 + 0.18 * rng(), 0.04, 0.16, charCrust, {
      rows: 5,
      cols: 3,
      tile: 1,
      ripple: 0.18,
      minRows: 2,
      paint: (t, x, c) => mix(c, accent, clamp((0.35 - t) * 0.9)),
    })
  }
  for (let i = 0; i < count; i++) {
    const a = phase + i * turn + 0.22 * random()
    const q = sqrt(i / Math.max(1, count))
    const h = (0.58 + 0.46 * (1 - 0.35 * q)) * (0.84 + 0.28 * rng())
    const r = width * (0.58 + 0.46 * (1 - 0.3 * q)) * (0.86 + 0.24 * rng())
    const root = polar(a, width * sqrt(i) * 1.08, 0.01)
    const pt = shift(root, up, h * 0.12)
    b.stem(root, pt, r * 0.28, r * 0.34, charCrust, { tile: 0 })
    const bowlGlow = varied(accent, 0.14)
    patch(
      close ? 26 : 18,
      close ? 48 : 30,
      3,
      (u, t) => {
        const theta = tau * u
        const outside = t < 0.5
        const k = 1 - abs(2 * t - 1)
        const crack = 0.1 * cos(6 * theta + a) + 0.055 * sin(13 * theta - a)
        const span = r * (0.02 + k ** 0.46 * (0.94 + 0.08 * k + crack) * (outside ? 1 : 0.86))
        const y = h * (0.72 * k ** 1.48 + (outside ? 0 : 0.12 * (1 - k)) + 0.12 * crack)
        const at = shift(pt, polar(theta), span).addScaledVector(up, y + 0.06 * span * cos(a + theta))
        const col = outside
          ? mix(charCrust, bowlGlow, clamp(k ** 5 * 0.55 + Math.max(0, crack) * 2.2))
          : mix(emberCore, bowlGlow, clamp(k ** 0.85))
        return [at, shade(col, outside ? 0.48 + 0.48 * k : 0.95 + 0.38 * (1 - k * 0.5))]
      },
      { wrap: true, minRows: 6, minCols: 12 },
    )
    // Glowing ember-spore pearls inside each cup bowl
    for (let e = 0; e < 3; e++) {
      const ea = a + e * turn
      const loc = shift(pt, polar(ea), r * 0.24 * (0.4 + 0.6 * rng())).addScaledVector(
        up,
        h * (0.24 + 0.12 * rng()),
      )
      bead(loc, r * 0.14, h * 0.09, emberCore, { cols: 6, rows: 4, fine: true })
    }
  }
}

export function woodlandFungi(b) {
  const {
    blade,
    bead,
    sweep,
    phase,
    rng,
    random,
    base,
    accent,
    close,
    m: { form: f, count, width: w },
  } = b
  if (f === 'sulphur') return shelf(b)
  if (f === 'reishi') return reishi(b)
  if (f === 'biolumCap') return biolumCap(b)
  if (f === 'rotShelf') return rotShelf(b)
  if (f === 'sporeCluster') return sporeCluster(b)
  if (f === 'blightMold') return blightMold(b)
  if (f === 'jadeCoral') return jadeCoral(b)
  if (f === 'emberCinder') return emberCinder(b)
  for (let i = 0; i < count; i++) {
    const a = phase + turn * i,
      q = sqrt(i / count),
      h = (1 - 0.34 * q) * (0.86 + 0.22 * rng()),
      r = w * h
    if (f === 'violet') {
      tuft(b, polar(a, 0.274 * q), a, h * 0.41, r, 4, q * 0.64, base)
    } else if (f === 'elfcup' || f === 'nest') {
      const nest = f === 'nest'
      cup(b, polar(a, w * sqrt(i) * 1.19), a, r, h * (nest ? 1 : 0.71), nest)
    } else if (f === 'earthstar') {
      const root = polar(a, q * 1.35)
      const middle = shift(root, up, r * 0.78)
      const lobes = 7 + i
      for (let j = 0; j < lobes; j++) {
        blade(middle, a + (j * tau) / lobes, r * 2.45, -r * 0.74, r * 0.78, base, {
          arch: r * 0.536,
          twist: random() * 0.37,
          rows: 14,
          cols: 6,
          fold: 0.31,
          ripple: 0.065,
          edge: (t) => 1.51 - t,
          paint: (t, x, c) => mix(c, accent, 0.56 * abs(x) ** 4),
        })
      }
      bead(shift(middle, up, r * 0.925), r, r * 0.898, accent, {
        cols: close ? 28 : 18,
        rows: close ? 21 : 14,
        shape: (z) => 1 - 0.16 * z,
        paint: (t, x, c) => shade(c, 0.71 + 0.32 * t + 0.064 * cos(x * 8)),
      })
      const top = shift(middle, up, r * 1.77)
      sweep(
        (t) => shift(top, up, r * t * 0.34),
        (t) => r * (0.374 - 0.213 * t),
        base,
        { rows: 6, cols: 19, tile: 3 },
      )
      bead(shift(top, up, r * 0.345), r * 0.142, r * 0.025, colour('#382b23'))
    } else if (f === 'mane') {
      const centre = polar(a, q * 0.475, 0.73 - 0.371 * q)
      bead(centre, r, r * 0.82, base, {
        rows: 12,
        cols: 18,
        shape: (z, x) => 1 + 0.068 * sin(x * 5 + z * 7),
      })
      for (let j = 0; j < 142; j++) {
        const y = (1.78 * j) / 142 - 1,
          d = j * turn
        const pt = shift(centre, polar(d), r * sqrt(1 - y * y) * 0.912).addScaledVector(up, 0.81 * y * r)
        const len = (0.62 + 0.36 * rng() - 0.32 * y) * r
        sweep(
          (t) => shift(pt, polar(d), len * 0.267 * sin(t * 1.74)).addScaledVector(up, -len * t),
          (t) => r * 0.116 * (1 - 0.972 * t * t),
          b.varied(accent, 0.17),
          { cols: close ? 7 : 4, rows: close ? 7 : 4, fine: j % 3 !== 0, tile: 2 },
        )
      }
    } else if (f === 'spindle') {
      const root = polar(a, q * 0.31),
        reach = 0.29 * q + 0.18 * rng()
      sweep(
        (t) => shift(root, polar(a + 0.36 * sin(5 * t + i)), t * reach).addScaledVector(up, h * t),
        (t) => r * (0.59 + 0.71 * sin(t * pi * 0.78)) * (1 - 0.984 * t ** 8),
        base,
        {
          rows: close ? 21 : 12,
          cols: close ? 9 : 6,
          minRows: 5,
          tile: 3,
          paint: (t) => mix(base, accent, t),
        },
      )
    } else {
      const root = polar(a, q * 0.71)
      const path = (t) =>
        shift(root, polar(a + 0.32 * sin(t * 3)), q * 0.26 * t).addScaledVector(up, h * 0.82 * t)
      sweep(path, (t) => r * (0.093 + 0.046 * sin(3 * t)), base, { rows: 9, cols: 8 })
      const tip = path(1)
      b.patch(
        close ? 24 : 16,
        close ? 72 : 36,
        3,
        (u, t) => {
          const d = u * tau,
            k = 1 - abs(2 * t - 1)
          const rim = 0.097 * cos(d * 5 + i) + 0.049 * sin(d * 11)
          const gills = t > 0.5 ? 0.054 * sin(d * 17) : 0
          const at = shift(tip, polar(d), r * (0.008 + k * (1 + rim)))
          at.y += r * (0.34 * k + 0.23 * sin(t * tau) + k * rim + gills)
          return [at, shade(t < 0.5 ? accent : base, 0.91 + 0.32 * k + gills * 4)]
        },
        { wrap: true, minRows: 6, minCols: 9 },
      )
    }
  }
}
