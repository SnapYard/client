import { stone, metal, tile, tint, pi, turn, sides } from './workshop.mjs'
import { shell, bone, mint, sea, jade, teal, gold, honey, pearl, lozenge } from './jeweler.mjs'
const { min, ceil } = Math
// The inlaid stonework is only a few millimeters proud of the walking surface.
export function rosette(b, x, y, z, r, n, base = jade, main = gold, code = 0) {
  b.place(
    x,
    y,
    z,
    0,
    () => {
      const flat = (i, c) =>
        b.arc(0, 0, 0.002 + i * 0.001, r * (0.994 - 0.06 * i), r * (1.02 - 0.06 * i), 0.013, c, code + metal, 48)
      b.disc(0, 0, 0.0001, r, 0.024, base, code + tile, 48)
      flat(0, main)
      flat(1, honey)
      flat(3, main)
      b.arc(0, 0, 0.009, 0.266 * r, 0.3 * r, 0.016, main, code + metal, 36)
      b.disc(0, 0, 0.013, 0.24 * r, 0.016, teal, code + tile, 32)
      for (let i = 0; i < n; i++) {
        const ang = (i * turn) / n,
          u = r * 0.83 * Math.sin(pi / n)
        b.place(
          0,
          0,
          0.012,
          0,
          () => {
            const col = i % 2 ? bone : main
            b.face(
              [
                [0, 0.278 * r, 0],
                [u * 0.64, 0.447 * r, 0],
                [0, 0.786 * r, 0],
                [-u * 0.64, 0.447 * r, 0],
              ],
              col,
              code + metal,
            )
            b.face(
              [
                [0, 0.278 * r, 0.001],
                [u * 0.64, 0.447 * r, 0.001],
                [0, 0.786 * r, 0.001],
              ],
              tint(col, 0.76),
              code + metal,
            )
            lozenge(b, 0, 0.885 * r, 0.002, u * 0.26, r * 0.041, i % 2 ? mint : honey, code + tile, 0)
          },
          0,
          ang,
        )
      }
      for (const a of [0, pi / 2])
        b.place(0, 0, 0, 0, () => lozenge(b, 0, 0, 0.017, r * 0.05, r * 0.206, pearl, code + metal, 0), 0, a)
    },
    -pi / 2,
  )
}
export function floor(b, name, x0, x1, z0, z1, y, opts = {}) {
  const {
    dark = false,
    color,
    step = 1.7,
    samples = 13,

    runner = 3.28,

    medallion = null,
  } = opts
  const w = x1 - x0,
    d = z1 - z0
  const plane = b.plane(x0, y, z0, w, d, samples)
  b.group(name, { floor: plane >> 4 })
  const base = dark ? 0x243847 : 0x9a896f
  const stoneColor = color ?? (dark ? 0x4a6876 : 0xf0dcb6)
  b.box(x0 + w * 0.5, y - 0.285, z0 + d * 0.5, w, 0.512, d, base, plane + stone)
  const nz = ceil(d / step),
    dz = d / nz
  for (let j = 0; j < nz; j++) {
    let x = x0
    while (x < x1 - 0.001) {
      const l = min(x1 - x, x === x0 && j % 2 ? 0.5 * step : step)
      b.box(
        x + l * 0.5,
        y - 0.035,
        z0 + dz * (j + 0.5),
        l - 0.009,
        0.07,
        dz - 0.009,
        tint(stoneColor, 0.935 + b.random() * 0.081),
        plane + stone,
        0.016,
        0,
        4,
      )
      x += l
    }
  }
  if (runner) {
    for (const s of sides) {
      const x = runner * s,
        z = (z1 + z0) * 0.5
      b.box(x, y + 0.002, z, 0.74, 0.016, d, teal, plane + tile, 0, 0, 4)
      for (const t of sides) {
        b.box(x + 0.342 * t, y + 0.011, z, 0.052, 0.012, d, gold, plane + metal)
        b.box(x + 0.215 * t, y + 0.011, z, 0.019, 0.012, d, honey, plane + metal)
        b.box(x + 0.423 * t, y + 0.002, z, 0.032, 0.013, d, teal, plane + tile)
      }
      for (let i = 0; i < nz * 2; i++) {
        const pos = z0 + (i + 0.5) * dz * 0.5
        b.place(
          x,
          y + 0.012,
          pos,
          0,
          () => {
            lozenge(b, 0, 0, 0, 0.156, 0.295, i % 2 ? sea : gold, plane + metal, 0)
            lozenge(b, 0, 0, 0.002, 0.078, 0.148, i % 2 ? teal : jade, plane + tile, 0)
            for (const s of sides)
              b.face(
                [
                  [s * 0.182, -0.19, 0.001],
                  [s * 0.069, -0.353, 0.001],
                  [s * 0.182, -0.35, 0.001],
                ],
                honey,
                plane + metal,
                [0, 0, 1],
              )
          },
          -pi / 2,
        )
      }
    }
  }
  if (medallion) rosette(b, medallion[0], y + 0.014, medallion[1], medallion[2], 16, teal, gold, plane)
  b.group(name + ' accents')
}
export function wall(b, x, y, z, w, h, c = shell, sz = 1.18, d = 1) {
  // Anchor each wall at its front face, in running bond.
  const rows = Math.ceil(h / sz)
  const H = h / rows
  for (let j = 0; j < rows; j++) {
    const extent = w * 0.5
    let x0 = -extent
    while (x0 < extent - 0.01) {
      const l = min(extent - x0, (j % 2 && x0 === -extent ? 0.48 : 1) * (sz * 2))
      b.box(
        x + x0 + l * 0.5,
        y + (j + 0.5) * H,
        z - d * 0.5,
        l - 0.009,
        H - 0.014,
        d,
        tint(c, 0.936 + b.random() * 0.088),
        stone,
        0.041,
        0,
        16,
      )
      x0 += l
    }
  }
}
