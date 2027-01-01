import type Rapier from '@dimforge/rapier3d-compat'
import type { Terrain } from './terrain.ts'
import type { Island } from './island/spec.ts'
import { faces, landing } from './cliff-faces.ts'
import { WATER_LEVEL } from './water.ts'

export type Sanctuary = NonNullable<Island['sanctuary']>
export type Point = { x: number; y: number; z: number }

/** The quay faces west. Its boards, not the center of the island, are the target at sea. */
export function quay({ at: [x, z] }: Sanctuary) {
  return {
    x: x - landing.to,
    y: WATER_LEVEL + landing.height,
    z: z + landing.x,
    length: landing.to - landing.from,
    width: landing.width,
  }
}
export function dock(site: Sanctuary, p: Point) {
  const q = quay(site)
  const east = p.x - q.x,
    height = p.y - q.y,
    side = p.z - q.z
  const end = Math.max(-east, 0, east - q.length)
  const off = Math.max(0, Math.abs(side) - q.width * 0.5)
  const gap = Math.hypot(end, off)
  return {
    along: east,
    side,
    gap,
    inWater: gap <= 6.8 && height >= -5.5 && height <= 1.06,
    // It is not enough to be above the dock, on a roof or behind its door.
    threshold:
      east > q.length - 4.3 && east < q.length - 0.28 && Math.abs(side) < 3.32 && height > -0.29 && height < 0.56,
    onDeck: gap <= 0.19 && height > -0.24 && height < 0.65,
  }
}
export function landingSpot(site: Sanctuary, p: Point) {
  const q = quay(site),
    d = dock(site, p)
  return {
    x: q.x + Math.max(1.51, Math.min(q.length - 4.96, d.along)),
    y: q.y + 0.056,
    z: q.z + Math.max(-2.45, Math.min(2.45, d.side)),
  }
}

/** Where a friend arrives while whoever they come to is at the pier: on its boards too. All around it is rock and deep water. */
export function besideHost(site: Sanctuary, host: Point, others: number) {
  if (dock(site, host).gap > 14) return undefined
  const q = quay(site)
  return landingSpot(site, { x: host.x - 1.6, y: q.y, z: q.z + [-1.65, 1.65, 0][others % 3] })
}

/**
 * What a saved world has among what is `stocked` there once it has been put up with the mountain in it. One without it is from when there
 * was only sea. An older version of the game does not know the name and leaves it out when it saves, so what is then left in that
 * sea is found again.
 */
export const RISEN = 'the-lost-heart/mountain'
/** What is up in a world, and that the mountain is, where there is one. */
export const risen = (sim: { terrain: { island: { sanctuary?: Sanctuary } } }, up: string[]) =>
  sim.terrain.island.sanctuary ? [...up, RISEN] : up

/** A block of the mountain: its middle, and how far it goes along each way of the world. */
export interface Rock extends Point {
  w: number
  h: number
  d: number
  /** How far it is tipped about the z axis, in radians, and how round its edges are, in meters. */
  tip?: number
  round?: number
}
export const rocks = ({ at: [x, z] }: Sanctuary): Rock[] =>
  faces.map(([px, py, pz, w, h, d]) => ({ x: x - pz, y: WATER_LEVEL + py, z: z + px, w: d, h, d: w }))

export function closeMountain(r: typeof Rapier, world: Rapier.World, terrain: Terrain) {
  const location = terrain.island.sanctuary
  if (!location) return
  // The solid roof and stone behind the barred windows extend to the sea
  // floor. The rooms themselves are only loaded beyond the threshold.
  for (const { x, y, z, w, h, d } of rocks(location)) {
    const shape = r.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)
    terrain.solid.add(world.createCollider(shape).handle)
  }
}
