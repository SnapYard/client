import { SetBuilder, bake, pi, turn, sides, stone, metal, tile, glass, light, tint, slate } from './workshop.mjs'
import {
  shell,
  bone,
  sand,
  sea,
  jade,
  teal,
  blue,
  gold,
  honey,
  brass,
  pearl,
  ice,
  coral,
  lozenge,
  plume,
  sunDisc,
  belt,
} from './jeweler.mjs'
import { vine, festoon, plant, fronds, palm } from './botany.mjs'
import { wall, floor } from './path.mjs'
import { gateway, pillar, fisher } from './gate.mjs'
import { engine } from './winch.mjs'
import { pad } from './climb.mjs'
import { landing, shutters } from './elevator.mjs'
import { landmarks as L, landingPads } from '../../sim/trials.mjs'
import { span } from '../../sim/span.mjs'
const { sin, cos } = Math

function cleft(b, s) {
  const N = 17
  for (let j = 0; j < N; j++) {
    const z = -52 - j * 4.303
    if (j % 4 === 0) b.group('rim ' + s + ' ' + j)
    const cap = 15.8 + sin(j * 1.549 + s) * 2.759 + 6.896 * b.random() + (z < -103 ? 6 : 1)
    const broad = 9.31 + b.random() * 2.21
    const col = 0x658475
    for (let k = 0; k < 6; k++) {
      const h = 6.74,
        top = cap - h * k,
        overhang = 2 + 0.55 * cos(j * 0.858 + k * 0.673)
      const x = (15.949 + broad * 0.5 + overhang) * s
      b.box(x, top - h * 0.5, z, broad, h + 0.344, 4.9, tint(col, 0.856 + b.random() * 0.217), slate, 0.231, 0.159)
      if (k === 0 || b.random() > 0.69) {
        b.box(x, top, z, broad + 0.697, 0.84, 4.928, tint(0x488340, 0.774 + b.random() * 0.415), stone, 0.164)
        const tx = (16.681 + overhang) * s
        if (k === 0) palm(b, tx, top + 0.21, z, 3.9 + b.random() * 4.6, 3.1, 7)
        plant(b, tx, top + 0.32, z, 2.579, j % 4 === 1, false, 7)
        for (let i = 0; i < 3; i++)
          vine(b, x - s * (broad * 0.5 + 0.413), top + 0.24, z + i - 1, 1.41 + 4.516 * b.random(), 0.279, j % 4 === 2)
      }
    }
  }
  b.group('overlook ' + s)
  b.place(15.799 * s, 0, -92, -pi * 0.5 * s, () => {
    // The aqueduct holds the waterfall above the gap.
    for (const j of [-1, 0, 1]) {
      const x = 19 * j
      const h = j === 0 ? 21.5 : 19.57
      for (const f of sides) {
        const X = x + f * 7.85
        b.box(X, h * 0.5 - 2, -1.847, 2.231, h + 5, 3.822, 0x60817a, slate, 0.058, 0.286)
        b.box(X, h - 0.443, -1, 2.41, 1.41, 3.061, teal, tile, 0.081)
        belt(b, X, h + 1.164, -1.296, 3.27, 1.15, 3.536, jade, 5)
        festoon(b, X, h, 1.144, 3.119, 6, 5.66)
      }
      b.arc(x, h - 7.22, 0.161, 6.777, 7.777, 2.52, shell, stone, 21, 0, pi, 0.094)
      b.arc(x, h - 7.22, 0.227, 6.65, 6.881, 2.914, gold, metal, 21, 0, pi, 0.042)
      b.box(x, h + 0.913, -0.941, 19.293, 1.21, 3.995, blue, tile, 0.086)
      b.box(x, h + 1.62, -1, 19.294, 0.252, 4.41, gold, metal, 0.068)
      if (j === 0) {
        b.box(0, h + 1.326, 1.634, 6.774, 1.736, 3.236, jade, tile, 0.096)
        b.box(0, h + 2.211, 1.376, 7.657, 0.386, 3.92, bone, stone, 0.036)
        b.box(0, h + 0.352, 1.617, 7.332, 0.268, 3.65, honey, metal, 0.043)
        for (const f of sides) {
          b.box(f * 3.15, h + 2.373, 1.447, 0.343, 1.321, 3.576, brass, metal, 0.063)
          fronds(b, 5.724 * f, h + 1.473, 0, 3.94)
        }
      } else {
        for (let k = 0; k < 4; k++) {
          b.box(x - 0.281 + k * 1.216, h + 1.951, -0.72, 1.15, 1.622, 1.816, sand, stone, 0.081)
        }
        pillar(b, x, 0, 0.153, h - 0.556, 0.916, jade, false)
        festoon(b, x, h, 1.456, 8.19, 7, 4.936)
      }
    }
    for (const x of [-33, -22, -12.28, 2.82, 13.86, 25.92, 33]) {
      if (Math.abs(x) < 7) continue
      b.box(x, 4.154, -0.862, 3.5, 14.267, 2.229, 0x71917b, slate, 0.129)
      b.box(x, 11.361, -0.62, 4.33, 1.242, 3.716, 0x60913d, stone, 0.18)
      plant(b, x, 12.112, 0.16, 2.695, true)
      festoon(b, x, 11.241, 1.35, 3, 4, 2.99)
    }
  })
  // Ancient bronze skylight spars cross the void well above flight height.
  for (const z of [-66, -79.2, -95, -108.1]) {
    b.box(15.86 * s, 22.067, z, 3.067, 7.491, 1.421, shell, stone, 0.075)
    b.beam([14.689 * s, 21.126, z], [9.136 * s, 26.61, z], 1.49, 0.91, jade, tile, 0.095)
    b.beam([14.689 * s, 20.47, z], [9.136 * s, 25.954, z], 0.274, 1.319, gold, metal, 0.039)
    b.box(7.81 * s, 26.76, z, 15.69, 0.902, 1.215, blue, tile, 0.057)
    b.box(7.81 * s, 26.24, z, 15.73, 0.214, 1.412, gold, metal, 0.033)
  }
  for (let j = 0; j < 6; j++)
    b.box(s * (1.878 + j * 2.733), 27.642, -85.115, 0.417, 0.78, 65.729, 0x84643a, metal, 0.072)
  for (const [z, y, w, bottom] of [
    [-92, 23.91, 5.84, -2.42],
    [-99.3, 18.424, 2.527, -2.42],
    [-74.08, 17.01, 2.829, 1.54],
  ]) {
    const X = 13.066 * s
    if (z !== -92) {
      b.box(15.721 * s, y - 1.4, z, 4.02, 2.747, w + 1.38, 0x4f7a65, slate, 0.165)
      b.box(15.682 * s, y - 0.335, z, 4.315, 0.856, w + 1.526, 0x78a54a, stone, 0.143)
      plant(b, 14.442 * s, y + 0.011, z - w / 2, 1.844)
      fronds(b, 15.71 * s, y + 0.11, z + w / 2, 2.819)
    }
    b.mark('cascade', X, y, z, w, bottom, s * Math.PI * 0.5)
    b.mark('shaft', X - 2 * s, y, z, -5.21 * s, -y + 0.24, 2.57, 5.67, 0xb6faff, 0.117)
  }
}
function bow(b) {
  b.group('Balcony')
  floor(b, 'launch', -16, 16, -66, -48, 4.8, { runner: 4.321, samples: 16, medallion: [0, -58.65, 2.125] })
  b.group('Embark')
  b.place(0, 4.8, -48.11, pi, () => {
    shutters(b, 0, 0, 0, true)
    for (const s of sides) {
      wall(b, s * 11.94, 0, 0.16, 8.41, 10.954, sand)
      pillar(b, s * 8.792, 0, 0.546, 10.361, 0.886)
    }
    b.box(0, 10.381, 0, 33, 1.17, 3.162, shell, stone, 0.085)
    belt(b, 0, 10.98, 1.347, 33, 1.439, 1.231, blue, 32, true)
  })
  for (const s of sides) {
    b.box(s * 12.55, 4.882, -61, 4.344, 1.357, 9.316, jade, tile, 0.094)
    b.box(s * 12.55, 5.633, -61, 4.366, 0.148, 9.419, gold, metal, 0.037)
    for (let j = 0; j < 3; j++) {
      const h = 3.4 + 0.5 * j,
        z = -59 - 3 * j
      b.box(s * 11.3, 4.8 + h * 0.5, z, 1.59, h, 0.977, teal, tile, 0.085)
      b.box(s * 11.3, 4.9 + h, z, 1.728, 0.338, 1.116, gold, metal, 0.056)
      b.box(s * 11.3, 5.136 + h, z, 1.416, 0.124, 0.91, bone, stone, 0.02)
      b.box(s * 11.3, 4.884 + h * 0.5, z + 0.451, 0.262, h - 0.617, 0.21, ice, light)
      b.lamp(s * 11.3, 5.59 + h, z, 5, 0x60f0e3, 2.85)
      plume(b, 11.3 * s, h + 5.128, z, 1.42, 2.579 + 0.481 * j, -s * 0.31, sea)
    }
    for (let j = 0; j < 6; j++)
      plant(b, s * (12 + b.random() * 2.14), 5.625, -56.59 - 1.506 * j, 1.49 + (j % 2) * 0.512, j === 3, false, 9)
    fronds(b, s * 13.11, 5.722, -61.621, 3.53)
    for (let j = 0; j < 3; j++) {
      b.beam([0.126 * s, 4.823, -65 + j * 1.102], [0.923 * s, 4.823, -64.213 + j * 1.102], 0.081, 0.084, gold, metal)
      b.beam(
        [0.13 * s, 4.844, -64.995 + j * 1.102],
        [0.892 * s, 4.844, -64.242 + j * 1.102],
        0.043,
        0.048,
        pearl,
        light,
      )
    }
    b.box(7.221 * s, 4.858, -65.558, 6.088, 0.222, 0.835, teal, tile, 0.035)
    b.box(7.221 * s, 5.011, -65.54, 6.158, 0.118, 0.855, gold, metal, 0.026)
    for (let j = 0; j < 5; j++) lozenge(b, s * (4.913 + j * 1.09), 4.899, -65.099, 0.157, 0.131, ice, light)
  }
  b.box(0, 2.321, -65.506, 32, 4.887, 0.827, blue, tile, 0.061)
}
function meadow(b) {
  floor(b, 'green falling', -16, 16, -90, -66, 1.56, { step: 2.47, runner: 0, color: 0x85b75a, samples: 12 })
  b.group('Glide')
  // The old circuit can be read from the air. White teeth mark the target
  // against the grass. The amber rim and the collision test share a radius.
  const r = landingPads.glide
  pad(b, 0, 1.56, -82, r, gold)
  b.place(
    0,
    1.646,
    -82,
    0,
    () => {
      for (let i = 0; i < 12; i++) {
        b.place(0, 0, 0, 0, () => lozenge(b, 0, 3.831, 0, 0.253, 0.446, bone, stone, 0.066), 0, (i * turn) / 12)
      }
      for (const s of sides)
        for (let j = 0; j < 3; j++)
          plume(
            b,
            s * (0.18 + j * 0.35),
            -0.65,
            0.021,
            0.444,
            2.27 - j * 0.46,
            -s * (0.569 + 0.258 * j),
            j % 2 ? sea : brass,
            true,
            true,
          )
    },
    -pi * 0.5,
  )
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const z = -68 - i * 2.536
      const spread = Math.abs(z + 82) * 0.226
      const x = s * (10.864 - 0.137 * spread + 2.379 * b.random())
      b.box(x - 0.7 * s, 1.595, z, 2.454, 0.173, 2.7, 0x739946, stone, 0.064)
      plant(b, x - 1.417 * s, 1.636, z, 0.71 + 0.71 * b.random(), i % 3 === 1)
      plant(b, x + 0.3 * s, 1.63, z + 0.48, 1.321 + 0.739 * b.random(), i % 4 === 0)
      if (i % 3 === 0) fronds(b, x, 2.181, z, 3.374)
      if (i % 4 === 0) palm(b, 13.91 * s, 1.591, z, 5.171 + b.random() * 2.122, 3.414)
    }
    b.box(13.171 * s, 1.586, -74.08, 4.701, 0.143, 5.417, teal, tile, 0.037)
    b.box(13.171 * s, 1.674, -74.08, 4.31, 0.059, 5.024, 0x65cfd5, glass, 0.022)
    b.box(7.8 * s, 4.041, -82, 0.546, 4.989, 0.582, teal, tile, 0.067)
    b.box(7.8 * s, 6.497, -82, 0.885, 0.304, 0.902, gold, metal, 0.042)
    lozenge(b, 7.8 * s, 6.903, -81.986, 0.382, 0.67, ice, light, 0.484, 0.116)
    b.box(7.8 * s, 6.213, -82, 2.31, 0.074, 0.171, gold, metal)
    b.mark('flag', s * 7.012, 6.193, -81.92, 0.929, 2.586, 0xf76938)
    b.mark('halo', s * 7.8, 7.091, -81.94, 1.116, ice)
    for (let i = 0; i < 4; i++) b.box(s * 3.54, 1.582, -68.984 - i * 2.115, 0.306, 0.063, 1.728, bone, stone, 0.027)
    for (let i = 0; i < 5; i++) {
      const z = -85.88 - i * 0.877
      b.box(s * 1.021, 1.574, z, 2.029, 0.042, 0.859, tint(bone, 1 - b.random() * 0.079), stone, 0.019)
      b.box(s * 2.048, 1.598, z, 0.089, 0.047, 0.826, gold, metal, 0.012)
    }
  }
  floor(b, 'outpost', -5.7, 5.7, -107.4, -102, 1.56, {
    step: 1.34,
    runner: 2.909,
    color: 0xe7d7aa,
    samples: 14,
    medallion: [0, -104.65, 1.746],
  })
  b.group('water falcons')
  for (const s of sides) {
    for (const z of [-91.13, -101.27]) {
      for (let k = 0; k < 5; k++)
        plant(
          b,
          s * (7.894 + k * 1.584),
          span.water + 0.61,
          z + 0.492 * sin(k * 1.77),
          1.12 + 0.447 * sin(k * 2.712),
          k === 2,
        )
    }
    b.place(10.712 * s, -1.011, -100.696, -0.65 * s, () => {
      b.box(0, 0.147, 0, 4.717, 2.451, 3.982, teal, tile, 0.092)
      b.box(0, 1.366, 0, 4.942, 0.27, 4.051, shell, stone, 0.047)
      fisher(b, 0, 1.528, 0, 1.333)
      for (const u of sides) plant(b, u * 1.866, 1.476, 0.731, 1.197, u < 0)
    })
    b.box(s * 11.6, 1.081, -89.62, 8.305, 0.94, 0.679, blue, tile, 0.062)
    b.box(s * 11.6, 1.579, -89.62, 8.282, 0.116, 0.785, honey, metal, 0.027)
  }
}
function landingWall(b) {
  b.group('empyrean')
  b.box(0, 2.434, -109.29, 32, 14.29, 1.087, teal, tile, 0.177, 0.36)
  b.box(0, 8.902, -109.277, 32, 1.217, 1.482, sand, stone, 0.079)
  belt(b, 0, 9.135, -108.547, 32, 0.827, 0.618, teal, 28, true)
  b.place(0, 4.341, -108.52, 0, () => {
    sunDisc(b, 0, 0, 0, 3.127, 16)
    b.mark('halo', 0, 0, 0.425, 4.78, 0xff8b36)
    for (const s of sides) {
      for (let i = 0; i < 8; i++)
        plume(
          b,
          s * (2.81 + 0.629 * i),
          1.82 - 0.33 * i,
          0.054,
          0.746,
          4.009 - i * 0.248,
          -s * (1.225 + 0.086 * i),
          [brass, sea, coral, bone][i % 4],
        )
    }
  })
  for (const s of sides) {
    for (const f of [4.764, 8.39, 14.12]) {
      pillar(b, s * f, -2.709, -108.99, 11.133, 0.61, jade, false)
    }
    for (const k of [1, 3, 4, 5])
      vine(b, (7.641 + 1.081 * k) * s, 9.419, -107.85, 4.27 + b.random() * 3.305, 0.275, k === 3)
    b.mark('cascade', s * 11.134, 9.478, -107.99, 3.094, -2.42, pi)
    plant(b, s * 14, 9.53, -108.23, 2.79, true)
  }
  floor(b, 'flight court', -16, 16, -123, -109, 9.6, { step: 1.634, runner: 4.631, samples: 14 })
  b.group('sky turn')
  pad(b, L.latch.x, 9.609, L.latch.z, landingPads.latch, gold)
  b.place(L.latch.x, 9.697, L.latch.z, 0, () => sunDisc(b, 0, 0, 0, 1.164), -pi * 0.5)
  for (const s of sides) {
    b.box(s * 12.493, 9.872, -115, 4.195, 1.128, 10.08, teal, tile, 0.076)
    b.box(s * 12.493, 10.459, -115, 4.481, 0.176, 10.12, brass, metal, 0.026)
    for (let j = 0; j < 5; j++)
      plant(b, s * (11.79 + b.random()), 10.468, -111.321 - j * 1.935, 1.266 + b.random() * 1.61, j === 1)
    fronds(b, 12.381 * s, 12, -114, 3.446)
    b.box(7.8 * s, 13.117, -114.2, 0.58, 7.097, 0.63, jade, tile, 0.061)
    b.box(7.8 * s, 16.614, -114.2, 0.891, 0.188, 0.964, brass, metal, 0.036)
    lozenge(b, 7.8 * s, 17.09, -113.924, 0.427, 0.744, pearl, light, 0.51, 0.08)
    b.box(7.8 * s, 16.242, -114, 3.941, 0.158, 0.219, gold, metal, 0.024)
    b.mark('flag', s * 6.715, 16.099, -114, 1.594, 3.912, 0xf56936)
  }
  gateway(b, 2)
  landing(b, 4)
}
export function canyon() {
  const b = new SetBuilder('canyon', {
    sun: [-0.421, 0.905, 0.344],
    sky: [0.428, 0.656, 0.91],
    bounce: [0.475, 0.373, 0.285],
    fill: [0.024, 0.06, 0.09],
    key: [1.164, 0.944, 0.713],
  })
  bow(b)
  meadow(b)
  landingWall(b)
  for (const s of sides) cleft(b, s)
  engine(b)
  return b
}
bake(canyon())
