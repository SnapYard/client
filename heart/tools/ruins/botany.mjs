import { pi, turn, sides, leaf, wood, tint } from './workshop.mjs'
import { coral } from './jeweler.mjs'
const { sin, cos } = Math
export const canopy = [0x327044, 0x589f42, 0x9dbe43, 0x419754, 0x1c7852, 0x347d46, 0x6bad48]
const newGrowth = [0xb8dc5d, 0x86c148, 0x81bf3a, 0xe4de66]
const shadow = [0x105c49, 0x0b523e, 0x398739, 0x275a45]
function blade(b, A, B, C, width, col) {
  const mid = [(A[0] + B[0] * 2 + C[0]) * 0.25, (A[1] + B[1] * 2 + C[1]) * 0.25, (A[2] + B[2] * 2 + C[2]) * 0.25]
  const tip = [mid[0], mid[1] + width * 0.58, mid[2] + width * 0.4]
  for (const s of sides) {
    const side = [mid[0] + width * s, mid[1], mid[2]]
    for (const pts of [
      [A, side, tip],
      [C, tip, side],
    ]) {
      if (s === -1) pts.reverse()
      b.face(pts, s === -1 ? col : tint(col, 0.87), leaf)
      b.face(pts.reverse(), tint(col, 0.86), leaf)
    }
  }
}
export function plant(b, x, y, z, r, bloom = false, dark = false, n = 12) {
  const pal = dark ? shadow : canopy
  for (let i = 0; i < n; i++) {
    const l = r * (0.68 + 0.56 * b.random()),
      k = i / n
    b.place(x, y, z, i * 2.399, () => {
      blade(
        b,
        [0, 0, 0],
        [0.085 * l, (0.44 + k * 0.73) * l, 0.38 * l],
        [0.192 * l, (0.25 + k * 0.87) * l, (1 - 0.65 * k) * l],
        l * (0.116 + 0.059 * b.random()),
        pal[Math.floor(b.random() * pal.length)],
      )
    })
  }
  if (bloom) {
    for (let i = 0; i < 6; i++)
      b.place(x, y + 0.6 * r, z, (i * turn) / 6, () => {
        blade(b, [0, 0, 0], [0, r * 0.48, 0.24 * r], [0, r * 0.49, r * 0.515], 0.16 * r, i % 2 ? 0xff843e : 0xe83835)
        blade(
          b,
          [0, 0.2 * r, 0],
          [0, 0.48 * r, 0.13 * r],
          [0, 0.665 * r, 0.26 * r],
          0.116 * r,
          i % 2 ? 0xffc432 : 0xffb447,
        )
      })
  }
}
export function fronds(b, x, y, z, r, n = 8) {
  for (let i = 0; i < n; i++) {
    const l = r * (0.76 + b.random() * 0.39),
      t = 0.6 * (i % 3) + 0.19
    b.place(x, y, z, 2.4 * i, () => {
      const point = u => [0, l * (u * (1.32 + t * 0.5) - 1.286 * u * u), l * u]
      for (let j = 0; j < 6; j++) {
        const u = j / 6,
          v = (j + 1) / 6
        const A = point(u),
          C = point(v)
        b.beam(A, C, 0.039 * r, 0.043 * r, 0x799f45, leaf)
        for (const s of sides) {
          const w = l * (0.2 + 0.06 * Math.sin(u * pi)) * (1 - 0.64 * u)
          const B = [w * s, A[1] - 0.16 * l, A[2] + 0.24 * l]
          const D = [w * s * 0.93, A[1] - 0.16 * l, A[2] + 0.12 * l]
          const p = [A, C, B, D]
          if (s < 0) p.reverse()
          const col = canopy[(i + (j % 2)) % canopy.length]
          b.face(p, col, leaf)
          b.face(p.reverse(), tint(col, 0.76), leaf)
        }
      }
    })
  }
}
export function palm(b, x, y, z, height, r) {
  const stem = t => [x + sin(t * 1.8) * 0.17 * height, y + t * height, z - 0.13 * height * t]
  for (let i = 0; i < 10; i++) {
    const s = 0.083 * height * (1 - (0.38 * i) / 10)
    b.beam(stem(i * 0.1), stem((i + 1) * 0.1), s, s, i % 2 ? 0x905733 : 0xad6a3b, wood, 0.033)
  }
  fronds(b, ...stem(1), r, 10)
}
export function vine(b, x, y, z, l, r = 0.22, flower = false) {
  const pal = b.random() > 0.43 ? canopy : newGrowth
  const n = Math.ceil(l / (r * 1.42)),
    phase = b.random() * turn
  const p = i => [x + Math.sin(phase + i * 0.47) * r * 0.63, y - (i / n) * l, z + r * 0.42 * cos(phase + i * 0.67)]
  for (let i = 0; i < n; i++) {
    const [a, h, d] = p(i),
      s = i % 2 ? 1 : -1
    b.beam(p(i), p(i + 1), 0.138 * r, 0.14 * r, 0x46713b, leaf)
    const u = (1 - (0.38 * i) / n) * r * (0.83 + b.random() * 0.4)
    const face = [
      [a, h, d],
      [a + s * u * 1.28, h - u * 0.28, d + u * 0.32],
      [a + s * u * 1.7, h - u * 1.85, d + 0.3 * u],
      [a + s * 0.1 * u, h - u * 1.05, d + u * 0.62],
    ]
    const c = flower && i % 5 === 2 ? coral : pal[Math.floor(b.random() * pal.length)]
    if (s > 0) face.reverse()
    b.face(face, c, leaf)
    b.face(face.reverse(), tint(c, 0.8), leaf)
  }
}
export function festoon(b, x, y, z, w, n = 9, l = 3) {
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + w * b.random()
    const len = (0.24 + 0.8 * b.random()) * l
    vine(b, a, y, z + 0.34 * b.random(), len, 0.13 + b.random() * 0.153, i % 4 === 0)
    if (i % 3 === 2) plant(b, a, y - 0.25, z + 0.079, 0.44 + 0.46 * b.random(), i % 5 === 2, false, 7)
  }
}
