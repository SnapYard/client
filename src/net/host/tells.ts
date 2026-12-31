import type { Told } from '../../core/build.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { Changes } from '../changes.ts'
import { board, Scorekeeper } from '../football.ts'
import type { Host } from '../host.ts'
import { RATE, type Happening } from '../messages.ts'
import { happening } from '../telling.ts'

/**
 * What guests are told by itself, because the world has changed. There is a method here for each kind of report, which sends one if
 * there is anything new. A new kind goes in `Down` in `messages.ts`, has a method here with its line in `Host.tick`, which says in
 * what order they go, and a function in `src/net/guest/hears.ts`. Where things are is told by `moving.ts`.
 */
export class Reports {
  private readonly host: Host
  private readonly changes = new Changes()
  /** What has happened since the last word about the world. */
  private seen: Happening[] = []
  private gestures = 0
  private freight = 0
  /** How each bench of the workshop stood when it was last told. */
  private readonly plans = new Map<Job, number>()
  private readonly scores = new Scorekeeper()

  constructor(host: Host) {
    this.host = host
  }
  /** Something has happened to the builds, to be heard or seen. */
  note(e: Told) {
    const h = happening(e)
    // A guest who goes back to the start is put there by hearing of it.
    if (h && (this.seen.length < 60 || h.type === 'home')) this.seen.push(h)
  }
  /** These pieces are told again, however they are. */
  sayAgain(...ids: (number | undefined)[]) {
    for (const id of ids) if (id !== undefined) this.changes.forget(id)
    this.changes.review()
  }
  /** Nobody is here, so nothing that has happened is news to anybody. */
  forget() {
    this.seen.length = 0
    this.host.battle?.take()
    this.host.match?.forget()
  }

  /** What has been built, moved and broken. */
  world() {
    const { sim, line, moving } = this.host,
      patch = this.changes.read(sim, moving.builds.where, moving.builds.moved)
    if (patch || this.seen.length) line.all({ k: 'world', t: sim.time, patch, seen: this.seen })
    this.seen = []
  }
  emotes() {
    const { sim, line } = this.host
    if (this.gestures === sim.emotes.revision) return
    this.gestures = sim.emotes.revision
    line.all({ k: 'emotes', list: [...sim.emotes.playing] })
  }
  match() {
    const { match, side, line } = this.host,
      score = match?.tick(1 / RATE, side.me().name)
    if (score) line.all({ k: 'match', s: score })
  }
  battle() {
    const { battle, line } = this.host,
      fight = battle?.tick(1 / RATE)
    if (!fight) return
    line.all({ k: 'fight', s: fight }, true)
    const list = battle!.take()
    if (list.length) line.all({ k: 'tales', t: fight.t, list })
  }
  workshop() {
    const { sim, line } = this.host,
      shop = sim.engineering
    if (!shop || line.busy) return
    if (shop.freight.version !== this.freight) {
      this.freight = shop.freight.version
      line.all({ k: 'dispatch', freight: shop.freight.snapshot() })
    }
    // Fittings, starts and results must arrive. A motion sample may yield to a newer one.
    const motion =
        shop.benches.size === this.plans.size && [...shop.benches].every(([j, p]) => this.plans.get(j) === p.version),
      updates = shop.snapshot(this.plans)
    if (updates.length) line.all({ k: 'workshop', s: updates }, motion)
  }
  /** Each guest is told their own team's calls only. */
  football() {
    const { sim, line, guests } = this.host,
      game = sim.football!
    if (line.busy || !this.scores.changed(game)) return
    for (const g of guests.values())
      if (g.ready) line.tell(g, { k: 'football', s: board(game, g.who.id) }, game.field.phase === 'live')
  }
}
