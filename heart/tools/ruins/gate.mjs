import { pi, turn, sides, stone, metal, tile, glass, light } from './workshop.mjs'
import {
  shell,
  bone,
  sand,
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
  red,
  coral,
  fire,
  lozenge,
  seal,
  keyIcon,
  plume,
  jewel,
  sunDisc,
  fan,
  belt,
  brazier,
} from './jeweler.mjs'
import { vine, festoon, plant, fronds } from './botany.mjs'
import { mammoth } from './climb.mjs'
import { wall } from './path.mjs'
import { doors } from '../../sim/trials.mjs'

// A mechanical kingfisher guards the mouth of the key drain.
// The faces are purposefully broad so they read past the mobile controls.
export function fisher(b, x, y, z, s = 1, angle = 0, palette = [teal, sea, jade]) {
  const [base, cap, wing] = palette
  b.place(
    x,
    y,
    z,
    angle,
    () => {
      b.lathe(
        0,
        0,
        0,
        [
          [0, 1.01, deep, tile],
          [0.23, 1, gold, metal],
          [0.36, 0.97, teal, tile],
          [0.74, 0.76, gold, metal],
          [0.83, 0.82],
        ],
        8,
        pi / 8,
      )
      for (const d of sides) {
        for (let j = -1; j <= 1; j++)
          b.box(0.343 * d + j * 0.163, 0.89, 0.48, 0.145, 0.21, 0.71 - 0.117 * Math.abs(j), gold, metal, 0.053)
        b.box(0.352 * d, 1, 0, 0.28, 0.56, 0.31, bronze, metal, 0.057)
      }
      b.lathe(
        0,
        1.14,
        0,
        [
          [0, 0.56, wing, tile],
          [0.45, 0.78, base, tile],
          [1.35, 0.89, cap, tile],
          [1.7, 0.71, teal, tile],
          [1.95, 0.49],
        ],
        10,
        pi / 10,
        0.88,
      )
      b.place(0, 1.8, 0.62, 0, () => {
        b.relief(
          0,
          0,
          0.101,
          [
            [-0.61, 0.52],
            [-0.41, -0.48],
            [0, -0.82],
            [0.41, -0.48],
            [0.61, 0.52],
          ],
          0.28,
          bone,
          stone,
          0.12,
        )
        b.relief(
          0,
          0,
          0.179,
          [
            [-0.478, 0.49],
            [0, -0.267],
            [0.478, 0.49],
          ],
          0.096,
          gold,
          metal,
          0.11,
        )
        jewel(b, 0, 0.22, 0.193, 0.226, coral, 1.16)
      })
      for (const d of sides) {
        b.place(0.76 * d, 2.4, 0.045, d * 1.18, () => {
          for (let i = 0; i < 4; i++)
            plume(
              b,
              -d * (i - 0.83) * 0.276,
              -i * 0.083,
              -0.077 * i,
              0.371,
              1.04 + i * 0.237,
              pi - d * (0.27 + i * 0.11),
              [jade, cap, teal, jade][i],
              true,
            )
          b.disc(0, 0, 0.09, 0.38, 0.38, cap, tile, 12)
          jewel(b, 0, 0, 0.113, 0.296, teal)
        })
      }
      b.cyl(0, 2.566, 0, 0.83, 0.17, gold, metal, 12, 0.893)
      b.box(0, 3.23, 0.02, 1.74, 1.33, 1.48, base, tile, 0.234)
      b.box(0, 3.873, -0.03, 1.838, 0.37, 1.427, cap, tile, 0.129)
      b.box(0, 3.03, 0.611, 1.49, 0.688, 0.417, bone, stone, 0.14)
      for (const d of sides) {
        b.place(0.8 * d, 3.376, 0.303, d * 1.095, () => {
          b.disc(0, 0, 0.201, 0.429, 0.309, deep, tile, 16)
          b.arc(0, 0, 0.235, 0.275, 0.414, 0.146, gold, metal, 16, 0, turn, 0.034)
          b.disc(0, 0, 0.245, 0.276, 0.143, ice, light, 16)
          b.disc(-0.031 * d, 0, 0.266, 0.164, 0.091, night, glass, 16)
          b.disc(0.017 * d, 0.092, 0.277, 0.053, 0.016, bone, light, 8)
          b.box(0, 0.38, 0.149, 1.1, 0.149, 0.322, honey, metal, 0.05)
        })
        for (let i = 0; i < 3; i++)
          plume(
            b,
            d * (0.26 + 0.174 * i),
            3.866,
            -0.423,
            0.27,
            0.695 - i * 0.105,
            -d * (i * 0.226 + 0.215),
            [coral, red, fire][i],
          )
      }
      b.relief(
        0,
        3.78,
        0.757,
        [
          [-0.622, 0.192],
          [0.624, 0.192],
          [0, -0.665],
        ],
        0.28,
        gold,
        metal,
        0.105,
      )
      lozenge(b, 0, 3.733, 0.856, 0.168, 0.19, red, glass, 0.104, 0.18)
      // Faceted tapered beak with a dark seam between the upper and lower jaw.
      const A = [-0.443, 2.916, 0.66],
        B = [0.443, 2.916, 0.66],
        T = [0, 3.287, 0.691],
        end = [0, 2.839, 1.998]
      b.face([A, end, T], honey, metal)
      b.face([T, end, B], gold, metal)
      b.face([A, B, end], bronze, metal)
      b.box(0, 2.86, 1, 0.57, 0.095, 0.95, deep, tile, 0.047)
      const C = [-0.345, 2.839, 0.66],
        D = [0.345, 2.839, 0.66],
        G = [0, 2.655, 0.713],
        tip = [0, 2.821, 1.805]
      b.face([G, tip, C], brass, metal)
      b.face([D, tip, G], brass, metal)
      b.face([C, tip, D], gold, metal)
    },
    0,
    0,
    s,
  )
}
export function pillar(b, x, y, z, h, r, accent = jade, detail = true) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.box(0, 0.23, 0, 2.84, 0.46, 2.84, teal, tile, 0.066)
      b.box(0, 0.513, 0, 2.72, 0.16, 2.72, honey, metal, 0.034)
      b.lathe(
        0,
        0,
        0,
        [
          [0.57, 1.36, accent, tile],
          [0.74, 1.36, bronze, metal],
          [0.91, 1.17, shell, stone],
          [1.14, 1.09, accent, tile],
          [1.71, 0.964, gold, metal],
          [1.86, 0.98, shell, stone],
          [h / r - 2.31, 0.844, gold, metal],
          [h / r - 2.21, 0.905, accent, tile],
          [h / r - 1.69, 1.05, teal, tile],
          [h / r - 1.3, 1.34, gold, metal],
          [h / r - 1.15, 1.38, accent, tile],
          [h / r - 0.59, 1.4, bronze, metal],
          [h / r - 0.46, 1.54],
        ],
        16,
        pi / 16,
      )
      if (detail)
        for (let j = 0; j < 12; j++)
          b.place(0, 0, 0, (turn * j) / 12, () => {
            b.beam([0, 1.859, 0.955], [0, h / r - 2.31, 0.826], 0.155, 0.111, bone, stone, 0.028)
            plume(b, 0, 1.525, 1.007, 0.35, 0.78, 0, sea, true, true)
            plume(b, 0, h / r - 1.335, 1.239, 0.46, 1.124, pi, mint, true, true)
            lozenge(b, 0, h / r - 0.846, 1.41, 0.155, 0.227, gold, metal, 0.068)
          })
      b.box(0, h / r - 0.25, 0, 3.036, 0.51, 3.036, sand, stone, 0.095)
      b.box(0, h / r - 0.08, 0, 3.162, 0.164, 3.162, accent, tile, 0.028)
    },
    0,
    0,
    r,
  )
}
export function icon(b, x, y, z, r, i) {
  seal(b, x, y, z, r)
  if (i === 0) keyIcon(b, x, y, z + 0.078, r)
  else if (i === 1)
    b.place(
      x,
      y,
      z + 0.055,
      0,
      () => {
        for (const s of sides) {
          b.relief(
            0,
            0,
            0.12,
            [
              [0, 0.47],
              [0.41 * s, 0.224],
              [0, 0],
            ],
            0.084,
            pearl,
            metal,
          )
          b.relief(
            0,
            0,
            0.12,
            [
              [0, 0],
              [s * 0.41, 0.224],
              [s * 0.41, -0.215],
              [0, -0.47],
            ],
            0.084,
            s === 1 ? brass : gold,
            metal,
            0.09,
          )
        }
        for (let j = 0; j < 3; j++)
          for (const s of sides)
            b.box(s * (0.533 - 0.037 * j), -0.09 - 0.073 * j, 0.04, 0.104, 0.041, 0.064, honey, metal)
      },
      0,
      0,
      r,
    )
  else {
    fan(b, x, y - 0.265 * r, z + 0.074, r * 0.705, 9, pi * 0.48)
    sunDisc(b, x, y - 0.1 * r, z + 0.137, 0.362 * r)
  }
}
export function gateway(b, i) {
  const { y: Y, z: Z, h, w } = doors[i],
    r = w * 0.5
  const accent = [jade, 0x2c717e, 0x41537b][i]
  b.group('portal' + i)
  b.place(0, Y, Z, 0, () => {
    for (const s of sides) {
      const X = r + 3.15
      wall(b, s * (16 + r) * 0.5, 0, 1, 16 - r, h + 4, sand, 1.46, 2.48)
      // The door runners sit over the real edges. Keep the tips clear of the inside passage.
      b.box(s * (r + 0.32), h * 0.53, 1.38, 0.66, h * 1.06, 1.26, teal, tile, 0.075, 1)
      b.box(s * (r + 0.334), h * 0.51, 2.014, 0.32, h * 1.034, 0.107, gold, metal, 0.035)
      for (let j = 0; j < 6; j++)
        b.box(s * (r + 0.33), 0.86 + (h * j) / 6, 2.068, 0.22, 0.924, 0.085, deep, tile, 0.024)
      b.box(X * s, h * 0.5, 1.33, 4.59, h, 0.875, blue, tile, 0.091, 1)
      b.box(X * s, h * 0.5, 1.812, 3.82, h - 0.58, 0.146, accent, tile, 0.06)
      for (const f of sides) {
        b.box((X + 2.032 * f) * s, h * 0.5, 1.835, 0.131, h, 0.18, gold, metal, 0.032)
        b.box((X + 1.89 * f) * s, h * 0.5, 1.869, 0.046, h, 0.158, honey, metal)
      }
      fan(b, s * X, h * 0.362, 1.96, 3.05, 13, pi * 0.24, [mint, teal, sea, teal, red])
      b.box(X * s, 0.328, 2.16, 4.88, 0.64, 2.68, teal, tile, 0.119)
      belt(b, X * s, 0.852, 2.126, 4.53, 0.426, 2.44, accent, 8)
      b.box(X * s, 1.156, 2.126, 4.415, 0.177, 2.358, shell, stone, 0.048)
      if (i === 1) mammoth(b, X * s, 1.243, 2.374, 1.204, -s * 0.256)
      else fisher(b, X * s, 1.243, 2.374, 1.075, -0.42 * s, i === 0 ? undefined : [accent, sea, blue])
      belt(b, X * s, h - 1.33, 1.64, 4.655, 0.79, 0.96, accent, 9, true)
      b.box(X * s, h - 0.715, 1.65, 4.65, 0.426, 1.02, shell, stone, 0.051)
      pillar(b, (r + 6.83) * s, 0, 1.631, h + 1.234, 0.846, accent)
      for (const k of [0, 1]) {
        const a = (r + 1 + k * 4.64) * s
        brazier(b, a, 0, 3.853, k ? 0.95 : 1.09)
        plant(b, a + 0.757 * s, 0, 3.74, 0.72, !k)
      }
      plant(b, s * (X + 1.84), 1.24, 2.33, 0.85, true)
      plant(b, s * (X - 1.69), 1.24, 2.45, 0.63)
      fronds(b, s * 14.75, 1, 2.26, 3, 7)
      festoon(b, s * 11, h + 1.11, 2.6, 9, 14, 4.7)
      for (let k = 0; k < 5; k++)
        vine(b, s * (r + 0.66 + k * 0.27), h + 0.39, 2.56, 1.34 + b.random() * 2.68, 0.23, k === 2)
      // Tapered stone brackets carry a broad cornice.
      for (let j = 0; j < 4; j++)
        b.box(
          s * (r - 0.22 * j),
          h - 0.85 + 0.305 * j,
          0.77,
          0.62 + 0.435 * j,
          0.304,
          2.6,
          j % 2 ? bone : gold,
          j % 2 ? stone : metal,
          0.039,
        )
    }
    b.box(0, h + 0.24, 0, 32, 0.448, 4.48, shell, stone, 0.08)
    belt(b, 0, h + 1, 0.15, 32, 1.125, 4.45, accent, 36, true)
    b.box(0, h + 1.82, 0, 33, 0.61, 5.145, sand, stone, 0.077)
    b.box(0, h + 2.236, 0, 33.44, 0.26, 5.446, gold, metal, 0.052)
    b.box(0, h + 2.57, 0, 32, 0.44, 5.163, teal, tile, 0.06)
    b.box(0, h + 4.62, -1.12, 32, 4.6, 1.12, teal, tile, 0.085, 1)
    for (const s of sides)
      for (let j = 0; j < 8; j++)
        plume(
          b,
          s * (j * 0.645 + 1.35),
          h + 1.03 - j * 0.065,
          2.807,
          0.812,
          3.35 - 0.28 * j,
          -s * (0.598 + 0.073 * j),
          j % 3 ? sea : red,
        )
    icon(b, 0, h + 0.847, 3.115, 1.88, i)
    festoon(b, -4, h + 2.7, 2.86, 3.6, 7, 1.43)
    for (let j = 0; j < 16; j++) plant(b, j * 2 - 15, h + 2.616, 2.23, 1.2 + (j % 3) * 0.51, j % 3 === 1, false, 8)
    // Room-facing back elevation.
    b.place(0, 0, 0, pi, () => {
      for (const s of sides) {
        pillar(b, s * (r + 1.35), 0, 1.83, h + 0.32, 0.784, accent, false)
        wall(b, s * (r + 5.628), 0, 1.662, 6.353, h, bone, 1.54, 0.47)
        belt(b, s * (r + 5.628), 1.69, 1.855, 6.65, 0.55, 0.55, accent, 8)
        plant(b, s * (r + 2.6), 0, 2.89, 1.5, true)
        festoon(b, s * 9, h + 0.607, 2.33, 8, 10, 4)
      }
      belt(b, 0, h + 0.822, 2.159, 32, 1.44, 0.84, accent, 30)
    })
  })
  b.group('gate' + i, { movable: true })
  // Geometry is relative to the portcullis origin. The lower gap is exactly the
  // collider's opening and remains available when the key plate slides up.
  const n = 2 * Math.round(r / 0.457)
  for (let k = 0; k <= n; k++) {
    const x = (k / n - 0.5) * (w - 0.28)
    const y0 = i === 0 && Math.abs(x) < 0.61 ? 0.768 : 0.023
    b.box(x, (h + y0) * 0.5, 0, 0.145, h - y0, 0.293, teal, tile, 0.029)
    b.box(x, (h + y0) * 0.5, 0.142, 0.044, h - y0 - 0.1, 0.023, brass, metal)
    for (const j of [0, 1]) {
      const u = j ? h - 0.414 : y0 + 0.436
      b.box(x, u, 0, 0.204, 0.249, 0.357, gold, metal, 0.038)
      b.box(x, u, 0.188, 0.171, 0.078, 0.064, blue, tile)
    }
    if (k % 2 === 0 && Math.abs(x) > 1.52) {
      const y = 3.19 + 0.283 * Math.cos(x * 1.55)
      lozenge(b, x, y, 0.23, 0.205, 0.575, gold, metal, 0.15, 0.146)
      lozenge(b, x, y, 0.288, 0.117, 0.327, jade, tile, 0.045)
    }
  }
  for (const s of sides) {
    const mid = i === 0 ? 0.636 : 0,
      dx = r - mid
    b.box((s * (r + mid)) / 2, 0.184, 0, dx, 0.338, 0.624, blue, tile, 0.064)
    b.box((s * (r + mid)) / 2, 0.282, 0.315, dx, 0.085, 0.093, gold, metal, 0.012)
  }
  if (i === 0) {
    for (const s of sides) {
      b.box(0.692 * s, 0.43, 0.216, 0.241, 0.856, 0.51, bronze, metal, 0.047)
      b.box(0.686 * s, 0.439, 0.49, 0.135, 0.872, 0.072, honey, metal, 0.016)
      lozenge(b, 0.694 * s, 0.463, 0.538, 0.056, 0.13, fire, light)
    }
    b.box(0, 0.859, 0.143, 1.605, 0.217, 0.593, gold, metal, 0.052)
    b.box(0, 0.794, 0.426, 1.249, 0.066, 0.066, pearl, light, 0.012)
  }
  const cy = i ? 3.778 : 2.666
  for (const y of [cy, h - 0.574]) {
    b.box(0, y, 0.158, w, 0.328, 0.355, blue, tile, 0.046)
    for (const s of sides) b.box(0, y + s * 0.174, 0.303, w, 0.08, 0.117, gold, metal, 0.015)
    for (let j = -4; j <= 4; j++) lozenge(b, (j * r) / 5, y, 0.39, 0.103, 0.106, mint, glass, 0.061, 0.18)
  }
  icon(b, 0, cy, 0.652, 1.409, i)
  for (const s of sides)
    for (let j = 0; j < 4; j++)
      plume(
        b,
        s * (1.15 + j * 0.556),
        cy + 0.146,
        0.522,
        0.405,
        1.497 - 0.209 * j,
        -s * (0.658 + 0.143 * j),
        [red, sea, mint, gold][j],
      )
}
