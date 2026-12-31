import type { Plan } from './layout.ts'

/** A tidal inlet open to the east. Leave a straight quay for the ship on the south
 * bank and a shelf under the harbor master's boardwalk on the opposite bank. */
const walk = { x: 138, z: -53.4, y: 2.8 }
export function inlet(x: number, z: number) {
  const outer = Math.max(0, Math.min(1, (x - 148) / 12))
  const beach = -48.4 - 2.31 * outer * (1.2 + Math.cos((x - 153) * 0.279))
  const mouth = x > 167 ? Math.min(x - 167, z + 39.9 - 0.78 * Math.sin((x - 167) * 0.211)) : 0
  return Math.max(119 - x, beach - z, mouth)
}

export function shelf(x: number, z: number) {
  return Math.max(Math.abs(x - walk.x) - 12, Math.abs(z - walk.z + 5.49) - 4.67)
}
export const shelfTop = walk.y

export function breakwater(p: Plan) {
  const { x, y, z } = walk
  for (let i = 0; i < 4; i++) {
    const u = x + (i - 1.5) * 5.693
    p.add('Pier', u, y, z, Math.PI / 2, [0, -0.193, 0, 4.29, 0.476, 5.693])
    for (const s of [-1, 1]) p.solid(u, y - 2.893, z + s * 2.076, 0.55, 7.67, 0.55)
  }
  p.add('Harbor', x - 3, y, z - 5.292, 0, [0, 2.878, 0, 7.71, 5.751, 5.23])
  p.add('Ring', x + 2.85, y + 0.435, z + 2.339)
  for (const i of [-1, 1]) {
    p.add('Box', x + i * 9.71, y + 0.066, z - 0.5, 0.26 * i, [0, 0.69, 0, 1.46, 1.36, 1.29])
  }
  for (const [x, z, yaw, k] of [
    [120.1, -48.61, 0.68, 1.2],
    [123.62, -51.27, 0.39, 0.91],
    [152.3, -53.87, 0.315, 0.87],
    [160, -54, -0.36, 1.26],
    [165.2, -52.17, -0.29, 1.05],
    [169.7, -51, -0.37, 1.18],
    [169.22, -37.12, 0.69, 0.83],
    [173.38, -37.4, -0.18, 1.05],
  ]) {
    const f = p.add('Riprap', x, 0, z, yaw, undefined, 175)
    f.size = [k, k, k]
    f.sections = [
      [-0.76, -0.85, 0, 2.568, 4.46, 2.57],
      [1.421, -0.935, 0.59, 1.69, 3.47, 1.72],
    ]
  }
  for (const s of [-1, 1]) {
    const light = p.add(s < 0 ? 'Starboard' : 'Port', 174.7, 0, -44 + s * 5.94)
    light.sections = [
      [0, -1.616, 0, 2.04, 5.968, 2.04],
      [0, 3.14, 0, 0.88, 3.96, 0.88],
    ]
  }
}
