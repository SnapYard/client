import { Vector3 } from 'three'
import type { Person } from './character.ts'
import type { Terrain } from './terrain.ts'

/** A timed run through gates in order, on the back of something. */
export interface CourseSpec {
  name: string
  ride: 'eagle' | 'worm'
  /** The middle of each ring: x, height above the sea, z. Worms go along the ground, so their arches stand on it whatever the height says. The first starts the clock and the last stops it. */
  gates: [number, number, number][]
  /** Where the board with the best times stands: x, z, and quarter turns. */
  board: { x: number; z: number; turn?: number }
}
/** Meters from the middle of a ring to its inside edge, and from the middle of an arch to its posts. */
export const RING = 13
/** Seconds after which nobody is still trying. */
const LONGEST = 600
export interface Gate {
  at: Vector3
  /** The way through, level. */ way: Vector3
  yaw: number
}
export interface Course {
  spec: CourseSpec
  gates: Gate[]
}
export type CourseNews = {
  type: 'start' | 'gate' | 'finish' | 'lost'
  course: Course
  /** Seconds on the clock. */ time: number
  n: number
}

/** Where every gate is, each square to the line between its neighbors. */
export function layCourse(spec: CourseSpec, terrain: Terrain): Course {
  const at = spec.gates.map(([x, y, z]) => new Vector3(x, spec.ride === 'worm' ? terrain.heightAt(x, z) : y, z))
  return {
    spec,
    gates: at.map((p, i) => {
      const way = new Vector3(),
        a = at[i - 1],
        b = at[i + 1]
      for (const [from, to] of [
        [a, p],
        [p, b],
      ])
        if (from && to) way.add(new Vector3().subVectors(to, from).setY(0).normalize())
      // Straight back the way it came: the two cancel out, so it faces the way in.
      if (a && way.lengthSq() < 1e-6) way.subVectors(p, a).setY(0)
      way.normalize()
      return { at: p, way, yaw: Math.atan2(-way.x, -way.z) }
    }),
  }
}
/** What this person is riding, if they have the reins. */
export const mountOf = (c: Person): CourseSpec['ride'] | null =>
  c.roost?.riding ? 'eagle' : c.perch?.riding ? 'worm' : null

/** Times one person around the courses of an island. Each player's own computer times them, so lag never costs anyone. */
export class Courses {
  readonly list: Course[]
  /** The run under way, the gate to go through next and the seconds so far. */
  run: { course: Course; next: number; time: number } | null = null
  readonly news: CourseNews[] = []
  private readonly was = new Vector3()
  private fresh = false
  readonly ground: (x: number, z: number) => number
  constructor(terrain: Terrain) {
    this.ground = (x, z) => terrain.heightAt(x, z)
    this.list = (terrain.island.courses ?? []).map(c => layCourse(c, terrain))
  }

  /** How far through the step they crossed a gate, or null. `back` allows either direction. */
  private crossed(g: Gate, ride: CourseSpec['ride'], pos: Vector3, back: boolean) {
    const a = _a.subVectors(this.was, g.at),
      b = _b.subVectors(pos, g.at),
      from = a.dot(g.way),
      to = b.dot(g.way)
    if (!((from <= 0 && to > 0) || (back && from >= 0 && to < 0))) return null
    const k = from / (from - to)
    a.lerp(b, k)
    if (ride === 'worm') a.y = 0
    return a.length() < RING - 0.5 ? k : null
  }
  step(dt: number, who: Person) {
    const ride = mountOf(who),
      { pos } = who
    if (!ride || !this.fresh) {
      if (this.run && !ride) this.stop()
      this.was.copy(pos)
      this.fresh = !!ride
      return
    }
    for (const course of this.list)
      if (course.spec.ride === ride) {
        const k = this.crossed(course.gates[0], ride, pos, false)
        if (k !== null) {
          this.run = { course, next: 1, time: dt * (1 - k) }
          this.news.push({ type: 'start', course, time: 0, n: 0 })
          this.was.copy(pos)
          return
        }
      }
    const r = this.run
    if (r) {
      const k = this.crossed(r.course.gates[r.next], ride, pos, true),
        last = r.next === r.course.gates.length - 1
      r.time += k !== null && last ? dt * k : dt
      if (k !== null) {
        this.news.push({ type: last ? 'finish' : 'gate', course: r.course, time: r.time, n: r.next })
        if (last) this.run = null
        else r.next++
      } else if (r.time > LONGEST) this.stop()
    }
    this.was.copy(pos)
  }
  private stop() {
    const r = this.run!
    this.news.push({ type: 'lost', course: r.course, time: r.time, n: r.next })
    this.run = null
  }
}
const _a = new Vector3(),
  _b = new Vector3()

export interface Score {
  name: string
  time: number
  /** When, in milliseconds. */ at: number
}
export const PLACES = 8
/** Puts a time on a board. Which place it took, from 0, or -1 if it did not make it. */
export function enter(board: Score[], s: Score): { board: Score[]; place: number } {
  const next = [...board, s].sort((a, b) => a.time - b.time || a.at - b.at).slice(0, PLACES)
  return { board: next, place: next.indexOf(s) }
}
export const isScore = (v: unknown): v is Score => {
  const s = v as Score
  return (
    !!s &&
    typeof s.name === 'string' &&
    s.name.length <= 40 &&
    Number.isFinite(s.time) &&
    s.time > 0 &&
    Number.isFinite(s.at)
  )
}
/** 0:48.32 */
export const clock = (t: number) => {
  const c = Math.floor(t * 100 + 1e-6)
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`
}
