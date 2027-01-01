import { SetBuilder, bake, turn, sides, tile, metal, light, stone } from './workshop.mjs'
import {
  gold,
  deep,
  teal,
  sea,
  jade,
  brass,
  blue,
  night,
  pearl,
  ice,
  honey,
  bronze,
  lozenge,
  plume,
  keyIcon,
  sunDisc,
} from './jeweler.mjs'
import { mosaic, manta, nightLight, indigo, lapis } from './tide.mjs'
import { returnLift } from '../../sim/return-lift.mjs'

const base = returnLift.vault - returnLift.lookout,
  z = -52.03
const b = new SetBuilder('well', {
  ...nightLight,
  tide: false,
  sky: [0.274, 0.451, 0.622],
  key: [0.884, 0.718, 0.527],
})
b.group('North well')
b.box(0, base * 0.5 - 1.961, z - 7.32, 49, 46, 1.02, night, stone, 0.116, 0.87)
b.box(0, base * 0.5 - 1.961, z + 7.32, 49, 46, 1.02, night, stone)
for (const s of sides) {
  b.box(24.546 * s, base * 0.5 - 1.96, z, 0.971, 46, 16, deep, tile, 0.12)
  b.box(24.022 * s, base * 0.5 - 1.96, z, 0.248, 46, 0.255, gold, metal)
  b.box(23.883 * s, base * 0.5 - 1.96, z, 0.173, 46, 0.142, ice, light)
  for (let k = 0; k < 6; k++) {
    const x = (k + 0.5) * s * 3.94
    b.box(x, base * 0.5 - 1.13, z - 6.74, 3.875, 44.427, 0.43, k % 2 ? blue : indigo, tile, 0.081, 0.855)
    b.box(x, base * 0.5 - 1.13, z - 6.411, 3.104, 44.427, 0.23, k % 2 ? lapis : teal, tile, 0.049, 1.25)
    for (const dx of [-1.67, 1.67]) b.box(x + dx, base * 0.5 - 1.13, z - 6.23, 0.094, 44.47, 0.113, brass, metal)
  }
  for (const x of [3.62, 10.932, 21.841, 22.658]) {
    const d = z - 5.486
    b.cyl(x * s, base * 0.5 - 1.04, d, 0.364, 44.28, bronze, metal, 10)
    b.box(x * s, base * 0.5 - 1.06, d + 0.348, 0.199, 44.262, 0.164, pearl, light)
    b.cyl(x * s + 0.608, base * 0.5 - 1.06, d - 0.371, 0.158, 44.248, gold, metal, 10)
    for (let i = 0; i < 9; i++) {
      const y = -0.7 - 5.213 * i
      for (const [dy, h, r, c] of [
        [-0.285, 0.25, 0.55, brass],
        [0.259, 0.23, 0.572, honey],
        [0, 0.53, 0.598, blue],
      ]) {
        b.cyl(x * s, y + dy, d, r, h, c, metal, 12)
      }
    }
  }
  for (let k = 0; k < 5; k++) {
    const y = base + 2.965 + k * 8.65
    const d = z - 5.943,
      lamps = [ice, ice, honey, ice, honey],
      c = lamps[k]
    b.box(0, y + 3.573, d - 0.071, 48, 0.742, 0.499, teal, tile, 0.157, 0.89)
    b.box(0, y + 3.572, d + 0.185, 48, 0.207, 0.105, gold, metal)
    b.box(0, y + 3.549, d + 0.237, 48, 0.078, 0.082, c, light)
    b.place(s * 16.8, y, d, 0, () => {
      const R = 3.687
      b.disc(0, 0, 0.086, R, 0.556, deep, tile, 32)
      for (let n = 0; n < 24; n++)
        b.place(
          0,
          0,
          0.022,
          0,
          () => {
            b.box(0, 3.609, 0, 0.488, 0.782, 0.492, bronze, metal, 0.078)
            b.box(0, 3.628, 0.249, 0.258, 0.373, 0.098, gold, metal)
          },
          0,
          (n * turn) / 24,
        )
      mosaic(b, 0, 0, 0.051, 3.288, k === 1 ? sea : teal)
      if (k === 0) manta(b, 0, 0, 0.996, 1.953)
      if (k === 1) for (const j of sides) plume(b, j * 0.147, -0.939, 0.901, 1.354, 2.008, -j * 0.731, sea)
      if (k === 2) {
        lozenge(b, 0, 0, 0.856, 1.712, 2.081, honey, metal, 0.092)
        lozenge(b, 0, 0, 0.952, 1.283, 1.454, jade, tile, 0.104)
        lozenge(b, 0, 0, 1.093, 0.834, 0.944, ice, light, 0.291)
      }
      if (k === 3) keyIcon(b, 0, 0, 0.912, 1.644)
      if (k === 4) sunDisc(b, 0, 0, 1.023, 1.724)
      for (const e of sides) {
        lozenge(b, e * 3.203, 0, 0.721, 0.366, 0.671, gold, metal, 0.086)
        lozenge(b, e * 3.203, 0, 0.836, 0.266, 0.421, c, light, 0.114)
        b.lamp(e * 2.784, 0.245, 2.344, 5.419, c, 4.28)
      }
    })
    for (const j of [0, 1, 2]) {
      const x = s * (5.57 + j * 1.832)
      b.box(x, y, d - 0.243, 1.413, 6.412, 0.256, j === 1 ? teal : deep, tile, 0.055)
      for (let r = 0; r < 3; r++) {
        lozenge(b, x, y - 1.954 + r * 1.951, d, 0.375, 0.831, gold, metal, 0.082)
        lozenge(b, x, y - 1.954 + r * 1.951, d + 0.107, 0.117, 0.597, c, light, 0.093)
      }
    }
  }
}
b.group('rim')
for (const s of sides) {
  b.box(0, -0.363, z + s * 6.629, 48, 0.722, 1.313, teal, tile, 0.083)
  b.box(0, -0.143, z + s * 6.49, 48, 0.203, 1.361, gold, metal, 0.042)
  b.box(0, -0.354, z + s * 5.929, 48, 0.078, 0.177, ice, light)
}
bake(b)
