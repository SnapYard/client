import type { Part } from '../../core/build.ts'
import type { Stance } from '../../core/other.ts'
import { IDLE } from '../../core/vehicle.ts'
import { PATIENCE } from '../budget.ts'
import type { Host } from '../host.ts'
import { allows, type Visitor } from './visitor.ts'

/** Somebody says where they stand, or which seat they are in and what they do with the controls, `t` seconds into their game. */
export function stand(host: Host, g: Visitor, t: number, s: Stance) {
  g.heard = host.clock
  if (host.battle || host.sim.football) return
  const { build } = host.sim,
    seat = s.seat === undefined ? null : (build.parts.get(s.seat) ?? null)
  const free =
    seat?.def.seat &&
    host.side.me().seat?.id !== seat.id &&
    ![...host.guests.values()].some(o => o !== g && o.seat === seat)
  if (s.seat !== undefined && !free) {
    if (!g.refused && allows(host, g)) host.line.tell(g, { k: 'out' })
    g.refused = true
    delete s.seat
    delete s.controls
    s.p = [g.other.pos.x, g.other.pos.y, g.other.pos.z]
  } else g.refused = false
  sit(host, g, free ? seat : null)
  g.controls = s.controls ?? IDLE
  g.other.hear(t, s)
}
/** Puts somebody in a seat or takes them out of one, and lets go of what they drove until now. */
export function sit({ sim }: Host, g: Visitor, seat: Part | null) {
  if (seat === g.seat) return
  const { vehicles, build } = sim,
    old = g.seat,
    m = old && build.parts.has(old.id) ? vehicles.machineOf(old) : null
  if (m) vehicles.vacate(m)
  g.seat = g.other.claim = seat
}
/** Puts the hands of all guests on their controls. */
export function steer(host: Host) {
  const { build, vehicles } = host.sim
  for (const g of host.guests.values())
    if (g.seat) {
      const now = build.parts.get(g.seat.id),
        m = now ? vehicles.machineOf(now) : null
      if (now) g.seat = g.other.claim = now
      if (!m) {
        sit(host, g, null)
        host.line.tell(g, { k: 'out' })
      } else {
        m.occupied = true
        m.controls = host.clock - g.heard > PATIENCE ? IDLE : g.controls
      }
    }
}
