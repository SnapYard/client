// Echo Walk uses the same deck, wheel and retracting barriers in Rapier,
// the renderer and the Eye camera. Lanes are indexed by seat, not join order.
import { dt, staticWorld, rotateGears } from './course.mjs'
import { xyz, ease } from './parts.mjs'

export const centerX = id => [0, 8.7, -8.7, 17.4][id]
export const stations = [
  { span: 1.78, z: -4.75 },
  { span: 1.78, z: -10.5 },
  { span: 1.17, z: -19.4 },
]
export const wheelZ = -14.83
export const axle = id => ({ x: centerX(id) + 2.46, z: wheelZ })
export const spin = (id, t) => 1.27 * t + id * 0.48
export const padRadius = 0.88
export const plate = (id, index, owner = false) => {
  const { span, z } = stations[index] ?? { span: 1.78, z: 0 }
  return xyz(centerX(id) + (owner ? -span : span), 0.018, z)
}
export const startLane = (id, index = 0) => ({
  player: plate(id, index - 1, true),
  body: plate(id, index - 1),
})
export function pierBoxes(id) {
  const x = centerX(id)
  const rows = []
  const add = (dx, y, z, w, h, d, type) => rows.push({ x: x + dx, y, z, w, h, d, type })
  for (const side of [-1, 1]) {
    add(side * 1.85, -0.29, -10, 3.59, 0.58, 25.6, 'walkway')
    add(side * 3.67, 0.31, -10, 0.18, 0.73, 25.8, 'rim')
  }
  add(0, 0.19, -10, 0.155, 0.48, 25.8, 'divider')
  for (const z of [2.79, -22.79]) add(0, 0.35, z, 7.46, 0.79, 0.18, 'rim')
  return rows
}
export const stroke = n => ease(0.06, 0.88, n)
export const barrier = (id, i) => ({
  x: centerX(id),
  y: 0.57,
  z: stations[i].z - 1.02,
  w: 7.26,
  h: 1.14,
  d: 0.22,
  type: 'beam',
})
export const beamY = n => 0.57 - 1.36 * stroke(n)
export function echoPier(R, world) {
  const seats = [0, 1, 2, 3]
  const pier = staticWorld(R, world, 'pier', false, seats.flatMap(pierBoxes), seats.map(axle))
  const barriers = seats.map(id =>
    stations.map((_, i) => {
      const b = barrier(id, i)
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(b.x, b.y, b.z))
      world.createCollider(R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setFriction(0.1), body)
      return { body, b }
    }),
  )
  pier.sync = (t, members) => {
    rotateGears(pier.spinning, t, spin)
    for (const [id, row] of barriers.entries()) {
      const lane = members.get(id)?.lane
      for (const [i, { body, b }] of row.entries()) {
        // Empty lanes close immediately. Each pair can only release its own beams.
        if (lane && i < lane.lit) lane.open[i] = Math.min(1, lane.open[i] + dt * 1.48)
        const y = beamY(lane?.open[i] || 0)
        if (Math.abs(y - body.translation().y) > 1e-5) body.setNextKinematicTranslation(xyz(b.x, y, b.z))
      }
    }
  }
  return pier
}
