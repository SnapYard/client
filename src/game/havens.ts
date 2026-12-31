import { Vector3 } from 'three'
import type { Part } from '../core/build.ts'
import type { Offshore, Pier } from '../core/terrain/offshore.ts'
import { courseTo, faces, landingAt, pathTo, type Haven } from '../core/terrain/havens.ts'
import { roomAt } from '../core/terrain/rooms.ts'
import type { Sailing } from '../ui/sailing.ts'
import type { Game } from './game.ts'
import { ui } from './page.ts'
import { discover, found } from './store.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'sim' | 'view'>> & Pick<Game, 'pitch' | 'yaw'>

type Point = { x: number; y: number; z: number }
/** How near a boat, and a swimmer, have to be to the foot of the stairs to get out, in meters. */
const BOAT = 9,
  SWIM = 5,
  /** From how far off its entrance is pointed out. */
  SEEN = 150,
  /** From how near its door on the land side is pointed out to somebody on foot. */
  DOOR = 45
const range = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** The way by sea into the great rooms that a boat can enter, for whoever has not been in there yet. */
export class Havens {
  private readonly g: Needs
  /** Those that they have been in, by key, and the one that they were just told of. */
  private readonly known = new Set<string>()
  private told?: Haven
  /** An empty boat that was moved out of our ship's way, until we have been told where it is. */
  towed?: { boat: Part; land: Offshore }
  constructor(game: Needs) {
    this.g = game
  }
  setup() {
    for (const h of this.all) if (found(h.key)) this.known.add(h.key)
  }
  private get all() {
    return this.g.sim.terrain.havens
  }
  /** Where a boat or a swimmer can get out here, if anywhere. */
  stairs(afloat: boolean) {
    return landingAt(this.all, this.g.sim.character.pos, afloat ? BOAT : SWIM)
  }
  /** Out of the water and onto the quay, looking at whoever is waiting there. */
  land(h: Haven) {
    const g = this.g,
      c = g.sim.character,
      { x, y, z } = h.ashore,
      to =
        h.land.spec.people
          ?.map(p => ({ x: h.land.x + p.walk[0][0], z: h.land.z + p.walk[0][1] }))
          .sort((a, b) => range(h.ashore, a) - range(h.ashore, b))[0] ?? h.room
    g.sim.terrain.ensure(x, z, 15)
    c.teleport(new Vector3(x, y + 0.07, z))
    g.yaw = c.yaw = Math.atan2(x - to.x, z - to.z)
    g.pitch = -0.1
    g.view.looked = g.clock
  }
  /** Remembers where they have been. */
  visit(p: Point) {
    const key = roomAt(this.g.sim.terrain.rooms, p)?.room.key
    if (!key || this.known.has(key) || !this.all.some(h => h.key === key)) return
    this.known.add(key)
    discover(key)
  }
  /**
   * Leads a boat to a haven that is new to its skipper: one that sets out from the pier of that island, or comes by where its
   * entrance can be seen. Whoever is bound for another place, and looks that way, is left to it.
   */
  guide(compass: Sailing, p: Point, last: Pier | undefined, bound: Pier | undefined, moving: boolean) {
    const g = this.g
    for (const h of this.all) {
      if (this.known.has(h.key)) continue
      const seen = faces(h, p) && range(p, h.mouth) < SEEN
      if (!seen && (last?.land !== h.land || bound?.land === h.land || range(p, h.land) > SEEN + 50)) continue
      const goal = courseTo(h, p),
        angle = Math.atan2(goal.x - p.x, p.z - goal.z) + g.yaw
      if (seen && this.told !== h && !ui.toasting) {
        this.told = h
        ui.toast(`${h.name}  ·  Sail in through the arch`, 4)
      }
      // Under way with one's back to it is as good as an answer.
      if (moving && Math.cos(angle) < -0.35) continue
      compass.set(h.name, goal.meters, angle)
      return true
    }
    return false
  }
  /**
   * On foot: the way around to the door on the land side, for somebody who is bound for something in there, or who comes by the door
   * of one that they have never been in. Nobody is led into the rock, or over the mountain.
   */
  onFoot(land: Offshore, p: Point, bound?: { x: number; y: number; z: number }) {
    const { rooms } = this.g.sim.terrain
    if (roomAt(rooms, p)) return null
    for (const h of this.all) {
      if (h.land !== land || !h.walk.length) continue
      const inside = bound && roomAt(rooms, bound)?.room.place === land.spec.id && range(bound, h.room) < SEEN / 2,
        near = !this.known.has(h.key) && range(p, h.walk.at(-1)!) < DOOR
      const to = inside || near ? pathTo(h, p) : null
      if (to) return { ...to, name: h.name }
    }
    return null
  }
  /** Says where the boat that we came in is now, once the ship's own message has gone. */
  tell() {
    const { towed, g } = this
    if (!towed || ui.toasting) return
    this.towed = undefined
    // By its number: on a jack it is made again, and the old piece has no body to ask.
    const boat = g.sim.build.parts.get(towed.boat.id)
    if (!boat) return
    const { pos } = g.sim.build.worldPose(boat.links[0]),
      { pier } = towed.land
    ui.toast(`Your boat waits ${pier && range(pos, pier) < 25 ? `at ${pier.name}` : 'outside, by the arch'}`, 4)
  }
}
