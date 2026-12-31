import type { Part } from '../../core/build.ts'
import type { Look } from '../../core/look.ts'
import { Other } from '../../core/other.ts'
import { IDLE, type Controls } from '../../core/vehicle.ts'
import { ASKS, Bucket, LOOKS } from '../budget.ts'
import type { Host } from '../host.ts'
import type { Someone } from '../messages.ts'
import type { Wire } from '../wire.ts'

/** One guest, as the host knows them. */
export interface Visitor {
  wire: Wire
  who: Someone
  other: Other
  /** Whether they have been sent the world. Before that they do not count as being here. */
  ready: boolean
  seat: Part | null
  controls: Controls
  /** Whether they have been told that they cannot have the seat they say they are in. */
  refused: boolean
  /** When we last heard where they are or what they do with the controls. */
  heard: number
  asks: Bucket
  looks: Bucket
  /** Whether the others have still to see what they put on. */
  dressed: boolean
}
export const visitor = (host: Host, wire: Wire, id: number, name: string, look: Look): Visitor => ({
  wire,
  who: { id, name, look },
  other: new Other(host.sim.build, id),
  ready: false,
  seat: null,
  controls: IDLE,
  refused: false,
  heard: host.clock,
  asks: new Bucket(ASKS.rate),
  looks: new Bucket(LOOKS.rate),
  dressed: false,
})

/**
 * Whether they may ask for something now that costs so much. Whoever goes on and on is sent away, so look again afterwards whether
 * they are still here.
 */
export function allows(host: Host, g: Visitor, cost = 1) {
  const level = g.asks.add(cost, host.clock)
  if (level > ASKS.most) host.remove(g.who.id)
  return level <= ASKS.some
}
