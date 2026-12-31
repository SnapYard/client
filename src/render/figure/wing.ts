// The glider's wing: how it folds away behind the back after a landing, and out again the same way.
import * as THREE from 'three'
import { itemOf } from '../../core/look.ts'
import { BODY } from '../body.ts'

/** Seconds from wide open to put away. */
export const FOLDING = 0.32
/** Where the wing's halves meet: `WING` in blender/gliders.py, measured from the bar at the hands. */
const WING = 2.3,
  KEEL = WING - BODY.bar[1]
/** What lies lower than this is the bar, or stands on it: the frame that carries the wing. */
const BAR = 0.12
/** What reaches further out than this on both sides is the two halves in one, and how far past the keel an end of one may stick out. */
const WIDE = 0.6,
  OVER = 0.06
/** How far behind the bar the middle of a glider is: over the figure. */
const MIDDLE = -BODY.bar[2]

/** How far a wing's nose is down in a steady glide, in a full dive and slowed right down, in radians. It sinks, but it is no dart. */
export const TRIM = { steady: 0.06, dive: 0.35, slow: -0.055 }
/** The pitch of the wing in the world for the pilot's `nose`, from -1, slowing, to 1, diving. Up is positive, as in `rotation.x`. */
export const pitchOf = (nose: number) =>
  -THREE.MathUtils.lerp(TRIM.steady, nose > 0 ? TRIM.dive : TRIM.slow, Math.min(1, Math.abs(nose)))

type Share = 'frame' | 'spine' | 'left' | 'right'

/** From 0 to 1 while `t` goes from `a` to `b`, starting and ending gently. */
const ease = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b)
const mix = THREE.MathUtils.lerp

/** Which triangles hang together, by where their corners are. */
function lumps(g: THREE.BufferGeometry) {
  const at = g.attributes.position,
    corners = g.index?.count ?? at.count,
    corner = (i: number) => (g.index ? g.index.getX(i) : i),
    same = new Map<string, number>(),
    up: number[] = [],
    top = (i: number): number => {
      while (up[i] !== i) i = up[i] = up[up[i]]
      return i
    }
  const node = Array.from({ length: at.count }, (_, i) => {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map(v => Math.round(v * 2e3)).join()
    let n = same.get(key)
    if (n === undefined) {
      same.set(key, (n = up.length))
      up.push(n)
    }
    return n
  })
  for (let i = 0; i < corners; i += 3) {
    const a = top(node[corner(i)])
    up[top(node[corner(i + 1)])] = a
    up[top(node[corner(i + 2)])] = a
  }
  const found = new Map<number, { corners: number[]; box: THREE.Box3 }>(),
    p = new THREE.Vector3()
  for (let i = 0; i < corners; i++) {
    const v = corner(i),
      n = top(node[v])
    let l = found.get(n)
    if (!l) found.set(n, (l = { corners: [], box: new THREE.Box3() }))
    l.corners.push(v)
    l.box.expandByPoint(p.fromBufferAttribute(at, v))
  }
  return [...found.values()]
}
/** The part of a shape that has these corners. */
function part(g: THREE.BufferGeometry, corners: number[]) {
  const kept = [...new Set(corners)],
    now = new Map(kept.map((v, i) => [v, i])),
    out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize,
      from = a instanceof THREE.InterleavedBufferAttribute ? a.data : null,
      all = from ? from.array : a.array,
      step = from ? from.stride : n,
      first = a instanceof THREE.InterleavedBufferAttribute ? a.offset : 0,
      array = new (all.constructor as Float32ArrayConstructor)(kept.length * n)
    kept.forEach((v, i) => {
      for (let k = 0; k < n; k++) array[i * n + k] = all[v * step + first + k]
    })
    out.setAttribute(name, new THREE.BufferAttribute(array, n, a.normalized))
  }
  out.setIndex(corners.map(v => now.get(v)!))
  return out
}
/** Two halves that touch along the keel, taken apart there. False if a triangle runs across it. */
function parts(g: THREE.BufferGeometry, corners: number[], left: number[], right: number[]) {
  const x = corners.map(v => g.attributes.position.getX(v))
  for (let i = 0; i < x.length; i += 3)
    if (Math.min(x[i], x[i + 1], x[i + 2]) < -OVER && Math.max(x[i], x[i + 1], x[i + 2]) > OVER) return false
  for (let i = 0; i < x.length; i += 3)
    (x[i] + x[i + 1] + x[i + 2] < 0 ? left : right).push(corners[i], corners[i + 1], corners[i + 2])
  return true
}
const cut = new WeakMap<THREE.BufferGeometry, [Share, THREE.BufferGeometry][]>()
/** A glider's shape in the pieces that move by themselves. Everybody who wears it shares them. */
export function shares(g: THREE.BufferGeometry) {
  let out = cut.get(g)
  if (!out) {
    const all: Record<Share, number[]> = { frame: [], spine: [], left: [], right: [] }
    for (const { corners, box } of lumps(g)) {
      const l = -box.min.x,
        r = box.max.x
      if (box.min.y < BAR) all.frame.push(...corners)
      else if (r > 4 * l) all.right.push(...corners)
      else if (l > 4 * r) all.left.push(...corners)
      else if (Math.min(l, r) > WIDE && parts(g, corners, all.left, all.right)) continue
      else all.spine.push(...corners)
    }
    out = (Object.keys(all) as Share[]).filter(s => all[s].length).map(s => [s, part(g, all[s])])
    cut.set(g, out)
  }
  return out
}

/** The four pieces of a glider on its bone, and how far it is out. */
export class Wing {
  private readonly bone: THREE.Group
  readonly share: Record<Share, THREE.Group>
  /** From 0, put away, to 1, wide open. */
  out = 0
  /** Without two halves, it closes up like an umbrella or a paper lantern. */
  pleated = false
  /** A dome: its ribs draw in round the middle while the crown rises, and it goes over the shoulder crown first. */
  furled = false

  constructor(bone: THREE.Group) {
    this.bone = bone
    const group = () => {
      const g = new THREE.Group()
      bone.add(g)
      return g
    }
    this.share = { frame: group(), spine: group(), left: group(), right: group() }
  }
  wear(id: string) {
    const item = itemOf('glider', id)
    this.pleated = !!item?.pleated
    this.furled = !!item?.furled
    // Not every way of folding moves the same things, and none may find what another left.
    for (const s of Object.values(this.share)) {
      s.position.set(0, 0, 0)
      s.rotation.set(0, 0, 0)
      s.scale.set(1, 1, 1)
    }
  }
  /** Out or away at an even pace, whatever the length of a frame. */
  move(open: boolean, dt: number) {
    this.out = THREE.MathUtils.clamp(this.out + (open ? dt : -dt) / FOLDING, 0, 1)
  }
  pose() {
    if (this.furled) return this.furl()
    const t = 1 - this.out,
      { frame, spine, left, right } = this.share,
      fold = ease(t, 0, 0.62),
      swing = ease(t, 0.08, 0.85),
      size = 1 - 0.88 * ease(t, 0.5, 1)
    // The bar and its struts go up flat against the wing.
    const lift = 1 - 0.94 * ease(t, 0, 0.45),
      thin = 1 - 0.75 * fold
    frame.scale.set(thin, lift, 1)
    frame.position.y = KEEL * (1 - lift)
    spine.scale.x = this.pleated ? thin : mix(1, 0.5, fold)
    for (const [half, s] of [
      [left, -1],
      [right, 1],
    ] as const) {
      half.rotation.z = this.pleated ? 0 : s * 1.32 * fold
      half.scale.x = this.pleated ? thin : mix(1, 0.5, fold)
      half.position.set(0, KEEL, 0).applyEuler(half.rotation).negate()
      half.position.y += KEEL
    }
    this.sling(swing, swing * 1.62, size, 1.0, 0.12 * ease(t, 0.7, 1))
  }
  /** Its own attitude, whatever the `lean` of the body it hangs on: it turns about the bar, which stays where the hands are. After `pose`. */
  trim(lean: number, nose: number) {
    this.bone.rotation.x += (pitchOf(nose) - lean) * ease(this.out, 0, 1)
  }
  /** The same for a dome. Everything is drawn in by one measure, so that the lines stay on the rim and the bar on the lines. */
  private furl() {
    const t = 1 - this.out,
      close = ease(t, 0, 0.6),
      swing = ease(t, 0.1, 1),
      thin = 1 - 0.85 * close,
      tall = 1 + 0.2 * close,
      lift = 1 - 0.94 * ease(t, 0, 0.45),
      { frame, spine, left, right } = this.share
    for (const s of [frame, spine, left, right]) {
      const up = s === frame ? lift : tall
      s.scale.set(thin, up, thin)
      s.position.set(0, KEEL * (1 - up), MIDDLE * (1 - thin))
    }
    this.sling(swing, swing * 2.6, 1 - 0.86 * ease(t, 0.28, 1), 1.25, 0.1 * ease(t, 0.7, 1))
  }
  /** Over the head in an arc, and down behind the shoulders to the height `low`. */
  private sling(swing: number, turn: number, size: number, low: number, near: number) {
    const b = this.bone,
      a = swing * (Math.PI / 2)
    b.rotation.x = turn
    b.scale.setScalar(size)
    b.position.set(0, low + (WING - low) * Math.cos(a), 0.34 * Math.sin(a) + 0.2 * Math.sin(2 * a) - near)
    _at.set(0, KEEL, MIDDLE).multiplyScalar(size).applyEuler(b.rotation)
    b.position.sub(_at)
  }
}
const _at = new THREE.Vector3()
