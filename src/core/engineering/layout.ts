import type Rapier from '@dimforge/rapier3d-compat'
import { Euler, Quaternion, Vector3 } from 'three'
import type { Terrain } from '../terrain.ts'
import { courses, finishAt, runout, tireSetback, type RoadJob } from './road.ts'
import { hall, benches, type Job, type Site, sites, point, SPAN, GAP, level, climb, ridgeRibs } from './sites.ts'
import { canyon, banks } from './canyon.ts'
import { grounds } from './grounds.ts'
import { nameplate, signposts } from './signposts.ts'
import { quay } from './quay.ts'
import { breakwater } from './basin.ts'
import { rolling } from './rig.ts'

export const roadTop = 0.4
export function restHeight(j: Job) {
  switch (j) {
    case 'bridge':
      return 0.6
    case 'flood':
    case 'rescue':
      return 0.73
    case 'egg':
      return 21
    case 'lift':
      return 0
    default:
      return 0.796
  }
}
export const floorOf = (j: Job) => (rolling(j) ? roadTop : j === 'lift' || j === 'egg' ? 0.225 : 0)
export function station(j: Job): Site {
  if (j === 'delivery') return { ...point(sites[j], 8.3, -0.7, -2.35), yaw: 0.45 }
  const [x, y, z, a] =
    j === 'rescue'
      ? [-6, 1.54, 11, 0.23]
      : j === 'flood'
        ? [-5, 0, 19, 0]
        : j === 'egg' || j === 'lift'
          ? [-8, 0, 8, 0.7]
          : [-9.3, 0, 0.56, 1.21]
  return { ...point(sites[j], x, y, z), yaw: sites[j].yaw + a }
}
export const greet = (j: Job) => point(station(j), 0.04, 0.005, 3.67)
export type Box = [x: number, y: number, z: number, width: number, height: number, depth: number]
export type Fixture = {
  at: Site
  model: string
  pitch: number
  roll?: number
  size: [number, number, number]
  box?: Box
  sections?: Box[]
  range: number
}
const half = Math.PI / 2
const close = 95

/** One site plan supplies the static models and the corresponding solid surfaces on foot. */
export class Plan {
  readonly items: Fixture[] = []
  private site: Site
  constructor(site: Site) {
    this.site = site
  }
  add(model: string, x: number, y: number, z: number, turn = 0, box?: Box, range = 380) {
    const at = { ...point(this.site, x, y, z), yaw: this.site.yaw + turn }
    const item: Fixture = { model, at, box, pitch: 0, size: [1, 1, 1], range }
    this.items.push(item)
    return item
  }
  solid(...box: Box) {
    this.add('', 0, 0, 0, 0, box)
  }
}

export const draftingTable = point(hall, 0, 1, -2.84)
export function hallPlan() {
  const p = new Plan(hall)
  p.solid(0, 5, -7.58, 13, 10, 0.79)
  p.solid(0, 0.01, 6.41, 12, 0.16, 27.11)
  p.solid(0, 0.14, 12, 5.71, 0.102, 5.67)
  p.solid(0, 0.137, 1.49, 3.09, 0.084, 12.79)
  p.solid(0, 1, -2.84, 4.19, 1.64, 2.68)
  p.solid(0, 12.12, 0, 11.89, 0.48, 15.9)
  p.solid(0, 7.41, 8, 12.24, 2.72, 2.56)
  for (const s of [-1, 1]) {
    p.solid(10.96 * s, 4.59, 0, 9.55, 9.18, 15.88)
    for (const z of [-0.963, 6.4]) p.solid(s * 3.86, 3.411, z, 1.07, 6.71, 1.09)
    for (const z of [-3.76, 2.67]) p.solid(s * 5, 1.18, z, 1.41, 2.07, 3.18)
    for (const x of [6.38, 15.36]) p.solid(s * x, 4.45, 7.91, 1.49, 8.92, 1.61)
    for (let i = 0; i < 2; i++)
      p.solid(s * (10.37 + i * 2.98), 13.41 - i * 1.38, -4.28 + i * 3.47, 1.86, 9.85 - i * 2.77, 1.86)
    p.solid(s * 4.74, 1.38, 8.43, 1.47, 2.77, 1.33)
    p.solid(s * 4.18, 0.72, 9.65, 1.47, 1.4, 1.33)
    p.solid(s * 3.64, 1, -4.38, 2.04, 1.92, 2.05)
  }
  return p
}

function deliveryBay(p: Plan) {
  p.add('Loading', 0, roadTop, 0, 0, [0, 0.035, 0, 6.17, 0.07, 5.94], close)
  const hill = courses('delivery')[0]
  for (const d of [6.4, 10.5, 14.22, finishAt.delivery, 21.5, 24.48]) {
    const h = level(hill, d) + roadTop - 0.5
    const support = p.add('Trestle', 0, 0, -d, 0, [0, 4.64, 0, 9.96, 0.381, 1.018])
    support.size[1] = h / 4.828
    for (const side of [-1, 1]) {
      p.solid(side * 3.647, h / 2, -d, 0.77, h, 0.805)
      p.solid(side * 3.647, h * 0.082, -d, 1.32, h * 0.164, 1.355)
    }
  }
}
function asphalt(p: Plan, j: RoadJob) {
  if (j === 'delivery') deliveryBay(p)
  for (const profile of courses(j)) {
    for (let i = 1; i < profile.length; i++) {
      const [d0, h0] = profile[i - 1],
        [d, h] = profile[i],
        n = Math.ceil((d - d0) / 4.1)
      const pitch = Math.atan2(h - h0, d - d0),
        length = Math.hypot(h - h0, d - d0) / n
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          dist = d0 + t * (d - d0),
          y = h0 + (h - h0) * t + roadTop
        const lane = p.add('Road', 0, y, -dist, 0, [0, -0.242, 0, 8, 0.5, 4])
        lane.pitch = pitch
        lane.size[2] = length / 4
        if (j === 'delivery' && pitch > 0.5) {
          const arrows = p.add('Speed', 0, y + 0.031, -dist)
          arrows.pitch = pitch
          arrows.size[2] = length / 4.38
        }
        if (j === 'jump' && dist > 33 && dist < 51) {
          const arrows = p.add('Launch', 0, y + 0.026, -dist)
          arrows.pitch = pitch
          arrows.size[2] = length / 4
        }
        if (
          dist > 6 &&
          !(j === 'delivery' && pitch > 0) &&
          !((j === 'jump' || j === 'bridge') && dist > 14 && dist < 65) &&
          (j === 'jump' || j === 'climb' || Math.abs(dist - finishAt[j]) > 3)
        )
          for (const s of [-1, 1]) {
            const fence = p.add(
              'Fence',
              s * 4.33,
              y - roadTop + 0.09,
              -dist,
              s < 0 ? half : -half,
              [0, 0.79, 0, 4.11, 1.55, 0.258],
              145,
            )
            fence.size[0] = length / 4.27
          }
      }
    }
  }
  if (j === 'climb')
    for (const [i, d] of ridgeRibs.entries()) p.add('Rib', 0, roadTop + level(climb, d) - 0.058 + i * 0.006, -d)
  for (const finish of [false, true]) {
    // Set the loading gate back so its shadow falls behind the cart.
    const d = finish ? finishAt[j] : j === 'delivery' ? -9.5 : -5.99,
      y = j === 'climb' || j === 'delivery' ? level(courses(j)[0], d) : 0
    p.add(finish ? 'Finish' : 'Start', 0, y, -d).sections = [
      [-4.71, 3.03, 0, 1.1, 6.13, 1.45],
      [4.71, 3.03, 0, 1.1, 6.13, 1.45],
      [0, 5.644, 0, 8.47, 1.37, 1.34],
    ]
    if (finish || j !== 'delivery') p.add('Stripe', 0, y + roadTop, -(finish ? d : 2.5))
  }
}

function roadside(p: Plan, j: Job) {
  if (j === 'jump' || j === 'climb') {
    const [end, y] = runout(j).at(-1)!
    for (const x of [-3.48, -1.74, 0, 1.74, 3.48])
      p.add('Tires', x, roadTop + y, tireSetback - end, 0, [0, 0.48, 0, 1.74, 0.983, 1.74])
    for (const s of [-1, 1]) p.add('Pennant', 4.97 * s, y, tireSetback - end, s === 1 ? 0 : Math.PI)
  }
  if (j === 'bridge') {
    for (const s of [-1, 1])
      p.add(
        'Anchor',
        0,
        roadTop - 0.23,
        -(SPAN + GAP / 2) + s * (GAP / 2 - 0.245),
        s < 0 ? 0 : Math.PI,
        [0, -4.48, 0, 7.19, 8.96, 2.15],
      )
  }
  if (j === 'jump' || j === 'bridge') canyon(p, j === 'jump')
  if (j === 'climb') for (const d of [12, 26, 37, 56, 65, 80]) p.add('Pennant', -6.2, level(climb, d), -d, Math.PI)
  if (j !== 'derby') return
  p.add('Derby', 0, 0, -73, 0, [0, 3.4, 0, 8.49, 7, 0.96])
  for (const s of [-1, 1]) {
    for (let n = 0; n < 7; n++) {
      const z = -8 - 7 * n
      p.add('Stand', s * 10.34, 0, z, -s * half, [0, 1.82, -2.282, 6.98, 3.6, 6.336])
      p.solid(s * 13.34, 8.36, z, 6.15, 0.395, 6.98)
    }
    for (const z of [-3, -25, -53]) {
      p.add('Floodlight', s * 8.8, 0, z, -s * 1.14, [0, 5, 0, 0.52, 10, 0.52])
      for (let i = -1; i <= 1; i++) p.add('Tires', s * 7.32, 0, z + i * 1.7, 0, [0, 0.48, 0, 1.54, 0.983, 1.54], close)
    }
  }
}

export function testPlan(job: Job) {
  const p = new Plan(sites[job])
  if (rolling(job)) {
    asphalt(p, job as RoadJob)
    roadside(p, job)
  }
  if (job === 'egg') {
    p.add('Target', 0, 0, 0, 0, [0, 0.02, 0, 8.2, 0.372, 8.24])
    // The drop is through the open middle. Hide the tower only behind its actual beams.
    const tower = p.add('Tower', 0, 0, 0)
    tower.sections = [
      [-5.49, 13.57, 0, 1.83, 27.23, 1.81],
      [5.49, 13.57, 0, 1.83, 27.23, 1.81],
      [0, 26.415, 0, 10.83, 1.69, 1.89],
    ]
    for (const beam of tower.sections) p.solid(...beam)
  }
  if (job === 'lift') p.add('Helipad', 0, 0, 0, 0, [0, 0.04, 0, 10.4, 0.336, 10.43])
  quay(p, job)
  const b = new Plan(station(job))
  b.add('Station', 0, 0, 0, 0, [0, 1.847, -1.616, 5.763, 3.71, 1.02])
  b.solid(0, 0.068, 0, 6, 0.317, 4.79)
  b.solid(0, 3.867, -0.341, 6.398, 0.589, 4.18)
  nameplate(b, job)
  b.add('Bench', -0.622, 0.24, 0.048, 0, [0, 1.22, 0, 3.13, 2.42, 1.452], close)
  b.add('Box', 1.718, 0.24, -0.04, -0.163, [0, 0.67, 0, 1.39, 1.37, 1.229], close)
  p.items.push(...b.items)
  return p
}
export function groundsPlan(t: Terrain) {
  const p = new Plan({ x: 0, y: 0, z: 0, yaw: 0 })
  grounds(p, t)
  banks(p)
  breakwater(p)
  signposts(p, t, greet('delivery'))
  return p
}
export function collide(api: typeof Rapier, physics: Rapier.World, terrain: Terrain) {
  for (const p of [hallPlan(), groundsPlan(terrain), ...benches.map(testPlan)])
    for (const { box, sections, at, size, pitch, roll = 0 } of p.items) {
      if (!box && !sections) continue
      const [sx, sy, sz] = size
      const q = new Quaternion().setFromEuler(new Euler(pitch, at.yaw, roll, 'YXZ'))
      for (const [x, y, z, w, h, d] of sections ?? [box!]) {
        const pos = new Vector3(x * sx, y * sy, z * sz).applyQuaternion(q).add(at)
        const shape = api.ColliderDesc.cuboid((w * sx) / 2, (h * sy) / 2, (d * sz) / 2)
          .setTranslation(pos.x, pos.y, pos.z)
          .setRotation(q)
        terrain.solid.add(physics.createCollider(shape).handle)
      }
    }
}
