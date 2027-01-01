import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Sim } from './sim.ts'
import type { Rock, Sanctuary } from './sanctuary.ts'
import { WATER_LEVEL } from './water.ts'

// When the turtle has settled, the neck points away from the pier. The
// ledges above the water are solid for returning swimmers, planes and boats.
export const guardian = { out: 92.4, height: 9.53, throat: 20.3, dip: 6.77, rise: 0.46 }
const boxes = [
  [0, 0.56, -0.16, 24.33, 15.72, 23.11],
  [0, 1.39, 3.04, 25.69, 13.59, 16.28],
  [0, -3.88, 2.13, 23.41, 8.28, 18.26],
  [0, 6.52, -0.86, 21.36, 8.42, 23.49],
  [0, 6.4, -6.17, 16.76, 6.78, 17.813],
  [0, 10.64, 0.65, 15.54, 3.226, 15.89],
  [0, 12.19, 1.731, 13.65, 1.539, 12.55],
  [0, -0.193, -12.72, 18.57, 8.28, 9.74],
  [0, -2.763, -14.38, 19.835, 3.99, 8.79],
  [0, 2.81, -12.37, 10.28, 6.72, 8.06],
  [0, -7.661, -8.332, 18.62, 4.284, 18.73],
  [0, -9.132, -4.27, 16.76, 3.876, 18.69],
  [0, -7.48, -12.671, 20.067, 3.283, 11.392],
  // The length of the horizontal neck and the shell overlap by a stud.
  [0, -guardian.dip, guardian.throat, 19, 18.14, 29, guardian.rise],
  [0, -guardian.dip - 0.54, guardian.throat + 1, 20.97, 17.49, 26.97, guardian.rise],
]
for (const s of [-1, 1]) {
  boxes.push(
    [11.5 * s, -2.77, 1.26, 5.25, 6.259, 12.8],
    [12.14 * s, 2.43, -8.61, 6.73, 10.01, 13.33],
    [14.88 * s, 2.05, -11.22, 3.38, 8.62, 10.07],
    [12.72 * s, 7.55, -9.77, 7.72, 3.48, 13.37],
    [10.04 * s, -6.35, -7.47, 3.495, 4.48, 11.024],
  )
}
for (let i = 0; i < 3; i++) boxes.push([0, 12.747 - 1.147 * i, -3.927 - 4.376 * i, 6.32 - i * 0.685, 1.297, 5.63])

/** Its blocks in the world. */
export const shallows = ({ at: [x, z] }: Sanctuary): Rock[] =>
  boxes.map(([u, h, v, w, t, d, tip]) => ({
    x: x + guardian.out - v,
    y: WATER_LEVEL + guardian.height + h,
    z: z + u,
    w: d,
    h: t,
    d: w,
    tip,
    round: Math.min(0.57, w * 0.14, t * 0.14, d * 0.14),
  }))

/** Keep the change private to a completed world. */
export function anchor(sim: Sim, site: Sanctuary) {
  const { terrain, physics, build } = sim
  const parts: RAPIER_NS.Collider[] = []
  for (const { x, y, z, w, h, d, tip, round: r = 0 } of shallows(site)) {
    const shape = build.rapier.ColliderDesc.roundCuboid(w / 2 - r, h / 2 - r, d / 2 - r, r).setTranslation(x, y, z)
    if (tip) shape.setRotation({ x: 0, y: 0, z: Math.sin(tip * 0.5), w: Math.cos(tip * 0.5) })
    const c = physics.createCollider(shape)
    terrain.solid.add(c.handle)
    parts.push(c)
  }
  return () => {
    for (const c of parts) {
      terrain.solid.delete(c.handle)
      physics.removeCollider(c, true)
    }
  }
}
