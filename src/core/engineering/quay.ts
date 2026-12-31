import { controls, cranes, crate, shipZ } from './freight.ts'
import { buoyRadius, buoys, landing, quayX } from './channel.ts'
import type { Plan } from './layout.ts'
import type { Job } from './sites.ts'

export const lantern = { x: -25, y: 1.54, z: -58.9 }

/** Local coordinates, so that moving a site also moves the test, the island water and its walls together. */
export function quay(p: Plan, j: Job) {
  if (j === 'lift') {
    vessel(p)
    p.add('LoadLine', -10, 0.225, -4.5, 0.93, [0, 7.6, 0, 0.645, 15.2, 0.62])
    p.solid(-10, 0.6, -4.5, 1.37, 0.75, 1.19)
    for (const [i, d] of cranes.entries()) {
      p.add('Crane', d.x, 0, d.z, 0, [0, 10.58, 0, 3.04, 21.16, 3.03])
      p.solid(d.x, 0.88, d.z, 4.76, 1.76, 4.76)
      for (const [j, b] of d.bays.entries()) {
        p.add('Berth' + j, b.x, 0, b.z, b.turn)
        for (let h = 0; h < b.count; h++) {
          const paint = (h + j + i) % 2 === 1 ? 2 : 3
          p.add('Freight' + paint, b.x, h * crate.height, b.z, b.turn, [
            0,
            crate.height / 2,
            0,
            crate.width,
            crate.height,
            crate.depth,
          ])
        }
      }
    }
    p.add('Dispatch', controls.x, 0, controls.z, controls.yaw, [0, 1.052, 0, 3.13, 2.13, 1.53])
    for (const s of [-1, 1]) {
      p.add('Freight' + (s === 1 ? 3 : 2), 5.884 * s, 0, -15.05, 0, [
        0,
        crate.height / 2,
        0,
        crate.width,
        crate.height,
        crate.depth,
      ])
    }
    for (const x of [-8, 8]) for (const z of [-6, 6]) if (x > 0 || z < 0) p.add('Pennant', x, 0, z, 0)
  }
  if (j === 'rescue') {
    const { x, y, z } = lantern
    p.add('Light', x, y, z, 0.457, [0, 9.54, 0, 5.17, 19.08, 5.16])
    p.add('Hut', x + 5.69, y, z + 0.1, 0.27, [0, 2.24, 0, 5.95, 4.48, 4.43])
    p.add('Hut', 6, 1.54, 14.28, 0, [0, 2.24, 0, 5.95, 4.48, 4.43])
    // Leave the entire port approach clear for a returning boat, even on a wide turn.
    for (const mark of buoys) p.solid(mark.x, 0.44, mark.z, 2 * buoyRadius, 1.72, 2 * buoyRadius)
    for (let i = 0; i < 4; i++) {
      const q = 6.52 - 5.69 * i
      p.add('Pier', quayX, 1.64, q, 0, [0, -0.21, 0, 4.29, 0.481, 5.693])
      for (const s of [-1, 1]) p.solid(quayX + 2.07 * s, 1.576, q, 0.55, 2.36, 0.53)
      if (i % 2 === 0) p.add('Ring', quayX - 2.36, 1.99, q, -Math.PI / 2)
    }
    const { x: cx, z: edge, width, depth } = landing
    p.add('Landing', cx, 0, edge)
    p.solid(cx, landing.y - 0.4, edge + depth / 2, width, 0.8, depth)
    for (let i = 1; i <= 3; i++) {
      const start = 0.354 * (5 + i)
      p.solid(cx, landing.y + 0.204 * i - 0.12, edge + (depth + start) / 2, width, 0.24, depth - start)
    }
    for (const side of [-1, 1]) p.solid(cx + side * 3.758, 1.8, edge + 3.3, 0.18, 1.25, 3.17)
    p.add('Box', quayX - 0.11, 1.72, -7.4, 0.26, [0, 0.69, 0, 1.46, 1.36, 1.29])
    p.add('Pennant', quayX - 0.82, 1.74, -12.54)
    p.add('Board', -1.78, 1.55, 9.53, 0.48, [0, 1.86, 0, 5.1, 3.66, 0.28])
  }
  if (j === 'flood') {
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      p.add('Lock', 14.074 * Math.sin(a), 0, -14.074 * Math.cos(a), -a, [0, 3.16, 0, 3.775, 11.92, 1.57])
      if (i % 4 === 0) p.add('Gauge', 12.87 * Math.sin(a), 0, -12.87 * Math.cos(a), -a)
      if (i % 6 === 3) p.add('Inlet', 11.97 * Math.sin(a), 0, -11.97 * Math.cos(a), -a, [0, 4.65, 0, 2.47, 9.26, 2.45])
    }
  }
}

/** The deck is fixed to the wharf, level with the yard so the container sockets
 * remain aligned. Keep the gangway and center aisle open to people on foot. */
function vessel(p: Plan) {
  const z = shipZ
  p.add('Coaster', 0, 0, z, 0, [-2.42, -2.274, 0, 32.956, 4.548, 8.762])
  p.solid(15.526, -2.269, z, 6.191, 4.539, 5.411)
  p.solid(19.383, -2.269, z, 2.421, 4.539, 2.58)
  p.solid(-14.35, 3.08, z, 5.579, 6.16, 6.498)
  p.solid(-15.576, 7.576, z + 0.132, 1.933, 2.966, 1.972)
  p.solid(15.25, 2.304, z, 0.295, 4.609, 0.295)
  p.solid(0, 0.462, z - 4.205, 3.255, 0.907, 0.147)
  for (const s of [-1, 1]) {
    p.solid(12.716, 0.538, z + 1.909 * s, 1.341, 1.07, 1.354)
    p.solid(s * 7.1, 0.451, z - 4.205, 10.44, 0.922, 0.147)
  }
  for (const x of [-16.37, 14.627]) {
    p.add('Tie', x - 1.624, 0, -18.886, 0, [0, 0.322, 0, 0.637, 0.647, 0.649])
  }
  for (let i = 0; i < 6; i++) {
    p.add('Waterfront', 8 * i - 20, -0.152, -19.6, 0, [0, -1.95, -0.08, 8, 4.38, 0.672])
  }
  p.add('Gangway', 0, -0.154, -20.125, 0, [0, 0.197, 0, 3.448, 0.263, 4.527])
  for (const s of [-1, 1]) {
    p.solid(s * 1.676, 0.635, -20.125, 0.128, 0.932, 4.53)
    p.add('Freight' + (s > 0 ? 3 : 2), s * 5.77, 0, z - 2.19, 0, [
      0,
      crate.height / 2,
      0,
      crate.width,
      crate.height,
      crate.depth,
    ])
  }
}
