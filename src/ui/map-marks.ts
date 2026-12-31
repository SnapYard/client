import { Vector3 } from 'three'
import { COLORS } from '../core/heroes.ts'
import type { Sim } from '../core/sim.ts'
import { STUD } from '../core/units.ts'
import { PITCH, SEGMENTS } from '../core/worm-body.ts'
import { type chartOf, forts, SIDE } from './survey.ts'

const INK = '#071c38'
/** How wide a worm is drawn, with its edge. */
const WORM = 22
const _p = new Vector3()

/** What is drawn over the land on the map: names, and everything that moves. Made anew each time the map is drawn. */
export class Marks {
  private readonly g: CanvasRenderingContext2D
  private readonly X: (x: number) => number
  private readonly Z: (z: number) => number
  /** Pixels in a meter. */
  private readonly meter: number
  /** How much larger things are drawn where the map itself is small. */
  private readonly scale: number
  /** How wide the map is on the page. */
  private readonly size: number
  /** Where names may not go: left, top, right and bottom. */
  private readonly avoid: number[][]
  constructor(
    g: CanvasRenderingContext2D,
    frame: ReturnType<typeof chartOf>,
    scale: number,
    size: number,
    avoid: number[][],
  ) {
    this.g = g
    this.X = frame.x
    this.Z = frame.z
    this.meter = frame.scale
    this.scale = scale
    this.size = size
    this.avoid = avoid
  }
  name(text: string, wx: number, wz: number) {
    const { g, scale, avoid } = this
    const u = this.X(wx),
      v = this.Z(wz)
    if (u < 0 || u > SIDE || v < 0 || v > SIDE) return
    const font = Math.max(26.5 * scale, Math.min(53, 14500 / (this.size || 590)))
    g.font = '700 ' + font + 'px "Barlow Semi Condensed", system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const width = Math.min(SIDE * 0.44, g.measureText(text).width + font * 0.87)
    const h = font * 1.44
    const left = Math.max(12, Math.min(u - width / 2, SIDE - width - 12))
    for (const d of [0, 1, -1, 2, -2, 3, -3]) {
      const top = v - h / 2 + d * (h + 6)
      if (
        top < 10 ||
        top + h > SIDE - 10 ||
        avoid.some(([l, t, r, b]) => left < r + 4 && left + width > l - 4 && top < b + 4 && top + h > t - 4)
      )
        continue
      avoid.push([left, top, left + width, top + h])
      g.fillStyle = '#051b37df'
      g.strokeStyle = '#e0f1ff77'
      g.lineWidth = 1.5 * scale
      g.beginPath()
      g.roundRect(left, top, width, h, font * 0.43)
      g.fill()
      g.stroke()
      g.fillStyle = '#ffffff'
      g.fillText(text, left + width / 2, top + h * 0.5, width - font * 0.72)
      break
    }
  }
  arrow(x: number, y: number, yaw: number, tint: string) {
    const { g, scale } = this
    g.save()
    g.translate(x, y)
    g.rotate(-yaw)
    g.scale(scale, scale)
    g.beginPath()
    g.moveTo(0, -24)
    g.lineTo(17, 18)
    g.lineTo(0, 9)
    g.lineTo(-17, 18)
    g.closePath()
    g.lineWidth = 8
    g.strokeStyle = INK
    g.stroke()
    g.fillStyle = tint
    g.fill()
    g.restore()
  }
  /** Worms, where they are out of the sand. No name goes over them. */
  worms(sim: Sim) {
    const { g, X, Z } = this
    for (const w of sim.worms.list)
      if (w.out >= 0) {
        const line = (width: number, color: string) => {
          g.lineWidth = width
          g.strokeStyle = color
          g.beginPath()
          let on = false
          for (let i = 0; i < SEGMENTS; i++) {
            w.at(w.s - i * PITCH, _p)
            if (_p.y + 4 < sim.terrain.heightAt(_p.x, _p.z)) {
              on = false
              continue
            }
            const u = X(_p.x),
              v = Z(_p.z)
            if (on) g.lineTo(u, v)
            else g.moveTo(u, v)
            on = true
            if (width === WORM) this.avoid.push([u - WORM / 2, v - WORM / 2, u + WORM / 2, v + WORM / 2])
          }
          g.stroke()
        }
        line(WORM, INK)
        line(16, '#a8552f')
      }
  }
  /** Vehicles that nobody is in. */
  vehicles(sim: Sim) {
    const { g, X, Z, scale } = this
    for (const m of sim.vehicles.machines)
      if (m.seat && !m.occupied) {
        const p = sim.build.worldPose(m.seat.links[0]).pos
        g.fillStyle = '#ec4942'
        g.strokeStyle = '#fff'
        g.lineWidth = 3
        g.beginPath()
        g.roundRect(X(p.x) - 10 * scale, Z(p.z) - 10 * scale, 20 * scale, 20 * scale, 5 * scale)
        g.fill()
        g.stroke()
      }
  }
  /** Building plots, yards and garages. */
  sites(sim: Sim) {
    const { g, X, Z } = this
    if (sim.match) {
      for (const p of sim.match.places) {
        const r = sim.match.spec.half * STUD,
          u = X(p.at.x),
          v = Z(p.at.z),
          px = r * this.meter
        g.fillStyle = '#f8cc443d'
        g.strokeStyle = '#ffde66'
        g.lineWidth = 4
        g.beginPath()
        g.roundRect(u - px, v - px, 2 * px, 2 * px, 9)
        g.fill()
        g.stroke()
        this.name(p.name, p.at.x, p.at.z + (p.at.z > 0 ? -1 : 1) * (r + 4))
      }
    } else if (!sim.battle) {
      const bays = sim.garage.stations()
      const onYard = (p: Vector3, y: { x: number; z: number; half: number }) =>
        Math.max(Math.abs(p.x - y.x), Math.abs(p.z - y.z)) <= y.half
      for (const y of sim.terrain.yards)
        this.name(bays.some(p => onYard(p, y)) ? 'Garage' : 'Build site', y.x, y.z + y.half + 19)
      for (const p of bays) if (!sim.terrain.yards.some(y => onYard(p, y))) this.name('Garage', p.x, p.z)
    }
  }
  /** Where the horde comes from, and your friends. */
  fighters(sim: Sim) {
    const { g, X, Z, scale } = this
    if (sim.battle && !sim.battle.contest) {
      for (const [u, v] of sim.battle.spec.gates ?? []) {
        g.beginPath()
        g.arc(X(u), Z(v), 13 * scale, 0, Math.PI * 2)
        g.fillStyle = '#ff704f'
        g.strokeStyle = INK
        g.lineWidth = 5
        g.fill()
        g.stroke()
      }
      for (const f of sim.battle.heroes)
        if (f.player !== sim.battle.me && !f.down) {
          g.beginPath()
          g.arc(X(f.pos.x), Z(f.pos.z), 10 * scale, 0, Math.PI * 2)
          g.fillStyle = '#67f1db'
          g.strokeStyle = INK
          g.lineWidth = 4
          g.fill()
          g.stroke()
        }
    }
  }
  /** Keeps names off the flags that `runs` draws last. */
  starts(sim: Sim) {
    for (const c of sim.courses.list) {
      const a = this.X(c.gates[0].at.x),
        b = this.Z(c.gates[0].at.z)
      this.avoid.push([a - 2, b - 26, a + 30, b + 4])
    }
  }
  /** A little checkered flag where each timed run starts. */
  runs(sim: Sim) {
    const { g, X, Z, scale } = this
    for (const c of sim.courses.list) {
      const { x, z } = c.gates[0].at,
        a = X(x),
        b = Z(z)
      g.fillStyle = INK
      g.fillRect(a - 2, b - 26, 4, 30)
      for (let i = 0; i < 12; i++) {
        g.fillStyle = ((i % 4) + (i >> 2)) % 2 ? '#fff' : INK
        g.fillRect(a + 2 + (i % 4) * 7, b - 26 + (i >> 2) * 6, 7, 6)
      }
      this.name(c.spec.name, x, z + Math.max(12, (29 * scale) / this.meter))
    }
  }
  /** Eagles, from above. */
  eagles(sim: Sim) {
    const { g, X, Z, scale } = this
    for (const e of sim.eagles.list) {
      g.save()
      g.translate(X(e.pos.x), Z(e.pos.z))
      g.rotate(-e.yaw)
      g.scale(scale, scale)
      g.beginPath()
      g.moveTo(0, -17)
      g.quadraticCurveTo(7, -9, 34, -3)
      g.quadraticCurveTo(20, 6, 6, 6)
      g.lineTo(9, 20)
      g.lineTo(-9, 20)
      g.lineTo(-6, 6)
      g.quadraticCurveTo(-20, 6, -34, -3)
      g.quadraticCurveTo(-7, -9, 0, -17)
      g.closePath()
      g.lineWidth = 7
      g.strokeStyle = INK
      g.stroke()
      g.fillStyle = '#fff'
      g.fill()
      g.restore()
    }
  }
  /** The rivals and the flag they are after. */
  contest(sim: Sim) {
    const { g, X, Z } = this
    if (sim.battle?.contest) {
      for (const f of sim.battle.heroes)
        if (f.player !== sim.battle.me && !f.down)
          this.arrow(X(f.pos.x), Z(f.pos.z), f.yaw, forts[`fort-${COLORS[f.side].dye}`])
    }
    const c = sim.battle?.contest
    if (c && c.next <= 0) {
      const a = X(c.pos.x),
        d = Z(c.pos.z)
      g.fillStyle = INK
      g.fillRect(a - 3, d - 34, 6, 36)
      g.fillStyle = '#ffc82e'
      g.strokeStyle = INK
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(a + 2, d - 34)
      g.lineTo(a + 32, d - 24)
      g.lineTo(a + 2, d - 13)
      g.closePath()
      g.fill()
      g.stroke()
    }
  }
}
