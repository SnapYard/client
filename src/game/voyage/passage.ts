import { carried } from '../../core/person.ts'
import { boundFor } from '../../core/terrain/bound.ts'
import { wayOut } from '../../core/terrain/rooms.ts'
import { slip, type Offshore, type Pier } from '../../core/terrain/offshore.ts'
import { withinPier } from '../../core/terrain/sites.ts'
import type { Machine } from '../../core/vehicle.ts'
import { words } from '../../ui/device.ts'
import type { Sailing } from '../../ui/sailing.ts'
import type { Game } from '../game.ts'
import type { Havens } from '../havens.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'driver' | 'fly' | 'sim' | 'yaw'>>

type Point = { x: number; z: number }
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** The way over the water: which pier we come from, which we are bound for, and what the compass says about it. */
export class Passage {
  private readonly g: Needs
  /** The pier that we were last at, and the one that we are bound for. */
  private lastShore?: Pier
  private destination?: Pier

  constructor(game: Needs) {
    this.g = game
  }
  /** The island's own pier. */
  get home() {
    return this.g.sim.terrain.piers.find(p => !p.land)
  }
  /** Whether the shore that we come from is a destination's, so that the way is home. */
  get homeward() {
    return !!this.lastShore?.land
  }
  /** The pier that somebody in the water or at a wheel is beside, within so many meters. */
  near(margin: number) {
    const g = this.g,
      c = g.sim.character
    if (c.pos.y > 4.8 || c.pos.y < -2.5) return null
    return g.sim.terrain.piers.find(p => withinPier(p, c.pos.x, c.pos.z, margin)) ?? null
  }
  /** Out from a pier, or from somewhere else when there is none. */
  setOff(from: Pier | undefined) {
    if (from) this.lastShore = from
    this.destination = from && this.across(from)
  }
  /** On foot again: bound for nowhere. */
  end() {
    this.destination = undefined
  }
  /** Remembers the shore that somebody is close to. */
  pass(here: Point, land: Offshore | undefined) {
    const { home } = this
    if (land?.pier) this.lastShore = land.pier
    if (home && range(here, home) < 30) this.lastShore = home
  }
  /** The pier that is a walk away, or that a swimmer who fell off on the way can get back to. */
  local() {
    const { sim, driver } = this.g,
      t = sim.terrain,
      c = sim.character
    if (!t.piers.length || driver.machine || carried(c) || c.gliding || sim.courses.run || this.g.fly) return null
    const land = t.offshore.find(o => o.pier && range(c.pos, o) < 124)
    if (land) return land.pier!
    if (Math.hypot(c.pos.x, c.pos.z) < 242) return this.home ?? null
    // A swimmer who falls off in the crossing can get back to the departure pier.
    return c.swimming ? (this.lastShore ?? this.home ?? null) : null
  }
  /** Where a boat leaving this pier is bound: home from a destination, and from home the nearest place out. */
  private across(from: Pier) {
    const piers = this.g.sim.terrain.piers
    if (from.land) return this.home
    return piers.filter(p => p.land).sort((a, b) => range(from, a) - range(from, b))[0]
  }
  /** The pier being looked at, when one clearly is, so the compass follows a change of mind. */
  private ahead(here: Point, yaw: number, now: Pier | undefined) {
    let best = now,
      least = 0.87
    for (const p of this.g.sim.terrain.piers) {
      if (p === this.lastShore || range(here, p) < 60) continue
      const off = Math.atan2(p.x - here.x, here.z - p.z) + yaw,
        turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))
      if (turn < least) {
        least = turn
        best = p
      }
    }
    return best
  }
  /** Points the way over the sea, for a machine or an eagle's rider. `mountain` points to the one at sea instead, where it may: see `point` in voyage.ts. */
  guide(compass: Sailing, havens: Havens, land: Offshore | undefined, m: Machine | null, mountain = () => false) {
    const g = this.g,
      t = g.sim.terrain,
      c = g.sim.character,
      here = c.pos,
      back = this.home
    const boat = !!m?.marine.length
    if (!boat) {
      if (mountain()) return
      if (Math.hypot(here.x, here.z) < 178) {
        this.destination = back && this.across(back)
        return
      }
      if (land) {
        this.destination = back
        return
      }
      if (!m?.aloft && !c.roost?.riding) return
    }
    // From a dock indoors the way is out through its gate, wherever the pier we are bound for lies.
    const exit = boat ? wayOut(t.rooms, here) : null
    if (exit) {
      const [x, z] = exit.out
      // Whoever is on the way in does not need it.
      if (-Math.sin(g.yaw) * x - Math.cos(g.yaw) * z > 0)
        compass.set('Open sea', exit.meters, Math.atan2(x, -z) + g.yaw)
      return
    }
    const speed = Math.abs(m?.speed ?? 0)
    if (boat && havens.guide(compass, here, this.lastShore, this.destination, speed > 4)) return
    if (boat && mountain()) return
    if (boat && speed > 4) this.destination = this.ahead(here, g.yaw, this.destination)
    this.destination ??= this.lastShore ? this.across(this.lastShore) : back
    // In the air it is the way they move that counts: they look about, and a machine may fly sideways.
    const over = boat ? null : m ? m.frameLink.group.body.linvel() : c.roost?.eagle.vel
    if (over) this.destination = boundFor(t.piers, here, over, this.destination)
    const target = this.destination
    if (!target) return
    // Aim down the water alongside the pier, clear of its pilings.
    const berth = boat ? slip(target) : target
    const distance = range(here, berth)
    if (!boat && distance < 32) return
    if (boat && this.near(6.8) === target && speed < 4) {
      compass.set(target.name, distance, 0)
      return
    }
    const angle = Math.atan2(berth.x - here.x, here.z - berth.z) + g.yaw
    if (boat && speed >= 4 && distance < (speed * speed) / 17 + 9) {
      compass.set(words('Space to brake', 'Brake now'), distance, angle)
      return
    }
    compass.set(target.land ? (distance < 60 ? target.name : target.land.spec.name) : t.island.name, distance, angle)
  }
}
