// The two colors of the footpath continue up the two half arches.
// The three bell mouths only move on a *paired* arrival.
import { SetBuilder, bake, pi, sides, tile, metal, light, stone, tint } from './workshop.mjs'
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
  fan,
  seal,
  lozenge,
  belt,
  brazier,
} from './jeweler.mjs'
import { palm, plant, vine } from './botany.mjs'
import { tree, crag } from './jungle.mjs'
import { fisher, pillar } from './gate.mjs'
import { lantern } from './tide.mjs'
import { pierBoxes } from '../../sim/pier.mjs'
const b = new SetBuilder('cloister', {
  sun: [-0.549, 0.841, 0.428],
  sky: [0.488, 0.606, 0.713],
  key: [1.171, 1.089, 0.712],
  bounce: [0.35, 0.566, 0.489],
})
function deck() {
  const p = b.plane(-3.87, 0, -23.1, 7.74, 26.2, 32)
  b.group('Walkways', { floor: p >> 4 })
  for (const { x, w } of pierBoxes(0).filter(v => v.type === 'walkway')) {
    for (let i = 0; i < 32; i++) {
      const z = 2.4 - i * 0.8
      const c = x < 0 ? 0xf2d69b : 0x8ac4b7
      const off = i % 2 ? 1 : -1
      for (const s of sides)
        b.box(
          x + s * w * 0.25 + off * 0.231,
          -0.081,
          z,
          w * 0.5 - s * off * 0.462 - 0.001,
          0.162,
          0.799,
          tint(c, 0.879 + 0.14 * b.random()),
          p + stone,
          0.014,
        )
    }
    for (const s of sides) {
      const a = x + s * (w * 0.5 - 0.15)
      b.box(a, 0.003, -10, 0.177, 0.01, 25.56, teal, p + tile)
      b.box(a, 0.007, -10, 0.071, 0.01, 25.56, gold, p + metal)
      for (let k = 0; k < 32; k++) {
        b.box(a, 0.009, 2.4 - k * 0.8, 0.142, 0.01, 0.142, x < 0 ? bronze : sea, p + metal, 0, 0, 0)
      }
    }
  }
  b.group('Footings')
  for (const s of sides) {
    b.box(s * 3.37, -0.691, -10, 0.51, 0.306, 25.76, teal, tile, 0.061)
    for (let i = 0; i <= 5; i++) {
      const z = 2.4 - 4.96 * i
      b.box(s * 3.19, -1.669, z, 1.128, 3.183, 1.424, blue, stone, 0.058)
      b.box(s * 3.19, -1.684, z, 1.419, 0.31, 1.628, brass, metal, 0.051)
    }
  }
}
function instruments() {
  b.group('Belfry')
  for (const s of sides) {
    pillar(b, s * 4.711, -2.78, -23.622, 11.794, 1.039, s === 1 ? jade : 0xa85433)
    b.box(s * 2.824, 3.482, -22.712, 0.742, 10.907, 0.92, s < 0 ? 0x973834 : teal, tile, 0.114, 0.746)
    for (const y of [0.367, 5.16, 6.85]) {
      b.box(s * 2.824, y, -22.712, 0.876, 0.472, 1.074, blue, tile, 0.076)
      b.box(s * 2.824, y + 0.112, -22.712, 0.928, 0.116, 1.112, gold, metal, 0.032)
    }
    lantern(b, s * 4.692, 8.538, -22.44, 3.53, 0.447)
    const offset = s === -1 ? 0 : pi * 0.5
    b.arc(0, 5.177, -21.98, 2.402, 3.143, 1.147, s < 0 ? 0xa4482c : jade, tile, 20, offset, offset + pi * 0.5, 0.069)
    b.arc(0, 5.177, -21.83, 2.366, 2.532, 1.278, gold, metal, 20, offset, offset + pi * 0.5, 0.039)
    for (let i = 0; i < 8; i++) {
      const t = offset + ((i + 0.5) * pi) / 16
      b.place(
        0,
        5.177,
        -21.93,
        0,
        () => {
          lozenge(b, 2.823, 0, 0.054, 0.208, 0.213, pearl, metal)
        },
        0,
        t,
      )
    }
  }
  for (let j = 0; j < 5; j++) {
    b.box(
      0,
      9.261 + 0.35 * j,
      -23.53,
      12.92 - j * 1.21,
      0.48,
      4.97 - j * 0.837,
      j === 0 ? blue : j % 2 ? jade : teal,
      tile,
      0.068,
      0.75,
    )
    b.box(0, 9.367 + 0.35 * j, -23.53, 13.014 - j * 1.21, 0.083, 5 - j * 0.837, gold, metal, 0.024)
  }
  b.box(0, 8.845, -23.281, 10.901, 0.69, 2.839, shell, stone, 0.061)
  belt(b, 0, 8.79, -21.899, 9.18, 0.582, 0.31, jade, 13)
  seal(b, 0, 8.931, -20.736, 1.157, blue)
  fan(b, 0, 9.35, -21.1, 1.706)
  lozenge(b, 0, 8.911, -20.192, 0.261, 0.54, ice, light)
  for (const s of sides) {
    for (const x of [2.061, 4.164, 5.42]) vine(b, s * x, 9.482, -20.94, 1.663 + b.random() * 1.718, 0.13, x === 4.164)
    b.mark('flag', s * 6.441, 9.296, -21.786, 1.543, 5.117, s < 0 ? 0xeb692e : 0x1db49c)
    b.box(s * 6.441, 9.32, -21.786, 2.11, 0.097, 0.081, gold, metal)
    b.box(s * 1.264, 5.219, -22.731, 2.848, 0.249, 0.491, brass, metal, 0.048)
  }
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 1.04,
      top = j === 1 ? 4.23 : 3.35
    b.cyl(x, (top + 4.81) * 0.5, -22.083, 0.059, 4.81 - top, brass, metal, 10)
    b.cyl(x, 4.789, -22.374, 0.147, 0.19, gold, metal, 8)
    b.box(x, 4.98, -22.388, 0.098, 0.246, 0.634, bronze, metal, 0.021)
    b.box(x, 0.937, -21.752, 0.787, 0.128, 0.17, gold, metal, 0.027)
    for (const s of sides) {
      b.box(x + s * 0.273, 0.97 + (top - 1) * 0.5, -21.746, 0.058, top - 1, 0.085, brass, metal, 0.014)
      lozenge(b, x + s * 0.253, 0.77, -21.656, 0.081, 0.161, pearl, metal)
    }
  }
}
function clappers() {
  b.group('Resonator', { movable: true })
  b.lathe(
    0,
    0,
    0,
    [
      [-1.32, 0.135, bronze, metal],
      [-1.259, 0.189, gold, metal],
      [-1.144, 0.127, blue, tile],
      [-1.056, 0.052, bronze, metal],
      [-0.769, 0.055],
    ],
    12,
  )
  b.lathe(
    0,
    0,
    0,
    [
      [-1.031, 0.476, gold, metal],
      [-0.972, 0.488, bronze, metal],
      [-0.901, 0.449, honey, metal],
      [-0.845, 0.435, bronze, metal],
      [-0.75, 0.334, gold, metal],
      [-0.414, 0.287, teal, tile],
      [-0.337, 0.284, brass, metal],
      [-0.229, 0.231, honey, metal],
      [-0.177, 0.119, blue, tile],
      [-0.081, 0.078, bronze, metal],
      [0, 0.168],
    ],
    16,
  )
  for (let i = 0; i < 8; i++) {
    b.place(0, 0, 0, i * pi * 0.25, () =>
      lozenge(b, 0, -0.567, 0.318, 0.068, 0.119, i % 2 ? blue : 0xfbf4bb, i % 2 ? tile : light),
    )
  }
}
function lagoon() {
  for (const s of sides) {
    b.group('Lagoon ' + s)
    for (let j = 0; j < 4; j++) {
      const z = -3.311 - j * 6.214
      b.place(7.126 * s, -0.142, z, -s * pi * 0.5, () => {
        b.box(0, -1.731, -1.089, 6.24, 3.115, 3.646, sand, stone, 0.053)
        b.box(0, -0.269, -1.089, 6.36, 0.254, 3.936, gold, metal, 0.062)
        b.box(0, 0.072, -1.089, 6.248, 0.511, 3.75, teal, tile, 0.072)
        if (j % 2 === 1) {
          fisher(
            b,
            0,
            0.336,
            -1.27,
            1.327,
            s === 1 ? 0.823 : -0.823,
            s > 0 ? [blue, teal, sea] : [0x903f2e, coral, brass],
          )
        } else {
          brazier(b, 0, 0.326, -0.834, 1.23)
          for (const k of sides) palm(b, k * 1.695, 0.316, -2.121, 4.887 + b.random() * 1.68, 2.039)
        }
        for (const k of sides) plant(b, k * 2.113, 0.326, -0.075, 1.046, k === 1)
        pillar(b, -3.112, -2.548, -2.084, 11.016, 0.884, s > 0 ? jade : 0xa64923, false)
        b.box(0, 8.312, -2.152, 6.31, 0.762, 2.586, teal, tile, 0.07)
        b.box(0, 8.873, -2.071, 6.3, 0.463, 2.884, shell, stone, 0.052)
        b.box(0, 8.683, -2.021, 6.35, 0.167, 2.937, brass, metal, 0.029)
        b.arc(0, 5.227, -1.412, 2.422, 2.921, 1.389, jade, tile, 19, 0, pi, 0.068)
        b.arc(0, 5.227, -1.336, 2.408, 2.532, 0.099, gold, metal, 19, 0, pi, 0.024)
        for (const k of sides)
          vine(b, k * (0.947 + b.random()), 8.876, -0.311, 2.211 + b.random() * 2.177, 0.198, k === 1)
      })
    }
    for (let k = 0; k < 11; k++) {
      const z = -40 + 5.7 * k,
        x = (19 + 5 * b.random()) * s,
        h = 5.261 + b.random() * 8.816
      crag(b, x, -3.7, z, 9, h + 3, 6.177)
      if (k % 4 === 0) b.mark('cascade', x - s * 4.44, h - 0.542, z, 2.086, -2.2, s * pi * 0.5)
      else tree(b, x, h - 0.643, z, 4.056 + b.random() * 5.211, k % 3)
    }
  }
  b.group('Inlet')
  for (let j = -5; j <= 5; j++) {
    const x = j * 6.86,
      z = -44.89 + b.random() * 5.24,
      y = 1.8 + b.random() * 5
    crag(b, x, -3.5, z, 7.21, y + 3.6, 7.38)
    if (j % 4) tree(b, x, y, z, 5.53, j % 3 === 0 ? 4 : 2)
  }
}
deck()
instruments()
lagoon()
clappers()
bake(b)
