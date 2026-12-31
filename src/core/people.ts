/** Who lives on a destination, and what a player can do for them. Each is described in the destination's file. */
import { Vector3 } from 'three'
import type { Person } from './character.ts'
import { questKeys, type PersonFile, type PersonSpec } from './destination.ts'
import { carried } from './person.ts'
import { puzzleKey } from './puzzles.ts'
import type { Progress } from './solving.ts'
import type { Offshore } from './terrain/offshore.ts'

type Point = { x: number; z: number }
export const REACH_RING = 7.5
/** How near somebody stands who is spoken to with F, in meters. */
export const TALK = 3.7
/** A gold ring on the water, and the way through it. */
export type Ring = { n: number; x: number; z: number; dx: number; dz: number; lit: boolean }
/** Not asked yet, at it, done and not yet thanked, and thanked. */
export type QuestState = 'offer' | 'helping' | 'ready' | 'done'

/** Personal, like the things to find: no bricks are added to a shared save. */
export class Quest {
  readonly rings: Ring[]
  readonly keys: ReturnType<typeof questKeys>
  /** Whether it is about a puzzle, and how far that has got here. The puzzle is shared; asking and thanking are not. */
  readonly solves: boolean
  private readonly progress: () => Progress | undefined
  private readonly line: string
  private readonly baffled?: string
  private readonly done: string
  private readonly asker: string
  private started = false
  private claimed = false
  private last?: Point
  constructor(
    o: Offshore,
    p: PersonFile,
    found: (key: string) => boolean = () => false,
    puzzle: (key: string) => Progress | undefined = () => undefined,
  ) {
    const { solve, helping, stuck, finished } = p.quest!
    this.done = finished
    this.asker = p.name
    this.keys = questKeys(o.spec, p)
    this.solves = !!solve
    this.progress = () => (solve ? puzzle(puzzleKey(o.spec, solve)) : undefined)
    this.line = helping
    this.baffled = stuck
    this.claimed = found(this.keys.reward)
    this.rings = (p.quest!.rings ?? []).map(([x, z, dx, dz], n) => ({
      n,
      x: o.x + x,
      z: o.z + z,
      dx,
      dz,
      lit: this.claimed || found(this.keys.ring(n)),
    }))
    this.started = found(this.keys.taken) || this.count > 0
  }
  get count() {
    return this.rings.reduce((n, r) => n + Number(r.lit), 0)
  }
  get state(): QuestState {
    const ready = this.solves ? !!this.puzzle?.solved : this.count === this.rings.length
    return this.claimed ? 'done' : !this.started ? 'offer' : ready ? 'ready' : 'helping'
  }
  get puzzle() {
    return this.progress()
  }
  /** Which of their lines fits now. To somebody they have asked nothing yet, whose puzzle is whole already, they give their thanks. */
  get says(): QuestState {
    return this.state === 'offer' && this.puzzle?.solved ? 'ready' : this.state
  }
  /** What to tell somebody when the puzzle has just been solved: those who were asked are sent back for their thanks. */
  get cheer() {
    return this.done + (this.state === 'ready' ? ` · Return to ${this.asker}` : '')
  }
  /**
   * Rings still to do, or what a puzzle still takes, in its own squares: the tiles of a wall, the plates of a floor, the
   * studs of a picture with gaps. Never how many are wrong: colors could then be tried one at a time.
   */
  get left() {
    const p = this.puzzle
    if (!p) return this.rings.length - this.count
    return p.solved ? 0 : p.bare
  }
  /** Whether every stud of the puzzle is covered and it is still not right. */
  get stuck() {
    // A hoist has no studs to cover: its lever has been tried, and it is still down.
    const p = this.puzzle,
      tried = p?.rig ? !!p.rig.play : !this.left
    return this.state === 'helping' && !!this.baffled && !!p && tried
  }
  /** What they say while you are at it. */
  get helping() {
    return this.stuck ? this.baffled! : this.line.replaceAll('{left}', String(this.left))
  }
  accept() {
    if (this.started) return false
    this.started = true
    return true
  }
  collect() {
    if (this.state !== 'ready') return false
    this.claimed = true
    return true
  }
  nearest(p: Point) {
    let best: Ring | undefined,
      d = Infinity
    for (const ring of this.rings) {
      if (ring.lit) continue
      const r = Math.hypot(ring.x - p.x, ring.z - p.z)
      if (r < d) {
        best = ring
        d = r
      }
    }
    return best
  }

  /** Catch a grazing pass between frames. Discard the segment after a pause,
   * a trip to a pier or getting out of a vehicle. The rings work in any order. */
  pass(c: Person, boat: boolean) {
    const p = c.pos
    if (
      this.state !== 'helping' ||
      (!c.swimming && !boat) ||
      c.gliding ||
      c.flying ||
      carried(c) ||
      p.y < -1.55 ||
      p.y > 2.65
    ) {
      this.last = undefined
      return
    }
    const a = (this.last ??= { x: p.x, z: p.z })
    const dx = a.x - p.x,
      dz = a.z - p.z,
      d2 = dx * dx + dz * dz
    a.x = p.x
    a.z = p.z
    for (const ring of this.rings) {
      if (ring.lit) continue
      const x = ring.x - p.x,
        z = ring.z - p.z
      const f = d2 > 0 && d2 < 144 ? Math.max(0, Math.min(1, (x * dx + z * dz) / d2)) : 0
      if (Math.hypot(x - f * dx, z - f * dz) > REACH_RING) continue
      ring.lit = true
      return ring
    }
    return undefined
  }
}

const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** Somebody who walks a round on their island. They step up to greet arrivals,
 * turn to listen and keep the through path clear. */
export class Resident {
  readonly spec: PersonSpec
  readonly land: Offshore
  readonly quest?: Quest
  readonly body: Person = {
    pos: new Vector3(),
    prev: new Vector3(),
    vel: new Vector3(),
    yaw: Math.PI / 2,
    grounded: true,
    swimming: false,
    flying: false,
    gliding: false,
    bank: 0,
    nose: 0,
    normal: new Vector3(0, 1, 0),
    landed: 0,
    seat: null,
    perch: null,
    roost: null,
  }
  private route: Vector3[]
  /** The middle of the round. Arrivals come from the other side of where it starts. */
  private readonly middle = { x: 0, z: 0 }
  private next = 1
  private wait = 0
  private greeting = false
  private wave = 0
  constructor(
    o: Offshore,
    p: PersonFile,
    found?: (key: string) => boolean,
    puzzle?: (key: string) => Progress | undefined,
  ) {
    this.spec = { ...p, quest: p.quest && { ...p.quest, rings: p.quest.rings ?? [] } }
    this.land = o
    if (p.quest) this.quest = new Quest(o, p, found, puzzle)
    this.route = p.walk.map(([x, z]) => {
      x += o.x
      z += o.z
      this.middle.x += x / p.walk.length
      this.middle.z += z / p.walk.length
      return new Vector3(x, o.height(x, z) + 0.021 + (p.lift ?? 0), z)
    })
    this.next = Math.min(1, this.route.length - 1)
    this.body.pos.copy(this.route[0])
    this.body.prev.copy(this.body.pos)
    this.body.yaw = this.rest()
  }
  /** With nothing to do they look out along their pier. */
  private rest() {
    const b = this.body,
      p = this.land.pier
    return p ? Math.atan2(b.pos.x - p.x, b.pos.z - p.z) : b.yaw
  }

  get waving() {
    return Math.sin(Math.min(1, this.wave / 1.8) * Math.PI) ** 0.65
  }
  close(c: Person) {
    return (
      !c.seat &&
      !c.gliding &&
      !c.swimming &&
      !c.flying &&
      !carried(c) &&
      Math.abs(c.pos.y - this.body.pos.y) < 1.6 &&
      range(this.body.pos, c.pos) < TALK
    )
  }

  update(c: Person, dt: number, talking: boolean) {
    const b = this.body,
      d = range(c.pos, b.pos)
    b.prev.copy(b.pos)
    if (d > 54) {
      this.greeting = false
      this.wave = 0
      b.vel.set(0, 0, 0)
      return
    }
    if (!dt) return
    const visitor = !c.seat && !c.flying && !c.gliding && Math.abs(c.pos.y - b.pos.y) < 3.2
    const start = this.route[0],
      outside = (c.pos.x - start.x) * (this.middle.x - start.x) + (c.pos.z - start.z) * (this.middle.z - start.z) < 0
    const coming = visitor && range(c.pos, start) < 14 && outside
    // Always finish the approach inside conversation range.
    const stop = talking || (visitor && d < 3.22)
    if (visitor && d < 10 && !this.greeting) {
      this.wave = 1.8
      this.greeting = true
    }
    if (d > 14) this.greeting = false
    this.wave = talking ? 0 : Math.max(0, this.wave - dt)
    if (coming) this.next = 0
    const target = this.route[this.next],
      remaining = range(target, b.pos)
    if (!stop && !coming) {
      this.wait -= dt
      if (remaining < 0.24 && this.wait <= 0) {
        this.next = (this.next + 1) % this.route.length
        this.wait = this.next === 1 ? 2.7 : 0.75
      }
    }
    const walking = !stop && remaining > 0.18 && (coming || this.wait <= 0)
    const face = stop ? c.pos : walking ? target : coming ? c.pos : null
    const yaw = face ? Math.atan2(b.pos.x - face.x, b.pos.z - face.z) : this.rest()
    const turn = Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw))
    b.yaw += turn * (1 - Math.exp(-dt * 9))
    const speed = walking ? Math.min(coming ? 2.47 : 1.63, remaining * 3) * Math.max(0, Math.cos(turn)) : 0
    const blend = 1 - Math.exp(-dt * 12)
    b.vel.x += (-Math.sin(b.yaw) * speed - b.vel.x) * blend
    b.vel.z += (-Math.cos(b.yaw) * speed - b.vel.z) * blend
    b.pos.addScaledVector(b.vel, dt)
  }
}
