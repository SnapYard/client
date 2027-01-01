// The wet outer cliffs. Every ledge has lighter fresh growth at its rim
// and the hanging plants point down in shell space, through the first step.
import { tile, slate, wood, stone, metal, leaf, turn, sides } from './workshop.mjs'
import { plant, vine } from './botany.mjs'
import { gold, honey, blue, teal } from './jeweler.mjs'
const { sin, cos, min, max, ceil } = Math
const rocks = [0x516974, 0x547275, 0x46616f, 0x577c7b, 0x50707a, 0x426770, 0x3b5a64, 0x40626b]
const lightRocks = [0x6b8981, 0x588182, 0x688c8b, 0x537372]
const moss = [0x6cac44, 0x83b347, 0x71b149, 0x5e9e43, 0x508f4d, 0x92bd43]
const greens = [
  [0x0c654e, 0x168358, 0x429c4b, 0x7ab744, 0xb9d64e],
  [0x285943, 0x3b7b39, 0x608f34, 0x92bb37, 0xcddd53],
  [0x10585a, 0x047963, 0x279869, 0x45ba65, 0x93dd6a],
  [0x203f43, 0x266d49, 0x409945, 0x7dba38, 0xbfd94c],
  [0x893329, 0xc95123, 0xf07826, 0xffbd35, 0xffdc69],
]
export const choose = (b, a) => a[Math.floor(b.random() * a.length)]
export function tree(b, x, y, z, r, kind, ancient = false) {
  // Blocks in connected forks keep the strong toy silhouette at sea. Each
  // cluster has a shaded skirt, a sun-facing cap and separate new leaves.
  const pal = greens[kind ?? Math.floor(b.random() * 4)]
  const bark = 0x6e422d
  const n = ancient ? 8 : 4
  const fat = ancient ? 0.139 : 0.097
  const A = [x, y - 0.09, z],
    tilt = (b.random() - 0.5) * r * 0.196
  const B = [x + tilt * 0.3, y + r * 0.31, z],
    C = [x + tilt, y + r * 0.583, z - 0.048 * r]
  b.beam(A, B, fat * r, fat * r, bark, wood, 0.038)
  b.beam(B, C, 0.856 * fat * r, 0.819 * fat * r, 0x815236, wood, 0.023)
  const off = b.random() * turn
  for (let j = 0; j < n; j++) {
    const a = j * 2.4 + off
    const w = (ancient ? 0.33 : 0.235) * (0.862 + 0.396 * b.random()) * r
    const V = [x + sin(a) * r * 0.185, y + r * (0.578 + (0.14 * j) / n), z + cos(a) * r * 0.156]
    const end = [V[0] + sin(a) * w * 0.41, V[1] + (0.024 + 0.11 * b.random()) * r, V[2] + cos(a) * w * 0.41]
    b.beam(j % 2 ? B : C, V, r * 0.054, r * 0.044, 0x87533a, wood)
    b.beam(V, end, r * 0.038, r * 0.035, bark, wood)
    bunch(b, ...end, w, pal, ancient)
    if (ancient) {
      b.beam(
        [x + sin(a) * r * 0.23, y + 0.086, z + cos(a) * r * 0.23],
        [x, y + 0.194 * r, z],
        0.065 * r,
        0.048 * r,
        bark,
        wood,
        0.092,
      )
      if (j % 2) vine(b, end[0], end[1] + 0.02 * r, end[2] + w * 0.54, 0.32 * r, 0.022 * r)
    }
  }
  bunch(b, x + tilt, y + 0.879 * r, z - 0.063 * r, 0.34 * r, pal, true)
}
export function bunch(b, x, y, z, w, pal = choose(b, greens.slice(0, 4)), extra = false) {
  const a = b.random() * 0.71 - 0.355
  b.place(x, y, z, a, () => {
    b.box(0, -0.184 * w, 0, 1.38 * w, 0.564 * w, 1.23 * w, pal[0], leaf)
    b.box(0, 0.076 * w, 0, 1.54 * w, 0.48 * w, w, pal[1], leaf)
    b.box(0.042 * w, 0.197 * w, -0.014 * w, 1.164 * w, 0.528 * w, 1.365 * w, pal[2], leaf)
    b.box(-0.12 * w, 0.475 * w, 0.093 * w, 0.976 * w, 0.343 * w, 0.92 * w, pal[3], leaf)
    if (extra) {
      b.box(-0.19 * w, 0.667 * w, -0.046 * w, 0.42 * w, 0.109 * w, 0.52 * w, pal[4], leaf)
      b.box(0.473 * w, 0.434 * w, 0.243 * w, 0.471 * w, 0.278 * w, 0.365 * w, pal[3], leaf)
      b.box(-0.656 * w, 0.067 * w, -0.416 * w, 0.439 * w, 0.413 * w, 0.407 * w, pal[2], leaf)
      b.box(0.041 * w, 0.342 * w, -0.504 * w, 0.535 * w, 0.253 * w, 0.539 * w, pal[3], leaf)
      for (let i = 0; i < 4; i++) {
        b.place(
          0.512 * w * ((i % 2) - 0.5),
          0.561 * w,
          0.731 * w * (i > 1 ? 0.5 : -0.5),
          i * 0.645,
          () => {
            b.box(-0.084 * w, 0.125 * w, 0, 0.38 * w, 0.084 * w, 0.193 * w, pal[4], leaf)
          },
          0,
          0.38,
        )
      }
    }
  })
}
export function ledge(b, x, y, z, w, h, d, growing = true, near = false) {
  if (b.bank && w > 2 && d > 1.75) b.bank.push([...b.point(x, y - h / 2 + 0.067, z), w, h + 0.134, d])
  const rock = choose(b, near ? lightRocks : rocks)
  const r = min(0.18, w * 0.037, h * 0.072, d * 0.061)
  b.box(x, y - 0.5 * h, z, w, h, d, rock, slate, r, near ? 0.45 : 0.19, 4)
  if (!growing) return
  const grass = choose(b, moss),
    brown = choose(b, [0x524935, 0x4c5843, 0x5e5538])
  const a = min(0.378, h * 0.169)
  b.box(x, y - a * 0.49, z, w + 0.23, a, d + 0.21, brown, stone, near ? 0.058 : 0, 0, 4)
  b.box(x, y + 0.046, z, w + 0.455, a * 0.74, d + 0.44, grass, leaf, near ? 0.047 : 0, near ? 0.44 : 0.25)
  const n = ceil(w / 3.95)
  for (let k = 0; k < n; k++) {
    const u = ((k + 0.16 + 0.64 * b.random()) / n - 0.5) * w
    const s = b.random() > 0.5 ? 1 : -1
    const drop = (0.27 + 0.53 * b.random()) * h
    b.box(
      x + u,
      y - 0.392 * drop,
      z + s * d * 0.51,
      0.23 + 0.37 * b.random(),
      drop * 0.78,
      0.391,
      choose(b, moss),
      leaf,
    )
  }
}
export function crag(b, x, y, z, w, h, d, close = false) {
  const levels = max(1, Math.round(h / (close ? 2.02 : 3.41)))
  const top = y + h
  for (let i = 0; i < levels; i++) {
    const last = i === levels - 1,
      t = h / levels
    const lx = w - (last ? 0.32 : b.random() * 0.18),
      lz = d - (last ? 0.39 : b.random() * 0.24)
    const m = x + (b.random() - 0.5) * 0.37,
      n = z + (b.random() - 0.5) * 0.38
    const py = y + t * (i + 1)
    ledge(b, m, py, n, lx, t + 0.035, lz, last || b.random() > 0.716, close)
    for (const s of sides) {
      const w2 = (0.24 + 0.58 * b.random()) * w
      b.box(
        x + (w - w2) * 0.44,
        py - t * 0.59,
        z + s * d * 0.5,
        w2,
        t * 0.43,
        0.16 + 0.12 * b.random(),
        choose(b, rocks),
        slate,
        0.028,
        0,
        4,
      )
    }
  }
  const g = min(w, d)
  if (close)
    for (let i = 0; i < 3; i++)
      plant(
        b,
        x + 0.67 * w * (b.random() - 0.5),
        top + 0.062,
        z + 0.72 * d * (b.random() - 0.5),
        min(1.56, g * 0.3),
        i === 1,
        false,
        7,
      )
  return top
}
export function atEdge(b, x, y, z, w, flowers) {
  for (let j = 0; j < 3; j++) {
    const u = x + w * ((0.04 + 0.897 * b.random() + j) / 3 - 0.5)
    const l = 1.3 + b.random() * 4.8
    if (j === 0 || b.random() < 0.63) vine(b, u, y + 0.156, z + 0.19, l, 0.216 + b.random() * 0.24, j === 1 && flowers)
    else {
      const n = Math.floor(3 + b.random() * 5)
      let X = u
      for (let k = 0; k < n; k++) {
        const r = (1 - (k / n) * 0.65) * (0.4 + 0.64 * b.random())
        b.box(X, y - (k * l) / n, z, r, l / n + 0.089, r * 0.7, choose(b, moss), leaf)
        X += (b.random() - 0.5) * r * 0.73
      }
    }
  }
}
export function kettle(b, x, y, z, r = 1) {
  b.cyl(x, y + 0.22 * r, z, r * 0.71, 0.56 * r, teal, tile, 8, r * 0.9)
  b.cyl(x, y + 0.58 * r, z, r * 0.94, 0.22 * r, gold, metal, 8)
  b.cyl(x, y + 0.765 * r, z, r * 0.82, 0.3 * r, blue, tile, 8, r * 0.62)
  b.cyl(x, y + 0.985 * r, z, r * 0.68, 0.16 * r, honey, metal, 8)
  plant(b, x, y + 0.98 * r, z, r * 1.198, true, false, 11)
}
