import { el } from './dom.ts'
import type { Spot } from './sling.ts'

/** What there is to draw around your hero, in pixels. */
export interface Aiming {
  feet: Spot
  /** The arrow that says which way you face. */
  nose: Spot[] | null
  /** Where it will work, and how far off that may be. */
  area: Spot[] | null
  ring: Spot[] | null
  mark: Spot | null
  /** Whether letting go now does nothing. */
  cancel: boolean
  /** Foes nearby. Those off the screen get an arrow at its edge. */
  foes: Spot[]
}
const EDGE = 15,
  YELLOW = '#ffd135'

/** Drawn over a battle seen from above: which way you face, and where what you aim will land. */
export class AboveHud {
  readonly root = el('div', { className: 'over' })
  private readonly canvas = el('canvas')
  private readonly pen = this.canvas.getContext('2d')!
  constructor() {
    this.root.append(this.canvas)
  }
  draw(a: Aiming) {
    const { canvas, pen: p } = this,
      k = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(innerWidth * k) || canvas.height !== Math.round(innerHeight * k)) {
      canvas.width = Math.round(innerWidth * k)
      canvas.height = Math.round(innerHeight * k)
    }
    p.setTransform(k, 0, 0, k, 0, 0)
    p.clearRect(0, 0, innerWidth, innerHeight)
    p.lineCap = p.lineJoin = 'round'
    if (a.ring) this.shape(a.ring, null, '#ffffff90', 2)
    if (a.area) this.shape(a.area, '#ffd1354d', YELLOW, 3)
    if (a.mark) {
      p.beginPath()
      p.moveTo(a.feet.x, a.feet.y)
      p.lineTo(a.mark.x, a.mark.y)
      p.setLineDash([2, 9])
      this.stroke(YELLOW, 4)
      p.setLineDash([])
      p.beginPath()
      p.arc(a.mark.x, a.mark.y, 8, 0, 7)
      p.fillStyle = YELLOW
      p.fill()
      this.stroke('#071d39', 2)
    }
    if (a.nose) this.shape(a.nose, '#fff', '#071d39', 2)
    if (a.cancel) {
      p.font = '17px "Lilita One", sans-serif'
      p.textAlign = 'center'
      p.lineWidth = 5
      p.strokeStyle = '#071d39'
      p.fillStyle = '#fff'
      p.strokeText('Let go to cancel', a.feet.x, a.feet.y + 34)
      p.fillText('Let go to cancel', a.feet.x, a.feet.y + 34)
    }
    // One arrow for each direction is plenty, however many come.
    const seen = new Set<number>()
    for (const f of a.foes) {
      if (f.x > 0 && f.x < innerWidth && f.y > 0 && f.y < innerHeight) continue
      const x = Math.max(EDGE, Math.min(innerWidth - EDGE, f.x)),
        // Below the clock, and what is under that.
        top = innerWidth > innerHeight && Math.abs(x - innerWidth / 2) < 140 ? 112 : EDGE,
        y = Math.max(top, Math.min(innerHeight - EDGE, f.y)),
        way = Math.atan2(f.y - a.feet.y, f.x - a.feet.x),
        sector = Math.round(way * 3)
      if (seen.has(sector)) continue
      seen.add(sector)
      const tip = (turn: number, r: number) => ({ x: x + Math.cos(way + turn) * r, y: y + Math.sin(way + turn) * r })
      this.shape([tip(0, 12), tip(2.4, 11), tip(-2.4, 11)], '#ea4334', '#fff', 2)
    }
  }
  private stroke(color: string, wide: number) {
    this.pen.strokeStyle = color
    this.pen.lineWidth = wide
    this.pen.stroke()
  }
  private shape(l: Spot[], fill: string | null, line: string, wide: number) {
    const { pen: p } = this
    p.beginPath()
    for (const s of l) p.lineTo(s.x, s.y)
    p.closePath()
    if (fill) {
      p.fillStyle = fill
      p.fill()
    }
    this.stroke(line, wide)
  }
}
