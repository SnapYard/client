/** What stands in the same place as something else at a destination, or between the studs. Asked only when a file is checked, never when the game loads one. */
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from './build.ts'
import { clash, spotOf, type Spot } from './build/shapes.ts'
import { def, type PartDef } from './catalog.ts'
import { TALL } from './character.ts'
import type { Destination, PieceSpec } from './destination-file.ts'
import { isDry, ISLANDS } from './island.ts'
import { landOf } from './land.ts'
import { garage } from './pit.ts'
import { Offshore } from './terrain/offshore.ts'
import { PLATE, STUD } from './units.ts'

type Rapier = typeof RAPIER_NS
/** A piece where it stands, and what its file calls it. */
interface Stood {
  spot: Spot
  name: string
}
const UP = new Vector3(0, 1, 0)
/** Goes by the shapes that keep pieces apart while somebody builds. */
const shapesOf = (rapier: Rapier) => ({ rapier, shapes: new Map() }) as unknown as BuildWorld
const stood = ([id, , x, y, z, turn = 0]: PieceSpec, [ox, oy, oz]: readonly number[] = [0, 0, 0]): Stood => ({
  spot: spotOf(def(id), {
    pos: new Vector3(ox + x * STUD, oy + y * PLATE, oz + z * STUD),
    quat: new Quaternion().setFromAxisAngle(UP, (turn * Math.PI) / 4),
  }),
  name: `the ${id} at ${x}, ${y}, ${z}`,
})
/** The pieces of each of the `builds`, where the game puts them, from the middle of the destination. */
function lots(d: Destination): Stood[][] {
  return (d.builds ?? []).map(b => {
    const at = [Math.round(b.x / STUD) * STUD, b.plates * PLATE, Math.round(b.z / STUD) * STUD],
      pieces: PieceSpec[] = [...(b.pieces ?? [])]
    if (b.prefab)
      garage((...p) => {
        pieces.push(p)
        return null
      }, true)
    return pieces.map(p => stood(p, at))
  })
}
/** Something round and upright, as if it were a piece, to hold against the pieces. */
function post(id: string, radius: number, low: number, high: number) {
  const shape = {
    kind: 'cylinder',
    axis: 'y',
    halfHeight: (high - low) / 2,
    radius,
    pos: [0, (high + low) / 2, 0],
    link: 0,
  }
  return { id, shapes: [shape] } as unknown as PartDef
}
/** Whether a piece comes this near to a place, seen from above. */
const beside = ({ min, max }: Spot, x: number, z: number, near: number) =>
  x > min.x - near && x < max.x + near && z > min.z - near && z < max.z + near
/** From the ring of light on the floor to where the thing itself hangs, in meters above the place its file gives. */
const FIND = [0.09, 0.91]

/** Builds off the stud grid, two pieces in one place, in one build or in two, and things to find that are inside a build. In plain words. */
export function checkCrowd(d: Destination, rapier: Rapier): string[] {
  const out: string[] = [],
    build = shapesOf(rapier),
    all = lots(d)
  const within = (pieces: Stood[], called: string) =>
    pieces.forEach((a, n) => {
      const b = pieces.slice(0, n).find(b => clash(build, a.spot, b.spot))
      if (b) out.push(`${called}: ${a.name} is in the same place as ${b.name}. Move one of them, or take it out`)
    })
  d.builds?.forEach(({ x, z }, n) => {
    const [nx, nz] = [x, z].map(v => Math.round(Math.round(v / STUD) * STUD * 100) / 100)
    if (Math.abs(nx - x) > 1e-6 || Math.abs(nz - z) > 1e-6)
      out.push(
        `builds[${n}] at ${x}, ${z} is off the stud grid: use whole multiples of ${STUD}. The nearest is ${nx}, ${nz}`,
      )
  })
  all.forEach((pieces, n) => {
    if (!d.builds![n].prefab) within(pieces, `builds[${n}]`)
    for (let k = 0; k < n; k++)
      for (const a of pieces) {
        const b = all[k].find(b => clash(build, a.spot, b.spot))
        if (!b) continue
        out.push(
          `builds[${n}] runs into builds[${k}]: ${a.name} is in the same place as ${b.name} in the other. Move one of the two builds, or take it out`,
        )
        break
      }
  })
  for (const f of d.finds ?? []) {
    if (f.build)
      within(
        f.build.pieces.map(p => stood(p)),
        `the build ${f.build.name}`,
      )
    const [x, y, z] = f.at,
      thing = spotOf(post('find', TALL.radius, FIND[0], FIND[1]), { pos: new Vector3(x, y, z), quat: new Quaternion() })
    all.forEach((pieces, n) => {
      const b = pieces.find(p => clash(build, thing, p.spot))
      if (b)
        out.push(
          `the find ${f.id} at ${x}, ${y}, ${z} is inside builds[${n}], in ${b.name}. Move it clear of the build`,
        )
    })
  }
  return out
}

/**
 * Whoever would walk through a build on their round. What is no higher than a plate is stepped over.
 * The land is only made for a walk that comes near a build.
 */
export function surveyWalks(d: Destination, rapier: Rapier, island = ISLANDS.find(i => i.id === d.world)): string[] {
  const out: string[] = [],
    build = shapesOf(rapier),
    all = lots(d)
  if (!all.length || !d.people?.length) return out
  let land: Offshore | undefined
  const high = (x: number, z: number) => {
    land ??= new Offshore(d, island && isDry(island) ? landOf(island.heights).height : undefined)
    return land.height(land.x + x, land.z + z)
  }
  for (const who of d.people) {
    const { size = 1, lift = 0, walk } = who,
      body = post(`body ${size}`, TALL.radius * size, PLATE, 2 * (TALL.half + TALL.radius) * size),
      met = new Set<number>()
    walk.forEach(([x, z], n) => {
      const [tx, tz] = walk[(n + 1) % walk.length],
        steps = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / (TALL.radius / 2)))
      for (let i = 0; i <= steps; i++) {
        const px = x + ((tx - x) * i) / steps,
          pz = z + ((tz - z) * i) / steps
        all.forEach((pieces, k) => {
          const near = met.has(k) ? [] : pieces.filter(p => beside(p.spot, px, pz, TALL.radius * size))
          if (!near.length) return
          const there = spotOf(body, { pos: new Vector3(px, high(px, pz) + lift, pz), quat: new Quaternion() }),
            b = near.find(p => clash(build, there, p.spot))
          if (!b) return
          met.add(k)
          out.push(
            `${who.name} would walk through builds[${k}] between ${x}, ${z} and ${tx}, ${tz}: ${b.name} is in the way. Move the build, or lead the walk around it`,
          )
        })
      }
    })
  }
  return out
}
