import { pi, turn, sides, metal, tile, light } from './workshop.mjs'
import { sea, teal, blue, deep, gold, honey, bronze, brass, pearl, ice, lozenge } from './jeweler.mjs'

const { sin, cos, max, ceil } = Math
export const black = 0x10182c,
  lapis = 0x25375e,
  indigo = 0x182f52,
  cerulean = 0x247b9d,
  porcelain = 0x9fc7cd,
  periwinkle = 0x7070c7,
  opal = 0x8afbf9,
  citrine = 0xffb945,
  V = 9.6
export const nightLight = {
  sun: [-0.48, 0.672, 0.531],
  sky: [0.146, 0.279, 0.457],
  bounce: [0.151, 0.153, 0.247],
  fill: [0.052, 0.076, 0.127],
  key: [0, 0, 0],
  tide: true,
}
export function mosaic(b, x, y, z, r, face = lapis) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      b.arc(0, 0, 0, 0.817, 1, 0.173, gold, metal, 36, 0, turn, 0.031)
      b.arc(0, 0, 0.095, 0.752, 0.962, 0.143, face, tile, 36)
      b.arc(0, 0, 0.178, 0.776, 0.812, 0.058, honey, metal, 36)
      b.arc(0, 0, 0.104, 0.694, 0.743, 0.088, bronze, metal, 36)
      b.disc(0, 0, 0.124, 0.697, 0.163, deep, tile, 36)
      for (let i = 0; i < 12; i++)
        b.place(
          0,
          0,
          0,
          0,
          () => {
            lozenge(b, 0, 0.891, 0.182, 0.038, 0.073, i % 3 ? gold : opal, i % 3 ? metal : light, 0.019)
            for (const u of sides) b.disc(u * 0.122, 0.874, 0.172, 0.017, 0.019, gold, metal, 6)
          },
          0,
          (i * pi) / 6,
        )
    },
    0,
    0,
    r,
  )
}
// The ray, visible first as a motif on the closed gate, can also be seen
// swimming past the windows on either side of the gallery.
export function manta(b, x, y, z, r, body = sea) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      const tip = [
        [0.04, -0.618],
        [0.048, 0.22],
        [0.326, 0.373],
        [0.514, 0.257],
        [0.223, -0.464],
      ]
      const wing = [
        [0.238, -0.415],
        [0.339, 0.29],
        [0.889, 0.437],
        [1.212, 0.52],
        [0.948, 0.141],
      ]
      for (const k of sides) {
        const shape = (arr, c, m, d, q) =>
          b.relief(
            0,
            0,
            d,
            arr.map(([a, b]) => [k * a, b]),
            q,
            c,
            m,
            0.063,
          )
        shape(wing, honey, metal, 0.032, 0.077)
        shape(
          [
            [0.259, -0.356],
            [0.367, 0.234],
            [0.909, 0.392],
            [1.145, 0.468],
            [0.859, 0.093],
          ],
          body,
          tile,
          0.106,
          0.067,
        )
        shape(tip, gold, metal, 0.151, 0.088)
        shape(
          [
            [0.045, -0.513],
            [0.057, 0.152],
            [0.301, 0.319],
            [0.435, 0.215],
            [0.197, -0.407],
          ],
          blue,
          tile,
          0.213,
          0.073,
        )
        shape(
          [
            [0.083, 0.143],
            [0.087, 0.532],
            [0.213, 0.576],
            [0.158, 0.236],
          ],
          gold,
          metal,
          0.196,
          0.1,
        )
        b.disc(0.231 * k, 0.123, 0.259, 0.091, 0.064, teal, tile, 12)
        b.disc(0.231 * k, 0.123, 0.278, 0.055, 0.049, opal, light, 12)
        for (let i = 0; i < 3; i++) {
          const t = i * 0.076
          b.beam([0.082 * k, -0.086 - t, 0.246], [0.284 * k, -0.03 - t, 0.246], 0.026, 0.034, honey, metal)
          b.disc((0.509 + 0.152 * i) * k, 0.198 + 0.042 * i, 0.126, 0.038 - 0.006 * i, 0.01, pearl, light, 7)
        }
        b.beam([0.185 * k, -0.343, 0.18], [0.795 * k, 0.059, 0.145], 0.048, 0.057, brass, metal)
      }
      b.relief(
        0,
        0,
        0.277,
        [
          [0, 0.296],
          [0.091, 0.022],
          [0, -1.085],
          [-0.091, 0.022],
        ],
        0.091,
        brass,
        metal,
        0.164,
      )
      lozenge(b, 0, 0.033, 0.334, 0.072, 0.188, ice, light, 0.048, 0.161)
    },
    0,
    0,
    r,
  )
}
// Hanging brass jelly lanterns. All glass, crown and chains share one draw.
export function lantern(b, x, top, z, drop, r, c = pearl) {
  const h = top - drop
  b.cyl(x, h + drop / 2, z, 0.038 * r, drop + 0.27, brass, metal, 9)
  b.place(
    x,
    h,
    z,
    0,
    () => {
      b.lathe(
        0,
        0,
        0,
        [
          [0.36, 0.324, bronze, metal],
          [0.391, 0.754, gold, metal],
          [0.477, 0.741, blue, tile],
          [0.55, 0.661, gold, metal],
          [0.857, 0.152, brass, metal],
          [1.1, 0.064],
        ],
        10,
        pi / 10,
      )
      b.lathe(
        0,
        0,
        0,
        [
          [-0.622, 0.176, c, light],
          [-0.191, 0.583, c, light],
          [0.385, 0.593],
        ],
        10,
        pi / 10,
      )
      b.cyl(0, -0.172, 0, 0.631, 0.072, brass, metal, 10)
      b.cyl(0, -0.595, 0, 0.247, 0.134, gold, metal, 10)
      for (let i = 0; i < 5; i++)
        b.place(0, 0, 0, (i * turn) / 5, () => {
          b.box(0, 0.122, 0.561, 0.061, 0.693, 0.071, brass, metal)
          b.beam([0, -0.17, 0.561], [0, -0.618, 0.149], 0.055, 0.063, gold, metal)
          b.beam([0, -0.21, 0.59], [0, -0.885, 0.649], 0.034, 0.039, bronze, metal)
          lozenge(b, 0, -0.923, 0.65, 0.078, 0.185, c, light, 0.043)
        })
      lozenge(b, 0, -0.865, 0, 0.129, 0.336, c, light, 0.18)
    },
    0,
    0,
    r,
  )
  b.lamp(x, h - 0.41 * r, z, 8.157 * r, c, 5.321 * r)
  b.mark('halo', x, h, z, 3.12 * r, c)
}
export function shellPillar(b, x, z, h = 14.82, r = 1.44, base = V, tone = teal) {
  b.place(
    x,
    base,
    z,
    0,
    () => {
      const H = h / r
      b.box(0, 0.227, 0, 2.157, 0.486, 2.161, deep, tile, 0.069)
      b.box(0, 0.506, 0, 2.119, 0.161, 2.111, brass, metal, 0.028)
      b.lathe(
        0,
        0,
        0,
        [
          [0.566, 1.054, indigo, tile],
          [0.856, 0.913, bronze, metal],
          [1, 0.94, gold, metal],
          [1.069, 0.929, tone, tile],
          [1.081, 0.852, tone, tile],
          [H - 1.792, 0.777, brass, metal],
          [H - 1.653, 0.867, deep, tile],
          [H - 1.259, 1.127, bronze, metal],
          [H - 1.059, 1.27, gold, metal],
          [H - 0.917, 1.299, indigo, tile],
          [H, 1.174],
        ],
        12,
        pi / 12,
      )
      for (const y of [1.311, H - 2.087]) b.cyl(0, y, 0, 0.91, 0.076, honey, metal, 12)
      b.box(0, H - 0.261, 0, 2.934, 0.615, 2.93, blue, tile, 0.086)
      b.box(0, H - 0.635, 0, 2.672, 0.114, 2.678, gold, metal, 0.026)
      for (let j = 0; j < 12; j++)
        b.place(0, 0, 0, (j * turn) / 12, () => {
          const h = H - 3.399
          b.box(0.221, 1.329 + h * 0.5, 0.772, 0.039, h, 0.074, brass, metal, 0.012)
          lozenge(b, 0, 1.878, 0.856, 0.154, 0.447, gold, metal, 0.078, 0.084)
          lozenge(b, 0, 1.897, 0.887, 0.086, 0.321, j % 2 ? sea : opal, j % 2 ? tile : light, 0.048)
          b.beam([0, H - 1.77, 0.81], [0, H - 1.139, 1.247], 0.182, 0.044, brass, metal)
          if (j % 3 === 0) {
            const q = max(0, H - 5.52)
            b.box(0, 2.747 + q * 0.5, 0.816, 0.118, q, 0.061, sea, tile)
            b.box(0, 2.747 + q * 0.5, 0.855, 0.036, q, 0.024, ice, light)
            lozenge(b, 0, H - 2.698, 0.864, 0.167, 0.266, honey, metal, 0.074, 0.117)
          }
        })
    },
    0,
    0,
    r,
  )
}
// Rare amber and vermilion branches grow on the other side of the glass.
function coralTree(b, x, y, z, len, width, a, c, k) {
  const C = [x + len * sin(a), y + len * cos(a), z + width * sin(x * 1.166)]
  b.beam([x, y, z], C, width, 0.863 * width, c, tile)
  if (k > 0) {
    for (const f of sides)
      coralTree(
        b,
        ...C,
        len * (0.534 + b.random() * 0.431),
        width * 0.676,
        0.516 * a + f * (0.21 + 0.71 * b.random()),
        c,
        k - 1,
      )
  } else b.cyl(...C, width * 0.789, width * 1.353, pearl, light, 6)
}
export function windowBay(b, s, z, width = 14, r = 5.12) {
  const t = (-s * pi) / 2
  b.place(s * 15.91, V, z, t, () => {
    // The dark perimeter lies behind the frame and occludes the scene at
    // grazing angles. A school swims in the flooded channel beyond.
    const H = 7.301
    b.box(0, H, -1.359, width + 1.064, 15.886, 1.489, indigo, tile, 0.035, 0.59)
    for (const k of sides) {
      b.box(k * (width * 0.5 - 0.538), H, -0.074, 0.86, 14.994, 1.263, blue, tile, 0.057, 0.4)
      b.box(k * (width * 0.5 - 0.538), H, 0.591, 0.092, 14.913, 0.097, honey, metal, 0.018)
      for (const y of [1.9, 12.56]) {
        b.box(0, y, 0, width, 0.664, 0.912, teal, tile, 0.053)
        b.box(0, y - 0.045, -0.01, width, 0.248, 1.004, gold, metal, 0.034)
      }
      for (const d of [-1, 1]) {
        const a = d * k
        b.beam(
          [k * (r + 0.146), H + d * r * 0.411, 0.222],
          [k * r * 0.443, H + d * r, 0.222],
          0.467,
          0.565,
          teal,
          tile,
          0.088,
        )
        b.beam(
          [k * (r + 0.248), H + d * r * 0.466, 0.225],
          [k * r * 0.551, H + d * r, 0.225],
          0.131,
          0.61,
          gold,
          metal,
          0.018,
        )
        lozenge(b, k * r * 1.074, H + 3.896 * d, 0.23, 0.618, 1.026, bronze, metal, 0.195, 0.087)
        lozenge(b, k * r * 1.074, H + 3.896 * d, 0.408, 0.382, 0.766, a === 1 ? sea : cerulean, tile, 0.117, 0.126)
      }
    }
    b.arc(0, H, 0.057, r * 0.869, r * 1.051, 1.059, blue, tile, 44, 0, turn, 0.087)
    b.arc(0, H, 0.601, r * 0.914, r * 0.991, 0.124, gold, metal, 44, 0, turn, 0.026)
    b.arc(0, H, 0.619, r * 0.993, r * 1.013, 0.081, honey, metal, 44)
    b.arc(0, H, 0.603, r * 0.868, r * 0.898, 0.059, opal, light, 44)
    b.disc(0, H, -0.455, r * 0.927, 0.214, cerulean, tile, 48)
    for (let j = 0; j < 24; j++)
      b.place(
        0,
        H,
        0,
        0,
        () => {
          b.disc(0, r * 0.95, 0.683, 0.113, 0.087, indigo, metal, 8)
          b.disc(0, r * 0.95, 0.722, 0.069, 0.043, honey, metal, 8)
          if (j % 6 === 0) {
            b.box(0, r * 0.94, 0.719, 0.723, 1.236, 0.287, teal, tile, 0.096)
            lozenge(b, 0, r * 0.924, 0.873, 0.247, 0.386, gold, metal, 0.051, 0.085)
          }
        },
        0,
        (j * pi) / 12,
      )
    b.mark('porthole', 0, H, -0.312, r * 0.908, t)
    for (let i = -3; i <= 3; i++) {
      const u = i * r * 0.231,
        h = H - Math.sqrt((r * 0.884) ** 2 - u * u)
      coralTree(b, u, h - 0.014, 0.052, 0.341 + 0.552 * b.random(), 0.139, b.random() - 0.5, i % 2 ? 0xc5505c : blue, 3)
    }
    b.lamp(0, H - 1, 0.93, r * 2.994, 0x47e5ff, 12)
    b.mark('shaft', 0, H + 2.17, 1.53, -s * 13.024, -11.42, -4.18, 8.436, 0x28cdff, 0.23)
    b.mark('shaft', 1.946, H + 0.684, 0.837, -s * 14, -9.59, -3.648, 2.467, 0xb6ebff, 0.217)
  })
}
// Arched ceiling with long luminescent seams. The spacing changes between
// the long vault, the two tests of memory and the last circular room.
export function ceiling(b, front, back, bays = 2) {
  const n = ceil((front - back) / 3.1),
    d = (front - back) / n
  b.box(0, 25.128, (front + back) / 2, 34, 1.346, front - back + 0.06, lapis, tile, 0.102, 0.996)
  for (let i = 0; i < n; i++)
    for (const s of sides) {
      const z = front - d * (i + 0.5)
      b.box(s * 7.781, 24.307, z, 15.611, 0.477, 0.281, black, tile)
      for (const k of [4, 11.41]) lozenge(b, s * k, 24.044, z, 0.197, 0.257, brass, metal, 0.327)
    }
  for (let i = 0; i <= bays; i++) {
    const z = front + ((back - front) * i) / bays
    b.arc(0, 9.396, z, 14.285, 15.159, 0.989, blue, tile, 28, 0.152, pi - 0.152, 0.062)
    b.arc(0, 9.396, z, 14.582, 14.718, 1.049, gold, metal, 28, 0.16, pi - 0.16, 0.037)
    b.arc(0, 9.396, z, 14.489, 14.535, 1.08, ice, light, 28, 0.246, pi - 0.246)
  }
  const mid = (front + back) / 2
  for (const x of [-12, -7.98, 7.98, 12]) {
    b.box(x, 24.141, mid, 0.407, 0.711, front - back + 0.11, blue, tile, 0.072)
    b.box(x, 23.763, mid, 0.141, 0.095, front - back + 0.087, gold, metal, 0.018)
  }
}
