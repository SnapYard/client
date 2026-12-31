import type { Kit } from '../core/kit.ts'
import { askFor, isBuiltOn, isFort, isKeptFort, packFort, type KeptFort } from '../core/kept-fort.ts'
import { FortsWindow } from '../ui/forts.ts'
import type { Game } from './game.ts'
import { page, sound, ui } from './page.ts'
import { readForts, writeFort } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'input' | 'matching' | 'sim' | 'together' | 'toolbox'>>

/** The forts that a player keeps from one siege to another: keeping what stands on our plot, and having one put up there. */
export class Forts {
  readonly game: Needs
  private readonly window: FortsWindow | null
  constructor(game: Needs) {
    this.game = game
    this.window = game.sim.match
      ? new FortsWindow({
          keep: n => this.keep(n),
          bring: n => this.bring(n),
          close: () => game.toolbox.togglePanel(false),
          picture: (fort, n) => page.thumbs?.get(pictured(fort, n), 0) ?? null,
        })
      : null
    if (this.window) ui.hangForts(this.window)
  }
  /** Whether building goes on, which is when a fort can be kept or brought back. */
  private get building() {
    return this.game.sim.match?.phase === 'build'
  }
  open() {
    if (!this.window || !this.building || ui.panelOpen) return
    const { match } = this.game.sim,
      kept = readForts().map(f => (isKeptFort(f) ? f : f === null ? null : 'unknown'))
    this.window.open(kept, isBuiltOn(match!, this.game.matching.me))
    this.game.input.keys.clear()
    this.game.input.releasePointer()
    sound.tick()
  }
  keep(n: number) {
    if (!this.building) return
    const packed = packFort(this.game.sim.match!, this.game.matching.me),
      why =
        'why' in packed
          ? packed.why
          : writeFort(n, { ...packed.fort, at: Date.now() })
            ? ''
            : 'This browser has no room left. Delete a saved build first'
    this.game.toolbox.togglePanel(false)
    if (why) return this.refuse(why)
    sound.snap(8)
    ui.toast(`Kept as Fort ${n + 1}`)
  }
  bring(n: number) {
    const fort = readForts()[n]
    this.game.toolbox.togglePanel(false)
    if (!isFort(fort)) return this.refuse('This version of the game can’t read that fort')
    this.game.together.do(askFor(fort, this.game.matching.me), why => {
      if (why) return
      ui.toast(`Fort ${n + 1} is up`)
      // Nobody is walled in by what has just appeared around them.
      const { character, match } = this.game.sim,
        { pos } = character
      if (match!.within(this.game.matching.me, pos.x, pos.z, 0.5)) this.game.matching.home()
    })
  }
  private refuse(why: string) {
    ui.toast(why)
    sound.deny()
  }
}
/** A fort as the catalog's photographer takes saved builds. */
const pictured = (fort: KeptFort, n: number): Kit => ({ ...fort, id: `fort-${n}`, name: `Fort ${n + 1}` })
