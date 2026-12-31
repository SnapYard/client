import * as THREE from 'three'
import type { Act } from '../core/act.ts'
import type { Link, Part } from '../core/build.ts'
import { def } from '../core/catalog.ts'
import { carried } from '../core/person.ts'
import { channelOf, IDLE, type Machine, type Vehicles } from '../core/vehicle.ts'
import { seatFor } from '../core/vehicle/boarding.ts'
import { words } from '../ui/device.ts'
import type { Game } from './game.ts'
import { keysWindow, sound, ui } from './page.ts'
import type { Needs as PilotNeeds } from './lookout.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<Game, 'builder' | 'kits' | 'pilots' | 'rigging' | 'sim' | 'together' | 'toolbox' | 'view' | 'voyage'>
> &
  Pick<Game, 'fly' | 'pitch' | 'yaw' | 'zoom'> &
  PilotNeeds

/** Milliseconds: a shorter press is a tap, a longer one is a hold. */
const TAP = 220

/** Our machine: getting in and out, its channels and its flying keys. Also getting on and off worms and eagles. */
export class Driver {
  readonly game: Needs
  machine: Machine | null = null
  /** A press on a channel with balloons and boosters, until it turns out to be a tap or a hold. */
  private tapping: { n: number; at: number } | null = null
  /** The jacks that we have asked to be taken away, by id. A visitor still sees them until the owner's answer is here. */
  private going: number[] | null = null

  constructor(game: Needs) {
    this.game = game
  }

  /** Machines are worked out afresh when their pieces change. This finds ours again, or stands us up if its seat has gone. */
  refresh() {
    const { sim } = this.game,
      was = this.machine
    if (this.machine && (!this.machine.seat || !sim.build.parts.has(this.machine.seat.id))) {
      this.machine = null
      sim.character.stand()
    }
    if (this.machine) {
      const seat = sim.build.parts.get(this.machine.seat!.id)!
      this.machine = sim.vehicles.machineOf(seat)
      if (this.machine) {
        this.machine.occupied = true
        if (sim.character.seat !== seat) sim.character.sit(seat)
      }
    }
    if (was && !this.machine) {
      this.tapping = null
      keysWindow.toggle(false)
    }
  }
  walkIn() {
    const { sim, toolbox, fly } = this.game,
      c = sim.character
    if (this.machine || fly || c.flying || carried(c) || c.gliding || toolbox.held || toolbox.kit) return null
    const bench = sim.garage.at(c.pos)
    return bench ? { bench, seat: sim.garage.parked(bench), clear: sim.garage.clearOfLift(bench, c.pos) } : null
  }
  buildInBay(buggy = false) {
    const visit = this.walkIn()
    if (!visit || visit.seat) return false
    this.game.kits.stamped = ''
    this.game.together.do({ do: 'assemble', bench: visit.bench.id, car: buggy ? 'buggy' : 'roadster' })
    return true
  }
  use() {
    if (this.machine) {
      this.leave()
      return
    }
    const c = this.game.sim.character,
      p = c.perch,
      r = c.roost
    if (r?.riding) {
      this.game.sim.eagles.release(c)
      sound.tick()
      return
    }
    if (r) {
      if (this.game.sim.eagles.mount(c)) {
        this.game.view.looked = -9
        sound.flap()
      } else {
        ui.toast('Somebody else has the reins')
        sound.deny()
      }
      return
    }
    if (p?.riding) {
      this.game.sim.worms.release(c)
      sound.pull()
      return
    }
    if (p) {
      if (this.game.sim.worms.mount(c)) this.game.view.looked = -9
      else {
        ui.toast('Walk to the front of the worm to ride it')
        sound.deny()
      }
      return
    }
    if (this.game.pilots?.canBeat(this.game)) {
      this.game.together.do({ do: 'drum' })
      return
    }
    if (this.game.voyage.use('F') || this.game.rigging.pull()) return
    const bay = this.walkIn()
    if (bay) {
      if (bay.seat) this.enter(bay.seat)
      else this.buildInBay()
      return
    }
    const l = this.game.builder.aim?.link
    if (l && this.game.sim.build.jacksOf(l).length) {
      this.down(l, { do: 'release', at: [l.part.id, l.index] })
      return
    }
    const seat = this.nearSeat()
    if (seat) this.enter(seat)
  }
  nearSeat(): Part | null {
    const { sim, builder } = this.game
    return seatFor(sim, sim.character.pos, builder.aim?.link)
  }
  enter(seat: Part) {
    const m = this.game.sim.vehicles.machineOf(seat)
    if (!m) return
    if (this.game.sim.taken(seat)) {
      ui.toast('Somebody else is driving that')
      sound.deny()
      return
    }
    m.occupied = true
    m.controls = { ...IDLE }
    this.machine = m
    this.game.fly = null
    this.game.zoom = 1
    this.game.sim.character.sit(seat)
    this.game.view.looked = -9
    sound.tick()
  }
  /** Gets out: onto a pier or a shore that a boat is at, unless `ashore` says not to. */
  leave(ashore = true) {
    if (!this.machine) return
    this.tapping = null
    keysWindow.toggle(false)
    const before = this.machine,
      land = ashore ? this.game.voyage.landing(before) : undefined
    this.game.sim.vehicles.vacate(this.machine)
    this.machine = null
    // Clear the pontoon while staying close enough to climb back aboard.
    this.game.sim.character.stand(before.marine.length ? 2.25 : undefined)
    land?.()
    this.game.zoom = 1
  }
  /** Asks for a build to be let down off its jacks, once: a second press while they are on their way out does nothing. */
  down(l: Link, a: Act, then?: () => void) {
    const jacks = this.game.sim.build.jacksOf(l).map(j => j.id)
    if (jacks.some(id => this.going?.includes(id))) return
    this.going = jacks
    this.game.together.do(a, why => {
      if (why) this.going = null
      else then?.()
    })
  }
  service(paint = false) {
    const seat = this.machine?.seat
    if (!seat) return
    const { sim } = this.game,
      bay = sim.garage.bay(seat)
    if (!bay && !paint && sim.build.jacksOf(seat.links[0]).length) {
      this.down(seat.links[0], { do: 'release', at: [seat.id, 0] })
      return
    }
    if (!bay) {
      if (!paint) ui.toast('Park inside a garage to use the lift')
      return
    }
    const at = { do: 'service', seat: seat.id, bench: bay.id } as const
    if (!paint && sim.build.jacksOf(seat.links[0]).length) {
      this.down(seat.links[0], { ...at, action: 'lower' }, () => {
        const spot = sim.garage.spot(bay)
        if (spot) this.game.yaw = new THREE.Euler().setFromQuaternion(spot.quat, 'YXZ').y
        this.game.pitch = -0.21
        this.game.view.looked = -9
        // What has balloons is steered with the stick, and has no pedals.
        ui.toast(
          words('W to drive out', this.machine?.balloons.length ? 'Stick forward to drive out' : 'Gas to drive out'),
        )
      })
      return
    }
    this.game.together.do({ ...at, action: paint ? 'paint' : 'repair' }, why => {
      if (!why && paint) sound.snap(1)
    })
  }
  flip() {
    const m = this.machine
    if (m?.seat) this.game.together.do({ do: 'flip', seat: m.seat.id })
  }
  /** Up or away, all together. */
  balloons(m: Machine) {
    if (!m.balloons.length && !m.pads.length) {
      ui.toast('No balloons, antigravity or hover pads on this one')
      sound.deny()
      return
    }
    this.pressed(m, null)
  }
  /** Shown here at once; when visiting, the island's owner is told as well. Lift that a roof keeps off only says why. */
  private pressed(m: Machine, n: number | null) {
    const { vehicles } = this.game.sim,
      moved = vehicles.press(m, n ?? undefined),
      refused = (why: string) => {
        ui.toast(why)
        sound.deny()
      }
    if (moved?.why) return refused(moved.why)
    // The owner decides. Lift that went up here and may not there comes down again.
    void this.game.together.guest?.ask({ do: 'press', seat: m.seat!.id, n }).then(why => {
      if (!why || !moved?.up) return
      vehicles.lower(m, n ?? undefined)
      refused(why)
    })
    this.lifted(m, moved)
  }
  /** The balloons, the antigravity and the hover pads of one channel, on or off, and nothing else on it. */
  lift(m: Machine, n: number) {
    this.pressed(m, n)
  }
  /** Boosters fire while the key is held, motors turn, balloons go up or away, hover pads switch on or off. */
  channel(m: Machine, n: number) {
    if (![...m.thrusters, ...m.balloons, ...m.pads, ...m.motors].some(p => channelOf(p) === n)) {
      ui.toast(`Nothing on channel ${n}`)
      return
    }
    const v = this.game.sim.vehicles
    v.reverse(m, n)
    if (this.game.together.guest && m.motors.some(p => channelOf(p) === n))
      void this.game.together.guest.ask({ do: 'reverse', seat: m.seat!.id, n })
    // Boosting must not fold the balloons that are holding you up.
    if (v.shared(m, n)) this.tapping = { n, at: performance.now() }
    else if ([...m.balloons, ...m.pads].some(p => channelOf(p) === n)) this.pressed(m, n)
  }
  releaseChannel(n: number) {
    const t = this.tapping
    if (t?.n !== n) return
    this.tapping = null
    if (this.machine && performance.now() - t.at <= TAP) this.pressed(this.machine, n)
  }
  assign(n: number) {
    const p = this.game.builder.aim?.link?.part
    if (!p || channelOf(p) === undefined) {
      ui.toast('Point at a booster, balloon, antigravity core, hover pad or motor to set its channel')
      sound.deny()
      return
    }
    this.game.sim.build.setChannel(p, n)
    if (this.game.together.guest) this.game.together.do({ do: 'channel', id: p.id, n })
    sound.tick()
    const m = this.game.sim.vehicles.machineOf(p)
    ui.toast(
      m && this.game.sim.vehicles.shared(m, n)
        ? `Channel ${n}: tap for lift, hold for the rest`
        : `${p.def.name} is on channel ${n}`,
    )
  }
  private lifted(m: Machine, moved: ReturnType<Vehicles['press']>) {
    if (!moved) return
    if (moved.pads) return this.hovers(m, moved.up, moved.weight)
    const { up, lift, weight } = moved,
      n = Math.ceil((weight * 1.1 - lift) / def('balloon').lift!),
      cores = m.balloons.every(p => p.def.gravity)
    if (m.balloons.some(p => p.def.gravity)) sound.hum(up)
    if (!cores) sound.hiss()
    if (up && this.game.sim.build.jacksOf(m.seat!.links[0]).length)
      ui.toast(`${cores ? 'Antigravity on' : 'Balloons up'}. Drop it off the jack to fly`)
    else if (up && lift < weight && m.balloons.reduce((s, p) => s + p.def.lift!, 0) >= weight)
      ui.toast('These only slow the fall. Use the others too to rise')
    else if (up && lift < weight)
      ui.toast(
        `Too heavy to fly. ${n} more large ${cores ? 'antigravity core' : 'balloon'}${n > 1 ? 's' : ''} would do it`,
      )
  }
  /** The hover pads went on or off. */
  private hovers(m: Machine, up: boolean, weight: number) {
    sound.hum(up)
    if (!up) return
    const load = m.pads.reduce((s, p) => s + (p.up ? p.def.hover!.load : 0), 0),
      n = Math.ceil((weight - load) / def('hover-pad').hover!.load)
    if (this.game.sim.build.jacksOf(m.seat!.links[0]).length) ui.toast('Hover pads on. Drop it off the jack')
    else if (weight > load) ui.toast(`Too heavy for its pads. ${n} more large one${n > 1 ? 's' : ''} would carry it`)
  }
  /** Adds a channel to the flying key being set, or takes it off: the automatic choice stays beside the first number. Null brings that choice back alone. */
  setKey(n: number | null) {
    const m = this.machine!,
      seat = m.seat!,
      key = keysWindow.key!,
      channels = n === null ? [] : this.game.sim.vehicles.keyWith(m, key, n)
    this.game.sim.build.setKey(seat, key, channels)
    if (this.game.together.guest) void this.game.together.guest.ask({ do: 'key', id: seat.id, key, channels })
    sound.tick()
  }
}
