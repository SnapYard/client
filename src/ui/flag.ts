import type { PerspectiveCamera, Vector3 } from 'three'
import type { Battle, Fighter } from '../core/battle.ts'
import { COLORS } from '../core/heroes.ts'
import { device } from './device.ts'
import { el, svg } from './dom.ts'
import { ahead } from '../render/ahead.ts'

/** The flag, for the pointers and the score. */
const FLAG = '<path d="M6 21V4M6 4.500c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>',
  FORT = '<path d="M4 21V9l3 2V8l5 3 5-3v3l3-2v12zM10 21v-5h4v5"/>'
/** Pixels between a marker and what it must not cover. */
const GAP = 4
export const hexOf = (n: number) => `#${COLORS[n].hex.toString(16).padStart(6, '0')}`
export const time = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`
const set = (e: HTMLElement, t: string) => {
  if (e.textContent !== t) e.textContent = t
}
/** What every battle has on screen, and capture the flag fills in its own way. */
export interface Board {
  task: HTMLElement
  clock: HTMLElement
  top: HTMLElement
  crew: { root: HTMLElement; name: HTMLElement; note: HTMLElement; score: HTMLElement }[]
  down: HTMLElement
}

/** Capture the flag: the score, who has it, and which way to go. */
export class FlagHud {
  private readonly board: Board
  /** Points at the flag, and at your fort while you are carrying it, wherever they are. */
  readonly marks = ['flag', 'fort'].map(kind => {
    const far = el('b'),
      icon = el('i'),
      root = el('div', { className: `mark ${kind}`, hidden: true }, icon, far)
    icon.append(svg(kind === 'flag' ? FLAG : FORT))
    return { root, far }
  })
  constructor(board: Board) {
    this.board = board
  }
  private pin(n: number, at: Vector3 | null, camera: PerspectiveCamera, me: Fighter) {
    const { root, far } = this.marks[n]
    root.hidden = !at
    if (!at) return
    const d = Math.round(at.distanceTo(me.pos)),
      p = at
        .clone()
        .setY(at.y + 3.6)
        .project(camera),
      behind = !ahead(p)
    let x = behind ? -p.x : p.x,
      y = behind ? -1 : p.y
    if (behind && Math.abs(x) < 0.3) x = x < 0 ? -0.9 : 0.9 // off to one side, clear of your own bars
    const w = innerWidth / 2,
      h = innerHeight / 2
    x = Math.max(-1 + 70 / w, Math.min(1 - 70 / w, x)) * w + w
    // A phone on its side has little height to spare.
    const low = Math.min(240, h * 0.8),
      high = Math.min(230, h * 0.7)
    y = h - Math.max(-1 + low / h, Math.min(1 - high / h, y)) * h
    if (me.down && device.touch) [x, y] = this.beside(root, x, y, camera, me)
    root.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    const t = `${d} m`
    if (far.textContent !== t) far.textContent = t
    root.classList.toggle('near', d < 5)
  }
  /** Seen from above you lie in the middle of the screen, with the words about it under you. A marker that would cover either goes beside you. */
  private beside(root: HTMLElement, x: number, y: number, camera: PerspectiveCamera, me: Fighter): [number, number] {
    const wide = root.offsetWidth / 2 + GAP,
      high = root.offsetHeight / 2 + GAP,
      // About a meter each way, which is as far as you reach.
      reach = Math.min(innerWidth, innerHeight) * 0.09,
      p = me.pos.clone().project(camera),
      you = { x: ((1 + p.x) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 }
    y = Math.min(y, this.board.down.getBoundingClientRect().top - high)
    if (Math.abs(x - you.x) < wide + reach && Math.abs(y - you.y) < high + reach)
      x = you.x + (x < you.x ? -1 : 1) * (wide + reach)
    return [x, y]
  }
  show(b: Battle, me: Fighter, camera: PerspectiveCamera) {
    const { task, clock, top, crew, down } = this.board,
      c = b.contest!,
      nameOf = (f: Fighter) => (f === me ? 'You' : b.names[f.side])
    set(clock, b.phase === 'rest' ? String(Math.ceil(b.left)) : c.sudden ? 'First to lead wins' : time(c.left))
    set(
      task,
      b.phase === 'rest'
        ? 'Get ready'
        : c.next > 0
          ? `New flag in ${Math.ceil(c.next)}`
          : c.by === me
            ? 'Take it to your fort!'
            : c.by
              ? `${nameOf(c.by)} has the flag`
              : c.lost
                ? 'The flag is loose!'
                : 'Flag in the middle',
    )
    top.classList.toggle('sudden', c.sudden)
    top.classList.toggle('late', b.phase === 'play' && !c.sudden && c.left < 30)
    crew.forEach((k, i) => {
      const f = b.heroes[i]
      k.root.hidden = !f
      if (!f) return
      set(k.name, nameOf(f))
      set(k.note, c.by === f ? 'Has the flag' : f.down ? 'Down' : '')
      set(k.score, String(f.flags))
      k.root.style.setProperty('--c', hexOf(i))
      k.root.classList.toggle('down', f.down)
      k.root.classList.toggle('has', c.by === f)
      k.root.style.order = String(c.order.indexOf(f))
    })
    this.pin(0, b.phase === 'play' && c.next <= 0 && c.by !== me ? c.pos : null, camera, me)
    this.pin(1, c.by === me ? c.homes[me.side] : null, camera, me)
    this.marks[0].root.style.setProperty('--c', c.by ? hexOf(c.by.side) : '#ffc82e')
    this.marks[1].root.style.setProperty('--c', hexOf(me.side))
    if (me.down) set(down.lastChild as HTMLElement, `Back at your fort in ${Math.max(1, Math.ceil(me.back))}`)
  }
}
