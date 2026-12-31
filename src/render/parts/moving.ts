import * as THREE from 'three'
import type { Part } from '../../core/build.ts'
import { PROP, STEERING, type PartDef } from '../../core/catalog.ts'
import type { Sim } from '../../core/sim.ts'
import { PLATE } from '../../core/units.ts'
import { setDetail, type Entry, type PartBatch, type MovingSlots, type WheelSlots } from './batch.ts'
import { COLD, FIELD, TAIL } from './finishes.ts'

const pos = new THREE.Vector3(),
  quat = new THREE.Quaternion(),
  one = new THREE.Vector3(1, 1, 1)
const scaleTmp = new THREE.Vector3(),
  local = new THREE.Matrix4()
const spin = new THREE.Quaternion(),
  X = new THREE.Vector3(1, 0, 0)
const HUB = new THREE.Vector3(0, STEERING.y, STEERING.z),
  COLUMN = new THREE.Vector3(0, 1, 0).applyAxisAngle(
    new THREE.Vector3(1, 0, 0),
    THREE.MathUtils.degToRad(STEERING.tilt),
  )
const NOSE = new THREE.Vector3(0, PROP.y, PROP.z),
  AXLE = new THREE.Vector3(),
  SHAFT = new THREE.Vector3(0, 0, 1)
const UPWARD = new THREE.Vector3(0, 1, 0),
  _bTop = new THREE.Vector3(),
  _bMouth = new THREE.Vector3(),
  _bUp = new THREE.Vector3(),
  _bSpin = new THREE.Quaternion(),
  _bYaw = new THREE.Quaternion(),
  _lit = new THREE.Color()

/** Turns a steering wheel or the blades of a propeller. */
export function updateSteering(shadowBatch: PartBatch, entry: Entry, w: WheelSlots, turn: number) {
  w.turn = turn
  // Turns about the column or the shaft, through the middle.
  const { prop, marine, p } = entry.link.part.def,
    hub = marine ? AXLE.set(0, p!.y, p!.z) : prop ? NOSE : HUB
  local
    .makeRotationFromQuaternion(
      quat.setFromAxisAngle(marine === 'rudder' ? UPWARD : prop || marine === 'motor' ? SHAFT : COLUMN, turn),
    )
    .setPosition(pos.copy(hub).applyQuaternion(quat).negate().add(hub))
    .premultiply(entry.matrix)
  moveSlots(shadowBatch, entry, w)
}

function moveSlots(shadowBatch: PartBatch, entry: Entry, w: MovingSlots) {
  for (const s of w.main) {
    s.batch.mesh.setMatrixAt(s.id, local)
    setDetail(s, entry.lod, entry.visible)
  }
  for (const s of w.shadow) {
    shadowBatch.mesh.setMatrixAt(s.id, local)
    shadowBatch.mesh.setVisibleAt(s.id, entry.visible)
  }
}

/** Each hub moves with its own wheel. Scale only the spring between the two cups. */
export function updateSuspension(sim: Sim, shadowBatch: PartBatch, entry: Entry) {
  const l = entry.link,
    slots = entry.suspension!
  const { springTop, springBase } = l.part.def.p!
  let left = 0,
    right = 0
  // Use axle space so reversed or upside-down axles still move the correct side.
  for (const edge of l.part.edges) {
    if (edge.kind !== 'pin') continue
    const pin = edge.a === l ? edge.b : edge.a
    const w = sim.vehicles.wheels.get(pin.part.id)
    if (!w) continue
    const lift = w.lift * w.up.dot(pos.set(0, 1, 0).applyQuaternion(l.quat))
    if (pos.copy(pin.pos).sub(l.pos).applyQuaternion(quat.copy(l.quat).invert()).x < 0) left = lift
    else right = lift
  }
  // Blender emits the +X hub and coil last, including on a one-pin mount.
  for (let i = 0; i < slots.length; i += 2) {
    const lift = i === slots.length - 2 ? right : left
    local.makeTranslation(0, lift, 0).premultiply(entry.matrix)
    moveSlots(shadowBatch, entry, slots[i])
    const stretch = lift / (springTop - springBase)
    local
      .makeScale(1, 1 - stretch, 1)
      .setPosition(0, springTop * stretch, 0)
      .premultiply(entry.matrix)
    moveSlots(shadowBatch, entry, slots[i + 1])
  }
}

/** A pad glows softly when it is on, and brighter the nearer the ground it pushes on. */
function padLight(sim: Sim, { id, def }: Part) {
  const s = sim.vehicles.pads.get(id)
  if (!s?.fill) return 0
  const near = Math.max(0, Math.min(1, 2 - s.gap / (def.hover!.ride * 1.3)))
  return s.fill * (0.25 + 0.6 * near)
}
/** Match the light to the actual fraction of lift. The field shader handles the moving arcs. */
export function updateField(sim: Sim, entry: Entry) {
  const { part } = entry.link,
    lit = part.def.hover ? padLight(sim, part) : (sim.vehicles.balloons.get(part.id)?.fill ?? 0)
  if (lit === entry.lit) return
  entry.lit = lit
  _lit.copy(COLD).lerp(FIELD, lit)
  for (const s of entry.main)
    if ((s.batch.mesh.material as THREE.Material).name === 'field') s.batch.mesh.setColorAt(s.id, _lit)
}

/** The envelope floats upright above its pod, whichever way the pod is tipped, and trails as it moves. */
export function updateBalloon(
  sim: Sim,
  shadowBatch: PartBatch,
  bodyMat: THREE.Matrix4,
  entry: Entry,
  lod: number,
  visible: boolean,
) {
  const b = entry.balloon!,
    l = entry.link
  const s = sim.vehicles.balloons.get(l.part.id)
  const show = !!(visible && s?.fill)
  if (!show) {
    if (b.shown) {
      b.shown = false
      for (let i = 0; i < b.envMain.length; i++) b.envMain[i].batch.mesh.setVisibleAt(b.envMain[i].id, false)
      for (let i = 0; i < b.envSh.length; i++) shadowBatch.mesh.setVisibleAt(b.envSh[i].id, false)
      for (let i = 0; i < b.ropeMain.length; i++) b.ropeMain[i].batch.mesh.setVisibleAt(b.ropeMain[i].id, false)
      for (let i = 0; i < b.ropeSh.length; i++) shadowBatch.mesh.setVisibleAt(b.ropeSh[i].id, false)
    }
    return
  }
  const f = s!.fill,
    rise = 1 - (1 - f) ** 2,
    fat = Math.max(0.02, f * f * (3 - 2 * f)),
    turn = quat.setFromRotationMatrix(bodyMat)
  const from = _bTop.set(0, l.part.def.h * PLATE - 0.02, 0).applyMatrix4(entry.matrix),
    to = _bMouth.copy(s!.spread).setY(0).applyQuaternion(turn).multiplyScalar(rise)
  to.y += s!.spread.y * rise
  to.add(s!.lean).add(from)
  // On the rail of a hoist whose lever is tried it strains upward, drawn long, and trembles.
  const tug = sim.puzzles.hoists.tug(l.group),
    sway = Math.sin(sim.time * 1.1 + l.part.id * 2.1) * 0.025 + tug * 0.07 * Math.sin(sim.time * 17 + l.part.id)
  to.y += tug * 0.16 * s!.spread.y
  _bUp.set(s!.lean.x * 0.55 + sway, 1, s!.lean.z * 0.55 + sway * 0.6).normalize()
  // Keep the seams turning with the build.
  _bSpin.setFromUnitVectors(UPWARD, _bUp).multiply(_bYaw.set(0, turn.y, 0, turn.w).normalize())
  local.compose(
    to,
    _bSpin,
    scaleTmp.set(fat * (1 - 0.12 * tug), (0.25 * f + 0.75 * fat) * (1 + 0.27 * tug), fat * (1 - 0.12 * tug)),
  )
  for (let i = 0; i < b.envMain.length; i++) {
    const m = b.envMain[i]
    m.batch.mesh.setMatrixAt(m.id, local)
    setDetail(m, lod, true)
  }
  for (let i = 0; i < b.envSh.length; i++) {
    shadowBatch.mesh.setMatrixAt(b.envSh[i].id, local)
    if (!b.shown) shadowBatch.mesh.setVisibleAt(b.envSh[i].id, true)
  }
  const span = _bUp.subVectors(to, from),
    length = span.length()
  local.compose(from, _bSpin.setFromUnitVectors(UPWARD, span.divideScalar(length)), scaleTmp.set(fat, length, fat))
  for (let i = 0; i < b.ropeMain.length; i++) {
    const m = b.ropeMain[i]
    m.batch.mesh.setMatrixAt(m.id, local)
    setDetail(m, lod, true)
  }
  for (let i = 0; i < b.ropeSh.length; i++) {
    shadowBatch.mesh.setMatrixAt(b.ropeSh[i].id, local)
    if (!b.shown) shadowBatch.mesh.setVisibleAt(b.ropeSh[i].id, true)
  }
  b.shown = true
}

/** Puts a wheel where its spring and the steering have it. */
export function placeWheel(sim: Sim, part: Part, out: THREE.Matrix4, body: THREE.Matrix4) {
  const w = sim.vehicles.wheels.get(part.id),
    l = part.links[0]
  if (!w) return
  pos.copy(l.pos).addScaledVector(w.up, w.lift)
  quat
    .setFromAxisAngle(w.up, -w.steer)
    .multiply(l.quat)
    .multiply(spin.setFromAxisAngle(X, -w.angle * w.side))
  out.multiplyMatrices(body, local.compose(pos, quat, one))
}

const ready = new THREE.Color(0x27fa9e).multiplyScalar(2.5),
  wait = new THREE.Color(0xff9700).multiplyScalar(2)

/** The actual slat and its selection outline retract together. */
export function slideSlat(mat: THREE.Matrix4, part: PartDef, i: number, amount: number) {
  const count = part.shutter!,
    advance = count * amount,
    rise = ((part.h - 1) * PLATE) / count,
    keep = Math.min(1, Math.max(0, count - i - advance))
  if (keep <= 0.001) return false
  mat.makeScale(1, keep, 1).setPosition(0, rise * (advance + i * (1 - keep)), 0)
  return true
}

/** Each leaf of the shutter disappears into the housing in turn. The bottom always follows the collider. */
export function updateDoor(shadow: PartBatch, entry: Entry, amount: number) {
  const roller = entry.roller!
  for (const s of entry.main)
    if ((s.batch.mesh.material as THREE.Material).name === 'glow')
      s.batch.mesh.setColorAt(s.id, amount === 1 ? ready : amount > 0 ? wait : TAIL)
  roller.amount = amount
  for (let i = 0; i < roller.slats.length; i++) {
    const row = roller.slats[i],
      shown = entry.visible && slideSlat(local, entry.link.part.def, i, amount)
    if (shown) local.premultiply(entry.matrix)
    for (const s of row.main) {
      if (shown) s.batch.mesh.setMatrixAt(s.id, local)
      setDetail(s, entry.lod, shown)
    }
    for (const s of row.shadow) {
      if (shown) shadow.mesh.setMatrixAt(s.id, local)
      shadow.mesh.setVisibleAt(s.id, shown)
    }
  }
}
