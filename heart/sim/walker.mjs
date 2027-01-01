import { xyz, wrap, len, clamp } from './parts.mjs'

import { motionClock, pad, copyPad } from './stride.mjs'

export const still = () => ({ x: 0, z: 0, yaw: 0, up: false, down: false })
const numeric = v => (Number.isFinite(v) ? clamp(v, -1, 1) : 0)
export function controls(v) {
  return {
    x: numeric(v?.x),
    z: numeric(v?.z),
    yaw: Number.isFinite(v?.yaw) ? wrap(v.yaw) : 0,
    face: v?.face === true,
    up: v?.up === true,
    down: v?.down === true,
  }
}
export function spawn(room, id) {
  const x = [0, -1, 1, 2][id]
  switch (room) {
    case 'tunnel':
      return {
        body: xyz([0, -1.25, 1.25, 0][id], 0.018, [5.12, 5.82, 5.82, 4.05][id]),
        player: xyz([0, -0.86, 0.86, 1.8][id], 1.063, 2.95),
      }
    case 'air':
      return { body: xyz([0, -6.2, 6.2, 12][id], 3.8, 8), player: xyz(x * 2, 0.03, 11) }
    case 'titan':
      return { body: xyz(x * 6 + 2, 0.012, 4 - id * 3), player: xyz(x * 6, 0, 4 - id * 3) }
    default:
      return {
        body: xyz([0, -10, 10, 0][id], 0.05, id === 3 ? -12 : 5),
        player: xyz([0, -10, 10, 0][id] + 3.35, 0.05, id === 3 ? -12 : 5),
      }
  }
}
export function buildWalker(R, world, p) {
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y + 0.87, p.z)
      .setCanSleep(false)
      .setCcdEnabled(true)
      .lockRotations(),
  )
  world.createCollider(
    R.ColliderDesc.capsule(0.54, 0.33).setFriction(0).setMass(59).setCollisionGroups(0x0002ffff),
    body,
  )
  const ray = new R.Ray(xyz(0, 0, 0), xyz(0, -1, 0))
  function ground(x, z, depth) {
    ray.origin.x = x
    ray.origin.z = z
    return world.castRay(ray, depth, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, body)
  }
  return {
    body,
    world,
    yaw: 0,
    travel: 0,
    canJump: false,
    wasUp: false,
    feet: [pad(), pad()],
    clock: motionClock(),
    jump: 0,
    launch: 0,
    impact: 0,
    lastY: 0,
    height: (x, y, z, depth = 2.85) => {
      ray.origin.y = y
      const hit = ground(x, z, depth)
      return hit ? y - hit.timeOfImpact : null
    },
  }
}
export function walkerSample(w) {
  const p = w.body.translation(),
    v = w.body.linvel(),
    c = w.clock
  return {
    p: xyz(p.x, w.stepY ?? p.y - 0.87, p.z),
    yaw: w.yaw,
    travel: w.travel,
    speed: len(v.x, v.z),
    gait: (((w.poseBeat ?? c.beat) % 1) + 1) % 1,
    run: c.run,
    effort: c.effort,
    turn: c.turn,
    focus: w.focus ?? 0,
    bank: w.bank ?? 0,
    absorb: w.absorb ?? 0,
    staircase: w.staircase || undefined,
    ascent: w.ascent ?? 0,
    lean: c.brake * (1 - (w.ascent ?? 0) * 0.94),
    jump: w.jump,
    impact: w.impact,
    balanceX: w.balanceX || 0,
    balanceZ: w.balanceZ || 0,
    feet: (w.contacts || w.feet).map(copyPad),
  }
}
