// Engraved fitting turntable. Face -Z marks the front of every design.
import { SetBuilder, bake, pi, turn, slate, tile, metal, light } from './workshop.mjs'
import { gold, honey, bronze, teal, jade, deep, lozenge } from './jeweler.mjs'
const b = new SetBuilder('dais', {
  sun: [0.54, 0.81, -0.53],
  sky: [0.7, 0.85, 1],
  key: [0.95, 0.894, 0.712],
  bounce: [0.47, 0.582, 0.57],
  fill: [0.066, 0.082, 0.11],
})
b.group('Spindle')
const mint = 0x73f6d3,
  rim = 0x153849,
  old = 0xab7639
const disk = (y, r, r2, h, c, m = tile) => b.cyl(0, y, 0, r, h, c, m, 72, r2)
disk(-0.436, 1.345, 1.365, 0.237, deep)
disk(-0.353, 1.714, 1.974, 0.117, bronze, metal)
disk(-0.299, 1.974, 1.989, 0.068, jade)
disk(-0.253, 1.965, 2.013, 0.044, gold, metal)
disk(-0.174, 2.037, 2.031, 0.125, deep)
disk(-0.11, 2.099, 2.071, 0.076, old, metal)
disk(-0.063, 2.078, 2.096, 0.032, honey, metal)
disk(-0.039, 2.09, 2.042, 0.041, gold, metal)
disk(-0.045, 2.013, 1.971, 0.074, teal, tile)
for (let i = 0; i < 32; i++) {
  const a = (i * turn) / 32
  b.place(0, 0, 0, a, () => {
    const four = i % 4 === 0
    b.box(0, -0.164, 2.038, 0.346, 0.117, 0.052, four ? teal : rim, tile, 0.019)
    b.box(0, -0.169, 2.074, four ? 0.288 : 0.161, 0.039, 0.022, four ? mint : old, four ? light : metal, 0.009)
    b.box(0, -0.004, 1.908, 0.024, 0.012, i % 2 ? 0.079 : 0.119, i % 2 ? bronze : honey, metal, 0.005)
  })
}
b.place(
  0,
  -0.005,
  0,
  pi,
  () => {
    for (const [r, t, c] of [
      [1.992, 0.018, gold],
      [1.821, 0.014, old],
      [1.749, 0.006, gold],
      [1.291, 0.013, 0x357074],
      [0.875, 0.012, 0x62baa2],
      [0.751, 0.042, bronze],
      [0.69, 0.014, honey],
    ]) {
      b.arc(0, 0, 0.001, r - t, r, 0.008, c, metal, 72, 0, turn, 0.002)
    }
    for (let j = 0; j < 8; j++) {
      b.place(
        0,
        0,
        0,
        0,
        () => {
          const point = j % 2 ? 1.188 : 1.645
          const blade = (e, i, col) =>
            b.relief(
              0,
              0,
              0.003,
              [
                [0, 0.875],
                [e * 0.092, 1.055],
                [0, point],
              ],
              0.008,
              col,
              tile,
            )
          blade(1, j, j ? 0x36847c : honey)
          blade(-1, j, j ? 0x245c62 : gold)
          if (!j) {
            b.relief(
              0,
              0,
              0.015,
              [
                [0, 1.979],
                [-0.241, 1.595],
                [0.241, 1.595],
              ],
              0.029,
              honey,
              metal,
              0.009,
            )
            b.relief(
              0,
              0,
              0.025,
              [
                [0, 1.914],
                [-0.156, 1.643],
                [0.156, 1.643],
              ],
              0.019,
              teal,
              tile,
            )
            lozenge(b, 0, 1.741, 0.039, 0.064, 0.106, mint, light, 0.011)
          } else lozenge(b, 0, 1.652, 0.016, 0.063, 0.092, j % 2 ? old : honey, metal, 0.02, 0.012)
        },
        0,
        (j * turn) / 8,
      )
    }
  },
  -pi / 2,
)
disk(0.006, 0.598, 0.585, 0.024, deep, slate)
disk(0.019, 0.547, 0.526, 0.022, 0x347676)
bake(b)
