// Deliberately mixed functional and flawed builds. Test inputs live outside
// the preview's allow-list. Nothing in the builder can load these as a kit.
import { creature } from './builders.mjs'
import { point, copy } from '../sim/parts.mjs'
export function stacked({
  scale = 1,
  n = 1.25,
  legs = 4,
  extra = 0,
  weights = 1,
  tail = 1,
  chin = 0,
  top = false,
} = {}) {
  const d = creature({ legs, scale, n, tail, weight: weights })
  for (const b of d.cells.slice())
    if (b.kind === 'leg') {
      for (let i = 1; i <= extra; i++) d.cells.push(point(b.x, -i, b.z))
      b.y -= extra
    }
  for (let i = 1; i < weights; i++) d.cells.push(point(0, i, tail + 1, 'ballast'))
  if (chin) {
    d.cells.find(b => b.kind === 'jaw').y = chin
    for (let y = -1; y >= chin; y--) d.cells.push(point(0, y, 0))
  }
  if (top) {
    d.cells.find(b => b.kind === 'eye').kind = 'brick'
    d.cells.push(point(0, 2, 0, 'eye'))
  }
  return d
}
export function card(d, kind, ...args) {
  const n = copy(d)
  n.cells = n.cells.filter(b => b.kind !== kind)
  for (const spec of args) {
    const [x, y, z, r = 0, l = 0] = spec
    n.cells.push(point(x, y, z, kind, l, r))
  }
  return n
}
export function more(d, ...cells) {
  const n = copy(d)
  n.cells.push(...cells.map(v => point(...v)))
  return n
}
export function oneSided() {
  const d = creature({ legs: 1 })
  d.cells.push(point(1, 0, 0))
  d.cells.find(b => b.kind === 'leg').x = 1
  return d
}
export function flyer({
  scale = 2,
  L = 5.8,
  R = L,
  dz = 0,
  dy = 0,
  turn = 0,
  turnL = 0,
  wing = true,
  seat = false,
  back = 0,
  weight = 0,
  coil = false,
} = {}) {
  const d = creature({ scale, legs: 4, tail: back, weight })
  d.cells.push(point(-2, 0, 0, 'wing', L, turnL))
  if (wing) {
    const x = 2
    if (dz > 1) for (let j = 2; j <= dz; j++) d.cells.push(point(1, 0, j))
    if (dz < 0) for (let j = -1; j >= dz; j--) d.cells.push(point(1, 0, j))
    for (let j = 1; j <= Math.abs(dy); j++) d.cells.push(point(1, j * Math.sign(dy), dz))
    d.cells.push(point(x, dy, dz, 'wing', R, turn))
  }
  if (seat) d.cells.push(point(...seat, 'seat'))
  if (coil) d.cells.push(point(...coil, 'coil'))
  return d
}
