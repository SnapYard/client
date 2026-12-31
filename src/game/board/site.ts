import { Quaternion, Vector3 } from 'three'
import { restAt } from '../../core/boatyard.ts'
import type { Link } from '../../core/build.ts'
import { boundsOf } from '../../core/catalog.ts'
import type { Jig } from '../../core/engineering/jig.ts'
import type { Plan } from '../../core/kit.ts'
import { STUD } from '../../core/units.ts'
import { channelOf } from '../../core/vehicle.ts'
import { device } from '../../ui/device.ts'
import { BENCH, nearby, type Bench, type Needs as BenchNeeds } from '../bench.ts'
import type { Game } from '../game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'matching' | 'sim' | 'yaw'>> & BenchNeeds

const _q = new Quaternion(),
  _v = new Vector3()

/** The ground that fingers build on: your plot in a match, or a workbench around your build, and what stands there now. */
export class Site {
  private readonly game: Needs
  /** The workbench, on an island of your own. In a match there is your plot instead. */
  bench: Bench | null = null
  /** How high the fort is, and for which state of the world that was measured. */
  private high = 0
  private seen = -1
  private stood: { at: number; link: Link | null } = { at: -1, link: null }
  private wired = { at: -1, on: false }

  constructor(game: Needs) {
    this.game = game
  }
  /** The plot or the bench we build on. */
  get place(): Bench {
    const { game: g } = this,
      m = g.sim.match
    if (!m) return this.bench!
    const me = g.matching.me
    return { at: me.at, half: (m.spec.half + 0.6) * STUD, high: m.spec.tall, facing: me.facing }
  }
  /** Focus the workbench on the exact ghost the garage chose. False where there is no bench to do it with. */
  focus(plan: Plan, x: number, z: number) {
    if (!device.touch || this.game.sim.match) return false
    const { y } = restAt(this.game.sim, plan, x, z)
    const half = Math.max(BENCH.plain, Math.max(-plan.min.x, -plan.min.z, plan.max.x, plan.max.z) + 0.8)
    this.bench = {
      at: new Vector3(x, y, z),
      half,
      high: plan.max.y + 0.26,
      facing: Math.round(this.game.yaw / (Math.PI / 2)) * (Math.PI / 2),
      reach: Math.max(BENCH.most, half * 1.4),
    }
    this.look()
    return true
  }
  /** Looks again at what stands there, whether anything was built or not. */
  look() {
    this.stood.at = this.wired.at = -1
    this.seen = -1
  }
  /** The bench that parcels are fitted on. */
  fit(jig: Jig) {
    this.bench = { at: jig.origin.clone(), half: 2.67, high: 1.58, facing: 0 }
  }
  /** Sets the workbench up around the build that is meant, or on open ground in front of you. */
  setUp() {
    const { game: g } = this,
      { build, terrain, garage } = g.sim,
      near = nearby(g),
      square = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2)
    if (near) {
      const low = new Vector3(Infinity, Infinity, Infinity),
        top = low.clone().negate(),
        body = [...build.mechanism(near.links[0])],
        marine = body.some(l => l.part.def.marine)
      for (const l of body) {
        const { pos, quat } = build.worldPose(l, { pos: _v, quat: _q })
        if (marine) {
          const b = boundsOf(l.part.def, quat)
          low.min(b.min.clone().add(pos))
          top.max(b.max.clone().add(pos))
          continue
        }
        low.min(pos)
        top.max(pos)
      }
      const half = Math.max(top.x - low.x, top.z - low.z) / 2 + (marine ? 1.95 : 1.3)
      if (half < BENCH.most) {
        const seat = body.find(l => l.part.def.seat),
          at = low.clone().add(top).multiplyScalar(0.5)
        at.y = Math.min(low.y, Math.max(terrain.heightAt(at.x, at.z), low.y - 1.2))
        const ahead = seat ? _v.set(0, 0, -1).applyQuaternion(build.worldPose(seat).quat) : null
        this.bench = {
          at,
          half: Math.max(BENCH.least, half),
          high: Math.max(2.4, top.y - at.y + 0.9),
          facing: ahead ? Math.atan2(-ahead.x, -ahead.z) : square(g.yaw),
        }
        return
      }
    }
    const me = g.sim.character.pos,
      bay = garage.at(me),
      lift = bay && garage.spot(bay),
      facing = square(g.yaw),
      at = lift
        ? lift.pos.clone()
        : new Vector3(me.x - Math.sin(facing) * BENCH.ahead, 0, me.z - Math.cos(facing) * BENCH.ahead)
    at.y = Math.max(terrain.heightAt(at.x, at.z), lift ? lift.pos.y : -9)
    // On a floor somebody has laid, that is what it stands on.
    if (!lift && me.y - at.y > 0.3 && me.y - at.y < 6) at.y = me.y
    this.bench = { at, half: BENCH.plain, high: 2.4, facing }
  }
  /** A link of the build here that stands on a jack, if there is one. */
  get jack(): Link | null {
    const b = this.bench,
      { build } = this.game.sim
    if (!b) return null
    if (this.stood.at === build.revision) return this.stood.link
    this.stood = { at: build.revision, link: null }
    for (const p of build.parts.values()) {
      if (!p.def.jack) continue
      const { pos } = build.worldPose(p.links[0], { pos: _v, quat: _q })
      if (Math.max(Math.abs(pos.x - b.at.x), Math.abs(pos.z - b.at.z)) > b.half) continue
      // The jack by itself is no build yet.
      this.stood.link = [...build.mechanism(p.links[0])].find(l => !l.part.def.jack) ?? null
      if (this.stood.link) break
    }
    return this.stood.link
  }
  /** Whether anything here answers to a channel. */
  get channels() {
    const { build } = this.game.sim,
      b = this.bench
    if (!b) return false
    if (this.wired.at !== build.revision) {
      this.wired = { at: build.revision, on: false }
      for (const p of build.parts.values())
        if (
          channelOf(p) !== undefined &&
          build.worldPose(p.links[0], { pos: _v, quat: _q }).pos.distanceToSquared(b.at) < (b.half + 2) ** 2
        )
          this.wired.on = true
    }
    return this.wired.on
  }
  /** Room for what stands there and a brick or two on top. */
  height(above: boolean) {
    const { build } = this.game.sim,
      { tall } = this.game.sim.match!.spec,
      me = this.game.matching.me
    if (this.seen !== build.revision) {
      this.seen = build.revision
      let top = 0
      for (const p of build.parts.values())
        if (p.by === me.id && p.loose === undefined)
          top = Math.max(top, build.worldPose(p.links[0], { pos: _v, quat: _q }).pos.y - me.at.y)
      // In steps, so that the view does not creep with every brick.
      this.high = Math.min(tall, Math.ceil((top + 0.5) / 1.5) * 1.5)
    }
    // From above, height only makes things look larger. From the side it needs a place to go.
    return above ? this.high : Math.min(tall, Math.max(3, this.high + 0.5))
  }
}
