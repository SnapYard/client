import type { Terrain } from '../terrain.ts'
import type { Plan } from './layout.ts'
import { ropeway } from './cable.ts'

const half = Math.PI / 2

export function grounds(p: Plan, t: Terrain) {
  ropeway(p)
  const y = 2.52
  for (const s of [-1, 1]) {
    for (const x of s < 0 ? [7.1] : [7.1, 15.97])
      p.add('Lamp', s * x, y, x === 7.1 ? 1.36 : 3.74, 0.05, [0, 2, 0, 0.53, 4.23, 0.53], 160)
    p.add('Hedge', s * 11.37, y, 3.48, 0, [0, 0.67, 0, 5.71, 1.32, 1.32], 145)
    p.add('Hedge', s * 11.37, y, 12.17, Math.PI, [0, 0.67, 0, 5.71, 1.32, 1.32], 145)
    for (let i = 0; i < 5; i++)
      p.add('Walk', s * (7.04 + 2.1 * i), y, 8, -s * half, [0, 0.007, 0, 3.45, 0.296, 2.1], 112)
  }
  for (let i = 0; i < 3; i++) p.add('Walk', 0, y, 12.42 + 2.1 * i, Math.PI, [0, 0.007, 0, 3.45, 0.296, 2.1], 112)
  for (const [x, z] of [
    [-4, 29],
    [4, 29],
    [-23, 19],
    [-26, -14],
    [25, 14],
    [27, 8],
    [-21, 78],
    [57, 64],
    [40, 56],
    [-41, -31],
    [58, -20],
    [74, 7],
    [-14, 112],
    [86, 116],
  ]) {
    p.add('Lamp', x, t.heightAt(x, z), z, 0, [0, 2, 0, 0.45, 4, 0.45], 135)
  }
  for (const [i, [x, z]] of [
    [-14.5, -20],
    [-17.75, -10.5],
    [-18.05, -5.5],
    [19, -18],
    [19, -10],
    [19, -2],
    [18, 19.5],
    [-18, 19.5],
    [7, 24],
    [-9, 21],
    [-18, 25],
    [-82, -117],
    [-84, -119],
    [-83, -132],
    [-59, -125],
    [-55, -123],
    [-57, -97],
    [-79, -73],
    [-56, -64],
    [-53, -70],
    [-61, -62],
    [-105, -56],
  ].entries()) {
    const scale = 0.8 + 0.21 * Math.sin(3.62 * i)
    p.add('Spruce', x, t.heightAt(x, z) - 0.1, z, i * 0.83, [0, 2, 0, 0.87, 4, 0.87], 180).size = [scale, scale, scale]
  }
}
