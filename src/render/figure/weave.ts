// Cloth is modeled with corners only where it bends as it is sewn. To lie over a knee it needs them everywhere.
import { BufferAttribute, BufferGeometry, Vector3, type TypedArray } from 'three'
import { pieces } from './joints.ts'

/** The longest edge of cloth that is left whole: about a place of the grid that the cloth is laid on, which bends no finer. */
const LONG = 0.06

/** The same shape, moved to the side, with every long edge parted. Both sides of an edge part it at the same place. Strips do not bend
 * across, so for them only the height counts. */
function weave(g: BufferGeometry, x: number, strips: boolean) {
  const names = Object.keys(g.attributes),
    sizes = names.map(n => g.attributes[n].itemSize),
    wide = sizes.reduce((a, b) => a + b, 0),
    spot = sizes.slice(0, names.indexOf('position')).reduce((a, b) => a + b, 0),
    axes = strips ? [1] : [0, 1, 2],
    all: number[] = []
  for (let i = 0; i < g.attributes.position.count; i++)
    for (const [n, name] of names.entries())
      for (let c = 0; c < sizes[n]; c++)
        all.push(g.attributes[name].getComponent(i, c) + (name === 'position' && !c ? x : 0))
  let index = g.index ? [...g.index.array] : Array.from({ length: all.length / wide }, (_, i) => i)
  const far = (a: number, b: number) =>
      Math.hypot(...axes.map(c => all[a * wide + spot + c] - all[b * wide + spot + c])),
    halves = new Map<string, number>(),
    /** The corner half way along an edge, if it is a long one. */
    half = (a: number, b: number) => {
      const key = a < b ? `${a} ${b}` : `${b} ${a}`
      let m = halves.get(key)
      if (m === undefined) {
        m = -1
        if (far(a, b) > LONG) {
          m = all.length / wide
          for (let c = 0; c < wide; c++) all.push((all[a * wide + c] + all[b * wide + c]) / 2)
        }
        halves.set(key, m)
      }
      return m
    }
  for (let whole = false; !whole;) {
    const next: number[] = []
    for (let i = 0; i < index.length; i += 3) {
      const three = [index[i], index[i + 1], index[i + 2]],
        mid = three.map((a, n) => half(a, three[(n + 1) % 3])),
        parted = mid.filter(m => m >= 0).length
      if (!parted) next.push(...three)
      else if (parted === 3) {
        for (let n = 0; n < 3; n++) next.push(three[n], mid[n], mid[(n + 2) % 3])
        next.push(...mid)
      } else {
        // Begins at an edge that parts, after one that does not.
        const n = mid.findIndex((m, k) => m >= 0 && mid[(k + 2) % 3] < 0),
          [a, b, c] = [three[n], three[(n + 1) % 3], three[(n + 2) % 3]],
          [ab, bc] = [mid[n], mid[(n + 1) % 3]]
        if (parted === 1) next.push(a, ab, c, ab, b, c)
        else next.push(ab, b, bc, a, ab, bc, a, bc, c)
      }
    }
    whole = next.length === index.length
    index = next
  }
  const out = new BufferGeometry()
  let from = 0
  for (const [n, name] of names.entries()) {
    const like = g.attributes[name],
      Kind = like.array.constructor as new (n: number) => TypedArray,
      to = new BufferAttribute(new Kind((all.length / wide) * sizes[n]), sizes[n], like.normalized)
    for (let i = 0; i < to.count; i++)
      for (let c = 0; c < sizes[n]; c++) to.setComponent(i, c, all[i * wide + from + c])
    out.setAttribute(name, to)
    from += sizes[n]
  }
  return out.setIndex(index)
}

/** What is sewn on cloth stays on top of it, however flat a leg presses it: so far each layer stays under what presses it. */
const UNDER = [0.008, 0.003, -0.001]

/** A piece of cloth as it hangs from the hips. */
export interface Woven {
  shape: BufferGeometry
  /** How deep under what presses it each corner stays. */
  depth: Float32Array
  /** 1 for each corner of the cloth itself, and 0 for what is sewn on it: a belt, a buckle, a braid. */
  itself: Uint8Array
  /** For strips: the one that each corner belongs to, or `STILL`. */
  strips?: Strip[]
}
/** A strip of leather that hangs from the waist: the angle around the body where it is, how high it is held, and which way its flat side
 * faces. */
export interface Strip {
  angle: number
  top: number
  x: number
  z: number
}
/** What sits around the waist of a kilt and does not swing. */
export const STILL: Strip = { angle: 0, top: -1, x: 0, z: 1 }
const known = new WeakMap<BufferGeometry, Woven[]>()

/** Which way something flat faces, seen from above and out from the body: as most of its surface does, front or back. */
function facing(at: BufferGeometry['attributes'][string], ids: number[], angle: number) {
  const [a, b, c, u, v] = [0, 1, 2, 3, 4].map(() => new Vector3())
  let twice = 0,
    cross = 0
  for (let i = 0; i < ids.length; i += 3) {
    a.fromBufferAttribute(at, ids[i])
    b.fromBufferAttribute(at, ids[i + 1])
    c.fromBufferAttribute(at, ids[i + 2])
    u.subVectors(b, a).cross(v.subVectors(c, a))
    // Turned by twice its angle, a back counts as the front does.
    const size = u.length() || 1
    twice += (u.z * u.z - u.x * u.x) / size
    cross += (2 * u.x * u.z) / size
  }
  const way = Math.atan2(cross, twice) / 2,
    side = Math.cos(way - angle) < 0 ? -1 : 1
  return { x: Math.sin(way) * side, z: Math.cos(way) * side }
}

/** Makes cloth of all that belongs to one piece of clothing, each part modeled so far to the side of the hips. What is fixed to a strip goes
 * with it, and a strip hangs as one. */
export function woven(parts: { geometry: BufferGeometry; x: number }[], strips: boolean): Woven[] {
  const before = known.get(parts[0].geometry)
  if (before) return before
  const all = parts.map(({ geometry, x }): Woven => {
      const shape = weave(geometry, x, strips),
        { count } = shape.attributes.position
      return {
        shape,
        depth: new Float32Array(count),
        itself: new Uint8Array(count),
        strips: strips ? [] : undefined,
      }
    }),
    loose = all.flatMap(w =>
      [...pieces(w.shape, w.shape.index!.array)].map(({ low, high, faces }) => {
        const at = w.shape.attributes.position,
          corners = faces.flatMap(f => [0, 1, 2].map(c => w.shape.index!.getX(f + c))),
          ids = [...new Set(corners)],
          [x, z] = ids.reduce((sum, i) => [sum[0] + at.getX(i), sum[1] + at.getZ(i)], [0, 0])
        const angle = Math.atan2(x, z)
        return { w, ids, low, tall: high - low, angle, top: high, ...facing(at, corners, angle) }
      }),
    ),
    lowest = Math.min(...loose.map(p => p.low)) + (strips ? 0.001 : 0.02),
    // The cloth itself hangs the lowest, or a hem on it does.
    cloth = loose.filter(p => p.low < lowest).reduce((a, b) => (b.tall > a.tall ? b : a)),
    long = loose.filter(p => p.tall > cloth.tall * 0.6),
    off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  for (const p of loose) {
    const on = long.reduce((best, s) => (off(s.angle, p.angle) < off(best.angle, p.angle) ? s : best), long[0]),
      { position, normal } = p.w.shape.attributes,
      itself = p.low < cloth.low + 0.01 && p.tall > cloth.tall * 0.9,
      layer = (strips ? long.includes(p) : itself) ? 0 : strips || p.w === cloth.w ? 2 : 1
    for (const i of p.ids) {
      const inside = position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i) < 0
      p.w.depth[i] = UNDER[layer] + (inside ? 0.004 : 0)
      if (itself) p.w.itself[i] = 1
      if (p.w.strips) p.w.strips[i] = p.top > on.top + 0.01 ? STILL : on
    }
  }
  known.set(parts[0].geometry, all)
  return all
}
