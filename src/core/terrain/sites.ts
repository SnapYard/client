/** What stands along a coast: jetties, buoys, and the landmarks and plants of each destination. */
import { hash, smooth } from '../noise.ts'
import { blocksOf } from '../models.ts'
import type { Landing, Offshore, Pier } from './offshore.ts'

/** The name of a model: one of `SITES`, or one that comes in a pack. */
export type Place = string
/** What a destination can have growing wild: how big each is, and how deep it stands in the ground. */
const WILD = {
  columns: [(i: number) => 0.55 + hash(i, 77) * 1.1, 0.4],
  coconut: [(i: number) => 0.58 + hash(887, i) * 0.83, 0.16],
  ginger: [(i: number) => 0.75 + hash(3, i) * 0.71, 0.09],
} as const
export const PLANTED = Object.keys(WILD) as (keyof typeof WILD)[]

export const withinPier = (p: Pier, x: number, z: number, margin = 0) => {
  const d = (x - p.x) * p.out
  return d >= -16.1 - margin && d <= 5.6 + margin && Math.abs(z - p.z) <= 1.75 + margin
}
export const WHALE = { period: 72, blow: 3.76, surge: 9.87, entry: 13.11, runoff: 14.3 } as const
/** The whale keeps to the crossing between two piers. Its blowhole and landing are heard where it is seen. */
export function humpback(a: Pier, b: Pier, t: number) {
  const u = t % WHALE.period
  const dx = b.x - a.x,
    dz = b.z - a.z,
    len = Math.hypot(dx, dz)
  // A kick carries it forward through the breach. That extra speed bleeds off under water.
  const glide = Math.max(0, u - 13.5)
  const run = u + 2 * smooth(9.85, 14.4, u) - 0.58 * (glide + Math.expm1(-glide))
  const along = 0.65 - (run - 9) * 0.0162,
    offset = 28 - 9 * Math.sin(run * 0.21)
  const yaw = Math.atan2(dx, dz) - Math.atan2(1.89 * Math.cos(run * 0.21), len * 0.0162)
  const x = a.x + along * dx - (offset * dz) / len,
    z = a.z + along * dz + (offset * dx) / len

  return { u, x, z, dx, dz, yaw }
}

export interface Site {
  key: Place
  x: number
  y: number
  z: number
  scale: number
  yaw: number
}
const jetty = (p: Pier, out: Site[]) => {
  out.push({ key: 'jetty', x: p.x, z: p.z, y: p.y, yaw: p.out < 0 ? Math.PI : 0, scale: 1 })
}
/** From above: two outer pairs of buoys flank the open crossing. The final pair leads to the berth side of each pier. */
function crossing(a: Pier, b: Pier, ends: Pier[], open: boolean, out: Site[]) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const angle = Math.atan2(dz, dx)
  for (const p of ends)
    for (const side of [-1, 1])
      out.push({
        key: p.out * side === 1 ? 'buoyRed' : 'buoyGreen',
        x: p.x + 24 * p.out,
        y: 0,
        z: p.z + (10 + side * 11) * p.out,
        scale: 1,
        yaw: angle,
      })
  for (const t of open ? [0.24, 0.5, 0.76] : []) {
    for (const dir of [-1, 1]) {
      const n = dir * 13
      out.push({
        key: dir > 0 ? 'buoyRed' : 'buoyGreen',
        x: a.x + dx * t - n * Math.sin(angle),
        y: 0,
        z: a.z + dz * t + n * Math.cos(angle),
        scale: 1,
        yaw: angle,
      })
    }
  }
}

/** What a destination's file puts on it, what its shapes come with, and what grows wild. */
function dress(o: Offshore, sites: Site[]) {
  const d = o.spec
  const add = (key: Place, x: number, z: number, scale = 1, yaw = 0, y = o.height(o.x + x, o.z + z)) =>
    sites.push({ key, x: o.x + x, z: o.z + z, y, scale, yaw })
  for (const s of d.sites ?? []) add(s.kind, s.x, s.z, s.scale, s.turn, s.y)
  for (const f of d.land.forms) {
    if (f.shape === 'airstrip' && f.lights) {
      const n = Math.floor((f.rz - 3.9) / 8.4)
      for (const side of [-1, 1]) for (let i = -n; i <= n; i++) add('taxi', f.x + side * (f.rx - 0.38), f.z + i * 8.4)
    }
    if (f.shape !== 'falls') continue
    // Basalt columns frame the water, with palms and ginger on the ledge above.
    for (const z of [-1, 1]) {
      add('columns', f.x + 5.36 * z, f.z + 1.37, 1.22, z, 12.58)
      add('columns', f.x + 5.43 * z, f.z - 3.53, 1.27, -z, -0.88)
      add('coconut', f.x + 7.3 * z, f.z + 6.6, z > 0 ? 0.89 : 0.63, z)
      add('ginger', f.x + 4.52 * z, f.z + 2.15, 1.24, z, 16.09)
      add('ginger', f.x + 4.25 * z, f.z + 6.2, 1.38, -z, 16.09)
      add('columns', f.x + 2.58 * z, f.z + 8.27, 1.01, 1.36, 15.6)
      for (const xo of [7.9, 10.21, 12.32])
        add('columns', f.x + z * xo, f.z - 0.99, 1.82 + hash(xo, z, 2) * 0.81, 0.83, 5.5)
    }
    add('columns', f.x - 1.97, f.z + 0.62, 0.56, 0.83, 14.99)
    add('columns', f.x + 2.25, f.z + 1.18, 0.38, -0.23, 15.63)
  }
  const wild = d.scatter
  if (!wild) return
  const { above = -Infinity, below = Infinity } = wild.height,
    beds = wild.plants.map(p => ({ on: p.on.map(n => o.surfaces.indexOf(n)), plant: Object.entries(p.plant) }))
  for (let i = 0; i < wild.tries; i++) {
    const x = hash(i, 71, 7) * 183 - 91.5,
      z = hash(974, i, 163) * 178 - 89
    const k = o.index(x + o.x, z + o.z),
      h = o.height(o.x + x, o.z + z)
    if (k < 0 || !(h > above && h < below)) continue
    if (wild.clear?.some(([cx, cz, rx, rz]) => Math.abs(x - cx) < rx && Math.abs(z - cz) < rz)) continue
    const bed = beds.find(b => b.on.includes(o.color[k]))
    if (!bed) continue
    const s = hash(i, 4, 9),
      yaw = 6.28 * hash(3, i, 91)
    let upTo = 0
    for (const [kind, share] of bed.plant) {
      upTo += share
      if (s >= upTo) continue
      const [size, sink] = WILD[kind as keyof typeof WILD]
      add(kind as Place, x, z, size(i), yaw, h - sink)
      break
    }
  }
}

/** Kept in the simulation so scenery the pilot sees and the trunks they hit agree. */
export function coastSites(piers: Pier[], lands: Offshore[], routes: [Pier, Pier][]) {
  const sites: Site[] = []
  for (const p of piers) jetty(p, sites)
  // Every crossing starts from the island's pier, which is buoyed once. Each pier has its pair, whichever way it is reached.
  const home = piers.find(p => !p.land),
    first = routes[0]?.[1] ?? lands.find(o => o.pier)?.pier
  for (const o of lands) {
    if (!home || !o.pier) continue
    const ends = o.pier === first ? [home, o.pier] : [o.pier]
    crossing(
      home,
      o.pier,
      ends,
      routes.some(r => r[1] === o.pier),
      sites,
    )
  }
  for (const o of lands) dress(o, sites)
  return sites
}

/** The straight way over the sand from the island to a landing. */
export interface Trail {
  landing: Landing
  from: { x: number; z: number }
  to: { x: number; z: number }
}
/** Solid shapes in a site's own frame. The path under the arch is open at both docks. */
export function siteBlocks(
  s: Site,
  box: (x: number, y: number, z: number, hx: number, hy: number, hz: number, turn?: number, tilt?: number) => void,
) {
  switch (s.key) {
    case 'jetty':
      box(-5.25, -0.296, 0, 10.85, 0.296, 1.75)
      box(-8.75, 3.875, 0, 0.49, 0.48, 1.946)
      for (const side of [-1, 1]) {
        box(-8.75, 1.76, side * 1.53, 0.33, 1.76, 0.23)
        for (const x of [-15.74, -12.26, -5.25, -1.75, 1.75, 5.25]) {
          const top = side === 1 && x > -6 && x < 5 ? 0.32 : x === 5.25 || x === -12.26 ? 1.52 : 0.96
          box(x, top * 0.5 - 1.63, side * 1.59, 0.194, 1.63 + top * 0.5, 0.2)
        }
      }
      break
    case 'grotto':
      for (const side of [-1, 1]) box(0, 2.94, side * 4.12, 9.6, 2.99, 1.275)
      box(8.17, 2.56, 0, 1.18, 2.58, 3.61)
      box(0, 5.837, 0, 9.44, 1.597, 4.29)
      break
    case 'castaway':
      box(0, 0.02, 0, 7.09, 0.18, 1.55)
      box(0, 0.925, -1.91, 6.77, 0.93, 0.287)
      box(-4.88, 0.932, 1.85, 1.91, 0.94, 0.389)
      box(4.88, 0.932, 1.85, 1.91, 0.94, 0.389)
      for (const side of [-1, 1]) box(6.84 * side, 2, 0, 0.33, 2, 1.48)
      for (let j = 0; j < 6; j++) box(2.65 + 0.442 * j, 1 + j * 1.75, -0.444 - j * 0.22, 0.318, 0.97, 0.276)
      break
    case 'windsock':
      box(0, 3, 0, 0.18, 3, 0.18)
      break
    case 'columns':
      box(0, 1.4, 0, 0.946, 1.92, 0.954)
      break
    case 'coconut':
      box(0.2, 2.75, 0, 0.308, 2.99, 0.294)
      break
    case 'geode':
      box(0, 0.47, 0, 0.42, 0.52, 0.433)
      break
    default:
      for (const b of blocksOf(s.key)) box(...b)
  }
}

/** The same, but around a block that is turned or tilted the upright one that holds it. */
export function siteBounds(
  s: Site,
  box: (x: number, y: number, z: number, hx: number, hy: number, hz: number) => void,
) {
  siteBlocks(s, (x, y, z, hx, hy, hz, turn = 0, tilt = 0) => {
    const [c, d, u, v] = [Math.cos, Math.sin].flatMap(f => [turn, tilt].map(a => Math.abs(f((a * Math.PI) / 180)))),
      long = hx * d + hy * v
    box(x, y, z, long * c + hz * u, hx * v + hy * d, long * u + hz * c)
  })
}

/** How far from its center a landmark's solid blocks go, level with the ground. */
export function siteReach(s: Site) {
  let far = 0
  siteBounds(s, (x, _y, z, hx, _hy, hz) => {
    far = Math.max(far, Math.hypot(Math.abs(x) + hx, Math.abs(z) + hz))
  })
  return far * s.scale
}
