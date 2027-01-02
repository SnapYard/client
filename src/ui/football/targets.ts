import {
  clamp,
  control,
  loose,
  pos,
  qb,
  team,
  throwing,
  targets,
  side,
  COUNT,
  type Field,
} from '../../core/football/field.ts'
import { catchCue } from '../../core/football/receiver.ts'
import { OFFENSE, numbers } from '../../core/football/book.ts'
import { call } from '../../core/football/plays.ts'
import type { Stadium } from '../../render/football.ts'
import { ahead } from '../../render/ahead.ts'
import { el } from '../dom.ts'
import { button } from './lineup.ts'

const dutyLabel = {
  cover: 'Cover',
  zone: 'Zone',
  spy: 'Spy QB',
  rush: 'Rush QB',
  stop: 'Stop QB',
  force: 'Force',
  contain: 'Contain',
  fit: 'Fill gap',
}
interface Label {
  x: number
  y: number
  w: number
  h: number
}
/** The tap area follows the shirt, even in a tight group of crossing routes.
 * Resolve collisions in screen space. A leader points back to a displaced label's player. */
function place(
  used: Label[],
  v: { x: number; y: number },
  w: number,
  h: number,
  low: number,
  high: number,
  lift = h * 0.36,
) {
  const ax = (1 + v.x) * 0.5 * innerWidth,
    ay = (1 - v.y) * 0.5 * innerHeight
  const x = clamp(ax, 5 + w / 2, innerWidth - 5 - w / 2),
    y = clamp(ay - lift, low + h / 2, high - h / 2)
  const result = { x, y, w, h }
  let cost = Infinity
  for (let n = 0; n < 10; n++) {
    if (cost < n * n * 12 * 12) break
    for (let j = n ? -n : 0; j <= n; j++)
      for (let k = -n; k <= n; k++) {
        if (Math.abs(j) !== n && Math.abs(k) !== n) continue
        const dx = j * 12,
          dy = k * 12,
          c = dx * dx * 1.3 + dy * dy * (k > 0 ? 1.49 : 1)
        if (c >= cost || x + dx < w / 2 || x + dx > innerWidth - w / 2 || y + dy < low + h / 2 || y + dy > high - h / 2)
          continue
        if (used.some(a => Math.abs(x + dx - a.x) < (w + a.w) / 2 && Math.abs(y + dy - a.y) < (h + a.h) / 2)) continue
        result.x = x + dx
        result.y = y + dy
        cost = c
      }
  }
  used.push(result)
  return { ...result, dx: ax - result.x, dy: ay - result.y }
}
export class Targets {
  /** The passer may throw to a number now. */
  ready = false
  private below = false
  private readonly stem = el('i')
  private readonly label = el('b')
  private readonly pin = el('span', { className: 'bay-cover', hidden: true }, this.stem, this.label)
  private readonly marks = Array.from({ length: COUNT }, () => el('span', { className: 'bay-marker', hidden: true }))
  readonly buttons = targets.map(k => {
    const b = button('Digit' + k, 'bay-target', 'Throw to ' + OFFENSE[k][1], el('i'), el('b', {}, String(k)))
    b.hidden = true
    return b
  })
  constructor(root: HTMLElement, send: (k: string) => void) {
    root.append(...this.buttons, ...this.marks, this.pin)
    for (const b of this.buttons)
      b.onpointerdown = e => {
        e.preventDefault()
        if (!b.disabled) send(b.dataset.code!)
      }
  }
  private point(
    view: Stadium,
    used: Label[],
    low: number,
    high: number,
    project: (shirt: number, height?: number) => { x: number; y: number; z: number },
  ) {
    const job = view.chalk.focus
    if (!job) {
      this.pin.hidden = true
      this.below = false
      return
    }
    const n = job.shirt
    const feet = n >= 0 ? project(n, 0) : view.chalk.area.getWorldPosition(view.c.position.clone()).project(view.c)
    this.pin.hidden = !ahead(feet)
    if (this.pin.hidden) return
    // The defender often lines up right above his man on screen. Lead
    // from the turf unless the controls leave more room above the helmet.
    const bottom = ((1 - feet.y) * innerHeight) / 2
    this.below = n >= 0 ? bottom < high - (this.below ? 44 : 60) : bottom < low + 40
    const v = this.below || n < 0 ? feet : project(n)
    if (n >= 0) {
      const top = ((1 - (this.below ? project(n) : v).y) * innerHeight) / 2
      used.push({ x: ((1 + feet.x) * innerWidth) / 2, y: (top + bottom) / 2, w: 36, h: bottom - top + 24 })
      if (this.below) v.y -= 14 / innerHeight
    }
    const text =
      n >= 0 && (job.kind === 'cover' || job.kind === 'zone')
        ? (job.kind === 'cover' ? 'Cover #' : 'Watch #') + numbers[team(n)][pos(n)]
        : dutyLabel[job.kind]
    if (this.label.textContent !== text) this.label.textContent = text
    const { x, y, dx, dy } = place(used, v, 94, 28, low, high, this.below ? -30 : 30)
    this.pin.style.left = x + 'px'
    this.pin.style.top = y + 'px'
    this.stem.style.width = Math.hypot(dx, dy) + 'px'
    this.stem.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)'
  }
  update(s: Field, i: number, view: Stadium) {
    const live = s.phase === 'set' || s.phase === 'live'
    const mine = control(s, i),
      pass = live && throwing(s, mine) && !s.exchange && s.players[mine].move !== 'throw'
    this.ready = pass && s.phase === 'live'
    const used: Label[] = []
    const low = Math.min(innerHeight * 0.22, view.shots.frame.top * innerHeight - 5),
      high = Math.max(low + 100, view.shots.frame.bottom * innerHeight)
    const project = (n: number, height = 2.19) => {
      const v = view.shirts.players[n].fig.root.position.clone()
      v.y += height
      return v.project(view.c)
    }
    for (const k of targets) {
      const btn = this.buttons[k - 1]
      btn.hidden = !pass
      if (!pass) continue
      const n = qb(s) + k
      const v = project(n)
      const { x, y, dx, dy } = place(used, v, 44, 44, low, high)
      btn.disabled = s.phase === 'set'
      btn.classList.toggle('primary', call(s).primary === k)
      btn.classList.toggle('asking', s.players[n].ask > 0)
      btn.style.left = x + 'px'
      btn.style.top = y + 'px'
      const stem = btn.querySelector('i')!
      stem.style.width = Math.max(0, Math.hypot(dx, dy) - 3) + 'px'
      stem.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)'
    }
    for (const [n, m] of this.marks.entries()) {
      const owns =
          s.carrier === n &&
          view.chalk.focus?.shirt !== n &&
          !s.flight &&
          !loose(s) &&
          (!s.kick || s.kick.stage === 'return'),
        yours = mine === n,
        asked = s.players[n].ask > 0 && side(i) === team(n) && !pass
      m.hidden =
        (s.kick?.stage !== 'return' && !!s.kick && (!yours || s.kick.stage === 'air')) ||
        (!live && s.phase !== 'huddle') ||
        (!owns && !yours && !asked)
      if (m.hidden) continue
      // The tag comes down with a runner who slides or lies on the turf.
      const v = project(n, ['slide', 'grounded'].includes(s.players[n].move) ? 1.25 : 2.19)
      if (!ahead(v) || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.04) {
        m.hidden = true
        continue
      }
      const cue = yours && live ? catchCue(s, n) : ''
      m.classList.toggle('play-ball', !!cue)
      const { x, y } = place(used, v, cue ? 74 : 54, 27, low, high)
      const text = cue || (asked ? 'Here!' : yours ? 'You' : 'Ball')
      if (m.textContent !== text) m.textContent = text
      m.classList.toggle('mine', yours)
      m.style.left = x + 'px'
      m.style.top = y + 8 + 'px'
    }
    this.point(view, used, low, high, project)
  }
}
