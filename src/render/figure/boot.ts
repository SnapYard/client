// One boot: all there is to know of it, and how it finds the ground at a place. A boot is `at` the point of its sole under the ankle.
import { BODY } from '../body.ts'
import { mix, turned } from './math.ts'
import type { Way } from './steps.ts'

export interface Spot {
  x: number
  y: number
  z: number
}
/** How high the ground is at a place, looked for around a height. Null where there is none in reach of a leg. */
export type Ground = (x: number, z: number, y: number) => number | null

/** How a sole lies on the ground. */
export interface Bears {
  /** As far ahead of the ankle and behind it the ground bears it: a boot that hangs out over an edge rolls over that edge. */
  toe: number
  heel: number
  /** The most that it can tip over either edge before its other end meets lower ground. */
  dips: number
  rears: number
  /** Whether that has been looked at since it came down. */
  borne: boolean
}
export interface Boot extends Spot, Bears {
  yaw: number
  /** How far the sole is tipped by the slope under it, toe up. */
  slope: number
  /** On the ground, and for how long. */
  down: boolean
  age: number
  /** In the air: how much of the swing is done, and how long all of it takes. */
  u: number
  secs: number
  /** The most it may take, now that it is wanted on the ground. It gets there without a jerk. */
  most: number
  /** Where it left the ground, from the hips, how it was turned, and how high the ground was. */
  from: Spot & { yaw: number; slope: number }
  /** Where it is to land. */
  to: Spot & Bears & { yaw: number; slope: number }
  /** How high it is lifted on its way, and how much of a stride this is: a shuffle on the spot is hardly any. */
  lift: number
  full: number
  /** How far it is held up over whatever it passes. */
  over: number
  /** The treads it goes over, where there are any, and how far its toe is held up in front of the next one. */
  way: Way | null
  tip: number
  /** How long it has waited over its place for the hips to come down. */
  held: number
  /** How far a boot at rest had to go from under its hip to stand securely. */
  rest: number
  /** At rest it finds nothing near the other one to stand on, and what is done about that: see rest.ts. */
  lacks: boolean
  room: 0 | 1 | 2 | 3
}
/** Where the figure is now, and how it stands there. */
export interface Hips extends Spot {
  yaw: number
  /** In a long robe, which leaves room for short steps only. */
  robe: boolean
}

/** All of the sole is on the ground, as far as anybody has looked. */
export const WHOLE: Bears = { toe: BODY.toe, heel: BODY.heelEdge, dips: Infinity, rears: Infinity, borne: false }
export const boot = (): Boot => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  slope: 0,
  down: true,
  age: 1,
  u: 0,
  secs: 0.2,
  most: 1,
  from: { x: 0, y: 0, z: 0, yaw: 0, slope: 0 },
  to: { x: 0, y: 0, z: 0, yaw: 0, slope: 0, ...WHOLE },
  lift: 0,
  full: 0,
  over: 0,
  way: null,
  tip: 0,
  ...WHOLE,
  held: 0,
  rest: 0,
  lacks: false,
  room: 0,
})

/** Half the length of a sole, and where its middle is ahead of the ankle. */
export const SOLE = 0.16,
  AHEAD = 0.043
/** Higher than this from toe to heel is a step and no slope. */
const STEP = 0.1

/** Finds the ground for a boot at a place: flat on a slope, and whole on a step, for which it may go a little on or back `along`. */
export function land(
  b: Spot & { yaw: number; slope: number },
  at: Spot,
  h: Hips,
  ground: Ground,
  along: [number, number] | null = null,
) {
  const [fx, fz] = turned(0, -1, b.yaw),
    look = (x: number, z: number) => {
      const y = ground(x, z, h.y)
      return y === null ? h.y : y
    },
    feel = (by: number) => {
      const x = at.x + (along?.[0] ?? fx) * by,
        z = at.z + (along?.[1] ?? fz) * by,
        under = (on: number) => look(x + fx * (AHEAD + on), z + fz * (AHEAD + on)),
        toe = under(SOLE),
        heel = under(-SOLE),
        mid = under(0),
        bent = Math.abs(mid - (toe + heel) / 2) > 0.03 || Math.abs(toe - heel) > 2 * SOLE * 1.3
      // A toe may stand out over the edge of a step, or a heel, but not all in front of the ankle or behind it, nor into the next step.
      const firm =
        !bent ||
        (toe < mid + 0.03 &&
          heel < mid + 0.03 &&
          (toe > mid - 0.03 || under(0.07) > mid - 0.03) &&
          (heel > mid - 0.03 || under(-0.06) > mid - 0.03))
      return { x, z, toe, heel, mid, bent, firm, by }
    }
  let f = feel(0)
  // When coming to rest, look along the boot itself for a place where the entire sole can settle.
  if (!f.firm)
    for (const by of [0.04, -0.04, 0.08, -0.08, 0.12, -0.12, 0.16, -0.16, 0.2, -0.2]) {
      const g = feel(by)
      if (!g.firm) continue
      f = g
      break
    }
  b.x = f.x
  b.z = f.z
  if (f.bent || Math.abs(f.toe - f.heel) < 0.004) {
    const high = Math.max(f.toe, f.mid, f.heel)
    b.y = high - f.mid > STEP * 2.6 ? f.mid : high
    b.slope = 0
  } else {
    b.slope = Math.atan2(f.toe - f.heel, 2 * SOLE)
    b.y = f.mid - AHEAD * Math.tan(b.slope)
  }
  return along ? 0 : Math.abs(f.by)
}

const HALF = 15,
  /** Where a sole is looked at, from the heel to the toe. */
  POINTS = Array.from({ length: HALF + 1 }, (_, i) => mix(-BODY.heelEdge, BODY.toe, i / HALF)),
  /** Ground so much higher than under the ankle is a wall, and an ankle gives this much, in radians. */
  WALL = 0.2,
  GIVES = 0.4,
  /** So many of those at the end of a sole do not carry it, on a place that is so much higher. */
  TIP = 4,
  EDGE = 0.07

/**
 * Lays a sole on rough land as a stiff board lies: on the highest places before and behind the ankle. If those are too steep for the ankle
 * it lies level on the higher one. With `shift` it first goes back from a wall that its toe would be in.
 */
export function seat(p: Spot & Bears & { yaw: number; slope: number }, ground: Ground, near: number, shift: boolean) {
  const [fx, fz] = turned(0, -1, p.yaw),
    middle = POINTS.findIndex(far => far > 0),
    look = () => {
      const high = POINTS.map(far => ground(p.x + fx * far, p.z + fz * far, near) ?? -Infinity)
      // Beside a rock there may be nothing right under the ankle. Then the nearest place that there is counts.
      for (let n = 1; high[middle] === -Infinity && n <= middle; n++)
        high[middle] = Math.max(high[middle - n], high[middle + n] ?? -Infinity)
      return high
    }
  let high = look()
  const wall = () => high[middle] + WALL,
    // The edge of a plate that only the end of the sole would touch does not carry it either.
    first = high.findIndex((y, i) => i > middle && y > high[middle] + EDGE),
    last = high.findLastIndex((y, i) => i < middle && y > high[middle] + EDGE),
    fore = first > HALF - TIP ? first : high.findIndex((y, i) => i > middle && y > wall()),
    aft = last < TIP ? last : high.findLastIndex((y, i) => i < middle && y > wall())
  if (shift && fore < 0 !== aft < 0) {
    const by = fore < 0 ? POINTS[aft] + BODY.heelEdge + 0.03 : POINTS[fore] - BODY.toe - 0.03
    p.x += fx * by
    p.z += fz * by
    high = look()
  }
  const top = wall()
  high = high.map(y => (y > top ? -Infinity : y))
  let y = -Infinity,
    lean = 0
  for (let i = 0; i < middle; i++)
    for (let j = middle; j <= HALF; j++) {
      const rise = (high[j] - high[i]) / (POINTS[j] - POINTS[i]),
        at = high[i] - rise * POINTS[i]
      if (Number.isFinite(rise) && at > y) {
        y = at
        lean = rise
      }
    }
  if (Math.abs(lean) > Math.tan(GIVES) || !Number.isFinite(y)) {
    lean = 0
    y = Math.max(...high)
  }
  if (!Number.isFinite(y)) return
  p.y = y
  p.slope = Math.atan(lean)
  const gap = (far: number) => y + lean * far - (ground(p.x + fx * far, p.z + fz * far, near) ?? -Infinity),
    under = high.map((h, i) => y + lean * POINTS[i] - h),
    /** The very edge of what bears the sole, from the last place that does, and how far the sole tips over it. */
    end = (i: number, way: 1 | -1) => {
      if (i === (way > 0 ? HALF : 0)) return [way * POINTS[i], Infinity]
      let on = POINTS[i],
        off = POINTS[i + way]
      for (let n = 0; n < 4; n++) {
        const far = (on + off) / 2
        if (gap(far) < 0.004) on = far
        else off = far
      }
      let room = Infinity
      for (let j = i + way; POINTS[j] !== undefined; j += way)
        room = Math.min(room, Math.atan2(under[j], Math.abs(POINTS[j] - on)))
      return [way * on, room]
    }
  ;[p.toe, p.dips] = end(
    under.findLastIndex(gap => gap < 0.004),
    1,
  )
  ;[p.heel, p.rears] = end(
    under.findIndex(gap => gap < 0.004),
    -1,
  )
  p.borne = true
}
