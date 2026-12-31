import { stock, stride } from './delivery.ts'
import { contracts } from './contracts.ts'
import { kitJobs, type Job } from './sites.ts'
import { PLATE, STUD } from '../units.ts'

/** A part on the assembly jig. The road tests and their on-screen previews use the very same stud positions. */
export type Fit = [id: string, paint: string, studX: number, plates: number, studZ: number, turn?: number]
export const engineAt = [0, -2, 5, -5]
export const rear = [2, 2, 2, 2, 2, 1, 0]
export const courier = [0, 2, 1, 2, 1]
export const wheelsFor = (j: Job, d: number[]) => (j === 'bridge' ? rear : j === 'delivery' ? courier : d)
export const rolling = (j: Job) => j === 'delivery' || j === 'jump' || j === 'climb' || j === 'derby' || j === 'bridge'
export const sailing = (j: Job) => j === 'rescue' || j === 'flood'
export const tireKey = (i: number) => ['', 'wheel-road', 'wheel-slick', 'wheel-offroad', 'wheel-small'][i]
export const wheelsAt = (front: boolean, d: number[]) => (front ? -1 : 1) * (d[front ? 1 : 3] === 3 ? 3 : 4)
export const chassis = (j: Job) => (j === 'climb' ? 'Sky' : j === 'derby' ? 'Orange' : j === 'bridge' ? 'Blue' : 'Red')
export function frame(j: Job, design: number[]): Fit[] {
  if (j === 'delivery') {
    const pieces: Fit[] = [
      ['plate-4x12', 'Teal', 0, 0, 0, 2],
      ['seat', 'Black', 0, 1, 1],
      ['axle-sprung-steer', 'Dark Gray', 0, -1, -4],
      ['axle-sprung', 'Dark Gray', 0, -1, 4],
      ['rally-bumper', 'Orange', 0, -1, -6],
    ]
    for (let n = 0; n < design.length; n += stride) {
      const [slot, x, y, z, turn] = design.slice(n, n + stride)
      const { id, paint } = stock[slot]
      pieces.push([id, paint, x / 2, y, z / 2, turn * 2])
    }
    return pieces
  }
  const d = j === 'bridge' ? rear : design,
    c = chassis(j)
  const bits: Fit[] = [
    ['plate-4x12', 'Dark Gray', 0, 0, 0, 2],
    ['seat', 'Black', 0, 1, 1],
  ]
  if (d[0])
    bits.push([
      j === 'bridge' ? 'engine-v8' : 'engine-small',
      'Light Gray',
      0,
      1,
      j === 'bridge' ? -4.5 : engineAt[d[0]],
    ])
  for (const front of [true, false]) {
    const i = front ? 1 : 3
    if (d[i]) bits.push([contracts.jump.tray[i].picks[d[i] - 1].icon, 'Dark Gray', 0, -1, wheelsAt(front, d)])
  }
  for (const side of [-1, 1]) {
    bits.push([side === 1 ? 'rally-door-right' : 'rally-door-left', c, side * 2, 1, 0.5])
    for (const at of [wheelsAt(true, d), wheelsAt(false, d)])
      bits.push(['rally-fender', c, side * 2.5, 1, at, side > 0 ? 0 : 4])
    bits.push(['lamp-head', 'White', side * 1.5, 1, -5.5], ['lamp-tail', 'Black', side * 1.5, 1, 5.5, 4])
  }
  if (d[0] !== 3 && j !== 'bridge') bits.push(['rally-hood', c, 0, 1, -4.5])
  if (d[0] !== 1) bits.push(['rally-screen', 'Clear Blue', 0, 1, -1])
  bits.push(...bodywork(d))
  return bits
}

/** These fittings go through BuildWorld.place, including the same stud connections
 * and per-piece colliders used on the open islands. The preview draws this list too. */
export function bodywork(d: number[]): Fit[] {
  const fittings: Fit[] = []
  if (d[5] === 1) fittings.push(['rally-bumper', 'Dark Gray', 0, -1, -6])
  if (d[5] === 2)
    fittings.push(
      ['plate-2x4', 'Black', 0, -1, -6],
      ['plate-2x4', 'Dark Gray', 0, 0, -7],
      ['slope45-2x4', 'Yellow', 0, 1, -7],
      ['dune-beam', 'Black', 0, 4, -6.5],
    )
  if (d[5] === 3)
    fittings.push(
      ['plate-2x4', 'Black', 0, -1, -6],
      ['plate-2x4', 'Dark Gray', 0, 0, -7],
      ['plate-2x4', 'Orange', 0, 1, -7],
      ['rally-bumper', 'Black', 0, 2, -7],
      ['rally-bar', 'Dark Gray', 0, 3, -6.5],
      ['dune-beam', 'Yellow', 0, 3, -7.5],
    )
  const tail = wheelsAt(false, d)
  if (d[6] === 1) fittings.push(['plate-1x4', 'Dark Gray', 0, 5, tail + 0.5], ['rally-wing', 'Black', 0, 6, tail + 1])
  if (d[6] === 2)
    for (const side of [-1, 1]) {
      fittings.push(
        ['brick-1x4', 'Dark Gray', 0, 5, tail + 0.5 * side],
        ['plate-1x4', 'Yellow', 0, 8, tail + 0.5 * side],
      )
    }
  if (d[7] === 1) fittings.push(['plate-1x4', 'Red', 0, 4, 2.5], ['rally-bar', 'Black', 0, 5, 2.5])
  if (d[7] === 2)
    fittings.push(
      ['brick-1x2', 'Red', -1.5, 4, 1, 2],
      ['brick-1x2', 'Red', 1.5, 4, 1, 2],
      ['plate-2x4', 'Black', 0, 7, 1],
      ['dune-beam', 'Yellow', 0, 8, 0.5],
      ['rally-bar', 'Red', 0, 8, 1.5],
    )
  return fittings
}
export const pontoon = (i: number) => (i === 2 ? 'pontoon-2x14' : 'pontoon-2x8')
export function hull(job: Job, d: number[]): Fit[] {
  const rescue = job === 'rescue'
  const bits: Fit[] = [
    ['boat-deck', 'White', 0, 0, 0],
    ['seat', 'Navy', 0, 1, 0],
  ]
  if (rescue) {
    for (const x of d[2] === 2 ? [-2, 2] : d[2] ? [0] : []) bits.push(['outboard', 'Orange', x, 1, 6])
    for (const side of d[3] === 2 ? [-1, 1] : d[3] ? [-1] : [])
      bits.push(['rudder', 'Black', side * (d[2] === 2 ? 0.5 : 1.5), 1, 6])
    if (d[4]) bits.push(['boat-bow', 'Orange', 0, 1, -5.5])
    if (d[4] === 2)
      bits.push(
        ['boat-screen', 'Teal', 0, 1, -3],
        ['lamp-head', 'White', -2.5, 1, -1.5],
        ['lamp-head', 'White', 2.5, 1, -1.5],
      )
    if (d[5]) bits.push([pontoon(d[5]), 'Navy', 0, -5, 0])
  } else {
    for (const x of d[5] === 2 ? [-3.5, 3.5] : d[5] ? [-3.5] : []) bits.push(['boat-rail', 'Orange', x, 1, -1])
  }
  const mounts = rescue ? [-3, 3] : [-3, 3, -1, 1]
  mounts.forEach((x, i) => {
    if (d[i]) bits.push([pontoon(d[i]), 'Teal', x, -5, 0])
  })
  return bits
}
export function fitPose(p: Fit) {
  return { x: p[2] * STUD, y: p[3] * PLATE, z: p[4] * STUD, yaw: ((p[5] ?? 0) * Math.PI) / 4 }
}

/** Load just the kits on this island. Each choice changes one socket. Include
 * the empty chassis, optional trim and the bridge courier's fixed truck. */
export function partsAtBenches() {
  const ids = new Set(['brick-1x2', 'jack', 'rally-wing', 'antigravity', 'antigravity-small'])
  for (const { id } of stock) ids.add(id)
  for (const j of kitJobs) {
    const spec = contracts[j],
      d = spec.tray.map(() => 0)
    const include = () => {
      const bits = rolling(j) ? frame(j, d) : sailing(j) ? hull(j, d) : []
      for (const [id] of bits) ids.add(id)
    }
    include()
    for (const [i, s] of spec.tray.entries()) {
      for (const [k, c] of s.picks.entries()) {
        ids.add(c.icon)
        d[i] = k + 1
        include()
      }
      d[i] = 0
    }
  }
  return ids
}
