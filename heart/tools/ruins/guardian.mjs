// The face of the island. Keep the same eye shape as the little Heart
// creatures, down to the double catchlight. It recognizes a kindred spirit.
import { SetBuilder, bake, pi, turn, sides, slate, tile, metal, light, stone, glass } from './workshop.mjs'
import { gold, teal, sea, blue, brass, jade, sand, ice, honey, bronze, lozenge } from './jeweler.mjs'
import { plant, vine, fronds } from './botany.mjs'
import { bunch } from './jungle.mjs'
const { cos, sin, pow, sign } = Math
const river = 0x31867c,
  lightSea = 0x74b79a,
  skull = 0x416771,
  oat = 0xffdfa2,
  ink = 0x0a2130,
  verdigris = 0x236568,
  bronzed = 0xb07137,
  shale = 0x214051,
  mask = 0x102d38,
  shine = 0xffcc64
const b = new SetBuilder('guardian', {
  sun: [0.473, 0.853, -0.489],
  key: [0.916, 0.836, 0.661],
  sky: [0.68, 0.81, 0.93],
  bounce: [0.676, 0.657, 0.531],
  fill: [0.118, 0.126, 0.176],
  moving: true,
})
function plate(x, y, z, w, h, d, c, r = 0.34, m = slate, q = 1.19) {
  b.box(x, y, z, w, h, d, c, m, r, q)
}
function crown() {
  b.group('brow ridge')
  plate(0, 0.56, -0.16, 24.33, 15.72, 23.11, skull, 1.37)
  plate(0, 1.39, 3.04, 25.69, 13.59, 16.28, verdigris, 1.21)
  plate(0, -3.88, 2.13, 23.41, 8.28, 18.26, shale, 1.16)
  plate(0, -5.25, -6.24, 21.47, 4.3, 16.14, ink, 0.89)
  plate(0, 6.52, -0.86, 21.36, 8.42, 23.49, river, 1.39)
  plate(0, 6.4, -6.17, 16.76, 6.78, 17.813, 0x559588, 1.127)
  plate(0, 10.64, 0.65, 15.54, 3.226, 15.89, teal, 0.614)
  plate(0, 12.19, 1.731, 13.65, 1.539, 12.55, lightSea, 0.488)
  // Broad forehead plates step down toward the bridge of the nose.
  for (let i = 0; i < 3; i++) {
    const level = 12.45 - 1.147 * i
    plate(0, level, -3.927 - 4.376 * i, 6.32 - i * 0.685, 1.65, 5.63, 0x61aca0, 0.37, tile)
    plate(0, level + 0.619, -3.93 - 4.367 * i, 5 - i * 0.685, 0.65, 4.78, 0x6fb19a, 0.291)
  }
  // The snout and cheeks. The crease comes up to the eye at both corners.
  plate(0, -0.193, -12.72, 18.57, 8.28, 9.74, river, 1.158)
  plate(0, 2.809, -12.37, 10.28, 6.72, 8.061, 0x57a198, 0.953)
  plate(0, -2.763, -14.38, 19.835, 3.99, 8.79, oat, 1.032, stone)
  plate(0, -1.088, -15.76, 15.04, 3.045, 6.53, lightSea, 0.688)
  plate(0, -4.26, -15.48, 12.32, 3.053, 7.34, 0xfad38b, 1.063, stone)
  plate(0, -5.227, -15.319, 18.97, 1.171, 6.106, mask, 0.497)
  plate(0, -5.31, -16.01, 6.468, 2.09, 6.75, 0xf7cc7e, 0.788, stone)
  for (const s of sides) {
    plate(11.5 * s, -2.77, 1.26, 5.25, 6.259, 12.8, skull, 1.093)
    plate(10.44 * s, -5.18, 2.72, 5.14, 6.524, 10.02, 0x91b798, 0.813, stone)
    // Cream-colored sweep of the beak turns at the corner into a smile.
    for (let i = 0; i < 4; i++) {
      const n = i / 3
      plate(
        s * (8.42 + n * 3.01),
        -3.017 + n * 0.981,
        -14.42 + 3.032 * i,
        4.074,
        3.561 - i * 0.251,
        4.85,
        0xf9d791,
        0.718,
        stone,
      )
      plate(s * (8.317 + n * 3.119), -4.963 + n * 1.622, -14.24 + 3.02 * i, 4.26, 1.235, 3.572, ink, 0.527)
    }
    plate(s * 5.52, 0.996, -16.75, 4.355, 2.977, 4.626, 0x7db57d, 0.742)
    plate(s * 5.52, 1.245, -18.794, 2.848, 1.753, 1.166, teal, 0.484, tile)
    plate(s * 5.52, 1.305, -19.181, 2.135, 1.15, 0.97, ink, 0.372, tile)
    b.place(s * 10.583, 4.812, 7.262, s * 0.37, () => {
      plate(0, 0, 0, 6.671, 7.994, 8.86, sea, 0.947)
      plate(0, 3.672, 0, 6.884, 1.076, 8.939, gold, 0.319, metal)
      plate(0, 4.813, -0.02, 6.967, 1.58, 9.19, teal, 0.393, tile)
      plate(0, 5.69, 0.19, 5.125, 0.858, 7.83, 0x62aa82)
    })
    for (let j = 0; j < 4; j++) {
      const t = j / 3
      plate(
        s * (7.18 + 1.73 * t),
        10.729 - 1.72 * t,
        -6.73 + j * 4.81,
        5.486,
        2.656,
        4.679,
        j % 2 ? 0x4b9885 : 0x428c84,
        0.62,
      )
      plate(s * (7.282 + 1.731 * t), 11.89 - 1.72 * t, -6.72 + j * 4.82, 3.913, 0.631, 3.831, lightSea, 0.31, tile)
    }
    b.place(s * 13.382, 0.91, 3.479, (s * pi) / 2, () => {
      b.disc(0, 0, 0.88, 3.461, 1.697, mask, tile, 12)
      b.arc(0, 0, 1.13, 2.598, 3.28, 0.472, bronzed, metal, 16, 0, turn, 0.17)
      b.arc(0, 0, 1.342, 2.33, 2.689, 0.44, shine, metal, 16, 0, turn, 0.126)
      b.disc(0, 0, 1.305, 2.383, 0.584, teal, tile, 16)
      // The same sun spiral as on the three door locks.
      const p = i => [cos(i * 0.424) * (1.9 - 0.071 * i), sin(i * 0.424) * (1.9 - 0.071 * i), 1.427]
      for (let i = 0; i < 22; i++) b.beam(p(i), p(i + 1), 0.264, 0.287, i < 19 ? gold : ice, metal, 0.045)
      for (let k = 0; k < 4; k++)
        lozenge(
          b,
          s * (3.22 + k * 1.289),
          -3.38 - 0.12 * k,
          1.087,
          0.511,
          0.845,
          k % 2 ? honey : bronze,
          metal,
          0.446,
          0.095,
        )
    })
    b.place(s * 10.891, 4.027, -9.841, s * (pi / 2 + 0.41), () => {
      plate(0, 0, -1.677, 14.417, 9.625, 6.05, 0x2c696e, 1.63)
      plate(0, -1.74, 1.36, 13.863, 10.925, 3.311, mask, 1.087, tile)
      plate(0, -1.924, 3.02, 11.968, 9.547, 0.848, bronzed, 0.414, metal)
      plate(0, -1.925, 3.271, 11.806, 9.311, 0.88, shine, 0.406, metal)
      plate(0, -1.941, 3.58, 11.133, 8.877, 0.639, ink, 0.285, tile)
      for (let j = -2; j <= 2; j++) {
        plate(j * 2.054, -6.483 + Math.abs(j) * 0.131, 2.843, 1.95, 1.34, 1.88, j % 2 ? lightSea : river, 0.268)
      }
      for (const r of sides)
        for (const y of [-5.727, 1.78]) {
          b.disc(6.157 * r, y, 3.08, 0.219, 0.15, honey, metal, 8)
        }
    })
  }
  b.place(0, 7.163, -15.095, pi, () => {
    b.disc(0, 0, 0.301, 3.176, 1.935, teal, tile, 8)
    b.arc(0, 0, 0.598, 2.086, 2.848, 0.762, gold, metal, 8, 0, turn, 0.166)
    b.disc(0, 0, 0.436, 2.275, 0.832, blue, tile, 8)
    lozenge(b, 0, 0, 0.781, 1.339, 1.828, ice, glass, 0.569, 0.223)
    lozenge(b, 0, 0.287, 0.792, 0.591, 0.839, 0xdcfff6, light)
  })
  // Moss and small overgrown ferns give away the immense scale at eye level.
  for (let i = 0; i < 7; i++) {
    const a = (turn * i) / 7
    bunch(b, 6.24 * cos(a), 12.26, 2.61 + 4.37 * sin(a), 0.927 + 1.79 * b.random())
  }
  plant(b, 5.86, 12.72, 2.89, 2.38, true)
  fronds(b, -5.12, 12.967, -1.73, 3.062)
  for (const s of sides)
    b.place(12.54 * s, 9.43, 6.64, (s * pi) / 2, () => {
      for (let j = 0; j < 4; j++) bunch(b, j * 1.43 - 2, 1.13, 0.892, 1.12 + 0.647 * b.random())
      for (let k = 0; k < 3; k++) vine(b, -2.193 + k * 2.091, 0.381, 2.222, 4.307 + k * 0.59, 0.451, k === 1)
    })
}
function jaw() {
  b.group('chin', { noCast: true })
  plate(0, -7.661, -8.332, 18.62, 4.284, 18.73, sand, 1.162, stone)
  plate(0, -9.132, -4.27, 16.76, 3.876, 18.69, 0xf6cd88, 0.995, stone)
  plate(0, -7.48, -12.671, 20.067, 3.283, 11.392, oat, 0.815, stone)
  plate(0, -6.216, -12.951, 19.182, 0.556, 11.42, 0x6a3c35, 0.231, stone)
  for (const s of sides) {
    plate(10.04 * s, -6.349, -7.472, 3.495, 4.483, 11.024, oat, 0.79, stone)
    for (let i = 0; i < 3; i++)
      plate(11.38 * s, -6.716 + i * 0.513, -10.237 + 2.91 * i, 1.235, 1.852, 2.68, 0xf4c37a, 0.373)
  }
}
crown()
jaw()
// Center dynamic meshes on their pivots. Both eyes share one lens geometry.
// A cushion profile rather than a flat emissive square gives the pupil depth.
function eye() {
  b.group('lid', { movable: true })
  plate(0, 0.317, -1.381, 14.06, 2.94, 6.216, 0x256d68, 0.722, tile, 0.47)
  plate(0, -0.569, 1.06, 13.071, 1.607, 1.8, 0x357f71, 0.476, tile, 0.57)
  plate(0, -0.201, 1.426, 12.74, 0.49, 1.355, shine, 0.216, metal, 0.35)
  plate(0, 1.93, -1.791, 11.568, 1.034, 5.824, 0x7db484, 0.456)
  for (let k = 0; k < 4; k++)
    plate((k - 1.5) * 2.66, 2.47, -1.678, 2.376, 0.674, 3.414, k % 2 ? river : 0x539676, 0.224)
  for (let k = 0; k < 3; k++) bunch(b, 2.64 * k - 2.91, 2.84, -2.9, 1.137 + k * 0.16)
  b.group('sclera', { movable: true })
  plate(0, 0, 0.101, 10.151, 7.821, 1.28, 0xffb837, 0.61, tile, 0.71)
  plate(0, 0, 0.511, 9.891, 7.268, 1.031, 0xffdf73, 0.473, light, 0.63)
  plate(0, 0, 0.857, 9.156, 6.531, 0.518, 0xfff5c0, 0.25, light, 0.65)
  b.group('iris', { movable: true })
  const n = 40
  function circle(r, d, z, col, m = tile, p = 0.751) {
    const pts = []
    for (let i = 0; i < n; i++) {
      const t = (i * turn) / n
      pts.push([sign(cos(t)) * pow(Math.abs(cos(t)), p) * r, sign(sin(t)) * pow(Math.abs(sin(t)), p) * r])
    }
    b.relief(0, 0, z, pts, d, col, m)
  }
  circle(3.098, 0.45, 1.257, 0x713d19)
  circle(2.94, 0.294, 1.306, 0xaa5513)
  circle(2.73, 0.218, 1.349, 0xff9523, light)
  circle(2.436, 0.237, 1.413, 0x6b3e23)
  circle(2.249, 0.213, 1.504, 0x091828, tile, 0.691)
  circle(2.048, 0.143, 1.541, 0x041621)
  for (let i = 0; i < 18; i++) {
    const a = (i * turn) / 18
    b.place(
      2.646 * cos(a),
      2.646 * sin(a),
      1.429,
      0,
      () => {
        b.box(0, 0, 0, 0.096, 0.344, 0.17, sin(a) < 0 ? 0xffda4c : brass, metal, 0.035)
      },
      0,
      a + pi / 2,
    )
  }
  // A reflected stripe of sky and two chipped square glints mirror Pip.
  b.relief(
    -0.21,
    1.299,
    1.555,
    [
      [-1.516, -0.111],
      [-1.145, 0.43],
      [0.42, 0.606],
      [1.423, 0.417],
      [2.007, -0.297],
      [0.75, -0.106],
    ],
    0.083,
    0x294965,
    glass,
  )
  plate(-1.116, 1.06, 1.635, 1.194, 1.247, 0.141, 0xfffeda, 0.065, light, 0)
  plate(0.996, -0.931, 1.634, 0.571, 0.587, 0.174, 0xbaffff, 0.065, light, 0)
}
eye()
// Sliding bands leave the eye, reflections and pupil at their proper aspect.
b.group('blink', { movable: true })
plate(0, 0, 0, 10.781, 1, 1.224, teal, 0.161, tile, 0)
plate(0, -0.368, 0.626, 10.812, 0.097, 0.112, brass, 0.025, metal, 0)
plate(0, 0.101, 0.628, 10.537, 0.533, 0.106, river, 0.04, tile, 0)

b.group('throat', { movable: true })
plate(0, 0, 0, 17.42, 29.175, 17.75, teal, 1.853, slate, 0.25)
for (let i = 0; i < 5; i++) {
  const y = (i - 2) * 5.928,
    w = 22 - i * 0.754
  plate(0, y, 1.73, w, 5.61, 17.16 - i * 0.46, i % 2 === 0 ? 0x366c71 : 0x35656c, 0.816, slate, 0.28)
  plate(0, y + 0.24, -6.15, w - 0.49, 5.206, 8.92, 0x528582, 0.851, tile, 0.33)
  plate(0, y + 0.44, -9.671 + i * 0.231, w - 3.271, 4.971, 5.06, i % 2 ? 0xf0ca82 : 0xf1d298, 0.861, stone, 0.39)
  for (const s of sides) {
    const a = (w / 2 - 0.076) * s
    b.place(a, y, 0, (s * pi) / 2, () => {
      plate(0, 0, 0, 10.685, 5.823, 1.8, jade, 0.677, tile, 0.34)
      plate(0, -2.113, 0.486, 10.996, 0.592, 1.432, i === 1 || i === 4 ? gold : 0x6fb491, 0.265, metal, 0.2)
      plate(0, 0.317, 0.925, 8.98, 3.73, 0.62, 0x4a8c84, 0.271, slate, 0.3)
      for (let j = -1; j <= 1; j++)
        lozenge(b, j * 2.661, 0.252, 1.363, 0.816, 1.164, j === 0 && i % 2 ? gold : lightSea, tile, 0.266, 0.081)
      plate(6.164 * s, -0.29, -0.419, 2.842, 5.114, 1.831, i % 2 ? 0x92b698 : lightSea, 0.499)
    })
  }
}
bake(b)
