// The pocket tire lives in the same world as player builds. It is a loose
// object, a physical load at the jaw, then a loose object again. No path
// marker awards a catch. Also accepts a real, detached catalog wheel.
import { clamp, gripOffset, wrap, xyz } from './parts.mjs'
import { rotation, rotate, at } from './math.mjs'
import { jawIssue, sightIssue, crouchRange, aboveLoad } from './fit.mjs'
import { support } from './support.mjs'
import { gap, bearing, together } from './wayfinder.mjs'
import { dt } from './course.mjs'

export const tire = { radius: 0.192, half: 0.065, mass: 0.155 }
const zero = xyz(0, 0, 0)
const flat = rotation()
const norm = v => Math.hypot(v.x, v.y, v.z)
function mul(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z,
    z: a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x,
  }
}
function wheelAt(q, yaw, z, y) {
  return xyz(q.x - Math.sin(yaw) * z, q.y + y, q.z - Math.cos(yaw) * z)
}
export class Fetch {
  constructor(home) {
    this.home = home
    this.state = 'idle'
    this.returns = 0
  }
  get held() {
    return !!this.joint
  }
  get active() {
    return this.state !== 'idle'
  }
  get position() {
    if (!this.body?.isValid()) return null
    return this.body.worldCom()
  }
  release(kick = false) {
    const { self, world } = this.home
    if (this.joint) {
      if (this.joint.isValid()) world.removeImpulseJoint(this.joint, true)
      this.joint = null
      Object.assign(self.a, this.unloaded)
      self.support = support(self.a)
      self.bite = 0.21
      if (kick && this.valid()) {
        const p = self.rb.translation(),
          v = this.position,
          f = 0.37 / Math.max(0.12, gap(p, v))
        this.body.setLinvel(xyz((v.x - p.x) * f, 0.24, (v.z - p.z) * f), true)
      }
    }
    this.home.route.reset()
    this.state = 'idle'
  }
  valid() {
    return this.body?.isValid() && (!this.external || this.external.valid())
  }
  clear() {
    this.release()
    if (this.body?.isValid() && !this.external) this.home.world.removeRigidBody(this.body)
    this.body = null
    this.external = null
  }
  launch(q, yaw, pitch = 0) {
    const { world, r, player, self } = this.home
    const { radius, half, mass } = tire
    const hand = wheelAt(q, yaw, 0, 1.19),
      forward = wheelAt(zero, yaw, 1, 0)
    // Never place a wheel through the wall behind the crosshair.
    if (
      world.castShape(
        hand,
        flat,
        forward,
        new r.Ball(radius),
        0,
        0.67,
        true,
        r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        player,
        self.rb,
      )
    )
      return 'Make a little room in front of you.'
    this.clear()
    const origin = wheelAt(q, yaw, 0.645, 1.19)
    const force = clamp(6.2 + pitch * 1.9, 3.6, 7.5)
    const body = world.createRigidBody(
      r.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation(rotation(yaw, 0.33, 0.97))
        .setLinearDamping(0.22)
        .setAngularDamping(0.87)
        .setCcdEnabled(true),
    )
    world.createCollider(
      r.ColliderDesc.roundCylinder(half - 0.019, radius - 0.019, 0.019)
        .setFriction(0.84)
        .setRestitution(0.44)
        .setRestitutionCombineRule(r.CoefficientCombineRule.Max)
        .setMass(mass)
        .setCollisionGroups(together),
      body,
    )
    body.setLinvel(wheelAt(zero, yaw, force, clamp(3.6 + pitch * 4, 1.35, 5.75)), true)
    body.setAngvel(rotate(rotation(yaw), xyz(-10.7, 2.7, 2.1)), true)
    this.begin(body, tire)
    return ''
  }
  use(spare) {
    if (!spare?.valid()) return 'Choose a loose wheel off its axle.'
    this.clear()
    this.external = spare
    this.begin(spare.body, spare)
    return ''
  }
  begin(body, { radius, half, mass }) {
    Object.assign(this, {
      body,
      radius,
      half,
      mass,
      age: 0,
      contact: 0,
      linger: 0,
      missed: 0,
      state: 'chase',
    })
    this.home.wait = false
    this.home.route.reset()
    this.home.called = 0
    this.home.life.react('excited')
  }
  step() {
    if (!this.body) return
    if (!this.valid()) {
      this.clear()
      this.home.life.react('confused', 'The wheel moved.')
      return
    }
    this.age += dt
    if (this.external || this.held) return
    const b = this.body
    if (b.isSleeping() || this.home.ticks % 3) return
    const p = b.translation()
    if (p.y < this.home.water + this.half) {
      const v = b.linvel(),
        step = b.mass() * dt * 3
      b.applyImpulse(
        xyz(
          -v.x * step * 2.4,
          step * clamp((this.home.water + this.half - p.y) * 193 - v.y * 8, 0, 89),
          -v.z * step * 2.4,
        ),
        true,
      )
    } else {
      const near = this.home.floor(p, 0.06, this.radius + 0.13) > p.y - this.radius - 0.033
      b.setLinearDamping(near ? 1.89 : 0.22)
      b.setAngularDamping(near ? 2.94 : 0.87)
    }
  }
  failure(why, look) {
    this.release()
    this.home.life.react(look || 'sheepish', why)
    return { goal: this.position, hold: true }
  }
  // An unloaded jaw may have to turn around sideways to present the
  // gripping edge. A blocked or too-high jaw can investigate but not lift.
  socket() {
    const { a } = this.home.self
    if (!a.jaw) return null
    const offset = gripOffset(a.jaw, this.radius / a.u)
    const v = xyz(offset.x * a.u, offset.y * a.u, offset.z * a.u)
    return { v, offset, offsetYaw: Math.atan2(-v.x, -v.z), reach: Math.hypot(v.x, v.z) }
  }
  attach(s) {
    const { self, world, r } = this.home,
      { rb, a } = self
    const b = this.body,
      extra = this.external
    const w = support(a, [{ ...s.offset, mass: this.mass }])
    if (w.unstable || this.mass > self.baseMass * 0.74)
      return 'That wheel tips me forward. Try a heavier body or a smaller wheel.'
    const p = at(rb.translation(), rb.rotation(), s.v.x, s.v.y, s.v.z)
    const local = b.localCom()
    const align = extra ? extra.axle : flat
    const q = mul(rb.rotation(), align)
    // Test the entire rim before closing. Drop on the near side of a
    // narrow grille rather than pulling an object through the bars.
    const shape = new r.Cylinder(this.half - 0.007, this.radius - 0.008)
    const t = this.position,
      delta = xyz(p.x - t.x, p.y - t.y, p.z - t.z)
    const clear = c => c.parent()?.handle !== b.handle
    if (
      world.castShape(
        t,
        rb.rotation(),
        delta,
        shape,
        0,
        1,
        false,
        r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        this.home.player,
        rb,
        clear,
      )
    )
      return 'The rim is wedged against something.'
    const o = rotate(q, local)
    b.setRotation(q, true)
    b.setTranslation(xyz(p.x - o.x, p.y - o.y, p.z - o.z), true)
    b.setLinvel(rb.linvel(), true)
    b.setAngvel(zero, true)
    this.joint = world.createImpulseJoint(r.JointData.fixed(s.v, align, local, flat), rb, b, true)
    this.joint.setContactsEnabled(false)
    this.unloaded = { mass: a.mass, maxWalk: a.maxWalk, dz: a.dz }
    self.support = w
    const fraction = this.mass / (a.mass + this.mass)
    a.dz += (s.offset.z - a.cm.z) * fraction
    a.mass += this.mass
    a.maxWalk *= clamp(1 - fraction, 0.66, 0.965)
    this.state = 'return'
    this.linger = 0
    this.home.route.reset()
    this.home.life.react('proud')
    return ''
  }
  intent(p, q, bold) {
    const h = this.home,
      { a, rb, design } = h.self
    const toy = this.position,
      s = this.socket()
    if (!toy) return null
    const speed = norm(this.body.linvel())
    if (this.held) {
      const d = gap(p, q),
        rest = s.reach + 0.91
      if (d < rest + 0.31 && Math.abs(p.y - q.y) < a.height + 1 && gap(toy, q) < 1.38 && h.life.clear(toy, q)) {
        this.linger += 0.1
        if (this.linger >= 0.3) {
          this.release(true)
          this.returns++
          h.life.react('proud', '', true)
          h.life.delivered = 3.4
        }
        return { goal: q, hold: true, carry: this.held, twist: s.offsetYaw }
      }
      return {
        goal: q,
        stop: rest * 0.87,
        cap: 0.77 + 0.2 * bold,
        carry: true,
        twist: d < rest + 0.68 ? s.offsetYaw : 0,
      }
    }
    if (this.age < 0.3) return { goal: toy, hold: true }
    const eyes = sightIssue(a)
    if (eyes && this.age > 0.8) return this.failure(eyes, 'confused')
    if (eyes) return { goal: toy, hold: true }
    if (toy.y < h.water + this.half + 0.005 && h.water > p.y - a.stance - 0.36)
      return this.failure('It went for a swim. Throw again from dry land.', 'confused')
    const d = gap(p, toy),
      reach = s?.reach || 0.48
    const close = d < reach + 0.52
    const issue = jawIssue(design, this.radius)
    if (close && issue) return this.failure(issue)
    if (close && aboveLoad(a, this.radius))
      return this.failure('My jaw is too high to reach the wheel. Try a lower one.')
    // Keep trying a blocked doorway. A wheel marooned well above
    // this mouth is a different, recoverable failure.
    if (speed < 0.13 && this.age > 2.5 && toy.y > p.y + a.height && h.route.state === 'blocked')
      return this.failure('I can’t reach that high. Try tossing toward the grass.', 'confused')
    if (this.age > 52 || d > 23) return this.failure('I lost the wheel. Toss it again?', 'confused')
    if (speed > 1.05 || !close) return { goal: toy, stop: reach * 0.9, cap: 0.72 + 0.28 * bold, moving: speed > 0.38 }
    const aim = bearing(p, toy) - s.offsetYaw
    const tilt = Math.abs(wrap(aim - h.self.heading))
    const dist = d - reach
    const crouch = clamp(p.y + s.v.y - toy.y - 0.018, 0, crouchRange(a))
    if (tilt < 0.34 && Math.abs(dist) < 0.1 + a.u * 0.24) {
      h.self.bite = 0.17
      const tip = at(p, rb.rotation(), s.v.x, s.v.y, s.v.z)
      this.contact += 0.1
      if (
        this.contact > 0.19 &&
        gap(tip, toy) < 0.105 + a.u * 0.45 &&
        Math.abs(tip.y - toy.y) < this.radius + a.u * 0.42 &&
        h.life.clear(tip, toy)
      ) {
        const problem = this.attach(s)
        if (problem) return this.failure(problem)
        return { goal: q, hold: true, carry: true }
      }
    } else this.contact = 0
    this.missed += 0.1
    if (this.missed > 4.6) return this.failure('I can’t get my jaw around that wheel.')
    // Short forward or backward settling steps align the actual socket.
    return { goal: toy, bite: { yaw: aim, dist, tilt, crouch, axis: s.offsetYaw } }
  }
}
