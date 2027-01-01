// The great swimmer wears the same sun and wave carving seen inside the temples.
// Separate the limbs while baking so they cast into their own carved recesses.
import { SetBuilder, bake, pi, turn, sides, slate, tile, metal, light, stone, tint } from './workshop.mjs'
import { gold, teal, jade, ice, honey, bronze, bone, lozenge } from './jeweler.mjs'
const { abs, sin, cos } = Math
const b = new SetBuilder('tideback', {
  sun: [0.503, 0.799, -0.326],
  key: [0.83, 0.823, 0.714],
  sky: [0.746, 0.849, 0.99],
  bounce: [0.611, 0.748, 0.773],
  fill: [0.141, 0.154, 0.18],
  moving: true,
})
const scale = 0x518e88,
  kelp = 0x275b5e,
  patina = 0x378481,
  run = 0x69b7a2,
  ink = 0x143e49,
  navy = 0x112f42,
  river = 0x45636d,
  copper = 0xc18341,
  salt = 0xebd59b,
  moss = 0x739d61,
  edge = 0x83aa88,
  spume = 0xb6d8bb,
  vivid = 0x1b6466
const plate = (x, y, z, w, h, d, c, r = 0.38, m = slate, q = 0.38) => b.box(x, y, z, w, h, d, c, m, r, q)
// The local Y axis of every limb runs from its lower to its upper pin.
function section(index, build) {
  const x = 126 + 60 * (index % 4),
    z = 75 * Math.floor(index / 4)
  b.group('joint' + index)
  b.place(x, 0, z, 0, build)
}
function pivot(x, y, z, s, r, hue) {
  b.place(x * s, y, z, (s * pi) / 2, () => {
    b.disc(0, 0, -0.32, r * 1.04, 1.43, ink, slate, 16)
    b.arc(0, 0, 0.28, r * 0.739, r, 0.67, copper, metal, 16, 0, turn, 0.135)
    b.arc(0, 0, 0.59, r * 0.794, r * 0.946, 0.33, gold, metal, 16, 0, turn, 0.101)
    b.disc(0, 0, 0.49, r * 0.735, 0.37, navy, tile, 16)
    b.disc(0, 0, 0.69, r * 0.537, 0.477, hue, tile, 8)
    lozenge(b, 0, 0, 1.01, r * 0.438, r * 0.438, honey, metal, 0.21, 0.1)
    lozenge(b, 0, 0, 1.13, r * 0.213, r * 0.213, ice, light, 0.128, 0.054)
    for (let j = 0; j < 8; j++) {
      const a = (j * pi) / 4
      b.disc(r * 0.865 * cos(a), r * 0.865 * sin(a), 0.82, 0.036 * r, 0.121, bone, metal, 6)
    }
  })
}
function ridge(x, y, z, w, h, c) {
  b.relief(
    x,
    y,
    z,
    [
      [-0.51 * w, 0.31 * h],
      [-0.35 * w, 0.5 * h],
      [0.35 * w, 0.5 * h],
      [0.51 * w, 0.31 * h],
      [0.48 * w, -0.23 * h],
      [0, -0.5 * h],
      [-0.48 * w, -0.23 * h],
    ],
    0.71,
    c,
    slate,
    0.19,
  )
}
function shoulder() {
  plate(0, 0.7, 0, 16.94, 26.37, 15.83, teal, 1.754)
  plate(0, 8.799, 0, 19.58, 13.34, 18.66, kelp, 2.71)
  plate(0, -9.02, 0, 14.73, 10.829, 14.27, ink, 1.856)
  for (const s of sides) {
    b.place(s * 8.101, 0, 0, (s * pi) / 2, () => {
      ridge(0, 5.68, 1.445, 16.7, 12.68, vivid)
      ridge(0, 5.65, 1.935, 16.6, 12.561, copper)
      ridge(0, 5.79, 2.38, 16.37, 11.96, patina)
      for (let j = -1; j <= 1; j++)
        lozenge(
          b,
          5.55 * j,
          6.43 - abs(j) * 0.685,
          2.886,
          1.974,
          j ? 2.52 : 3.693,
          j ? run : gold,
          j ? tile : metal,
          0.567,
          0.285,
        )
      lozenge(b, 0, 6.47, 3.23, 1.427, 2.84, jade, tile, 0.381, 0.121)
      for (let j = 0; j < 2; j++)
        ridge(0, -2.09 - j * 3, 0.38 - j * 0.433, 14.83 - j * 0.854, 5.618, j ? 0x39716e : 0x4b9389)
      plate(0, 9.966, 2.731, 13.84, 0.472, 0.338, spume, 0.109, tile)
    })
    b.place(0, 0, 7.356 * s, s === 1 ? 0 : pi, () => {
      for (let j = 0; j < 3; j++) {
        plate(0, 6.05 - 4.272 * j, 1.552 - j * 0.667, 15.41 - j * 0.71, 4.326, 1.653, [scale, patina, kelp][j], 0.702)
        plate(
          0,
          4.359 - 4.272 * j,
          2.27 - j * 0.667,
          12.7 - j * 0.417,
          0.602,
          0.628,
          j ? run : gold,
          0.236,
          j ? tile : metal,
        )
      }
    })
  }
}
function shin() {
  plate(0, -0.66, 0, 12.884, 27.41, 12.468, ink, 1.58)
  plate(0, 13.626, 0, 15.107, 10.611, 14.29, kelp, 2.445)
  plate(0, 8.52, 0, 14.262, 2.652, 13.904, patina, 0.656)
  plate(0, 7.32, 0, 14.473, 0.737, 14.12, bronze, 0.32, metal)
  for (const s of sides) {
    pivot(7.92, 13.38, 0, s, 4.71, teal)
    b.place(0, 0, s * 6.36, s === 1 ? 0 : pi, () => {
      plate(0, 12.79, 0.64, 10.766, 8.754, 2.511, vivid, 0.98)
      for (let j = 0; j < 3; j++) {
        const y = 4.63 - 4.993 * j
        ridge(0, y, 1.808 - 0.39 * j, 12.97 - 0.55 * j, 6.46, [run, patina, scale][j])
        ridge(0, y + 0.312, 2.131 - 0.39 * j, 12.35 - 0.55 * j, 5.39, [0x387778, 0x305c65, 0x234956][j])
        lozenge(b, 0, y + 0.79, 2.61 - 0.39 * j, 1.632, 1.66, j ? run : gold, j ? tile : metal, 0.28, 0.14)
      }
    })
    b.place(s * 6.475, 0, 0, (s * pi) / 2, () => {
      for (let j = -1; j <= 1; j++) {
        plate(3.933 * j, -0.893, 0.43, 3.81, 15.97 - abs(j) * 0.777, 1.259, j ? 0x345e63 : scale, 0.41)
        plate(3.933 * j, 3.217, 0.943, 3.38, 6.33, 0.641, j ? patina : run, 0.214)
        plate(j * 3.933, -0.62, 0.98, 3.38, 0.521, 0.593, copper, 0.18, metal)
      }
    })
  }
  plate(0, -12.21, 0, 13.774, 7.468, 13.72, navy, 1.229)
  for (const [y, w, h, col, m] of [
    [-9.24, 15.1, 1.473, river, slate],
    [-10.819, 15.453, 1.633, teal, tile],
    [-11.72, 15.911, 0.942, copper, metal],
    [-12.173, 15.976, 0.443, gold, metal],
  ])
    plate(0, y, 0, w, h, w, col, 0.411, m)
}
function foot() {
  plate(0, -3.936, -1.24, 18.57, 3.412, 22.03, ink, 0.847)
  plate(0, -0.73, -1.6, 18.96, 5.21, 20.21, kelp, 1.161)
  plate(0, 2.275, -0.778, 16.598, 4.642, 17.98, scale, 0.731)
  for (let a = -1; a <= 1; a++) {
    plate(6.134 * a, -1.89, -10.68 + abs(a), 5.961, 6.472, 6.186, vivid, 0.74)
    plate(6.146 * a, -1.53, -13.41 + abs(a), 5.39, 4.38, 3.367, salt, 0.691, stone)
    plate(6.146 * a, -2.28, -14.74 + abs(a), 4.59, 2.77, 2.15, bone, 0.526, stone)
  }
}
section(1, shoulder)
section(2, shin)
section(3, foot)

for (let i = 0; i < 4; i++)
  section(15 + i, () => {
    const w = [24.512, 19.296, 13.978, 8.272][i],
      d = [18.91, 14.69, 10.579, 6.64][i]
    plate(0, 1, 0, w * 0.927, 16.12, d * 0.931, teal, 1.147)
    plate(0, 7, 0, w * 0.794, 5.11, d * 0.765, navy, 1.06)
    for (let j = 0; j < 3; j++) {
      const a = 1.066 - j * 0.071,
        y = 5.69 - j * 5.089
      plate(0, y, 0.427, w * a, 4.94, d * a, [scale, vivid, kelp][j], 0.751)
      plate(
        0,
        y - 1.973,
        0.46,
        w * (a + 0.011),
        1.032,
        d * (a + 0.02),
        i === 3 && j === 2 ? honey : [run, scale, patina][j],
        0.313,
        i === 3 && j === 2 ? metal : tile,
      )
      plate(0, y + 0.39, -d * 0.392 * a, w * 0.697, 4.78, d * 0.352, j ? salt : 0xbdad83, 0.518, stone)
      for (const s of sides) {
        const x = 0.493 * w * a * s
        b.place(x, y, 0.61, pi * 0.5 * s, () => {
          for (let k = -1; k <= 1; k++)
            lozenge(
              b,
              k * d * 0.293,
              0,
              0.28,
              d * 0.136,
              1.798,
              k ? patina : i === 0 && j === 2 ? gold : run,
              tile,
              0.586,
              0.16,
            )
        })
      }
      plate(0, y, d * 0.5 * a, w * 0.359, 4.603, 2.461, patina, 0.515)
      plate(0, y + 0.219, d * 0.5 * a + 1.146, w * 0.316, 3.92, 1.488, j === 2 ? edge : moss, 0.455)
    }
    if (i === 3) {
      plate(0, -7.54, 0, 6.284, 3.816, 5.74, teal, 0.611)
      plate(0, -9.23, 0, 4.901, 3.89, 4.904, salt, 0.847)
      plate(0, -11.17, 0, 3.374, 3.733, 3.764, bone, 1.018)
    }
  })
b.group('carapace')
// The sand shelf on the sleeping island masks this seam down to -4.4.
plate(0, -4.86, 0, 81.81, 5.63, 118.42, teal, 2.446)
plate(0, -10.112, 0, 79.39, 6.188, 114.61, kelp, 2.68)
plate(0, -15.641, 0, 71.17, 7.09, 96.877, 0x34605f, 2.648)
plate(0, -21.137, 0, 57.477, 6.016, 79.1, 0x29475a, 2.223)
plate(0, -25.155, 0, 43.958, 4.676, 60.27, navy, 1.633)
for (const s of sides) {
  for (let i = -4; i <= 4; i++) {
    const t = abs(i),
      z = i * 11.713
    const x = 41.52 - Math.max(0, t - 2) * 1.462,
      y = -7.18 + 0.77 * cos(i * 0.761)
    plate(x * s, y, z, 6.51, 6.25, 11.688, 0x215461, 1.226)
    b.place(s * x, y, z, (s * pi) / 2, () => {
      ridge(0, -0.16, 3.023, 11.347, 5.51, i % 2 ? scale : patina)
      ridge(0, -0.015, 3.512, 10.02, 4.55, i % 2 ? vivid : kelp)
      plate(0, 2.524, 2.311, 11.736, 1.111, 3.173, 0xa3b391, 0.366, stone)
      plate(0, 2.117, 3.541, 11.59, 0.581, 1.034, gold, 0.212, metal)
      for (const j of sides) lozenge(b, j * 3.363, 0.175, 3.912, 1.033, 1.149, run, tile, 0.451, 0.129)
      lozenge(b, 0, 0.03, 4.018, 1.529, 1.622, t % 2 ? honey : salt, metal, 0.552, 0.154)
      lozenge(b, 0, 0.129, 4.334, 0.996, 1.108, t === 0 ? ice : jade, t === 0 ? light : tile, 0.283, 0.102)
      if (t < 3) {
        plate(0, -5.098, -0.516, 11.33, 5.673, 6.316, ink, 0.96)
        plate(0, -4.43, 2.39, 10.059, 1.266, 1.268, copper, 0.29, metal)
        plate(0, -4.41, 3.017, 8.66 - t * 1.073, 0.593, 0.463, honey, 0.209, light)
        ridge(0, -6.742, 2.126, 10.788, 3.218, scale)
        plate(0, -8.754, -3.551, 11.41, 4.697, 6.291, teal, 0.707)
        plate(0, -10.71, -2.687, 10.979, 1.37, 6.575, 0x598883, 0.585)
      }
    })
  }
  for (let j = -2; j <= 2; j++) {
    for (const [x, y, w, h, c] of [
      [31.88, -18.693, 9.385, 4.366, 0x47696c],
      [25.296, -22.891, 9.489, 5.134, 0x475d61],
      [18.99, -26.641, 8.32, 3.718, river],
      [6.144, -26.998, 11.947, 3.258, 0x42505a],
    ]) {
      b.place(
        x * s,
        y + 0.231 * abs(j),
        j * 11.398,
        0,
        () => plate(0, 0, 0, w, h, 11.146, tint(c, 0.96 + 0.04 * cos(j * 6 + s)), 0.849),
        0,
        s * 0.103,
      )
    }
  }
  b.place(0, -9.164, s * 55.17, s < 0 ? pi : 0, () => {
    for (let k = -3; k <= 3; k++) {
      const x = 10.943 * k,
        z = 2.476 - 1.212 * abs(k)
      plate(x, 2.833, z, 10.88, 6.71, 7.936, abs(k) % 2 ? patina : scale, 0.877)
      plate(x, 4.13, z + 3.788, 11, 1.216, 1.491, salt, 0.34, stone)
      plate(x, -0.873, z - 1.242, 10.47, 2.77, 7.41, kelp, 0.661)
      lozenge(b, x, 1.41, z + 4.063, 2.34, 1.928, teal, tile, 0.828, 0.316)
      lozenge(b, x, 1.41, z + 4.578, 1.149, 1.067, gold, metal, 0.34, 0.152)
      if (abs(k) > 1) plate(x, -4, z - 4, 10.76, 4.396, 10.24, teal, 0.866)
    }
    plate(0, -4.12, -4.547, 42.33, 8.62, 11.466, ink, 1.771, slate, 0.271)
    plate(0, -9.119, -9.296, 39.57, 5.528, 10.551, river, 1.181)
  })
}
bake(b)
