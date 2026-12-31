import { clearSpot, taken, type Box } from './clear.ts'
import { el } from './dom.ts'

export interface Spot {
  x: number
  y: number
}
/** What there is to draw over the map, all of it in pixels. */
export interface Drawing {
  /** Boulders in the air, and the way each has come. */
  flights: { path: Spot[]; color: string; mine: boolean }[]
  /** Your last shot: how it flew, and where it came down. */
  last: Spot[]
  /** Where your boulders came down, latest first. */
  marks: Spot[]
  /** Your catapult, the way it points on the screen, and how far it has loaded, from 0 to 1. */
  gun: { at: Spot; load: number } | null
  /**
   * The way the boulder would go if you let go now, a twentieth of a second from one to the next, each with how many
   * meters up it is there. It ends at the first thing in its way, and `struck` says that this is a piece.
   */
  aim: { path: (Spot & { up: number })[]; struck: boolean } | null
  pull: {
    from: Spot
    to: Spot
    /** Where the finger was for the shot before, seen from where this pull began. */
    was: { at: Spot; power: number } | null
    /** From 0 to 1, or null while it is too short to fire. */
    power: number | null
  } | null
}
interface Events {
  down(e: PointerEvent): void
  move(e: PointerEvent): void
  up(e: PointerEvent, cut: boolean): void
  high(on: boolean): void
  /** The place to watch, or -1 for the map. */
  watch(n: number): void
}
const percent = (v: number) => `${Math.round(v * 100)}%`
/** Pixels wider on each side for every meter a boulder is up, and how many points of its way lie between two beads. */
const WIDER = 0.42,
  BEAD = 4

/** Drawn over the map in a siege with fingers: the band you pull back, the flights and where they landed. */
export class SlingHud {
  readonly root = el('div', { className: 'sling' })
  private readonly canvas = el('canvas')
  private readonly surface = el('div', { className: 'surface' }, this.canvas)
  private readonly hint = el('p', { className: 'tell' })
  private readonly arcs: HTMLButtonElement[]
  private readonly arc: HTMLElement
  private readonly isles = el('div', { className: 'arc isles' })
  private readonly does: Events
  private readonly pen = this.canvas.getContext('2d')!
  private key = ''
  /** Where the number stands beside the pull, so that it stays there while there is room. */
  private beside: number | null = null
  constructor(does: Events) {
    this.does = does
    this.arcs = [false, true].map(high => {
      const b = el('button', { textContent: high ? 'High' : 'Low', tabIndex: -1 })
      b.onclick = () => does.high(high)
      return b
    })
    this.arc = el('div', { className: 'arc' }, el('span', { textContent: 'Throw' }), ...this.arcs)
    this.root.append(this.surface, this.hint, this.arc, this.isles)
    const { surface } = this
    surface.onpointerdown = e => {
      e.preventDefault()
      try {
        surface.setPointerCapture(e.pointerId)
      } catch {
        // the finger has already gone
      }
      does.down(e)
    }
    surface.onpointermove = e => does.move(e)
    surface.onpointerup = e => does.up(e, false)
    surface.onpointercancel = e => does.up(e, true)
  }
  update(s: {
    high: boolean
    hint: string
    /** Once you are out: whose island there is to watch. */
    watching: { n: number; name: string; out: boolean }[] | null
    watched: number
  }) {
    const key = JSON.stringify(s)
    if (key === this.key) return
    this.key = key
    this.arcs.forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === s.high)))
    this.arc.hidden = !!s.watching
    this.isles.hidden = !s.watching
    this.isles.replaceChildren(
      ...[{ n: -1, name: 'Map', out: false }, ...(s.watching ?? [])].map(p => {
        const b = el('button', { textContent: p.name, className: p.out ? 'gone' : '', tabIndex: -1 })
        b.setAttribute('aria-pressed', String(p.n === s.watched))
        b.onclick = () => this.does.watch(p.n)
        return b
      }),
    )
    this.hint.hidden = !s.hint
    this.hint.textContent = s.hint
  }
  draw(d: Drawing) {
    const { canvas, pen: p } = this,
      k = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(innerWidth * k) || canvas.height !== Math.round(innerHeight * k)) {
      canvas.width = Math.round(innerWidth * k)
      canvas.height = Math.round(innerHeight * k)
    }
    p.setTransform(k, 0, 0, k, 0, 0)
    p.clearRect(0, 0, innerWidth, innerHeight)
    p.lineCap = p.lineJoin = 'round'
    if (d.last.length > 1) this.line(d.last, '#ffffffb0', 2.5, [1, 8])
    d.marks.forEach((m, i) => this.cross(m, 1 - i * 0.34, i === 0))
    for (const f of d.flights) {
      if (f.path.length > 1) this.line(f.path, f.color, f.mine ? 4 : 2.5, [])
      this.dot(f.path[f.path.length - 1], f.mine ? 8 : 6, f.color)
    }
    if (d.gun && d.gun.load < 1) {
      this.ring(d.gun.at, 19, 1, '#071d39b0')
      this.ring(d.gun.at, 19, d.gun.load, '#ffd135')
    }
    const { pull } = d
    if (!pull) {
      this.beside = null
      return
    }
    if (pull.was) {
      this.dot(pull.was.at, 15, '#ffffff38', '#ffffffc0')
      this.text(`Last ${percent(pull.was.power)}`, { x: pull.was.at.x, y: pull.was.at.y + 31 }, 14, '#ffffffe0')
    }
    const on = pull.power !== null,
      color = on ? '#ffd135' : '#ffffffa0'
    this.dot(pull.from, 7, '#ffffffd0')
    this.line([pull.from, pull.to], '#071d39a0', 11, [])
    this.line([pull.from, pull.to], color, 6, [])
    this.dot(pull.to, 24, color)
    if (on && d.aim) this.flight(d.aim)
    this.number(pull, on ? (d.aim?.path ?? []) : [])
  }
  /** How hard it is pulled: what you aim by, so it comes last and stands where nothing else is. */
  private number({ from, to, power }: NonNullable<Drawing['pull']>, path: (Spot & { up: number })[]) {
    const on = power !== null,
      says = on ? percent(power) : 'Let go to cancel',
      size = on ? 34 : 18,
      dx = from.x - to.x,
      dy = from.y - to.y,
      l = Math.hypot(dx, dy) || 1,
      // Along the band and across it, from where the finger came down. The first is past its end.
      ways = on
        ? [
            [46, 0],
            [20, 74],
            [20, -74],
            [-l / 2, 74],
            [-l / 2, -74],
            [96, 0],
            [70, 100],
            [70, -100],
          ]
        : [
            [48, 0],
            [0, 100],
            [0, -100],
            [96, 0],
          ],
      { half } = this.fit(says, size),
      spots = ways.map(([a, b], n) => ({
        n,
        ...this.within({ x: from.x + (dx * a - dy * b) / l, y: from.y + (dy * a + dx * b) / l }, half, size),
      })),
      round = (s: Spot, r: number): Box => ({ left: s.x - r, right: s.x + r, top: s.y - r, bottom: s.y + r }),
      boxes = [
        ...taken(),
        ...path.map(s => round(s, 5 + s.up * WIDER)),
        ...path.slice(-1).map(s => round(s, 18)),
        ...[0, 0.2, 0.4, 0.6, 0.8].map(k => round({ x: from.x - dx * k, y: from.y - dy * k }, 8)),
        round(to, 26),
      ],
      was = spots.filter(s => s.n === this.beside),
      spot = clearSpot([...was, ...spots.filter(s => s.n !== this.beside)], half * 2, size * 1.2, boxes)
    this.beside = spot.n
    this.text(says, spot, size, '#fff')
  }
  /**
   * The whole of the way it will go, seen from above as everything is here: a rock that climbs comes nearer, so the
   * band is as wide as the rock is high, and a bead rides it for every fifth of a second. Then where it comes down.
   */
  private flight({ path, struck }: NonNullable<Drawing['aim']>) {
    if (path.length < 2) return
    const { pen: p } = this,
      half = (up: number) => 1.6 + up * WIDER,
      // On each side of every point, at right angles to the way it goes there.
      sides = path.map((s, i) => {
        const a = path[Math.max(0, i - 1)],
          b = path[Math.min(path.length - 1, i + 1)],
          l = Math.hypot(b.x - a.x, b.y - a.y) || 1,
          w = half(s.up)
        return { x: (-(b.y - a.y) / l) * w, y: ((b.x - a.x) / l) * w }
      }),
      band = () => {
        p.beginPath()
        path.forEach((s, i) => p.lineTo(s.x + sides[i].x, s.y + sides[i].y))
        for (let i = path.length - 1; i >= 0; i--) p.lineTo(path[i].x - sides[i].x, path[i].y - sides[i].y)
        p.closePath()
      }
    band()
    p.strokeStyle = '#071d39c0'
    p.lineWidth = 3.5
    p.stroke()
    p.fillStyle = '#ffd13578'
    p.fill()
    for (let i = BEAD; i < path.length - 1; i += BEAD) this.dot(path[i], half(path[i].up) + 0.6, '#ffd135')
    const end = path[path.length - 1]
    this.ring(end, 15, 1, '#071d39')
    p.lineWidth = 3.5
    p.strokeStyle = struck ? '#ffd135' : '#ffffff'
    p.beginPath()
    p.arc(end.x, end.y, 15, 0, 7)
    p.stroke()
    this.dot(end, 4.5, struck ? '#ffd135' : '#ffffff')
  }
  private line(list: Spot[], color: string, width: number, dash: number[]) {
    const { pen: p } = this
    p.strokeStyle = color
    p.lineWidth = width
    p.setLineDash(dash)
    p.beginPath()
    for (const s of list) p.lineTo(s.x, s.y)
    p.stroke()
    p.setLineDash([])
  }
  private dot(s: Spot, r: number, color: string, edge = '#071d39') {
    const { pen: p } = this
    p.beginPath()
    p.arc(s.x, s.y, r, 0, 7)
    p.fillStyle = color
    p.fill()
    p.strokeStyle = edge
    p.lineWidth = 2
    p.stroke()
  }
  private ring(s: Spot, r: number, share: number, color: string) {
    const { pen: p } = this
    p.beginPath()
    p.arc(s.x, s.y, r, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2)
    p.strokeStyle = color
    p.lineWidth = 5
    p.stroke()
  }
  private cross(s: Spot, alpha: number, latest: boolean) {
    const { pen: p } = this,
      r = latest ? 8 : 6
    p.globalAlpha = Math.max(0.25, alpha)
    for (const [color, width] of [
      ['#071d39', latest ? 7 : 5],
      [latest ? '#ffd135' : '#fff', latest ? 4 : 2.5],
    ] as const) {
      this.line(
        [
          { x: s.x - r, y: s.y - r },
          { x: s.x + r, y: s.y + r },
        ],
        color,
        width,
        [],
      )
      this.line(
        [
          { x: s.x + r, y: s.y - r },
          { x: s.x - r, y: s.y + r },
        ],
        color,
        width,
        [],
      )
    }
    p.globalAlpha = 1
  }
  /** Takes the pen for letters of this size, and says how far these reach to each side. */
  private fit(t: string, size: number) {
    const { pen: p } = this
    p.font = `${size}px "Lilita One", sans-serif`
    p.textAlign = 'center'
    p.textBaseline = 'middle'
    return { half: p.measureText(t).width / 2 + 8 }
  }
  private within(s: Spot, half: number, size: number): Spot {
    return { x: Math.max(half, Math.min(innerWidth - half, s.x)), y: Math.max(size, s.y) }
  }
  private text(t: string, s: Spot, size: number, color: string) {
    const { pen: p } = this,
      { half } = this.fit(t, size),
      { x, y } = this.within(s, half, size)
    p.strokeStyle = '#071d39'
    p.lineWidth = size / 5
    p.strokeText(t, x, y)
    p.fillStyle = color
    p.fillText(t, x, y)
  }
}
