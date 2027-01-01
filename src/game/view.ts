import * as THREE from 'three'
import type { Part } from '../core/build.ts'
import type { Character } from '../core/character.ts'
import { carried as aboard, reins } from '../core/person.ts'
import type { Siege } from '../core/siege.ts'
import { headroom, roomAt } from '../core/terrain/rooms.ts'
import type { Machine } from '../core/vehicle.ts'
import { waterHeight } from '../core/water.ts'
import type { Game } from './game.ts'
import { DOWN, Helm } from './helm.ts'
import { Clearance, type Needs as ClearanceNeeds } from './view/clearance.ts'
import { Entrance, type Needs as EntranceNeeds } from './view/entrance.ts'
import { Lens, type Needs as LensNeeds } from './view/lens.ts'
import { LookoutView, takeLoad, Winches, type Needs as LookoutNeeds } from './view/lookout.ts'
import { PetView } from './view/pet.ts'
import { Passing } from './view/passing.ts'
import { Roof, type Needs as RoofNeeds } from './view/roof.ts'
import { beside, stately, wheel, type Needs as ShipNeeds } from './view/ship.ts'
import { Shoulder, type Needs as ShoulderNeeds } from './view/shoulder.ts'
import { Sinking } from './view/sinking.ts'
import { garageShot, lineup, menuShot } from './view/still.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'above'
    | 'board'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'eye'
    | 'fighting'
    | 'figure'
    | 'fly'
    | 'matching'
    | 'plan'
    | 'playing'
    | 'sanctuary'
    | 'sim'
    | 'sling'
    | 'stage'
    | 'toolbox'
    | 'workshop'
    | 'zoom'
  >
> &
  Pick<Game, 'pitch' | 'yaw'> &
  ShipNeeds &
  LookoutNeeds
/** And what its parts need, which it only hands on. */
type Whole = Needs & LensNeeds & ClearanceNeeds & ShoulderNeeds & RoofNeeds & EntranceNeeds

const _v1 = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  spin = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0),
  _e = new THREE.Euler(0, 0, 0, 'YXZ')

/** Where the camera is: behind you, over your machine, in front of the heroes or circling behind the menu. */
export class View {
  readonly game: Needs
  /** When you last looked around, by the game's clock. For a while after that the camera does not settle in behind you. */
  looked = 0
  distance = 4
  readonly lens: Lens
  readonly room: Clearance
  readonly lookout = new LookoutView()
  private readonly winches = new Winches()
  private readonly shoulder: Shoulder
  private readonly roof: Roof
  private readonly entrance: Entrance
  private readonly passing = new Passing()
  private readonly sinking = new Sinking()
  private airy = 0
  private overWing = 0
  private helmUntil = 0
  private readonly helm = new Helm()
  private waterline = 0
  readonly pet = new PetView()
  private cabExit: number | null = null
  menuAngle = 2.5

  constructor(game: Whole) {
    this.game = game
    this.lens = new Lens(game)
    this.room = new Clearance(game)
    this.shoulder = new Shoulder(game, this.room)
    this.roof = new Roof(game, this.room)
    this.entrance = new Entrance(game)
  }
  /** Where the view settles for whoever is at a boat's wheel. */
  wheel(seat: Part) {
    return wheel(this.game, seat)
  }
  camera(dt: number) {
    const c = this.game.stage.camera,
      m = this.game.driver.machine,
      bench = !!m?.seat && !this.game.fly && this.game.sim.garage.bay(m.seat)
    // Only these two leave out what is in front, and no other view may inherit that.
    if (!this.game.board.on && !this.game.above.on) this.game.stage.cut()
    if (this.elsewhere(c, m, bench, dt)) {
      // Back behind somebody it must not go on with a step of long ago.
      this.sinking.rest()
      this.lookout.rest()
      return
    }
    this.settle(m, dt)
    this.follow(m, !!bench, dt)
    this.finish(c, dt, this.width(m), !!m)
  }
  /** Whether another view than the one behind you has the camera. Every one of them belongs in here. */
  private elsewhere(c: THREE.PerspectiveCamera, m: Machine | null, bench: Part | false | null, dt: number) {
    const { dressing, playing, workshop, board, sling, plan, above, sim, fly, figure } = this.game
    if (dressing.mirror) dressing.mirrorShot(c, dt)
    else if (!playing) menuShot(this, c)
    else if (this.game.sanctuary?.traveler.homeCamera() || workshop?.camera(c, dt)) return true
    else if (board.on) board.shot(c)
    else if (sling.on) sling.shot(c)
    else if (plan.on) {
      plan.shot(c)
      figure.root.visible = true
    } else if (above.on) above.shot(c)
    else if (sim.battle?.phase === 'lobby' && !fly) {
      this.entrance.ready(!!sim.battle.entrances)
      lineup(this, c)
    } else if (bench && garageShot(this, c, bench)) {
      this.overWing = 1
      this.cabExit = m!.aboveSeat > 1.65 ? m!.seat!.id : null
    } else return false
    return true
  }
  /** What we ride or hang from, which the view keeps behind as it does behind a machine. */
  private get mount() {
    const me = this.game.sim.character,
      fly = !!me.roost?.riding
    return { me, fly, ride: reins(me), soar: me.gliding }
  }
  /** Comes round behind whatever carries us, once nobody has looked around for a while. */
  private settle(m: Machine | null, dt: number) {
    // A boat can pivot without moving. Follow the bow even when the stern is sliding.
    const afloat = !!m?.marine.length && !m.wheels.length
    if (afloat && (Math.abs(m.steer) > 0.02 || Math.abs(m.speed) > 1.5)) this.helmUntil = this.game.clock + 0.68
    const since = this.game.clock - this.looked
    // A view that has been put somewhere, by a free camera or for a picture, is left where it is.
    if (afloat && m.seat && !this.game.fly && since >= 0) {
      const { yaw, pitch } = this.wheel(m.seat)
      this.helm.turn(m.seat, yaw, this.game.clock < this.helmUntil, since, dt, this.game, pitch)
    } else {
      this.helm.rest()
      if (m?.seat && !afloat && since > 1.4 && Math.abs(m.speed) > 1.5) {
        const v = m.seat.links[0].group.body.linvel(),
          want = Math.atan2(-v.x * Math.sign(m.speed), -v.z * Math.sign(m.speed)),
          e = Math.atan2(Math.sin(want - this.game.yaw), Math.cos(want - this.game.yaw))
        this.game.yaw += e * (1 - Math.exp(-2.6 * dt))
        this.game.pitch +=
          ((m.marine.length ? DOWN : -0.2 - 0.05 * this.towering()) - this.game.pitch) * (1 - Math.exp(-1.5 * dt))
      }
    }
    const { me, fly, ride, soar } = this.mount
    if (!me.saddle && (ride || soar) && this.game.clock - this.looked > 1.4) {
      const e = Math.atan2(Math.sin(me.yaw - this.game.yaw), Math.cos(me.yaw - this.game.yaw))
      this.game.yaw += e * (1 - Math.exp(-2.6 * dt))
      const aim = fly
        ? -0.27 - Math.max(0, me.roost!.eagle.nose) * 0.42
        : me.perch?.riding
          ? this.winches.aim(me.perch.since)
          : -0.24
      this.game.pitch += (aim - this.game.pitch) * (1 - Math.exp((me.perch?.riding ? -3 : -1.6) * dt))
    }
  }
  /** Puts the eye behind whoever or whatever it follows, with nothing solid between. */
  private follow(m: Machine | null, bench: boolean, dt: number) {
    const { sim } = this.game,
      { me, fly, ride, soar } = this.mount
    // Step back far enough to see the balloons.
    const full = m
      ? m.balloons.reduce((s, p) => (p.def.gravity ? s : Math.max(s, sim.vehicles.balloons.get(p.id)?.fill ?? 0)), 0)
      : 0
    this.airy += (full - this.airy) * (1 - Math.exp(-2.5 * dt))
    const aside = this.winches.turn(this.game.clock - this.looked > 1.4 && !this.game.fly ? me.perch : null, dt)
    this.pet.update(this.game, dt)
    _q.setFromEuler(_e.set(this.pet.tilt(this.game.pitch), this.pet.pan(this.game.yaw) + aside, 0, 'YXZ'))
    const back = _v1.set(0, 0, 1).applyQuaternion(_q),
      side = _v2.set(1, 0, 0).applyQuaternion(_q)
    // A tall cage fills the short chase view. Look through the windshield until the seat clears the door.
    if (!bench || this.cabExit !== m?.seat?.id) this.cabExit = null
    if (this.cabExit !== null || this.game.fly) {
      this.passing.rest()
      this.sinking.rest()
    }
    if (this.cabExit !== null && m?.seat) {
      const l = m.seat.links[0]
      sim.bodyPose(l.group, _v3, spin)
      this.game.eye.set(0, 0.94, -0.095).applyQuaternion(l.quat).add(l.pos).applyQuaternion(spin).add(_v3)
    } else if (this.game.fly) this.game.eye.copy(this.game.fly)
    else {
      const focus = _v3.copy(this.game.figure.root.position)
      // Center on the swimmer so the shoulder camera doesn't snag on the hull.
      const swim = me.swimming && !m && !sim.battle && !this.game.toolbox.held
      this.waterline += (Number(swim) - this.waterline) * (1 - Math.exp(-dt * 9))
      const { passing } = this,
        carried = m || this.game.matching.manning ? null : fly ? 'eagle' : ride ? 'worm' : soar ? 'glider' : 'feet',
        wish = (me.saddle ? 8.5 : this.chase(!!m, fly, ride, soar)) * this.game.zoom
      passing.step(
        carried,
        me.saddle?.riding ? 0.69 : fly ? 2.6 : m?.marine.length ? 1.27 : 1.5 - this.waterline * 0.15,
        wish,
        this.distance,
        dt,
      )
      focus.y += passing.high
      // While it still passes over from a glider or a creature it does nothing else.
      const foot = passing.side === 1 && !me.swimming && !me.flying && !me.seat && !aboard(me)
      focus.y += this.above(foot ? me : null, focus, dt)
      // The rear wall shortens the chase camera. Look above the wing until there is room again.
      this.overWing += ((bench ? 1 : 0) - this.overWing) * (1 - Math.exp(-5 * dt))
      if (m) focus.y += this.overWing * THREE.MathUtils.clamp(m.aboveSeat - 0.92, 0.7, 1.3)
      focus.y += 1.6 * stately(this.game)
      if (this.game.matching.manning) {
        ;(sim.match!.rules as Siege).stand(this.game.matching.me, focus)
        focus.y += 3.1
      }
      if (passing.side)
        focus.add(this.shoulder.over(focus, back, side, this.waterline, dt).multiplyScalar(passing.side))
      let want = this.pet.frame(focus, wish + passing.far)
      if (m?.marine.length && !m.aloft) want = beside(this.game, focus, back, this.room.under(focus, back, want))
      // Any other machine indoors is seen from under the roof too: the room's own, and whatever is really over its pilot.
      else if (m && roomAt(sim.terrain.rooms, me.pos))
        want = this.room.under(
          focus,
          back,
          want,
          Math.min(this.roof.pressed(focus, back.y * want, dt), headroom(sim.terrain.rooms, me.pos)),
        )
      else this.roof.rest()
      const stop = this.room.clear(focus, back, want, 0.01)
      if (stop !== null) want = Math.max(m ? 0.3 : 0, stop) // on foot with a wall right behind you, the view is from your own eyes
      this.distance = want < this.distance ? want : this.distance + (want - this.distance) * (1 - Math.exp(-7 * dt))
      this.game.eye.copy(focus).addScaledVector(back, this.distance)
      const wet = sim.terrain.dry
        ? -Infinity
        : waterHeight(this.game.eye.x, this.game.eye.z, sim.time, sim.terrain.roofs) + 0.18
      if (this.game.eye.y < wet) this.game.eye.y = wet
    }
  }
  /** How far the view still is above somebody on foot who has just stepped down, under whatever is over it. */
  private above(foot: Character | null, focus: THREE.Vector3, dt: number) {
    const { sinking } = this
    if (foot) sinking.step(this.game.figure.root.position, foot, dt)
    else sinking.rest()
    return sinking.high && (this.room.clear(focus, UP, sinking.high, 0.01) ?? sinking.high)
  }
  /** How wide to see, in degrees: wider the faster it goes. */
  private width(m: Machine | null) {
    const { me, fly, ride, soar } = this.mount
    return (
      58 +
      (m
        ? Math.min(16, Math.abs(m.speed) * 0.42)
        : fly
          ? Math.min(18, Math.max(0, me.roost!.eagle.speed - 10) * 0.9)
          : soar
            ? 5 + Math.max(0, me.nose) * 6
            : ride
              ? 6
              : 0)
    )
  }
  /** Apply the final field of view after choosing the matching subject and angle. */
  private finish(c: THREE.PerspectiveCamera, dt: number, plain: number, driving: boolean) {
    // A phone held upright would see a mere slit: look wider, so that there is something to either side.
    const fov = this.entrance.shot(
      dt,
      c,
      _q,
      Math.max(plain, Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(0.38 / c.aspect)))),
    )
    if (this.game.sim.worms.lookout) this.lookout.shot(this.game, _q, dt)
    this.lens.ease(c, this.lookout.field(fov, c.aspect), dt)
    c.position.copy(this.game.eye)
    c.quaternion.copy(_q)
    const perch = this.game.sim.character.perch
    if (!this.game.fly && perch?.riding) takeLoad(c, perch.since)
    this.pet.compose(c)
    this.game.figure.root.visible =
      this.cabExit === null && !this.pet.behind(this.game) && (this.game.fly !== null || driving || this.distance > 0.8)
  }
  /** How many meters of a machine stand over the roof of a car, up to three. They would fill the middle of the view. */
  private towering() {
    return THREE.MathUtils.clamp((this.game.driver.machine?.aboveSeat ?? 0) - 2.2, 0, 3)
  }
  /** How far behind you the camera would like to be, in meters. */
  private chase(driving: boolean, fly: boolean, ride: boolean, soar: boolean) {
    if (this.game.sim.battle) return 4.9
    if (this.game.matching.manning) return 5.4
    if (this.game.driver.machine?.marine.length)
      return 10.15 + 8 * stately(this.game) + Math.min(1.2, Math.abs(this.game.driver.machine.speed) * 0.074)
    // A long machine's own tail would hide whoever drives it. Stay clear behind it.
    if (driving)
      return Math.max(6.6, 4.4 + (this.game.driver.machine?.behindSeat ?? 0)) + 0.8 * this.towering() + 3.4 * this.airy
    if (fly) return 15
    if (ride) return 5.6
    if (soar) return 6.8
    // With a piece in hand there is room to see past yourself.
    return this.game.toolbox.held ? 4.6 : 3.7 + this.waterline * 0.38
  }
}
