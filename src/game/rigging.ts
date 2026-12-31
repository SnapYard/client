/** A hoist under a builder's hands: its read-out, the pieces of its tray by C, where they go on its rail, and its lever by F. */
import { Color, Vector3 } from 'three'
import type { Part } from '../core/build.ts'
import { PART_BY_ID, type PartDef } from '../core/catalog.ts'
import { level } from '../core/puzzles/hoist.ts'
import { ARM, type Hoist } from '../core/puzzles/hoists.ts'
import { balanceSays, fresh, liftSays, nextKind, playing, touches, verdict } from '../core/puzzles/rig.ts'
import { STUD } from '../core/units.ts'
import { words } from '../ui/device.ts'
import { HoistCard } from '../ui/hoist.ts'
import type { Sailing } from '../ui/sailing.ts'
import type { Game } from './game.ts'
import { sound, ui } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'building'
    | 'driver'
    | 'dust'
    | 'effects'
    | 'figure'
    | 'fly'
    | 'playing'
    | 'sim'
    | 'together'
    | 'toolbox'
    | 'voyage'
    | 'yaw'
  >
>

/** How near a hoist its read-out shows, in meters from its rail or its lever, and how far a piece of its tray is carried before it is forgotten. */
const NEAR = 6.5,
  CARRIED = 40
/** What a piece is called on the card: by its name, without its size. */
const plain = (d: PartDef) => d.name.replace(/\s+\d+×\d+.*$/, '')
const _foot = new Vector3()
const _dim = new Color()
const a = (name: string) => `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`
/** What each outcome is told as, to whoever stands by. Rising says itself. */
const SAID = { short: 'Too little lift', over: 'Too much lift', tilt: 'Out of balance' } as const

export class Rigging {
  private readonly g: Needs
  private readonly card = new HoistCard()
  /** The piece that a hoist last put in hand, and whose it is. */
  private given: { key: string; id: string } | null = null
  /** The hoists that it hears the levers of: those of the world that is loaded now. */
  private heard: unknown = null
  /** Dust that is still to rise: by which hoist, and at what time of its world. */
  private dusty: { hoist: Hoist; at: number; hard: number }[] = []
  constructor(game: Needs) {
    this.g = game
    ui.add(this.card.root)
  }
  private get hoists() {
    return this.g.sim.puzzles.hoists
  }
  /** How far somebody is from a hoist: from its rail or its lever, whichever is nearer. */
  private far(h: Hoist) {
    const p = this.g.sim.character.pos
    return Math.min(p.distanceTo(h.rig.lever), Math.max(0, p.distanceTo(h.at) - (h.spec.rail * STUD) / 2))
  }
  /** The hoists that are still down and near, the nearest first. */
  private get near() {
    return this.hoists.list.filter(h => !h.solved && this.far(h) < NEAR).sort((a, b) => this.far(a) - this.far(b))
  }
  /** The hoist that is still down which somebody builds on, stands at, or holds a piece of: the first of those that there is. */
  get at(): Hoist | undefined {
    const { builder, toolbox, building } = this.g,
      on = building ? builder.aim?.link?.part : undefined,
      aimed = on && this.hoists.rigOf(on),
      [near] = this.near,
      mine = this.given && toolbox.held?.id === this.given.id ? this.hoists.of(this.given.key) : undefined
    return aimed ?? near ?? (mine && !mine.solved && this.far(mine) < CARRIED ? mine : undefined)
  }
  /** Puts a piece of a hoist's tray in hand, as it comes: upright. */
  private give(h: Hoist, id: string) {
    const { toolbox, builder } = this.g,
      color = toolbox.comes(PART_BY_ID.get(id)!, toolbox.held?.color ?? 0)
    toolbox.hold(id, color)
    builder.orientation.reset()
    toolbox.remember()
    ui.setColor(color)
    toolbox.showSlots()
    this.given = { key: h.key, id }
  }
  /** What its tray gives next to whoever holds this. */
  private next(h: Hoist, held?: string) {
    return nextKind(fresh(this.g.sim.build, h.rig), held)
  }
  /**
   * C on the rail of a hoist, or on anything that is on it: the next lifting piece from its tray comes to hand. The first
   * kind that it has some left of, and again the kind after that. Whether the piece pointed at was a hoist's at all.
   */
  copy(part: Part) {
    const h = this.hoists.rigOf(part)
    if (!h) return false
    const next = this.next(h, this.g.toolbox.held?.id)
    if (!next) {
      ui.toast(
        words(
          'Its tray is empty: X takes a piece off the rail',
          'Its tray is empty: Remove takes a piece off the rail',
        ),
      )
      sound.deny()
      return true
    }
    this.give(h, next)
    sound.tick()
    return true
  }
  /** The hoist whose lever is within reach, the nearest where there are two, if it can be pulled now. */
  private get lever() {
    const { sim, driver, fly } = this.g,
      off = (h: Hoist) => sim.character.pos.distanceTo(h.rig.lever)
    if (driver.machine || fly) return undefined
    const [h] = this.hoists.list.filter(h => !h.solved && off(h) < ARM).sort((a, b) => off(a) - off(b))
    return h && !playing(h.rig, sim.time) ? h : undefined
  }
  /** The hoist that somebody on foot stands at, and whether its own lever is within reach: another's may be nearer. */
  private get stand() {
    const { sim, driver, fly } = this.g,
      h = driver.machine || fly ? undefined : this.at
    if (!h || this.far(h) >= NEAR) return undefined
    return { h, reach: sim.character.pos.distanceTo(h.rig.lever) < ARM, laid: fresh(sim.build, h.rig).on.length > 0 }
  }
  /** Points the compass at the lever of the hoist that somebody stands at, once there is something on its rail to try. At the lever there is nothing to point out. */
  guide(compass: Sailing) {
    const at = this.hoists.list.length ? this.stand : undefined
    if (!at?.laid) return false
    const { pos } = this.g.sim.character,
      { x, z } = at.h.rig.lever
    if (!at.reach) compass.set('Lever', Math.hypot(x - pos.x, z - pos.z), Math.atan2(x - pos.x, pos.z - z) + this.g.yaw)
    return true
  }
  /** F at a lever. Whether there was one. */
  pull() {
    const h = this.lever
    if (!h) return false
    this.g.together.do({ do: 'pull', rig: h.key })
    this.g.figure.reach()
    return true
  }
  /** The row of keys, with what a hoist adds to it: its lever, or where that is, and where its pieces come from until one is in hand. */
  prompts(rows: [string, string][]): [string, string][] {
    if (!this.hoists.list.length) return rows
    const h = this.at,
      held = this.g.toolbox.held?.id,
      at = this.stand,
      { lever } = this,
      // Where two stand side by side, it is said whose lever is meant.
      named = (h: Hoist, alone: string, does: string) =>
        h.spec.name && this.near.length > 1 ? `${h.spec.name}: ${does}` : alone
    if (lever) rows = [['F', named(lever, 'Pull the lever', 'pull the lever')], ...rows.filter(([k]) => k !== 'F')]
    // Out of its reach F does nothing, unless something else here has a use for it. Under a finger a key is a button, so there it is only said.
    else if (at && !at.reach && (at.laid || this.g.building) && !rows.some(([k]) => k === 'F'))
      rows = [[words('F', ''), named(at.h, 'At the lever: try it', 'try it at its lever')], ...rows]
    if (!h || !this.g.building) return rows
    const on = this.g.builder.aim?.link?.part,
      aimed = !!on && this.hoists.rigOf(on) === h,
      next = this.next(h, held)
    // On the rail C is the tray's, and says what it gives: nothing, where the only kind left is in hand already.
    if (aimed) {
      const rest = rows.filter(([k]) => k !== 'C')
      return next && next !== held ? [['C', `Get ${a(plain(PART_BY_ID.get(next)!).toLowerCase())}`], ...rest] : rest
    }
    return held && held in h.spec.tray ? rows : [['C', 'On the rail: get a lifting piece'], ...rows]
  }
  /** On a touch screen, at a hoist: how to try what is on its rail when that would raise it, and until then, without one of its pieces in hand, where they come from. */
  touchNext(copying: boolean) {
    const h = this.hoists.list.length ? this.at : undefined,
      held = this.g.toolbox.held?.id
    if (h && !fresh(this.g.sim.build, h.rig).stray && verdict(h.rig) === 'up') return 'Done, then its lever, tries it'
    if (!h || (held && held in h.spec.tray)) return ''
    return copying ? 'Tap the rail to get a lifting piece' : 'Copy, then the rail, gives a lifting piece'
  }
  /** A little dust along the foot of what a hoist has let down, or taken off the floor. */
  private dust() {
    const { sim, effects, dust } = this.g
    this.dusty = this.dusty.filter(({ hoist, at, hard }) => {
      if (sim.time < at) return true
      const { door, right, out } = hoist.rig
      if (!door) return false
      // No light falls on dust, and under a roof its own color would shine.
      _dim.copy(dust).multiplyScalar(0.55)
      const [wide, , thick] = door.size,
        n = Math.max(8, Math.min(100, Math.round(wide * 4.5 * hard)))
      // Many small wisps that run into one another, and no two of a size: a few big ones look like a string of beads.
      for (let i = 0; i < n; i++) {
        const much = hard * (0.5 + Math.random())
        _foot
          .set(door.x, hoist.rig.lever.y + 0.04, door.z)
          .addScaledVector(right, wide * ((i + Math.random()) / n - 0.5))
          .addScaledVector(out, thick / 2 + 0.1 + Math.random() * 0.2)
        effects.puff(_foot, 1, 1.3 * much, _dim, 0.26 * much, 0.4 * much)
      }
      return false
    })
  }
  /** What everybody near is told when a lever has been pulled. */
  private pulled(h: Hoist, outcome: keyof typeof SAID | 'up') {
    const { sim, voyage } = this.g
    if (sim.character.pos.distanceTo(h.at) > 45 || !h.rig.play) return
    // It is let down harder than it leaves.
    for (const [n, after] of touches(outcome, h.spec).entries())
      this.dusty.push({ hoist: h, at: h.rig.play.at + after, hard: n ? 1 : 0.7 })
    if (outcome !== 'up') {
      const { lift, off } = h.rig.play,
        said = outcome === 'tilt' ? balanceSays(h.spec, lift, off) : liftSays(h.spec, lift)
      ui.toast(`${SAID[outcome]}: ${said.toLowerCase()}`, 3.2)
    }
    // Whoever asked for it says so themselves.
    else if (!voyage.folk.some(e => e.quest?.puzzle?.key === h.key)) ui.toast(`${h.spec.name ?? 'It'} is up`, 3.2)
  }
  frame() {
    const { sim, toolbox, playing: on, driver } = this.g
    if (!this.hoists.list.length) {
      this.card.show(null)
      return
    }
    if (this.heard !== this.hoists) {
      this.heard = this.hoists
      this.dusty = []
      this.hoists.listeners.push((h, outcome) => this.pulled(h, outcome))
    }
    this.dust()
    const held = toolbox.held?.id,
      mine = this.given && held === this.given.id ? this.hoists.of(this.given.key) : undefined
    if (!mine) this.given = null
    // The last of a kind has gone onto the rail: the next kind comes to hand, or nothing does. Nor once it is up.
    else if (mine.solved || !(fresh(sim.build, mine.rig).left[held!] > 0)) {
      const next = mine.solved ? undefined : this.next(mine)
      if (next) this.give(mine, next)
      else {
        this.given = null
        toolbox.putAway()
      }
    }
    const h = on && !driver.machine ? this.at : undefined
    this.card.show(
      h
        ? {
            name: h.spec.name ?? 'Hoist',
            load: h.spec.load,
            lift: h.rig.lift,
            verdict: liftSays(h.spec, h.rig.lift),
            enough: h.rig.lift >= h.spec.load && h.rig.lift <= h.spec.most,
            balance: balanceSays(h.spec, h.rig.lift, h.rig.off),
            level: level(h.spec, h.rig.off),
            tray: Object.keys(h.spec.tray).map(id => ({
              name: plain(PART_BY_ID.get(id)!),
              left: h.rig.left[id],
              held: id === toolbox.held?.id,
            })),
          }
        : null,
    )
  }
}
