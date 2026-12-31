// Legs and arms are modeled straight, each in one piece with whatever is worn on it. Here they come apart where they bend: every loose
// piece goes whole with the part of the limb that it sits on, and what runs through a joint, like a trouser leg, is cut there and gets a
// round hinge between its halves. With nothing bent it all looks as it was modeled.
import * as THREE from 'three'
import type { Worn } from '../dress.ts'
import { BODY } from '../body.ts'

type Share = [joint: string, geometry: THREE.BufferGeometry]
/** A joint for each piece, or two of them on either side of a cut at this height. */
type Place = string | { above: string; below: string; at: number }

const HIPS = BODY.hip[1],
  /** The knee, the ankle and the elbow as the limbs are modeled: down from where the leg or the arm turns. */
  KNEE = BODY.knee - HIPS,
  ANKLE = BODY.ankle - HIPS,
  ELBOW = -BODY.elbow * Math.cos(BODY.splay),
  /** Pieces whose middle is this near the knee cap it. */
  CAP = 0.036,
  /** The ends of both halves of a sleeve are this near the elbow. */
  END = 0.045,
  /** The rim of a boot is no lower than this, and the trousers go down into it. */
  RIM = -0.29,
  /** A piece is cut only if this much of it is on either side. */
  THROUGH = 0.09,
  /** The baked shade of what lies under something else on a straight limb is this dark, and what it gets if a joint bares it. */
  UNDER = [0.15, 0.45],
  LIT = 0.85

/** Where a piece of a leg goes, from its lowest and highest point. */
function onLeg(slot: string, low: number, high: number): Place {
  const middle = (low + high) / 2
  if (slot === 'body') {
    if (low < KNEE - THROUGH && high > KNEE + THROUGH) return { above: 'leg', below: 'shin', at: KNEE }
    if (low < ANKLE - THROUGH && high > ANKLE + THROUGH) return { above: 'shaft', below: 'boot', at: ANKLE }
  }
  // Aprons and skirts of armor hang from the hip.
  if (slot === 'chest') return 'leg'
  if (middle > KNEE + CAP) return 'leg'
  if (middle > KNEE - CAP) return 'knee'
  return middle > RIM ? 'shin' : middle > ANKLE ? 'shaft' : 'boot'
}
function onArm(slot: string, low: number, high: number): Place {
  if (slot === 'shoulders') return 'arm'
  if (slot === 'arms' || slot === 'held') return 'fore'
  return (low + high) / 2 < ELBOW + 0.01 ? 'fore' : 'arm'
}

/** The corners of triangles, as they are gathered into a new shape: each a list of all that its corner has. */
type Corner = number[]
class Pile {
  readonly corners: Corner[] = []
  readonly index: number[] = []
  private readonly seen = new Map<number, number>()
  private readonly like: THREE.BufferGeometry
  constructor(like: THREE.BufferGeometry) {
    this.like = like
  }
  /** One corner of the old shape. */
  old(i: number, corner: Corner) {
    let n = this.seen.get(i)
    if (n === undefined) this.seen.set(i, (n = this.add(corner)))
    return n
  }
  add(corner: Corner) {
    return this.corners.push(corner) - 1
  }
  shape() {
    const g = new THREE.BufferGeometry(),
      n = this.corners.length
    let from = 0
    for (const [name, a] of Object.entries(this.like.attributes)) {
      // The same kind of numbers as before: one batch holds them all.
      const Kind = a.array.constructor as new (n: number) => THREE.TypedArray,
        to = new THREE.BufferAttribute(new Kind(n * a.itemSize), a.itemSize, a.normalized)
      for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) to.setComponent(i, c, this.corners[i][from + c])
      g.setAttribute(name, to)
      from += a.itemSize
    }
    return g.setIndex(this.index)
  }
}

/** Which loose piece each triangle is of: corners in the same place hold together. */
export function pieces(g: THREE.BufferGeometry, index: ArrayLike<number>) {
  const at = g.attributes.position,
    ids = new Map<string, number>(),
    up: number[] = [],
    top = (a: number): number => (up[a] === a ? a : (up[a] = top(up[a])))
  const spot = Array.from({ length: at.count }, (_, i) => {
    const key = `${Math.round(at.getX(i) * 5000)} ${Math.round(at.getY(i) * 5000)} ${Math.round(at.getZ(i) * 5000)}`
    let n = ids.get(key)
    if (n === undefined) {
      ids.set(key, (n = up.length))
      up.push(n)
    }
    return n
  })
  for (let i = 0; i < index.length; i += 3) {
    const a = top(spot[index[i]])
    up[top(spot[index[i + 1]])] = a
    up[top(spot[index[i + 2]])] = top(a)
  }
  const found = new Map<number, { low: number; high: number; faces: number[] }>()
  for (let i = 0; i < index.length; i += 3) {
    const id = top(spot[index[i]])
    let p = found.get(id)
    if (!p) found.set(id, (p = { low: Infinity, high: -Infinity, faces: [] }))
    p.faces.push(i)
    for (let c = 0; c < 3; c++) {
      const y = at.getY(index[i + c])
      p.low = Math.min(p.low, y)
      p.high = Math.max(p.high, y)
    }
  }
  return found.values()
}

/** Takes a triangle apart at a height, and gives the two ends of the cut, if it goes through. */
function cut(three: Corner[], y: number, h: number, above: Pile, below: Pile) {
  const ends: Corner[] = []
  for (const [pile, side] of [
    [above, 1],
    [below, -1],
  ] as const) {
    const kept: Corner[] = []
    for (let i = 0; i < 3; i++) {
      const a = three[i],
        b = three[(i + 1) % 3],
        da = (a[y] - h) * side,
        db = (b[y] - h) * side
      if (da >= 0) kept.push(a)
      if (da * db < 0) {
        const t = da / (da - db),
          c = a.map((v, n) => v + (b[n] - v) * t)
        kept.push(c)
        if (side > 0) ends.push(c)
      }
    }
    if (kept.length < 3) continue
    const ids = kept.map(c => pile.add(c))
    for (let i = 2; i < ids.length; i++) pile.index.push(ids[0], ids[i - 1], ids[i])
  }
  return ends.length === 2 ? ends : null
}

/** A hinge that is hidden while the joint is straight: the outline of the cut, turned about the line across the joint. */
function hinge(pile: Pile, edge: Corner[][], h: number, x: number, normal: number) {
  const all = edge.flat(),
    left = Math.min(...all.map(c => c[x])),
    right = Math.max(...all.map(c => c[x])),
    ACROSS = 14,
    AROUND = 28,
    rows: number[][] = []
  for (let i = 0; i <= ACROSS; i++) {
    // Closer together toward the ends, where the outline turns.
    const at = (left + right) / 2 - ((right - left) / 2) * 0.997 * Math.cos((i / ACROSS) * Math.PI)
    let ahead = 0,
      behind = 0,
      like = all[0]
    for (const [a, b] of edge) {
      if ((a[x] - at) * (b[x] - at) > 0 || a[x] === b[x]) continue
      const t = (at - a[x]) / (b[x] - a[x]),
        z = a[x + 2] + (b[x + 2] - a[x + 2]) * t
      ahead = Math.max(ahead, -z)
      behind = Math.max(behind, z)
      like = a
    }
    const row: number[] = []
    for (let j = 0; j < AROUND; j++) {
      const turn = (j / AROUND) * 2 * Math.PI,
        r = 0.992 * (behind + ((ahead - behind) * (1 + Math.cos(turn))) / 2),
        c = [...like]
      c[x] = at
      c[x + 1] = h + r * Math.sin(turn)
      c[x + 2] = -r * Math.cos(turn)
      // Round, and flat toward either end.
      const out = (-Math.cos((i / ACROSS) * Math.PI)) ** 7,
        round = Math.sqrt(1 - out * out)
      c[normal] = out
      c[normal + 1] = round * Math.sin(turn)
      c[normal + 2] = -round * Math.cos(turn)
      row.push(pile.add(c))
    }
    rows.push(row)
  }
  for (let i = 0; i < ACROSS; i++)
    for (let j = 0; j < AROUND; j++) {
      const k = (j + 1) % AROUND,
        [a, b, c, d] = [rows[i][j], rows[i][k], rows[i + 1][j], rows[i + 1][k]]
      pile.index.push(a, b, c, b, d, c)
    }
  // Closed at both ends.
  for (const [row, way] of [
    [rows[0], -1],
    [rows[ACROSS], 1],
  ] as const) {
    const flat = row.map(n => {
        const c = [...pile.corners[n]]
        c[normal] = way
        c[normal + 1] = c[normal + 2] = 0
        return c
      }),
      ids = flat.map(c => pile.add(c)),
      center = [...flat[0]]
    center[x + 1] = h
    center[x + 2] = 0
    const mid = pile.add(center)
    for (let j = 0; j < AROUND; j++) {
      const k = (j + 1) % AROUND
      pile.index.push(mid, ids[way > 0 ? j : k], ids[way > 0 ? k : j])
    }
  }
}

/** The shade of a corner that comes into sight when the limb bends. It is baked on the straight limb, where all that is covered is black. */
const bared = (shade: number) =>
  shade + Math.max(0, LIT - shade) * (1 - THREE.MathUtils.smoothstep(shade, UNDER[0], UNDER[1]))

function share(
  g: THREE.BufferGeometry,
  place: (low: number, high: number) => Place,
  limb: string,
  slot: string,
): Share[] {
  const names = Object.keys(g.attributes),
    starts = names.map((_, n) => names.slice(0, n).reduce((sum, k) => sum + g.attributes[k].itemSize, 0)),
    x = starts[names.indexOf('position')],
    normal = starts[names.indexOf('normal')],
    index = g.index?.array ?? Array.from({ length: g.attributes.position.count }, (_, i) => i),
    piles = new Map<string, Pile>(),
    pileOf = (joint: string) => {
      let p = piles.get(joint)
      if (!p) piles.set(joint, (p = new Pile(g)))
      return p
    },
    corner = (i: number): Corner =>
      names.flatMap(k => {
        const a = g.attributes[k]
        return Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c))
      })
  const loose = [...pieces(g, index)].map(p => ({ ...p, to: place(p.low, p.high) })),
    color = names.includes('color') ? starts[names.indexOf('color')] : -1,
    // The sleeve is modeled in two halves, which meet at the elbow. What else is on an arm stays clear of it.
    sleeve =
      limb === 'arm' &&
      loose.some(p => p.to === 'arm' && p.low < ELBOW) &&
      loose.some(p => p.to === 'fore' && p.high > ELBOW),
    /** Whether a joint can bare what is at this height of a piece. */
    bares = (to: string, y: number, up: number) => {
      // The underside of what is on a shoulder shows when the arm is up.
      if (slot === 'shoulders') return up < -0.8
      if (limb === 'arm') return (sleeve || to === 'fore') && Math.abs(y - ELBOW) < END
      // The thigh and the shin slide off a piece in the middle of the knee, and that off the edges next to it.
      return (
        (to === 'knee' || ((to === 'leg' || to === 'shin') && Math.abs(y - KNEE) < CAP)) &&
        loose.some(o => o.to !== to && o.low < y && o.high > y)
      )
    }
  for (const { faces, to } of loose) {
    if (typeof to === 'string') {
      const pile = pileOf(to),
        shaded = (i: number) => {
          const all = corner(i)
          if (color >= 0 && bares(to, all[x + 1], all[normal + 1]))
            for (let c = color; c < color + 3; c++) all[c] = bared(all[c])
          return all
        }
      for (const f of faces) for (let c = 0; c < 3; c++) pile.index.push(pile.old(index[f + c], shaded(index[f + c])))
      continue
    }
    const edge: Corner[][] = [],
      below = pileOf(to.below)
    for (const f of faces) {
      const ends = cut(
        [0, 1, 2].map(c => corner(index[f + c])),
        x + 1,
        to.at,
        pileOf(to.above),
        below,
      )
      if (ends) edge.push(ends)
    }
    if (edge.length > 2) hinge(below, edge, to.at, x, normal)
  }
  if (sleeve) elbow(pileOf('fore'), x, normal, color)
  const drop: Record<string, number> = { knee: KNEE, shin: KNEE, shaft: ANKLE, boot: ANKLE, fore: ELBOW }
  return [...piles].map(([joint, pile]) => {
    // From here on each is measured from its own joint.
    const down = drop[joint] ?? 0,
      side = joint === 'fore' ? Math.sign(middle(g)) * BODY.elbow * Math.sin(BODY.splay) : 0
    for (const c of pile.corners) {
      c[x] -= side
      c[x + 1] -= down
    }
    return [joint, pile.shape()]
  })
}
/** Which side a shape is on. */
function middle(g: THREE.BufferGeometry) {
  g.computeBoundingBox()
  return g.boundingBox!.min.x + g.boundingBox!.max.x
}
/** Half of the outline of an elbow, turned about the line across the arm: how far out to the side, and how far from that line. It is cut in
 * the flats of the arm, and just takes in the ends of both halves, so that neither comes out of it at any bend,
 * and it does not come out of a straight arm. */
const KNOB = [
  [0, 0.0645],
  [0.028, 0.0645],
  [0.034, 0.063],
  [0.039, 0.0583],
  [0.054, 0.0405],
  [0.0565, 0.0335],
  [0.0575, 0.02],
  [0.0577, 0],
]
/** Fills the elbow. The two halves of a sleeve end inside of it, and it goes with the lower one. */
function elbow(pile: Pile, x: number, normal: number, color: number) {
  const s = Math.sign(pile.corners.reduce((sum, c) => sum + c[x], 0)),
    [cos, sin] = [Math.cos(BODY.splay), s * Math.sin(BODY.splay)],
    AROUND = 28,
    outline = [...KNOB.map(([out, r]) => [-out, r]).reverse(), ...KNOB.slice(1)],
    rows = outline.map(([out, r], i) => {
      const [x0, r0] = outline[Math.max(0, i - 1)],
        [x1, r1] = outline[Math.min(outline.length - 1, i + 1)],
        long = Math.hypot(x1 - x0, r1 - r0)
      return Array.from({ length: AROUND }, (_, j) => {
        const turn = (j / AROUND) * 2 * Math.PI,
          c = [...pile.corners[0]],
          put = (at: number, across: number, up: number, along: number) => {
            // The arm leans out.
            c[at] = across * cos - up * sin
            c[at + 1] = across * sin + up * cos
            c[at + 2] = along
          }
        put(x, out, r * Math.sin(turn), r * Math.cos(turn))
        c[x] += BODY.elbow * sin
        c[x + 1] += ELBOW
        const away = (x1 - x0) / long
        put(normal, (r0 - r1) / long, away * Math.sin(turn), away * Math.cos(turn))
        if (color >= 0) c.fill(LIT, color, color + 3)
        return pile.add(c)
      })
    })
  for (let i = 1; i < rows.length; i++)
    for (let j = 0; j < AROUND; j++) {
      const k = (j + 1) % AROUND,
        [a, b, c, d] = [rows[i - 1][j], rows[i - 1][k], rows[i][j], rows[i][k]]
      // Its two ends are points.
      if (i > 1) pile.index.push(a, c, b)
      if (i < rows.length - 1) pile.index.push(b, c, d)
    }
}

const shared = new WeakMap<THREE.BufferGeometry, Map<string, Share[]>>()
/** What to draw for a piece of clothing, and on which joint. */
export function limbs(w: Worn): Share[] {
  const [, limb, side] = /^(leg|arm)([LR])$/.exec(w.bone) ?? []
  if (!limb || !w.geometry.attributes.normal) return [[w.bone, w.geometry]]
  let kinds = shared.get(w.geometry)
  if (!kinds) shared.set(w.geometry, (kinds = new Map()))
  let made = kinds.get(w.slot)
  if (!made) {
    const place = limb === 'leg' ? onLeg : onArm
    made = share(w.geometry, (low, high) => place(w.slot, low, high), limb, w.slot).map(([joint, g]) => [
      joint + side,
      g,
    ])
    kinds.set(w.slot, made)
  }
  return made
}
