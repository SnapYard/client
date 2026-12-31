import type { Plan } from './layout.ts'
import { GAP, SPAN, jump, level, sites } from './sites.ts'

/** Cut the frame just inside the asphalt. Blender reads the same bearings from dump-catalog. */
export const ramp = [42.38, 44, 47, 49.87].map(d => [d, level(jump, d) - 0.107])

function window(p: Plan) {
  const z = -79.8
  // Keep the opening clear both on foot and in the driver's camera.
  p.add('ButteWindow', 0, 0, z).sections = [
    [-9.674, 3.2, 0, 7.1, 6.4, 5.55],
    [10.64, 3.2, 0, 8.13, 6.4, 6.14],
    [-9.08, 10.2, 0, 6.13, 7.6, 4.712],
    [10, 11.4, 0, 6.37, 10, 4.97],
    [-5.561, 11.65, 0, 2.547, 4.63, 4.189],
    [5.561, 11.65, 0, 2.547, 4.63, 4.189],
    [0, 12.842, 0, 9, 2.84, 4.221],
  ]
}

function launch(p: Plan) {
  p.add('TrestleJump', 0, 0, 0)
  for (const [d, h] of ramp) {
    p.solid(0, h - 0.148, -d, 7.79, 0.272, 0.334)
    for (const s of [-1, 1]) {
      p.solid(3.5 * s, h / 2, -d, 0.46, h, 0.413)
      p.solid(3.5 * s, 0.16, -d, 0.92, 0.32, 0.932)
    }
  }
}

/** All coordinates follow the local lane. Both crossings look toward the far bank. */
export function canyon(p: Plan, jumpLane: boolean) {
  const d = jumpLane ? jump[jump.length - 1][0] : SPAN
  const patches = jumpLane
    ? [
        [-7.14, 11.851, 0.817, 0.397],
        [7.77, 16.216, 1.041, 0.282],
        [-7.75, 30.546, 1.2, 1.07],
        [7.46, 35.879, 0.989, -0.094],
        [9.175, 47.029, 0.86, -0.46],
        [-7.242, 68.07, 1.15, -0.46],
        [7.58, 74.634, 0.757, 0.314],
        [11.791, 88.719, 1.17, -0.718],
      ]
    : [
        [7.16, 6.574, 1.08, 0.261],
        [10.214, 15.657, 0.908, 1.166],
        [8.542, 32.591, 1, -0.349],
      ]
  for (const [x, at, k, a] of patches)
    p.add('Garden', x, 0, -at, a, [-0.51, 0.489, 0, 1.52, 0.921, 1.14], 105).size = [k, k, k]
  for (const n of [d - 6, d - 1, d + GAP + 1, d + GAP + 6]) p.add('Pennant', 5.15, 0, -n)
  if (jumpLane) {
    launch(p)
    window(p)
    p.add('Canyon', 8, 0, -7, -0.84, [0, 2.31, 0, 7.19, 3.23, 0.75])
  }
  const shelf = (x: number, d: number, scale: number, turn: number) => {
    p.add('ButteShelf', x, 0, -d, turn, [0, 1.72, 0, 8.3, 3.45, 5.036]).size = [scale, scale, scale]
    p.add('', x, 0, -d, turn, [-1.66, 4.934, 0, 4.79, 2.99, 3.635]).size = [scale, scale, scale]
  }
  const spire = (x: number, d: number, scale: number, turn: number) => {
    p.add('ButteNeedle', x, 0, -d, turn, [0, 1.98, 0, 5.848, 3.95, 4.903]).size = [scale, scale, scale]
    p.add('', x, 0, -d, turn, [-0.4, 7.06, 0, 3.88, 6.32, 3.65]).size = [scale, scale, scale]
    p.add('', x, 0, -d, turn, [2.54, 5.44, -0.7, 1.74, 3.41, 2.22]).size = [scale, scale, scale]
  }
  if (jumpLane) {
    shelf(11.59, 13.38, 0.735, 0.731)
    spire(11.54, 20.921, 0.59, -0.65)
    shelf(10.537, 41.561, 0.789, 1.195)
    spire(12.42, 33.89, 0.889, 1.172)
    spire(11.718, 69.91, 0.945, 0.37)
    shelf(-10.57, 24.182, 1.092, -0.61)
    spire(-12.211, 14.506, 1.194, -1.371)
    shelf(-9.87, 96.42, 1.121, 1.18)
    spire(11.34, 94.12, 0.758, -0.811)
  } else {
    spire(9.579, 11.078, 0.805, 1.42)
    shelf(9.06, 38.31, 1.16, -0.49)
    spire(10.34, 45.39, 0.558, -0.461)
  }
}

export const spillway = { x: sites.bridge.x - SPAN - GAP / 2, y: sites.bridge.y, z: 18.44 }

/** The two sheer banks take a stepped turn between the courses. Follow the existing
 * tiles at water level, keeping the shoulders and both road surfaces untouched. */
export function banks(p: Plan) {
  const gate = spillway
  p.add('Sluice', gate.x, gate.y, gate.z, 0, [0, -2.114, 0.61, 9.281, 4.467, 2.063])
  p.solid(gate.x, gate.y - 0.093, gate.z, 10.97, 0.467, 2.71)
  p.solid(gate.x, gate.y + 0.559, gate.z + 0.989, 10.686, 1.136, 0.266)
  for (const offset of [-4.272, 0, 4.272]) p.solid(gate.x + offset, gate.y - 5.283, gate.z + 0.5, 0.9, 10.7, 2.111)
  // The head of the waterway is just past the freight bridge.
  for (const [i, x] of [-130, -123.5].entries())
    p.add('Bank' + i, x, 11.14, 16.86, 0, [0, -6.81, 0.199, 6.85, 12.966, 1.235])
  for (const [n, [z, x, turn]] of [
    [20, -120.4, 0.085],
    [26, -120.4, 0],
    [32, -120.4, 0],
    [38, -121.8, 0],
    [44, -120.4, -0.53],
    [50, -117.23, -0.136],
    [56, -118.5, 0.51],
    [62, -120.4, 0.09],
    [68, -120.4, 0],
    [74, -120.4, 0],
    [80, -119.38, -0.285],
    [86, -118.37, 0.092],
    [92, -122.1, 0.57],
  ].entries()) {
    for (const side of [-1, 1]) {
      const face = side < 0 ? Math.PI / 2 : -Math.PI / 2
      const front = x + (side < 0 ? -12.6 : 0)
      p.add(
        'Bank' + ((n + (side < 0 ? 1 : 0)) % 3),
        front,
        11.14,
        z,
        face - turn,
        [0, -6.81, 0.199, 6.85, 12.966, 1.235],
      ).size[0] = Math.abs(turn) > 0.4 ? 1.235 : 1
    }
  }
}
