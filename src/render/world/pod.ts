import { hash } from '../../core/noise.ts'

/** A boat under way, as far as dolphins care: where it is, where it is going, how fast, and how hard it is turning. */
export type Boat = { x: number; z: number; heading: number; speed: number; turn: number }
/** One dolphin in the air or breaking the surface. `y` is its height over the water where it is, and `f` runs
 * from about -1.2 as it comes up to 1.2 as it goes under. `side` is which flank of its course it leans to. */
export type Leap = {
  x: number
  z: number
  y: number
  f: number
  yaw: number
  side: number
  speed: number
  small: boolean
}

/** Seconds a leap lasts from coming up to going under, and that a dolphin then stays down. */
const LEAP = 2.4,
  DOWN = 1.9
/** The slowest and the fastest a pod swims, in meters a second. A fast boat leaves it behind. */
const SLOW = 5,
  FAST = 13
/** How near a boat a dolphin may come up, in meters. */
const CLEAR = 5
/** How far along its course a pod's way is looked over for land before it sets out, in parts. */
const LOOK = 6

type Visit = {
  born: number
  x: number
  z: number
  yaw: number
  speed: number
  side: number
  count: number
  leaps: number
  until: number
  /** Which leap each dolphin was last seen at, and whether it makes that one. */
  seen: number[]
  makes: boolean[]
}

/**
 * Dolphins as a pod of their own. Now and then, while a boat is under way over deep water, a pod comes up near
 * it and swims a straight course that it chose then: whatever the boat does afterwards, turn, stop or be thrown
 * about, the dolphins go on their own way, leap a few times and are gone. They used to be drawn at a place worked
 * out from the boat every frame, so they were there the whole crossing and shook whenever the boat did.
 */
export class Pod {
  private visit: Visit | null = null
  private visits = 0
  /** Seconds of sailing still to pass before a pod may show itself. */
  private wait: number
  private readonly seed: number
  constructor(seed = Math.random()) {
    this.seed = Math.floor(seed * 65536)
    this.wait = 12 + 33 * hash(this.seed, 1)
  }
  /** Whether a pod is about. */
  get out() {
    return this.visit !== null
  }
  /**
   * Lets `dt` seconds pass up to `t`. `boat` is a boat under way far from a pier, if there is one, and `deep`
   * says whether there is water enough for a dolphin at a place.
   */
  step(t: number, dt: number, boat: Boat | null, deep: (x: number, z: number) => boolean) {
    const v = this.visit
    if (v) {
      if (t < v.born || t > v.until) this.visit = null
      else
        for (let i = 0; i < v.count; i++) {
          const k = this.leap(v, i, t)
          if (k === v.seen[i]) continue
          v.seen[i] = k
          const p = this.place(v, i, t + LEAP / 2)
          // Not up through the hull of a boat that has steered into their way.
          v.makes[i] = !boat || Math.hypot(p.x - boat.x, p.z - boat.z) > CLEAR
        }
      return
    }
    if (!boat || Math.abs(boat.turn) > 0.5) return
    this.wait -= dt
    if (this.wait > 0) return
    const n = this.visits + 1,
      r = (k: number) => hash(n, k, this.seed)
    const side = r(1) < 0.5 ? -1 : 1,
      count = r(2) < 0.2 ? 1 : r(2) < 0.62 ? 2 : 3,
      leaps = r(3) < 0.7 ? 2 : 3,
      speed = Math.min(FAST, Math.max(SLOW, boat.speed * (0.84 + 0.12 * r(4))))
    const life = 0.4 + (count - 1) * 0.8 + leaps * (LEAP + DOWN) - DOWN
    // Ahead of a boat that will overhaul them, so that it draws level about half way through.
    const ahead = Math.min(45, Math.max(2, 8 + (boat.speed - speed) * life * 0.45)),
      flank = side * (6.5 + 3.5 * r(5)),
      // A little away from the boat's own course: they never cross its bow.
      yaw = boat.heading - side * (0.04 + 0.1 * r(6))
    const x = boat.x + Math.cos(boat.heading) * flank - Math.sin(boat.heading) * ahead,
      z = boat.z - Math.sin(boat.heading) * flank - Math.cos(boat.heading) * ahead
    for (let k = 0; k <= LOOK; k++) {
      const d = (speed * life * k) / LOOK - 8
      // Shallows on their way: not here. Look again in a moment, further along.
      if (!deep(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d)) {
        this.wait = 2
        return
      }
    }
    this.visits = n
    this.wait = 45 + 55 * r(7)
    this.visit = {
      born: t,
      x,
      z,
      yaw,
      speed,
      side,
      count,
      leaps,
      until: t + life,
      seen: Array<number>(count).fill(-1),
      makes: Array<boolean>(count).fill(false),
    }
  }
  /** Dolphin `i` at `t`, or null while it is under water or there is no such dolphin. */
  at(i: number, t: number): Leap | null {
    const v = this.visit
    if (!v || i >= v.count) return null
    const since = t - v.born - 0.4 - i * 0.8,
      k = this.leap(v, i, t),
      within = since - k * (LEAP + DOWN)
    if (k < 0 || k >= v.leaps || within > LEAP || !v.makes[i] || v.seen[i] !== k) return null
    const f = (within / LEAP - 0.48) * 2.52,
      y = (1.93 + 0.12 * i) * (1 - f * f) - 0.7
    if (y < -1.61) return null
    const { x, z } = this.place(v, i, t)
    return { x, z, y, f, yaw: v.yaw, side: i === 1 ? -v.side : v.side, speed: v.speed, small: i === 2 }
  }
  private leap(v: Visit, i: number, t: number) {
    return Math.floor((t - v.born - 0.4 - i * 0.8) / (LEAP + DOWN))
  }
  /** Where dolphin `i` is along the pod's course at `t`: the leader first, the others behind and further out. */
  private place(v: Visit, i: number, t: number) {
    const along = v.speed * (t - v.born) - i * 3.4,
      out = v.side * i * 1.9
    return {
      x: v.x + Math.cos(v.yaw) * out - Math.sin(v.yaw) * along,
      z: v.z - Math.sin(v.yaw) * out - Math.cos(v.yaw) * along,
    }
  }
}
