import * as THREE from 'three'
import { HEROES } from '../core/heroes.ts'
import { playYard } from './realm.ts'
import { playDen } from './den.ts'
import { ashoreFrom, fromTheShallows } from '../core/from-the-rock.ts'
import { startOf } from '../core/homeward.ts'
import { CAR_SPOT, FLYER_SPOT, freeSpot, startersOf } from '../core/starter.ts'
import type { Engineering } from '../core/engineering.ts'
import { best, putUp } from './copies.ts'
import { furnish } from './fresh.ts'
import type { Game } from './game.ts'
import { fray, here, sound, ui, visit, WORLD } from './page.ts'
import { found, notSaved, overtaken, readLost, swapLost, writeLost } from './store.ts'
import { workshopPrizes } from '../core/prizes.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'above' | 'driver' | 'fighting' | 'matching' | 'save' | 'sim' | 'together'>> &
  Pick<Game, 'building' | 'idle' | 'pitch' | 'yaw'>

/** Whether two things say the same, in whatever order. */
const same = (a: unknown, b: unknown): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => same(v, (b as Record<string, unknown>)[k])))

/** What stands on an island to begin with, new vehicles, and clearing up. */
export class Yard {
  readonly game: Needs
  /** The destinations whose own pieces are up. The save says so, so that they are put up once. */
  stocked: string[] = []
  /** Whether a copy has been put up here. Until somebody does something, what is saved is then exactly what stands here. */
  private swapped = false

  constructor(game: Needs) {
    this.game = game
  }

  populate() {
    const { sim } = this.game
    if (sim.engineering) {
      this.game.building = false
      ui.building(false)
      if (!visit) {
        const earned = found(workshopPrizes[1].key) ? 2 : found(workshopPrizes[0].key) ? 1 : 0
        this.reopen(sim.engineering, earned)
      }
      this.game.pitch = -0.09
      return
    }
    if (sim.football) {
      this.game.building = false
      ui.building(false)
      return
    }
    if (sim.battle) {
      this.game.building = false
      ui.building(false)
      fray!.onPick = n => this.game.fighting.become(HEROES[n].id)
      fray!.onSkill(this.game.above.skills)
      return
    }
    if (visit) return
    if (sim.match) {
      this.game.matching.home()
      return
    }
    if (this.load()) return
    const { at, yaw, pitch } = playYard && sim.terrain.island.sanctuary ? playDen(sim) : startOf(sim.terrain)
    sim.character.teleport(at)
    this.game.yaw = sim.character.yaw = yaw
    this.game.pitch = pitch
    this.stocked = furnish(sim)
  }
  /** Puts up what was saved here. Whether there was anything. */
  private load() {
    const { sim } = this.game,
      { build, character } = sim
    let moved: ReturnType<typeof putUp>['moved'],
      sea = false
    try {
      const saved = here.build
      if (!saved || (Array.isArray(saved.parts) && !saved.parts.length)) return false
      const put = putUp(sim, here),
        { all, whole, stocked } = put
      ;({ moved, sea } = put)
      if (!all) this.keepCopy()
      else if (!whole) this.putAside(false)
      this.stocked = stocked
    } catch (e) {
      console.warn('Could not load the saved island', e)
      this.keepCopy()
      build.clear()
      return false
    }
    try {
      const { at, yaw } = here
      if (Array.isArray(at) && at.length === 3 && at.every(Number.isFinite)) {
        const was = new THREE.Vector3(...(at as [number, number, number]))
        character.teleport(ashoreFrom(sim, moved?.(was) ?? was))
        this.game.yaw = Number.isFinite(yaw) ? yaw! : 0
      }
      this.sitBack()
      if (moved)
        ui.toast(
          sea
            ? 'There is a mountain at sea now. What you had there is on the water beside its pier'
            : 'There is a gate on top of the mountain now. What you had there is in front of it',
          12,
        )
    } catch (e) {
      console.warn('Could not go back to where we were', e)
    }
    return true
  }
  /** Puts back what was done at the benches of an island of jobs, and keeps a copy where some of it no longer fits. */
  private reopen(works: Engineering, earned: number) {
    const book = here.engineering
    try {
      works.restore(book, earned)
      if (!book) return
      const now = works.book() as Record<string, unknown>
      if (Object.entries(book).every(([job, was]) => job === 'carried' || same(was, now[job]))) return
    } catch (e) {
      console.warn('Could not read all of the saved jobs', e)
    }
    this.putAside(false)
  }
  private putAside(move = true) {
    return writeLost(WORLD, here, move)
  }
  /** What cannot be shown would be gone with the next save. */
  private keepCopy() {
    const kept = this.putAside()
    ui.toast(`Some of your island could not be loaded${kept ? '. A copy was kept' : ''}`, 12)
  }
  /** Back into the seat we were in. Standing up inside a vehicle would push it away and break it. */
  private sitBack() {
    const { build, character } = this.game.sim,
      seat =
        build.parts.get(here.seat ?? -1) ??
        // Older saves say only where we were.
        [...build.parts.values()].find(
          p => p.def.seat && build.worldPose(p.links[0]).pos.distanceTo(character.pos) < 0.1,
        )
    if (seat?.def.seat) this.game.driver.enter(seat)
  }
  /** Sets down beside the turtle what is where it comes to rest. We are alone in our world then. */
  clearShallows() {
    const { sim, driver } = this.game,
      { build, character } = sim,
      was = character.pos.clone(),
      found = fromTheShallows(sim, was)
    if (!found) return
    const { moved, me } = found
    if (moved) {
      const seat = driver.machine?.seat?.id
      driver.leave(false)
      build.load(moved.data)
      character.teleport(moved.along(was))
      const own = build.parts.get(seat ?? -1)
      if (own?.def.seat) driver.enter(own)
      ui.toast('A turtle rests behind the mountain now. What you had there is on the water beside it', 12)
    } else if (me) character.teleport(me)
  }
  /** Puts a fresh car and flyer in whatever room the yard has left. */
  vehicles() {
    if (this.game.sim.engineering) return
    const { sim } = this.game,
      kit = startersOf(sim.terrain.island),
      car = freeSpot(sim, CAR_SPOT, 1.7, 2.7)
    if (car) kit.car(sim, ...car)
    const flyer = freeSpot(sim, FLYER_SPOT, 4.5, 2.7)
    if (flyer) kit.flyer(sim, ...flyer)
    if (car || flyer) {
      sound.tick()
      this.game.save()
    } else sound.deny()
    ui.toast(
      car && flyer
        ? 'Two new vehicles are on their jacks'
        : car
          ? 'There was only room for the car'
          : flyer
            ? 'There was only room for the flyer'
            : 'Clear some space on the platform first',
    )
  }
  /** Clears up after crashes. */
  tidy() {
    const n = this.game.sim.build.clearDebris()
    if (n) {
      sound.pull()
      this.game.save()
    } else sound.tick()
    ui.loose(0)
    ui.toast(n ? `Cleared ${n} loose piece${n === 1 ? '' : 's'}` : 'No loose pieces to clear')
  }
  reset() {
    if (this.game.sim.engineering) return
    this.game.driver.leave()
    this.game.sim.build.clear()
    this.game.sim.character.teleport(new THREE.Vector3(0, this.game.sim.terrain.heightAt(0, 9) + 0.05, 9))
    here.build = undefined
    this.populate()
    this.game.idle = false
    this.game.save()
    // Where another tab has the newer island, that one stays, and only what is on this page was cleared.
    if (overtaken) ui.toast(notSaved(), 12)
    else ui.toast('Island cleared')
  }
  /** The copy of this island that `swap` puts up, if there is one that can be read. */
  get copy() {
    const { sim } = this.game,
      { match, battle, football } = sim
    if (visit || match || battle || football || sim.engineering) return null
    return best(sim, readLost(WORLD))
  }
  /** The island and the copy of it change places. Those who are visiting see it change, as when it is cleared. */
  swap() {
    const { copy, game } = this,
      refuse = (why: string, seconds?: number) => {
        sound.deny()
        ui.toast(why, seconds)
      },
      FULL = 'There is no room to save in this browser, so nothing was changed'
    if (!copy) return refuse('The copy can’t be read, so nothing was changed')
    // What stands here is what is to be kept.
    if (!(this.swapped && game.idle) && !game.save()) return refuse(FULL)
    const place = overtaken ? null : swapLost(WORLD, copy.text, copy.whole)
    if (!place) return overtaken ? refuse(notSaved(), 12) : refuse(FULL)
    game.driver.leave()
    game.sim.build.clear()
    // Pieces keep their numbers in a save: nobody stays in the seat of one that is another now.
    game.together.host?.steer()
    game.sim.character.teleport(new THREE.Vector3(0, game.sim.terrain.heightAt(0, 9) + 0.05, 9))
    for (const k of Object.keys(here)) delete here[k as keyof typeof here]
    Object.assign(here, place)
    this.populate()
    this.swapped = game.idle = true
    ui.loose(game.sim.build.debris().length)
    sound.tick()
    if (copy.whole) ui.toast('Islands swapped')
  }
}
