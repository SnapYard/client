import type { Pier } from '../core/terrain/offshore.ts'
import type { Machine } from '../core/vehicle.ts'
import { words } from '../ui/device.ts'
import type { Game } from './game.ts'
import { ISLAND, map } from './page.ts'
import { discover, found } from './store.ts'
import { ashore } from './trek.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'driver' | 'firstSteps' | 'pilots' | 'pointOut' | 'sim' | 'toolbox'>>

/** What the browser keeps of a player who heard of sailing while the mountain was not to be spoken of, and of having heard of that too. */
const OWED = 'voyage-first',
  MOUNTAIN = 'voyage-mountain'

/** A boat and nothing else: it floats, and has no wheels, no rockets and nothing that lifts it. */
const boat = (m: Machine) =>
  !!m.marine.length && !m.wheels.length && !m.thrusters.length && !m.balloons.length && !m.pads.length

/**
 * Where there is to go, said once: to sail there, or on a dry island to ride there. Somebody who has just come and has taken
 * up nothing yet hears it where they start. Whoever has had a piece in hand or a seat by then is busy with something of their
 * own, and would hear of sailing as they sat down in the aircraft they had built: they are told where it is of use, on the
 * island's pier or in a boat beside it, or on a worm's back.
 */
export class SettingOut {
  private readonly g: Needs
  /** What the browser keeps of having been told: of sailing, or of riding. */
  private readonly key = ISLAND.heights.coast ? 'voyage' : 'trek'
  private told = found(this.key)
  private busy = false
  /** Whether they were at their first steps on this visit. Those end anywhere, in a vehicle they have just left. */
  private taught = false
  /** Whether those are over. */
  private free = false
  /** Whether the mountain at sea is still to be told of: who heard of sailing at their first steps has not heard of it. */
  private owed = found(OWED) && !found(MOUNTAIN)

  constructor(game: Needs) {
    this.g = game
  }
  /** `quiet` is that nothing else is being said and their hands are empty. `home` is the island's pier, and `there` whether they are at it. */
  tell(quiet: boolean, home: Pier | undefined, there: () => boolean) {
    const g = this.g,
      c = g.sim.character,
      m = g.driver.machine,
      { dry, offshore } = g.sim.terrain,
      first = offshore[0],
      // At their first steps nothing is said of the mountain. The rest is said as on any island.
      learning = !!ISLAND.sanctuary && g.firstSteps.teaching,
      mountain = !learning && map.tracking ? ISLAND.sanctuary : undefined
    if (learning) this.taught = true
    // What they were busy with was their first steps.
    else if (this.taught && !this.free) {
      this.free = true
      this.busy = false
    }
    this.busy ||= !!(m || g.toolbox.held || g.toolbox.kit)
    if ((this.told && !(this.owed && mountain)) || !first || !quiet || g.clock <= 2) return
    const target = mountain ?? first.spec
    const name = target.name
    let way = ''
    if (dry && first.landing && !m && ashore(c.pos) && (!this.busy || c.perch))
      way =
        g.pilots && !c.perch && !found('hoopworm')
          ? 'Ride a giant hoopworm · Follow the teal flags'
          : words(`Ride a worm to ${name} · M for the map`, `Ride a worm to ${name}`)
    else if (home) {
      const by = (!m || boat(m)) && there()
      // On a phone the map is how the pier is found, by whoever is not at it yet.
      if (by || (!this.busy && (this.free || Math.hypot(c.pos.x, c.pos.z) < 20)))
        way =
          mountain && !by
            ? words(
                'Open the map with M and choose Go to pier to set sail.',
                'Open the map and choose Go to pier to set sail.',
              )
            : words(`Sail to ${name} · M for the map`, by ? `Sail to ${name}` : `Open the map to find ${home.name}`)
    }
    if (!way || !g.pointOut(way, 4.7)) return
    discover(this.key)
    this.told = true
    this.owed = learning
    if (learning) discover(OWED)
    else if (mountain) discover(MOUNTAIN)
  }
}
