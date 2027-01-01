// A guest of Green Isle's own physics world, without its own clock or save.
// Respect every brick and lesson. Only this thin adapter to the coast differs.
import { activations, infer, sector, mid, rayCount } from './rays.mjs'
import { weights } from './steering-weights.mjs'
import { rotation, at } from './math.mjs'
import { clamp, wrap, xyz, anatomy, signature, twist, wingAxis } from './parts.mjs'
import { Saddle } from './saddle.mjs'
import { YardLife } from './yard-life.mjs'
import { crouchRange, sightIssue } from './fit.mjs'
import { beached, createAnimal, animalSample, gaitStep, moveBody } from './creature.mjs'
import { support } from './support.mjs'
import { dt } from './course.mjs'
import { Trail, together } from './wayfinder.mjs'
import { limits, balanceWings } from './trials.mjs'

const gap = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
const heading = (p, q) => Math.atan2(p.x - q.x, p.z - q.z)
const turn = (p, y, l, s = 0) =>
  xyz(p.x - Math.sin(y) * l + Math.cos(y) * s, p.y, p.z - Math.cos(y) * l - Math.sin(y) * s)
const sin = Array.from({ length: rayCount }, (_, i) => Math.sin((i - mid) * sector))
const cos = Array.from({ length: rayCount }, (_, i) => Math.cos((i - mid) * sector))

// A shelf can include an unfinished sketch. Keep it on the jack, never
// replace or delete it when choosing a body to take out on the grass.
export function travelForms(book) {
  if (book.progress !== 5 || book.joining) return []
  const { identity: who, bodies } = book
  const rows = []
  function add(design, name) {
    if (!design || limits(design, 5)) return
    const id = signature(design)
    if (rows.some(row => row.id === id)) return
    const a = anatomy(design)
    if (!a.soles.length || support(a).unstable) return
    rows.push({ name, design, id })
  }
  for (const b of bodies) add(b.design, b.name)
  for (const [act, name] of [
    [0, 'Scout'],
    [1, 'Hauler'],
    [3, 'Flyer'],
  ])
    add(who.forms[act], name)
  // The active body may be a work in progress or a failed attempt. Only
  // prefer it if it already earned a spot or the player saved it by hand.
  if (rows.length) {
    const at = rows.findIndex(r => r.id === signature(who.design))
    if (at > 0) rows.unshift(...rows.splice(at, 1))
  }
  return rows
}

export class Companion {
  constructor(r, world, identity, design, water, player, onCall) {
    this.r = r
    this.world = world
    this.water = water
    this.player = player
    this.identity = identity
    this.onCall = onCall
    this.layers = activations()
    this.ray = new r.Ray(xyz(0, 0, 0), xyz(0, -1, 0))
    this.self = createAnimal(r, world, design, xyz(0, 0, 0))
    if (this.self.a.u < 0.2) this.self.a.maxWalk *= 1.43
    this.self.baseMass = this.self.a.mass
    balanceWings(this.self)
    this.route = new Trail(this)
    this.life = new YardLife(this)
    this.saddle = new Saddle(this)
    this.intent = {}
    this.self.support = support(this.self.a)
    const body = this.self.rb
    // The builder is never a step for the companion or vice versa.
    for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(together)
    this.wings = []
    let index = 0
    for (const b of design.cells) {
      index++
      if (b.kind === 'wing') this.wings.push([b, body.collider(index++)])
    }
    this.fold = -1
    this.tuck = 0
    this.indoors = false
    if (this.wings.length) {
      const span = Math.max(...this.wings.map(([b]) => Math.hypot(b.x, b.z) + b.n + 0.6))
      this.spread = new r.Cylinder(this.self.a.height * 0.34, span * this.self.a.u)
    }
    this.foldWings(1)
    const a = this.self.a
    this.blind = sightIssue(a)
    this.probe = new r.Cylinder(a.u * 0.27, this.route.radius * 0.96)
    this.turn = 0
    this.ticks = 0
    this.inferences = 0
    this.guided = 0
    // Targets are not obstacles. The physical colliders still participate
    // in every contact, including the target wheel before pickup.
    this.obstacle = c => {
      if (this.figures?.has(c.handle)) return false
      const game = this.life.fetch
      return !game.external || !game.active || c.parent()?.handle !== game.body?.handle
    }
    this.cooldown = 0
    this.leap = this.rise = this.still = 0
    this.mark = xyz(0, 0, 0)
    this.wet = 0
    this.wait = false
    this.stowed = true
    body.setEnabled(false)
  }
  // The spar on this side of the gate used to be as broad as the flying
  // silhouette even on the ground. Fold it upward and back about its own root.
  foldWings(value) {
    // A second hinge closes the long primaries against the body before
    // stepping indoors. Keep the wings tucked through the turn and exit.
    // Keep the elbow in if a step briefly unloads both feet.
    if (this.indoors && !this.wet && (this.self.onFloor || this.tuck > 0)) value = 1
    const target = value > 0.95 && this.indoors ? 1 : 0
    this.tuck += clamp(target - this.tuck, -dt * 2.7, dt * 3.4)
    if (value < 0.9) this.tuck = 0
    const level = Math.round((value + this.tuck) * 6)
    if (this.fold === level) return
    this.fold = level
    const f = Math.min(1, level / 6),
      tight = Math.max(0, level / 6 - 1),
      u = this.self.a.u
    for (const [b, c] of this.wings) {
      const side = Math.sign(b.x) || 1,
        v = wingAxis(b)
      const q = rotation(twist(b) - side * (f * 0.786 - tight * 2.256), 0, side * (f * 0.237 + tight * 0.293))
      const half = (1 - 0.242 * f - 0.3 * tight) * b.n * 0.5 * u
      const center = at(xyz((b.x + v.x * 0.45) * u, b.y * u, (b.z + v.z * 0.45) * u), q, half * side, 0, 0)
      c.setHalfExtents(xyz(half, (0.09 + 0.31 * tight) * u, 0.39 * u))
      c.setTranslationWrtParent(center)
      c.setRotationWrtParent(q)
    }
  }
  // In particular, a door can be facing away from the builder. Clear
  // the whole corner before unfolding, including the far side of a tower.
  shelterWings(p) {
    const site = this.life.shelter.site
    if (site && (this.life.wantBed || this.life.napping)) {
      this.indoors = true
    } else if (
      this.indoors &&
      this.route.state === 'clear' &&
      !this.world.intersectionWithShape(
        p,
        rotation(),
        this.spread,
        this.r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        this.player,
        this.self.rb,
        this.obstacle,
      )
    )
      this.indoors = false
  }
  dispose() {
    this.saddle.leave(true)
    this.life.fetch.clear()
    this.world.removeRigidBody(this.self.rb)
  }
  sample() {
    const life = this.life
    return {
      ...animalSample(this.self),
      // 0–1 flapping to resting, 1–2 resting to tucked. The regular
      // sample stream carries the same motion to spectators.
      fold: this.tuck > 0 ? 1 + this.tuck : this.self.fold,
      touch: life.touch,
      mood: life.mood,
      age: life.age,
      nap: life.sleepTime,
      held: life.fetch.held,
    }
  }
  floor(p, rise, range) {
    const ray = this.ray
    Object.assign(ray.origin, p)
    ray.origin.y += rise
    Object.assign(ray.dir, { x: 0, y: -1, z: 0 })
    const hit = this.world.castRay(
      ray,
      range,
      true,
      this.r.QueryFilterFlags.EXCLUDE_DYNAMIC | this.r.QueryFilterFlags.EXCLUDE_SENSORS,
      together,
      this.player,
      this.self.rb,
      this.obstacle,
    )
    return hit ? p.y + rise - hit.timeOfImpact : -Infinity
  }
  stow() {
    if (this.stowed) return
    this.route.reset()
    this.life.fetch.clear()
    this.life.wake()
    this.self.rb.setEnabled(false)
    this.stowed = true
  }
  appear(q, yaw) {
    const an = this.self
    const space = clamp(an.a.width * 0.52 + 1.1, 1.64, 3)
    let spot = null
    // Check the new floor before recalling across changes of elevation.
    for (const [along, side] of [
      ...(this.homecoming
        ? [
            [4.4, 1],
            [4.4, -1],
            [3.65, 0],
          ]
        : []),
      [1.68, 1],
      [1.68, -1],
      [1.9, 0],
      [-1.52, 1],
      [-1.52, -1],
      [0.38, 1],
      [0.38, -1],
    ]) {
      const pos = turn(q, yaw, along, side * space)
      const y = this.floor(pos, 1.35, 3.55)
      if (y < this.water - 0.08 || Math.abs(y - q.y) > 0.91) continue
      pos.y = y + 0.026
      if (this.free(pos, an.a)) {
        spot = pos
        break
      }
    }
    if (!spot) {
      if (q.y < this.water + 0.09) spot = turn(q, yaw, 1.46, space)
      else return false
    }
    this.stowed = false
    an.rb.setEnabled(true)
    moveBody(an, spot, heading(spot, q))
    this.ticks = this.wet = this.away = 0
    this.side = 0
    this.fly = false
    this.indoors = false
    this.tuck = 0
    this.foldWings(1)
    an.fold = 1
    an.awake = 1.42
    this.whistle(this.homecoming)
    this.homecoming = false
    return true
  }
  free(p, a) {
    const shape = new this.r.Cuboid(
      Math.max(0.09, a.width * 0.38),
      Math.max(0.06, a.height * 0.38),
      Math.max(0.08, a.length * 0.32),
    )
    const center = xyz(p.x, p.y + a.height * 0.51, p.z)
    return !this.world.intersectionWithShape(
      center,
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      this.r.QueryFilterFlags.EXCLUDE_SENSORS,
      together,
      this.player,
      this.self.rb,
    )
  }
  whistle(welcome = false) {
    this.route.reset()
    this.wait = false
    this.called = 3.7
    this.cheer = 0.94
    this.self.awake = 0.745
    this.life.call(welcome)
    this.cooldown = 5
  }
  // The local net takes the same 17 bearings in the goal frame as in the
  // temples. At home sample actual Rapier terrain, including newly built walls.
  avoid(p, bearing, dist, bold) {
    const an = this.self,
      u = an.a.u,
      ray = this.ray,
      s = -Math.sin(bearing),
      c = -Math.cos(bearing)
    const reach = clamp(an.a.maxWalk * 0.91, 1.48, 4.5)
    const input = this.layers[0],
      range = Math.min(reach, dist)
    let last = null
    Object.assign(ray.origin, p)
    // What a hop gets up on is nothing to go around.
    ray.origin.y = Math.max(p.y + 0.08 * u, this.route.ground(p).y + this.route.step + 0.27 * u + 0.01)
    const ignore = this.r.QueryFilterFlags.EXCLUDE_SENSORS
    for (let i = 0; i < rayCount; i++) {
      const x = s * cos[i] - c * sin[i],
        z = c * cos[i] + s * sin[i]
      Object.assign(ray.dir, { x, y: 0, z })
      const hit = this.world.castShape(
        ray.origin,
        rotation(),
        ray.dir,
        this.probe,
        0,
        range,
        false,
        ignore,
        together,
        this.player,
        an.rb,
        this.obstacle,
      )
      const speed = hit?.collider.parent()?.linvel()
      const clear = hit ? clamp(hit.time_of_impact / reach, 0, 1) : 1
      input[i] = clear
      input[i + rayCount] = speed ? clamp(((speed.x * x + speed.z * z) * 0.27) / reach, -clear, 1 - clear) : 0
      if (i === mid) last = hit
    }
    if (!last) {
      this.side = 0
      return 0
    }
    input[34] = clamp(this.turn / (Math.PI / 2), -1, 1)
    input[35] = clamp(dist / reach, 0.08, 1)
    input[36] = clamp(1 - bold + an.speed * 0.033, 0, 1)
    input[37] = this.side || (this.identity.seed % 2 ? 0.48 : -0.48)
    const scores = infer(weights, this.layers)
    this.inferences++
    let index = -1,
      top = -Infinity
    const safe = Math.min(0.56 * reach, 0.065 + an.speed * 0.125)
    for (let i = 0; i < scores.length; i++) {
      const room = input[i + 2] * reach
      if (room < safe) continue
      const rank = scores[i] - ((i - 6) * this.side < 0 ? 0.21 : 0)
      if (rank > top) {
        top = rank
        index = i
      }
    }
    if (index < 0) {
      // Every bearing is blocked. Back away before turning around.
      this.side = this.side || Math.sign(input[16] - input[0]) || 1
      return this.side * Math.PI * 0.73
    }
    this.side = Math.sign(index - 6)
    return (index - 6) * sector
  }

  steer(p, goal, face, go, stop, cap, bold, moving) {
    const pet = this.self,
      a = pet.a,
      range = gap(p, goal)
    const aim = heading(p, go ? goal : face)
    const local = go && !this.blind ? this.avoid(p, aim, range, bold) : 0
    const plan = go && !this.fly && !this.wet && goal.y > this.water && !this.blind
    if (!plan) this.route.reset()
    const suggested = local ? wrap(aim - local) : undefined
    const via = plan ? this.route.toward(p, goal, moving, suggested) : goal
    this.pace = 0
    this.turn = 0
    this.bearing = aim
    const held = this.yielding
    this.yielding = false
    if (!go || !via) return
    if (via !== goal) {
      const bend = gap(p, via)
      this.bearing = heading(p, via)
      this.pace = clamp((bend * 2.8) / a.maxWalk, 0.21, cap)
      // Blend the next stride toward the eye's chosen opening, without
      // cutting a corner or fighting a real reversal out of a dead end.
      if (local && bend > this.route.grid * 0.67) {
        const diff = wrap(this.bearing - suggested)
        if (Math.abs(diff) < 1.32) {
          const nudge = clamp(diff * 0.49, -0.49, 0.49)
          const next = turn(p, this.bearing - nudge, Math.min(bend, 0.44 + 0.25 * a.maxWalk))
          if (this.route.line(this.route.ground(p), next)) {
            this.turn = nudge
            this.guided++
          }
        }
      }
    } else {
      this.turn = local
      if (local) this.guided++
      this.pace = clamp((range - stop * 0.76) * 0.83, 0.19, cap)
    }
    if (plan && this.pace && this.route.crossing(p, this.bearing - this.turn, a.maxWalk * this.pace, bold)) {
      this.pace = 0
      this.yielding = true
      if (!held) this.life.react('surprised')
    }
  }

  /** `studs` says how high they are at a point. Only a body of the smallest bricks is lost among them, and walks on top. */
  useStuds(studs) {
    if (this.self.a.u < 0.2) this.self.studs = studs
  }
  // A body low to the ground hops up what a taller one walks over.
  climb(p) {
    const { route, self: pet, bearing, turn: bend } = this
    const ahead = this.pace > 0 && !this.fly && !this.wet && Math.abs(wrap(bearing - bend - pet.heading)) < 0.5
    const stuck = beached(pet)
    this.rise = ahead && (pet.onFloor || stuck) ? route.ledge(p, bearing - bend, pet.speed) || Number(stuck) * 0.06 : 0
    if (this.rise) this.leap = 0.6
  }
  /**
   * Whether Pip has been on the way for five seconds and is still on the same spot. Where no way is found Pip says so, and waits for
   * one. A wheel that cannot be reached is given up in its own time.
   */
  stalled(p, go) {
    const busy = this.fly || this.wet || this.yielding || this.life.fetch.active || this.route.state === 'blocked'
    if (!go || busy || gap(p, this.mark) > 0.25) {
      this.mark = { x: p.x, z: p.z }
      this.still = 0
    } else this.still += 12 * dt
    return this.still > 5
  }
  /** The same way out as from far off, to go on from there with what Pip was doing. */
  freed(q, yaw) {
    const { life } = this,
      { wantBed } = life
    this.still = 0
    if (life.homebody.active) life.homebody.place()
    else if (this.appear(q, yaw)) life.wantBed = wantBed
  }

  step(q, yaw, moving, others, input) {
    if (this.saddle.active) {
      this.life.tick()
      this.cheer = Math.max(0, this.cheer - dt)
      return this.saddle.drive(input)
    }
    const pet = this.self,
      a = pet.a,
      p = pet.rb.translation(),
      home = this.life.homebody
    if (home.active) {
      if (!home.present(q)) return
      q = home.host(q)
      moving = false
    }
    if (this.stowed) {
      if (this.ticks++ % 18 === 0) this.appear(q, yaw)
      return
    }
    this.life.tick()
    const d = gap(p, q)
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.cheer = Math.max(0, this.cheer - dt)
    this.called = Math.max(0, this.called - dt)
    this.leap = Math.max(0, this.leap - dt)
    const justWet = p.y < this.water + 0.12 * a.u
    if (justWet && !this.wet) this.wet = dt
    if (this.wet && p.y > this.water + 1.8 * a.u) this.wet = 0
    const far = d > 20 || Math.abs(q.y - p.y) > 14
    this.away = far ? this.away + dt : 0
    if ((this.away > 1.62 || p.y < this.water - 4) && (!this.wait || d > 50)) {
      this.stow()
      return
    }
    if (this.ticks % 3 === 0) this.route.advance()
    // Sense ten times a second, drive the hinges every physics step.
    if (this.ticks++ % 12 === 0) {
      const t = this.ticks * dt
      const w = (this.intent = this.life.intend(p, q, yaw, moving, others))
      // Walk out first. A long whistle from outside used to trigger a
      // takeoff straight into the roof while still in the den.
      if (this.wings.length) this.shelterWings(p)
      this.fly = !!w.fly && !this.indoors && !this.tuck
      const stop = w.stop ?? 0.9
      const go =
        !w.hold &&
        !w.bite &&
        (gap(p, w.goal) > stop || (!this.wet && !this.life.clear(p, { ...w.goal, y: w.goal.y + 0.33 })))
      this.steer(p, w.goal, w.face || w.goal, go, stop, w.cap || 0.53, this.life.bold, w.moving || moving)
      // Match the end of the muzzle to a hand, even on the longer
      // dragon body. Leave space behind before taking a backward step.
      if (w.nuzzle && !this.yielding && this.route.state === 'clear') {
        const diff = gap(p, q) - w.nuzzle
        this.turn = 0
        this.bearing = heading(p, q)
        this.pace = Math.abs(diff) < 0.045 ? 0 : clamp((diff * 3.7) / a.maxWalk, -0.29, 0.42)
        if (this.pace < 0 && !this.route.line(this.route.ground(p), turn(p, this.bearing, -0.21))) this.pace = 0
      }
      if (w.bite) {
        this.bearing = w.bite.yaw
        this.pace = w.bite.tilt > 0.54 ? 0 : clamp((w.bite.dist * 3.42) / a.maxWalk, -0.33, 0.4)
      }
      if (w.twist && !go) this.bearing -= w.twist
      this.life.rethinking()
      this.climb(p)
      if (this.stalled(p, go)) return this.freed(q, yaw)
      this.extra = 0.37 * Math.sin(t * 2.83) * Number(this.fly)
    }
    const delta = wrap(this.bearing - this.turn - pet.heading)
    const crab = this.intent.bite?.axis || 0
    const drive = -this.pace * clamp(1 - Math.abs(delta) * 0.65, 0.08, 1)
    const command = {
      x: drive * Math.sin(crab),
      carry: !!this.intent.carry,
      brace: 0.048,
      crouch:
        this.intent.bite?.crouch ??
        (this.life.napping ? crouchRange(a) * (0.77 + 0.048 * Math.sin(this.life.sleepTime * 2.16)) : 0),
      z: drive * Math.cos(crab),
      yaw: this.bearing - this.turn,
      hop: this.rise && this.rise + 0.08,
      leap: this.leap > 0,
      up: this.fly && p.y < q.y + a.stance + 1.66 + this.extra,
      down: !this.fly || p.y > q.y + a.stance + 2.55 + this.extra,
    }
    if (this.intent.rock) {
      const beat = this.life.age / this.life.company.beat
      command.crouch = crouchRange(a) * (0.27 + 0.225 * Math.cos(2 * Math.PI * (beat - 0.08)))
      command.yaw += 0.23 * Math.sin(beat * Math.PI)
    }
    if (this.wet && !this.fly) {
      this.wet += dt
      gaitStep(pet, { paddle: this.wet, surface: this.water, swim: command })
      if (!this.wait && this.wet > 2.8 && q.y > this.water + 0.53 && this.ticks % 33 === 0) {
        if (home.active) home.place()
        else this.appear(q, yaw)
      }
    } else gaitStep(pet, command)
    if (this.wings.length) this.foldWings(pet.fold)
    if (this.life.fetch.held || pet.bite > 0) return
    if (this.cheer > 0.04) pet.jaw = 0.22 + 0.42 * Math.abs(Math.sin(this.cheer * 19))
    else if (!this.wet) pet.jaw *= 0.93
  }
}
