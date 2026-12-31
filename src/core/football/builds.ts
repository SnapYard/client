import { COVER_LINE, SETUP_LINE } from './landing.ts'
import { base, COUNT, pos, team, type Point, type Field, SIDE, clamp, lineman } from './field.ts'
/** Dimensions relative to the standard kit. Stretch legs and torso independently;
 * helmet and gloves stay human-sized. Each team has its own pair of wideouts and corners. */
function kit(height: number, breadth: number, legs: number, depth: number) {
  return { height, breadth, legs, depth, radius: 0.623 * breadth }
}
const offense = [
  kit(1.025, 1.02, 1.02, 1),
  kit(1.11, 0.91, 1.2, 0.94),
  kit(0.927, 1.044, 0.91, 1.047),
  kit(1.076, 1.149, 1.12, 1.12),
  kit(0.982, 1.022, 0.988, 1),
  kit(0.888, 1.162, 0.826, 1.19),
  kit(1.12, 1.317, 1.1, 1.26),
  kit(1.052, 1.342, 0.96, 1.309),
  kit(1.016, 1.321, 0.935, 1.337),
  kit(1.064, 1.3, 0.975, 1.33),
  kit(1.102, 1.292, 1.073, 1.25),
]
const defense = [
  kit(1.085, 1.235, 1.101, 1.183),
  kit(1.062, 1.348, 0.962, 1.28),
  kit(1.019, 1.369, 0.922, 1.37),
  kit(1.107, 1.223, 1.133, 1.17),
  kit(1.028, 1.125, 1.027, 1.09),
  kit(1.044, 1.174, 0.979, 1.18),
  kit(1.068, 1.108, 1.08, 1.13),
  kit(0.919, 1.038, 0.893, 1.048),
  kit(1.034, 0.983, 1.104, 0.979),
  kit(0.992, 1.057, 0.968, 1.064),
  kit(1.088, 0.916, 1.156, 0.945),
]
function roster(off: boolean) {
  const home = off ? offense : defense
  const away = home.map((_, n) => {
    const index = off ? [0, 4, 2, 3, 1, 5, 10, 9, 8, 7, 6][n] : [3, 2, 1, 0, 6, 5, 4, 10, 9, 8, 7][n]
    const b = home[index],
      delta = n % 2 ? 0.017 : -0.016
    return kit(b.height + delta, b.breadth - delta, b.legs + delta, b.depth - delta)
  })
  return [home, away]
}
const looks = [roster(true), roster(false)]
export const build = (s: Field, i: number) => looks[+(s.offense !== team(i))][team(i)][pos(i)]
export function width(s: Field, i: number, j: number) {
  return build(s, i).radius + build(s, j).radius
}
const sizes = [0, 1].map(offense => {
  const r = Array.from({ length: COUNT }, (_, i) => looks[+(offense !== team(i))][team(i)][pos(i)].radius)
  return r.map(v => r.map(w => v + w))
})
/** Minimum ground footprints use padded shoulder widths. Project both the authoritative
 * positions and the actual displayed centers, including interpolated remote updates.
 * The lighter player yields farther. A locked pair carries more weight than a runner. */
export function separate(s: Field, actors: Point[], lining = false) {
  const size = sizes[s.offense]
  const first = base(s.offense),
    last = first + 11
  for (let round = 0; round < 48; round++) {
    let deepest = 0
    for (let i = 0; i < COUNT; i++) {
      const a = actors[i],
        widths = size[i]
      for (let j = i + 1; j < COUNT; j++) {
        const b = actors[j],
          dx = b.x - a.x,
          dy = b.y - a.y
        if (Math.abs(dx) > 1.78 || Math.abs(dy) > 1.78) continue
        const limit = widths[j]
        const d2 = dx * dx + dy * dy
        if (d2 >= limit * limit) continue
        const d = Math.sqrt(d2)
        const correction = limit - d + 0.002
        const x = d > 0.0001 ? dx / d : 1,
          y = d > 0.0001 ? dy / d : 0
        const wa = (lineman(s, i) ? 1.5 : 1) * (s.players[i].move === 'engaged' ? 2 : 1)
        const wb = (lineman(s, j) ? 1.5 : 1) * (s.players[j].move === 'engaged' ? 2 : 1)
        const part = correction * (wb / (wa + wb))
        a.x -= x * part
        a.y -= y * part
        b.x += x * (correction - part)
        b.y += y * (correction - part)
        deepest = Math.max(deepest, correction)
      }
      const edge = i === s.carrier ? SIDE + 0.3 : SIDE - 0.31
      const x = clamp(a.x, -edge, edge),
        y = clamp(a.y, -9, 109)
      const onOffense = i >= first && i < last
      const kickoff = s.unit === 'kickoff',
        front = kickoff && i !== first ? COVER_LINE : s.spot,
        back = kickoff ? SETUP_LINE - 0.25 : s.spot + 0.65
      const legal = lining ? (onOffense ? Math.min(front - 0.44, y) : Math.max(back, y)) : y
      deepest = Math.max(deepest, Math.abs(a.x - x), Math.abs(a.y - legal))
      a.x = x
      a.y = legal
    }
    if (deepest < 0.0001) break
  }
}
