import { Color, Vector3, type BufferGeometry } from 'three'
import type { Assets } from './assets.ts'
import { TINTS, isTinted, type MaterialSet } from './parts/finishes.ts'
import { dock, type Sanctuary } from '../core/sanctuary.ts'
import { WATER_LEVEL } from '../core/water.ts'
import type { Sim } from '../core/sim.ts'

// Bake only the boat left beside the pier. No game records, part IDs or
// physics handles cross the doorway. The actual vehicle waits in the yard.
export function mooring(sim: Sim, assets: Assets, finishes: MaterialSet, site: Sanctuary) {
  let nearest,
    best = 14
  for (const machine of sim.vehicles.machines) {
    if (!machine.seat || !machine.marine.length) continue
    const at = sim.build.worldPose(machine.seat.links[0]).pos
    const dist = dock(site, at)
    if (Math.abs(at.y - WATER_LEVEL) > 11 || dist.gap > 11 || dist.onDeck) continue
    const score = dist.gap + Math.max(0, dist.along) * 0.18
    if (score < best) {
      best = score
      nearest = machine
    }
  }
  if (!nearest?.seat) return
  const center = sim.build.worldPose(nearest.seat.links[0]).pos
  const p: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const v = new Vector3(),
    normal = new Vector3(),
    white = new Color()
  const hull = [...nearest.parts].flatMap(part => part.links)
  const drafts = hull.map(link => {
    const part = link.part,
      id = part.def.id + '#' + link.index
    return {
      pose: sim.build.worldPose(link),
      part,
      pieces: assets.parts.get(id + '@1') ?? assets.parts.get(id + '@0') ?? [],
    }
  })
  // The boat is under 30 px in the reveal. Bound one-off memory for large builds.
  const dense =
    drafts.reduce((n, d) => n + d.pieces.reduce((a, u) => a + u.geometry.attributes.position.count, 0), 0) > 95000
  const color = new Color()
  function surface(name: string, geometry: BufferGeometry, draft: (typeof drafts)[number], coarse: boolean) {
    const mat = finishes[name]
    const finish = mat && 'color' in mat && mat.color instanceof Color ? mat.color : white
    const tint = isTinted(name) ? (TINTS[draft.part.color] ?? white) : finish
    const { quat, pos } = draft.pose
    const offset = p.length / 3
    const points = geometry.attributes.position,
      ns = geometry.attributes.normal
    const paint = (k: number) => {
      color.copy(tint).multiplyScalar(k)
      colors.push(
        Math.min(255, Math.round(color.r * 255)),
        Math.min(255, Math.round(color.g * 255)),
        Math.min(255, Math.round(color.b * 255)),
      )
    }
    const put = () => {
      v.applyQuaternion(quat).add(pos)
      p.push(v.z - center.z, v.y - WATER_LEVEL, center.x - v.x)
    }
    if (coarse) {
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const box = geometry.boundingBox
      if (!box) return
      for (let mask = 0; mask < 8; mask++) {
        v.set(mask & 1 ? box.max.x : box.min.x, mask & 2 ? box.max.y : box.min.y, mask & 4 ? box.max.z : box.min.z)
        put()
        paint(mask & 2 ? 1 : 0.45)
      }
      for (const k of [
        0, 2, 1, 2, 3, 1, 4, 5, 6, 6, 5, 7, 0, 1, 4, 4, 1, 5, 2, 6, 3, 3, 6, 7, 0, 4, 2, 4, 6, 2, 1, 3, 5, 3, 7, 5,
      ])
        faces.push(offset + k)
      return
    }
    for (let k = 0; k < points.count; k++) {
      v.set(points.getX(k), points.getY(k), points.getZ(k))
      put()
      if (ns) {
        normal.set(ns.getX(k), ns.getY(k), ns.getZ(k)).applyQuaternion(quat)
        paint(0.8 + normal.y * 0.18 - normal.z * 0.12)
      } else paint(0.92)
    }
    if (geometry.index) for (let i = 0; i < geometry.index.count; i++) faces.push(offset + geometry.index.getX(i))
    else for (let k = 0; k < points.count; k++) faces.push(offset + k)
  }
  for (const draft of drafts) {
    for (const mesh of draft.pieces) {
      if (p.length >= 300000 || faces.length >= 750000) break
      surface(mesh.material, mesh.geometry, draft, dense)
    }
  }
  if (!faces.length) return
  return {
    name: 'boat-at-pier',
    x: center.z - site.at[1],
    z: site.at[0] - center.x,
    xyz: new Float32Array(p),
    paint: new Uint8Array(colors),
    faces: new Uint32Array(faces),
  }
}
