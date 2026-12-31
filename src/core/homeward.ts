import type { Collider } from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Actor } from './act.ts'
import { type Character, TALL, type MoveInput } from './character.ts'
import type { Other } from './other.ts'
import { GARAGE_CENTERS } from './pit.ts'
import type { Sim } from './sim.ts'
import type { Terrain } from './terrain.ts'
import { STUD } from './units.ts'
import type { Machine } from './vehicle.ts'
import { waterHeight } from './water.ts'

/** Where a new player first stands, and which way they look: at the garage and the starting car, whichever the world has. */
export function startOf(terrain: Terrain) {
  const pit = terrain.island.vehicles.pit,
    x = pit ? -5 : 4.4,
    z = pit ? -3.8 : 7.4,
    lookout = terrain.island.landmarks?.some(s => s.kind === 'hoopLookout')
  return {
    at: new Vector3(x, terrain.heightAt(x, z) + 0.05, z),
    // Both the starter car and the garage are in sight. Walking straight ahead reaches an empty bay.
    yaw: pit ? Math.atan2(x - GARAGE_CENTERS[pit].at(-1)! * STUD, z - 8.4) + (lookout ? 0.1 : 0) : 0.62,
    pitch: lookout ? 0.055 : pit ? -0.09 : -0.2,
  }
}

/** Seconds: how long it takes to go up, until we are put at the start, and to come down there and be free again. */
export const UP = 0.42,
  PUT = 0.5,
  DOWN = 0.48
/** How long the last of the pieces take to go out after somebody has come down. */
const AFTER = 0.4
/** Somebody whose computer has not said by then that they are there is shown wherever they are. */
const LATE = 4
/** Meters from the start that a place may be found for whoever comes when it is taken, and how near two who come at once may land. */
const ROUND = 12,
  APART = 1
/** Meters a second, along and up or down: a machine that is slower stands still. A boat at rest bobs up and down. */
const SLOW = 1,
  BOB = 1.5
/** Meters below its lowest piece that a machine with lift has something under it, when it has landed. */
const LANDED = 1.6,
  /** And above it, where the look down begins: skids at rest lie a hair below the ground, and from there nothing is under them. */
  OVER = 0.3
const REST: MoveInput = { x: 0, y: 0, z: 0, jump: false, run: false }
const _down = { x: 0, y: -1, z: 0 }

/** Somebody on their way back to the start. */
export interface Trip {
  readonly to: Vector3
  /** By the clock of `Homeward`: when they left, and when they came down. */
  readonly left: number
  came: number | null
}

/** Players who go back to the start of an open world, each alone. The host says who goes and where to. Each figure is put there by its own computer. */
export class Homeward {
  readonly trips = new Map<number, Trip>()
  now = 0
  private readonly sim: Sim

  constructor(sim: Sim) {
    this.sim = sim
    sim.build.listeners.push(e => {
      if (e.type === 'home') this.begin(e.by ?? 0, e.pos)
    })
  }
  /** Whether this world has it: one for building, with nothing to win. */
  get here() {
    const { match, battle, football, engineering } = this.sim
    return !(match || battle || football || engineering)
  }
  /** Our own number. While the host does what somebody asks, `build.actor` is theirs. */
  private get me() {
    return this.sim.mirror ? this.sim.build.actor : 0
  }
  private person(id: number): Character | Other | undefined {
    return id === this.me ? this.sim.character : this.sim.others.get(id)
  }

  /** Why somebody cannot go now, or an empty string. */
  refuses({ id, seat }: Pick<Actor, 'id' | 'seat'>): string {
    const c = this.person(id)
    if (!this.here || !c) return 'That can’t be done from here'
    if (this.trips.has(id)) return 'You are on your way'
    if (c.perch) return 'Get off the worm first'
    if (c.roost) return 'Get off the eagle first'
    if (c.gliding) return 'Land first'
    const m = seat && this.sim.vehicles.machineOf(seat)
    return m ? this.still(m) : ''
  }
  /** What a machine has still to do before anybody gets out of it here. */
  private still(m: Machine) {
    for (const g of m.groups) if (g.fixed) return ''
    const v = m.frameLink.group.body.linvel()
    if (Math.hypot(v.x, v.z) > SLOW) return m.aloft && !this.landed(m) ? 'Land first' : 'Stop first'
    return Math.abs(v.y) > BOB || (m.aloft && !this.landed(m)) ? 'Land first' : ''
  }
  /** Whether a machine with lift has come down: it sinks no more, and has something right under it. On skids no wheel tells. */
  down(m: Machine) {
    return Math.abs(m.frameLink.group.body.linvel().y) <= BOB && this.landed(m)
  }
  /** Whether a machine with lift has ground, water or something built right under it. */
  private landed(m: Machine) {
    const { build, terrain } = this.sim,
      low = new Vector3(0, Infinity, 0)
    for (const p of m.parts) {
      const { pos } = build.worldPose(p.links[0])
      if (pos.y < low.y) low.copy(pos)
    }
    if (low.y - waterHeight(low.x, low.z, this.sim.time, terrain.roofs) < LANDED) return true
    low.y += OVER
    const own = new Set<number>()
    for (const p of m.parts) for (const l of p.links) for (const k of l.colliders) own.add(k.handle)
    return !!build.physics.castRay(
      new build.rapier.Ray(low, _down),
      LANDED + OVER,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      k => !own.has(k.handle) && !this.sim.isPerson(k),
    )
  }
  /** Where somebody can stand at the start: on its very spot, or as near as there is room. Null if there is none. */
  room(id: number) {
    const { build, terrain } = this.sim,
      { at: start } = startOf(terrain),
      own = this.person(id)?.collider.handle,
      body = new build.rapier.Capsule(TALL.half, TALL.radius + 0.05),
      upright = { x: 0, y: 0, z: 0, w: 1 },
      others = (k: Collider) => k.handle !== own
    terrain.ensure(start.x, start.z, ROUND + 3)
    for (let i = 0; i < 90; i++) {
      const r = i && 1 + (i / 90) * (ROUND - 1),
        x = start.x + Math.cos(i * 2.4) * r,
        z = start.z + Math.sin(i * 2.4) * r,
        at = new Vector3(x, terrain.heightAt(x, z) + 0.05, z)
      if (at.y < 0.3 || Math.abs(at.y - start.y) > 1.5) continue
      if ([...this.trips].some(([other, t]) => other !== id && t.to.distanceTo(at) < APART)) continue
      const middle = { x, y: at.y + TALL.half + TALL.radius + 0.05, z }
      if (
        !build.physics.intersectionWithShape(middle, upright, body, undefined, undefined, undefined, undefined, others)
      )
        return at
    }
    return null
  }

  /** Somebody goes. What a host says is taken only where it makes sense: here, and near the start. */
  private begin(id: number, to: Vector3) {
    if (!this.here || this.trips.has(id) || !this.person(id)) return
    // Written so that it holds for what is no number, too.
    if (!(to.distanceTo(startOf(this.sim.terrain).at) < ROUND + 3)) return
    this.trips.set(id, { to: to.clone(), left: this.now, came: null })
  }
  /** Whether somebody is out of everything's reach, on their way or coming down. */
  away(id: number) {
    const t = this.trips.get(id)
    return !!t && (t.came === null || this.now - t.came < DOWN)
  }
  /**
   * Moves everybody on their way, and gives what our own figure is to do in this step: what is asked of it, to stand still, or
   * nothing at all where only the air or the water has hold of it.
   */
  step(dt: number, input: MoveInput): MoveInput | null {
    if (!this.trips.size) return input
    this.now += dt
    for (const [id, t] of this.trips) {
      const c = this.person(id),
        since = this.now - t.left
      if (!c) this.trips.delete(id)
      else if (t.came !== null) {
        if (this.now - t.came >= DOWN + AFTER) this.trips.delete(id)
      } else if (id === this.me) {
        if (since >= PUT) this.land(t)
      } else if (since >= PUT && (since > LATE || c.pos.distanceTo(t.to) < 2)) t.came = this.now
    }
    if (!this.away(this.me)) return input
    const c = this.sim.character
    this.rise()
    if (c.grounded || this.trips.get(this.me)!.came !== null) return REST
    c.prev.copy(c.pos)
    c.vel.set(0, 0, 0)
    c.landed = 0
    return null
  }
  /** Out of the seat, if we are in one. The machine stays where it is. */
  private rise() {
    const c = this.sim.character
    if (!c.seat) return
    const m = this.sim.vehicles.machineOf(c.seat)
    if (m) this.sim.vehicles.vacate(m)
    c.stand()
  }
  private land(t: Trip) {
    const { character, terrain } = this.sim
    this.rise()
    terrain.ensure(t.to.x, t.to.z, 15)
    character.teleport(t.to)
    character.yaw = startOf(terrain).yaw
    t.came = this.now
  }
}
