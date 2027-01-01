import { crownBlocks } from './headland.mjs'
import { hall, archZ, laneX, slide } from './lock-layout.mjs'
import { friendGate } from './friend-gate.mjs'
import { span, spanEngine } from './span.mjs'
import { doors, stairs } from './trials.mjs'
import { xyz, ease } from './parts.mjs'
import { rotation } from './math.mjs'
import { staticWorld, surfaces } from './course.mjs'

// The three open gate silhouettes repeat on the back of the waking island.
// The test course keeps its own unmodified deck and phone benchmark.
export const preserves = [
  { z: 36, w: 12, h: 9, act: 0 },
  { z: -18, w: 14, h: 11, act: 1 },
  { z: -42, w: 15, h: 12, act: 2 },
]
export function islandBounds() {
  const all = surfaces('titan')
  const add = (x, y, z, w, h, d, type) => all.push({ x, y, z, w, h, d, type })
  for (const { z, w, h } of preserves) {
    add(0, h + 0.9, z, w + 6, 2.3, 2.85, 'lintel')
    for (const s of [-1, 1]) {
      add(s * (w * 0.5 + 1), h * 0.5, z, 2.52, h, 3.64, 'pier')
      add(s * (w * 0.5 + 3.27), h * 0.45, z, 2.44, h * 0.9, 3.88, 'pier')
      add(s * (w * 0.5 + 11.3), 1.46, z, 13.6, 2.92, 2.14, 'low')
    }
  }
  crownBlocks(add)
  return all
}

export { stairs }
export const bridgeTop = z => 4.8 + 4.8 * Math.min(1, Math.max(0, (-z - 66) / 43))
/** How far the canyon's bridge climbs in a meter. Every section lies at this slope, so that there is no edge to trip over. */
export const bridgeSlope = 4.8 / 43
export const bridgePitch = Math.atan(bridgeSlope)
/** The slope of the bridge under somebody, level in the last meter before it, and null away from it or while it is not up. */
export const slopeAt = (z, ground) => {
  if (ground == null || z > -65 || z < -110 || Math.abs(ground - bridgeTop(z)) > 0.02) return null
  return z < -66 && z > -109 ? bridgeSlope : 0
}
/** Nobody steps off a ledge while the canyon's bridge is still on its way up: it would toss them about. */
export function behindEdge(opened, p, v) {
  const far = p.z < -87
  const edge = far ? p.z > -109.95 && p.z < -107.5 : p.z < -65.05 && p.z > -67.5
  if (!(opened[2] > 0 && opened[2] < 1) || !edge || p.y < bridgeTop(far ? -109 : -66) + 0.4) return v
  const ahead = -(v.z * Math.cos(v.yaw) - v.x * Math.sin(v.yaw))
  return ahead * (far ? -1 : 1) > 0 ? { ...v, x: 0, z: 0 } : v
}
export const drainWidth = 1.14
export const drainHeight = 0.75
export const wallWidth = 32
export const startStep = -25
export const tread = 1.22
export const trailTop = z => {
  if (z > -25) return 0
  if (z >= -66) return stairs.slice(0, 1 + Math.floor((-z - 25) / tread)).reduce((sum, s) => sum + s, 0)
  if (z > -109) return z >= span.lip || (z <= span.lip - span.tiles && z >= -107.4) ? 1.56 : -11
  return 9.6
}
// One continuous course. Static and moving collision shapes are shared by the
// renderer, the camera and Rapier. The low channel is the only open route in.
export function masonry() {
  const rows = []
  const add = (x, y, z, w, h, d, type = 'wall') => rows.push({ x, y, z, w, h, d, type })
  const slab = (near, far, y, w = 32, x = 0, type = 'paving') =>
    add(x, y - 0.5, (near + far) * 0.5, w, 1, near - far, type)
  slab(18, startStep, 0)
  let y = 0
  for (const [i, rise] of stairs.entries()) {
    y += rise
    add(0, y - 0.5 * (y + 1), startStep - tread * (i + 0.5), 16.5, y + 1, tread, 'step')
    for (const s of [-1, 1])
      add(13.875 * s, y - 0.5 * (y + 1), startStep - tread * (i + 0.5), 4.25, y + 1, tread, 'step')
  }
  slab(startStep - tread * stairs.length, -66, 4.8)
  slab(-66, span.lip, 1.56, 32, 0, 'meadow')
  slab(span.lip - span.tiles, -107.4, span.level, 11.4, 0, 'outpost')
  slab(-109, -159, 9.6)
  slab(-159, -159 - hall.extension, 9.6, 32, 0, 'lockFloor')
  slab(-159 - hall.extension, -178 - hall.extension, 9.6)
  // The two wide aisles are for the builder after the portcullis lifts.
  for (const s of [-1, 1]) {
    add(1.92 * s, 0.55, 0, 1.32, 1.1, 7.62, 'tunnel')
    add(s * 1.9, 1.04, 0, 1.36, 0.18, 7.6, 'coping')
    add(s * 1.34, 0.52, -5.98, 0.28, 1.04, 0.31, 'post')
    add(s * 15.9, 4, -80 - hall.extension / 2, 0.32, 33, 197 + hall.extension, 'boundary')
    for (const door of doors) {
      const w = 16.01 - door.w / 2
      add((s * (door.w + w)) / 2, door.y + door.h * 0.5, door.z, w, door.h + 3.4, 2, 'cheek')
    }
    // Small protected channel at the bottom of the chamber.
    if (s < 0) add(-6.56, 11.6, -148.6, 1.42, 4, 9.2, 'duct')
    else {
      // A taller dogleg around the low duct. The opening and the
      // return turn both have to fit the whole scout with its cargo.
      add(-3.44, 11.6, -146.94, 1.42, 4, 5.88, 'duct')
      add(-3.44, 11.6, -152.57, 1.42, 4, 1.26, 'duct')
      add(-3.44, 12.41, -150.91, 1.42, 2.38, 2.06, 'duct')
      add(-1.55, 12.41, -148.6, 2.36, 2.38, 9.2, 'duct')
      add(-0.13, 11.6, -148.6, 0.48, 4, 9.2, 'duct')
      add(-1.55, 11.6, -152.57, 2.36, 4, 1.26, 'duct')
    }
  }
  add(0, 0.49, -5.937, 2.64, 0.98, 0.14, 'mirror')
  for (let i = 0; i <= 21; i++) add(0, 0.99, 3.8 - i * 0.36, 2.57, 0.14, 0.059, 'grate')
  add(0, 1.5, 18, 32, 5, 0.5, 'boundary')
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const h = 3.4 + 0.5 * j
      add(11.3 * s, 4.8 + h * 0.5, -59 - j * 3, 1.59, h, 0.977, 'marker')
    }
    for (const z of [-82, -114.2]) {
      const y = z < -86 ? 9.6 : 1.56,
        h = z < -86 ? 7 : 4.95
      add(s * 7.8, y + h * 0.5, z, 0.52, h, 0.58, 'marker')
    }
  }
  add(0, 14, -178 - hall.extension, 32, 25, 0.5, 'boundary')
  // A closed chamber, screened from the beach, even from above.
  add(0, 25, -150 - hall.extension / 2, 32, 1, 57 + hall.extension, 'ceiling')
  add(0, 21.1, -123, 32, 7.15, 2, 'cheek')
  add(0, 12.1, -172 - hall.extension, 21, 5, 6, 'plinth')
  // Keep the key alcove tall enough for a medium body that came through
  // the vent. Only the straight tunnel has a low lintel.
  add(-5, 12.03, -146.885, 2.3, 3, 5.77, 'duct')
  add(-5, 12.41, -151.485, 2.3, 2.38, 3.43, 'duct')
  add(-5, 11.6, -153, 2.3, 4, 0.44, 'duct')
  for (const s of [-1, 1]) add(8.75 * s, 16, -144, 2.8, 14, 3, 'column')
  // Rails flank the service ramps. The plate sits at the landing, past
  // every tread. On foot the builder can take the shallow side stairs.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const h = stairs.slice(0, i >> 1).reduce((n, a) => n + a, 0) + stairs[i >> 1] * (i % 2 ? 0.5 : 0)
      const top = h + stairs[i >> 1] * 0.5
      add(s * 10, top - (top + 1) * 0.5, startStep - (i + 0.5) * tread * 0.5, 3.5, top + 1, tread * 0.5, 'step')
    }
    // Raised overlooks framing the two takeoff sites.
    add(s * 12.5, 5.22, -61, 4, 0.84, 9, 'post')
    add(s * 12.5, 10.02, -115, 4, 0.84, 10, 'post')
  }
  return rows
}
export function shutters() {
  const blocks = []
  for (const [i, d] of doors.entries()) {
    const add = (x, bottom, w, h) =>
      blocks.push({ gate: i, x, y: d.y + bottom + h * 0.5, z: d.z, w, h, d: 0.46, type: 'shutter' })
    if (i === 0) {
      const w = (d.w - drainWidth) / 2
      for (const s of [-1, 1]) add((s * (w + drainWidth)) / 2, 0, w, drainHeight)
      add(0, drainHeight, d.w, d.h - drainHeight)
    } else add(0, 0, d.w, d.h)
  }
  // Each section comes up out of the ravine during the latch release.
  for (let i = 0; i < 24; i++) {
    const z = -66 - ((i + 0.5) * 43) / 24
    blocks.push({
      gate: 3,
      x: 0,
      y: bridgeTop(z) - 0.28 / Math.cos(bridgePitch),
      z,
      w: 8,
      h: 0.56,
      // Long enough for the tilted ends to leave no crack at a ledge.
      d: (43 / 24 + 0.07) / Math.cos(bridgePitch),
      pitch: bridgePitch,
      type: 'drawbridge',
      i,
    })
  }
  blocks.push({ gate: 5, x: 4.4, y: 13.08, z: -154.8, w: 3.7, h: 6.96, d: 3.6, type: 'pedestal' })
  blocks.push({ gate: 4, x: 0, y: 17.1, z: -159.15, w: 32, h: 15, d: 0.8, type: 'seal' })
  blocks.push(friendGate)
  blocks.push({ gate: 6, x: 0, y: 17.1, z: -159.15 - hall.extension, w: 32, h: 15, d: 0.8, type: 'inner' })
  for (const index of [0, 1]) {
    const z = archZ(index)
    for (const side of [1, 2])
      blocks.push({
        gate: 7,
        index,
        slot: 4 + index * 2 + side,
        x: laneX(side),
        y: 13.1,
        z,
        w: 9.45,
        h: 7,
        d: 0.68,
        type: 'lock',
      })
    for (const post of [-1, 0, 1])
      blocks.push({
        gate: 8,
        index,
        post,
        x: post * 13.05,
        y: 17.1,
        z,
        w: post ? 5.9 : 1.26,
        h: 15,
        d: 1.4,
        type: 'spine',
      })
  }
  return blocks
}
export function slideFor(b, opened) {
  if (b.gate === 8) return slide(opened, b.index, b.post)
  return b.gate === 7 && !opened[b.slot] ? slide(opened, b.index) : 0
}
/** `down` is how far the keeper's gate is open. */
export function offsetFor(b, opened, down = 0) {
  if (b === friendGate) return -down * b.drop
  if (b.gate === 8) return 0
  if (b.gate === 5) return -6.96 * ease(0.02, 0.91, opened[4] || 0)
  if (b.gate === 4) return 15 * ease(0, 1, opened[4] || 0)
  if (b.gate === 7) return 7.16 * (opened[b.slot] || 0)
  if (b.gate === 6) return 15 * ease(0, 1, opened[3] || 0)
  const s = opened[b.gate === 3 ? 2 : b.gate] || 0
  if (b.gate === 3) return -14.5 * (1 - ease(0.51 - 0.022 * b.i, 1 - 0.022 * b.i, s))
  return ease(0, 1, s) * (doors[b.gate].h + 0.15)
}
export function buildGrounds(R, world) {
  const course = staticWorld(R, world, 'complex', false, masonry())
  course.span = spanEngine(R, world)
  course.moving = shutters().map(b => {
    const rb = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(b.x, b.y, b.z)
        .setRotation(rotation(0, b.pitch ?? 0)),
    )
    world.createCollider(R.ColliderDesc.cuboid(b.w * 0.5, b.h * 0.5, b.d * 0.5).setFriction(0.55), rb)
    return { b, rb }
  })
  course.sync = (opened, hard = false, down = 0) => {
    for (const { b, rb } of course.moving) {
      const y = b.y + offsetFor(b, opened, down),
        x = b.x + slideFor(b, opened)
      const prev = rb.translation()
      if (hard) rb.setTranslation(xyz(x, y, b.z), true)
      if (hard || Math.abs(prev.y - y) > 1e-6 || Math.abs(prev.x - x) > 1e-6)
        rb.setNextKinematicTranslation(xyz(x, y, b.z))
    }
  }
  return course
}
