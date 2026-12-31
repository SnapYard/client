import { Vector3, type PerspectiveCamera } from 'three'
import type { Fighter } from '../core/battle.ts'
import { el } from './dom.ts'
import { ahead } from '../render/ahead.ts'

const _sum = new Vector3()
/** What your own blows did, rising from where they landed, and a tick at the crosshair. */
export class Blows {
  readonly tick = el('div', { className: 'hitmark' })
  readonly sums = Array.from({ length: 14 }, () => ({
    root: el('b', { className: 'sum', hidden: true }),
    at: new Vector3(),
    born: -9,
    off: 0,
  }))
  landed(n: { who: Fighter; at: Vector3; amount: number; how: string }, big: boolean) {
    const s = this.sums.reduce((p, q) => (q.born < p.born ? q : p)),
      stopped = n.how === 'blocked' || n.how === 'parried' || n.how === 'warded',
      out = n.who.health <= 0
    if (n.amount < 0.5 && !stopped) return
    s.born = performance.now() / 1000
    s.at.copy(n.at)
    s.off = (Math.random() - 0.5) * 46
    s.root.textContent = stopped ? (n.how === 'parried' ? 'Parried' : 'Blocked') : String(Math.round(n.amount))
    s.root.className = `sum${stopped ? ' stopped' : out ? ' out' : big ? ' big' : ''}`
    this.tick.className = `hitmark${stopped ? ' stopped' : out ? ' out' : ''}`
    this.tick.animate(
      [
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.5)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.3 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1)' },
      ],
      { duration: out ? 600 : 340, easing: 'ease-out' },
    )
  }
  rise(camera: PerspectiveCamera) {
    const now = performance.now() / 1000
    for (const s of this.sums) {
      const k = (now - s.born) / 0.9
      if (k >= 1) {
        s.root.hidden = true
        continue
      }
      _sum.copy(s.at).project(camera)
      s.root.hidden = !ahead(_sum)
      if (s.root.hidden) continue
      s.root.style.transform = `translate(-50%, -50%) translate(${(((_sum.x + 1) / 2) * innerWidth + s.off).toFixed(1)}px, ${(((1 - _sum.y) / 2) * innerHeight - 24 - 62 * (1 - (1 - k) ** 2)).toFixed(1)}px) scale(${(1 + 0.6 * Math.max(0, 1 - k * 7)).toFixed(2)})`
      s.root.style.opacity = String(Math.min(1, (1 - k) * 3))
    }
  }
}
