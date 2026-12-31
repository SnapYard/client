/** The second half of checking an island: its land is made, and its landmarks are looked at where they stand. */
import type { Island } from './island.ts'
import { clearRun } from './lookout.ts'
import { blocksOf, SITES } from './models.ts'
import { BUILDINGS, type Block, type BuildingSpec } from './scenery.ts'
import { Terrain, TILE } from './terrain.ts'
import { siteBounds, type Site } from './terrain/sites.ts'
import { BRICK, PLATE } from './units.ts'

const m = (n: number) => `${Math.round(n * 100) / 100} m`
/** Heights that a file gives are rounded, so half a plate either way is on the ground. */
const NEAR = PLATE / 2

type Solid = Pick<Site, 'x' | 'y' | 'z' | 'scale' | 'yaw'> & { blocks: readonly Block[] }
function solidOf(s: Site): Solid {
  const blocks: Block[] = []
  siteBounds(s, (...b) => blocks.push(b))
  return { ...s, blocks }
}
/** The buildings, with a round one as the square that fits in it. */
const buildings = (t: Terrain): Solid[] =>
  t.buildings.map(({ kind, x, y, z, turn }) => {
    const { blocks = [], drums = [] } = BUILDINGS[kind] as BuildingSpec
    return {
      ...{ x, y, z, scale: 1, yaw: (turn * Math.PI) / 2 },
      blocks: [...blocks, ...drums.map(([up, half, r]): Block => [0, up, 0, r * 0.7, half, r * 0.7])],
    }
  })
/** The places under the lowest blocks of a landmark, a tile apart, or only its middle where nothing of it is solid. */
function footprint(s: Solid, foot: number) {
  const a = Math.cos(s.yaw),
    b = Math.sin(s.yaw),
    out = [[s.x, s.z]]
  for (const [bx, by, bz, hx, hy, hz] of s.blocks) {
    if (by - hy > foot + PLATE) continue
    const [nx, nz] = [hx, hz].map(h => Math.max(1, Math.ceil((2 * h * s.scale) / TILE)))
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const u = (bx + hx * ((2 * i) / nx - 1)) * s.scale,
          v = (bz + hz * ((2 * j) / nz - 1)) * s.scale
        out.push([s.x + u * a + v * b, s.z + v * a - u * b])
      }
  }
  return out
}
/** The top of whatever is solid at a place, up to a height: one that goes on past it is there at that height itself. */
function topAt(all: readonly Solid[], x: number, z: number, under: number) {
  let top = -Infinity
  for (const s of all) {
    const a = Math.cos(s.yaw),
      b = Math.sin(s.yaw),
      [dx, dz] = [(x - s.x) / s.scale, (z - s.z) / s.scale],
      [u, v] = [dx * a - dz * b, dx * b + dz * a]
    for (const [bx, by, bz, hx, hy, hz] of s.blocks)
      if (Math.abs(u - bx) <= hx && Math.abs(v - bz) <= hz && s.y + (by - hy) * s.scale <= under)
        top = Math.max(top, Math.min(under, s.y + (by + hy) * s.scale))
  }
  return top
}

/**
 * Whether its height can be judged. Nothing of a lamp that hangs, or of the inside of a building, is solid, and a model that
 * begins above its own origin was made to stand deeper than the ground.
 */
const judged = (kind: string) =>
  Object.hasOwn(SITES, kind) || (blocksOf(kind).length > 0 && Math.min(...blocksOf(kind).map(b => b[1] - b[4])) <= 0)

/** Which of the last `count` landmarks of a world are in the air, or down in the ground. */
export function badlyStood(t: Terrain, count: number): string[] {
  const out: string[] = [],
    first = t.coast.length - count,
    solid = [...t.coast.map(solidOf), ...buildings(t)]
  t.coast.slice(first).forEach((s, n) => {
    if (!judged(s.key)) return
    const me = first + n,
      others = solid.filter((_, k) => k !== me),
      foot = Math.min(0, ...solid[me].blocks.map(([, by, , , hy]) => by - hy)),
      bottom = s.y + foot * s.scale,
      under = footprint(solid[me], foot),
      ground = under.map(([x, z]) => t.heightAt(x, z)),
      tops = under.map(([x, z], k) => Math.max(ground[k], topAt(others, x, z, bottom + NEAR))),
      called = `landmarks[${n}]: the ${s.key} at ${s.x}, ${s.z}`,
      // Its middle is the first of these places.
      [land] = ground,
      [floor] = tops
    if (s.key === 'hoopLookout') {
      if (!t.island.worms?.length || s.scale !== 1 || s.yaw !== 0 || t.coast.some(o => o !== s && o.key === s.key))
        out.push(`${called} needs worms and a single unturned lookout at full size`)
      else if (!clearRun(t, s)) out.push(`${called} needs deep sand across its runway`)
    }
    if (s.key.startsWith('buoy') && land < 0 && Math.abs(s.y) <= NEAR) return
    // What its model reaches down into the ground is meant to be there.
    const deep = Math.min(...ground) - s.y
    if (bottom > Math.max(...tops) + NEAR)
      out.push(
        floor < 0
          ? `${called} hangs over the sea, ${m(bottom - floor)} above its bed. Move it onto land`
          : `${called} hangs ${m(bottom - floor)} above ${floor > land ? 'what is under it' : 'the ground'}. Its y should be about ${m(s.y - (bottom - floor))}`,
      )
    else if (deep > Math.max(BRICK, -foot * s.scale))
      out.push(`${called} is ${m(deep)} down in the ground. Its y should be about ${m(land)}`)
  })
  return out
}

/**
 * What stands badly on an island that has passed `checkIsland`: a landmark in the air, or down in the ground. In plain words, with
 * the height to use. One may stand on a building or on another landmark, and a buoy floats. The land is only made if it has any.
 */
export const surveyIsland = (i: Island): string[] =>
  i.landmarks?.some(s => judged(s.kind)) ? badlyStood(new Terrain(i, []), i.landmarks.length) : []
