import type { Resident } from '../core/people.ts'
import type { Sim } from '../core/sim.ts'
import { destinationsOf } from '../core/destination.ts'
import { isDry, leadsOut, type Island } from '../core/island.ts'
import { COLORS } from '../core/heroes.ts'
import { el, svg } from './dom.ts'
import { icon } from './icons.ts'
import { picture } from './islands.ts'
import { Marks } from './map-marks.ts'
import { chartOf, forts, SIDE, survey, mapStep } from './survey.ts'

const bearings = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west']
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

/** A fixed north-up chart. Only moving markers, names and your heading change each frame. */
export class MapWindow {
  readonly root = el('section', { className: 'map', hidden: true, ariaLabel: 'Island map' })
  private readonly face = el('canvas', { width: SIDE, height: SIDE, role: 'img' })
  private readonly ringKey = el('span', { hidden: true }, el('i', { className: 'ring' }), 'Gold rings')
  private readonly bearing = el('span')
  private readonly needle = el('i')
  private land: HTMLCanvasElement | null = null
  private readonly frame: ReturnType<typeof chartOf>
  private size = 0
  private course?: HTMLButtonElement
  /** Whether the route is to be followed, whether something else comes first, and whether the player asked for it all the same. */
  private wanted = false
  private held = false
  private chosen = false
  get tracking() {
    return !!this.course && this.wanted && (!this.held || this.chosen)
  }
  /** Whether the player chose the route here themselves. It is followed by default, and that is no more than an offer. */
  get asked() {
    return this.tracking && this.chosen
  }
  track(on: boolean) {
    this.wanted = on
    this.showCourse()
  }
  /** While `on`, nothing points to the route unless the player has chosen it here. */
  hold(on: boolean) {
    if (this.held === on) return
    this.held = on
    this.showCourse()
  }
  private showCourse() {
    if (!this.course) return
    const on = this.tracking
    this.course.ariaPressed = String(on)
    this.course.title = on ? 'Stop following this route' : 'Follow this route'
  }
  private readonly pier = el(
    'button',
    { className: 'map-pier', hidden: true, onclick: () => this.onPier?.() },
    icon('boat'),
    'Go to pier',
    el('kbd', {}, 'V'),
  )
  /** Who lives out at sea. The rings of whoever is being helped are shown. */
  folk: Resident[] = []
  onPier?: () => void
  nearCoast(canWalk: boolean) {
    if (this.pier.hidden === canWalk) this.pier.hidden = !canWalk
  }
  constructor(island: Island, close: () => void) {
    this.frame = chartOf(island)
    const step = mapStep(this.frame)
    const key = (kind: string, text: string) => el('span', {}, el('i', { className: kind }), text)
    this.face.ariaLabel = island.name + ' seen from above'
    const chart = el(
      'div',
      { className: 'map-land' },
      this.face,
      el('b', { className: 'north', ariaLabel: 'North' }, 'N'),
      el('span', { className: 'meters' }, step + ' m'),
    )
    const site = island.sanctuary
    if (site) {
      const pin = (this.course = el(
        'button',
        {
          className: 'heart-course',
          ariaLabel: 'Track ' + site.name,
          onclick: () => {
            const on = !this.tracking
            this.chosen = true
            this.track(on)
          },
        },
        svg('<path d="M20 4 14 21 10 14 3 10Z" />', 16),
        site.name,
      ))
      pin.style.left = 'min(' + (this.frame.x(site.at[0]) * 100) / SIDE + '%, 100% - var(--pin-half))'
      pin.style.top = (this.frame.z(site.at[1] + 83) * 100) / SIDE + '%'
      chart.append(pin)
      this.track(!new URL(location.href).searchParams.has('pier'))
    }
    chart.style.setProperty('--distance', (step * this.frame.scale * 100) / SIDE + '%')
    const legend = el(
      'div',
      { className: 'key' },
      key('you', 'You'),
      ...(island.pier ? [key('route', 'Sailing route'), this.ringKey] : []),
      ...(isDry(island) && leadsOut(island) && destinationsOf(island).length ? [key('trail', 'Worm trail')] : []),
      ...(island.battle?.contest ? [key('goal', 'Flag'), key('rival', 'Rivals')] : []),
      ...(island.battle || island.match ? [] : [key('ride', 'Vehicles')]),
      ...(island.courses?.length ? [key('start', 'Race start')] : []),
      ...(island.worms ? [key('worm', 'Surfaced worm')] : []),
      ...(island.eagles ? [key('eagle', 'Giant eagle')] : []),
      ...(island.match ? [key('platform', 'Fort sites')] : []),
      ...(island.battle && !island.battle.contest
        ? [key('ally', 'Team'), ...(island.battle.gates?.length ? [key('gate', 'Wave entry')] : [])]
        : []),
    )
    const header = el(
      'header',
      {},
      el('img', { src: picture(island, 'thumb'), alt: '', draggable: false }),
      el('h2', {}, island.name),
      el('button', { title: 'Close map', ariaLabel: 'Close map', onclick: close }, icon('close')),
    )
    const direction = el('div', { className: 'bearing' }, this.needle, this.bearing)
    this.root.append(
      el(
        'div',
        { className: 'map-sheet' },
        header,
        chart,
        legend,
        direction,
        island.pier
          ? el(
              'div',
              { className: 'map-ferry' },
              this.pier,
              el('div', { className: 'map-exit' }, el('kbd', {}, 'M'), 'Close map'),
            )
          : el('div', { className: 'map-exit' }, el('kbd', {}, 'M'), 'Close map'),
      ),
    )
    new ResizeObserver(entries => {
      this.size = entries[0].contentRect.width
    }).observe(this.face)
  }
  get isOpen() {
    return !this.root.hidden
  }
  toggle(on = !this.isOpen) {
    if (on) this.ringKey.hidden = !this.folk.some(r => r.quest?.state === 'helping')
    this.root.hidden = !on
    document.body.classList.toggle('mapping', on)
  }

  draw(
    sim: Sim,
    at: { x: number; z: number },
    yaw: number,
    time: number,
    others: { x: number; z: number; yaw: number; name: string; tint: string }[] = [],
  ) {
    if (!this.isOpen) return
    const g = this.face.getContext('2d')!,
      { x: X, z: Z } = this.frame
    this.land ??= survey(sim.terrain, this.frame)
    g.drawImage(this.land, 0, 0)
    g.lineJoin = g.lineCap = 'round'
    const angle = ((Math.round((-yaw * 180) / Math.PI) % 360) + 360) % 360
    const bearing = bearings[Math.round(angle / 45) % 8] + ' · ' + angle + '°'
    if (this.bearing.textContent !== bearing) {
      this.bearing.textContent = bearing
      this.needle.style.transform = 'rotate(' + angle + 'deg)'
    }
    const scale = Math.max(0.96, Math.min(1.76, 588 / (this.size || 588)))
    const border = 27 * scale
    const x = Math.max(border, Math.min(SIDE - border, X(at.x))),
      y = Math.max(border, Math.min(SIDE - border, Z(at.z)))
    const avoid = [
      [x - border, y - border, x + border, y + border],
      [SIDE - 86 * scale, 0, SIDE, 90 * scale],
      [0, SIDE - 65 * scale, 270, SIDE],
    ]
    for (const eagle of sim.eagles.list) {
      const u = X(eagle.pos.x),
        v = Z(eagle.pos.z)
      avoid.push([u - 35 * scale, v - 25 * scale, u + 35 * scale, v + 25 * scale])
    }
    const marks = new Marks(g, this.frame, scale, this.size, avoid)
    marks.starts(sim)
    marks.worms(sim)
    marks.vehicles(sim)
    marks.sites(sim)
    marks.fighters(sim)
    const { piers, offshore } = sim.terrain,
      home = piers.find(p => !p.land)
    for (const o of offshore) marks.name(o.spec.name, o.x, o.z + 125)
    if (home) marks.name(home.name, home.x + 24 * home.out, home.z - 32 * home.out)
    for (const who of this.folk) {
      if (who.quest?.state === 'helping') {
        for (const l of who.quest.rings) {
          const u = X(l.x),
            w = Z(l.z)
          g.beginPath()
          g.arc(u, w, 9.5 * scale, 0, Math.PI * 2)
          g.fillStyle = l.lit ? '#35efae' : '#ffce26'
          g.fill()
          g.lineWidth = 4 * scale
          g.strokeStyle = '#052244'
          g.stroke()
          avoid.push([u - 14 * scale, w - 14 * scale, u + 14 * scale, w + 14 * scale])
        }
      }
    }
    for (const o of offshore) {
      // Somebody waiting to give their thanks is named in place of their pier.
      const p = o.pier,
        waiting = this.folk.find(r => r.land === o && r.quest?.state === 'ready')
      if (p) marks.name(waiting?.spec.name ?? p.name, p.x + (p.out === 1 ? 24 : -19), p.z + (p.out === 1 ? -32 : 33))
      const l = o.landing
      if (l) marks.name(l.name, l.mark.x + 62 * l.out, l.mark.z)
      if (this.size <= 500) continue
      // What has been named already needs no second name.
      for (const { text, x, z } of o.spec.labels ?? [])
        if (text !== o.spec.name && (!l || Math.hypot(o.x + x - l.x, o.z + z - l.z) > 38))
          marks.name(text, o.x + x, o.z + z)
    }
    marks.runs(sim)
    for (const l of sim.terrain.island.labels)
      if (!home || Math.hypot(l.x - home.x, l.z - home.z) > 38) marks.name(l.text, l.x, l.z)
    if (!sim.battle)
      for (const o of others) {
        marks.arrow(X(o.x), Z(o.z), o.yaw, o.tint)
        marks.name(o.name, o.x, o.z + 17)
      }
    marks.eagles(sim)
    marks.contest(sim)
    const beat = reduced.matches ? 0.4 : (time * 0.7) % 1
    g.lineWidth = 5 * scale
    g.strokeStyle = `rgba(255,222,77,${1 - beat})`
    g.beginPath()
    g.arc(x, y, (23 + beat * 23) * scale, 0, Math.PI * 2)
    g.stroke()
    if (sim.battle?.contest) {
      g.strokeStyle = forts[`fort-${COLORS[sim.battle.of(sim.battle.me)?.side ?? 0].dye}`]
      g.lineWidth = 7 * scale
      g.beginPath()
      g.arc(x, y, 29 * scale, 0, Math.PI * 2)
      g.stroke()
    }
    g.lineWidth = 3.5 * scale
    g.strokeStyle = '#fff'
    g.beginPath()
    g.arc(x, y, 28 * scale, 0, Math.PI * 2)
    g.stroke()
    marks.arrow(x, y, yaw, '#ffda3c')
  }
}
