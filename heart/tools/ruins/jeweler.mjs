import { metal, light, tile, glass, pi, turn, sides } from './workshop.mjs'
const { sin, cos } = Math
// Pale sun stone, deep cold green enamel, warm seams of metal. Each gallery
// borrows its color from the bird, beetle or manta on its doors.
export const shell = 0xf5dfb3,
  bone = 0xffefca,
  sand = 0xdcb988,
  clay = 0xb4825b,
  mint = 0x60ddbb,
  sea = 0x1d9790,
  jade = 0x096265,
  teal = 0x164654,
  blue = 0x113549,
  deep = 0x0b2632,
  night = 0x142234,
  slateBlue = 0x354961,
  gold = 0xf8b742,
  honey = 0xffd673,
  bronze = 0xb76a31,
  brass = 0xe69436,
  coal = 0x553233,
  pearl = 0xffe9a5,
  ice = 0x8bffe5,
  red = 0xc74339,
  coral = 0xff7050,
  fire = 0xffba47
export function jewel(b, x, y, z, r, color = sea, shape = 0.98) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.arc(0, 0, 0.025, 0.69 * r, r, 0.08, gold, metal, 10, 0, turn, 0.024)
      b.disc(0, 0, 0.04, 0.71 * r, 0.081, color, glass, 10)
      b.disc(-0.16 * r, 0.21 * r, 0.046, r * 0.16, 0.015, pearl, light, 5)
    },
    0,
    0,
    [1, shape, 1],
  )
}
export function lozenge(b, x, y, z, u, v, c, m = metal, d = 0.036, r = 0) {
  b.relief(
    x,
    y,
    z,
    [
      [0, v],
      [-u, 0],
      [0, -v],
      [u, 0],
    ],
    d,
    c,
    m,
    r,
  )
}
export function star(b, x, y, z, r, inner, teeth, c, m = metal, d = 0.04) {
  for (let i = 0; i < teeth; i++)
    b.place(
      x,
      y,
      z,
      0,
      () => {
        const u = inner * Math.tan(pi / teeth)
        b.relief(
          0,
          0,
          0,
          [
            [-u, inner],
            [0, r],
            [u, inner],
            [0, inner * 0.64],
          ],
          d,
          c,
          m,
        )
      },
      0,
      (turn * i) / teeth,
    )
}
export function spiral(b, x, y, z, r, side, c = gold) {
  const p = t => [x + side * r * (1 - t * 0.78) * cos(pi * t * 1.96), y + r * (1 - t * 0.78) * sin(pi * t * 1.96), z]
  for (let j = 0; j < 11; j++) b.beam(p(j / 11), p((j + 1) / 11), r * 0.16, 0.064, c, metal)
}
// A thin layered feather motif in three enamel colors with a central keel.
export function plume(b, x, y, z, w, h, angle, col = sea, gilt = true, low = false) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      const P = [
        [0, -0.09],
        [-0.45, 0.12],
        [-0.5, 0.48],
        [-0.32, 0.72],
        [0, 1],
        [0.32, 0.72],
        [0.5, 0.48],
        [0.45, 0.12],
      ]
      const feather = (scale, off, depth, c, m) =>
        b.relief(
          0,
          off,
          depth,
          P.map(([u, v]) => [u * w * scale, v * h * scale]),
          low ? 0 : 0.045,
          c,
          m,
        )
      if (gilt) feather(1, 0, 0, gold, metal)
      feather(gilt ? 0.82 : 1, 0.02 * h, 0.016, col, tile)
      b.relief(
        0,
        0.07 * h,
        0.032,
        [
          [0, 0],
          [-w * 0.13, h * 0.18],
          [0, 0.67 * h],
          [w * 0.1, h * 0.13],
        ],
        0,
        gilt ? honey : mint,
        metal,
      )
    },
    0,
    angle,
  )
}
export function fan(b, x, y, z, r, n = 9, half = 0.46 * pi, colors = [jade, sea, teal], low = false) {
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * half,
      h = r * (1 - 0.225 * Math.abs(a / half) ** 1.7)
    b.place(
      x,
      y,
      z,
      0,
      () => plume(b, 0, r * 0.22, 0, (h * 1.15 * half) / n, h, 0, colors[i % colors.length], true, low),
      0,
      a,
    )
  }
}
export function seal(b, x, y, z, r, outer = teal) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.disc(0, 0, -0.04, 1, 0.22, deep, tile, 32)
      b.arc(0, 0, 0.0, 0.86, 1.025, 0.14, gold, metal, 40, 0, turn, 0.045)
      b.arc(0, 0, 0.012, 0.79, 0.898, 0.065, outer, tile, 40)
      b.arc(0, 0, 0.042, 0.745, 0.799, 0.094, honey, metal, 40)
      b.disc(0, 0, 0.018, 0.76, 0.077, blue, tile, 40)
      for (let i = 0; i < 12; i++) {
        const a = (pi * i) / 6
        b.disc(0.94 * sin(a), 0.94 * cos(a), 0.028, 0.031, 0.044, bronze, metal, 8)
        b.disc(0.94 * sin(a), 0.94 * cos(a), 0.043, 0.018, 0.026, pearl, metal, 8)
      }
    },
    0,
    0,
    r,
  )
}
export function keyIcon(b, x, y, z, r) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.arc(0, 0.265, 0.048, 0.145, 0.328, 0.13, gold, metal, 16, 0, turn, 0.033)
      b.arc(0, 0.265, 0.078, 0.159, 0.203, 0.036, pearl, light, 16)
      b.relief(
        0,
        0,
        0.057,
        [
          [-0.124, 0.023],
          [-0.189, -0.43],
          [0.189, -0.43],
          [0.124, 0.023],
        ],
        0.1,
        gold,
        metal,
        0.07,
      )
      b.box(0, -0.44, 0.053, 0.485, 0.11, 0.13, honey, metal, 0.022)
      b.relief(
        0,
        0,
        0.11,
        [
          [-0.058, 0.035],
          [-0.11, -0.348],
          [0.11, -0.348],
          [0.058, 0.035],
        ],
        0.056,
        pearl,
        light,
      )
      for (const s of sides) {
        for (let j = 0; j < 3; j++)
          plume(
            b,
            s * (0.34 - 0.034 * j),
            0.125 - j * 0.155,
            0.045,
            0.088,
            0.32 - j * 0.043,
            -s * (1.02 + 0.18 * j),
            [sea, mint, jade][j],
            true,
            true,
          )
      }
    },
    0,
    0,
    r,
  )
}
export function sunDisc(b, x, y, z, r, n = 12) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      star(b, 0, 0, 0, 1, 0.655, n, gold, metal, 0.08)
      b.arc(0, 0, 0.045, 0.46, 0.687, 0.125, brass, metal, 24, 0, turn, 0.036)
      b.arc(0, 0, 0.066, 0.427, 0.56, 0.14, honey, metal, 24)
      b.disc(0, 0, 0.087, 0.45, 0.136, fire, light, 24)
      lozenge(b, 0, 0, 0.114, 0.22, 0.34, pearl, light)
    },
    0,
    0,
    r,
  )
}
export function belt(b, x, y, z, w, h, d, c = teal, n = 8, full = false) {
  b.box(x, y, z, w, h, d, c, tile, 0.032)
  const front = z + d * 0.5
  for (const s of sides) b.box(x, y + s * h * 0.43, front, w + 0.034, h * 0.128, 0.088, gold, metal, 0.014)
  const u = w / n
  for (let j = 0; j < n; j++) {
    const X = x - w * 0.5 + u * (j + 0.5)
    lozenge(b, X, y, front + 0.047, u * 0.36, h * 0.309, j % 2 ? brass : honey, metal, 0.052)
    lozenge(b, X, y, front + 0.071, u * 0.23, h * 0.164, j % 2 ? jade : red, tile, 0.032)
    if (full)
      for (const s of sides)
        b.relief(
          X,
          y,
          front + 0.014,
          [
            [0, 0.315 * h * s],
            [u * 0.398, h * 0.316 * s],
            [u * 0.443, 0.053 * h * s],
          ],
          0.023,
          jade,
          tile,
        )
  }
}
export function brazier(b, x, y, z, s = 1, col = fire) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.box(0, 0.11, 0, 1.07, 0.22, 1.07, blue, tile, 0.052)
      b.lathe(
        0,
        0,
        0,
        [
          [0.21, 0.5, gold, metal],
          [0.32, 0.5, jade, tile],
          [0.62, 0.31, teal, tile],
          [1.04, 0.22, gold, metal],
          [1.13, 0.31, bronze, metal],
          [1.22, 0.56, blue, tile],
          [1.43, 0.67, gold, metal],
          [1.49, 0.675, bronze, metal],
          [1.47, 0.45, coal, tile],
          [1.35, 0.31],
        ],
        12,
        pi / 12,
      )
      for (let i = 0; i < 8; i++)
        b.place(0, 0, 0, (i * pi) / 4, () => {
          b.beam([0, 0.33, 0.41], [0, 1.145, 0.25], 0.067, 0.076, gold, metal)
          b.relief(
            0,
            1.448,
            0.666,
            [
              [-0.088, -0.08],
              [0, 0.24],
              [0.088, -0.08],
            ],
            0.072,
            honey,
            metal,
          )
        })
      b.cyl(0, 1.446, 0, 0.41, 0.057, col, light, 14)
      b.lamp(0, 1.974, 0, 5.4, col, 4.66)
      b.mark('flame', 0, 1.46, 0, s, col)
    },
    0,
    0,
    s,
  )
}
