import { pi, turn, sides, metal, tile, glass, light, tint } from './workshop.mjs'
import {
  sea,
  jade,
  teal,
  blue,
  gold,
  honey,
  bronze,
  brass,
  ice,
  red,
  lozenge,
  plume,
  jewel,
  belt,
  brazier,
} from './jeweler.mjs'
import { wall, rosette, floor } from './path.mjs'
import { black, lapis, indigo, cerulean, opal, citrine, V, mosaic, lantern, shellPillar, ceiling } from './tide.mjs'
import { hall } from '../../sim/lock-layout.mjs'
import { cradleZ } from '../../sim/return-lift.mjs'
const { cos, sin } = Math
const ruby = 0xbc1931,
  flame = 0xff6045
const z = -166.08 - hall.extension
function lastSeal(b) {
  // A pair of closed eyes. No red or Heart symbol until the last lock opens.
  b.group('irises', { movable: true })
  b.box(0, 0, 0, 32, 15, 0.763, black, tile, 0.063)
  for (let i = -8; i <= 8; i++) b.box(i * 1.878, 0, 0.42, 1.819, 14.753, 0.193, i % 2 ? indigo : teal, tile, 0.055)
  for (const s of sides) {
    for (const k of [6.863, 11.578, 13.394]) {
      b.box(s * k, 0, 0.521, 0.426, 15, 0.163, brass, metal, 0.037)
      for (let i = -5; i <= 5; i++) lozenge(b, s * k, i * 1.333, 0.646, 0.157, 0.419, tint(ice, 0.788), tile, 0.046)
    }
    for (const h of [-6.58, 6.58]) belt(b, s * 7.8, h, 0.542, 15.817, 1.331, 0.417, teal, 14, true)
    for (let i = 0; i < 6; i++)
      plume(
        b,
        s * (1.33 + 0.266 * i),
        -1.938 + i * 0.354,
        0.642 + i * 0.038,
        1.387,
        5.944 - 0.344 * i,
        -s * (1.96 - 0.236 * i),
        i % 2 ? cerulean : sea,
      )
    for (let i = 0; i < 9; i++)
      b.beam(
        [s * (1.575 + 0.571 * i), -3.31 + 0.031 * i * i, 0.592],
        [s * (0.84 + 0.71 * i), -5.775, 0.68],
        0.061,
        0.031,
        gold,
        metal,
      )
    mosaic(b, s * 3.862, -1.031, 1.032, 1.863)
    b.arc(s * 3.862, -0.46, 1.498, 1.032, 1.237, 0.167, honey, metal, 21, -pi + 0.589, -0.59, 0.047)
    for (let k = -1; k <= 1; k++) {
      const a = k * 0.491 - pi * 0.5
      b.beam(
        [s * 3.862 + cos(a) * 1.15, -0.46 + sin(a) * 1.15, 1.497],
        [s * 3.862 + cos(a) * 1.451, -0.46 + sin(a) * 1.451, 1.525],
        0.087,
        0.117,
        gold,
        metal,
      )
    }
  }
  b.relief(
    0,
    0,
    0.863,
    [
      [-1.371, 0.934],
      [1.371, 0.934],
      [0, -3.579],
    ],
    0.436,
    gold,
    metal,
    0.152,
  )
  b.relief(
    0,
    0,
    0.998,
    [
      [-1.041, 0.652],
      [1.041, 0.652],
      [0, -2.844],
    ],
    0.142,
    brass,
    metal,
    0.115,
  )
  for (const s of sides)
    for (let j = 0; j < 3; j++)
      plume(
        b,
        s * (0.28 + j * 0.267),
        0.47,
        0.957,
        0.882,
        3.162 - j * 0.33,
        -s * (0.148 + 0.34 * j),
        j % 2 ? jade : teal,
      )
  jewel(b, 0, 0.525, 1.144, 0.719, ice, 1.231)
}

function wheel(b) {
  b.group('orrery')
  b.place(0, 15, z - 1.592, 0, () => {
    b.disc(0, 0, -0.23, 6.781, 0.864, blue, tile, 48)
    b.disc(0, 0, 0.277, 5.229, 0.812, black, tile, 48)
    b.arc(0, 0, 0.33, 4.458, 4.663, 0.678, gold, metal, 48, 0, turn, 0.096)
    b.arc(0, 0, 0.317, 3.786, 3.882, 0.311, bronze, metal, 44)
    b.arc(0, 0, 0.318, 2.67, 2.736, 0.421, gold, metal, 40)
    b.arc(0, 0, 0.108, 5.031, 6.758, 0.286, indigo, tile, 52, 0, turn, 0.067)
    b.arc(0, 0, 0.179, 6.507, 6.724, 0.432, gold, metal, 52, 0, turn, 0.045)
    b.arc(0, 0, 0.218, 5.001, 5.266, 0.476, bronze, metal, 48, 0, turn, 0.039)
    for (let i = 0; i < 32; i++)
      b.place(
        0,
        0,
        0,
        0,
        () => {
          lozenge(b, 0, 5.873, 0.341, 0.327, 0.641, brass, metal, 0.199, 0.179)
          lozenge(b, 0, 5.893, 0.411, 0.193, 0.436, i % 4 ? jade : ice, i % 4 ? tile : light, 0.089, 0.239)
          b.box(0, 4.33, 0.385, 0.238, 0.264, 0.149, gold, metal, 0.041)
          if (i % 2) {
            b.box(0, 6.92, 0.061, 0.573, 0.842, 0.583, gold, metal, 0.077)
            b.box(0, 6.934, 0.342, 0.381, 0.492, 0.081, teal, tile, 0.021)
          }
          for (let j = 0; j < 3; j++) {
            const r = 1.591 + j * 0.85
            b.disc(0, r, 0.312, 0.039 + (i % 2 === j ? 0.039 : 0), 0.086, i % 2 ? gold : opal, i % 2 ? metal : light, 8)
          }
        },
        0,
        (i * turn) / 32,
      )
  })
  // Four independently rotating sun wheels at quarter points on one ring.
  b.group('escapement', { movable: true })
  b.arc(0, 0, 0, 4.824, 4.947, 0.221, honey, metal, 48, 0, turn, 0.041)
  b.arc(0, 0, 0.029, 4.571, 4.688, 0.178, brass, metal, 48, 0, turn, 0.041)
  for (let i = 0; i < 32; i++)
    b.place(
      0,
      0,
      0,
      0,
      () => {
        if (i % 4) {
          lozenge(b, 0, 4.755, 0.123, 0.125, 0.331, i % 2 ? gold : bronze, metal, 0.084, 0.178)
        } else {
          b.disc(0, 4.77, 0.121, 0.457, 0.314, teal, tile, 12)
          b.arc(0, 4.77, 0.254, 0.301, 0.426, 0.199, gold, metal, 12, 0, turn, 0.026)
          jewel(b, 0, 4.77, 0.318, 0.285, i % 8 ? red : ice)
        }
      },
      0,
      (i * turn) / 32,
    )
  b.group('dial', { movable: true })
  for (let i = 0; i < 12; i++)
    b.place(
      0,
      0,
      0,
      0,
      () => {
        b.arc(0, 0, 0, 3.367, 3.512, 0.118, brass, metal, 7, -0.172, 0.172)
        b.arc(0, 0, 0.056, 3.391, 3.432, 0.079, gold, metal, 7, -0.174, 0.174)
        lozenge(b, 0, 3.445, 0.057, 0.122, 0.216, honey, metal, 0.046, 0.073)
      },
      0,
      (i * turn) / 12,
    )
}
function heart(b) {
  // Each block has a ruby front, copper backing, translucent cut corners,
  // a mechanical gold socket and a smaller fire opal. The square silhouette
  // then resolves into the same Heart that lives in Pip.
  const pattern = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000']
  b.group('heart jewel', { movable: true })
  for (const [i, row] of pattern.entries())
    for (let j = 0; j < 8; j++) {
      if (row[j] === '0') continue
      const x = j - 3.5,
        y = 2.65 - i
      const main = i + j < 4 ? 0xff4c50 : [0xcc102b, 0xe62132, 0xed2446][(j * 3 + i) % 3]
      b.place(x, y, 0, 0, () => {
        b.box(0, 0, -0.288, 0.977, 0.978, 1.071, 0x780d33, glass, 0.083)
        b.box(0, 0, -0.215, 1.019, 1.014, 0.134, bronze, metal, 0.027)
        b.box(0, 0, 0.221, 0.976, 0.976, 0.271, ruby, glass, 0.077)
        b.box(0, 0, 0.466, 0.959, 0.963, 0.424, main, glass, 0.079)
        b.box(0, 0.376, 0.691, 0.637, 0.046, 0.041, 0xff836c, light, 0.013)
        b.box(0.399, 0.037, 0.674, 0.046, 0.634, 0.042, 0x931235, tile, 0.018)
        b.box(-0.387, 0.047, 0.674, 0.031, 0.627, 0.042, 0xff6051, light, 0.006)
        b.arc(0, 0, 0.719, 0.221, 0.306, 0.094, 0x9c0e28, metal, 12, 0, turn, 0.046)
        b.disc(0, 0, 0.749, 0.217, 0.118, flame, light, 12)
        b.disc(-0.047, 0.036, 0.815, 0.146, 0.021, 0xff965c, light, 10)
        if (!i || pattern[i - 1][j] === '0') {
          b.cyl(0, 0.519, 0, 0.274, 0.216, ruby, glass, 12)
          b.cyl(0, 0.634, 0, 0.258, 0.029, 0xff805e, metal, 12)
        }
      })
    }
}
export function sanctum(b) {
  lastSeal(b)
  floor(b, 'dais', -16, 16, -224, -205.162, V, {
    runner: 0,
    dark: true,
    color: 0x324b60,
    step: 1.432,
    samples: 19,
  })
  b.group('uplift')
  for (const s of sides) {
    b.box(0, V + 0.021, cradleZ + s * 5.317, 28.162, 0.068, 0.28, gold, metal, 0.027)
    b.box(0, V + 0.062, cradleZ + s * 5.317, 28.121, 0.016, 0.118, opal, light)
    for (let j = 0; j < 4; j++) {
      const z0 = cradleZ - 0.61 + j * 0.936
      b.beam(
        [s * (3.492 - j * 0.236), V + 0.049, z0],
        [s * (7.215 + 0.53 * j), V + 0.049, z0],
        0.071,
        0.042,
        brass,
        metal,
      )
    }
  }
  rosette(b, 0, V + 0.049, cradleZ, 3.35, 24, indigo, honey)
  b.group('reliquary')
  ceiling(b, -205.19, -224, 2)
  wall(b, 0, V, -215.006, 35, 15.271, blue, 1.765)
  b.box(0, 12.024, -218.232, 20.968, 5.084, 5.67, lapis, tile, 0.081)
  for (const s of sides) {
    b.box(s * 15.984, V + 7.493, -214.63, 0.97, 15.351, 19.113, indigo, tile, 0.126)
    shellPillar(b, s * 9.963, -214.53, 14.844, 1.655, V, blue)
    shellPillar(b, s * 14.92, -208.318, 14.751, 1.288, V, indigo)
    b.place(0, 0, -214.451, 0, () => {
      for (let i = 0; i < 7; i++) {
        const x = s * (6.214 + 0.216 * i),
          y = 13.682 + 0.861 * i
        plume(
          b,
          x,
          y,
          0.352 + i * 0.035,
          1.419,
          6.771 - i * 0.46,
          -s * (2.67 - 0.296 * i),
          [bronze, cerulean, jade, teal, sea, blue, gold][i],
          true,
        )
        lozenge(b, x - 1.153 * s, y, 0.496, 0.231, 0.453, gold, metal, 0.102)
      }
    })
    const u = s * 8.89
    lantern(b, u, 24.612, -209.317, 5.68, 1.14, citrine)
    for (const i of [0, 1]) {
      const x = s * (6.343 + i * 5.429),
        fz = -212.119 + i * 2.34
      const h = 1.187 + i * 0.772
      b.cyl(x, V + h * 0.5, fz, 1.046, h, teal, tile, 10, 0.721)
      b.cyl(x, V + h - 0.076, fz, 0.872, 0.132, gold, metal, 10)
      brazier(b, x, V + h, fz, 1.267)
    }
    for (let j = 0; j < 4; j++) {
      b.box(s * (4.362 + j * 0.571), 17.822, -214.1, 0.404, 13.013, 0.531, teal, tile, 0.097)
      b.box(s * (4.362 + j * 0.571), 17.822, -213.83, 0.097, 13.074, 0.057, brass, metal)
    }
    b.mark('shaft', s * 7.873, 23.53, -211.901, -s * 7.723, -14.41, 5.628, 3.836, 0xffc084, 0.134)
    b.lamp(s * 6.611, 15.549, -211.206, 10.772, 0xf6b25a, 9.427)
    b.lamp(s * 3.249, 17.743, -211.061, 8.877, 0xff462b, 7.549)
    b.lamp(s * 7.943, 19.24, -210, 10.651, 0x81cdff, 8.739)
  }
  b.lamp(0, 11.994, -208.666, 8.374, 0xffcc72, 4.331)
  b.lamp(0, 16.862, -210.987, 6.176, 0xff481e, 9.772)
  wheel(b)
  heart(b)
}
