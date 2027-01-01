import { pi, sides, stone, metal, tile, glass, light, tint } from './workshop.mjs'
import {
  shell,
  bone,
  mint,
  sea,
  jade,
  teal,
  blue,
  deep,
  night,
  gold,
  honey,
  bronze,
  brass,
  pearl,
  ice,
  coral,
  lozenge,
  plume,
  belt,
  brazier,
} from './jeweler.mjs'
import { plant, fronds } from './botany.mjs'
import { floor } from './path.mjs'
import { stairs, startStep, tread } from '../../sim/grounds.mjs'
import { landmarks as L } from '../../sim/trials.mjs'

// Concave terraced ears and a segmented, curled trunk. The core emblem sits
// on the forehead of the hauler and on the destination between the stairs.
export function mammoth(b, x, y, z, s = 1, a = 0) {
  b.place(
    x,
    y,
    z,
    a,
    () => {
      b.box(0, 0.1, 0, 2.87, 0.2, 1.926, teal, tile, 0.065)
      b.box(0, 0.25, 0, 2.62, 0.154, 1.744, gold, metal, 0.032)
      for (const sign of sides) {
        for (const side of sides) {
          b.box(sign * 0.771, 0.876, 0.54 * side, 0.775, 1.268, 0.696, teal, tile, 0.095)
          b.box(sign * 0.771, 0.47, 0.54 * side, 0.821, 0.272, 0.731, jade, tile, 0.047)
          b.box(sign * 0.771, 0.619, 0.54 * side, 0.829, 0.071, 0.755, gold, metal, 0.019)
          if (side === 1)
            for (let j = 0; j < 3; j++)
              b.box(sign * 0.771 + (j - 1) * 0.217, 0.403, 0.919, 0.173, 0.153, 0.117, honey, metal, 0.041)
        }
      }
      b.box(0, 1.66, -0.123, 2.503, 1.521, 1.747, blue, tile, 0.21)
      b.box(0, 1.587, 0.69, 2.149, 0.454, 0.331, brass, metal, 0.21)
      b.box(0, 2.769, 0.429, 2.127, 1.773, 1.58, teal, tile, 0.304)
      for (const sign of sides) {
        b.place(0.811 * sign, 2.891, 0.29, 0.34 * sign, () => {
          const outline = [
            [0, 0.6],
            [0.92, 1.017],
            [1.23, 0.746],
            [1.236, 0.132],
            [1.039, -0.755],
            [0.39, -1.139],
            [0, -0.513],
          ]
          for (const [r, col, d] of [
            [1.04, gold, 0.104],
            [0.94, 0x194067, 0.172],
            [0.78, sea, 0.218],
          ]) {
            b.relief(
              sign * 0.57 * (1 - r),
              0,
              d,
              outline.map(([x, y]) => [x * sign * r, y * r]),
              0.282,
              col,
              col === gold ? metal : tile,
              0.079,
            )
          }
          for (let j = 0; j < 4; j++)
            plume(b, 0.327 * sign, 0.027, 0.327, 0.157, 0.737, sign * (-0.38 - 0.764 * j), j === 3 ? mint : teal, true)
        })
        b.place(0.735 * sign, 2.96, 1.12, 0.369 * sign, () => {
          b.disc(0, 0, 0.098, 0.287, 0.323, deep, tile)
          b.arc(0, 0, 0.124, 0.162, 0.273, 0.157, gold, metal, 16)
          b.disc(0, 0, 0.139, 0.178, 0.232, ice, light)
          b.disc(-0.034 * sign, -0.039, 0.15, 0.109, 0.126, night, glass)
          b.disc(-0.068 * sign, 0.018, 0.163, 0.043, 0.05, bone, light, 8)
          b.box(0, 0.251, 0.103, 0.727, 0.135, 0.201, brass, metal, 0.039)
        })
        const path = [
          [0.559, 2.361, 1.064],
          [0.674, 1.971, 1.481],
          [0.903, 1.881, 1.754],
          [1.151, 2.02, 1.947],
          [1.239, 2.57, 1.973],
        ]
        for (let j = 0; j < path.length - 1; j++) {
          const [x, h, d] = path[j],
            [u, v, w] = path[j + 1],
            width = 0.33 - j * 0.071
          b.beam([x * sign, h, d], [u * sign, v, w], width, width, j === 0 ? gold : bone, j === 0 ? metal : stone, 0.04)
        }
      }
      // Heavy leather and copper bands wind around the snout.
      const blocks = [
        [2.775, 1.219],
        [2.369, 1.501],
        [1.953, 1.611],
        [1.546, 1.689],
        [1.191, 1.833],
        [1.028, 2.131],
        [1.188, 2.405],
        [1.573, 2.506],
      ]
      for (const [j, [h, d]] of blocks.entries()) {
        const w = 0.848 - j * 0.057
        b.box(0, h, d, w, 0.481, 0.491, j % 2 ? teal : jade, tile, 0.079)
        b.box(0, h + 0.09, d, w + 0.013, 0.067, 0.528, j === 7 ? gold : bronze, metal, 0.021)
      }
      b.box(0, 1.788, 2.506, 0.466, 0.181, 0.496, gold, metal, 0.054)
      b.box(0, 3.545, 0.472, 2.371, 0.303, 1.548, blue, tile, 0.077)
      b.box(0, 3.685, 0.472, 2.277, 0.114, 1.647, honey, metal, 0.025)
      b.relief(
        0,
        3.395,
        1.355,
        [
          [-0.752, 0.321],
          [0.752, 0.321],
          [0, -0.61],
        ],
        0.353,
        gold,
        metal,
        0.112,
      )
      lozenge(b, 0, 3.341, 1.469, 0.281, 0.386, coral, glass, 0.081, 0.24)
      for (let j = -2; j <= 2; j++)
        plume(b, j * 0.351, 3.725, 0.49, 0.454, 1.019 - 0.205 * Math.abs(j), -j * 0.125, j === 0 ? coral : sea, true)
    },
    0,
    0,
    s,
  )
}
export function pad(b, x, y, z, r, C = gold, icon = false) {
  b.cyl(x, y + 0.013, z, r, 0.029, teal, tile, 40)
  b.place(
    x,
    y + 0.025,
    z,
    0,
    () => {
      b.arc(0, 0, 0.013, 0.841 * r, 0.954 * r, 0.034, C, metal, 40)
      b.arc(0, 0, 0.019, 0.721 * r, 0.782 * r, 0.037, pearl, light, 36)
      b.disc(0, 0, 0.015, r * 0.699, 0.019, deep, tile, 36)
      for (let j = 0; j < 8; j++)
        b.place(
          0,
          0,
          0,
          0,
          () => {
            lozenge(b, 0, 0.893 * r, 0.022, 0.062 * r, 0.099 * r, j % 2 ? bone : teal, tile, 0.015)
          },
          0,
          (j * pi) / 4,
        )
      if (icon)
        for (const s of sides) {
          const half = [
            [0, 0.412 * r, 0.023],
            [0.386 * r * s, 0.188 * r, 0.023],
            [0, -0.032 * r, 0.023],
          ]
          b.face(s > 0 ? half.reverse() : half, pearl, light, [0, 0, 1])
          b.relief(
            0,
            0,
            0.027,
            [
              [0, -0.107 * r],
              [s * 0.371 * r, 0.127 * r],
              [s * 0.371 * r, -0.233 * r],
              [0, -0.437 * r],
            ],
            0.009,
            s === 1 ? gold : brass,
            metal,
          )
        }
    },
    -pi / 2,
  )
}
export function climb(b) {
  let y = 0
  b.group('climb')
  for (let j = 0; j < stairs.length; j++) {
    const h = stairs[j],
      z = startStep - j * tread
    y += h
    const step = (x, w, Y, Z, d, C, ink) => {
      b.box(x, (Y - 1) / 2, Z - d * 0.5, w, Y + 1, d, C, stone, 0.031, 0.91)
      b.box(x, Y - 0.037, Z, w - 0.031, 0.062, 0.03, ink, metal)
      b.box(x, Y - 0.099, Z, w - 0.034, 0.063, 0.018, teal, tile)
    }
    step(0, 16.48, y, z, tread, tint(shell, 1 - (j % 2) * 0.057), honey)
    b.box(0, y - 0.164, z + 0.01, 5.923, h - 0.114, 0.029, teal, tile)
    b.box(0, y + 0.006, z - tread * 0.5, 5.93, 0.018, tread - 0.044, j % 2 ? 0x236466 : 0x194d53, tile, 0, 0.75)
    for (const s of sides) {
      b.box(s * 2.937, y + 0.021, z - tread * 0.5, 0.087, 0.018, tread - 0.015, gold, metal)
      b.box(s * 2.69, y + 0.021, z - tread * 0.5, 0.033, 0.015, tread - 0.015, gold, metal)
      b.box(s * 2.949, y - 0.194, z + 0.03, 0.081, h - 0.113, 0.04, gold, metal)
      for (const k of [0, 1, 2, 3, 4]) {
        const x = (0.275 + 0.525 * k) * s
        lozenge(b, x, y - h * 0.59, z + 0.043, 0.114, h * 0.189, k % 2 ? sea : gold, metal, 0.04)
      }
      for (const k of [0, 1]) {
        const Z = z - tread * k * 0.5,
          Y = k ? y : y - h * 0.5
        step(s * 10, 3.48, Y, Z, tread * 0.5, 0x74c5ae, teal)
        for (const d of sides)
          b.box(s * 10 + d * 1.532, Y + 0.014, Z - tread * 0.244, 0.111, 0.026, tread * 0.417, deep, tile)
        if (!k && j % 2 === 0)
          for (const d of sides) {
            b.beam([s * 10 + d * 0.38, Y + 0.02, Z - 0.096], [s * 10, Y + 0.02, Z - 0.423], 0.085, 0.094, ice, light)
          }
      }
      step(s * 13.875, 4.22, y, z, tread, bone, gold)
      // Discrete stepped shadows catch the vertical edges.
      for (const f of [7.914, 12.038]) {
        b.box(f * s, y + 0.005, z - tread * 0.5, 0.414, 0.032, tread - 0.013, teal, tile)
        b.box(f * s, y + 0.021, z - tread * 0.5, 0.121, 0.022, tread - 0.021, gold, metal)
      }
    }
  }
  floor(b, 'Landing', -16, 16, -50.22, startStep - stairs.length * tread, 4.8, { runner: 3.64, step: 1.613 })
  pad(b, L.press.x, 4.81, L.press.z, 2.07, gold, true)
  b.lamp(L.press.x, 6.062, L.press.z, 5.114, 0xffb735, 2.24)
  for (const s of sides) {
    b.box(16.606 * s, 1.893, -37, 1.536, 5.822, 24.02, jade, tile, 0.097)
    b.box(15.806 * s, 3.876, -37, 0.218, 0.343, 24.02, bronze, metal, 0.038)
    for (const [j, v] of [
      [0, 0],
      [1, 4],
      [2, 8],
      [3, 12],
    ]) {
      const z = -25 - v * tread
      const h = stairs.slice(0, Math.min(12, v + 1)).reduce((a, x) => a + x, 0)
      const x = 13.68 * s
      b.box(x, h + 0.385, z, 2.786, 0.895, 2.158, teal, tile, 0.105)
      belt(b, x, h + 0.942, z, 2.967, 0.429, 2.256, jade, 6)
      b.box(x, h + 1.221, z, 3.06, 0.165, 2.32, shell, stone, 0.042)
      if (j === 0 || j === 3) brazier(b, x, h + 1.29, z, 1.113)
      else {
        plant(b, x, h + 1.256, z, 1.227, true)
        plant(b, x + 0.7 * s, h + 1.224, z + 0.672, 0.987)
      }
      plant(b, x + 0.919 * s, h + 0.15, z + 1.26, 1.121, j % 2 === 0)
      if (j % 2 === 0) fronds(b, x + 0.74 * s, h + 1.241, z - 0.571, 2.279, 6)
    }
    for (let j = 0; j < 6; j++) {
      const x = (4.814 + j * 0.83) * s
      for (const t of sides)
        b.beam([x, 0.026, -21.78], [x - 0.309 * s, 0.026, -21.78 + t * 0.249], 0.071, 0.078, sea, tile)
    }
  }
}
