/** The islands' own buildings as real pieces. A building is drawn whole until somebody takes a piece off it, and then these stand in its place. */
import { Box3, Quaternion, Vector3 } from 'three'
import { boundsOf, colorIndex, def } from './catalog.ts'
import { hash } from './noise.ts'
import type { BuildingKind } from './scenery.ts'
import { PLATE, STUD } from './units.ts'

export interface Piece {
  def: string
  color: number
  /** From the middle of the building's foot. */
  pos: Vector3
  quat: Quaternion
  /** What it hangs on, by place in the list, if studs do not hold it. */
  on?: number
  box: Box3
}
const Y = new Vector3(0, 1, 0)

class Sheet {
  readonly pieces: Piece[] = []
  /** `x` and `z` are studs to its low corner once turned, `y` is plates. */
  put(id: string, color: string, x: number, y: number, z: number, turn = 0) {
    const d = def(id),
      [w, l] = turn % 2 ? [d.d, d.w] : [d.w, d.d]
    this.add(id, color, new Vector3((x + w / 2) * STUD, y * PLATE, (z + l / 2) * STUD), turn)
  }
  /** Against a wall whose outside is at `x`, `z` in meters and faces `turn`: 0 is north, 1 west. */
  hang(id: string, color: string, x: number, y: number, z: number, turn: number) {
    const back = new Vector3(0, 0, (-def(id).d * STUD) / 2).applyAxisAngle(Y, (turn * Math.PI) / 2),
      at = new Vector3(x, y + 0.2, z),
      inside = at.clone().addScaledVector(back.clone().normalize(), -0.1),
      on = this.pieces.findIndex(p => p.box.containsPoint(inside))
    if (on < 0) throw new Error(`Nothing for the ${id} to hang on at ${x}, ${y}, ${z}`)
    this.add(id, color, new Vector3(x, y, z).add(back), turn, on)
  }
  private add(id: string, color: string, pos: Vector3, turn: number, on?: number) {
    const quat = new Quaternion().setFromAxisAngle(Y, (turn * Math.PI) / 2),
      b = boundsOf(def(id), quat)
    this.pieces.push({
      def: id,
      color: colorIndex(color),
      pos,
      quat,
      on,
      box: new Box3(b.min.add(pos), b.max.add(pos)),
    })
  }
  /** Two-wide bricks or plates end to end along x, or along z. */
  row(
    kind: 'brick' | 'plate',
    lengths: number[],
    color: () => string,
    x: number,
    y: number,
    z: number,
    along: boolean,
  ) {
    for (const n of lengths) {
      this.put(`${kind}-2x${n}`, color(), x, y, z, along ? 0 : 1)
      if (along) x += n
      else z += n
    }
  }
  /** A ring of two-wide bricks per course, `w` by `d` studs, with the joints staggered as in blender/desert.py. */
  walls(w: number, d: number, courses: number) {
    const run = (n: number, first: number) => {
      const out = [first]
      for (let left = n - first; left > 0; left -= 4) out.push(Math.min(4, left))
      return out
    }
    for (let c = 0; c < courses; c++) {
      for (const z of [-d / 2, d / 2 - 2]) this.row('brick', run(w, c % 2 ? 2 : 4), sand, -w / 2, c * 3, z, true)
      for (const x of [-w / 2, w / 2 - 2])
        this.row('brick', run(d - 4, c % 2 ? 4 : 2), sand, x, c * 3, 2 - d / 2, false)
    }
  }
  /** A floor of plates: each layer runs across the one below and every plate reaches an edge, so it holds with nothing under its middle. */
  deck(w: number, d: number, y: number, layers: number, color: string) {
    const halves: Record<number, number[]> = { 10: [6, 4], 12: [12], 16: [8, 8], 20: [12, 8] }
    for (let i = 0; i < layers; i++) {
      const along = i % 2 === 0,
        [long, wide] = along ? [w, d] : [d, w]
      for (let k = 0; k < wide; k += 2) {
        const lengths = (k / 2) % 2 ? [...halves[long]].reverse() : halves[long]
        this.row('plate', lengths, () => color, along ? -w / 2 : k - w / 2, y + i, along ? k - d / 2 : -d / 2, along)
      }
    }
  }
}
let rolls = 0
/** One of two shades, the same every time. */
const sand = () => (hash(rolls++, 7, 5) < 0.6 ? 'Sand' : 'Dark Sand')

const PLANS: Partial<Record<BuildingKind, (s: Sheet) => void>> = {
  hall(s) {
    s.walls(20, 16, 9)
    s.deck(20, 16, 27, 3, 'Sand')
    for (let x = -10; x < 10; x += 4) for (const z of [-8, 7]) s.put('brick-1x2', 'Rust', x, 30, z)
    s.put('dome-12x12', 'Teal', -6, 30, -6)
    s.hang('door-double', 'Teal', 0, 0, -2.8, 0)
    s.hang('awning', 'Red', 0, 2.52, -2.8, 0)
    for (const x of [-2.3, 2.3]) {
      s.hang('narrow-window', 'Rust', x, 1.4, -2.8, 0)
      s.hang('narrow-window', 'Rust', x, 1.4, 2.8, 2)
    }
    for (const z of [-1.3, 1.3]) {
      s.hang('narrow-window', 'Rust', -3.5, 1.4, z, 1)
      s.hang('narrow-window', 'Rust', 3.5, 1.4, z, 3)
    }
  },
  tower(s) {
    s.walls(8, 8, 25)
    s.deck(10, 10, 75, 3, 'Rust')
    for (const x of [-5, 3])
      for (const z of [-5, 3]) for (let i = 0; i < 4; i++) s.put('brick-2x2', 'Sand', x, 78 + i * 3, z)
    for (let i = 0; i < 2; i++) for (const z of [-2, 1]) s.put('fence-1x4', 'Dark Gray', -2, 78 + i * 6, z)
    s.deck(10, 10, 90, 2, 'Rust')
    s.put('dome-8x8', 'Red', -4, 92, -4)
    for (const y of [2.9, 5.9, 8.3]) {
      s.hang('narrow-window', 'Rust', 0, y, -1.4, 0)
      s.hang('narrow-window', 'Rust', 0, y, 1.4, 2)
    }
  },
  dew(s) {
    s.walls(10, 10, 4)
    s.deck(10, 10, 12, 3, 'Rust')
    s.put('sky-dish', 'Teal', -1, 15, -1)
    for (const x of [-4, 2])
      for (const z of [-4, 2]) {
        for (let i = 0; i < 3; i++) s.put('round-2x2', 'Teal', x, 15 + i * 3, z)
        s.put('dome-2x2', 'Teal', x, 24, z)
      }
  },
  gate(s) {
    for (const x of [-18, 10])
      for (let c = 0; c < 17; c++)
        for (const z of [-4, 0]) for (const k of [0, 4]) s.put('brick-4x4', sand(), x + k, c * 3, z)
    // Each course starts somewhere else, so that the beam holds over the road.
    const spans = [
      [8, 8, 8, 8, 4],
      [4, 8, 8, 8, 8],
      [6, 8, 8, 8, 6],
      [2, 8, 8, 8, 8, 2],
    ]
    spans.forEach((lengths, c) => {
      for (const z of [-3, -1, 1])
        s.row('brick', lengths, c === 0 || c === 3 ? () => 'Rust' : sand, -18, 51 + c * 3, z, true)
    })
    for (const x of [-17, 11]) s.put('dome-6x6', 'Teal', x, 63, -3)
    for (const x of [-10, -4, 2, 8]) s.put('brick-2x4', 'Sand', x, 63, -2, 1)
    for (const f of [0, 2]) s.hang('sun-emblem', 'Red', 0, 6.95, f ? 1.05 : -1.05, f)
    for (const x of [-4.9, 4.9])
      for (const y of [2.3, 4.7]) {
        s.hang('narrow-window', 'Rust', x, y, -1.4, 0)
        s.hang('narrow-window', 'Rust', x, y, 1.4, 2)
      }
  },
  shade(s) {
    for (const x of [-6, 5])
      for (const z of [-6, 5]) {
        s.put('brick-1x1x5', 'Brown', x, 0, z)
        s.put('brick-1x1', 'Brown', x, 15, z)
      }
    for (const z of [-6, 4]) s.put('plate-2x12', 'Brown', -6, 18, z)
    for (let i = 0; i < 6; i++) s.put('plate-2x12', i % 2 ? 'White' : 'Red', i * 2 - 6, 19, -6, 1)
    for (const x of [-6, 5]) for (const z of [-6, 5]) s.put('round-1x1', 'Yellow', x, 20, z)
    // A table of fruit, and pots.
    for (const x of [-4, 3]) for (const z of [-3, -2]) for (const y of [0, 3]) s.put('brick-1x1', 'Brown', x, y, z)
    s.put('plate-2x8', 'Brown', -4, 6, -3)
    for (let i = 0; i < 6; i++) s.put('round-plate-1x1', 'Orange', i - 3, 7, -3 + (i % 2))
    ;['Teal', 'Rust', 'Tan', 'Teal'].forEach((c, i) => {
      s.put('round-2x2', c, i * 3 - 5, 0, 2 + (i % 2))
      s.put('round-plate-2x2', c, i * 3 - 5, 3, 2 + (i % 2))
    })
  },
  lighthouse(s) {
    // A quarter lies on whichever side of the middle its turn takes it to.
    const ring = (r: number, y: number, c: string) => {
      for (let t = 0; t < 4; t++) s.put(`curved-wall-${r}`, c, t < 2 ? 0 : -r, y, t % 3 ? -r : 0, t)
    }
    for (let i = 0; i < 3; i++) ring(7, i * 3, i % 2 ? 'Light Gray' : 'Dark Gray')
    for (let i = 0; i < 12; i++) ring(6 - Math.floor(i / 4), 9 + i * 6, (i >> 1) % 2 ? 'Red' : 'White')
    s.put('lantern-room', 'Dark Gray', -4, 81, -4)
    s.put('cone-6x6', 'Red', -3, 92, -3)
    s.hang('door-small', 'Brown', 0, 9 * PLATE, -2.07, 0)
    for (const [y, r] of [
      [3.2, 2.07],
      [6.2, 1.72],
      [9.4, 1.38],
    ])
      s.hang('narrow-window', 'Black', 0, y, -r, 0)
  },
}

// Bushes in blender/scenery.py. Each letter marks a lower corner on the stud grid.
// Capitals start a 2×2, lower case a 1×1. The two shorter tops are pairs of plates.
const leaves = ['......', '.B.A..', '......', '.B.A..', '......', '......']
const bushes = [
  [
    ['..B...', '.a....', 'A.A.A.', '......', '.baab.', '......'],
    ['......', '..a...', '.babb.', '..bbb.', '..ba..', '......'],
  ],
  [['.aB.a.', 'ab..b.', 'B.A.B.', '......', 'baB.B.', '.a....'], leaves],
  [['B.A.A.', '......', 'B.A.B.', '......', 'B.A.aa', '....a.'], leaves],
]
/** Each base brick occupies just one terrain tile. At an uphill edge use plates
 * starting at the ground instead of bringing a buried brick to life. */
export function bushPieces(i: number, buried?: (x: number, z: number) => number) {
  const [base, top] = bushes[i]
  const s = new Sheet()
  function layer(rows: string[], y: number, kind: 'brick' | 'plate') {
    rows.forEach((row, z) => {
      for (let x = 0; x < row.length; x++) {
        const c = row[x]
        if (c === '.') continue
        const size = c === c.toUpperCase() ? '2x2' : '1x1'
        const color = c.toLowerCase() === 'a' ? 'Leaf Green' : 'Spring Green'
        const floor = y === 0 && buried ? buried(x - 2.5, z - 2.5) : 0
        if (floor > 0) {
          for (let h = floor; h < 3; h++) s.put(`plate-${size}`, color, x - 3, h, z - 3)
        } else s.put(`${kind}-${size}`, color, x - 3, y, z - 3)
      }
    })
  }
  layer(base, 0, 'brick')
  if (i === 1) layer(top, 3, 'brick')
  else {
    layer(top, 3, 'plate')
    layer(top, 4, 'plate')
  }
  return s.pieces
}

const cache = new Map<BuildingKind, Piece[] | null>()
/** The pieces of a kind of building, or null if it can only stand whole. */
export function piecesOf(kind: BuildingKind) {
  let list = cache.get(kind)
  if (list === undefined) {
    const plan = PLANS[kind],
      s = new Sheet()
    rolls = 0
    plan?.(s)
    cache.set(kind, (list = plan ? s.pieces : null))
  }
  return list
}
/** Which piece is at a point, measured from the building's foot, or the nearest one to it. */
export function pieceAt(list: Piece[], p: Vector3) {
  let best = -1,
    near = Infinity
  list.forEach((q, i) => {
    // Small things on a wall come before the wall.
    const d = q.box.distanceToPoint(p) - (q.on === undefined ? 0 : 0.02)
    if (d < near) {
      near = d
      best = i
    }
  })
  return best
}
