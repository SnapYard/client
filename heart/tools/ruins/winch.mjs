import { pi, turn, sides, stone, tile, metal, light } from './workshop.mjs'
import {
  teal,
  deep,
  gold,
  honey,
  brass,
  bronze,
  blue,
  shell,
  jade,
  pearl,
  ice,
  bone,
  sand,
  lozenge,
} from './jeweler.mjs'
import { span } from '../../sim/span.mjs'
const { cos, sin } = Math
// The four lanterns are identical. Only the wheels move. They are each
// indexed to the step of the winch, including when it stops in mid stroke.
export function engine(b) {
  const y = span.level
  b.group('hydraulics')
  for (const s of sides) {
    for (const z of [-90.9, -101.13])
      b.place(s * 3.67, y + 0.41, z, 0, () => {
        b.box(0, -1.73, 0, 1.94, 6.192, 1.664, blue, tile, 0.142)
        b.box(0, -1.398, 0, 2.04, 0.282, 1.821, brass, metal, 0.071)
        b.box(0, 0.129, 0, 1.975, 2.88, 1.763, jade, tile, 0.049)
        b.box(0, 0.016, 0.879, 1.94, 2.075, 0.146, deep, tile, 0.063)
        for (const k of sides) {
          b.box(k * 0.916, -1.383, 0.743, 0.148, 4.859, 0.156, gold, metal, 0.042)
          b.box(k * 0.962, -0.326, 0, 0.066, 1.851, 0.596, brass, metal, 0.014)
          b.box(k * 0.985, -0.326, 0, 0.061, 1.592, 0.344, ice, light, 0.018)
          b.box(k * 0.672, -2.258, 0.798, 0.237, 1.675, 0.196, teal, tile, 0.052)
          b.box(k * 0.672, -2.258, 0.888, 0.111, 1.355, 0.08, ice, light, 0.035)
        }
        b.arc(0, 0, 0.966, 0.833, 1.018, 0.077, bronze, metal, 28, 0, turn, 0.03)
        b.disc(0, 0, 0.978, 0.831, 0.071, deep, metal, 28)
        b.disc(0, 0, 1.039, 0.469, 0.071, brass, metal, 20)
        b.box(0, 1.049, 0, 2.08, 0.149, 2.035, brass, metal, 0.042)
        b.box(0, 1.231, 0, 2.299, 0.296, 2.209, bone, stone, 0.054)
        b.box(0, 1.419, 0, 2.034, 0.132, 1.964, gold, metal, 0.046)
        b.box(0, 1.618, 0, 1.659, 0.314, 1.632, teal, tile, 0.076)
        b.box(0, 1.797, 0, 1.347, 0.076, 1.311, honey, metal, 0.024)
        b.cyl(0, 1.872, 0, 0.607, 0.19, deep, tile, 12, 0.493)
        b.cyl(0, 2.145, 0, 0.426, 0.453, ice, light, 12, 0.278)
        b.cyl(0, 2.368, 0, 0.506, 0.145, gold, metal, 12, 0.326)
        b.cyl(0, 2.548, 0, 0.184, 0.259, brass, metal, 12, 0.008)
        for (let j = 0; j < 6; j++) {
          const a = (j * turn) / 6
          b.beam(
            [0.447 * cos(a), 1.914, 0.447 * sin(a)],
            [0.309 * cos(a), 2.302, 0.309 * sin(a)],
            0.092,
            0.089,
            brass,
            metal,
            0.016,
          )
        }
        b.mark('halo', 0, 2.172, 0, 0.997, 0x59ffda)
        b.lamp(0, 2.123, 0.356, 3.578, 0x7bffd2, 1.75)
      })
    for (const offset of [0, 1]) {
      const z = -90.782 - offset * 0.203
      for (let j = 0; j < 17; j++) {
        const at = u => [
          s * (3.138 + offset * 0.11),
          y + 0.563 - 0.391 * offset - 1.916 * sin((pi * u) / 17),
          z - (10.364 * u) / 17,
        ]
        b.beam(at(j), at(j + 1), 0.077, 0.087, offset ? brass : gold, metal)
        if (!offset && j % 2 === 1) {
          const [x, h, d] = at(j)
          b.box(x, h - 0.168, d, 0.187, 0.342, 0.182, gold, metal, 0.042)
          b.box(x, h - 0.414, d, 0.159, 0.174, 0.152, pearl, light, 0.034)
        }
      }
    }
    b.box(s * 4.673, -0.491, -104.707, 2.073, 3.778, 5.37, blue, tile, 0.113)
    b.box(s * 4.673, 1.333, -104.707, 2.092, 0.229, 5.493, brass, metal, 0.041)
    for (let k = 0; k < 8; k++)
      b.box(s * (0.255 + k * 0.468), -0.76, -102.27, 0.31, 4.109, 0.321, k % 2 ? jade : blue, tile, 0.046)
    b.box(s * 1.824, 0.828, -102.311, 3.667, 0.604, 0.556, sand, stone, 0.062)
    b.box(s * 1.824, 1.286, -102.311, 3.665, 0.274, 0.612, bronze, metal, 0.037)
    const x = s * 5.12,
      z = -105.96
    b.box(x, y + 2.163, z, 0.517, 4.615, 0.536, teal, tile, 0.055)
    for (const k of [0.38, 3.756, 4.331]) b.box(x, y + k, z, 0.723, 0.233, 0.726, gold, metal, 0.053)
    b.box(x, y + 2.053, z + 0.264, 0.092, 3.064, 0.071, gold, metal)
    lozenge(b, x, y + 4.946, z, 0.414, 0.599, ice, light, 0.47, 0.091)
    b.mark('halo', x, y + 4.931, z, 1.69, ice)
    b.box(6.039 * s, y + 3.966, z, 2.341, 0.087, 0.21, brass, metal, 0.038)
    b.mark('flag', 6.183 * s, y + 3.911, z, 0.998, 1.922, 0x19a497)
  }
  b.group('flywheel', { movable: true })
  b.arc(0, 0, 0, 0.633, 0.901, 0.178, gold, metal, 32, 0, turn, 0.029)
  b.arc(0, 0, 0.097, 0.715, 0.829, 0.037, bronze, metal, 32, 0, turn, 0.012)
  b.arc(0, 0, 0.116, 0.739, 0.771, 0.021, honey, metal, 32)
  for (let j = 0; j < 12; j++)
    b.place(
      0,
      0,
      0,
      0,
      () => {
        b.box(0, 0.924, 0, 0.241, 0.314, 0.219, gold, metal, 0.043)
        b.box(0, 0.98, 0.118, 0.128, 0.094, 0.046, honey, metal, 0.018)
        if (j % 2 === 0) {
          b.beam([-0.043, 0.141, 0.02], [0.147, 0.736, 0.02], 0.172, 0.112, brass, metal, 0.038)
          b.beam([-0.04, 0.158, 0.08], [0.114, 0.635, 0.08], 0.047, 0.039, gold, metal)
          b.disc(0, 0.747, 0.126, 0.064, 0.029, pearl, light, 10)
        }
      },
      0,
      (j * pi) / 6,
    )
  b.disc(0, 0, 0.119, 0.338, 0.293, bronze, metal, 12)
  b.arc(0, 0, 0.244, 0.214, 0.321, 0.106, honey, metal, 12, 0, turn, 0.033)
  b.disc(0, 0, 0.232, 0.218, 0.064, blue, tile, 12)
  // A span is a standard 8 m wide moveable socket. The 24 sections rise
  // separately. Keep the upper face at +0.28 to match the Rapier body.
  b.group('viaduct', { movable: true })
  b.box(0, -0.083, 0, 7.95, 0.386, 1.774, teal, tile, 0.063)
  b.box(0, 0.132, 0, 7.24, 0.256, 1.762, blue, tile, 0.032)
  for (const s of sides) {
    b.box(s * 2.702, 0.184, 0, 1.674, 0.171, 1.735, shell, stone, 0.034)
    for (const x of [1.709, 3.561]) b.box(s * x, 0.248, 0, 0.189, 0.051, 1.75, brass, metal, 0.013)
    b.box(s * 3.846, 0.117, 0, 0.41, 0.394, 1.786, jade, tile, 0.06)
    b.box(s * 3.965, 0.309, 0, 0.184, 0.193, 1.756, brass, metal, 0.039)
    b.box(s * 3.739, 0.324, 0, 0.117, 0.063, 1.288, ice, light, 0.026)
    b.beam([s * 0.084, 0.273, -0.297], [s * 0.548, 0.273, 0.104], 0.125, 0.034, honey, metal, 0.009)
    for (const f of sides) b.box(s * 2.702, 0.02, f * 0.896, 1.701, 0.301, 0.034, bronze, metal)
    for (const k of [0, 1]) b.box(s * (3.698 + k * 0.169), -0.227, 0, 0.145, 0.256, 1.564, gold, metal, 0.02)
  }
}
