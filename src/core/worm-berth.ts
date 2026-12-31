/** Worms out in the open sand with nobody to steer them: they lie up at a landing and wait, and later go home. */
import type { Terrain } from './terrain.ts'
import { HALF } from './terrain/grid.ts'
import type { Landing } from './terrain/offshore.ts'
import { CRUISE } from './worm-body.ts'
import type { Worm, WormEvent } from './worms.ts'

export interface Berth {
  landing: Landing
  /** The way it will lie: 0 with its head to the north, half a turn with its head to the south. */
  yaw: number
  /** It has reached the start of its run along the lane. */
  lined: boolean
  /** It has come up in the lane. */
  up: boolean
}
/** Meters before the mark where its run along the lane begins, and where it comes up. */
const RUN = 200,
  RISE = 80,
  /** How far ahead it looks along the lane. */
  LOOK = 25,
  /** How gently it stops, in meters a second each second. */
  EASE = 2.4,
  /** Seconds that it waits with no player near. */
  PATIENCE = 60

/** Meters to the island's square, 0 inside it. */
const outside = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - HALF), Math.max(0, Math.abs(z) - HALF))

/** The nearest landing that no other worm has, if it is nearer than the island. */
function choose(w: Worm, t: Terrain, others: readonly Worm[]): Berth | null {
  const { x, z } = w.head
  let best = outside(x, z),
    landing: Landing | null = null
  for (const l of t.landings) {
    const d = Math.hypot(l.mark.x - x, l.mark.z - z)
    if (d >= best || others.some(o => o !== w && o.berth?.landing === l)) continue
    best = d
    landing = l
  }
  if (!landing) return null
  // It can lie either way: whichever run is nearer, but out in the open sand if it can be.
  const { mark } = landing,
    cost = (yaw: number) => {
      const start = mark.z + Math.cos(yaw) * RUN,
        open = outside(mark.x, start) > 0 && Math.abs(start) < t.far - 30
      return Math.hypot(mark.x - x, start - z) + (open ? 0 : 1e4)
    }
  return { landing, yaw: cost(0) <= cost(Math.PI) ? 0 : Math.PI, lined: false, up: false }
}

/**
 * One step of a worm that nobody steers, out in the open sand. It dives, makes for the nearest landing underground,
 * comes up in the lane and lies with its head at the mark until somebody takes the ropes. Undefined when it is not for
 * this to say: then it goes its usual way, which from out there is home.
 */
export function lieUp(w: Worm, t: Terrain, dt: number, others: readonly Worm[]): WormEvent | null | undefined {
  const h = w.head,
    away = outside(h.x, h.z) > 0
  w.alone = w.watched ? 0 : w.alone + dt
  if (!away) w.homing = false
  if (w.roped) {
    w.berth = null
    w.homing = false
    return undefined
  }
  if (!w.berth) {
    if (w.rider !== null || w.homing || !away) return undefined
    w.berth = choose(w, t, others)
  }
  const b = w.berth
  // Another that is being ridden in needs the lane.
  if (!b || w.alone >= PATIENCE || (w.rider === null && w.shy(others, 30))) {
    w.berth = null
    w.homing = away
    return undefined
  }
  const { mark } = b.landing,
    dz = -Math.cos(b.yaw)
  const left = (mark.z - h.z) * dz
  let event: WormEvent | null = null
  if (!b.up && w.out >= 0) {
    w.out = -1
    event = 'dive'
  }
  if (!b.up && b.lined && left < RISE) {
    const off = Math.sin(w.yaw - b.yaw)
    if (Math.abs(h.x - mark.x) < 1 && Math.abs(off) < 0.08 && Math.cos(w.yaw - b.yaw) > 0) {
      b.up = true
      w.out = 0
      event = 'breach'
    } else b.lined = false // missed it: round again
  }
  if (b.up) {
    if (left < 0.05) {
      w.speed = 0
      return event
    }
    w.hurry(dt, CRUISE)
    w.speed = Math.min(w.speed, Math.sqrt(2 * EASE * left))
  } else w.hurry(dt, CRUISE)
  let z = h.z + dz * LOOK
  if (!b.lined) {
    z = mark.z - dz * RUN
    if (Math.hypot(mark.x - h.x, z - h.z) < 20) b.lined = true
  }
  const want = Math.atan2(h.x - mark.x, h.z - z),
    turn = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw)),
    most = (b.up ? 0.5 : 0.95) * dt
  w.yaw += Math.max(-most, Math.min(most, turn))
  w.travel(dt)
  return event
}
