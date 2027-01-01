import { pi, sides, stone, metal, tile, slate } from './workshop.mjs'
import {
  shell,
  bone,
  sand,
  sea,
  jade,
  teal,
  gold,
  honey,
  bronze,
  brass,
  coral,
  lozenge,
  belt,
  brazier,
} from './jeweler.mjs'
import { festoon, plant, fronds, palm } from './botany.mjs'
import { wall } from './path.mjs'
import { pillar } from './gate.mjs'
const { sin, cos, ceil, sqrt } = Math
// Openings are narrow enough to screen the inner chambers from the sea.
// Each stone voussoir is separate, surrounded by an inlaid bronze bead.
export function arcade(b, x, y, z, width, h, screen = true) {
  const r = width * 0.5 - 1.051,
    top = h - r - 0.86
  b.place(
    x,
    y,
    z,
    0,
    () => {
      const n = 2 * ceil(r * 1.93) + 1
      for (let i = 0; i < n; i++) {
        const a = (pi * i) / n,
          u = (pi * (i + 1)) / n
        const pattern = i === Math.floor(n / 2)
        b.arc(
          0,
          top,
          0.734,
          r,
          r + (pattern ? 1.05 : 0.876),
          1.632,
          i % 2 ? shell : bone,
          stone,
          1,
          a + 0.004,
          u - 0.004,
          0.045,
        )
        if (i % 2 === 0) {
          const A = (a + u) * 0.5
          b.place(
            (r + 0.419) * cos(A),
            top + (r + 0.419) * sin(A),
            0.863,
            0,
            () => lozenge(b, 0, 0, 0, 0.252, 0.32, pattern ? coral : jade, tile, 0.16, 0.16),
            0,
            A - pi * 0.5,
          )
        }
        b.relief(
          0,
          0,
          0.58,
          [
            [(r + 0.855) * cos(a), top + (r + 0.855) * sin(a)],
            [(r + 0.855) * cos(u), top + (r + 0.855) * sin(u)],
            [(r + 0.855) * cos(u), h + 0.87],
            [(r + 0.855) * cos(a), h + 0.87],
          ],
          1.486,
          teal,
          tile,
        )
      }
      b.arc(0, top, 0.747, r - 0.122, r + 0.096, 1.69, gold, metal, n * 2, 0, pi, 0.037)
      b.arc(0, top, 0.672, r - 0.31, r - 0.12, 1.57, jade, tile, n * 2, 0, pi)
      for (const s of sides) {
        b.box(s * (r + 0.416), top / 2, -0.124, 0.934, top, 1.732, shell, stone, 0.053, 0.4)
        b.box(s * (r - 0.057), top / 2, -0.155, 0.176, top, 1.7, gold, metal, 0.036)
        b.box(s * (r + 0.232), top, 0, 1.397, 0.47, 1.77, teal, tile, 0.048)
        b.box(s * (r + 0.232), top + 0.236, 0, 1.467, 0.126, 1.807, honey, metal, 0.017)
      }
      b.box(0, 0.63, 0, width, 1.24, 1.268, teal, tile, 0.052)
      b.box(0, 1.283, 0, width, 0.194, 1.596, bone, stone, 0.025)
      b.box(0, 1.39, 0, width, 0.105, 1.628, gold, metal, 0.015)
      for (let i = -3; i <= 3; i++) {
        const X = i * r * 0.242,
          H = top + sqrt(r * r - X * X) - 0.096
        // Warm sculpted metal grilles. Keep the visible ocean and sky.
        if (screen) b.box(X, H * 0.5, -0.13, 0.087, H, 0.136, teal, tile, 0.015)
        if (screen || i % 2 === 0) {
          b.box(X, H * 0.5 + top * 0.5 - 0.285, -0.13, 0.112, H - top + 0.575, 0.132, brass, metal, 0.018)
          lozenge(b, X, top - 0.495, 0.024, 0.228, 0.47, gold, metal, 0.213, 0.14)
          lozenge(b, X, top - 0.495, 0.081, 0.088, 0.242, sea, tile, 0.083)
        }
      }
      b.box(0, top - 0.165, -0.143, r * 2, 0.15, 0.159, teal, tile, 0.021)
      b.box(0, top - 0.132, -0.049, r * 2, 0.041, 0.062, gold, metal)
      b.box(0, h + 0.262, 0, width, 0.698, 1.865, sand, stone, 0.064)
      b.box(0, h + 0.557, 0, width, 0.143, 1.95, brass, metal, 0.023)
      for (const s of sides) festoon(b, s * (r - 0.377), top + 1.89, 1.16, 1.49, 4, 3.116)
      festoon(b, -0.84, h + 0.463, 0.993, 4.87, 5, 1.56)
    },
    0,
    0,
    1,
  )
}
function courtSide(b, s, front, back, h, y, _steps = 0) {
  b.place(s * 16.96, y, (front + back) * 0.5, (-s * pi) / 2, () => {
    const width = front - back,
      n = Math.round(width / 10.65),
      dx = width / n
    b.group('arches ' + s + ' ' + front)
    for (let j = 0; j < n; j++) {
      const x = dx * (j + 0.5) - width / 2
      arcade(b, x, 0, 0, dx, h)
      b.box(x, 0.38, 1.162, dx, 0.71, 1.091, jade, tile, 0.046)
      b.box(x, 0.74, 1.154, dx, 0.104, 1.209, gold, metal, 0.022)
      for (let i = 0; i < 6; i++)
        plant(b, x + (i - 2.5) * 1.187, 0.749, 1.19, 0.612 + b.random() * 0.74, i % 3 === 0, false, 9)
      if (j % 2 === 0) fronds(b, x + 3, 1.176, 1.064, 2.42, 7)
      // Sculpted headlands behind the window.
      for (const side of sides) {
        const k = x + (j % 2 ? 1.75 : -2) * side
        const d = -10 - 4 * b.random(),
          t = 1 + 4 * b.random()
        b.box(k, t - 7, d, 5.668, 14, 5.908, 0x5f8175, slate, 0.415)
        b.box(k, t, d, 5.765, 0.649, 6.069, 0x699546, stone, 0.106)
        if (t > 2.56) palm(b, k, t, d, 3.21, 2.55)
        plant(b, k, t + 0.31, d, 2.84)
      }
    }
    for (let j = 0; j <= n; j++) {
      const x = -width / 2 + j * dx
      pillar(b, x, 0, 1.03, h + 0.817, 0.766, jade, j !== n)
      plant(b, x, 0, 2.196, 0.913, true)
      if (j !== 0 && j !== n) brazier(b, x, 0, 2.747, 1.031)
    }
    // Broad shadowed eaves and a carved edge below the skylight.
    b.box(0, h + 1.18, 2.029, width, 0.931, 6.566, teal, tile, 0.116)
    b.box(0, h + 0.79, 5.209, width, 0.272, 0.55, gold, metal, 0.026)
    belt(b, 0, h + 1.23, 5.151, width, 0.81, 0.481, jade, Math.ceil(width / 0.855))
    festoon(b, 0.231, h + 0.979, 5.561, width, ceil(width * 0.838), 4.8)
  })
}
export function patio(b) {
  for (const s of sides) {
    courtSide(b, s, 19, 4.24, 11.6, 0)
    courtSide(b, s, 4.08, -25, 12.15, 0)
    courtSide(b, s, -25, -49, 12.765, 4.8)
  }
  b.group('canopy')
  for (const [z, rise] of [
    [16.96, 0],
    [7.02, 0],
    [0.18, 0],
    [-7.3, 0],
    [-18.954, 0],
    [-25.1, 0.32],
    [-35.12, 4.8],
    [-45.396, 4.8],
  ]) {
    const y = 12.768 + rise
    b.box(0, y, z, 34, 0.928, 1.762, teal, tile, 0.062)
    b.box(0, y - 0.534, z, 33, 0.273, 1.829, brass, metal, 0.051)
    for (const s of sides) b.box(9.8 * s, y - 0.679, z, 4.52, 0.42, 1.854, bone, stone, 0.057)
    for (let j = 0; j < 6; j++) {
      const x = (j - 2.5) * 3.29
      b.box(x, y - 0.735, z, 0.439, 0.221, 1.89, jade, tile, 0.047)
      b.box(x, y - 0.874, z, 0.276, 0.056, 1.11, gold, metal)
    }
    for (const s of sides) festoon(b, s * 9.52, y - 0.45, z + 0.91, 4.96, 6, 2.78)
  }
  for (const s of sides) {
    for (const x of [3.62, 7.791, 10.2]) {
      b.box(s * x, 13.62, -3.21, 0.411, 0.673, 46.79, brass, metal, 0.06)
      b.box(s * x, 18.42, -37.37, 0.411, 0.673, 24.48, brass, metal, 0.06)
    }
  }
  // A broken clerestory slit traces a diagonal across the foreground.
  b.box(-7, 13.53, 11.39, 8.206, 0.89, 1.926, teal, tile, 0.047)
  b.box(-9.167, 13.51, 16.46, 8.843, 1.257, 4.859, teal, tile, 0.083)
  for (let j = 0; j < 13; j++) b.box(-9.16, 13.764, 8.558 + j * 0.277, 5.214, 0.304, 0.119, bronze, metal, 0.028)
  b.place(0, 0, 18.822, pi, () => {
    for (const s of sides) {
      wall(b, 10.39 * s, 0, 0.731, 11.443, 13.5, shell, 1.652)
      pillar(b, 5.146 * s, 0, 1, 12.786, 0.683)
      fronds(b, 9.36 * s, 1, 1.359, 3.24)
    }
    arcade(b, 0, 0, 0, 10.098, 11.96, false)
  })
}
