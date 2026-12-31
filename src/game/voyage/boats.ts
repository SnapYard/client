import { steams } from '../../audio/steam.ts'
import { freeBerth, inBerth, pierAt, type Boat } from '../../core/boatyard.ts'
import { findKey } from '../../core/destination.ts'
import { slip, type Pier } from '../../core/terrain/offshore.ts'
import { inTheWay } from '../../core/towing.ts'
import type { Machine } from '../../core/vehicle.ts'
import type { Game } from '../game.ts'
import type { Havens } from '../havens.ts'
import { DOWN } from '../helm.ts'
import { sound, ui } from '../page.ts'
import type { Finds, Found } from './finds.ts'
import type { Passage } from './passage.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<Game, 'builder' | 'clock' | 'driver' | 'kits' | 'setBuilding' | 'sim' | 'together' | 'toolbox' | 'view'>
> &
  Pick<Game, 'pitch' | 'yaw'>

/** The boats at a pier: the one that lies there, a new one put in the water, and getting aboard. */
export class Boats {
  private readonly g: Needs
  private readonly finds: Finds
  private readonly havens: Havens
  private readonly passage: Passage
  /** The boat we are to be seated in as soon as it is there, and the pier that we stand on, if on any. */
  private boarding?: { boat: () => Machine | undefined; pier?: Pier; until: number }
  /** Whether we have asked for a boat, or for one to be let off its jack, and have had no answer yet. */
  private pending = false

  constructor(game: Needs, finds: Finds, havens: Havens, passage: Passage) {
    this.g = game
    this.finds = finds
    this.havens = havens
    this.passage = passage
  }
  /** Whether a boat is on its way to us, so that nothing else is asked for meanwhile. */
  get coming() {
    return this.pending || !!this.boarding
  }
  pier() {
    const g = this.g
    return pierAt(g.sim.terrain.piers, g.sim.character.pos)
  }
  berthed(p = this.pier()): Machine | undefined {
    if (!p) return undefined
    const s = this.g.sim,
      port = (s.character.pos.z - p.z) * p.out < -0.14
    const picks = [inBerth(s, p, port), inBerth(s, p, !port)].filter(
      (m): m is Machine => !!m?.seat && !s.taken(m.seat) && Math.abs(m.speed) < 2.2,
    )
    return picks.find(m => s.build.jacksOf(m.seat!.links[0]).length) ?? picks[0]
  }
  /** What else F is for on a pier: the build aimed at, or a seat within reach. They come before a new boat. */
  elsewhere(boat?: Machine) {
    const g = this.g,
      l = g.builder.aim?.link
    if (l && l.group !== boat?.seat?.links[0].group && g.sim.build.jacksOf(l).length) return true
    const seat = g.driver.nearSeat()
    return !!seat && seat !== boat?.seat
  }
  /** Takes a ship out of its berth: from now on it is a build like any other, and we are at its wheel. */
  embark(it: Found) {
    const g = this.g,
      { berths, build, vehicles } = g.sim,
      key = findKey(it.land.spec, it.find)
    if (this.coming) return
    if (this.finds.locked(it)) {
      sound.deny()
      return
    }
    const ship = berths.of(key)?.ship ?? [],
      steam = steams(ship),
      seat = ship.find(p => p.def.seat),
      helm = seat && build.worldPose(seat.links[0]).pos
    if (!helm) return
    const [left] = inTheWay(g.sim, it.land, g.sim.character)
    g.toolbox.putAway()
    this.pending = true
    g.kits.stamped = ''
    g.together.do({ do: 'take', find: key }, why => {
      this.pending = false
      if (why) return
      this.finds.keep(it, steam)
      this.havens.towed = left && { boat: left.seat!, land: it.land }
      const boat = () =>
        vehicles.machines.find(
          m => m.seat && !g.sim.taken(m.seat) && build.worldPose(m.seat.links[0]).pos.distanceTo(helm) < 1,
        )
      this.boarding = { boat, until: g.clock + 4 }
      this.tryBoard()
    })
  }
  /** F at a boat in its berth: to its wheel, and off its jack first if it stands on one. */
  take(pier: Pier, boat: Machine) {
    const g = this.g,
      seat = boat.seat!
    if (!g.sim.build.jacksOf(seat.links[0]).length) this.board(pier, boat)
    else {
      const port = inBerth(g.sim, pier, true) === boat
      this.pending = true
      g.together.do({ do: 'release', at: [seat.id, 0] }, why => {
        this.pending = false
        if (!why) this.waitToBoard(pier, port)
      })
    }
  }
  request(pier: Pier, boat: Boat) {
    const g = this.g,
      port = freeBerth(g.sim, pier)
    if (port === undefined) {
      ui.toast('Move a boat to free up a berth')
      return
    }
    this.pending = true
    g.kits.stamped = ''
    g.together.do({ do: 'launch', boat, port }, why => {
      this.pending = false
      if (why) return
      if (boat === 'raft') {
        g.setBuilding(true)
        const mark = slip(pier, port),
          me = g.sim.character.pos
        g.yaw = Math.atan2(me.x - mark.x, me.z - mark.z)
        g.pitch = -0.435
        sound.snap(1)
      } else this.waitToBoard(pier, port)
    })
  }
  private waitToBoard(pier: Pier, port: boolean) {
    this.boarding = { boat: () => inBerth(this.g.sim, pier, port), pier, until: this.g.clock + 4 }
    this.tryBoard()
  }
  tryBoard() {
    const wait = this.boarding
    if (!wait) return
    if (this.g.clock > wait.until || (wait.pier && this.pier() !== wait.pier)) {
      this.boarding = undefined
      return
    }
    const m = wait.boat()
    if (m?.seat && !this.g.sim.build.jacksOf(m.seat.links[0]).length) this.board(wait.pier, m)
  }
  private board(p: Pier | undefined, m: Machine) {
    this.boarding = undefined
    if (!m.seat) return
    this.g.driver.enter(m.seat)
    const { yaw, pitch } = this.g.view.wheel(m.seat)
    this.passage.setOff(p)
    // Down on a boat, and to one side of its bow. A ship is seen from beside her bridge at once.
    const ship = pitch !== DOWN
    this.g.yaw = ship ? yaw : yaw - 0.102
    this.g.pitch = ship ? pitch : -0.32
  }
  /** Whoever goes elsewhere no longer waits for a boat. */
  giveUp() {
    this.boarding = undefined
  }
}
