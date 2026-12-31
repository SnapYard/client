import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import type { Act, Actor, Done } from '../act.ts'
import type { BuildWorld, Link } from '../build.ts'
import type { Sim } from '../sim.ts'
import type { Machine, Vehicles } from '../vehicle.ts'

/** What somebody asks for, by its kind. */
export type Of<K extends Act['do'], A = Act> = A extends { do: infer D } ? (K extends D ? A & { do: K } : never) : never

/** What each action is given beside the request itself: the world, who asks, and the questions that most of them put. */
export interface Asked {
  sim: Sim
  who: Actor
  build: BuildWorld
  vehicles: Vehicles
  /** Whether this is somebody, who may stand where a piece goes. */
  people(c: RAPIER_NS.Collider): boolean
  /** Half a piece, by what was sent for it, or null if there is none. */
  link(at: unknown): Link | null
  /** Whether they stand near enough to this to change it. */
  near(p: Vector3): boolean
  reach(l: Link | null): l is Link
  /** The build someone is driving. */
  driven(seat: number): Machine | null
}

/** How far from their figure anyone can build: the reach of the crosshair, with room for lag. */
const REACH = 45
export const NO: Done = { why: 'That can’t be done from here' },
  GONE: Done = { why: 'Somebody else has changed that' },
  OK: Done = { why: '' }
export const nums = (a: unknown, n: number, most: number) =>
  Array.isArray(a) && a.length === n && Array.from(a).every(v => typeof v === 'number' && Math.abs(v) <= most)
export const unit = (q: [number, number, number, number]) => Math.abs(Math.hypot(...q) - 1) < 0.01
export const digit = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) < 10

export function askedBy(sim: Sim, who: Actor): Asked {
  const { build, vehicles } = sim
  return { sim, who, build, vehicles, people: c => sim.isPerson(c), link, near, reach, driven }

  function link(at: unknown): Link | null {
    return Array.isArray(at) && Number.isInteger(at[1]) ? (build.parts.get(at[0])?.links[at[1]] ?? null) : null
  }
  function near(p: Vector3) {
    return who.here || p.distanceTo(who.pos) < REACH
  }
  function reach(l: Link | null): l is Link {
    return !!l && near(build.worldPose(l).pos)
  }
  function driven(seat: number) {
    return who.seat && who.seat.id === seat ? vehicles.machineOf(who.seat) : null
  }
}
