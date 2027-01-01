import { channelOf, type Machine } from '../core/vehicle.ts'
import { waterHeight } from '../core/water.ts'
import { device } from '../ui/device.ts'
import { FADE, StepsBox } from '../ui/steps.ts'
import { achieved, type Check, finished, type Kind, lines, welcome, written } from './first-steps/rules.ts'
import { untouched } from './fresh.ts'
import type { Game } from './game.ts'
import { boards, DRIVE, PILOT } from './names.ts'
import { ISLAND, keysWindow, map, ui, visit } from './page.ts'
import { hasCopies, playYard, realms } from './realm.ts'
import { discover, found, halfway, keepHalfway, openHere, readKits, stored } from './store.ts'
import { lifts } from './touch/aboard.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'fly'
    | 'homeward'
    | 'pilots'
    | 'playing'
    | 'sanctuary'
    | 'sim'
    | 'voyage'
  >
>

/** What the browser keeps of it: how far they are, and then that it is over. */
const KEY = 'first-steps'
/** Seconds that it stays when all is done. */
const LINGERS = 3

/** Shows somebody new to a world how to take a vehicle off its jack, get in, go and get out again, once. What counts and what it says is in `first-steps/rules.ts`. */
export class FirstSteps {
  private readonly g: Needs
  private readonly box = new StepsBox(() => this.skip())
  /** What they have done, or null when there is nothing to show, now or ever again. */
  private done: Set<Check> | null = null
  /** The seats that are up on a jack, and the pieces that was read from. */
  private raised = new Set<number>()
  private read = -1
  /** Whether one of the two has come off its jack while we looked. */
  private dropped = false
  private near: Kind = 'car'
  /** The channel that lifts the plane. */
  private channel = 0
  /** When it begins to fade, once it is over. */
  private ends = Infinity
  /** Whether the browser knows that they have begun, so that another visit goes on from here. */
  private kept = false

  constructor(game: Needs) {
    this.g = game
    if (playYard) return
    const who = welcome({
      island: ISLAND,
      visiting: !!visit,
      over: found(KEY),
      halfway: halfway(KEY),
      fresh: () => this.fresh(),
    })
    if (who === 'seen') discover(KEY)
    else if (who) {
      this.done = who
      map.hold(true)
      ui.add(this.box.root)
    }
  }
  /** Whether they have built nothing anywhere, and found both vehicles where the game put them. Costly where something is saved. */
  private fresh() {
    this.look()
    return (
      realms().length === 1 &&
      !hasCopies(openHere()) &&
      !readKits().length &&
      this.vehicles().every(([m]) => this.raised.has(m.seat!.id)) &&
      untouched(stored.places ?? {}, this.g.sim.build.rapier)
    )
  }
  private kindOf(m: Machine): Kind | null {
    const what = boards(m, this.g.sim.terrain.dry)
    return what === PILOT ? 'plane' : what === DRIVE ? 'car' : null
  }
  private vehicles() {
    return this.g.sim.vehicles.machines.flatMap(m => {
      const kind = m.seat && this.kindOf(m)
      return kind ? [[m, kind] as const] : []
    })
  }
  /** Reads what is on a jack, whenever a piece has changed. */
  private look() {
    const { build } = this.g.sim
    if (this.read === build.revision) return
    const was = this.raised
    this.raised = new Set()
    for (const [{ seat }, kind] of this.vehicles())
      if (build.jacksOf(seat!.links[0]).length) this.raised.add(seat!.id)
      else if (was.has(seat!.id)) {
        this.dropped = true
        this.near = kind
      }
    this.read = build.revision
  }
  update() {
    if (!this.done) return
    const g = this.g
    // One thing at a time: where there is to sail comes after these.
    map.hold(this.teaching)
    if (g.clock > this.ends + FADE) return this.end()
    if (!g.playing) return this.box.hide()
    const m = g.driver.machine,
      kind = m && this.kindOf(m)
    this.look()
    const jacked = !!m?.seat && this.raised.has(m.seat.id)
    if (this.ends === Infinity) this.learn(m, kind, jacked)
    if (this.hidden) return this.box.hide()
    if (g.clock >= this.ends) return this.box.fade()
    this.box.show(
      lines(this.done, {
        vehicles: ISLAND.vehicles,
        touch: device.touch,
        kind,
        jacked,
        near: this.near,
        lift: this.lift(kind === 'plane' ? m : null),
      }),
    )
  }
  /** Notes what has been done since the last frame. */
  private learn(m: Machine | null, kind: Kind | null, jacked: boolean) {
    const done = this.done!,
      v = m?.frameLink.group.body.linvel(),
      more = achieved(done, {
        dropped: this.dropped,
        kind,
        jacked,
        pulling: !!m?.power && m.load > 0.1,
        speed: v ? Math.hypot(v.x, v.z) : 0,
        aloft: !!m?.aloft,
        height: m ? this.height() : 0,
      })
    for (const c of more) done.add(c)
    if (finished(done)) {
      discover(KEY)
      map.hold(false)
      this.ends = this.g.clock + LINGERS
    } else if (more.length || !this.kept) this.keep()
    // Which name the button to get in has, for fingers.
    if (!device.touch || m || !done.has('dropped') || done.has('seated')) return
    const seat = this.g.driver.nearSeat(),
      by = seat && this.g.sim.vehicles.machineOf(seat)
    this.near = (by && this.kindOf(by)) ?? this.near
  }
  private keep() {
    // It may be over in another tab by now.
    if (found(KEY)) this.ends = this.g.clock
    else keepHalfway(KEY, written(ISLAND.id, this.done!))
    this.kept = true
  }
  /** Meters above the ground or the water. */
  private height() {
    const { terrain, time, character } = this.g.sim,
      { x, y, z } = character.pos
    return y - Math.max(terrain.heightAt(x, z), waterHeight(x, z, time, terrain.roofs))
  }
  /** What lifts the plane they sit in. On foot it is still that of the one they flew, as the lines are read once more at the end. */
  private lift(m: Machine | null) {
    // They may have flown it on an earlier visit.
    if (!m && !this.channel) m = this.vehicles().find(([, kind]) => kind === 'plane')?.[0] ?? null
    if (m) this.channel = lifts(this.g, m).main[0] ?? channelOf(m.pads[0])!
    return this.channel
  }
  get teaching() {
    return this.done !== null && this.ends === Infinity
  }
  /** Whether something else has the screen. */
  private get hidden() {
    const g = this.g
    return !!(
      map.isOpen ||
      ui.panelOpen ||
      keysWindow.isOpen ||
      g.board.on ||
      g.fly ||
      g.dressing.mirror ||
      g.homeward.busy ||
      g.sim.courses.run ||
      g.voyage.atLookout ||
      g.sanctuary?.awayFromYard ||
      (g.pilots && g.sim.character.perch) ||
      g.voyage.duty?.talking
    )
  }
  /** Enter, which leaves it, unless the key is for something else on the page. */
  enter() {
    const at = document.activeElement
    if (device.touch || !this.box.up) return
    if (at?.matches('input, textarea, select, button, a, [contenteditable]') || document.querySelector('dialog[open]'))
      return
    this.skip()
  }
  private skip() {
    if (!this.done || this.ends <= this.g.clock) return
    discover(KEY)
    map.hold(false)
    this.ends = this.g.clock
    this.box.fade()
  }
  private end() {
    map.hold(false)
    this.done = null
    this.box.root.remove()
  }
}
