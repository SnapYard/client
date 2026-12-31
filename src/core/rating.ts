// What a working piece does, as the one figure a builder weighs it by. Each comes from the piece's own definition and the
// constants that the physics itself works with, so the shelf cannot say one thing and the machine do another.
import type { PartDef } from './catalog.ts'
import { GRAVITY, WATER_DENSITY } from './units.ts'
import { TURN } from './vehicle/channels.ts'
import { AHEAD } from './vehicle/marine.ts'
import { BUOYANCY } from './water.ts'

export interface Rating {
  /**
   * `lifts`, `carries`, `floats` and `pushes` are the kilograms it holds up against gravity, itself among them: a build of
   * that mass hangs still under what lifts, rides at full height on what carries, lies awash on what floats, and gains
   * ten meters a second each second from what pushes. `power` is in kilowatts, and `turns` in turns per minute.
   */
  does: 'lifts' | 'carries' | 'floats' | 'pushes' | 'power' | 'turns'
  amount: number
}

/** The one figure for a piece that works, or nothing for one that does not. What both pushes and has an engine is known by its push. */
export function rating(d: PartDef): Rating | null {
  if (d.lift) return { does: 'lifts', amount: d.lift / GRAVITY }
  if (d.hover) return { does: 'carries', amount: d.hover.load / GRAVITY }
  if (d.thrust) return { does: 'pushes', amount: d.thrust / GRAVITY }
  if (d.marine === 'motor') return { does: 'pushes', amount: (AHEAD * (d.p?.push ?? 1)) / GRAVITY }
  if (d.engine) return { does: 'power', amount: d.engine.power / 1000 }
  if (d.marine === 'float' || d.marine === 'hull')
    return { does: 'floats', amount: d.volume * WATER_DENSITY * BUOYANCY }
  if (d.joint?.motor) return { does: 'turns', amount: (TURN * 60) / (2 * Math.PI) }
  return null
}
