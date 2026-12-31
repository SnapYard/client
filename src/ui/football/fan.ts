import { targets } from '../../core/football/field.ts'
import { el } from '../dom.ts'
import type { Targets } from './targets.ts'

/** Where to slide for each receiver, in degrees: 0 is right and 90 is up. Three forward and two back, as far apart as five can be. */
export const WAYS = [234, 162, 90, 18, 306]
/** How far a finger moves before it means a number, in pixels on a small phone. The rest of the fan is in the same measure. */
export const DEAD = 28
const REACH = 76,
  HALF = 20,
  /** The room that a number has at least between the finger and the edge of the screen. */
  NEAR = 34,
  EDGE = 4,
  /** The width of the Throw button there. A narrow screen squeezes the button, but never the fan. */
  WIDTH = 82

/** Degrees counterclockwise from one direction to another. */
const turn = (from: number, to: number) => (((to - from) % 360) + 360) % 360

/** Which number a finger that has moved this far points to, or 0 while it is still a tap. Straight down, between 1 and 5, is 1. */
export function pick(dx: number, dy: number, dead = DEAD) {
  if (Math.hypot(dx, dy) <= dead) return 0
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI,
    off = WAYS.map(way => Math.min(turn(way, angle), turn(angle, way)))
  return off.indexOf(Math.min(...off)) + 1
}

/** How far it is from a point to the edge of the screen, `inset` before it, in a direction given by its cosine and sine. */
const room = (x: number, y: number, c: number, s: number, inset = 0) =>
  Math.min(
    Math.abs(c) < 0.01 ? Infinity : ((c > 0 ? innerWidth - x : x) - inset) / Math.abs(c),
    Math.abs(s) < 0.01 ? Infinity : ((s > 0 ? innerHeight - y : y) - inset) / Math.abs(s),
  )

/** A sector ends halfway to its neighbors. The page counts clockwise from the top. */
function sector(way: number) {
  const others = WAYS.filter(w => w !== way),
    left = Math.min(...others.map(w => turn(way, w))) / 2,
    right = Math.min(...others.map(w => turn(w, way))) / 2,
    i = el('i')
  i.style.setProperty('--from', 90 - way - left + 'deg')
  i.style.setProperty('--wide', left + right + 'deg')
  return i
}

/** Hold Throw and slide to a number. It opens around the finger. A tap, or a slide that comes back, throws the ball away. */
export class Fan {
  private readonly sectors = WAYS.map(sector)
  private readonly numbers = targets.map(k => el('b', {}, String(k)))
  private readonly page = el('div', { className: 'bay-fan', hidden: true }, ...this.sectors, ...this.numbers)
  private readonly field: Targets
  private readonly button: HTMLElement
  private finger = -1
  private x = 0
  private y = 0
  private scale = 1
  constructor(root: HTMLElement, button: HTMLElement, field: Targets, send: (k: string) => void) {
    this.field = field
    this.button = button
    // The number over each receiver shows the way as well, where no thumb hides it.
    for (const [n, b] of field.buttons.entries()) b.style.setProperty('--way', -WAYS[n] + 'deg')
    this.page.setAttribute('aria-hidden', 'true')
    root.append(this.page)
    button.addEventListener('pointermove', e => {
      if (e.pointerId === this.finger) this.light(this.at(e))
    })
    button.addEventListener('pointerup', e => {
      if (e.pointerId !== this.finger) return
      const k = this.at(e)
      this.close()
      send(k ? 'Digit' + k : 'KeyX')
    })
    for (const lost of ['pointercancel', 'lostpointercapture'] as const)
      button.addEventListener(lost, e => {
        if (e.pointerId === this.finger) this.close()
      })
  }
  get open() {
    return this.finger >= 0
  }
  start(e: PointerEvent) {
    if (this.open) return
    this.finger = e.pointerId
    this.x = e.clientX
    this.y = e.clientY
    this.scale = Math.max(1, this.button.offsetWidth / WIDTH)
    this.button.setPointerCapture(this.finger)
    this.lay()
    this.page.hidden = false
    this.light(0)
    this.update()
  }
  /** Each number lies in its own direction, and closer to the finger where the screen ends. */
  private lay() {
    const u = this.scale,
      inset = (HALF + EDGE) * u,
      least = inset + NEAR * u,
      x = Math.max(least, Math.min(innerWidth - least, this.x)),
      y = Math.max(least, Math.min(innerHeight - least, this.y))
    this.page.style.left = x + 'px'
    this.page.style.top = y + 'px'
    this.page.style.setProperty('--u', u + 'px')
    for (const [n, b] of this.numbers.entries()) {
      const a = (WAYS[n] * Math.PI) / 180,
        c = Math.cos(a),
        s = -Math.sin(a),
        far = Math.min(REACH * u, room(x, y, c, s, inset))
      b.style.left = c * far + 'px'
      b.style.top = s * far + 'px'
    }
  }
  /** Closes when there is nobody left to throw to. Letting go then does nothing. */
  update() {
    if (!this.open) return
    if (!this.field.ready) return this.close()
    for (const [n, b] of this.numbers.entries())
      for (const c of ['primary', 'asking']) b.classList.toggle(c, this.field.buttons[n].classList.contains(c))
  }
  close() {
    this.finger = -1
    this.page.hidden = true
    this.light(0)
  }
  /** A finger that came down close to the edge has less far to go toward it. */
  private at(e: PointerEvent) {
    const dx = e.clientX - this.x,
      dy = e.clientY - this.y,
      d = Math.hypot(dx, dy) || 1,
      left = room(this.x, this.y, dx / d, dy / d)
    return pick(dx, dy, Math.min(DEAD * this.scale, Math.max(12, left * 0.6)))
  }
  private light(k: number) {
    for (const all of [this.sectors, this.numbers, this.field.buttons])
      for (const [n, b] of all.entries()) b.classList.toggle('picked', n + 1 === k)
  }
}
