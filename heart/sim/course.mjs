// All positions are in meters, relative to the walkable frame.
export const rooms = ['yard', 'tunnel', 'air', 'titan']
export const dt = 1 / 120,
  G = 9.81
export const deck = { w: 76, d: 118 }
export const heights = { tunnel: 0.92, bridge: 0.12 }
export const mirrorZ = -5.86
export const keyOrigin = { x: 0, y: 0.09, z: -4.72 }
export const home = { x: 0, z: 4.96, r: 0.74 }
export const gates = [
  { z: 0, x: -1.35, y: 4, width: 5.72, height: 3.5 },
  { z: -10, x: 2.1, y: 6.35, width: 5.38, height: 3.2 },
  { z: -20, x: -1.5, y: 4.75, width: 5.6, height: 3.15 },
]
export const gears = [
  { x: 0.93, z: 2.4, w: -1.15 },
  { x: -0.93, z: 0, w: 1.37 },
  { x: 0.93, z: -2.4, w: -1.23 },
]
export const gear = { h: 0.76, r: 0.779, n: 14, tooth: 0.287, width: 0.183, arm: 0.9 }
export const gearYaw = (i, t) => gears[i].w * t + (Math.PI * i) / 7
export function surfaces(room, study = false) {
  const boxes = []
  const box = (x, y, z, w, h, d, type = 'wall') => boxes.push({ x, y, z, w, h, d, type })
  const slab = (w, d, z = 0) => box(0, -0.25, z, w, 0.5, d, 'ground')
  const border = (w, d, h, z = 0) => {
    for (const s of [-1, 1]) {
      box((s * (w + 0.2)) / 2, h / 2, z, 0.2, h, d, 'rail')
      box(0, h / 2, z + (s * (d + 0.2)) / 2, w + 0.4, h, 0.2, 'rail')
    }
  }
  if (room === 'yard') {
    // Camera rehearsals get their own stage. Physics and rendering use
    // this same list so the performer cannot hit a hidden obstacle.
    if (study) {
      slab(224, 224)
      return boxes
    }
    slab(46, 58)
    border(46, 58, 0.84)
    // Fixed heights to compare leg clearance and support as the body changes.
    for (let i = 0; i < 7; i++) box(-6, 0.042 * (i + 1), 4 - i * 1.4, 3.5, 0.084 * (i + 1), 1.4, 'step')
    for (let i = 0; i < 4; i++) box(6, 0.5, -i * 4, 1, 1, 1, 'post')
  }
  if (room === 'tunnel') {
    slab(7, 14)
    border(7, 14, 1.6)
    box(0, 0.49, mirrorZ - 0.077, 5, 0.98, 0.14, 'mirror')
    for (const s of [-1, 1]) {
      box(s * 1.92, 0.5, 0, 1.32, 1, 7.54)
      box(s * 2.53, 0.5, s * 4.9, 0.28, 1, 2.44)
      box(-s * 2.53, 0.5, s * 4.9, 0.28, 1, 2.44)
    }
    box(0, 0.98, -0.9, 5.18, 0.12, 5.9, 'roof')
    for (let i = 0; i <= 10; i++) box(0, 0.98, 2.11 + i * 0.17, 5.18, 0.12, 0.049, 'grate')
    box(0, 0.5, 6.45, 5, 1, 0.2, 'end')
  }
  if (room === 'air') {
    slab(45, 72, -9)
    border(45, 72, 1.2, -9)
    for (const g of gates) {
      const w = 40,
        h = 16
      for (const sign of [-1, 1]) {
        const edge = g.x + (sign * g.width) / 2,
          len = w / 2 - sign * edge
        box(edge + (sign * len) / 2, h / 2, g.z, len, h, 1, 'gate')
      }
      const lo = g.y - g.height / 2,
        hi = g.y + g.height / 2
      box(g.x, lo / 2, g.z, g.width, lo, 1, 'lintel')
      box(g.x, (hi + h) / 2, g.z, g.width, h - hi, 1, 'lintel')
    }
  }
  if (room === 'titan') {
    slab(deck.w, deck.d)
    border(deck.w, deck.d, 1.25)
    for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) box(24 * s, 1.1, i * 32, 4, 2.2, 5, 'post')
  }
  return boxes
}
// The tread edges come from the same boxes as the Rapier colliders. A
// single center ray misses the next tread while the toe hangs over it.
const treads = new WeakMap()
export function stairHeight(world, x, z, radius, across = radius) {
  const steps = treads.get(world)
  let floor = 0
  if (steps)
    for (const b of steps) {
      if (Math.abs(x - b.x) < b.w * 0.5 + across && Math.abs(z - b.z) < b.d * 0.5 + radius)
        floor = Math.max(floor, b.y + b.h * 0.5)
    }
  return floor
}
// Probe the low edge of a boxed stair. Main and side stairs have
// different spacings and share the same register as collision queries.
export function nextRiser(world, x, z, radius, across = 0) {
  let best = null,
    gap = Infinity
  for (const b of treads.get(world) || []) {
    const d = z - radius - (b.z + b.d * 0.5)
    if (d >= 0 && d < gap && Math.abs(x - b.x) < b.w * 0.5 + across) {
      best = b
      gap = d
    }
  }
  return best && { gap, height: best.y + best.h * 0.5 }
}
export function staticWorld(R, world, room, study = false, boxes = surfaces(room, study), wheels = gears) {
  if (room === 'yard' || room === 'complex')
    treads.set(
      world,
      boxes.filter(b => b.type === 'step'),
    )
  const base = world.createRigidBody(R.RigidBodyDesc.fixed())
  for (const b of boxes) {
    world.createCollider(
      R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
        .setTranslation(b.x, b.y, b.z)
        .setFriction(0.64),
      base,
    )
  }
  const spinning = []
  if (room === 'tunnel' || room === 'complex' || room === 'pier')
    for (const s of wheels) {
      const b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x, 0.45, s.z))
      world.createCollider(R.ColliderDesc.cylinder(gear.h * 0.5, gear.r).setFriction(0.22), b)
      for (let i = 0; i < gear.n; i++) {
        const a = (Math.PI * 2 * i) / gear.n
        world.createCollider(
          R.ColliderDesc.cuboid(gear.width / 2, gear.h / 2, gear.tooth / 2)
            .setTranslation(gear.arm * Math.sin(a), 0, gear.arm * Math.cos(a))
            .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
            .setFriction(0.15),
          b,
        )
      }
      spinning.push(b)
    }
  return { base, boxes, spinning }
}
export function rotateGears(spinning, t, angle = gearYaw) {
  for (let i = 0; i < spinning.length; i++) {
    const a = angle(i, t) * 0.5
    spinning[i].setNextKinematicRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) })
  }
}
