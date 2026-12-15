import { Vector3 as V, MathUtils } from 'three'

// Locate the first unobstructed ring of a scaffold branch, root arch, or split stem.
// Work in the transported trunk frame so the attachment also follows a leaning tree.
export function junction(parent, t, points, radius, opts = {}) {
  const { relaxed = false, safeCheck = false, flare = 1.32 } = opts
  if (!(t > (relaxed ? 0.01 : 0.05) && t < 0.97)) return
  const { path, sides, wood } = parent
  if (!path || path.length < 3) return
  const row = t * (path.length - 1)
  const i = Math.max(1, Math.min(path.length - 2, Math.round(row)))
  const tangent = path[i + 1]
    .clone()
    .sub(path[i - 1])
    .normalize()
  const radial = (s) => new V().fromArray(wood.pos, 3 * (i * (sides + 1) + s)).sub(path[i])
  const x = radial(0)
  const r =
    (x.length() +
      radial(sides / 2).length() +
      radial(sides / 4).length() +
      radial((3 * sides) / 4).length()) /
    4
  if (r < 1e-4) return
  if (radius > (relaxed ? 1.18 : 0.95) * r || radius < (relaxed ? 0.04 : 0.06) * r) return
  x.normalize()
  const y = tangent.clone().cross(x).normalize()
  const maxK = Math.min(points.length - 2, Math.floor((points.length - 1) * (relaxed ? 0.42 : 0.6)))
  const minSine = relaxed ? 0.34 : 0.27
  const clearance = r + (relaxed ? 1.15 : 1.3) * radius
  for (let k = 1; k <= maxK; k++) {
    const d = points[k].clone().sub(points[0])
    const out = d.clone().addScaledVector(tangent, -d.dot(tangent))
    if (out.length() < clearance) continue
    out.normalize()
    d.normalize()
    const sine = d.dot(out)
    if (sine < minSine) return
    const rise = d.dot(tangent) / sine
    if (relaxed && Math.abs(rise) > 2.4) return
    const pitch = Math.max(1e-4, path[i + 1].distanceTo(path[i - 1]) / 2)
    const centre = row + (r * rise) / pitch
    if (relaxed) {
      if (centre < 0.5 || centre + (1.4 * radius) / (pitch * sine) >= path.length - 0.5) return
    } else if (centre + (1.7 * radius) / (pitch * sine) >= path.length - 1) return
    const angle = Math.atan2(out.dot(y), out.dot(x))
    const across = tangent.clone().cross(out)
    // Convert offsets around the limb into fractional trunk rows and columns.
    const flareScale = MathUtils.clamp(flare, 1.18, 1.38)
    function footprint(offset) {
      const vertical = offset.dot(tangent) - rise * offset.dot(out)
      const bend = Math.asin(MathUtils.clamp((1.12 * flareScale * offset.dot(across)) / r, -0.86, 0.86))
      return [
        MathUtils.clamp(
          centre +
            (vertical * (vertical < 0 ? 1.24 * flareScale : 1.04 * flareScale) -
              rise * r * (1 - Math.cos(bend))) /
              pitch,
          0,
          path.length - 1.001,
        ),
        ((angle + bend) * sides) / (2 * Math.PI),
      ]
    }
    function project(point, surfacePoint) {
      const offset = point.clone().sub(points[0])
      const bend = Math.atan2(offset.dot(across), offset.dot(out))
      const distance = point.distanceTo(surfacePoint)
      // Continue the trunk's UVs down the sides of the collar. Roll the
      // chart over the lip rather than stretching a single texel along it.
      const vertical = offset.dot(tangent) - rise * r
      const side = offset.dot(across)
      const roll = (distance * 0.31) / Math.max(0.001, Math.hypot(side, vertical))
      const v = MathUtils.clamp(
        row + (offset.dot(tangent) - roll * vertical) / pitch,
        0,
        path.length - 1.001,
      )
      const u = ((angle + bend - (roll * side) / r) * sides) / (2 * Math.PI)
      return surface(parent, v, u, true)
    }
    const extra = relaxed ? 6 : 5
    if (relaxed || safeCheck) {
      // Pre-commit collar sanity check: reject any collar whose projected footprint
      // wraps excessively around the trunk, clamps to ground row 0 from above, or stretches a webbing sheet.
      const uAx = Math.abs(d.y) < 0.85 ? new V(0, 1, 0) : new V(1, 0, 0)
      uAx.addScaledVector(d, -uAx.dot(d)).normalize()
      const vAx = d.clone().cross(uAx).normalize()
      const checkRad = radius * 1.22
      const maxSpan = Math.max(2.2 * (r + radius), 1.6 * r)
      const rows = k + extra
      const sampleOffset = new V()
      const sampleTip = new V()
      for (let s = 0; s < 8; s++) {
        const ang = (s * Math.PI * 2) / 8
        sampleOffset
          .copy(uAx)
          .multiplyScalar(Math.cos(ang) * checkRad)
          .addScaledVector(vAx, Math.sin(ang) * checkRad)
        const rawSin = (1.12 * flareScale * sampleOffset.dot(across)) / r
        if (Math.abs(rawSin) >= 0.912) return
        const [rowF, colF] = footprint(sampleOffset)
        if (rowF <= 0.001 && points[k].y > Math.max(1.5 * r, 0.9)) return
        const base = surface(parent, rowF, colF)
        sampleTip.copy(points[k]).add(sampleOffset)
        const dist = base.pos.distanceTo(sampleTip)
        if (!Number.isFinite(dist) || dist > maxSpan || dist / rows > 0.72) return
      }
    }
    const focus = [...points[0].clone().addScaledVector(d, r / sine), radius * 2.25, ...out]
    return { parent, k, d, footprint, project, focus, extra, flare: flareScale }
  }
}

// Sample the same two triangles as the trunk mesh. Unwrap before interpolation
// so a socket crossing the cylindrical UV seam doesn't smear the grain.
export function surface({ wood, sides, loops }, row, col, uvOnly = false) {
  const turn = Math.floor(col / sides)
  col -= sides * turn
  const a = Math.floor(row) * (sides + 1) + Math.floor(col)
  const u = col % 1,
    v = row % 1
  const b = a + (u > v ? 1 : sides + 1),
    c = a + sides + 2
  const w0 = 1 - Math.max(u, v),
    w1 = Math.abs(u - v),
    w2 = Math.min(u, v)
  const read = (arr, j, n = 3) => arr[a * n + j] * w0 + arr[b * n + j] * w1 + arr[c * n + j] * w2
  if (uvOnly) return { u: read(wood.uv, 0, 2) + turn * loops, v: read(wood.uv, 1, 2) }
  const vec = (arr) => new V(read(arr, 0), read(arr, 1), read(arr, 2))
  return { pos: vec(wood.pos), normal: vec(wood.nor).normalize(), tint: vec(wood.tint) }
}

export function fitJunction(
  { parent, k, d, footprint, project, extra, flare = 1.36 },
  start,
  sides,
  points,
  tileHeight,
  joints,
) {
  const { wood } = parent
  const rows = k + extra
  const point = new V(),
    n = new V()
  const ridgeGain = MathUtils.clamp((flare - 1) * 0.32, 0.06, 0.18)
  for (let s = 0; s <= sides; s++) {
    const end = start + rows * (sides + 1) + s
    const tip = new V().fromArray(wood.pos, 3 * end)
    const offset = tip.clone().sub(points[k])
    const base = surface(parent, ...footprint(offset))
    const normal = new V().fromArray(wood.nor, 3 * end)
    const tint = new V().fromArray(wood.tint, 3 * end)
    // Leave the root just under the bark, sculpt a raised branch-bark collar lip,
    // then bend smoothly into the original branch tangent. Keep the distal ring untouched.
    const r = offset.length()
    const root = base.pos.clone().addScaledVector(base.normal, -0.04 * r)
    const span = tip.clone().sub(root)
    const len = Math.max(1e-4, span.length())
    const spanDir = span.clone().multiplyScalar(1 / len)
    // Keep Bezier control points strictly monotonic along root -> tip so collar rows never fold back.
    const liftProj = Math.min(len * 0.22, (0.08 + ridgeGain * 0.65) * r)
    const a = root.clone().lerp(tip, 0.36).addScaledVector(base.normal, liftProj)
    const backLen = Math.min(0.32 * len, 1.05 * r)
    const b = tip.clone().addScaledVector(d.dot(spanDir) > 0.25 ? d : spanDir, -backLen)
    for (let j = 0; j <= rows; j++) {
      const id = start + j * (sides + 1) + s
      const t = j / rows,
        f = 1 - t,
        w = MathUtils.smoothstep(t, 0.08, 0.92)
      point
        .copy(root)
        .multiplyScalar(f * f * f)
        .addScaledVector(a, 3 * t * f * f)
        .addScaledVector(b, 3 * t * t * f)
        .addScaledVector(tip, t * t * t)
      const collarSwell = Math.sin(Math.PI * t) * f * ridgeGain * Math.min(r * 0.28, len * 0.1)
      if (collarSwell > 1e-5) point.addScaledVector(base.normal, collarSwell)
      point.toArray(wood.pos, id * 3)
      n.copy(base.normal)
        .lerp(normal, w)
        .normalize()
        .toArray(wood.nor, id * 3)
      n.copy(base.tint)
        .lerp(tint, w)
        .toArray(wood.tint, id * 3)
      wood.uv[id * 2] = wood.uv[end * 2]
      wood.uv[id * 2 + 1] = wood.uv[end * 2 + 1] - (f * len) / tileHeight
      // Project the socket collar smoothly into the parent grain.
      const uv = project(point, base.pos)
      joints.push(id, uv.u, uv.v, 1 - MathUtils.smoothstep(t, 0.08, 0.68))
    }
  }
  // Refine interior collar normals from actual Bezier collar geometry, keeping row 0
  // seamlessly matched to the parent trunk normal and row `rows` untouched.
  const stride = sides + 1
  const posArr = wood.pos
  const norArr = wood.nor
  for (let j = 1; j < rows; j++) {
    const blendGeo = Math.sin((Math.PI * j) / rows) * 0.72
    for (let s = 0; s <= sides; s++) {
      const sPrev = s === 0 ? sides - 1 : s - 1
      const sNext = s === sides ? 1 : s + 1
      const iA = (start + j * stride + sPrev) * 3
      const iB = (start + j * stride + sNext) * 3
      const iC = (start + (j - 1) * stride + s) * 3
      const iD = (start + (j + 1) * stride + s) * 3
      const tx = posArr[iB] - posArr[iA],
        ty = posArr[iB + 1] - posArr[iA + 1],
        tz = posArr[iB + 2] - posArr[iA + 2]
      const bx = posArr[iD] - posArr[iC],
        by = posArr[iD + 1] - posArr[iC + 1],
        bz = posArr[iD + 2] - posArr[iC + 2]
      const nx = by * tz - bz * ty
      const ny = bz * tx - bx * tz
      const nz = bx * ty - by * tx
      const len = Math.hypot(nx, ny, nz)
      if (len > 1e-7) {
        const o = (start + j * stride + s) * 3
        const inv = 1 / len
        // Preserve winding orientation while aligning smoothly with collar surface
        const sign = nx * norArr[o] + ny * norArr[o + 1] + nz * norArr[o + 2] < 0 ? -inv : inv
        const mx = norArr[o] * (1 - blendGeo) + nx * sign * blendGeo
        const my = norArr[o + 1] * (1 - blendGeo) + ny * sign * blendGeo
        const mz = norArr[o + 2] * (1 - blendGeo) + nz * sign * blendGeo
        const mLen = Math.hypot(mx, my, mz)
        if (mLen > 1e-7) {
          norArr[o] = mx / mLen
          norArr[o + 1] = my / mLen
          norArr[o + 2] = mz / mLen
        }
      }
    }
  }
}
