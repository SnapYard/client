import { Quaternion, Vector3 } from 'three'
import type { Part } from './build.ts'
import { DRAG } from './build/groups.ts'
import { colorIndex, type PartDef } from './catalog.ts'
import type { Match, Place, Rules } from './match.ts'
import { isBrickwork, price } from './price.ts'
import type { Level } from './levels.ts'
import type { Sim } from './sim.ts'
import { GRAVITY, STEP, STUD } from './units.ts'

export const FROG = 'golden-frog',
  BOULDER = 'boulder'
/** Seconds between shots, and the slowest and fastest a boulder leaves, in meters a second. */
export const RELOAD = 5,
  SLOW = 9,
  FAST = 29
/** Studs from the middle of a plot to its catapult, and how high above the ground and how far ahead of it the boulder lets go, in meters. */
export const AHEAD = 24,
  SLING = { up: 2.6, on: 0.5 }
export const TILT = { least: -0.1, most: 1.3 }
/** How round a boulder is for what it will strike, in meters, and how many steps of its flight go by between two looks at that. */
const ROCK = 0.42,
  LOOKS = 6
const HEALTH = 100,
  SMASH = { brittle: 2.4, most: 14 }
/** How wide bots aim, and how much steadier each shot at the same target makes them. */
const WILD: Record<Level, number> = { easy: 0.13, medium: 0.075, hard: 0.035 }
interface Gun {
  /** Seconds until it is loaded. */
  wait: number
  /** Where it points. */
  yaw: number
  pitch: number
  power: number
  /** When it last fired. */
  fired: number
  target: Place | null
  tries: number
}
interface Shot {
  part: Part
  by: Place
  age: number
  hit: boolean
}

/** Four forts, a golden frog in each, and a catapult for everybody. Damage you live through is worth points, and knocking somebody out wins you all of theirs. */
export class Siege implements Rules {
  readonly guns: Gun[]
  readonly health: number[]
  readonly shots: Shot[] = []
  readonly frogs: (Part | null)[]
  private readonly struck: (Place | null)[]
  private readonly counted = new Set<number>()
  private readonly sim: Sim
  private readonly match: Match
  private tidy = 0
  constructor(sim: Sim, match: Match) {
    this.sim = sim
    this.match = match
    const four = match.places
    this.guns = four.map(p => ({ wait: 0, yaw: p.facing, pitch: 0.6, power: 0.5, fired: -9, target: null, tries: 0 }))
    this.health = four.map(() => HEALTH)
    this.frogs = four.map(() => null)
    this.struck = four.map(() => null)
    const { rapier, physics } = sim.build
    for (const p of four) {
      const at = this.stand(p)
      sim.terrain.solid.add(
        physics.createCollider(
          rapier.ColliderDesc.cuboid(0.75, 0.55, 1.15)
            .setTranslation(at.x, at.y + 0.55, at.z)
            .setRotation(_q.setFromAxisAngle(_up, p.facing)),
        ).handle,
      )
    }
  }
  sells(d: PartDef) {
    return isBrickwork(d) || d.id === FROG
  }
  /** The foot of somebody's catapult, between their fort and the middle. */
  stand(p: Place, out = new Vector3()) {
    return out.set(p.at.x - Math.sin(p.facing) * AHEAD * STUD, p.at.y, p.at.z - Math.cos(p.facing) * AHEAD * STUD)
  }
  /** Where a boulder leaves a catapult pointing that way. */
  mouth(p: Place, yaw: number, out = new Vector3()) {
    this.stand(p, out)
    out.x -= Math.sin(yaw) * SLING.on
    out.y += SLING.up
    out.z -= Math.cos(yaw) * SLING.on
    return out
  }
  speed(power: number) {
    return SLOW + (FAST - SLOW) * Math.max(0, Math.min(1, power))
  }

  open() {
    const { build } = this.sim
    build.clear()
    this.shots.length = 0
    this.counted.clear()
    this.struck.fill(null)
    this.health.fill(HEALTH)
    for (const p of this.match.places) {
      const was = build.actor
      build.actor = p.id
      this.frogs[p.n] = build.place(
        FROG,
        colorIndex('Yellow'),
        { pos: p.at.clone(), quat: new Quaternion().setFromAxisAngle(_up, p.facing) },
        null,
        null,
        false,
      )
      build.actor = was
    }
  }
  /**
   * Somebody has put their frog somewhere else. What they did before cannot be taken back or done again: it could bring
   * back the old frog, or put bricks inside the new one.
   */
  moved(p: Place, part: Part) {
    const { build } = this.sim,
      old = this.frogs[p.n]
    this.frogs[p.n] = part
    if (!old || old === part) return
    build.remove(old, false)
    build.forget(new Set([old.id]))
  }
  play() {
    const { build } = this.sim
    this.match.places.forEach((p, n) => {
      const f = this.frogs[n]
      if (!f || !build.parts.has(f.id))
        this.frogs[n] = [...build.parts.values()].find(x => x.def.id === FROG && x.by === p.id) ?? null
    })
    build.sweep(build.debris().filter(x => !x.def.game))
    Object.assign(build.rules, { ...SMASH, breakage: true })
    build.struck = (p, j) => this.strike(p, j)
    for (const g of this.guns) Object.assign(g, { wait: 2 + Math.random() * 0.5, target: null, tries: 0 })
  }
  close() {
    const { build } = this.sim
    build.struck = null
    Object.assign(build.rules, { brittle: 1, most: 5 })
    this.shots.length = 0
    this.frogs.fill(null)
    build.clear()
  }

  /**
   * The way a boulder would go if it were fired like that: where it would be every twentieth of a second, as far as
   * the first piece, ground or sea in its way. `struck` says that it was a piece. It is worked out as the flight
   * itself is, step by step, so that it comes down where the boulder will.
   */
  flight(p: Place, yaw: number, pitch: number, power: number, path: Vector3[] = []) {
    pitch = Math.max(TILT.least, Math.min(TILT.most, pitch))
    const { physics, rapier, byCollider } = this.sim.build,
      { terrain } = this.sim,
      v = this.speed(power),
      flat = v * Math.cos(pitch),
      vel = _vel.set(-Math.sin(yaw) * flat, v * Math.sin(pitch), -Math.cos(yaw) * flat),
      at = this.mouth(p, yaw, _at),
      floor = (q: Vector3) => q.y - ROCK - Math.max(0, terrain.heightAt(q.x, q.z)),
      // Another boulder will have gone by then.
      solid = (c: { handle: number }) =>
        terrain.solid.has(c.handle) || (byCollider.has(c.handle) && byCollider.get(c.handle)!.part.def.id !== BOULDER)
    this.ball ??= new rapier.Ball(ROCK)
    path.length = 0
    path.push(at.clone())
    for (let i = 0; i < 160; i++) {
      _was.copy(at)
      for (let n = 0; n < LOOKS; n++) {
        vel.y -= GRAVITY * STEP
        at.addScaledVector(vel.multiplyScalar(1 / (1 + DRAG * STEP)), STEP)
      }
      const far = _way.subVectors(at, _was).length(),
        hit = physics.castShape(
          _was,
          _q.identity(),
          _way.divideScalar(far),
          this.ball,
          0,
          far,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          solid,
        )
      if (hit) {
        path.push(_was.clone().addScaledVector(_way, hit.time_of_impact))
        return { path, struck: true }
      }
      const under = floor(at)
      if (under <= 0) {
        const over = floor(_was)
        path.push(_was.clone().lerp(at, over > 0 ? over / (over - under) : 0))
        return { path, struck: false }
      }
      path.push(at.clone())
    }
    return { path, struck: false }
  }
  private ball?: InstanceType<Sim['build']['rapier']['Ball']>
  /** Fires, if it is loaded. */
  fire(p: Place, yaw: number, pitch: number, power: number) {
    const g = this.guns[p.n]
    if (this.match.phase !== 'play' || p.out !== null || g.wait > 0 || ![yaw, pitch, power].every(Number.isFinite))
      return false
    pitch = Math.max(TILT.least, Math.min(TILT.most, pitch))
    Object.assign(g, { yaw, pitch, power, wait: RELOAD, fired: this.sim.time })
    const v = this.speed(power),
      from = this.mouth(p, yaw),
      flat = v * Math.cos(pitch)
    this.shots.push({
      part: this.sim.build.toss(
        BOULDER,
        colorIndex('Dark Gray'),
        from,
        new Vector3(-Math.sin(yaw) * flat, v * Math.sin(pitch), -Math.cos(yaw) * flat),
      ),
      by: p,
      age: 0,
      hit: false,
    })
    this.match.news.push({ type: 'fire', place: p, at: from })
    return true
  }
  private strike(part: Part, force: number) {
    const n = this.frogs.indexOf(part)
    // A boulder may still be in the air when the round has been decided.
    if (this.match.phase !== 'play' || n < 0 || force < 260) return
    const p = this.match.places[n]
    if (p.out !== null) return
    const lost = Math.min(this.health[n], (force - 220) / 14)
    this.health[n] -= lost
    if (this.health[n] > 0) {
      p.points += Math.round(lost)
      if (lost > 4) this.match.news.push({ type: 'hurt', place: p })
    }
  }

  step(dt: number) {
    const { build, terrain } = this.sim,
      { places } = this.match,
      on = this.match.phase === 'play'
    for (const s of [...this.shots]) {
      s.age += dt
      const at = build.parts.has(s.part.id) ? build.worldPose(s.part.links[0], _pose).pos : null
      if (at)
        for (const p of places)
          if (p !== s.by && this.match.within(p, at.x, at.z, 1) && at.y < p.at.y + this.match.spec.tall + 1)
            this.struck[p.n] = s.by
      if (!at || s.age > 7 || at.y < -1.5) {
        if (at) build.sweep([s.part])
        this.shots.splice(this.shots.indexOf(s), 1)
      }
    }
    if (!on) return
    for (const p of places) {
      if (p.out !== null) continue
      const f = this.frogs[p.n]
      if (!f || !build.parts.has(f.id) || this.health[p.n] <= 0 || build.worldPose(f.links[0], _pose).pos.y < 0.2) {
        this.knock(p)
        continue
      }
      const g = this.guns[p.n]
      g.wait = Math.max(0, g.wait - dt)
      if (p.bot) this.think(p, g, dt)
    }
    if ((this.tidy -= dt) < 0) {
      this.tidy = 0.5
      const sunk: Part[] = []
      for (const x of build.parts.values())
        if (x.loose !== undefined && x.def.id !== BOULDER) {
          if (!this.counted.has(x.id) && !x.def.game) {
            this.counted.add(x.id)
            const p = x.by === undefined ? undefined : this.match.of(x.by)
            if (p && p.out === null) p.points += price(x.def)
          }
          const at = build.worldPose(x.links[0], _pose).pos
          if (x.def.id !== FROG && this.sim.time - x.loose > 6 && at.y < 0.6 && terrain.heightAt(at.x, at.z) < 0)
            sunk.push(x)
        }
      if (sunk.length) build.sweep(sunk)
    }
  }
  private knock(p: Place) {
    const by = this.struck[p.n],
      f = this.frogs[p.n],
      at = f && this.sim.build.parts.has(f.id) ? this.sim.build.worldPose(f.links[0]).pos : p.at.clone()
    p.out = this.sim.time
    this.health[p.n] = 0
    if (by && by.out === null) by.points += p.points
    p.points = 0
    if (f) {
      this.sim.build.sweep([f])
      this.frogs[p.n] = null
    }
    this.match.news.push({ type: 'out', place: p, by, at })
  }

  // ---------------------------------------------------------------- bots
  private think(p: Place, g: Gun, dt: number) {
    if (!g.target || g.target.out !== null) {
      const rest = this.match.places.filter(o => o !== p && o.out === null)
      if (!rest.length) return
      // Whoever has the most points is the best prize.
      const worth = rest.map(o => 1 + o.points / 120)
      let roll = Math.random() * worth.reduce((a, b) => a + b, 0)
      g.target = rest.find((_, i) => (roll -= worth[i]) < 0) ?? rest[0]
      g.tries = 0
    }
    const want = this.aim(p, g.target)
    if (!want) return
    const turn = Math.atan2(Math.sin(want.yaw - g.yaw), Math.cos(want.yaw - g.yaw)),
      k = 1 - Math.exp(-3 * dt)
    g.yaw += turn * k
    g.pitch += (want.pitch - g.pitch) * k
    if (g.wait > 0 || Math.abs(turn) > 0.02) return
    const wide = WILD[this.match.level] * Math.max(0.35, 0.8 ** g.tries),
      off = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.3
    if (this.fire(p, want.yaw + off() * wide * 0.6, want.pitch, want.power * (1 + off() * wide))) {
      g.wait += Math.random() * 1.5
      if (++g.tries > 3 && Math.random() < 0.3) g.target = null
    }
  }
  /** How to hit somebody's frog, or the wall in front of it: flat and hard if it reaches, over the top if not. */
  aim(p: Place, o: Place): { yaw: number; pitch: number; power: number } | null {
    const f = this.frogs[o.n],
      to = f && this.sim.build.parts.has(f.id) ? this.sim.build.worldPose(f.links[0]).pos : o.at.clone()
    to.y += 0.6
    const foot = this.stand(p),
      yaw = Math.atan2(foot.x - to.x, foot.z - to.z),
      from = this.mouth(p, yaw),
      x = Math.hypot(to.x - from.x, to.z - from.z),
      y = to.y - from.y
    for (const pitch of [this.guns[p.n].tries % 2 ? 0.95 : 0.38, 0.5, 0.65, 0.8]) {
      const c = Math.cos(pitch),
        under = 2 * c * c * (x * Math.tan(pitch) - y)
      if (under <= 0) continue
      const v = Math.sqrt((GRAVITY * x * x) / under)
      if (v <= FAST) return { yaw, pitch, power: (v - SLOW) / (FAST - SLOW) }
    }
    return null
  }

  get settled() {
    return this.match.places.filter(p => p.out === null).length < 2
  }
  ranking() {
    return [...this.match.places]
      .sort(
        (a, b) =>
          (b.out ?? Infinity) - (a.out ?? Infinity) || b.points - a.points || this.health[b.n] - this.health[a.n],
      )
      .sort((a, b) => Number(a.out !== null) - Number(b.out !== null))
  }
}
const _q = new Quaternion(),
  _up = new Vector3(0, 1, 0),
  _vel = new Vector3(),
  _at = new Vector3(),
  _was = new Vector3(),
  _way = new Vector3(),
  _pose = { pos: new Vector3(), quat: new Quaternion() }
