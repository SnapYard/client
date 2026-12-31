import { captain, runner, seat, side, type Field } from './field.ts'
import { align } from './plays.ts'
/** Before the teams break the huddle, show each caller their own setup against
 * a neutral look. A mirrored formation or blitz must not leak via coordinates. */
export function preview(s: Field, t: number): Field {
  if (s.phase !== 'huddle') return s
  const v: Field = {
    ...s,
    lane: t === s.offense ? 0 : s.lane,
    calls: [...s.calls],
    wing: [...s.wing],
    seats: s.seats.map((p, n) => (side(n) === t ? p : { ...seat(n, p.owner), ready: p.ready })),
    players: s.players.map(() => runner()),
  }
  v.calls[1 - t] = -1
  v.wing[1 - t] = 1
  align(v)
  return v
}
/** The page the play picker opens on: the one with the play that is called. A player who only
 * adjusts their own job, and has nothing chosen yet, finds the page they used last. */
export function openPage(s: Field, i: number, last: number, own = captain(s, side(i)) !== i) {
  if (own) return s.seats[i].change ? Math.floor(s.seats[i].change / 4) : last
  return Math.floor(Math.max(0, s.calls[side(i)]) / 4)
}
