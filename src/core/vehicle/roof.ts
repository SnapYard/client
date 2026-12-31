import { Quaternion, Vector3 } from 'three'
import { roomAt } from '../terrain/rooms.ts'
import { GRAVITY } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import { switching } from './channels.ts'
import type { Machine } from './types.ts'

/** What whoever asks for lift under a roof is told. */
export const ROOFED = 'A roof is overhead'
const _pose = { pos: new Vector3(), quat: new Quaternion() }

/**
 * Why a channel's key does not switch lift on where a machine is, or nothing. Under a roof, lift that can carry the machine
 * would take it up into the beams, so there it stays off. Indoors is a room of the world: the box that its file gives each,
 * which is there on every computer and costs a look at a handful of boxes. It goes by the seat, where whoever asks is
 * sitting. Lift that is on already stays on wherever the machine flies to, lift too little to rise by harms nothing, and
 * a roof of the player's own pieces is theirs to mind.
 */
export function roofed(vehicles: Vehicles, m: Machine, channel?: number) {
  const rooms = vehicles.build.terrain?.rooms,
    { lifts, up } = switching(m, channel)
  if (!up || !rooms?.length || !lifts.some(p => p.def.lift)) return ''
  if (!roomAt(rooms, vehicles.build.worldPose(m.seat?.links[0] ?? m.frameLink, _pose).pos)) return ''
  // On a jack too: it would go up as soon as it was let down.
  let lift = 0,
    mass = 0
  for (const p of m.balloons) if (p.up || lifts.includes(p)) lift += p.def.lift!
  for (const g of m.groups) mass += g.body.mass()
  return lift >= mass * GRAVITY ? ROOFED : ''
}

/** Switches off what a channel's key switches: for somebody whose lift went up at once at home, where the world's owner will not have it. */
export function lower(m: Machine, channel?: number) {
  for (const p of switching(m, channel).lifts) p.up = false
}
