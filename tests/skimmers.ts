// Machines that ride on hover pads, and how to put them somewhere and watch them, for the tests about those.
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { def } from '../src/core/catalog.ts'
import { islandOf, type Island } from '../src/core/island.ts'
import type { Sim } from '../src/core/sim.ts'
import { placer } from '../src/core/starter.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { drive, run } from './help.ts'

/** Amber Reach with its dunes smoothed out. */
export const FLAT: Island = {
  ...islandOf('desert'),
  heights: { base: 3, noise: [] },
  road: [
    [215, 215],
    [235, 215],
    [235, 235],
    [215, 235],
  ],
  plants: [],
  buildings: [],
}
/** The channels of the jets that turn it. The rockets are on 1. */
const LEFT = 5,
  RIGHT = 6
type Put = ReturnType<typeof placer>
function jets(sim: Sim, put: Put, x: number, y: number, z: number) {
  for (const s of [-1, 1])
    for (const at of [-z, z])
      sim.build.setChannel(
        put('thruster-small', 'White', s * x, y, at, at < 0 ? 4 : 0),
        s > 0 === at > 0 ? LEFT : RIGHT,
      )
}
/** An 8 x 16 deck on four pads. `raise` lifts the rockets by so many plates, and `ballast` adds blocks of 420 kg. */
export function raft(sim: Sim, { pad = 'hover-pad', ballast = 2, raise = 0, x = 0, z = 0 } = {}) {
  const put = placer(sim, x, z),
    h = def('jack').h,
    size = def(pad).w / 2
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-8x16', 'Tan', 0, h, 0, 2)
  const pads = [-1, 1].flatMap(s => [-1, 1].map(e => put(pad, 'Teal', s * (4 - size), h - def(pad).h, e * (8 - size))))
  const seat = put('seat', 'Black', 0, h + 1, -3)
  for (let i = 0; i < ballast; i++)
    put(
      'weight',
      'Black',
      (i % 4 < 2 ? 1 : -1) * (i % 2 ? 1 : -1) * 1,
      h + 1 + Math.floor(i / 4) * 3,
      i % 4 < 2 ? 0 : 2,
    )
  for (const s of [-1, 1]) {
    for (let k = 0; k < raise; k += 3) put('brick-2x4', 'Tan', s * 3, h + 1 + k, 6, 2)
    put('thruster', 'White', s * 3, h + 1 + raise, 6)
  }
  jets(sim, put, 3.5, h + 1, 3)
  return { seat, pads }
}
/** About as big and as heavy as a sun barge: 8 x 32 studs, with a pavilion and a tall heavy disc. */
export function barge(sim: Sim, { large = 6, small = 0, raise = 3 } = {}) {
  const put = placer(sim, 0, 0),
    h = def('jack').h
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-8x16', 'Tan', 0, h, 0, 2)
  for (const e of [-1, 1]) put('plate-8x16', 'Tan', 0, h + 1, e * 8, 2)
  for (const e of [-1, 1]) put('plate-8x8', 'Tan', 0, h, e * 12)
  const pads: Part[] = [],
    rows = [14, 10, 6]
  for (let i = 0; i < large; i++)
    pads.push(put('hover-pad', 'Teal', i % 2 ? 2 : -2, h - 3, i % 4 < 2 ? -rows[i >> 2] : rows[i >> 2]))
  for (let i = 0; i < small; i++)
    pads.push(put('hover-pad-small', 'Teal', i % 2 ? 3 : -3, h - 2, (i % 4 < 2 ? -1 : 1) * (15 - 2 * (i >> 2))))
  const d = h + 2,
    seat = put('seat', 'Black', 0, d, -6)
  // Bulwarks, a pavilion and the disc behind it.
  for (const s of [-1, 1]) for (let k = -12; k <= 4; k += 8) put('brick-1x8', 'Red', s * 3.5, d, k, 2)
  for (const s of [-1, 1])
    for (const e of [-1, 5]) for (let k = 0; k < 4; k++) put('brick-2x2', 'White', s * 2, d + k * 3, e)
  put('plate-8x8', 'Navy', 0, d + 12, 2)
  put('dome-6x6', 'Yellow', 0, d + 13, 2)
  for (const s of [-1, 1]) {
    for (let k = 0; k < raise; k += 3) put('brick-2x4', 'Tan', s * 2, d + k, 13, 2)
    put('thruster', 'White', s * 2, d + raise, 13)
  }
  // So long a hull turns by pushing its ends sideways.
  for (const e of [-1, 1])
    for (const s of [-1, 1])
      sim.build.setChannel(
        put('thruster-small', 'White', s * 2, d, e * 15.5, s > 0 ? 6 : 2),
        s < 0 === e < 0 ? LEFT : RIGHT,
      )
  return { seat, pads }
}

/** A hull of the barge pieces with a pavilion and a sun disc, about 1,300 kg. Its pads go in one row, or side by side. */
export function barque(sim: Sim, { pads: list = PAIRS, ballast = 1, raise = 0, disc = true } = {}) {
  const put = placer(sim, 0, 0),
    h = def('jack').h,
    d = h + 6
  put('jack', 'Yellow', 0, 0, 0)
  put('barque-hull', 'White', 0, h, -4)
  put('barque-hull', 'White', 0, h, 4)
  put('barque-bow', 'White', 0, h, -12.5)
  put('barque-stern', 'White', 0, h, 12.5)
  const pads = list.map(([x, z]) => put('hover-pad', 'Teal', x, h - 3, z))
  if (disc) {
    put('barque-pavilion', 'Teal', 0, d, 0)
    put('sun-disc', 'Teal', 0, d, 7)
  }
  const seat = put('seat', 'Black', 0, d, -6)
  for (let i = 0; i < ballast; i++) put('weight', 'Black', 0, d + 3 * i, -1)
  for (const s of [-1, 1]) {
    for (let k = 0; k < raise; k += 3) put('brick-2x4', 'Tan', s * 2, d + k, 10, 2)
    put('thruster', 'White', s * 2, d + raise, 10)
    put('thruster-small', 'White', s, d, -9.5, s > 0 ? 6 : 2).channel = s < 0 ? LEFT : RIGHT
    put('thruster-small', 'White', s, d, 13.5, s > 0 ? 6 : 2).channel = s > 0 ? LEFT : RIGHT
  }
  return { seat, pads }
}
export const PAIRS: [x: number, z: number][] = [-7, 7].flatMap(z => [-2, 2].map((x): [number, number] => [x, z]))
export const ROW: [x: number, z: number][] = [-10, -5, 5, 10].map(z => [0, z])

/** Takes the jack away and says what the machine does from then on. */
export function launch(sim: Sim, seat: Part, aboard = true) {
  const lost: string[] = [],
    hit = { most: 0 }
  sim.build.release(seat.links[0])
  sim.build.listeners.push(e => {
    if (e.type === 'break') lost.push(e.part.def.id)
    if (e.type === 'impact') hit.most = Math.max(hit.most, e.impulse)
  })
  if (aboard) {
    sim.character.sit(seat)
    drive(sim, seat)
  }
  const machine = () => sim.vehicles.machineOf(seat)!,
    body = () => seat.links[0].group.body
  return {
    sim,
    seat,
    lost,
    hit,
    machine,
    body,
    get c() {
      return machine().controls
    },
    /** Lets go of everything. */
    ease: () => {
      Object.assign(machine().controls, IDLE)
    },
    leave: () => sim.vehicles.vacate(machine()),
    now: () => {
      const at = body().worldCom(),
        v = body().linvel(),
        q = new Quaternion().copy(body().rotation() as Quaternion),
        nose = new Vector3(0, 0, -1).applyQuaternion(q),
        up = new Vector3(0, 1, 0).applyQuaternion(q)
      return {
        x: at.x,
        y: at.y,
        z: at.z,
        speed: Math.hypot(v.x, v.z),
        climb: v.y,
        up: up.y,
        tilt: (Math.acos(Math.min(1, up.y)) * 180) / Math.PI,
        yaw: (Math.atan2(-nose.x, -nose.z) * 180) / Math.PI,
      }
    },
    /** How far the underside of each piece in a list is from the ground below it. */
    gaps: (parts: Part[], floor = (x: number, z: number) => sim.terrain.heightAt(x, z)) =>
      parts.map(p => {
        const { pos } = sim.build.worldPose(p.links[0])
        return pos.y - floor(pos.x, pos.z)
      }),
  }
}
export type Ride = ReturnType<typeof launch>
/** Sets a loose machine down somewhere else, `high` meters over the ground, or over a `floor` if that is higher: nobody can build on open sand. */
export function carry({ sim, machine, now }: Ride, x: number, z: number, yaw = 0, high = 0.3, floor = 0) {
  const { terrain } = sim,
    was = now(),
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw),
    still = { x: 0, y: 0, z: 0 }
  let top = -99,
    low = Infinity
  for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) top = Math.max(top, terrain.heightAt(x + a, z + c))
  for (const p of machine().parts) low = Math.min(low, sim.build.worldPose(p.links[0]).pos.y)
  terrain.ensure(x, z, 30)
  const to = new Vector3(x, Math.max(top, floor) + was.y - low + high, z)
  for (const { body } of machine().groups) {
    const turn = new Quaternion().copy(body.rotation() as Quaternion).premultiply(q)
    body.setTranslation(
      new Vector3()
        .copy(body.translation() as Vector3)
        .sub(new Vector3(was.x, was.y, was.z))
        .applyQuaternion(q)
        .add(to),
      true,
    )
    body.setRotation(turn, true)
    body.setLinvel(still, true)
    body.setAngvel(still, true)
  }
  run(sim, 0.02)
}
/** Holds a machine to a lane as a pilot would, at up to `most` meters a second. */
export function steer(r: Ride, yaw: number, most: number) {
  const s = r.now(),
    off = ((s.yaw - (yaw * 180) / Math.PI + 900) % 360) - 180 + r.body().angvel().y * 30
  r.c.throttle = s.speed < most ? 1 : 0
  r.c.steer = Math.abs(off) < 3 ? 0 : Math.sign(off)
}
/** Straight lanes over the dunes, always the same ones: where each starts, which way it goes and its steepest rise. */
export function lanes(sim: Pick<Sim, 'terrain'>, n: number, long: number, wild: boolean, seed = 11) {
  const { terrain } = sim,
    things = [...terrain.scenery, ...terrain.buildings, ...terrain.coast],
    random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    reach = wild ? 520 : 225,
    out: { x: number; z: number; yaw: number; steep: number }[] = []
  for (let tries = 0; out.length < n && tries < 200000; tries++) {
    const x = (random() * 2 - 1) * reach,
      z = (random() * 2 - 1) * reach,
      yaw = random() * Math.PI * 2,
      at = (d: number, s = 0): [number, number] => [
        x - Math.sin(yaw) * d + Math.cos(yaw) * s,
        z - Math.cos(yaw) * d - Math.sin(yaw) * s,
      ]
    let ok = true,
      steep = 0
    for (let d = -10; d <= long && ok; d += 2)
      for (const s of [-8, 0, 8]) {
        const [a, b] = at(d, s)
        ok &&= wild ? terrain.isWild(a, b) && terrain.isSoft(a, b, true) : Math.hypot(a, b) > 30 && terrain.isSoft(a, b)
        if (!s && d > 0) steep = Math.max(steep, (terrain.heightAt(...at(d + 1.4)) - terrain.heightAt(a, b)) / 1.4)
      }
    // Dunes, and nothing standing on them.
    ok &&= things.every(t => {
      const [e, n] = [t.x - x, t.z - z],
        along = -Math.sin(yaw) * e - Math.cos(yaw) * n
      return along < -20 || along > long + 20 || Math.abs(Math.cos(yaw) * e - Math.sin(yaw) * n) > 12
    })
    if (ok) out.push({ x, z, yaw, steep })
  }
  return out
}
