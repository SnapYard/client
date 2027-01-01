import { Vector3 } from 'three'
import { quay } from '../core/sanctuary.ts'
import { freeBerth } from '../core/boatyard.ts'
import { carried } from '../core/person.ts'
import type { Pier, Offshore } from '../core/terrain/offshore.ts'
import type { Machine } from '../core/vehicle.ts'
import { Sailing } from '../ui/sailing.ts'
import type { Assets } from '../render/assets.ts'
import type { Game } from './game.ts'
import { Errand, type Needs as ErrandNeeds } from './harbor.ts'
import { Havens, type Needs as HavensNeeds } from './havens.ts'
import type { Words } from './hints.ts'
import { map, sound, ui } from './page.ts'
import { SettingOut, type Needs as SettingOutNeeds } from './setting-out.ts'
import { ashore, Trek, type Needs as TrekNeeds } from './trek.ts'
import { Boats, type Needs as BoatsNeeds } from './voyage/boats.ts'
import { Finds, type Found, type LAUNCH, type Needs as FindsNeeds } from './voyage/finds.ts'
import { Passage, type Needs as PassageNeeds } from './voyage/passage.ts'
import type { Needs as PilotNeeds } from './lookout.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'builder'
    | 'building'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'fly'
    | 'lock'
    | 'pilots'
    | 'playing'
    | 'rigging'
    | 'showMap'
    | 'sanctuary'
    | 'sim'
    | 'toolbox'
    | 'view'
    | 'world'
  >
> &
  Pick<Game, 'pitch' | 'yaw'> &
  ErrandNeeds &
  PilotNeeds
/** And what its parts need, which it only hands on. */
type Whole = Needs & TrekNeeds & HavensNeeds & SettingOutNeeds & FindsNeeds & PassageNeeds & BoatsNeeds

type Tips = [string, string][]
type Point = { x: number; z: number }
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** The way to the destinations and what there is to do there. Every pier is in the same simulation. The map shortcut only ever walks to the local jetty. */
export class Voyage {
  private readonly g: Needs
  /** Everybody who lives out here, and what each asks. */
  folk: Errand[] = []
  private readonly compass = new Sailing()
  atLookout = false
  private readonly trek: Trek
  private readonly havens: Havens
  private readonly setOut: SettingOut
  private readonly finds: Finds
  private readonly passage: Passage
  private readonly boats: Boats
  /** The destination that we were last told the name of. */
  private arrived?: Offshore
  constructor(game: Whole) {
    this.g = game
    this.trek = new Trek(game)
    this.havens = new Havens(game)
    this.setOut = new SettingOut(game)
    this.finds = new Finds(game)
    this.passage = new Passage(game)
    this.boats = new Boats(game, this.finds, this.havens, this.passage)
    ui.add(this.compass.root)
    map.onPier = () => this.toPier()
  }
  setup(assets: Assets) {
    const t = this.g.sim.terrain
    this.finds.setup()
    this.havens.setup()
    this.folk = t.offshore.flatMap(o => (o.spec.people ?? []).map(p => new Errand(this.g, o, p, assets)))
    const quests = this.folk.flatMap(e => (e.quest ? [e.quest] : []))
    if (this.g.world.channel) this.g.world.channel.quests = quests
    map.folk = this.folk.map(e => e.who)
    if (this.g.world.finds) this.g.world.finds.taken = this.taken
  }
  /** What has been picked up out here, by key. */
  get taken() {
    return this.finds.taken
  }
  /** Whoever is within reach, to talk to: the nearest, where two stand together. */
  get duty() {
    const p = this.g.sim.character.pos,
      far = (e: Errand) => Math.hypot(e.who.body.pos.x - p.x, e.who.body.pos.z - p.z)
    return this.folk.filter(e => e.close).sort((a, b) => far(a) - far(b))[0]
  }
  toPier() {
    const p = this.passage.local()
    if (!p) return
    this.g.showMap(false)
    this.g.toolbox.putAway()
    this.arrive(p, true)
    sound.tick()
    this.g.lock()
  }
  private arrive(p: Pier, departure = false) {
    const g = this.g,
      c = g.sim.character
    const x = p.x - (departure ? 3.85 : 1.2) * p.out
    g.sim.terrain.ensure(x, p.z, 15)
    c.teleport(new Vector3(x, p.y + 0.07, p.z))
    g.yaw = c.yaw = departure ? (p.out === 1 ? -2.02 : 1.12) : p.out === 1 ? Math.PI / 2 : -Math.PI / 2
    const target = g.sim.terrain.island.sanctuary
    if (departure && !p.land && target && map.tracking) {
      const end = quay(target)
      g.yaw = c.yaw = Math.atan2(x - end.x, p.z - end.z)
      ui.toast('Head for the waterfalls below the red and white beacon.', 4)
    }
    g.pitch = -0.18
    g.view.looked = g.clock
    this.forget()
  }
  /** We are somewhere else now, and no longer on the way anywhere. */
  forget() {
    this.passage.end()
    this.boats.giveUp()
  }
  /** The pier that we stand on. */
  pier() {
    return this.boats.pier()
  }
  /** The boat beside a pier that F is for. */
  berthed(p?: Pier) {
    return this.boats.berthed(p)
  }
  private jacking() {
    return this.g.building && !!this.g.builder.aim?.link
  }
  private pickUp(it: Found) {
    if (it.wear) this.g.dressing.dress(true)
    else if (it.find.berth) this.boats.embark(it)
    else this.finds.keep(it)
  }
  /** What to press here: a row of its own, or what F and P do for a builder, whose row has the keys for a piece. */
  prompts(m: Machine | null): Tips | Words | null {
    const g = this.g,
      c = g.sim.character,
      { offshore, piers } = g.sim.terrain
    if (!(offshore.length || piers.length) || carried(c) || g.fly) return null
    if (g.sanctuary?.entering) return []
    if (m) {
      if (g.sim.terrain.dry || !m.marine.length || m.aloft || m.thrusters.length || m.wheels.length) return null
      if (m.seat && g.sim.build.jacksOf(m.seat.links[0]).length) return null
      const dock = this.passage.near(6.8) ?? this.havens.stairs(true)
      return [
        ['W S', 'Throttle, reverse'],
        ['A D', Math.abs(m.speed) < 2 ? 'Pivot' : 'Steer'],
        ['Space', 'Brake'],
        ['F', (dock || g.sanctuary?.stepOff()) && Math.abs(m.speed) < 4 ? 'Step ashore' : 'Get out'],
        ['R', 'Flip upright'],
      ]
    }
    const sanctuary = g.sanctuary?.hint()
    if (sanctuary) return [['F', sanctuary]]
    const duty = this.duty
    if (duty)
      return [['F', duty.state === 'ready' ? 'Claim reward' : `Talk to ${duty.who.spec.short ?? duty.who.spec.name}`]]
    const find = this.finds.near()
    if (find) return this.finds.locked(find) ? null : [['F', find.wear ? 'Open wardrobe' : find.find.take]]
    const empty = !g.toolbox.held && !g.toolbox.kit,
      builds = !empty || this.jacking(),
      // A swimmer at the edge climbs out, whatever else is there.
      out = !c.swimming
        ? ''
        : this.passage.near(4.5)
          ? 'Climb onto pier'
          : this.havens.stairs(false)
            ? 'Climb the stairs'
            : ''
    if (c.swimming && !builds) {
      const F = out || (g.driver.nearSeat() ? 'Board boat' : '')
      return [...(F ? ([['F', F]] as Tips) : []), ['Space', 'Swim faster']]
    }
    const p = this.pier(),
      boat = empty ? this.boats.berthed(p) : undefined
    if (!p || !empty || this.boats.elsewhere(boat)) return out ? { F: out } : null
    const open = freeBerth(g.sim, p) !== undefined,
      raised = boat?.seat && g.sim.build.jacksOf(boat.seat.links[0]).length,
      F = out || (raised ? 'Launch boat' : boat ? 'Board boat' : open ? 'Sail now' : '')
    if (builds) return { F, P: raised ? 'Save boat' : 'My builds' }
    const options: Tips = [[F && 'F', F || 'Both berths in use']]
    if (raised) return [...options, ['P', 'Save boat'], ['Tab', 'Find a piece']]
    if (open) {
      options.push(['H', 'Build a boat'])
      for (const { key, name } of this.finds.fleet) options.push([key, `Sail ${name}`])
    }
    options.push(['P', 'My builds'])
    return options
  }
  use(key: 'F' | 'H' | (typeof LAUNCH)[number]) {
    const g = this.g,
      c = g.sim.character
    if (g.driver.machine || g.fly || carried(c)) return false
    if (key === 'F' && g.sanctuary?.use()) return true
    if (key === 'F' && this.duty?.meet()) return true
    const find = key === 'F' && this.finds.near()
    if (find) {
      this.pickUp(find)
      return true
    }
    // To a builder aiming at a piece, G is the jack.
    const own = key !== 'F' && key !== 'H',
      mine = own && !(key === 'G' && this.jacking()) ? this.finds.fleet.find(b => b.key === key) : undefined
    if (own && !mine) return false
    const edge = this.passage.near(4.5),
      stairs = this.havens.stairs(false)
    if (c.swimming && (edge || stairs) && key === 'F') {
      if (edge) this.arrive(edge)
      else this.havens.land(stairs!)
      return true
    }
    const pier = this.pier()
    if (!pier || g.toolbox.kit || g.toolbox.held) return false
    if (this.boats.coming) return true
    const boat = this.boats.berthed(pier)
    if (key === 'F' && this.boats.elsewhere(boat)) return false
    if (boat?.seat && key !== 'F' && g.sim.build.jacksOf(boat.seat.links[0]).length) return false
    if (boat?.seat && key === 'F') this.boats.take(pier, boat)
    else this.boats.request(pier, key === 'H' ? 'raft' : (mine?.id ?? 'launch'))
    return true
  }
  /** Whether U is for a boat here and now, as `use` has it: the second of those whose plans were found. */
  get calls() {
    const g = this.g
    if (g.driver.machine || g.fly || carried(g.sim.character) || g.toolbox.kit || g.toolbox.held) return false
    const pier = this.pier()
    if (!pier || !this.finds.fleet.some(b => b.key === 'U')) return false
    const seat = this.boats.berthed(pier)?.seat
    return !!this.boats.coming || !(seat && g.sim.build.jacksOf(seat.links[0]).length)
  }
  /**
   * How whoever gets out of this boat now steps ashore, if there is a pier or stairs to step onto. It is asked while they still sit in
   * her, as the prompt was, and done once they have stood up: they stand up to one side, which may be the side away from the pier.
   */
  landing(m: Machine) {
    if (!m.marine.length || Math.abs(m.speed) > 4) return
    const arrival = this.g.sanctuary?.stepOff()
    if (arrival) return arrival
    const p = this.passage.near(6.8),
      stairs = this.havens.stairs(true)
    return p ? () => this.arrive(p) : stairs ? () => this.havens.land(stairs) : undefined
  }
  /** The messages a place gives once: on first setting out, and on landing. */
  private greet(land: Offshore | undefined, quiet: boolean) {
    const g = this.g,
      here = g.sim.character.pos,
      home = this.passage.home
    if (land && this.arrived !== land && !ui.toasting) {
      const stop = land.pier ?? land.landing,
        at = stop && range(here, stop) < 20 ? `  ·  ${stop.name}` : ''
      ui.toast(land.spec.name + at, 3)
      this.arrived = land
    }
    if (g.sim.terrain.dry ? ashore(here) : home && range(here, home) < 30) this.arrived = undefined
    this.setOut.tell(quiet, home, () => this.passage.near(6.8) === home)
  }
  /** On foot on a destination the compass leads to the next thing to find. */
  private seek(land: Offshore) {
    const g = this.g,
      c = g.sim.character,
      next = this.finds.next(land)
    if (!next || c.flying || c.gliding || this.finds.near()) return
    // Full hands are busy until whoever asked for a puzzle here has been thanked: then a builder is led on, piece in hand or not.
    if ((g.toolbox.held || g.toolbox.kit) && this.folk.some(e => e.busying(c.pos))) return
    const { goal } = next,
      way = this.havens.onFoot(land, c.pos, { x: goal.x, y: 1.8, z: goal.z }),
      to = way ?? goal
    this.compass.set(
      way?.name ?? next.find.guide,
      way?.meters ?? range(c.pos, goal),
      Math.atan2(to.x - c.pos.x, c.pos.z - to.z) + g.yaw,
    )
  }
  update(dt: number) {
    // What is heard of a treasure goes with it.
    if (sound.tides && sound.tides.emptied !== this.finds.bare) sound.tides.emptied = this.finds.bare
    const g = this.g,
      t = g.sim.terrain,
      c = g.sim.character,
      m = g.driver.machine
    if (!t.piers.length && !t.landings.length) return
    if (map.isOpen) map.nearCoast(this.passage.local() !== null)
    this.boats.tryBoard()
    this.finds.wish()
    this.compass.root.hidden = true
    this.atLookout = false
    const visible = !!(
      g.playing &&
      !g.fly &&
      !ui.panelOpen &&
      !map.isOpen &&
      !g.board.on &&
      !g.dressing.mirror &&
      !g.sim.courses.run
    )
    for (const e of this.folk) e.update(dt, visible)
    if (!visible || this.folk.some(e => e.talking)) return
    const here = c.pos,
      land = t.offshore.find(o => range(here, o) < 110 || (o.pier && range(here, o.pier) < 13))
    this.passage.pass(here, land)
    this.havens.visit(here)
    this.finds.walkedOff(here)
    this.havens.tell()
    // An invitation from a friend, or anything else that is being said, is not talked over.
    this.greet(land, !ui.toasting && !g.toolbox.held && !g.toolbox.kit)
    this.point(land, m)
  }
  /**
   * Who has the compass, where more than one wants it. The first of these that has something to point at gets it:
   *   1. The lever of the hoist that somebody stands at.
   *   2. Whoever out here has asked something of us, and the rings or the puzzle that go with it.
   *   3. On a dry island the harpoons and the trail, which has no mountain at sea.
   *   4. On foot on a destination, the next thing to find there.
   *   5. In a boat, the way out of a dock, and a harbor that its skipper has not been in yet, which says so as well.
   *   6. The mountain at sea. Unless the player has asked the map for it, it is not pointed at from a destination, nor on the way back
   *      from one. Within reach of its own pier it always is.
   *   7. The pier that they are bound for.
   * So the mountain never takes the place of what somebody is doing. Something new that wants the compass gets its line here.
   */
  private point(land: Offshore | undefined, m: Machine | null) {
    const g = this.g,
      t = g.sim.terrain,
      c = g.sim.character,
      mountain = () =>
        !!g.sanctuary?.guide(this.compass, map.tracking && (map.asked || !(land || (m && this.passage.homeward))))
    if (g.rigging.guide(this.compass)) return
    if (this.folk.some(e => e.guide(this.compass, m, this.havens))) return
    if (t.dry) {
      if (g.pilots?.guide(g, this.compass)) {
        this.atLookout = true
        return
      }
      if (land && !m && !c.perch) this.seek(land)
      this.trek.guide(this.compass, land, m)
      return
    }
    if (!m && !c.roost?.riding) {
      this.passage.end()
      if (land) this.seek(land)
      if (this.compass.root.hidden) mountain()
      return
    }
    this.passage.guide(this.compass, this.havens, land, m, mountain)
  }
}
