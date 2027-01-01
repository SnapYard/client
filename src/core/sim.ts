import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { BuildWorld, type Group, type Part } from './build.ts'
import { Garage } from './garage.ts'
import { holdIn } from './edge.ts'
import { besideHost, closeMountain, onTop } from './sanctuary.ts'
import { Emotes } from './emotes.ts'
import { Eagles, type Eagle } from './eagle.ts'
import { Character, TALL, type MoveInput, type Person } from './character.ts'
import type { Other } from './other.ts'
import { act } from './act.ts'
import { Berths } from './berths.ts'
import { Courses } from './course.ts'
import { Battle } from './battle.ts'
import { Fixtures } from './engineering/fixtures.ts'
import { collide } from './engineering/layout.ts'
import { Engineering } from './engineering.ts'
import { Football } from './football.ts'
import { Homeward } from './homeward.ts'
import { Match } from './match.ts'
import { carried } from './person.ts'
import { Puzzles } from './solving.ts'
import { Snapper } from './snap.ts'
import { Terrain } from './terrain.ts'
import { GRAVITY, STEP } from './units.ts'
import { Vehicles } from './vehicle.ts'
import { float } from './water.ts'
import { Worms, type Lure, type Worm, type WormEvent } from './worms.ts'

interface Motion {
  p0: Vector3
  q0: Quaternion
}
const _com = new Vector3(),
  _was = new Vector3(),
  _now = new Quaternion()

/** Somebody else's world, which this one copies. */
export interface Mirror {
  step(dt: number): void
  worm(w: Worm, n: number): WormEvent | null
  eagle(e: Eagle, n: number, dt: number): void
}

/** The whole game world with no rendering: runs the same in a browser and in tests. */
export class Sim {
  readonly physics: RAPIER_NS.World
  readonly terrain: Terrain
  readonly build: BuildWorld
  readonly vehicles: Vehicles
  readonly garage = new Garage(this)
  readonly snapper: Snapper
  readonly character: Character
  readonly worms: Worms
  readonly eagles: Eagles
  /** Timed runs for our own figure. */
  readonly courses: Courses
  readonly puzzles: Puzzles
  /** Found ships that wait in a dock. */
  readonly berths: Berths
  /** The game this island is for, if it is for one. */
  readonly match: Match | null
  readonly football: Football | null
  readonly engineering: Engineering | null
  private fixtures?: Fixtures
  /** The battle this island is for, if it is for one. */
  readonly battle: Battle | null
  readonly input: MoveInput = { x: 0, y: 0, z: 0, jump: false, run: false }
  readonly emotes = new Emotes()
  /** Players who go back to the start of an open world. */
  readonly homeward: Homeward
  /** Everyone else who is here. Each figure is moved by its own player's computer. */
  readonly others = new Map<number, Other>()
  mirror: Mirror | null = null
  companion?: () => void
  /** Optional host-only drawing, sampled at the same clock as players. */
  companionPose?: (all: boolean) => number[]
  time = 0
  steps = 0
  /** Fraction of a step the renderer should interpolate by. */
  alpha = 1
  private readonly events: RAPIER_NS.EventQueue
  private readonly motion = new Map<Group, Motion>()
  private readonly floor = (x: number, z: number) => this.terrain.heightAt(x, z)
  private left = 0

  constructor(rapier: typeof RAPIER_NS, terrain?: Terrain) {
    this.physics = new rapier.World({ x: 0, y: -GRAVITY, z: 0 })
    this.physics.timestep = STEP
    this.physics.numSolverIterations = 6
    this.events = new rapier.EventQueue(true)
    this.terrain = terrain ?? new Terrain()
    this.terrain.attach(rapier, this.physics)
    closeMountain(rapier, this.physics, this.terrain)
    this.build = new BuildWorld(rapier, this.physics, this.terrain)
    this.vehicles = new Vehicles(this.build)
    this.snapper = new Snapper(this.build)
    this.terrain.ensure(0, 0, 30)
    this.character = new Character(this.build, new Vector3(0, this.terrain.heightAt(0, 9) + 0.05, 9))
    this.worms = new Worms(rapier, this.physics, this.terrain, this.character)
    this.eagles = new Eagles(this.terrain)
    this.courses = new Courses(this.terrain)
    this.puzzles = new Puzzles(this)
    this.berths = new Berths(this)
    this.homeward = new Homeward(this)
    // Only the boards are solid. Gates come and go, and nobody should walk into one they cannot see.
    for (const {
      spec: { board: b },
    } of this.courses.list) {
      const a = ((b.turn ?? 0) * Math.PI) / 4
      this.terrain.solid.add(
        this.physics.createCollider(
          rapier.ColliderDesc.cuboid(3.65, 2.95, 0.25)
            .setTranslation(b.x, this.terrain.heightAt(b.x, b.z) + 2.9, b.z)
            .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }),
        ).handle,
      )
    }
    const { match, battle, football } = this.terrain.island
    this.engineering = this.terrain.island.engineering ? new Engineering(rapier) : null
    if (this.engineering) {
      collide(rapier, this.physics, this.terrain)
      this.fixtures = new Fixtures(rapier, this.physics, this.terrain)
    }
    this.football = football ? new Football(football) : null
    this.match = match ? new Match(this, match) : null
    if (this.match) this.match.act = (who, a) => act(this, who, a)
    this.battle = battle ? new Battle(this, battle) : null
    this.step()
  }
  /** Running feet and driven wheels on loose sand bring worms to look. */
  private lure(c: Person): Lure | null {
    const p = c.pos
    if (carried(c)) return null
    if (!this.terrain.isSoft(p.x, p.z)) return null
    if (c.seat) {
      const v = c.seat.links[0].group.body.linvel()
      return Math.hypot(v.x, v.z) > 3 ? { x: p.x + v.x * 2, z: p.z + v.z * 2 } : null
    }
    return c.gliding
      ? { x: p.x + c.vel.x * 3, z: p.z + c.vel.z * 3, up: true }
      : Math.hypot(c.vel.x, c.vel.z) > 5
        ? p
        : null
  }

  /** Figures never block building or aiming. */
  isPerson(c: RAPIER_NS.Collider) {
    if (
      c.handle === this.character.collider.handle ||
      this.battle?.heroes.some(h => h.body!.collider.handle === c.handle)
    )
      return true
    for (const o of this.others.values()) if (o.collider.handle === c.handle) return true
    return false
  }
  /** Whether someone else is sitting there. */
  taken(seat: Part) {
    for (const o of this.others.values()) if (o.seat?.id === seat.id || o.claim?.id === seat.id) return true
    return false
  }
  /** Open ground beside a place, for somebody to arrive on. */
  clearing(by: Vector3) {
    const { build, terrain } = this,
      ball = new build.rapier.Capsule(TALL.half, TALL.radius + 0.15),
      at = new Vector3(),
      site = terrain.island.sanctuary,
      boards = site && besideHost(site, by, this.others.size),
      ground = site && onTop(site, by) ? (x: number, z: number) => this.summitAt(by, x, z) : null
    if (boards) return at.set(boards.x, boards.y, boards.z)
    for (let i = 0; i < 48; i++) {
      const a = i * 2.4,
        r = 1.6 + i * 0.22
      at.set(by.x + Math.cos(a) * r, 0, by.z + Math.sin(a) * r)
      at.y = ground ? ground(at.x, at.z) : terrain.heightAt(at.x, at.z)
      terrain.ensure(at.x, at.z, 2)
      if (
        at.y > 0.3 &&
        !build.physics.intersectionWithShape(
          { x: at.x, y: at.y + TALL.half + TALL.radius + 0.4, z: at.z },
          { x: 0, y: 0, z: 0, w: 1 },
          ball,
        )
      )
        break
    }
    at.y += 0.1
    return at
  }

  /** How high the top of the mountain is there, or the sea if that is beside it. The land below it is the floor of the sea. */
  private summitAt(by: Vector3, x: number, z: number) {
    const { physics, rapier } = this.build,
      from = by.y + 1,
      hit = physics.castRay(
        new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }),
        from,
        true,
        rapier.QueryFilterFlags.ONLY_FIXED,
      ),
      at = { x, y: hit ? from - hit.timeOfImpact : 0, z }
    return onTop(this.terrain.island.sanctuary!, at) ? at.y : 0
  }

  /** One step of the world, for whoever runs it. A guest's is `copy`: tests/both-sides.test.ts says what is only in one of the two. */
  step() {
    // The field is a closed simulation, with no loose bricks, drivers or falling bodies.
    if (this.football) {
      this.steps++
      this.time += STEP
      if (!this.mirror) this.football.step(STEP)
      return
    }
    if (this.mirror) {
      this.copy(this.mirror)
      return
    }
    const step = this.steps++
    if (step % 10 === 0) {
      const p = this.character.pos
      this.terrain.ensure(p.x, p.z, 26, 2)
      for (const o of this.others.values()) this.terrain.ensure(o.pos.x, o.pos.z, 12, 1)
      if (this.battle)
        for (const h of this.battle.heroes)
          if (h.body && h.body !== this.character) this.terrain.ensure(h.pos.x, h.pos.z, 12, 1)
      for (const g of this.build.groups)
        if (!g.fixed && !g.body.isSleeping()) {
          const t = g.body.worldCom()
          this.terrain.ensure(t.x, t.z, 20, 1)
          holdIn(g, t, this.floor)
        }
      if (step % 1200 === 0) this.terrain.trim()
    }
    for (const g of this.build.groups)
      if (!g.fixed) {
        g.body.resetForces(false)
        g.body.resetTorques(false)
      }
    if (this.engineering) this.fixtures?.update(this.engineering, this.time)
    this.vehicles.update(STEP, this.time)
    this.garage.step()
    for (const g of this.build.groups)
      if (!g.fixed && !g.body.isSleeping()) float(g, this.time, STEP, this.terrain.roofs)
    this.berths.step()
    this.battle?.step(STEP)
    this.figures(null)
    this.companion?.()
    this.physics.step(this.events)
    this.build.impacts(this.events)
    this.match?.step(STEP)
    this.engineering?.step()
    this.emotes.step(this)
    // A guest does this before anything has moved, right after the news from the host.
    this.puzzles.step(STEP)
    // A guest does this before the physics.
    this.courses.step(STEP, this.character)
    this.time += STEP
  }

  /**
   * Moves every figure, and what carries figures: the same for whoever runs the world and for a guest. Something new to ride is
   * stepped here, once, and so it moves for both. `from` is the host's world when this one is a copy: then the worms and the
   * eagles go where it says, and nothing lures them.
   */
  private figures(from: Mirror | null) {
    const { character, input, others, worms, eagles } = this
    // The one difference in order: a guest moves the others before its own figure, and a host after it.
    if (from) this.friends()
    character.home = this.match?.home ?? null
    const wish = this.homeward.step(STEP, input)
    if (wish) character.update(worms.lookout?.launch(character, wish) ?? wish, STEP, this.time)
    worms.lookout?.hoist(character, this.time + STEP)
    if (!from) this.friends()
    if (worms.list.length)
      worms.step(
        STEP,
        // Everybody has moved by now, and a worm goes for where they are.
        from ? [] : [character, ...others.values()].map(c => this.lure(c)).filter(l => l !== null),
        character,
        input,
        others.values(),
        from ? (w, n) => from.worm(w, n) : undefined,
      )
    if (eagles.list.length)
      eagles.step(STEP, character, input, others.values(), from ? (e, n) => from.eagle(e, n, STEP) : undefined)
  }
  /** Everyone else goes where their own computer says they are. */
  private friends() {
    for (const o of this.others.values()) o.step(STEP, this.worms, this.eagles)
  }

  /**
   * A step of a copied world: nothing but our own figure moves by itself. What the host alone does, and how a guest gets to see it,
   * is written in tests/both-sides.test.ts.
   */
  private copy(from: Mirror) {
    const p = this.character.pos
    const step = this.steps++
    if (step % 10 === 0) {
      this.terrain.ensure(p.x, p.z, 26, 2)
      if (step % 1200 === 0) this.terrain.trim()
    }
    from.step(STEP)
    if (this.engineering) this.fixtures?.update(this.engineering, this.time)
    // A host does this after the physics.
    this.puzzles.step(STEP)
    // In place of `vehicles.update`: machines drive in the host's world alone.
    this.vehicles.follow(STEP, this.time)
    this.garage.step()
    this.berths.step()
    this.figures(from)
    // A host does this after the physics.
    this.courses.step(STEP, this.character)
    this.physics.step()
    this.time += STEP
    this.build.time += STEP
  }

  /** Advances by real time in fixed steps. Slows down rather than spiraling when the machine cannot keep up. */
  advance(dt: number) {
    this.left = Math.min(this.left + dt, STEP * 7)
    while (this.left >= STEP) {
      for (const g of this.build.groups) if (!g.fixed) this.remember(g)
      for (const g of this.berths.build.groups) this.remember(g)
      this.step()
      this.left -= STEP
    }
    this.alpha = this.left / STEP
    for (const g of this.motion.keys())
      if (!this.build.groups.has(g) && !this.berths.build.groups.has(g)) this.motion.delete(g)
  }
  private remember(g: Group) {
    const t = g.body.translation(),
      r = g.body.rotation()
    let m = this.motion.get(g)
    if (!m) this.motion.set(g, (m = { p0: new Vector3(), q0: new Quaternion() }))
    m.p0.set(t.x, t.y, t.z)
    m.q0.set(r.x, r.y, r.z, r.w)
  }
  /** Smoothed body transform for drawing. */
  bodyPose(g: Group, pos: Vector3, quat: Quaternion) {
    const t = g.body.translation(),
      r = g.body.rotation(),
      m = this.motion.get(g)
    pos.set(t.x, t.y, t.z)
    quat.set(r.x, r.y, r.z, r.w)
    // What is fixed to a hoist is drawn with the thing that the hoist raises, while that is off its place.
    if (g.fixed && this.puzzles.hoists.drawn(g, pos, quat)) return
    if (!m || g.fixed) return
    // A body's own origin can be far from the build, and swings widely as it turns. Follow the middle of its weight.
    const c = g.body.localCom()
    _com.set(c.x, c.y, c.z).applyQuaternion(quat).add(pos)
    _was.set(c.x, c.y, c.z).applyQuaternion(m.q0).add(m.p0)
    if (_was.distanceToSquared(_com) >= 4) return
    _now.copy(quat)
    quat.slerpQuaternions(m.q0, _now, this.alpha)
    pos.set(-c.x, -c.y, -c.z).applyQuaternion(quat).add(_was.lerp(_com, this.alpha))
  }
}
