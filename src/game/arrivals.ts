import { packsOf } from '../core/models.ts'
import type { Assets } from '../render/assets.ts'
import type { Game } from './game.ts'
import { ui } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'sim' | 'stage' | 'world'>>

/** Meters within which a destination's detailed models are fetched. The nearest one is fetched wherever it is. */
const REACH = 900,
  /** Seconds in the world before any of that: the start has work of its own. Whoever is there or on the way does not wait. */
  CALM = 5,
  /** Meters within which a destination is drawn in detail, so that whoever is that near is there. */
  THERE = 300,
  /** Meters nearer than where they went in that say somebody is on the way. */
  HEADED = 40,
  /** Seconds between two looks, and before asking again for what did not come. */
  LOOK = 0.5,
  AGAIN = 20,
  /** The longest that light which keeps failing is left alone. */
  SELDOM = 300

/**
 * A destination starts as it looks from afar, and as solid as ever. Its detailed models and its light come after the start,
 * the nearest first and one at a time, so that an island's start does not wait for places that nobody has gone to yet.
 * Nothing of them is fetched while the main menu shows, where another island may yet be chosen: only for somebody who left
 * the game at the place, and is there the moment they go in.
 * Light that did not come with its models is asked for again until it does, wherever the player is by then, but ever more seldom.
 */
export class Arrivals {
  /** The destination that somebody has reached before its models have, by name. */
  waiting: string | null = null
  private readonly game: Needs
  private readonly assets: Assets
  private readonly places: { pack: string; name: string; x: number; z: number }[]
  private busy = false
  /** Whether one has come already: the others wait until somebody is on the way. */
  private begun = false
  /** Whether the main menu shows, as it does until somebody goes in. */
  private home = true
  /** Seconds left of the calm start, and how far off the nearest was when somebody went in. */
  private calm = CALM
  private from: number | null = null
  private wait = 0
  private rest = 0
  /** The same for the light that each pack is owed, and how long its rest is when that fails once more. */
  private readonly dark = new Map<string, { rest: number; next: number }>()
  constructor(game: Needs, assets: Assets) {
    this.game = game
    this.assets = assets
    this.places = game.sim.terrain.offshore.flatMap(({ spec, x, z }) =>
      [
        ...packsOf([
          ...(spec.sites ?? []).map(s => s.kind),
          ...(spec.finds ?? []).flatMap(f => f.model ?? []),
          ...(spec.doors ?? []).flatMap(d => d.model ?? []),
        ]),
      ]
        .filter(pack => assets.later.has(pack))
        .map(pack => ({ pack, name: spec.name, x, z })),
    )
  }
  /** The main menu shows, or somebody has gone in. What is on its way by then goes on coming. */
  away(on: boolean) {
    this.home = on
  }
  update(dt: number) {
    const { assets, game } = this
    if (!assets.later.size) this.waiting = null
    if (!(assets.later.size || assets.owed.size) || (this.wait -= dt) > 0) return
    this.wait = LOOK
    this.rest -= LOOK
    for (const pack of assets.owed) {
      // Whoever fetched it first has only just given up.
      const d = this.dark.get(pack) ?? { rest: AGAIN, next: AGAIN * 2 }
      d.rest -= LOOK
      this.dark.set(pack, d)
    }
    const eye = game.stage.camera.position,
      far = (p: { x: number; z: number }) => Math.hypot(p.x - eye.x, p.z - eye.z),
      open = this.places.filter(p => assets.later.has(p.pack)).sort((a, b) => far(a) - far(b)),
      next = open.at(0)
    this.waiting = next && game.world.lacking ? next.name : null
    if (this.waiting)
      ui.toast(
        this.rest > 0
          ? `${this.waiting} did not load. Check your connection. Trying again soon`
          : `Loading ${this.waiting}…`,
        1.4,
      )
    if (!this.home) {
      this.calm -= LOOK
      if (next) this.from ??= far(next)
    }
    if (this.busy) return
    // Models before light: a place that is plain is better than one that is not there.
    if (next && this.rest <= 0 && this.due(far(next))) this.fetch(next.pack)
    else {
      // While the main menu shows, the light of a destination that nobody is at waits like its models.
      const waits = (pack: string) => this.home && this.places.some(p => p.pack === pack && far(p) > THERE),
        dark = [...assets.owed].find(pack => this.dark.get(pack)!.rest <= 0 && !waits(pack))
      if (dark) this.fetch(dark)
    }
  }
  /** Whether the nearest that is still to come, so many meters off, is fetched now. */
  private due(off: number) {
    if (off <= THERE || this.game.world.lacking) return true
    if (this.home) return false
    if (this.calm > 0) return off <= REACH && off < this.from! - HEADED
    return !this.begun || off <= REACH
  }
  /** Fetches what is missing of a pack, and has it drawn. */
  private fetch(pack: string) {
    const { assets, game } = this,
      models = assets.later.has(pack)
    this.busy = true
    assets
      .ensurePack(pack)
      .then(
        () => {
          if (models) this.begun = true
          // Something came, so the line is there: whatever light is still owed starts again with the shortest rest.
          this.dark.clear()
          game.stage.adopt(game.world.landed(assets))
        },
        (e: unknown) => {
          console.error(`${pack} did not come:`, e)
          if (models) this.rest = AGAIN
          else {
            const { next } = this.dark.get(pack)!
            this.dark.set(pack, { rest: next, next: Math.min(next * 2, SELDOM) })
          }
        },
      )
      .finally(() => (this.busy = false))
  }
}
