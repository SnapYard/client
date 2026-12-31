import { frameFromGuest } from '../frames.ts'
import { CLOSED, PACE } from '../options.ts'
import { fair } from '../seats.ts'
import type { Rooms } from '../rooms.ts'
import { guestOf, type World } from './world.ts'

const M = 109,
  D = 100,
  Q = 113
/** Hears a guest. Gives false for too much, and then they are shown out. A letter that nobody knows does nothing. */
export function guestSays(r: Rooms, w: World, id: number) {
  const g = w.guests.get(id)!,
    from = Buffer.from(`m${id} `)
  return (b: Buffer) => {
    if (!fair(g, PACE.guest, b.length)) return false
    const k = b[0]
    if (k === Q) {
      r.note(`${guestOf(w, id)} left`)
      r.leave(w, id, CLOSED.over)
    } else if (k === M || k === D) {
      const frame = frameFromGuest(from, b)
      r.day.charge(g.address, frame.length)
      if (r.day.greedy(g.address)) r.leave(w, id, CLOSED.busy)
      else r.lines.pass(w.host, frame, k === D)
    }
    return true
  }
}
