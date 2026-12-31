import { colorIndex, PART_BY_ID } from './catalog.ts'
import { price } from './price.ts'

/** Pieces in the order to place them: which, studs right of the middle, plates up, studs back, eighths of a turn, and color. */
export type Design = [id: string, x: number, y: number, z: number, heading: number, color: number][]
const PAINT = [
  ['Red', 'White'],
  ['Blue', 'Light Gray'],
  ['Green', 'Tan'],
  ['Purple', 'Pink'],
  ['Orange', 'Black'],
  ['Teal', 'White'],
  ['Brown', 'Tan'],
].map(p => p.map(colorIndex))

/** A square wall two studs thick, `half` studs out, each course turned the other way so that the bricks bind. */
function ring(out: Design, half: number, course: number, color: number, base = 0) {
  const y = (base + course) * 3,
    flip = course % 2 ? -1 : 1,
    mid = half - 1
  for (const [side, along] of [
    [-1, -1],
    [1, 1],
  ] as const) {
    for (let at = -half, n = 2 * half - 2; n > 0;) {
      const long = n >= 4 ? 4 : 2,
        c = at + long / 2,
        id = `brick-2x${long}`
      at += long
      n -= long
      // The first pair runs from one corner, the second from the next one round.
      out.push([id, -c * along * flip, y, side * mid, 0, color], [id, side * mid, y, c * along * flip, 2, color])
    }
  }
}
function roof(out: Design, half: number, y: number, color: number) {
  if (half === 4) out.push(['plate-8x8', 0, y, 0, 0, color])
  else for (const z of [-3, 3]) out.push(['plate-6x12', 0, y, z, 0, color])
}
/** A wall across the front, on the side toward everyone else. */
function screen(out: Design, z: number, wide: number, courses: number, color: number) {
  for (let c = 0; c < courses; c++)
    for (let x = -wide / 2, short = c % 2 === 1; x < wide / 2;) {
      const long = short || wide / 2 - x < 4 ? 2 : 4
      short = false
      out.push([`brick-2x${long}`, x + long / 2, c * 3, z, 0, color])
      x += long
    }
}
const PLANS: ((o: Design, a: number, b: number) => void)[] = [
  (o, a, b) => {
    for (let c = 0; c < 4; c++) ring(o, 6, c, c % 2 ? b : a)
    roof(o, 6, 12, b)
    for (const [x, z] of [
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
    ])
      o.push(['round-2x2', x, 13, z, 0, a], ['cone-2x2', x, 16, z, 0, b])
  },
  (o, a, b) => {
    for (let c = 0; c < 6; c++) ring(o, 4, c, c > 3 ? b : a)
    roof(o, 4, 18, b)
    screen(o, -9, 16, 3, a)
    for (let x = -3; x <= 3; x += 2) o.push(['brick-1x1', x + 0.5, 19, -3.5, 0, a])
  },
  (o, a, b) => {
    for (let c = 0; c < 3; c++) ring(o, 4, c, a)
    roof(o, 4, 9, b)
    screen(o, -7, 20, 6, b)
    for (const x of [-9, 9]) for (let c = 0; c < 4; c++) o.push(['brick-2x2', x, c * 3, -5, 0, a])
  },
  (o, a, b) => {
    for (let c = 0; c < 3; c++) ring(o, 6, c, a)
    for (let c = 0; c < 4; c++) ring(o, 4, c, b)
    roof(o, 4, 12, a)
  },
  (o, a, b) => {
    for (let c = 0; c < 4; c++) ring(o, 4, c, a)
    roof(o, 4, 12, b)
    roof(o, 4, 13, a)
    screen(o, -6, 16, 4, b)
    screen(o, -10, 12, 4, a)
  },
]
/** A fort for a bot: whole, within its money, and facing the middle. */
export function fort(n: number, money: number, facing: number): Design {
  const raw: Design = [],
    [a, b] = PAINT[(n * 5) % PAINT.length]
  PLANS[n % PLANS.length](raw, a, b)
  const q = Math.round(facing / (Math.PI / 2)) & 3,
    c = [1, 0, -1, 0][q],
    s = [0, 1, 0, -1][q]
  let left = money
  return raw
    .sort((x, y) => x[2] - y[2])
    .filter(p => (left -= price(PART_BY_ID.get(p[0])!)) >= 0)
    .map(([id, x, y, z, h, color]) => [id, x * c + z * s, y, z * c - x * s, (h + q * 2) & 7, color])
}
