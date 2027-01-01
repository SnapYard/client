// A sheltered exercise court at the foot of the hill. The four sides are
// separate batches: the trainer's camera can stand outside the rail.
import { SetBuilder, bake, pi, sides, tile, metal, light, leaf, stone, wood, tint } from './workshop.mjs'
import {
  sand,
  gold,
  blue,
  teal,
  jade,
  sea,
  honey,
  brass,
  bronze,
  shell,
  pearl,
  coral,
  ice,
  plume,
  fan,
  seal,
  lozenge,
} from './jeweler.mjs'
import { palm, plant, vine } from './botany.mjs'
import { tree, bunch, crag } from './jungle.mjs'
import { fisher } from './gate.mjs'
import { rosette } from './path.mjs'
import { lantern } from './tide.mjs'
const { abs } = Math
const b = new SetBuilder('orchard', {
  sun: [-0.578, 0.809, 0.523],
  sky: [0.494, 0.556, 0.79],
  key: [1.367, 1.29, 0.833],
  bounce: [0.424, 0.673, 0.307],
})
function lawn() {
  const p = b.plane(-12.5, 0, -12.5, 25, 25, 25)
  b.group('Exercise floor', { floor: p >> 4 })
  b.box(0, -0.512, 0, 25, 1, 25, 0x34553c, p + stone)
  for (let x = -12; x <= 12; x++)
    for (let z = -12; z <= 12; z++) {
      const path = abs(x) <= 1 || abs(z) < 1 || abs(x) > 10 || abs(z) > 10
      const c = path ? (z === 0 ? 0x577c75 : 0xd5bb85) : 0x8eb555
      b.box(
        x,
        -0.098,
        z,
        0.998,
        0.196,
        0.998,
        tint(c, 0.885 + 0.137 * b.random() + 0.065 * ((x + z + 24) % 2)),
        path ? p + stone : p + leaf,
        0.009,
        0,
        4,
      )
      if (!path) {
        const u = b.random()
        if (u < 0.32) {
          const m = x + 0.73 * b.random() - 0.365,
            n = z + 0.73 * b.random() - 0.365
          for (const s of sides)
            b.place(
              m,
              0.013,
              n,
              u * 14,
              () => {
                b.box(s * 0.052, 0.023, 0, 0.049, 0.111, 0.073, 0xb9d45e, leaf, 0)
              },
              0,
              -s * 0.309,
            )
        }
      }
    }
  for (const s of sides) {
    b.box(1.482 * s, 0.006, 0, 0.117, 0.013, 22.184, teal, metal)
    b.box(1.438 * s, 0.013, 0, 0.028, 0.015, 22.184, gold, p + metal)
    b.box(0, 0.017, s * 0.361, 10.435, 0.039, 0.109, blue, p + tile)
    b.box(0, 0.041, s * 0.361, 10.435, 0.013, 0.053, gold, p + metal)
    for (let i = -9; i <= 9; i++) {
      const x = i * 0.544
      b.box(x, 0.019, s * 0.483, 0.239, 0.037, 0.149, bronze, p + metal)
      b.box(x, 0.019, s * 0.837, 0.34, 0.024, 0.061, shell, p + tile)
    }
  }
  for (const s of sides)
    for (let k = 0; k < 2; k++) {
      b.box(5.54 * s, 0.046, k - 0.5, 0.153, 0.127, 0.93, teal, tile, 0.019)
      b.box(5.54 * s, 0.105, k - 0.5, 0.171, 0.039, 0.323, honey, metal, 0.011)
    }
  for (const s of sides) rosette(b, s * 6.3, 0.002, -6.85, 1.735, 12, s === 1 ? teal : 0xa0642d, gold, p)
  rosette(b, 0, 0.004, 7.009, 1.927, 16, jade, gold, p)
}
function gallery() {
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const x = s * (2.877 + j * 4.86)
      b.box(x, 2.61, -1.48, 1.31, 5.26, 2.05, shell, stone, 0.087, 0.873)
      b.box(x, 2.69, -0.421, 0.865, 4.87, 0.244, jade, tile, 0.055)
      for (let k = -1; k <= 1; k++)
        lozenge(b, x, 2.692 + 1.225 * k, -0.243, 0.225, 0.416, k ? gold : ice, k ? metal : light)
      for (const y of [0.37, 4.863]) {
        b.box(x, y, -1.423, 1.645, 0.664, 2.54, teal, tile, 0.081)
        b.box(x, y + 0.186, -1.417, 1.728, 0.167, 2.635, brass, metal, 0.033)
      }
      if (j === 0) continue
      b.box(x - 2.42 * s, 2.76, -2.164, 3.85, 5.18, 0.33, 0x1d5153, tile, 0.042, 1)
      for (let k = -3; k <= 3; k++) b.box(x - 2.42 * s + k * 0.432, 2.521, -1.954, 0.146, 5.1, 0.157, brass, metal)
      b.mark('flag', x - 2.421 * s, 4.947, -0.412, 1.743, 3.1, j === 1 ? coral : 0xf5ac1e)
      b.box(x - 2.41 * s, 4.931, -0.436, 2.54, 0.088, 0.087, bronze, metal)
      lantern(b, x - 2.41 * s, 4.781, 0.17, 1.665, 0.281)
    }
  }
  b.box(0, 5.181, -1.346, 28.44, 0.411, 2.926, teal, tile, 0.071)
  b.box(0, 5.42, -1.321, 29.47, 0.132, 3.287, honey, metal, 0.041)
  for (let i = 0; i < 4; i++) {
    b.box(
      0,
      5.681 + i * 0.355,
      -1.294,
      30.542 - i * 0.872,
      0.443,
      4.478 - i * 0.781,
      i === 0 ? blue : jade,
      tile,
      0.107,
      0.33,
    )
  }
  for (let i = -14; i <= 14; i++) b.box(i, 5.622, -1.237, 0.149, 0.488, 4.64, teal, tile, 0.05)
  seal(b, 0, 5.097, 1.276, 1.976, sea)
  fan(b, 0, 5.615, 1.12, 2.735, 9, 1.471)
  for (const s of sides) plume(b, s * 0.117, 4.54, 1.769, 0.681, 1.274, -s * 0.62, sea)
  lozenge(b, 0, 5.13, 1.897, 0.259, 0.542, honey, metal)
  for (const i of [-12, -10, -8, 7, 8.46, 9.75, 13])
    vine(b, i, 5.774, 1.04, 1.72 + b.random() * 2.72, 0.241, b.random() > 0.496)
}
function rim(i) {
  b.group('Rail ' + i)
  b.place(0, 0, 0, pi * i * 0.5, () => {
    b.box(0, 0.238, 12.25, 24.91, 0.456, 0.606, blue, tile, 0.042)
    for (const y of [0.535, 1.127]) {
      b.box(0, y, 12.206, 24.55, 0.122, 0.366, y === 0.535 ? brass : jade, tile, 0.038)
      b.box(0, y + 0.107, 12.181, 24.679, 0.076, 0.386, honey, metal, 0.016)
    }
    for (let k = -12; k <= 12; k++) {
      const x = k
      b.box(x, 0.868, 12.191, 0.177, 0.66, 0.19, teal, metal, 0.028)
      if (k % 3 === 0) {
        b.box(x, 0.73, 12.178, 0.489, 1.44, 0.491, teal, tile, 0.039)
        b.box(x, 1.401, 12.178, 0.628, 0.166, 0.633, gold, metal, 0.034)
        b.cyl(x, 1.572, 12.178, 0.243, 0.178, shell, stone, 8, 0.135)
      }
    }
    b.box(0, -0.8, 14.68, 28, 1.731, 5.82, 0x759555, leaf, 0.032, 0.73)
    if (i === 2) b.place(0, 0, 16.072, pi, () => gallery())
    else
      for (const s of sides) {
        if (i === 0 || s === -1) palm(b, 10.962 * s, 0, 15.067, 6.472, 3.08)
        tree(b, 5.659 * s, -0.04, 16.217, 6.812, i === 1 ? 1 : 2)
        for (let j = 0; j < 6; j++) {
          bunch(b, (j + 0.65) * s * 2.03, 0.578, 13.458, 1.117 + 1.117 * b.random())
          plant(b, (j + 0.37) * s * 2.056, 0.919, 13.472, 1.138, j % 2 === 1, false, 9)
        }
      }
    if (i === 2) {
      for (const s of sides) {
        b.box(6.32 * s, 0.331, 14.215, 2.683, 0.726, 2.121, sand, stone, 0.074)
        fisher(
          b,
          6.32 * s,
          0.698,
          14.212,
          1.066,
          pi + 0.309 * s,
          s < 0 ? [0x933127, 0xd25a38, 0xc68131] : [blue, jade, teal],
        )
      }
    } else {
      b.place(0, 0, 12.822, 0, () => {
        for (const s of sides) {
          b.cyl(s * 10, 2.524, 0, 0.112, 5.134, teal, tile, 8)
          b.cyl(s * 10, 5.168, 0, 0.233, 0.474, gold, metal, 8, 0.012)
        }
        const P = x => [x, 3.852 + 0.01163 * x * x, 0]
        for (let k = -10; k < 10; k++) {
          b.beam(P(k), P(k + 1), 0.051, 0.051, 0x4d3930, wood)
          const x = k + 0.48
          b.place(
            x,
            P(x)[1],
            0,
            0,
            () => {
              b.relief(
                0,
                0,
                0,
                [
                  [-0.357, 0],
                  [0.357, 0],
                  [0.329, -0.397],
                  [0, -0.873],
                  [-0.327, -0.417],
                ],
                0.056,
                [gold, coral, teal, sea][(k + 12) % 4],
                tile,
              )
              lozenge(b, 0, -0.311, -0.057, 0.128, 0.207, pearl, metal, 0.028)
            },
            0,
            0.0226 * x,
          )
        }
      })
    }
    for (let j = -2; j <= 2; j++) {
      const h = 6.71 + b.random() * 11
      if (i === 1 && j === 0) continue
      crag(b, 8.544 * j, -3.21, 23.434, 8.64, h, 6.827)
      if (j % 2 === 1) palm(b, j * 8.534, h - 3.12, 21.773, 5.63, 2.48)
      else tree(b, j * 8.534, h - 3.215, 22.866, 7.89, j === 1 ? 4 : i)
    }
  })
}
lawn()
for (let k = 0; k < 4; k++) rim(k)
bake(b)
