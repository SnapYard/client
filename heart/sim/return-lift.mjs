// Meters relative to the sleeping shell. The lab renders the lookout as
// deck zero, so the lift begins 42.3 m below the deck, even as it rises.
import { ease, xyz } from './parts.mjs'
import { hall } from './lock-layout.mjs'
import { besides } from './elbow-room.mjs'

export const returnLift = {
  vault: -15.4,
  lookout: 26.9,
  echo: 1.85,
  transfer: 3.42,
  move: 0.32,
  surface: 1.52,
  arrive: 4.56,
  clear: 6.28,
  wide: 10.28,
}
const r = returnLift
export const liftTravel = t => (r.lookout - r.vault) * ease(r.move, r.arrive, t)
export const liftY = t => liftTravel(t) + r.vault - r.lookout
/** Where Pip stands at the lookout. */
export const restAt = id => xyz([16.8, 8.4, 0, -8.4][id], 0.021, -53.34)
// The player waits beside Pip, clear of the wings however wide the body is, and leaves the view ahead open.
export function atLookout(id, design) {
  const body = restAt(id)
  const side = besides(design, 1.77)
  return { body, player: xyz(body.x + (id ? side : -side), 0.012, -51.8) }
}
// One companion for the whole crew. Leave the middle clear for its wings.
export function visitorLookout(id, design) {
  const body = restAt(0)
  const [least, dz] = [null, [2.63, 1.42], [3.26, 1.09], [4.2, 0.82]][id]
  // The second guest stands beyond the owner, the third beyond the first.
  const dx = Math.max(least, besides(design, 0) + [0, 0.3, 1.49, 1.87][id]) * (id === 2 ? -1 : 1)
  return { body, player: xyz(body.x + dx, 0.012, body.z + dz) }
}
// The chamber and the moving deck use different origins. The ring and the
// crew have the same offsets on both sides of the handover.
export const cradleZ = -162.2 - hall.extension
export function toLift(id, design) {
  const { body, player } = id ? visitorLookout(id, design) : atLookout(0, design)
  return xyz(player.x - body.x, hall.floor, cradleZ + player.z - body.z)
}
export function boardLift(walker) {
  const p = walker.body.translation(),
    to = walker.landing
  const dx = to.x - p.x,
    dz = to.z - p.z,
    r = Math.hypot(dx, dz)
  const pace = Math.min(0.52, r * 0.69)
  return {
    x: r > 0.11 ? (dx / r) * pace : 0,
    z: r > 0.11 ? (dz / r) * pace : 0,
    yaw: 0,
    lookAt: { x: to.x, z: cradleZ - 5 },
  }
}
// Head and pupils glance back at the riders as they come into the light.
// Same clock for the moving hulls, crew, streamed guests and the camera.
export const glanceBack = t => ease(1.76, 4.08, t) * (1 - ease(5.66, 7.97, t))
