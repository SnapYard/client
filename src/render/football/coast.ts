import { width } from '../../core/football/builds.ts'
import { COUNT, SIDE, clamp, type Field, type Point } from '../../core/football/field.ts'
import { rest } from '../../core/football/moments.ts'

// The whistle ends a play in the middle of everybody's stride. The rules leave them where they are. They are drawn running out.

/** How soon they slow down, in seconds, and how much slower than its own clock a play is shown. */
const SLOW = 0.24,
  SHOWN = 0.85
/** On their feet, or in the air in a leap that has yet to come down. */
const GOES = [
  'idle',
  'jump',
  'swat',
  'high',
  'reach',
  'snag',
  'pin',
  'juke',
  'through',
  'power',
  'layout',
  'dive',
  'cut',
  'rip',
  'slide',
  'grounded',
  'tag',
]
const stopped = (s: Field) => (s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0)
function runs(s: Field, i: number) {
  const p = s.players[i]
  return GOES.includes(p.move) && !(s.hold && i === s.carrier) && s.result !== 'Fair catch'
}
/** How fast somebody is seen to go, in yards of the play's own seconds. */
export function pace(s: Field, i: number) {
  const { vx, vy } = s.players[i],
    speed = Math.hypot(vx, vy)
  if (s.phase === 'live') return speed
  return s.phase === 'dead' && runs(s, i) ? speed * Math.exp(-stopped(s) / SLOW) : 0
}
/** Moves everybody who still runs on from where the whistle found them. They stop short of whoever is in their way. */
export function coast(s: Field, at: Point[]) {
  if (s.phase !== 'dead') return
  const on = SHOWN * SLOW * (1 - Math.exp(-stopped(s) / SLOW))
  for (let i = 0; i < COUNT; i++) {
    const { x, y, vx, vy } = s.players[i]
    let far = runs(s, i) ? on : 0
    const speed = Math.hypot(vx, vy)
    if (speed < 0.5) far = 0
    for (let j = 0; far > 0 && j < COUNT; j++) {
      if (j === i) continue
      const o = s.players[j],
        goes = runs(s, j) ? on : 0,
        // Both on their way: as the one sees the other.
        wx = vx - (goes ? o.vx : 0),
        wy = vy - (goes ? o.vy : 0),
        dx = o.x - x,
        dy = o.y - y,
        near = dx * wx + dy * wy,
        size = wx * wx + wy * wy,
        room = width(s, i, j)
      if (near <= 0 || size < 0.01) continue
      const off = room * room - (dx * dx + dy * dy - (near * near) / size)
      if (off > 0) far = Math.min(far, Math.max(0, (near - Math.sqrt(off * size)) / size))
    }
    at[i].x = clamp(x + vx * far, -SIDE - 0.8, SIDE + 0.8)
    at[i].y = y + vy * far
  }
}
