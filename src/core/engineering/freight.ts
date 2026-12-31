import { Vector3 } from 'three'
import { point, sites } from './sites.ts'

export const crate = { width: 6.4, depth: 2.54, height: 2.598 }
export const controls = { x: 3.9, z: 10.8, yaw: -0.38 }
export const consolePoint = point(sites.lift, controls.x, 1, controls.z)
export const consoleReach = 4.8
export const shipZ = -25.2
export const towerTop = 21.26
export const trip = 16
export const cycle = {
  close: 1.9,
  lock: 2.35,
  raise: 2.45,
  swing: 5.6,
  lower: 10.6,
  land: 13.65,
  unlock: 13.7,
  open: 14.15,
  release: 14.2,
}

function stack(x: number, z: number, count: number, turn = 0) {
  return { x, z, count, y: count * crate.height, turn }
}

// Each crane swings out over its own half of the docks, away from the lift test.
export const cranes = [
  {
    x: -12.3,
    z: -13.86,
    offset: 0,
    bays: [stack(-17, -3, 2), stack(-20.15, -17, 3, Math.PI / 2), stack(-5.82, shipZ + 1.22, 2)],
  },
  {
    x: 15.24,
    z: -10.94,
    offset: trip / 2,
    bays: [stack(17.45, 3.94, 2), stack(21.6, -16.27, 3, Math.PI / 2), stack(7.67, shipZ + 1.22, 2)],
  },
]
type Dock = (typeof cranes)[number]
type Bay = Dock['bays'][number]
export type Dispatch = { do: 'dispatch'; crane: number; stop: number; bay: number; version: number }
type Route = { stop: number; bay: number; version: number }[]
export type Manifest = { version: number; routes: Route[] }
const validBay = (n: number) => Number.isInteger(n) && n >= 0 && n < 3
function angle(d: Dock, b: Bay) {
  const a = Math.atan2(d.z - b.z, b.x - d.x)
  return d.x < 0 && a > 0 ? a - 2 * Math.PI : a
}
const radius = (d: Dock, b: Bay) => Math.hypot(d.x - b.x, d.z - b.z)
function ease(t: number, a: number, b: number) {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
export class Hoist {
  readonly cargo = new Vector3()
  /** World-space Y of the bottom of the spreader. The load only follows it while locked. */
  head = 0
  yaw = 0
  reach = 0
  turn = 0
  latch = 0
  moving = false
  from = 0
  to = 1
  phase = 0
  stop = 1
  pickup = 0
  target = 1
  manual = false
  route: Route = []
  get version() {
    return this.route.at(-1)?.version ?? 0
  }
  private dock: Dock
  constructor(d: Dock) {
    this.dock = d
  }
  // A dispatch selects the bay for one stop. After that the automatic
  // circuit continues from the selected bay. Keep recent stops for lagging guests.
  private bayAt(stop: number) {
    for (let i = this.route.length - 1; i >= 0; i--) {
      const p = this.route[i]
      if (p.stop <= stop) return (p.bay + stop - p.stop) % 3
    }
    return stop % 3
  }
  advance(time: number) {
    const d = this.dock,
      clock = Math.max(0, time) + d.offset,
      n = Math.floor(clock / trip),
      t = clock - n * trip
    this.phase = t
    this.from = this.bayAt(n)
    this.to = this.bayAt(n + 1)
    // Allow a change until the load starts traveling sideways. After that
    // commands select the return trip, never redirect a box in mid-air.
    this.stop = n + (t < cycle.swing ? 1 : 2)
    this.pickup = this.bayAt(this.stop - 1)
    this.target = this.bayAt(this.stop)
    this.manual = this.route.at(-1)?.stop === this.stop

    const a = d.bays[this.from],
      b = d.bays[this.to]
    const u = ease(t, cycle.swing, cycle.lower)
    const first = angle(d, a),
      last = angle(d, b)
    this.yaw = first + (last - first) * u
    this.reach = radius(d, a) + (radius(d, b) - radius(d, a)) * ease(t, 5.8, 10.4)
    this.turn = a.turn + (b.turn - a.turn) * ease(t, 6, 10.2)
    // The cables trail the trolley as it accelerates, then settle before lowering.
    const lag = 0.045 * Math.sin(2 * Math.PI * u)
    const aim = this.yaw - lag * Math.sign(last - first)
    const up = ease(t, cycle.raise, cycle.swing),
      down = ease(t, cycle.lower, cycle.land)
    const base = a.y + (13 - a.y) * up - (13 - b.y) * down
    const { x, y, z } = sites.lift
    this.cargo.set(
      x + d.x + this.reach * Math.cos(aim),
      y + base + crate.height / 2,
      z + d.z - this.reach * Math.sin(aim),
    )
    this.head = y + base + crate.height + 3.2 * (1 - ease(t, 0, cycle.close) + ease(t, cycle.release, trip))
    this.latch = ease(t, cycle.close, cycle.lock) - ease(t, cycle.unlock, cycle.open)
    this.moving = t >= cycle.raise && t < cycle.land
  }
}

/** Only orders cross the network. The shared simulation clock runs all other motion. */
export class Freight {
  readonly arms = cranes.map(d => new Hoist(d))
  version = 0
  available = true
  time = 0
  constructor() {
    this.step(0)
  }
  step(time: number) {
    this.time = time
    for (const arm of this.arms) arm.advance(time)
  }
  send({ crane, stop, bay, version }: Dispatch) {
    if (!Number.isInteger(crane) || crane < 0 || crane >= this.arms.length || !validBay(bay))
      return 'Choose a crane and a bay'
    const arm = this.arms[crane]
    if (version !== arm.version || stop !== arm.stop) return 'The crane has a new route. Choose a bay again.'
    if (bay === arm.pickup) return 'Choose another bay'
    if (arm.route.at(-1)?.stop === stop) arm.route.pop()
    arm.route.push({ stop, bay, version: version + 1 })
    if (arm.route.length > 4) arm.route.shift()
    arm.advance(this.time)
    this.version++
    return ''
  }
  snapshot(): Manifest {
    return { version: this.version, routes: this.arms.map(a => a.route.map(p => ({ ...p }))) }
  }
  receive(data: Manifest | undefined) {
    // A room started by an older host can still play every job.
    if (data === undefined) {
      this.available = false
      return
    }
    if (
      !data ||
      !Number.isSafeInteger(data.version) ||
      data.version < 0 ||
      !Array.isArray(data.routes) ||
      data.routes.length !== cranes.length
    )
      return
    for (const route of data.routes) {
      if (!Array.isArray(route) || route.length > 4) return
      let last = 0
      for (const p of route) {
        if (
          !p ||
          !Number.isSafeInteger(p.stop) ||
          p.stop <= last ||
          !validBay(p.bay) ||
          !Number.isSafeInteger(p.version) ||
          p.version < 1 ||
          p.version > data.version
        )
          return
        last = p.stop
      }
    }
    this.available = true
    this.version = data.version
    for (let i = 0; i < this.arms.length; i++)
      this.arms[i].route = data.routes[i].map(({ stop, bay, version }) => ({ stop, bay, version }))
    this.step(this.time)
  }
}
