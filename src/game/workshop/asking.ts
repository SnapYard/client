import { AWAY, type WorkshopAct } from '../../core/engineering.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { sound } from '../page.ts'
import type { Workshop } from '../workshop.ts'

export const workshop = (action: 'join' | 'leave', job: Job): WorkshopAct => ({ do: 'workshop', job, action })

/** Asks for changes at a bench, one at a time, and sounds the answer. */
export class Asking {
  private readonly shop: Workshop
  /** Waiting for an answer. */
  stepping = false
  /** The version of the bench at which an empty socket was filled: once that is through, the next empty one is chosen. */
  selectAfter = -1
  constructor(shop: Workshop) {
    this.shop = shop
  }
  change(action: 'clear' | 'recall' | 'undo' | 'redo' | 'test' | 'abort') {
    if (this.stepping) return
    this.send({ do: 'workshop', action, job: this.shop.job, version: this.shop.version })
  }
  fit(n: number) {
    if (this.stepping) return
    this.shop.preview(0)
    const before = this.shop.project.design[this.shop.index]
    if (n === before) return
    if (!before && n) this.selectAfter = this.shop.version
    this.send({
      do: 'workshop',
      job: this.shop.job,
      version: this.shop.version,
      action: 'fit',
      choice: n,
      socket: this.shop.index,
    })
  }
  private send(a: WorkshopAct, again = true) {
    const { together } = this.shop.game,
      // The host no longer has us at this bench, as after a line that dropped for a moment. We say that we are here, and ask once more.
      forgotten = (why: string) => why === AWAY && again && this.shop.joined === a.job
    this.stepping = true
    together.do(
      a,
      why => {
        if (forgotten(why)) {
          together.do(workshop('join', a.job), no => {
            if (no) this.stepping = false
            else this.send(a, false)
          })
          return
        }
        this.stepping = false
        if (why) {
          this.selectAfter = -1
          return
        }
        if (a.action === 'fit' && a.choice) {
          if (!sound.tides?.workshop.effect('fit', 0.66, 0.98 + 0.035 * a.choice)) sound.snap(10)
        } else if (a.action === 'test') {
          if (!sound.tides?.workshop.effect('windup', 0.38)) sound.bell(0)
        } else if (!sound.tides?.workshop.effect('socket', 0.3)) sound.pull()
      },
      forgotten,
    )
  }
}
