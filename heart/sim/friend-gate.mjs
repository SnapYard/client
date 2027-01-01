// The keeper's gate in the vault. It shuts the taller of the two ways in, and only the keeper can work the plate beside it. They
// open it for a Pip who asked for their help at the bridge, and for nobody else. All of it follows from the moment the keeper was
// called, so the owner, a visitor who comes in the middle and a replay see the same.
import { ease, mix, xyz } from './parts.mjs'
import { guide } from './paths.mjs'

/** The gate when it is shut, as one of the moving blocks of the course, and how far it goes down into its sill. */
export const friendGate = {
  gate: 9,
  x: -1.55,
  y: 10.41,
  z: -144.2,
  w: 2.36,
  h: 1.62,
  d: 0.26,
  type: 'friend',
  drop: 1.68,
}
/** The plate between the gate and the keeper. They jump on it to open the gate. */
export const plate = { x: 0.86, y: 9.6, z: -143.05, r: 0.62 }
/** Seconds after the call: the keeper sets off, reaches the plate, lands on it, the gate is open, the keeper steps aside, and is back in their place. */
export const help = { leave: 0.45, arrive: 1.35, grip: 1.55, open: 2.95, aside: 3.1, clear: 3.9 }

/** How far the gate is open, from 0 to 1. */
export const gateDown = (called, t) => (called == null ? 0 : ease(help.grip, help.open, t - called))
/** How far the keeper has come toward the plate: 0 in their place, 1 on the plate. */
export const atPlate = (called, t) =>
  called == null ? 0 : ease(help.leave, help.arrive, t - called) - ease(help.aside, help.clear, t - called)
export function helperPose(called, t) {
  const f = atPlate(called, t)
  return xyz(mix(guide.x, plate.x, f), guide.y, mix(guide.z, plate.z, f) + 0.2 * Math.sin(f * Math.PI))
}
/** Whether the keeper is a friend of this Pip. */
export const hasFriend = (w, m) => !!w.profiles.get(m.id)?.story?.events.includes('keeper')
/** Somebody who came from the shut gate hears what would open it, if their body fits in there. */
export const orAsk = ({ brain: b, pet: { a } }) =>
  b.shut && a.height < friendGate.h && a.width < friendGate.w ? ' Or ask the keeper for help at the bridge first.' : ''
