// The strips of a kilt: each swings out from the waist until the legs are behind it, the way that legs go and not away from the middle of the
// body, so that a raised thigh has strips on it and does not come up between them. A strip lies on the leg as far as that goes, and hangs
// down from there. Lengths are in meters, in the space of the hips. Forward is -z.
import { Vector3 } from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import type { Cut } from './skirt.ts'
import { STILL, type Strip } from './weave.ts'

/** Between cloth and leg. */
export const ROOM = 0.02,
  /** So much of a strip at the waist goes up to where the rest of it lies. */
  RISE = 0.05,
  /** The bend of a strip over a knee, on either side of it. */
  BEND = 0.03
/** How long a line is that goes so far each way. `Math.hypot` takes many times as long. */
export const long = (a: number, b: number) => Math.sqrt(a * a + b * b)
const /** Of a strip at a corner of the waist, how much it swings to the side: it mostly goes forward or back, as legs do. */
  ASIDE = 0.2,
  /** The farthest a strip swings, in radians: a little over level. Over a thigh that is higher than that, it rises as a whole. */
  MOST = 1.65,
  /** Over the last of a strip, a leg that comes under its end takes it along bit by bit. */
  END = 0.05,
  /** A leg that comes under it from the side does so from this far beside it, and over so much. */
  BESIDE = 0.02,
  SIDE = 0.04,
  /** How far out a leg has to be to move it all the way. */
  SOFT = 0.04

/** How a strip of a kilt hangs, in a frame that faces the way it swings: its middle across, half its width, how far out its back is at the
 * waist, how much of that is for other strips under it, how far out from there it hangs by itself, how long it is, and how thick. */
export interface Swing {
  strip: Strip
  x: number
  z: number
  mid: number
  half: number
  out: number
  over: number
  hangs: number
  reach: number
  thick: number
  /** How far it is turned, and how much of it lies on a leg before the rest hangs down. */
  cos: number
  sin: number
  long: number
  /** How far it rises over a thigh that is higher than the waist. */
  up: number
}

/** The strips of a kilt, as they hang from somebody who stands. */
export function hung(cuts: Cut[]) {
  const all = new Map<Strip, Swing>()
  for (const { shape, strips } of cuts)
    for (const [i, strip] of (strips ?? []).entries()) {
      if (strip === STILL) continue
      let s = all.get(strip)
      if (!s) {
        const size = Math.hypot(strip.x * ASIDE, strip.z),
          x = (strip.x * ASIDE) / size,
          z = strip.z / size
        // Across it from its lowest to its highest number for now.
        s = {
          strip,
          x,
          z,
          mid: Infinity,
          half: -Infinity,
          out: Infinity,
          over: 0,
          hangs: Infinity,
          reach: 0,
          thick: 0,
          cos: 1,
          sin: 0,
          long: 0,
          up: 0,
        }
        all.set(strip, s)
      }
      _p.fromBufferAttribute(shape.attributes.position, i)
      const across = _p.x * s.z - _p.z * s.x,
        down = strip.top - _p.y
      s.mid = Math.min(s.mid, across)
      s.half = Math.max(s.half, across)
      s.reach = Math.max(s.reach, down)
      if (down < 0.02) s.out = Math.min(s.out, _p.x * s.x + _p.z * s.z)
    }
  for (const s of all.values()) {
    const { mid, half } = s
    s.mid = (mid + half) / 2
    s.half = (half - mid) / 2
    for (const o of all.values()) if (s.x * o.x + s.z * o.z > 0.95) s.over = Math.max(s.over, s.out - o.out)
  }
  for (const { shape, strips } of cuts)
    for (const [i, strip] of (strips ?? []).entries()) {
      const s = all.get(strip)
      if (!s) continue
      _p.fromBufferAttribute(shape.attributes.position, i)
      const down = strip.top - _p.y
      if (down > s.reach * 0.5)
        s.hangs = Math.min(s.hangs, Math.max(0, Math.atan2(_p.x * s.x + _p.z * s.z - s.out, down)))
    }
  for (const { shape, strips } of cuts)
    for (const [i, strip] of (strips ?? []).entries()) {
      const s = all.get(strip)
      if (!s) continue
      _p.fromBufferAttribute(shape.attributes.position, i)
      s.thick = Math.max(s.thick, _p.x * s.x + _p.z * s.z - s.out - Math.tan(s.hangs) * (strip.top - _p.y))
    }
  return all
}
/** The edges of a solid, as pairs of its points. */
export function edges(points: Vector3[]) {
  const pairs = new Set<number>()
  for (const { edge } of new ConvexHull().setFromPoints(points).faces) {
    let e = edge
    do {
      const [a, b] = [points.indexOf(e.tail()!.point), points.indexOf(e.head().point)]
      pairs.add(Math.min(a, b) * 256 + Math.max(a, b))
      e = e.next
    } while (e !== edge)
  }
  return Uint8Array.from([...pairs].flatMap(p => [p >> 8, p & 255]))
}
/** What is found of the legs under a strip: how far they turn it from straight down, how far out they go, and how far above it. */
let _most = 0,
  _far = 0,
  _up = 0
/** Takes in a point of a leg that is so far out from where a strip is held, and so far down. */
function touch(out: number, down: number, reach: number, part: number) {
  if (out <= 0) return
  // What is only just outside moves it a little less: that much there is between them.
  const k = part * Math.min(1, out / SOFT) * Math.min(1, (reach + END - long(out, down)) / END)
  if (k <= 0) return
  _most = Math.max(_most, Math.min(MOST, Math.atan2(out, down)) * k)
  _far = Math.max(_far, out * k)
  _up = Math.max(_up, (out * Math.cos(MOST) - down * Math.sin(MOST)) * k)
}
/** Leans a strip on a limb: on all of its edges, as far as they are under the strip and no farther down than it reaches. */
function lean(s: Swing, count: number, edges: Uint8Array, at: Float32Array) {
  let low = Infinity,
    high = -Infinity,
    most = -Infinity
  for (let i = 0; i < count; i++) {
    const x = at[i * 3],
      z = at[i * 3 + 2],
      v = (_across[i] = x * s.z - z * s.x - s.mid),
      u = (_ahead[i] = x * s.x + z * s.z - s.out + ROOM + s.over)
    low = Math.min(low, v)
    high = Math.max(high, v)
    most = Math.max(most, u)
  }
  const { reach } = s,
    half = s.half + BESIDE,
    part = Math.min(1, (half - low) / SIDE, (high + half) / SIDE)
  if (most <= 0 || part <= 0) return
  for (let n = 0; n < edges.length; n += 2) {
    const a = edges[n],
      b = edges[n + 1],
      va = _across[a],
      wide = _across[b] - va,
      ua = _ahead[a],
      ub = _ahead[b]
    if (ua <= 0 && ub <= 0) continue
    let from = 0,
      to = 1
    if (Math.abs(wide) < 1e-6) {
      if (Math.abs(va) > half) continue
    } else {
      const p = (-half - va) / wide,
        q = (half - va) / wide
      from = Math.max(0, Math.min(p, q))
      to = Math.min(1, Math.max(p, q))
      if (from >= to) continue
    }
    const ya = s.strip.top - at[a * 3 + 1],
      yb = s.strip.top - at[b * 3 + 1],
      u0 = ua + (ub - ua) * from,
      y0 = ya + (yb - ya) * from,
      u1 = ua + (ub - ua) * to,
      y1 = ya + (yb - ya) * to,
      d0 = long(u0, y0),
      d1 = long(u1, y1)
    touch(u0, y0, reach, part)
    touch(u1, y1, reach, part)
    // Where it goes past the end of the strip.
    if (d0 > reach !== d1 > reach) {
      const t = (reach - d0) / (d1 - d0)
      touch(u0 + (u1 - u0) * t, y0 + (y1 - y0) * t, reach, part)
    }
  }
}

/** A limb of a leg: its corners, which of them have an edge between them, where they are now, their middle, and how far they are from
 * there. */
export interface Solid {
  points: Vector3[]
  edges: Uint8Array
  at: Float32Array
  middle: Vector3
  wide: number
}
/** Swings a strip out until all of these limbs are behind it. */
export function swing(s: Swing, limbs: readonly Solid[]) {
  _most = _far = _up = 0
  for (const { points, edges, at, middle: m, wide } of limbs)
    if (
      m.x * s.x + m.z * s.z + wide + ROOM + s.over > s.out &&
      Math.abs(m.x * s.z - m.z * s.x - s.mid) < wide + s.half + BESIDE
    )
      lean(s, points.length, edges, at)
  const turn = Math.max(0, _most - s.hangs)
  s.cos = Math.cos(turn)
  s.sin = Math.sin(turn)
  s.up = _up
  s.long = turn > 0.001 ? Math.min(s.reach, _far / Math.max(0.05, Math.sin(_most))) : 0
}
/** How far back the outside of a strip is at a height, or -1 above it. Under its end it counts as if it went on. */
export function backOf(s: Swing, y: number) {
  const down = s.strip.top - y
  if (down < 0) return -1
  const turn = Math.atan2(s.sin, s.cos) + s.hangs,
    fall = s.long * Math.cos(turn),
    on = down < fall ? down / Math.max(0.01, Math.cos(turn)) : s.long,
    rest = Math.max(0, Math.min(down - fall, (s.reach - s.long) * Math.cos(s.hangs)))
  return (s.out + s.thick + on * Math.sin(turn) + rest * Math.tan(s.hangs)) * s.z
}

const _p = new Vector3(),
  _across = new Float32Array(256),
  _ahead = new Float32Array(256)
