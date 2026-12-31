import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Box3, Quaternion, Vector3 } from 'three'
import type { Act, Actor, Done } from './act.ts'
import { boatKit, foundBoat, waterline, type Boat } from './boatyard.ts'
import { BuildWorld, type Part } from './build.ts'
import { destroy } from './build/parts.ts'
import { put } from './build/stamps.ts'
import { overlaps } from './build/shapes.ts'
import { boundsOf, def } from './catalog.ts'
import { findKey, type BerthSpec, type FindSpec } from './destination.ts'
import { Plan } from './kit.ts'
import { puzzleKey } from './puzzles.ts'
import { alignKit } from './showroom.ts'
import type { Sim } from './sim.ts'
import type { Offshore } from './terrain/offshore.ts'
import { tow } from './towing.ts'
import { STEP } from './units.ts'
import { float } from './water.ts'

/** How near somebody has to be, in meters, for a ship to be put in its berth: past where its dock comes into view. */
const NEAR = 160,
  /** How far from the gangway they can take it from, and how far up or down: as they see it, and with room for lag. */
  REACH = [3.44, 4.6],
  STEPS = [1.92, 2.6],
  /** Or how far from the ship itself, from the nearest of its pieces: whoever stands at it is plainly there for it. */
  BESIDE = [5, 6.2],
  /** A ship is not put back before the eyes of anybody this near until its berth has been empty for some seconds. */
  WATCHED = 45,
  EMPTY = 12,
  /** Meters of clear water that a ship is laid with on every side of it. */
  ROOM = 0.6,
  /** Meters over its floor that a build is stood: it settles by as much when it is taken. */
  CLEAR = 0.01,
  /** The pieces and bodies of ships in a berth are numbered from here, so that they are never taken for the world's own. */
  FIRST = 1e9
const _pose = { pos: new Vector3(), quat: new Quaternion() }
const BOW: Record<BerthSpec['bow'], number> = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 }

export interface Berth {
  /** What its find is remembered by. */
  key: string
  boat: Boat
  find: FindSpec
  land: Offshore
  /** Where somebody stands to take it, in the world. */
  gangway: { x: number; y: number; z: number }
  /** The key of the puzzle that has to be solved first, if any. */
  after?: string
  /** The middle of the ship, in the world. */
  x: number
  z: number
  /** What lies there now. */
  ship: Part[] | null
  /** A box around each of its pieces where it was laid, and one round them all. */
  boxes: Box3[]
  around: Box3
  /** Seconds that it has been empty for with somebody waiting for a ship. */
  empty: number
}

/** The bow of a ship in a berth, as a turn of its plan, and the place of its jack: afloat, or with all of it just over its floor. */
function lay(b: Berth, s: Sim) {
  const kit = boatKit(s, b.boat)!,
    { bow, floor } = b.find.berth!,
    plan = new Plan(kit, alignKit(kit, BOW[bow])),
    { min, max } = plan,
    y = floor === undefined ? waterline(plan) : floor + CLEAR - plan.drop
  return { plan, base: new Vector3(b.x - (min.x + max.x) / 2, y, b.z - (min.z + max.z) / 2) }
}
/** Whether what waits here stands on a floor: it does not float, and no boat is in its way. */
const stands = (b: Berth) => b.find.berth!.floor !== undefined

/**
 * Ships that lie in a dock until somebody takes them. Each floats there by the same rules as every other build, made of
 * the same pieces, but in a list of its own: so nobody can drive it, build on it or break it, and it is as solid as a rock.
 * Taken, its place is given to the real thing, at the very same pose. A ship is there for as long as anybody who is here has
 * still to take it, and the host of a world says so to everybody.
 */
export class Berths {
  readonly list: Berth[]
  /** What lies in the berths. Its pieces are drawn with the world's own. */
  readonly build: BuildWorld
  private readonly sim: Sim
  /** Told of a ship that comes to its berth while somebody is there to see it. The renderer builds it up before their eyes. */
  arrived?: (ship: readonly Part[]) => void
  /** What each player has still to take, by their number here. */
  private readonly wants = new Map<number, Set<string>>()
  private steps = 0

  constructor(sim: Sim) {
    this.sim = sim
    this.build = new BuildWorld(sim.build.rapier, sim.physics, null)
    this.build.nextId = this.build.nextGroup = FIRST
    this.list = sim.terrain.offshore.flatMap(o =>
      (o.spec.finds ?? []).flatMap(find => {
        const { berth } = find
        if (!berth) return []
        return {
          key: findKey(o.spec, find),
          boat: foundBoat(o.spec.id, find.id),
          find,
          land: o,
          gangway: o.spot(find),
          after: berth.after && puzzleKey(o.spec, berth.after),
          x: o.x + berth.at[0],
          z: o.z + berth.at[1],
          ship: null,
          boxes: [],
          around: new Box3(),
          empty: Infinity,
        }
      }),
    )
  }
  /** Whether pieces that were just put down are a ship that was taken out of its berth: it was there already, for the eye. */
  handedOver(parts: readonly Part[]) {
    if (!this.list.length || !parts.length) return false
    let x = 0,
      z = 0
    for (const p of parts) {
      const { pos } = this.sim.build.worldPose(p.links[0])
      x += pos.x / parts.length
      z += pos.z / parts.length
    }
    return this.list.some(b => Math.hypot(b.x - x, b.z - z) < 3)
  }
  of(key: string) {
    return this.list.find(b => b.key === key)
  }
  /** Whether nothing keeps a ship from being taken but that nobody has. */
  open(b: Berth) {
    return !b.after || this.sim.terrain.solved.has(b.after)
  }
  /**
   * Whether somebody is where a ship can be taken from: at its gangway, or `beside` the ship itself, within a few meters of
   * any of its pieces. With `lag` there is more room, for whoever decides it for somebody on another computer.
   */
  reached(b: Berth, p: Vector3, lag = false, beside = true) {
    const n = lag ? 1 : 0,
      { x, y, z } = b.gangway
    if (Math.hypot(p.x - x, p.z - z) <= REACH[n] && Math.abs(p.y - y) <= STEPS[n]) return true
    // A ship that is still shut in is offered to nobody, so only its mark knows of it. One box rules out nearly everybody else.
    if (!beside || !b.ship || !this.open(b) || b.around.distanceToPoint(p) > BESIDE[n]) return false
    return b.boxes.some(box => box.distanceToPoint(p) <= BESIDE[n])
  }
  /**
   * Whether a find's ship lies in its berth and somebody is where it can be taken from: at its gangway, or also `beside`
   * the ship. Nothing for a find without a berth.
   */
  offered(key: string, p: Vector3, beside: boolean) {
    const b = this.of(key)
    return b && this.sim.terrain.berthed.has(key) && this.reached(b, p, false, beside)
  }
  /** What a player asks: a ship that they have still to take, or the ship itself. */
  ask(who: Actor, a: Extract<Act, { do: 'take' | 'want' }>): Done {
    const b = this.of(a.find)
    if (!b || (who.seat && a.do === 'take')) return { why: 'That can’t be done from here' }
    if (a.do === 'take') return this.take(who, b)
    this.want(who.id, b.key, a.on === true)
    return { why: '' }
  }
  /** Says whether a player has still to take one. */
  want(who: number, key: string, on: boolean) {
    const mine = this.wants.get(who) ?? new Set()
    if (on) mine.add(key)
    else mine.delete(key)
    this.wants.set(who, mine)
  }

  step() {
    if (!this.list.length) return
    const { sim } = this
    if (this.steps++ % 30 === 0) {
      if (!sim.mirror) this.fill(30 * STEP)
      for (const b of this.list) {
        const here = sim.terrain.berthed.has(b.key) && this.within(b, NEAR)
        if (here && !b.ship) {
          // It may have been promised while everybody was far away, and something may have come to lie there since.
          if (this.taken(b)) {
            b.empty = 0
            if (!sim.mirror) sim.terrain.moor(b.key, false)
            continue
          }
          this.moor(b)
          if (this.steps > 240 && this.within(b, WATCHED)) this.arrived?.(b.ship ?? [])
        } else if (!here && b.ship) this.cast(b)
      }
    }
    for (const g of this.build.groups) {
      g.body.resetForces(false)
      g.body.resetTorques(false)
      float(g, sim.time, STEP, sim.terrain.roofs)
    }
  }
  private within(b: Berth, meters: number) {
    const near = (p: { x: number; z: number }) => Math.hypot(p.x - b.x, p.z - b.z) < meters
    return near(this.sim.character.pos) || [...this.sim.others.values()].some(o => near(o.pos))
  }
  /** Decides which berths have a ship in them. */
  private fill(dt: number) {
    const { sim } = this,
      { terrain } = sim
    for (const id of this.wants.keys()) if (id && !sim.others.has(id)) this.wants.delete(id)
    for (const b of this.list) {
      const wanted = [...this.wants.values()].some(w => w.has(b.key))
      if (terrain.berthed.has(b.key)) {
        if (!wanted) terrain.moor(b.key, false)
        continue
      }
      if (!wanted) continue
      if (this.taken(b)) b.empty = 0
      else if ((b.empty += dt) > EMPTY || !this.within(b, WATCHED)) terrain.moor(b.key, true)
    }
  }
  /** Whether anything is where a ship would lie: a build, somebody in the water, or whatever floats there, in part or whole. */
  private taken(b: Berth) {
    const { build } = this.sim,
      { plan, base } = lay(b, this.sim)
    if (this.bathing(plan, base) || this.afloat(plan, base)) return true
    if (!stands(b)) return build.blocked(plan, base)
    // Her jack would be in the floor, and she never stands on it there: only the rest of her has to be clear.
    return plan.parts.some(
      p => !def(p.def).jack && overlaps(build, def(p.def), { pos: p.pos.clone().add(base), quat: p.quat }),
    )
  }
  /**
   * Whether a loose build is over any of the water a ship needs. It goes by where the pieces are, and not by what physics
   * would touch: that knows nothing of a boat until a step after it is put down, nor of one that lies between two hulls.
   */
  private afloat({ min, max }: Plan, base: Vector3) {
    const { build } = this.sim
    for (const g of build.groups) {
      if (g.fixed) continue
      const t = g.body.translation()
      if (Math.hypot(t.x - base.x, t.z - base.z) > 60) continue
      for (const l of g.links) {
        const { pos, quat } = build.worldPose(l, _pose),
          box = boundsOf(l.part.def, quat)
        if (
          pos.x + box.max.x > base.x + min.x - ROOM &&
          pos.x + box.min.x < base.x + max.x + ROOM &&
          pos.z + box.max.z > base.z + min.z - ROOM &&
          pos.z + box.min.z < base.z + max.z + ROOM &&
          pos.y + box.min.y < base.y + max.y
        )
          return true
      }
    }
    return false
  }
  /** Whether anybody is in the water where a ship would lie. */
  private bathing({ min, max }: Plan, base: Vector3) {
    return [this.sim.character, ...this.sim.others.values()].some(({ pos: p }) => {
      const x = p.x - base.x,
        z = p.z - base.z
      return x > min.x - 1 && x < max.x + 1 && z > min.z - 1 && z < max.z + 1
    })
  }
  /** Puts a ship in its berth, as the boatyard would launch it. It rides the waves there, and goes nowhere. */
  private moor(b: Berth) {
    const { build } = this,
      { solid, sealed } = this.sim.terrain,
      { plan, base } = lay(b, this.sim),
      made = put(build, plan, base)
    build.release(made.find(p => p.def.seat)!.links[0])
    b.ship = made.filter(p => !p.def.jack)
    b.boxes = b.ship.map(p => {
      const { pos, quat } = build.worldPose(p.links[0], _pose),
        { min, max } = boundsOf(p.def, quat)
      return new Box3(min.add(pos), max.add(pos))
    })
    b.around.makeEmpty()
    for (const box of b.boxes) b.around.union(box)
    const still = stands(b)
    for (const g of new Set(b.ship.flatMap(p => p.links.map(l => l.group)))) {
      g.body.setEnabledTranslations(false, !still, false, true)
      g.body.setEnabledRotations(!still, false, !still, true)
    }
    for (const c of this.colliders(b)) {
      solid.add(c.handle)
      sealed.add(c.handle)
    }
  }
  private colliders(b: Berth): RAPIER_NS.Collider[] {
    return (b.ship ?? []).flatMap(p => p.links.flatMap(l => l.colliders))
  }
  private cast(b: Berth) {
    const { solid, sealed } = this.sim.terrain
    for (const c of this.colliders(b)) {
      solid.delete(c.handle)
      sealed.delete(c.handle)
    }
    for (const p of b.ship ?? []) destroy(this.build, p)
    this.build.revision++
    b.ship = null
  }

  /** Gives somebody at the gangway the ship that lies there: a build like any other, afloat in the same place. */
  private take(who: Actor, b: Berth): Done {
    const { sim } = this,
      { key } = b,
      { terrain, build } = sim
    if (!this.reached(b, who.pos, true)) return { why: 'Stand at the gangway' }
    if (!this.open(b)) return { why: `${b.find.build!.name} is still locked in` }
    if (!terrain.berthed.has(key)) return { why: 'Somebody else is just taking it out' }
    terrain.ensure(b.x, b.z, 30)
    if (!b.ship) {
      if (this.taken(b)) return { why: 'Something lies in the way there' }
      this.moor(b)
    }
    if (!stands(b)) tow(sim, b.land, who.id ? sim.others.get(who.id) : sim.character)
    // Where each of its bodies is and how it moves, by the pieces that it holds.
    const was = b.ship!.map(p =>
      p.links.map(({ group: { body } }) => ({
        t: { ...body.translation() },
        r: { ...body.rotation() },
        v: { ...body.linvel() },
        w: { ...body.angvel() },
      })),
    )
    this.cast(b)
    terrain.moor(key, false)
    b.empty = 0
    this.want(who.id, key, false)
    const { plan, base } = lay(b, sim),
      made = build.stamp(plan, base)
    build.release(made.find(p => p.def.seat)!.links[0])
    const parts = made.filter(p => !p.def.jack)
    parts.forEach((p, n) =>
      p.links.forEach((l, k) => {
        const { t, r, v, w } = was[n][k],
          { body } = l.group
        body.setTranslation(t, true)
        body.setRotation(r, true)
        body.setLinvel(v, true)
        body.setAngvel(w, true)
      }),
    )
    return { why: '', parts }
  }
}
