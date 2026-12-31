import type { DefenseKind } from '../core/defenses.ts'
import { draw, el, guarded, svg } from './dom.ts'
import { time } from './flag.ts'

const ICONS: Record<DefenseKind, string> = {
  ballista: '<path d="M4 9c4-5 12-5 16 0M4 9l8 5 8-5M12 21V3M9.500 5.500 12 3l2.500 2.500"/>',
  cauldron: '<path d="M4 8h16M6 8c-2 7 1 12 6 12s8-5 6-12M9 5c0-2 2-1 2-3M14 5c0-2 2-1 2-3"/>',
  stakes: '<path d="M5 20 9 5l3 15M12 20l4-15 3 15M3 14h18"/>',
  font: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM12 11v6M9 14h6"/>',
  gate: '<path d="M4 21V9a8 8 0 0 1 16 0v12M9 21V4M15 21V4M4 11h16M4 16h16"/>',
  beacon: '<path d="M7 21h10M9 21l-1-8h8l-1 8M12 10c-3-2-1-4 0-7 1 3 3 5 0 7z"/>',
}
/** Short enough for a button. */
const NAMES: Record<DefenseKind, string> = {
  ballista: 'Ballista',
  cauldron: 'Fire',
  stakes: 'Stakes',
  font: 'Healing',
  gate: 'Gate',
  beacon: 'Beacon',
}
/** A place for a defense, where it is on the screen, and what it costs. */
export interface PlanSpot {
  n: number
  kind: DefenseKind
  name: string
  about: string
  x: number
  y: number
  level: number
  /** How good it can get, or 0 for what is only mended. */ levels: number
  /** Null when there is nothing more to buy here. */
  cost: number | null
  rich: boolean
}
interface Events {
  buy(n: number): void
  start(): void
  shut(): void
}

/** The castle from above: a button on every place for a defense. */
export class PlanHud {
  readonly root = el('div', { className: 'plan' })
  readonly opened = guarded(this.root)
  private readonly map = el('div', { className: 'ground' })
  private readonly lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly spots = el('div', { className: 'spots' })
  private readonly coins = el('b')
  private readonly left = el('span', { className: 'countdown' })
  private readonly go = el('button', { className: 'go-on brick red', textContent: 'Start wave', tabIndex: -1 })
  private box: DOMRect | null = null
  private key = ''
  private readonly does: Events
  constructor(does: Events) {
    this.does = does
    const walk = el('button', { className: 'walk', textContent: 'Walk around', tabIndex: -1 })
    walk.onclick = () => does.shut()
    this.go.onclick = () => does.start()
    this.root.append(
      el(
        'div',
        { className: 'head' },
        el('div', { className: 'coins' }, el('i'), this.coins),
        el('strong', { textContent: 'Choose a defense' }),
        this.left,
      ),
      this.map,
      this.lines,
      this.spots,
      el('div', { className: 'foot' }, walk, this.go),
    )
    new ResizeObserver(() => (this.box = null)).observe(this.map)
    addEventListener('resize', () => (this.box = null))
  }
  /** The part of the screen that is left for the castle. */
  get area() {
    const r = (this.box ??= this.map.getBoundingClientRect())
    return r.width > 40 && r.height > 40 ? r : new DOMRect(0, 0, innerWidth, innerHeight)
  }
  update(s: { coins: number; left: number; start: boolean }) {
    const next = `Next wave ${time(s.left)}`
    if (this.coins.textContent !== String(s.coins)) this.coins.textContent = String(s.coins)
    if (this.left.textContent !== next) this.left.textContent = next
    this.left.classList.toggle('late', s.left <= 5)
    this.go.hidden = !s.start
  }
  place(list: PlanSpot[]) {
    const key = JSON.stringify([list, this.area])
    if (key === this.key) return
    this.key = key
    // Prefer large targets. Tight clusters may need another pass at a slightly smaller size.
    let w = innerWidth < 600 || innerHeight < 520 ? 52 : 70
    let at = apart(list, w, w + 6, this.area)
    while (
      w > 44 &&
      at.some((a, i) => at.slice(i + 1).some(b => Math.abs(a.x - b.x) < w + 1 && Math.abs(a.y - b.y) < w + 7))
    ) {
      w -= 2
      at = apart(list, w, w + 6, this.area)
    }
    const h = w + 6
    this.root.style.setProperty('--w', `${w}px`)
    this.spots.replaceChildren(
      ...list.map((s, i) => {
        const full = s.cost === null,
          b = el(
            'button',
            { className: `spot ${s.kind}`, tabIndex: -1, disabled: full, title: `${s.name}. ${s.about}` },
            el('span', { className: 'icon' }),
            el('small', { textContent: NAMES[s.kind] }),
            el('b', { textContent: full ? (s.levels ? 'Max' : 'Intact') : String(s.cost) }),
          )
        b.ariaLabel = `${s.level ? 'Better ' : ''}${s.name}${full ? '' : `, ${s.cost} coins`}`
        b.firstElementChild!.replaceChildren(svg(ICONS[s.kind], w < 60 ? 22 : 32))
        if (s.level) b.append(el('i', { textContent: String(s.level) }))
        b.classList.toggle('poor', !full && !s.rich)
        b.classList.toggle('full', full)
        b.style.transform = `translate(${(at[i].x - w / 2).toFixed(0)}px, ${(at[i].y - h / 2).toFixed(0)}px)`
        b.onclick = () => this.does.buy(s.n)
        return b
      }),
    )
    // A line back to the place itself, where a button had to make way for another.
    draw(
      this.lines,
      list
        .map((s, i) =>
          Math.hypot(at[i].x - s.x, at[i].y - s.y) < 6
            ? ''
            : `<path d="M${at[i].x.toFixed(0)} ${at[i].y.toFixed(0)}L${s.x.toFixed(0)} ${s.y.toFixed(0)}"/><circle cx="${s.x.toFixed(0)}" cy="${s.y.toFixed(0)}" r="4"/>`,
        )
        .join(''),
    )
  }
}

/** Moves buttons off each other, no further than they must, and keeps them within the area. */
function apart(list: { x: number; y: number }[], w: number, h: number, r: DOMRect) {
  const at = list.map(s => ({ x: s.x, y: s.y })),
    gap = 5
  for (let n = 0; n < 400; n++) {
    let still = true
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const a = at[i],
          b = at[j],
          dx = b.x - a.x,
          dy = b.y - a.y,
          over = w + gap - Math.abs(dx),
          deep = h + gap - Math.abs(dy)
        if (over <= 0.5 || deep <= 0.5) continue
        still = false
        if (over < deep) {
          const s = (((dx || i - j) < 0 ? -1 : 1) * over) / 2
          a.x -= s
          b.x += s
        } else {
          const s = (((dy || i - j) < 0 ? -1 : 1) * deep) / 2
          a.y -= s
          b.y += s
        }
      }
    for (const p of at) {
      p.x = Math.max(r.left + w / 2, Math.min(r.right - w / 2, p.x))
      p.y = Math.max(r.top + h / 2, Math.min(r.bottom - h / 2, p.y))
    }
    if (still) break
  }
  return at
}
