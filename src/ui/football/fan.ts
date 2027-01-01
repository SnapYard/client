import { targets } from '../../core/football/field.ts'
import { el } from '../dom.ts'
import type { Targets } from './targets.ts'

/**
 * Where to slide for each receiver, in degrees: 0 is right and 90 is up. Three forward and two back, as far apart as five can
 * be, and numbered in order round the wheel: 1, 2 and 3 in front from left to right, then 4 behind on the right and 5 behind
 * on the left.
 */
export const WAYS = [162, 90, 18, 306, 234]
/** How far a finger moves before it means a number, in pixels on a small phone. The rest of the fan is in the same measure. */
export const DEAD = 28
/** How far the numbers are from the middle of the fan, and half the width of one. */
const REACH = 76,
  HALF = 20,
  /** The least that a number keeps from the edge of the screen, or from a notch or the bar along the bottom. */
  EDGE = 10,
  /** How far the middle of any number is from the finger at least. */
  CLEAR = 50,
  /** How far the knob goes. */
  KNOB = 34,
  /** The width of the Throw button there. A narrow screen squeezes the button, but never the fan. */
  WIDTH = 82

/**
 * How far the middle of the fan lies to the left of the finger and above it, the best first. Beside it the hand covers no number.
 * In a narrow place the fan comes closer, and then so close that the finger is inside it: the field above stays in sight.
 */
const PLACES = [
  [86, 28],
  [82, 26],
  [32, 12],
]

/** Degrees counterclockwise from one direction to another. */
const turn = (from: number, to: number) => (((to - from) % 360) + 360) % 360

/** Which number a finger that has moved this far points to, or 0 while it is still a tap. Straight down, between 4 and 5, is 4. */
export function pick(dx: number, dy: number, dead = DEAD) {
  if (Math.hypot(dx, dy) <= dead) return 0
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI,
    off = WAYS.map(way => Math.min(turn(way, angle), turn(angle, way)))
  return off.indexOf(Math.min(...off)) + 1
}

/** How far it is from a point to the edge of the screen in a direction given by its cosine and sine. */
const room = (x: number, y: number, c: number, s: number) =>
  Math.min(
    Math.abs(c) < 0.01 ? Infinity : (c > 0 ? innerWidth - x : x) / Math.abs(c),
    Math.abs(s) < 0.01 ? Infinity : (s > 0 ? innerHeight - y : y) / Math.abs(s),
  )

/** Each number from the middle of the fan, across and down, on a small phone. */
const SPOTS = WAYS.map(way => {
    const a = (way * Math.PI) / 180
    return { x: Math.cos(a) * REACH, y: -Math.sin(a) * REACH }
  }),
  across = SPOTS.map(s => s.x),
  down = SPOTS.map(s => s.y)

/** What of the screen is free for the fan. */
export interface Free {
  left: number
  top: number
  right: number
  bottom: number
  /** Where the stick ends, which is the other thumb's. */
  stick: number
}
/** Where the middle of the fan goes for a finger that came down here: beside it if it can, with every number whole on the screen and none under the finger. */
export function middle(finger: { x: number; y: number }, u: number, free: Free) {
  const edge = (HALF + EDGE) * u,
    least = Math.max(free.left + edge, free.stick) - Math.min(...across) * u,
    most = free.right - edge - Math.max(...across) * u,
    highest = free.top + edge - Math.min(...down) * u,
    lowest = free.bottom - edge - Math.max(...down) * u
  let x = 0,
    y = 0
  for (const [beside, above] of PLACES) {
    x = Math.min(most, Math.max(least, finger.x - beside * u))
    y = Math.max(highest, Math.min(lowest, finger.y - above * u))
    if (SPOTS.every(s => Math.hypot(x + s.x * u - finger.x, y + s.y * u - finger.y) >= CLEAR * u)) return { x, y }
  }
  // Near the bottom of a narrow screen it goes up until the finger is clear of every number.
  for (const s of SPOTS) {
    const off = Math.abs(x + s.x * u - finger.x)
    if (off < CLEAR * u) y = Math.min(y, finger.y - Math.sqrt((CLEAR * u) ** 2 - off ** 2) - s.y * u)
  }
  return { x, y: Math.max(highest, y) }
}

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

/** Hold Throw and slide the way a number lies from the middle of the fan, which opens beside the finger. A tap, or a slide that comes back, throws the ball away. */
export class Fan {
  private readonly sectors = WAYS.map(sector)
  private readonly numbers = targets.map(k => el('b', {}, String(k)))
  private readonly page = el('div', { className: 'bay-fan', hidden: true }, ...this.sectors, ...this.numbers)
  private readonly field: Targets
  private readonly button: HTMLElement
  private readonly stick: HTMLElement
  private finger = -1
  private x = 0
  private y = 0
  private scale = 1
  constructor(root: HTMLElement, button: HTMLElement, stick: HTMLElement, field: Targets, send: (k: string) => void) {
    this.field = field
    this.button = button
    this.stick = stick
    // The number over each receiver shows the way as well, where no thumb hides it.
    for (const [n, b] of field.buttons.entries()) b.style.setProperty('--way', -WAYS[n] + 'deg')
    this.page.setAttribute('aria-hidden', 'true')
    root.append(this.page)
    button.addEventListener('pointermove', e => {
      if (e.pointerId !== this.finger) return
      this.light(this.at(e))
      this.follow(e.clientX - this.x, e.clientY - this.y)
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
    this.follow(0, 0)
    this.update()
  }
  private lay() {
    const u = this.scale,
      style = getComputedStyle(this.page),
      inset = (side: string) => parseFloat(style.getPropertyValue('--' + side)) || 0,
      { x, y } = middle({ x: this.x, y: this.y }, u, {
        left: inset('left'),
        top: inset('top'),
        right: innerWidth - inset('right'),
        bottom: innerHeight - inset('bottom'),
        stick: this.stick.getBoundingClientRect().right,
      })
    this.page.style.left = x + 'px'
    this.page.style.top = y + 'px'
    this.page.style.setProperty('--u', u + 'px')
    for (const [n, b] of this.numbers.entries()) {
      b.style.left = SPOTS[n].x * u + 'px'
      b.style.top = SPOTS[n].y * u + 'px'
    }
  }
  /** The knob in the middle goes the way the finger goes, and stops before the numbers. */
  private follow(dx: number, dy: number) {
    const k = Math.min(1, (KNOB * this.scale) / (Math.hypot(dx, dy) || 1))
    this.page.style.setProperty('--x', dx * k + 'px')
    this.page.style.setProperty('--y', dy * k + 'px')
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
  /** A finger that came down close to the edge has less far to go toward it: half of what is left, so that it never has to reach the edge itself. */
  private at(e: PointerEvent) {
    const dx = e.clientX - this.x,
      dy = e.clientY - this.y,
      d = Math.hypot(dx, dy) || 1,
      left = room(this.x, this.y, dx / d, dy / d)
    return pick(dx, dy, Math.min(DEAD * this.scale, Math.max(10, left * 0.5)))
  }
  private light(k: number) {
    for (const all of [this.sectors, this.numbers, this.field.buttons])
      for (const [n, b] of all.entries()) b.classList.toggle('picked', n + 1 === k)
  }
}
