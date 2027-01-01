import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { BuildWorld, Group, Part } from './build.ts'
import { TALL, type Character, type Person } from './character.ts'
import { carried, pushOn } from './person.ts'
import { q4 } from './build.ts'
import { roostAt, type Eagles, type Roost } from './eagle.ts'
import { perchAt, type Perch } from './rider.ts'
import { Clock, Track } from './track.ts'
import { GRAVITY } from './units.ts'
import { IDLE, type Controls } from './vehicle.ts'
import type { Worms } from './worms.ts'

/** What another player's own computer says about their figure. */
export interface Stance {
  /** Feet; measured from the build they are standing on if there is one. */
  p: [number, number, number]
  v: [number, number, number]
  yaw: number
  grounded?: boolean
  swimming?: boolean
  flying?: boolean
  gliding?: boolean
  /** How far a glider is leaning and nosing down. */
  bank?: number
  nose?: number
  /** Looking up or down, and holding a piece out. */
  pitch?: number
  holding?: boolean
  /** The loose build they stand on, by the number of its group. */
  on?: number
  /** The seat they sit in, and what they are doing with the controls. */
  seat?: number
  controls?: Controls
  /** On a worm: which one, meters behind its head, radians around it, riding or just standing, seconds since the harpoons, and the way they pull. */
  worm?: [n: number, back: number, angle: number, riding: boolean, since: number, steer: number]
  /** On an eagle: which one, meters right of and behind its middle, riding or just standing, seconds since taking the reins, and what they ask for. */
  bird?: [n: number, x: number, z: number, riding: boolean, since: number, steer: number, dive: number, hurry: boolean]
  /** Leaning on a loose build: its group, where, and which way. */
  push?: [group: number, x: number, y: number, z: number, dx: number, dz: number]
}
/** The most that anybody's figure is said to move, in meters a second each way. */
export const FASTEST = 200
/** What there is to say about somebody, to those who only draw them. */
export function stanceOf(
  c: Person & { on?: Group | null; push?: Character['push'] },
  doing: { pitch?: number; holding?: boolean; controls?: Controls; steer?: number },
  worms: Worms,
  eagles: Eagles,
): Stance {
  const cm = (v: number) => Math.round(v * 1000) / 1000,
    // Whoever jumps out of a very fast machine keeps its speed for a moment. Nobody takes more than this from anybody.
    pace = (v: number) => cm(Math.max(-FASTEST, Math.min(FASTEST, v))),
    s: Stance = {
      p: [cm(c.pos.x), cm(c.pos.y), cm(c.pos.z)],
      v: [pace(c.vel.x), pace(c.vel.y), pace(c.vel.z)],
      yaw: cm(c.yaw),
    }
  for (const k of ['grounded', 'swimming', 'flying', 'gliding'] as const) if (c[k]) s[k] = true
  if (doing.holding) s.holding = true
  if (c.gliding) {
    s.bank = cm(c.bank)
    s.nose = cm(c.nose)
  }
  if (doing.pitch) s.pitch = cm(doing.pitch)
  const on = c.on
  // It may have been taken away since the figure took its step. Rapier does not survive being asked about a body that is no more.
  if (on?.body.isValid() && !c.seat) {
    s.on = on.id
    const t = on.body.translation()
    _a.copy(c.pos)
      .sub(t as Vector3)
      .applyQuaternion(q4(on.body.rotation()).invert())
    s.p = [cm(_a.x), cm(_a.y), cm(_a.z)]
  }
  if (c.seat) {
    s.seat = c.seat.id
    if (doing.controls) s.controls = { ...doing.controls }
  }
  if (c.perch) {
    const { back, angle, riding, since, worm } = c.perch
    s.worm = [
      worms.list.indexOf(worm),
      cm(back),
      Math.round(angle * 1e4) / 1e4,
      riding,
      cm(Math.min(since, 3600)), // only the first seconds show
      riding ? (doing.steer ?? 0) : 0,
    ]
  }
  if (c.roost) {
    const { eagle, x, z, riding, since, steer, dive, hurry } = c.roost
    s.bird = [eagles.list.indexOf(eagle), cm(x), cm(z), riding, cm(since), cm(steer), cm(dive), hurry]
  }
  if (c.push) {
    const { group, at, dx, dz } = c.push
    s.push = [group.id, cm(at.x), cm(at.y), cm(at.z), cm(dx), cm(dz)]
  }
  return s
}

const _a = new Vector3(),
  _b = new Vector3(),
  _v = { x: 0, y: 0, z: 0 },
  _weight = { x: 0, y: -75 * GRAVITY, z: 0 }
const near = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
type Spot = { x: number; y: number; z: number }
const away = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/** Meters from where we have somebody to where they may lean on something: an arm, and how far they run before we hear of it. */
const REACH = 4,
  /** And past the middle of a build's furthest piece to where somebody may still stand on it or lean on it. */
  BESIDE = 5
const sizes = new WeakMap<Group, { n: number; r: number }>()
/** Whether a place is at a build, and not somewhere else in the world. How big the build is, is measured again when it has more pieces or fewer. */
function atBuild(g: Group, p: Spot) {
  let size = sizes.get(g)
  if (size?.n !== g.links.size) {
    let r = 0
    for (const l of g.links) r = Math.max(r, l.pos.length())
    sizes.set(g, (size = { n: g.links.size, r }))
  }
  return away(g.body.translation(), p) < size.r + BESIDE
}

/** Another player's figure. It walks on their computer; here it only goes where they say it is. */
export class Other implements Person {
  readonly id: number
  readonly pos = new Vector3()
  readonly prev = new Vector3()
  readonly vel = new Vector3()
  readonly normal = new Vector3(0, 1, 0)
  yaw = 0
  grounded = true
  swimming = false
  flying = false
  gliding = false
  bank = 0
  nose = 0
  landed = 0
  pitch = 0
  holding = false
  /** A single owner's companion. The renderer uses the same astride pose as an eagle. */
  saddle?: { riding: true; bank: number; nose: number }
  seat: Part | null = null
  perch: Perch | null = null
  roost: Roost | null = null
  controls: Controls = IDLE
  /** The seat the host has given them, before it shows. */
  claim: Part | null = null
  /** Which way they haul on a worm. */
  steer = 0
  /** The loose build they stand on. */
  on: Group | null = null
  readonly collider: RAPIER_NS.Collider
  private readonly body: RAPIER_NS.RigidBody
  private readonly build: BuildWorld
  private readonly track = new Track<Stance>()
  /** Their own time, unless the one that speaks for them has a clock already. */
  private readonly clock: Clock
  private readonly own: boolean
  private seen = false

  constructor(build: BuildWorld, id: number, clock?: Clock) {
    const { rapier, physics } = build
    this.build = build
    this.id = id
    this.own = !clock
    this.clock = clock ?? new Clock()
    this.body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -200, 0))
    this.collider = physics.createCollider(
      rapier.ColliderDesc.capsule(TALL.half, TALL.radius).setFriction(0.3),
      this.body,
    )
    build.figures.add(this.collider.handle)
  }
  leave() {
    this.build.figures.delete(this.collider.handle)
    this.build.physics.removeRigidBody(this.body)
  }

  /** They were here, doing this, at time `t`. */
  hear(t: number, s: Stance) {
    if (this.own) this.clock.hear(t)
    const last = this.track.last
    if (last && t - last.t > 1.6 / 30) this.track.add(t - 1 / 30, last.v)
    this.track.add(t, s)
  }

  /** Where a stance is in the world now, with whatever they stand on. */
  private find(s: Stance, out: Vector3) {
    if (s.seat !== undefined) {
      const p = this.build.parts.get(s.seat)
      if (p) out.copy(this.build.worldPose(p.links[0]).pos)
      return !!p
    }
    out.set(...s.p)
    const g = s.on === undefined ? null : this.build.group(s.on)
    if (!g) return s.on === undefined
    out.applyQuaternion(q4(g.body.rotation())).add(g.body.translation() as Vector3)
    return true
  }
  step(dt: number, worms: Worms, eagles: Eagles) {
    if (this.own) this.clock.step(dt)
    this.prev.copy(this.pos)
    this.landed = 0
    const got = this.track.at(this.clock.now)
    if (!got) return
    const [a, b, k] = got,
      s = k < 0.5 ? a : b,
      fell = this.vel.y
    if (this.find(a, _a) && this.find(b, _b)) {
      if (_a.distanceToSquared(_b) > 36) this.pos.copy(k < 0.5 ? _a : _b)
      else this.pos.lerpVectors(_a, _b, k)
    }
    this.vel.set(...a.v).lerp(_a.set(...b.v), k)
    this.yaw = near(a.yaw, b.yaw, k)
    if (!!s.grounded && !this.grounded && this.seen) this.landed = Math.max(0, -fell)
    this.grounded = !!s.grounded
    this.swimming = !!s.swimming
    this.flying = !!s.flying
    this.gliding = !!s.gliding
    this.holding = !!s.holding
    this.bank = (a.bank ?? 0) + ((b.bank ?? 0) - (a.bank ?? 0)) * k
    this.nose = (a.nose ?? 0) + ((b.nose ?? 0) - (a.nose ?? 0)) * k
    this.pitch = (a.pitch ?? 0) + ((b.pitch ?? 0) - (a.pitch ?? 0)) * k
    this.seat = s.seat === undefined ? null : (this.build.parts.get(s.seat) ?? null)
    this.controls = this.seat ? (s.controls ?? IDLE) : IDLE
    this.on = s.on === undefined ? null : this.build.group(s.on)
    const w = s.worm && worms.list[s.worm[0]]
    if (s.worm && w) {
      const [, back, angle, riding, since, steer] = s.worm
      this.steer = steer
      if (this.perch?.worm !== w) {
        this.perch = { worm: w, back, angle, riding, since, heading: 0 }
        w.wait = Math.max(w.wait, 14)
      }
      Object.assign(this.perch, { back, angle, since })
      if (this.perch.riding && !riding) w.wait = 9
      this.perch.riding = riding
      perchAt(this.perch, this.pos, this.normal)
    } else {
      this.perch = null
      this.normal.set(0, 1, 0)
    }
    const e = s.bird && eagles.list[s.bird[0]]
    if (s.bird && e) {
      const [, x, z, riding, since, steer, dive, hurry] = s.bird
      this.roost = { eagle: e, x, z, riding, since, steer, dive, hurry, scramble: false, heading: 0 }
      roostAt(this.roost, this.pos, this.normal)
    } else this.roost = null
    if (this.seat) this.pos.copy(this.build.worldPose(this.seat.links[0]).pos)
    if (!this.seen) {
      this.prev.copy(this.pos)
      this.seen = true
    }
    // Riding on something, they must not shove it about: only their weight counts.
    const solid = !this.seat && !this.on && !carried(this),
      turned = solid !== this.collider.isEnabled()
    if (turned) this.collider.setEnabled(solid)
    _v.x = this.pos.x
    _v.y = this.pos.y + TALL.half + TALL.radius
    _v.z = this.pos.z
    // A jump must not sweep across the island, knocking everything aside at the speed of light.
    if (turned || this.prev.distanceToSquared(this.pos) > 0.25) this.body.setTranslation(_v, true)
    this.body.setNextKinematicTranslation(_v)
    // What they say they stand on or lean on is theirs to say, and where is not: a weight or a shove a long way from the build
    // would be a lever as long, and would fling it out of the world.
    if (this.on?.body.isDynamic() && atBuild(this.on, this.pos)) this.on.body.addForceAtPoint(_weight, this.pos, false)
    const g = s.push && this.build.group(s.push[0])
    if (s.push && g) {
      const [, x, y, z, dx, dz] = s.push,
        at = { x, y, z }
      if (atBuild(g, at) && away(at, this.pos) < REACH) pushOn(g, at, dx, dz, 1.6)
    }
  }
}
