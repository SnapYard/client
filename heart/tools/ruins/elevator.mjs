import { pi, sides, metal, light, tile } from './workshop.mjs'
import { lozenge, seal, belt, gold, honey, pearl, sea, teal, deep, blue, ice, jade, brass } from './jeweler.mjs'
import { rosette } from './path.mjs'
import { cages } from '../../sim/transit.mjs'
// One machine in two frames. Outside the traveling cab the courses of
// stone and illuminated portholes pass at the speed of the actual lift.
export function shutters(b, x, y, z, rise, scale = 1, moving = false) {
  for (const s of sides) {
    const c = rise ? sea : 0x40579c
    if (moving) b.group('door' + s, { movable: true })
    b.place(
      x,
      y,
      z,
      0,
      () => {
        b.box(s * 3.855, 5, 0, 7.719, 10, 0.558, blue, tile, 0.117, 0.38)
        b.box(s * 3.863, 5, 0.256, 7.224, 9.59, 0.187, c, tile, 0.041, 0.38)
        for (const j of [0.182, 0.638, 6.735, 7.239])
          b.box(s * j, 5, 0.367, 0.095, 10, 0.114, j === 0.182 || j === 7.239 ? honey : gold, metal, 0.023)
        for (const j of [1, 2, 3, 4, 5]) b.box(s * (0.733 + j), 5, 0.341, 0.061, 9.37, 0.055, jade, tile)
        for (const j of [0.763, 8.93]) belt(b, 3.703 * s, j, 0.357, 6.119, 0.718, 0.171, deep, 8)
        // The V points along the journey. Teal up, lapis down.
        for (let k = 0; k < 3; k++) {
          const h = rise ? 4.672 - k * 0.84 : 5.244 + k * 0.84
          b.beam(
            [0.57 * s, h, 0.506],
            [5.542 * s, h + (rise ? -1.71 : 1.71), 0.506],
            0.149,
            0.119,
            k === 1 ? (rise ? ice : 0xffd18d) : gold,
            k === 1 ? light : metal,
          )
        }
        for (let j = 0; j < 6; j++)
          lozenge(b, s * 6.991, 1.968 + j * 1.169, 0.52, 0.173, 0.36, gold, metal, 0.137, 0.097)
        b.arc(
          0,
          4.457,
          0.735,
          1.894,
          2.196,
          0.45,
          gold,
          metal,
          20,
          s > 0 ? -pi * 0.5 : pi * 0.5,
          s > 0 ? pi * 0.5 : pi * 1.5,
          0.08,
        )
      },
      0,
      0,
      scale,
    )
  }
  if (moving) b.group('plate', { movable: true })
  b.place(
    x,
    y + 4.457 * scale,
    z + 0.84 * scale,
    0,
    () => {
      seal(b, 0, 0, 0, 1.821)
      const face = rise ? 1 : -1
      for (let j = 0; j < 2; j++)
        for (const s of sides)
          b.beam(
            [0, face * (0.916 - j * 0.767), 0.19],
            [0.871 * s, face * (0.147 - j * 0.767), 0.19],
            0.201,
            0.169,
            j === 0 ? pearl : gold,
            j === 0 ? light : metal,
            0.021,
          )
    },
    0,
    0,
    scale,
  )
}
export function landing(b, stage) {
  const { floor: y, z } = cages[stage],
    rise = stage === 2
  b.group(rise ? 'hoist' : 'well')
  b.place(0, y, z, 0, () => {
    b.box(0, -0.311, 1.041, 22, 0.622, 10.622, teal, tile, 0.066, 0.56)
    b.box(0, 10.5, 1.348, 22, 1.02, 11.382, deep, tile)
    for (const s of sides) {
      b.box(s * 9.852, 4.966, 0.76, 3.786, 10.548, 12.079, teal, tile, 0.128)
      for (const k of [0, 1, 2]) {
        const Z = 4.875 - 4.145 * k
        b.box(s * 7.859, 5, Z, 0.986, 10.31, 0.96, blue, tile, 0.092)
        b.box(s * 7.375, 5, Z, 0.152, 10.3, 0.168, gold, metal)
        for (const j of [1.43, 8.5]) b.box(s * 7.871, j, Z, 1.273, 0.47, 1.347, brass, metal, 0.031)
        b.lamp(s * 6.128, 5, Z, 6.57, 0x5ffff0, 2.952)
      }
      b.box(s * 5.1, 0.023, 0, 0.186, 0.034, 11.746, gold, metal)
    }
    rosette(b, 0, 0.031, 0, 3.576, 16, teal, gold)
    shutters(b, 0, 0, -4.44, rise)
    b.lamp(0, 4.92, -2.291, 10.137, 0xffb65b, 4)
  })
}
