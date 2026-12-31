import type { Engineering } from '../../core/engineering.ts'
import { workshopPrizes } from '../../core/prizes.ts'
import { CODE, ui, wardrobe } from '../page.ts'
import { discover } from '../store.ts'

/** Gives what the crew's stars have earned, each once. */
export class Prizes {
  private readonly state: Engineering
  private awards = 0
  constructor(state: Engineering) {
    this.state = state
    // A prize can arrive with the menu up or just before a guest leaves the island.
    this.state.onPrize = () => this.honor()
  }
  /** Keep the first snapshot's prize count across a reload of this invitation.
   * A new visit (even in a duplicated tab) starts from the current crew score. */
  arrive() {
    if (!CODE) return
    const key = 'snapyard-workshop-visit'
    try {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (navigation?.type === 'reload') {
        const saved = sessionStorage.getItem(key)
        for (let n = 0; n < this.state.priorPrizes; n++) if (saved === CODE + '/' + n) this.state.priorPrizes = n
      }
      sessionStorage.setItem(key, CODE + '/' + this.state.priorPrizes)
    } catch {
      // In private browsing this visit can still earn prizes without storage.
    }
    this.honor()
  }
  honor() {
    const count = this.state.outfits
    this.awards = Math.max(this.awards, this.state.priorPrizes)
    while (this.awards < count) {
      const p = workshopPrizes[this.awards++]
      if (wardrobe.earned.some(g => g.key === p.key)) continue
      const saved = discover(p.key)
      wardrobe.earned.push(p)
      ui.toast(p.name + ' unlocked · Wardrobe' + (saved ? '' : ' · This session only'), 3.8)
    }
  }
}
