import { Vector3 } from 'three'
import { boatKit, foundBoat, marineKit, type Boat } from '../../core/boatyard.ts'
import { findKey, type FindSpec } from '../../core/destination.ts'
import { prizes } from '../../core/prizes.ts'
import { roomAt } from '../../core/terrain/rooms.ts'
import type { Offshore } from '../../core/terrain/offshore.ts'
import { words } from '../../ui/device.ts'
import type { Game } from '../game.ts'
import { sound, ui, wardrobe } from '../page.ts'
import { discover, found } from '../store.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'effects' | 'kits' | 'sim' | 'together' | 'toolbox'>>

type Point = { x: number; z: number }
/** The keys that put found boats in the water, in the order that their finds are in. */
export const LAUNCH = ['G', 'U'] as const
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export type Found = { land: Offshore; find: FindSpec; wear?: boolean }

/** What there is to find at the destinations: what is within reach, what we have taken, and what of it is left. */
export class Finds {
  private readonly g: Needs
  /** What has been picked up, by key, and the outfit that was just taken, until its finder walks away. */
  readonly taken = new Set<string>()
  private outfit?: Found
  /** The rooms that had something to find and have nothing left, by key. */
  bare: ReadonlySet<string> = new Set()
  /** What the world's owner was last told that we have still to take, and when to say it again. */
  private wished = ''
  private wishAt = 0

  constructor(game: Needs) {
    this.g = game
  }
  setup() {
    for (const o of this.g.sim.terrain.offshore)
      for (const f of o.spec.finds ?? []) if (found(findKey(o.spec, f))) this.taken.add(findKey(o.spec, f))
    this.bare = this.emptied()
  }
  /** The found builds that float, with the key that puts each in the water. */
  get fleet() {
    const s = this.g.sim,
      all: { key: string; name: string; id: Boat; ours: boolean }[] = []
    for (const o of s.terrain.offshore)
      for (const f of o.spec.finds ?? []) {
        const id = foundBoat(o.spec.id, f.id),
          kit = f.build && boatKit(s, id)
        // Each keeps its key, whichever of them is found first.
        if (kit && marineKit(kit) && all.length < LAUNCH.length)
          all.push({ key: LAUNCH[all.length], name: f.build!.name, id, ours: this.taken.has(findKey(o.spec, f)) })
      }
    return all.filter(b => b.ours)
  }
  private emptied() {
    const { rooms, offshore } = this.g.sim.terrain,
      had = new Set<string>(),
      left = new Set<string>()
    for (const o of offshore)
      for (const f of o.spec.finds ?? []) {
        const key = roomAt(rooms, o.spot(f))?.room.key
        if (!key) continue
        had.add(key)
        if (!this.taken.has(findKey(o.spec, f))) left.add(key)
      }
    return new Set([...had].filter(k => !left.has(k)))
  }
  /** The thing to pick up that is within reach, or the outfit just taken, to try on. */
  near(): Found | undefined {
    const g = this.g,
      c = g.sim.character
    if (c.gliding) return
    const land = g.sim.terrain.offshore.find(o => range(c.pos, o) <= 100)
    if (!land) return
    const close = (f: FindSpec, p = land.spot(f)) => Math.abs(c.pos.y - p.y) < 1.92 && range(c.pos, p) < 3.44,
      there = (f: FindSpec, beside = false, key = findKey(land.spec, f)) =>
        !this.taken.has(key) && (g.sim.berths.offered(key, c.pos, beside) ?? close(f)),
      // Whatever has its mark here comes first. A ship is also there for whoever stands beside the ship itself.
      find = land.spec.finds?.find(f => there(f)) ?? land.spec.finds?.find(f => there(f, true))
    // Whoever came from a puzzle with a piece still in hand can take what it opened. The wardrobe waits for empty hands.
    if (find) return { land, find }
    if (g.toolbox.held || g.toolbox.kit) return
    return this.outfit && this.outfit.land === land && close(this.outfit.find) ? this.outfit : undefined
  }
  /** The outfit just taken is no longer offered to whoever has walked away from where it was. */
  walkedOff(here: Point) {
    if (this.outfit && range(here, this.outfit.land.spot(this.outfit.find)) > 4) this.outfit = undefined
  }
  /** Whether a ship in a berth is shut in there: its puzzle comes first. */
  locked({ land, find }: Found) {
    const { berths } = this.g.sim,
      b = berths.of(findKey(land.spec, find))
    return !!b && !berths.open(b)
  }
  /** Tells the world's owner which ships in berths we have still to take. One lies there for as long as anybody has. */
  wish() {
    const { sim, together, clock } = this.g,
      { guest } = together,
      { list } = sim.berths
    if (!list.length || (guest && !sim.build.copied)) return
    const all = list.map(b => !this.taken.has(b.key))
    if (!guest) {
      list.forEach((b, n) => sim.berths.want(0, b.key, all[n]))
      return
    }
    // Said again now and then: whoever comes back after a break in the line is somebody new to the host.
    const said = all.join()
    if (said === this.wished && clock < this.wishAt) return
    this.wished = said
    this.wishAt = clock + 20
    list.forEach((b, n) => void guest.ask({ do: 'want', find: b.key, on: all[n] }))
  }
  keep({ land, find }: Found, horn = false) {
    const key = findKey(land.spec, find)
    let text = ''
    if (find.build) {
      const kit = boatKit(this.g.sim, foundBoat(land.spec.id, find.id))!
      const saved = this.g.kits.gain(`found-${land.spec.id}-${find.id}`, find.build.name, kit)
      // A boat can be had at any pier, where there are any. Anything else is only of use among the saved builds: it waits here.
      if (!saved && (this.g.sim.terrain.dry || !marineKit(kit))) {
        ui.toast(`No room to keep ${find.build.name}`)
        return
      }
      text = `${find.build.name} unlocked  ·  ${saved ? 'My builds' : 'Every pier'}`
    }
    const kept = discover(key)
    this.taken.add(key)
    const pier = find.build && this.fleet.find(b => b.id === foundBoat(land.spec.id, find.id))
    if (pier) text = `${find.build!.name} unlocked  ·  ${words(`${pier.key} at every pier`, 'Every pier')}`
    this.bare = this.emptied()
    if (find.outfit) {
      this.outfit = { land, find, wear: true }
      // In a browser that keeps nothing it is still theirs until they leave.
      const all = prizes()
      wardrobe.earned = all.filter(p => p.key === key || wardrobe.earned.some(e => e.key === p.key))
      wardrobe.showOutfits()
      text = `${find.outfit.name} unlocked  ·  Wardrobe`
    }
    ui.toast(text + (kept ? '' : ' · This session only'), 3)
    const p = this.g.sim.character.pos
    this.g.effects.sparks(new Vector3(p.x, p.y + 1.54, p.z), 19)
    if (!horn || !sound.tides?.horn()) sound.chord(true)
  }
  /** What to look for next on a destination, for somebody on foot, and where that is: the puzzle that shuts it in, if one does. */
  next(land: Offshore) {
    const g = this.g,
      c = g.sim.character,
      left = (land.spec.finds ?? []).filter(f => !this.taken.has(findKey(land.spec, f))),
      berth = (f: FindSpec) => g.sim.berths.of(findKey(land.spec, f)),
      // A ship whose way out has just been opened comes before whatever lies elsewhere.
      next =
        left.find(f => {
          const b = berth(f)
          return b?.after && g.sim.berths.open(b) && range(c.pos, b) < 80
        }) ??
        // Nobody indoors is sent off across the island while there is something to find in there.
        (roomAt(g.sim.terrain.rooms, c.pos) ? left.find(f => range(c.pos, land.spot(f)) < 40) : undefined) ??
        left[0]
    if (!next) return
    const b = berth(next),
      wall = b?.after && !g.sim.berths.open(b) ? g.sim.puzzles.of(b.after)?.at : undefined
    return { find: next, goal: wall ?? land.spot(next) }
  }
}
