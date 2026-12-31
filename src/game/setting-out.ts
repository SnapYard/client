import type { Pier } from '../core/terrain/offshore.ts'
import type { Machine } from '../core/vehicle.ts'
import { words } from '../ui/device.ts'
import type { Game } from './game.ts'
import { ISLAND } from './page.ts'
import { discover, found } from './store.ts'
import { ashore } from './trek.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'driver' | 'pilots' | 'pointOut' | 'sim' | 'toolbox'>>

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

  constructor(game: Needs) {
    this.g = game
  }
  /** `quiet` is that nothing else is being said and their hands are empty. `home` is the island's pier, and `there` whether they are at it. */
  tell(quiet: boolean, home: Pier | undefined, there: () => boolean) {
    const g = this.g,
      c = g.sim.character,
      m = g.driver.machine,
      { dry, offshore } = g.sim.terrain,
      first = offshore[0]
    this.busy ||= !!(m || g.toolbox.held || g.toolbox.kit)
    if (this.told || !first || !quiet || g.clock <= 2) return
    const name = first.spec.name
    let way = ''
    if (dry && first.landing && !m && ashore(c.pos) && (!this.busy || c.perch))
      way =
        g.pilots && !c.perch && !found('hoopworm')
          ? 'Ride a giant hoopworm · Follow the teal flags'
          : words(`Ride a worm to ${name} · M for the map`, `Ride a worm to ${name}`)
    else if (home) {
      const by = (!m || boat(m)) && there()
      // On a phone the map is how the pier is found, by whoever is not at it yet.
      if (by || (!this.busy && Math.hypot(c.pos.x, c.pos.z) < 20))
        way = words(`Sail to ${name} · M for the map`, by ? `Sail to ${name}` : `Open the map to find ${home.name}`)
    }
    if (!way || !g.pointOut(way, 4.7)) return
    discover(this.key)
    this.told = true
  }
}
