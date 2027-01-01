import { SetBuilder, bake, pi, turn, sides, stone, metal, tile, light, slate } from './workshop.mjs'
import { sand, mint, jade, teal, blue, deep, night, gold, honey, bronze, brass, pearl, ice, fire } from './jeweler.mjs'
import { plant } from './botany.mjs'
import { floor } from './path.mjs'
import { gateway } from './gate.mjs'
import { landing } from './elevator.mjs'
import { climb, pad } from './climb.mjs'
import { patio } from './colonnade.mjs'
import { gears, gear } from '../../sim/course.mjs'

export function drain(b) {
  b.group('Drain')
  for (const s of sides) {
    const x = 1.92 * s
    b.box(x, 0.55, 0, 1.32, 1.1, 7.62, teal, tile, 0.044, 2)
    b.box(s * 1.9, 1.04, 0, 1.36, 0.18, 7.6, sand, stone, 0.031)
    b.box(1.282 * s, 0.148, 0, 0.109, 0.197, 7.6, jade, tile, 0.012)
    b.box(1.271 * s, 0.219, 0, 0.107, 0.044, 7.6, gold, metal, 0.011)
    b.box(1.309 * s, 0.813, 0, 0.2, 0.155, 7.6, gold, metal, 0.022)
    b.box(1.325 * s, 0.926, 0, 0.282, 0.114, 7.6, blue, tile, 0.016)
    for (let j = 0; j < 9; j++) {
      const z = 3.6 - 0.877 * j
      b.box(1.26 * s, 0.495, z, 0.072, 0.586, 0.137, brass, metal, 0.016)
      b.box(1.223 * s, 0.504, z, 0.035, 0.359, 0.067, pearl, light, 0.012)
      if (j % 2) b.lamp(1.083 * s, 0.587, z, 1.765, 0xffbc70, 1.6)
      b.box(1.489 * s, 0.565, z, 0.746, 1.13, 0.054, teal, tile, 0.023)
    }
    b.box(1.34 * s, 0.52, -5.98, 0.28, 1.04, 0.31, blue, tile, 0.04)
    b.box(1.34 * s, 1.041, -5.98, 0.314, 0.094, 0.349, gold, metal, 0.029)
    b.box(1.39 * s, 0.493, -5.974, 0.031, 0.828, 0.339, gold, metal)
    plant(b, s * 1.842, 0, -5.802, 0.766, true)
    b.box(0, 0.51, -6.046, 2.655, 1.032, 0.123, deep, tile, 0.029)
    b.box(0, 0.99, -5.988, 2.665, 0.132, 0.157, gold, metal, 0.015)
  }
  for (let i = 0; i <= 21; i++) {
    b.box(0, 0.993, 3.8 - i * 0.36, 2.57, 0.14, 0.072, 0x986137, metal, 0.015)
  }
  // Brass well mouths sit flush with the moving gear teeth. The shutter
  // pattern and pilot lights stay visible when Pip hits the brake.
  for (const g of gears) {
    const r = gear.arm + gear.tooth * 0.5
    b.place(g.x, 0.011, g.z, 0, () => {
      b.cyl(0, 0, 0, r, 0.018, night, slate, 48)
      b.cyl(0, 0.007, 0, 0.733, 0.016, deep, tile, 48)
      b.cyl(0, 0.012, 0, 0.223, 0.013, brass, metal, 20)
      b.cyl(0, 0.019, 0, 0.123, 0.012, jade, tile, 16)
      b.place(
        0,
        0.018,
        0,
        0,
        () => {
          for (const [radius, w, c] of [
            [r + 0.045, 0.055, bronze],
            [r - 0.039, 0.018, honey],
            [0.754, 0.034, gold],
            [0.626, 0.014, brass],
            [0.267, 0.017, brass],
          ]) {
            b.arc(0, 0, 0, radius - w, radius, 0.013, c, metal, 48)
          }
          for (let i = 0; i < gear.n; i++) {
            b.place(
              0,
              0,
              0,
              0,
              () => {
                b.box(0, 0.453, 0.001, 0.043, 0.391, 0.011, brass, metal)
                b.box(0, 0.868, 0.002, 0.243, 0.045, 0.017, 0x459a8a, tile, 0.005)
                b.box(0, 0.861, 0.003, 0.037, 0.137, 0.013, gold, metal)
              },
              0,
              (i * turn) / gear.n,
            )
          }
        },
        -pi / 2,
      )
    })
  }
  // A few gold dots lead to the gap and the open lane beside each gear.
  for (let j = 0; j < 6; j++)
    for (const s of sides) {
      const z = 4.936 + j * 0.41
      b.cyl(0.362 * s, 0.018, z, 0.063, 0.035, gold, metal, 12, 0.045)
    }
  for (let j = 0; j < 3; j++) {
    const z = -2.4 + j * 2.4,
      x = j === 1 ? 0.699 : -0.699
    for (let k = -1; k <= 1; k++) b.cyl(x, 0.019, z + 0.23 * k, 0.041, 0.028, honey, light, 8)
  }
  b.lamp(0, 1.334, -4.721, 3.22, 0xffbd4e, 3.2)
  for (const s of sides) b.lamp(0.44 * s, 0.718, 4.904, 1.65, fire, 2.45)
}
export function court() {
  const b = new SetBuilder('portico', {
    sun: [-0.708, 0.877, 0.318],
    sky: [0.255, 0.423, 0.599],
    bounce: [0.423, 0.345, 0.298],
    fill: [0.022, 0.056, 0.081],
    key: [1.194, 0.985, 0.742],
  })
  floor(b, 'entry', -16, 16, -8, 18, 0, {
    runner: 3.62,
    step: 1.605,
    samples: 14,
    medallion: [0, 10.92, 2.71],
  })
  floor(b, 'yard', -16, 16, -25, -8, 0, { runner: 3.62, step: 1.605, samples: 14, medallion: [0, -16, 2.18] })
  gateway(b, 0)
  drain(b)
  pad(b, -1.93, 0, 5.85, 0.55, mint)
  for (const s of sides) b.box(-1.93 + 0.083 * s, 0.066, 5.85, 0.074, 0.038, 0.251, ice, light)
  climb(b)
  gateway(b, 1)
  landing(b, 2)
  patio(b)
  for (const z of [13.46, 8, -1.8, -11.5, -18.8, -25.2, -33, -41]) {
    const y = z < -28 ? 16.5 : 12
    b.mark('shaft', -11.9, y, z, 10.83, -y - 0.753, -4.865, 3.61, 0xffeab1, 0.145)
    b.mark('shaft', -12.58, y, z + 0.524, 10.95, -y, -4.94, 0.752, 0xffebba, 0.125)
  }
  return b
}
bake(court())
