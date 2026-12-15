import * as T from 'three'
import { createTreeColliders, testCapsuleCollision } from '../src/colliders.js'
import './collision-test.css'

// S2 Huli character probe scale (Lin): 1.80 m tall, 0.35 m capsule radius.
const PROBE_HEIGHT = 1.8
const PROBE_RADIUS = 0.35

const COLORS = {
  trunk: 0xd4a656, // Antique Zhou bronze-gold
  branch: 0x52b8a5, // Spirit jade
  soft: 0x52b8a5, // Soft bush / foliage proxy jade
  solidHit: 0xe84233, // Cinnabar fox-fire red
  brushHit: 0xf2c14e, // Warm spirit gold
  probe: 0x58d4be, // Character probe jade
  probeRing: 0xd4a656, // Push-radius bronze hairline
  slash: 0xe84a36, // Fox-dash slash cinnabar
}

const UP = new T.Vector3(0, 1, 0)

// Build crisp architectural wireframe LineSegments for a capsule centred at origin
// along local +Y, with cylinder height `cylLen` and hemisphere radius `radius`.
function createCapsuleWireGeometry(radius, cylLen, segments = 20) {
  const half = cylLen * 0.5
  const verts = []
  const pushSeg = (ax, ay, az, bx, by, bz) => {
    verts.push(ax, ay, az, bx, by, bz)
  }

  // Equator rings at top & bottom hemisphere joins (plus midpoint ring if tall)
  const ringYs = cylLen > radius * 0.6 ? [-half, 0, half] : [-half, half]
  for (const y of ringYs) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2
      const a1 = ((i + 1) / segments) * Math.PI * 2
      pushSeg(
        Math.cos(a0) * radius,
        y,
        Math.sin(a0) * radius,
        Math.cos(a1) * radius,
        y,
        Math.sin(a1) * radius,
      )
    }
  }

  // 4 longitudinal ribs along the cylinder shaft
  if (cylLen > 1e-4) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const x = Math.cos(a) * radius
      const z = Math.sin(a) * radius
      pushSeg(x, -half, z, x, half, z)
    }
  }

  // Two orthogonal meridian hemisphere arcs at top (+half) and bottom (-half)
  const arcSteps = Math.max(8, segments >> 1)
  for (const plane of [0, Math.PI / 2]) {
    const cx = Math.cos(plane)
    const cz = Math.sin(plane)
    for (let i = 0; i < arcSteps; i++) {
      const t0 = (i / arcSteps) * Math.PI
      const t1 = ((i + 1) / arcSteps) * Math.PI
      // Top cap (0..PI around XZ -> Y >= 0)
      const r0 = Math.cos(t0) * radius
      const y0 = Math.sin(t0) * radius
      const r1 = Math.cos(t1) * radius
      const y1 = Math.sin(t1) * radius
      pushSeg(r0 * cx, half + y0, r0 * cz, r1 * cx, half + y1, r1 * cz)
      // Bottom cap
      pushSeg(r0 * cx, -half - y0, r0 * cz, r1 * cx, -half - y1, r1 * cz)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  return geo
}

function createRingLineGeometry(radius, segments = 48) {
  const verts = []
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2
    const a1 = ((i + 1) / segments) * Math.PI * 2
    verts.push(Math.cos(a0) * radius, 0, Math.sin(a0) * radius)
    verts.push(Math.cos(a1) * radius, 0, Math.sin(a1) * radius)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  return geo
}

function disposeObject3D(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose()
    if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
    else if (obj.material) obj.material.dispose()
  })
}

function setRangeFill(input) {
  const min = Number(input.min) || 0
  const max = Number(input.max) || 1
  const val = Number(input.value)
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0
  input.style.setProperty('--pct', pct.toFixed(1) + '%')
}

function isEditableTarget(el) {
  if (!el) return false
  const tag = el.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable ||
    !!document.querySelector('dialog[open]')
  )
}

export function createCollisionTester({
  scene,
  camera,
  controls,
  renderer,
  getTree,
  invalidate,
  notify,
  onToggle,
}) {
  const root = new T.Group()
  root.name = 'S2CollisionLab'
  root.visible = false
  scene.add(root)

  const colliderGroup = new T.Group()
  colliderGroup.name = 'S2ColliderCapsules'
  root.add(colliderGroup)

  // --- Character Capsule Probe (1.8m tall, 0.35m radius — Lin scale) ---
  const probeGroup = new T.Group()
  probeGroup.name = 'S2CharacterProbe'
  root.add(probeGroup)

  const probeCylLen = Math.max(0, PROBE_HEIGHT - 2 * PROBE_RADIUS)
  const probeWireMat = new T.LineBasicMaterial({
    color: COLORS.probe,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  })
  const probeWire = new T.LineSegments(
    createCapsuleWireGeometry(PROBE_RADIUS, probeCylLen, 24),
    probeWireMat,
  )
  probeWire.position.y = PROBE_HEIGHT * 0.5
  probeWire.renderOrder = 6
  probeGroup.add(probeWire)

  const probeShellMat = new T.MeshBasicMaterial({
    color: COLORS.probe,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const probeShell = new T.Mesh(
    new T.CapsuleGeometry(PROBE_RADIUS * 0.98, probeCylLen, 8, 16),
    probeShellMat,
  )
  probeShell.position.y = PROBE_HEIGHT * 0.5
  probeShell.renderOrder = 5
  probeGroup.add(probeShell)

  // Invisible generous pick cylinder for effortless click-dragging on the probe
  const probeHitMesh = new T.Mesh(
    new T.CylinderGeometry(PROBE_RADIUS * 1.65, PROBE_RADIUS * 1.65, PROBE_HEIGHT * 1.08, 12),
    new T.MeshBasicMaterial({ visible: false }),
  )
  probeHitMesh.position.y = PROBE_HEIGHT * 0.5
  probeGroup.add(probeHitMesh)

  // Forward-facing bronze chevron at chest height (local +Z)
  const chevronVerts = new Float32Array([
    -0.16,
    0,
    PROBE_RADIUS + 0.04,
    0,
    0,
    PROBE_RADIUS + 0.24,
    0,
    0,
    PROBE_RADIUS + 0.24,
    0.16,
    0,
    PROBE_RADIUS + 0.04,
  ])
  const chevronGeo = new T.BufferGeometry()
  chevronGeo.setAttribute('position', new T.BufferAttribute(chevronVerts, 3))
  const chevron = new T.LineSegments(
    chevronGeo,
    new T.LineBasicMaterial({
      color: COLORS.probeRing,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  )
  chevron.position.y = 0.96
  chevron.renderOrder = 6
  probeGroup.add(chevron)

  // Ground rings: inner character footprint (jade) + outer GPU push radius (bronze gold)
  const footRing = new T.LineSegments(
    createRingLineGeometry(PROBE_RADIUS, 40),
    new T.LineBasicMaterial({
      color: COLORS.probe,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  )
  footRing.position.y = 0.015
  footRing.renderOrder = 5
  probeGroup.add(footRing)

  const footDisc = new T.Mesh(
    new T.RingGeometry(PROBE_RADIUS * 0.78, PROBE_RADIUS, 36),
    new T.MeshBasicMaterial({
      color: COLORS.probe,
      transparent: true,
      opacity: 0.22,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  footDisc.rotation.x = -Math.PI / 2
  footDisc.position.y = 0.012
  footDisc.renderOrder = 5
  probeGroup.add(footDisc)

  const pushRingMat = new T.LineBasicMaterial({
    color: COLORS.probeRing,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  const pushRing = new T.LineSegments(createRingLineGeometry(1, 56), pushRingMat)
  pushRing.position.y = 0.016
  pushRing.renderOrder = 5
  probeGroup.add(pushRing)

  // --- Hit Contact Point & Normal Indicator ---
  const contactMarker = new T.Group()
  contactMarker.visible = false
  root.add(contactMarker)

  const contactSparkMat = new T.MeshBasicMaterial({
    color: COLORS.solidHit,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  })
  const contactSpark = new T.Mesh(new T.OctahedronGeometry(0.06, 0), contactSparkMat)
  contactSpark.renderOrder = 7
  contactMarker.add(contactSpark)

  const normalLineGeo = new T.BufferGeometry().setFromPoints([
    new T.Vector3(0, 0, 0),
    new T.Vector3(0, 0.45, 0),
  ])
  const normalLineMat = new T.LineBasicMaterial({
    color: COLORS.solidHit,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  })
  const normalLine = new T.Line(normalLineGeo, normalLineMat)
  normalLine.renderOrder = 7
  contactMarker.add(normalLine)

  // --- Fox-Dash / Slash Shockwave Ring ---
  const slashRingMat = new T.MeshBasicMaterial({
    color: COLORS.slash,
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const slashRing = new T.Mesh(new T.RingGeometry(0.76, 1.0, 40), slashRingMat)
  slashRing.rotation.x = -Math.PI / 2
  slashRing.visible = false
  slashRing.renderOrder = 6
  root.add(slashRing)

  // --- State ---
  let active = false
  let colliderMode = 'branches' // 'trunk' | 'branches'
  let autoWalk = false
  let pushRadius = 1.6
  let pushStrength = 1.25
  let lastSeconds = null
  let lastSpecies = null
  let walkPhase = 0

  const probePos = new T.Vector3(1.8, 0, 1.2)
  const prevProbePos = probePos.clone()
  const probeFacing = new T.Vector3(-0.83, 0, -0.55).normalize()
  let probeYaw = Math.atan2(probeFacing.x, probeFacing.z)

  // Damped spring-back state for organic foliage recovery
  const springPos = new T.Vector3(1.8, 0.9, 1.2)
  const springVel = new T.Vector3(0, 0, 0)
  const contactVel = new T.Vector3(0, 0, 0)
  const contactCenter = new T.Vector3(1.8, 0.9, 1.2)

  // Fox-Dash / Slash impulse wave state
  let slashTimer = 0
  const SLASH_DURATION = 0.62
  const slashOrigin = new T.Vector3()
  const slashDir = new T.Vector3(0, 0, -1)

  // Asset spatial info & active colliders
  let colliderData = { capsules: [] }
  let capsuleMeshes = [] // { wire, shell, solid, baseColor, baseOpacity, shellOpacity }
  let assetCenterXZ = new T.Vector2(0, 0)
  let assetHorizRadius = 1.2
  let assetHeight = 2.0

  // Pointer & keyboard state
  const keys = new Set()
  let dragging = false
  let activePointerId = null
  const raycaster = new T.Raycaster()
  const pointerNdc = new T.Vector2()
  const groundPlane = new T.Plane(UP, 0)
  const dragHit = new T.Vector3()
  const dragOffset = new T.Vector3()
  const camForward = new T.Vector3()
  const camRight = new T.Vector3()
  const moveDelta = new T.Vector3()

  // --- Floating S2 Mini-HUD ---
  const hud = document.createElement('section')
  hud.id = 'collisionHud'
  hud.hidden = true
  hud.setAttribute('aria-label', 'Collision and Contact Test Lab')
  hud.innerHTML = `
    <div class="cl-head">
      <div class="cl-title">
        <span class="cl-diamond" aria-hidden="true">◆</span>
        <strong>Collision Lab</strong>
      </div>
      <button type="button" class="cl-close" data-cl="close" title="Close Collision Lab" aria-label="Close Collision Lab">×</button>
    </div>
    <div class="cl-telemetry">
      <span class="cl-badge" data-cl="badge" data-state="clear">CLEAR</span>
      <div class="cl-metrics">
        <span class="cl-depth" data-cl="depth">0.0 cm</span>
        <span class="cl-caps" data-cl="caps">0 capsules</span>
      </div>
    </div>
    <div class="cl-actions">
      <button type="button" class="cl-btn" data-cl="walk" aria-pressed="false" title="Walk Lin probe smoothly through foliage and around trunk">Auto Walk</button>
      <button type="button" class="cl-btn cl-slash" data-cl="slash" title="Send a sharp Fox-Dash directional shockwave through foliage">Fox-Dash</button>
    </div>
    <div class="cl-mode" role="group" aria-label="Collider mode">
      <button type="button" data-cl-mode="trunk" aria-pressed="false">Trunk</button>
      <button type="button" data-cl-mode="branches" aria-pressed="true">Trunk + Limbs</button>
    </div>
    <div class="cl-sliders">
      <label class="cl-slider">
        <span class="cl-slider-head"><span>Push radius</span><output data-cl="radiusOut">1.60 m</output></span>
        <input type="range" data-cl="radius" min="0.4" max="4.0" step="0.05" value="1.6" />
      </label>
      <label class="cl-slider">
        <span class="cl-slider-head"><span>Push strength</span><output data-cl="strengthOut">1.25</output></span>
        <input type="range" data-cl="strength" min="0" max="2.5" step="0.05" value="1.25" />
      </label>
    </div>
    <div class="cl-hint">
      <span>Drag probe · <kbd>↑↓←→</kbd> / <kbd>IJKL</kbd></span>
      <span>Lin 1.8m</span>
    </div>
  `

  const stage = document.getElementById('stage') ?? renderer.domElement.parentElement ?? document.body
  stage.append(hud)

  const ui = {
    close: hud.querySelector('[data-cl="close"]'),
    badge: hud.querySelector('[data-cl="badge"]'),
    depth: hud.querySelector('[data-cl="depth"]'),
    caps: hud.querySelector('[data-cl="caps"]'),
    walk: hud.querySelector('[data-cl="walk"]'),
    slash: hud.querySelector('[data-cl="slash"]'),
    modeButtons: [...hud.querySelectorAll('[data-cl-mode]')],
    radius: hud.querySelector('[data-cl="radius"]'),
    radiusOut: hud.querySelector('[data-cl="radiusOut"]'),
    strength: hud.querySelector('[data-cl="strength"]'),
    strengthOut: hud.querySelector('[data-cl="strengthOut"]'),
  }
  setRangeFill(ui.radius)
  setRangeFill(ui.strength)
  pushRing.scale.setScalar(pushRadius)

  let lastTelemetryKey = ''
  function updateTelemetry(state, depthMetres, solidCount, totalCount) {
    const depthCm = (depthMetres * 100).toFixed(1)
    const key = `${state}|${depthCm}|${solidCount}|${totalCount}`
    if (key === lastTelemetryKey) return
    lastTelemetryKey = key
    ui.badge.dataset.state = state
    ui.badge.textContent = state === 'hit' ? 'SOLID HIT' : state === 'brush' ? 'FOLIAGE BRUSH' : 'CLEAR'
    ui.depth.textContent = `${depthCm} cm`
    ui.caps.textContent =
      totalCount === 0
        ? '0 capsules'
        : solidCount === totalCount
          ? `${totalCount} solid cap${totalCount === 1 ? '' : 's'}`
          : `${totalCount} caps · ${solidCount} solid`
  }

  function syncModeButtons() {
    for (const btn of ui.modeButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.clMode === colliderMode))
    }
  }

  function syncWalkButton() {
    ui.walk.setAttribute('aria-pressed', String(autoWalk))
    ui.walk.textContent = autoWalk ? 'Stop Walk' : 'Auto Walk'
  }

  function clearTreeContact(tree) {
    if (!tree?.updateWind) return
    try {
      tree.updateWind(lastSeconds ?? 0, 0, { contact: null, contactOnly: true })
    } catch {
      // Ignore disposed or unsupported tree instances.
    }
  }

  function buildCollidersForTree(tree) {
    disposeObject3D(colliderGroup)
    colliderGroup.clear()
    capsuleMeshes = []
    colliderData = { capsules: [] }

    if (!tree) {
      updateTelemetry('clear', 0, 0, 0)
      return
    }

    const box = tree.bounds?.isEmpty?.() === false ? tree.bounds : new T.Box3().setFromObject(tree)
    const size = box.getSize(new T.Vector3())
    const center = box.getCenter(new T.Vector3())
    assetCenterXZ.set(center.x, center.z)
    assetHorizRadius = Math.max(0.4, Math.hypot(size.x * 0.5, size.z * 0.5))
    assetHeight = Math.max(0.2, size.y)

    let capsules = []
    try {
      const fullBushes = createTreeColliders(tree, 'bushes')
      if (colliderMode === 'trunk') {
        const trunkOnly = createTreeColliders(tree, 'trunk')
        if (trunkOnly?.capsules?.length) {
          const softOnly = (fullBushes?.capsules ?? []).filter((c) => !c.solid)
          capsules = [...trunkOnly.capsules.map((c) => ({ ...c, solid: true })), ...softOnly]
        } else {
          capsules = fullBushes?.capsules ?? []
        }
      } else {
        capsules = fullBushes?.capsules ?? []
      }
    } catch {
      capsules = []
    }

    colliderData = { version: 1, mode: colliderMode, capsules }

    const startV = new T.Vector3()
    const endV = new T.Vector3()
    const midV = new T.Vector3()
    const dirV = new T.Vector3()
    const quat = new T.Quaternion()

    for (const cap of capsules) {
      startV.fromArray(cap.start)
      endV.fromArray(cap.end)
      midV.addVectors(startV, endV).multiplyScalar(0.5)
      dirV.subVectors(endV, startV)
      const cylLen = dirV.length()
      const solid =
        cap.solid !== false && (cap.part === 'trunk' || cap.part === 'branch' || cap.part === 'rock')
      const baseColor = solid ? (cap.part === 'branch' ? COLORS.branch : COLORS.trunk) : COLORS.soft
      const baseOpacity = solid ? 0.86 : 0.36
      const shellOpacity = solid ? 0.08 : 0.035

      const holder = new T.Group()
      holder.position.copy(midV)
      if (cylLen > 1e-5) {
        dirV.divideScalar(cylLen)
        quat.setFromUnitVectors(UP, dirV)
        holder.quaternion.copy(quat)
      }

      const wireMat = new T.LineBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
      })
      const wire = new T.LineSegments(
        createCapsuleWireGeometry(cap.radius, cylLen, solid ? 18 : 16),
        wireMat,
      )
      wire.renderOrder = 5
      holder.add(wire)

      const shellMat = new T.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: shellOpacity,
        depthWrite: false,
        side: T.DoubleSide,
      })
      const shell = new T.Mesh(new T.CapsuleGeometry(cap.radius * 0.99, cylLen, 6, 12), shellMat)
      shell.renderOrder = 4
      holder.add(shell)

      colliderGroup.add(holder)
      capsuleMeshes.push({
        wire,
        shell,
        solid,
        baseColor,
        baseOpacity,
        shellOpacity,
      })
    }
  }

  function resetProbeNearAsset() {
    const startDist = Math.min(Math.max(1.15, assetHorizRadius * 0.95 + 0.55), 5.5)
    probePos.set(assetCenterXZ.x + startDist * 0.78, 0, assetCenterXZ.y + startDist * 0.62)
    prevProbePos.copy(probePos)
    const contactY = Math.min(0.9, Math.max(0.22, assetHeight * 0.5))
    springPos.set(probePos.x, contactY, probePos.z)
    springVel.set(0, 0, 0)
    contactVel.set(0, 0, 0)
    probeFacing.set(assetCenterXZ.x - probePos.x, 0, assetCenterXZ.y - probePos.z)
    if (probeFacing.lengthSq() > 1e-5) probeFacing.normalize()
    else probeFacing.set(0, 0, -1)
    probeYaw = Math.atan2(probeFacing.x, probeFacing.z)
    syncProbeTransform()
  }

  function syncProbeTransform() {
    probeGroup.position.set(probePos.x, probePos.y, probePos.z)
    probeGroup.rotation.y = probeYaw
    pushRing.scale.setScalar(pushRadius)
  }

  function triggerSlash() {
    if (!active) return
    slashTimer = SLASH_DURATION
    slashOrigin.copy(probePos)
    // Aim toward the plant centre if outside it, otherwise along current facing direction.
    const toTreeX = assetCenterXZ.x - probePos.x
    const toTreeZ = assetCenterXZ.y - probePos.z
    const dist = Math.hypot(toTreeX, toTreeZ)
    if (dist > 0.25) {
      slashDir.set(toTreeX / dist, 0, toTreeZ / dist)
      probeFacing.copy(slashDir)
      probeYaw = Math.atan2(probeFacing.x, probeFacing.z)
    } else {
      slashDir.copy(probeFacing).normalize()
    }
    // Kick the spring velocity strongly along the slash direction for dramatic whip + spring-back.
    springVel.addScaledVector(slashDir, 5.2)
    springVel.y += 0.85
    invalidate?.()
  }

  function evaluateCollisionAndContact(dt, seconds) {
    const tree = getTree?.()
    if (!tree) return false

    // Measure probe instantaneous velocity on ground plane
    const vx = dt > 1e-4 ? (probePos.x - prevProbePos.x) / dt : 0
    const vz = dt > 1e-4 ? (probePos.z - prevProbePos.z) / dt : 0
    prevProbePos.copy(probePos)

    // Determine effective interaction center Y (character chest for tall trees/bushes, lower for small fungi)
    const targetY = Math.min(0.95, Math.max(0.18, assetHeight * 0.55))

    // During Fox-Dash / Slash, sweep a traveling shockwave front forward across the plant
    let slashBoost = 0
    let targetX = probePos.x
    let targetZ = probePos.z
    if (slashTimer > 0) {
      slashTimer = Math.max(0, slashTimer - dt)
      const progress = 1 - slashTimer / SLASH_DURATION
      const sweepDist = Math.min(Math.max(1.8, assetHorizRadius * 1.45), 4.2) * progress
      targetX = slashOrigin.x + slashDir.x * sweepDist
      targetZ = slashOrigin.z + slashDir.z * sweepDist
      // Underdamped shockwave envelope: crisp forward snap followed by damped recoil
      slashBoost = Math.exp(-progress * 3.8) * Math.cos(progress * Math.PI * 2.4)
      slashRing.visible = true
      slashRing.position.set(targetX, Math.min(0.85, Math.max(0.12, assetHeight * 0.45)), targetZ)
      const ringScale = 0.45 + progress * Math.max(pushRadius * 1.35, 1.8)
      slashRing.scale.setScalar(ringScale)
      slashRingMat.opacity = Math.max(0, (1 - progress) * 0.72)
    } else {
      slashRing.visible = false
    }

    // Damped spring-damper follower for natural inertia & spring-back recovery
    const stiffness = 58
    const damping = 9.2
    const ax = (targetX - springPos.x) * stiffness - springVel.x * damping
    const ay = (targetY - springPos.y) * stiffness - springVel.y * damping
    const az = (targetZ - springPos.z) * stiffness - springVel.z * damping
    springVel.x += ax * dt
    springVel.y += ay * dt
    springVel.z += az * dt
    springPos.x += springVel.x * dt
    springPos.y += springVel.y * dt
    springPos.z += springVel.z * dt

    // Combine probe travel velocity + damped spring velocity + slash impulse
    contactCenter.copy(springPos)
    contactVel.set(
      vx * 0.35 + springVel.x * 0.42 + slashDir.x * slashBoost * 2.8,
      springVel.y * 0.25 + Math.abs(slashBoost) * 0.45,
      vz * 0.35 + springVel.z * 0.42 + slashDir.z * slashBoost * 2.8,
    )
    // Clamp velocity vector to keep shader bend realistic
    const velLen = contactVel.length()
    if (velLen > 4.5) contactVel.multiplyScalar(4.5 / velLen)

    // Effective radius expands slightly during Fox-Dash shockwave
    const effectiveRadius = pushRadius + (slashTimer > 0 ? 0.65 * (1 - slashTimer / SLASH_DURATION) : 0)
    const effectiveStrength = pushStrength * (slashTimer > 0 ? 1.45 : 1.0)

    if (tree.updateWind) {
      tree.updateWind(seconds, 0, {
        contact: {
          pos: contactCenter,
          vel: contactVel,
          radius: effectiveRadius,
          strength: effectiveStrength,
        },
        contactOnly: true,
      })
    }

    // Analytical capsule-vs-capsule collision test against active colliders
    const result = testCapsuleCollision(colliderData, probePos, PROBE_RADIUS, PROBE_HEIGHT)
    const hitSet = new Set(result.hitIndices)

    let solidCount = 0
    for (let i = 0; i < capsuleMeshes.length; i++) {
      const item = capsuleMeshes[i]
      if (item.solid) solidCount++
      const isHit = hitSet.has(i)
      if (isHit) {
        const hitColor = item.solid ? COLORS.solidHit : COLORS.brushHit
        item.wire.material.color.setHex(hitColor)
        item.wire.material.opacity = 1.0
        item.shell.material.color.setHex(hitColor)
        item.shell.material.opacity = item.solid ? 0.26 : 0.14
      } else {
        item.wire.material.color.setHex(item.baseColor)
        item.wire.material.opacity = item.baseOpacity
        item.shell.material.color.setHex(item.baseColor)
        item.shell.material.opacity = item.shellOpacity
      }
    }

    // Check if foliage brush is active even when just within push radius of soft canopy
    let telemetryState = 'clear'
    if (result.hit && result.solid) {
      telemetryState = 'hit'
    } else if (result.hit && !result.solid) {
      telemetryState = 'brush'
    } else if (
      effectiveStrength > 0.02 &&
      Math.hypot(probePos.x - assetCenterXZ.x, probePos.z - assetCenterXZ.y) <
        assetHorizRadius + effectiveRadius * 0.72
    ) {
      telemetryState = 'brush'
    }

    // Update probe visual tint & contact point spark
    const probeTint =
      telemetryState === 'hit'
        ? COLORS.solidHit
        : telemetryState === 'brush'
          ? COLORS.brushHit
          : COLORS.probe
    probeWireMat.color.setHex(probeTint)
    probeShellMat.color.setHex(probeTint)
    probeShellMat.opacity = telemetryState === 'hit' ? 0.22 : 0.12

    if (result.hit) {
      contactMarker.visible = true
      const [cx, cy, cz] = result.closestPoint
      const [nx, ny, nz] = result.normal
      contactMarker.position.set(cx, cy, cz)
      const markerColor = result.solid ? COLORS.solidHit : COLORS.brushHit
      contactSparkMat.color.setHex(markerColor)
      normalLineMat.color.setHex(markerColor)
      const posAttr = normalLineGeo.getAttribute('position')
      posAttr.setXYZ(1, nx * 0.42, ny * 0.42, nz * 0.42)
      posAttr.needsUpdate = true
    } else {
      contactMarker.visible = false
    }

    updateTelemetry(telemetryState, result.depth, solidCount, capsuleMeshes.length)

    const springDistSq =
      (springPos.x - targetX) ** 2 + (springPos.y - targetY) ** 2 + (springPos.z - targetZ) ** 2
    const springSpeedSq = springVel.lengthSq()
    const motionActive =
      slashTimer > 0 || springDistSq > 1e-5 || springSpeedSq > 1e-4 || vx * vx + vz * vz > 1e-4
    return motionActive
  }

  // --- Pointer dragging on ground plane ---
  function updateNdc(event) {
    const rect = renderer.domElement.getBoundingClientRect()
    pointerNdc.x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    pointerNdc.y = -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
  }

  function pointerHitsProbe(event) {
    updateNdc(event)
    raycaster.setFromCamera(pointerNdc, camera)
    if (raycaster.intersectObject(probeHitMesh, false).length > 0) return true
    if (raycaster.ray.intersectPlane(groundPlane, dragHit)) {
      const dist = Math.hypot(dragHit.x - probePos.x, dragHit.z - probePos.z)
      return dist <= Math.max(PROBE_RADIUS * 1.85, 0.65)
    }
    return false
  }

  function onPointerDown(event) {
    if (!active || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey) return
    const directHit = pointerHitsProbe(event)
    if (!directHit && !event.shiftKey) return
    updateNdc(event)
    raycaster.setFromCamera(pointerNdc, camera)
    if (!raycaster.ray.intersectPlane(groundPlane, dragHit)) return

    dragging = true
    activePointerId = event.pointerId
    if (autoWalk) {
      autoWalk = false
      syncWalkButton()
    }
    if (directHit) {
      dragOffset.set(probePos.x - dragHit.x, 0, probePos.z - dragHit.z)
    } else {
      dragOffset.set(0, 0, 0)
      probePos.set(dragHit.x, 0, dragHit.z)
    }
    if (controls) controls.enabled = false
    renderer.domElement.setPointerCapture?.(event.pointerId)
    renderer.domElement.style.cursor = 'grabbing'
    event.stopImmediatePropagation?.()
    invalidate?.()
  }

  function onPointerMove(event) {
    if (!active) return
    if (dragging) {
      if (activePointerId !== null && event.pointerId !== activePointerId) return
      updateNdc(event)
      raycaster.setFromCamera(pointerNdc, camera)
      if (raycaster.ray.intersectPlane(groundPlane, dragHit)) {
        const nx = dragHit.x + dragOffset.x
        const nz = dragHit.z + dragOffset.z
        const dx = nx - probePos.x
        const dz = nz - probePos.z
        if (dx * dx + dz * dz > 1e-6) {
          probeFacing.set(dx, 0, dz).normalize()
          probeYaw = Math.atan2(probeFacing.x, probeFacing.z)
        }
        probePos.set(nx, 0, nz)
        syncProbeTransform()
        invalidate?.()
      }
      return
    }
    if (event.buttons === 0) {
      renderer.domElement.style.cursor = pointerHitsProbe(event) ? 'grab' : ''
    }
  }

  function endDrag(event) {
    if (!dragging) return
    if (
      activePointerId !== null &&
      event?.pointerId !== undefined &&
      event.pointerId !== activePointerId
    )
      return
    dragging = false
    if (activePointerId !== null) {
      renderer.domElement.releasePointerCapture?.(activePointerId)
      activePointerId = null
    }
    if (controls) controls.enabled = true
    renderer.domElement.style.cursor = ''
    invalidate?.()
  }

  // --- Keyboard movement (Arrows / IJKL) ---
  const MOVE_CODES = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyI',
    'KeyJ',
    'KeyK',
    'KeyL',
  ])

  function onKeyDown(event) {
    if (!active || !MOVE_CODES.has(event.code) || isEditableTarget(event.target)) return
    keys.add(event.code)
    if (autoWalk) {
      autoWalk = false
      syncWalkButton()
    }
    event.preventDefault()
    invalidate?.()
  }

  function onKeyUp(event) {
    if (keys.delete(event.code)) invalidate?.()
  }

  function onBlur() {
    keys.clear()
    endDrag()
  }

  const canvas = renderer.domElement
  // Capture phase so dragging the probe intercepts before OrbitControls starts orbiting
  canvas.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)

  // --- HUD event bindings ---
  ui.close.onclick = () => setActive(false)
  ui.walk.onclick = () => {
    autoWalk = !autoWalk
    syncWalkButton()
    invalidate?.()
  }
  ui.slash.onclick = () => triggerSlash()

  for (const btn of ui.modeButtons) {
    btn.onclick = () => {
      const next = btn.dataset.clMode
      if (next === colliderMode) return
      colliderMode = next
      syncModeButtons()
      buildCollidersForTree(getTree?.())
      evaluateCollisionAndContact(0, lastSeconds ?? 0)
      invalidate?.()
    }
  }

  ui.radius.oninput = () => {
    pushRadius = Number(ui.radius.value)
    ui.radiusOut.textContent = `${pushRadius.toFixed(2)} m`
    setRangeFill(ui.radius)
    syncProbeTransform()
    evaluateCollisionAndContact(0, lastSeconds ?? 0)
    invalidate?.()
  }

  ui.strength.oninput = () => {
    pushStrength = Number(ui.strength.value)
    ui.strengthOut.textContent = pushStrength.toFixed(2)
    setRangeFill(ui.strength)
    evaluateCollisionAndContact(0, lastSeconds ?? 0)
    invalidate?.()
  }

  function setActive(flag) {
    const next = Boolean(flag)
    if (next === active) return active
    active = next
    root.visible = active
    hud.hidden = !active
    lastSeconds = null

    const tree = getTree?.()
    if (active) {
      buildCollidersForTree(tree)
      const species = tree?.recipe?.species ?? null
      if (species !== lastSpecies) {
        lastSpecies = species
        resetProbeNearAsset()
      } else {
        syncProbeTransform()
      }
      evaluateCollisionAndContact(0, performance.now() * 0.001)
      notify?.('Collision Lab active — drag Lin probe or press Auto Walk / Fox-Dash')
    } else {
      autoWalk = false
      syncWalkButton()
      keys.clear()
      endDrag()
      slashTimer = 0
      slashRing.visible = false
      contactMarker.visible = false
      clearTreeContact(tree)
      canvas.style.cursor = ''
    }
    renderer.shadowMap.needsUpdate = true
    onToggle?.(active)
    invalidate?.()
    return active
  }

  return {
    toggle() {
      return setActive(!active)
    },
    setActive,
    isActive() {
      return active
    },
    triggerSlash,
    onTreeChanged(tree) {
      const species = tree?.recipe?.species ?? null
      if (!active) {
        lastSpecies = species
        return
      }
      buildCollidersForTree(tree)
      if (species !== lastSpecies) {
        lastSpecies = species
        resetProbeNearAsset()
      }
      evaluateCollisionAndContact(0, lastSeconds ?? performance.now() * 0.001)
      renderer.shadowMap.needsUpdate = true
      invalidate?.()
    },
    update(seconds) {
      if (!active) return false
      const now = Number.isFinite(seconds) ? seconds : performance.now() * 0.001
      const dt = lastSeconds === null ? 0.016 : Math.min(0.05, Math.max(0, now - lastSeconds))
      lastSeconds = now

      let moved = false

      // 1. Keyboard movement (camera-relative XZ)
      if (keys.size > 0 && !dragging) {
        camera.getWorldDirection(camForward)
        camForward.y = 0
        if (camForward.lengthSq() < 1e-6) camForward.set(0, 0, -1)
        else camForward.normalize()
        camRight.crossVectors(camForward, UP).normalize()

        moveDelta.set(0, 0, 0)
        if (keys.has('ArrowUp') || keys.has('KeyI')) moveDelta.add(camForward)
        if (keys.has('ArrowDown') || keys.has('KeyK')) moveDelta.sub(camForward)
        if (keys.has('ArrowRight') || keys.has('KeyL')) moveDelta.add(camRight)
        if (keys.has('ArrowLeft') || keys.has('KeyJ')) moveDelta.sub(camRight)

        if (moveDelta.lengthSq() > 1e-6) {
          moveDelta.normalize()
          const speed = Math.min(3.4, Math.max(1.2, assetHorizRadius * 1.15))
          probePos.addScaledVector(moveDelta, speed * dt)
          probeFacing.copy(moveDelta)
          probeYaw = Math.atan2(probeFacing.x, probeFacing.z)
          moved = true
        }
      }

      // 2. Smooth Auto Walk-Through figure-8 pass through bushes/canopy & grazing trunk
      if (autoWalk && !dragging) {
        walkPhase += dt * 0.88
        const spanX = Math.min(Math.max(1.05, assetHorizRadius * 1.18 + 0.32), 4.6)
        const spanZ = Math.min(Math.max(0.75, assetHorizRadius * 0.85 + 0.2), 3.4)
        // Lemniscate-like curve that sweeps through the canopy/bush, grazes the trunk core,
        // and swings wide enough on each lobe for full spring-back observation.
        const nx = assetCenterXZ.x + Math.sin(walkPhase) * spanX
        const nz =
          assetCenterXZ.y + Math.sin(walkPhase * 2) * 0.55 * spanZ + 0.18 * spanZ * Math.cos(walkPhase)
        const dx = nx - probePos.x
        const dz = nz - probePos.z
        if (dx * dx + dz * dz > 1e-6) {
          probeFacing.set(dx, 0, dz).normalize()
          probeYaw = Math.atan2(probeFacing.x, probeFacing.z)
        }
        probePos.set(nx, 0, nz)
        moved = true
      }

      if (moved) syncProbeTransform()

      const motionActive = evaluateCollisionAndContact(dt, now)
      const needsMoreFrames = autoWalk || keys.size > 0 || dragging || motionActive
      if (moved || motionActive) {
        renderer.shadowMap.needsUpdate = true
        invalidate?.()
      }
      return needsMoreFrames
    },
    dispose() {
      setActive(false)
      canvas.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      disposeObject3D(root)
      scene.remove(root)
      hud.remove()
    },
  }
}
