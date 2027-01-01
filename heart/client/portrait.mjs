// Print in the actual cheek surface. The C+T face is broader at the
// brow, flatter at the front and narrows sharply toward the collar.
import { body } from '../sim/figure.mjs'

export function portrait({ pos, index, first, end, pigment, vertex, id, low }) {
  const face = []
  for (let i = first; i < end; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3
    if (pos[a + 2] > -0.06 || pos[b + 2] > -0.06 || pos[c + 2] > -0.06) continue
    const x = pos[a],
      y = pos[a + 1],
      ux = pos[b] - x,
      uy = pos[b + 1] - y,
      vx = pos[c] - x,
      vy = pos[c + 1] - y
    const d = ux * vy - uy * vx
    if (Math.abs(d) < 1e-10) continue
    face.push({
      x,
      y,
      ux,
      uy,
      vx,
      vy,
      d,
      z: pos[a + 2],
      u: pos[b + 2] - pos[a + 2],
      v: pos[c + 2] - pos[a + 2],
    })
  }
  function print(x, y, layer, blink) {
    for (const f of face) {
      const dx = x - f.x,
        dy = y - f.y
      const a = (dx * f.vy - dy * f.vx) / f.d,
        b = (dy * f.ux - dx * f.uy) / f.d
      if (a < -1e-6 || b < -1e-6 || a + b > 1.000001) continue
      const z = f.z + f.u * a + f.v * b
      const nx = (f.u * f.vy - f.v * f.uy) / f.d,
        ny = (f.v * f.ux - f.u * f.vx) / f.d
      const l = 1 / Math.hypot(1, nx, ny)
      vertex(blink, x, blink ? y - body.eye : y, z - layer, nx * l, ny * l, -l)
      return
    }
    throw Error('Face print outside the head at ' + [x, y])
  }
  // Each oval has a solid center fan. The smile and brows are continuous
  // ink ribbons so even a close-up shows a clean edge around each curve.
  function oval(color, x, y, rx, ry, depth, blink = false, n = low ? 8 : 24) {
    const base = pos.length / 3
    pigment(color)
    print(x, y, depth, blink)
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n
      print(x + rx * Math.cos(a), y + ry * Math.sin(a), depth, blink)
      index.push(base, base + 1 + ((i + 1) % n), base + 1 + i)
    }
  }
  function stroke(color, center, r, y, width, depth, n = low ? 6 : 20) {
    pigment(color)
    for (let i = 0; i <= n; i++) {
      const t = (i * 2) / n - 1,
        x = center + r * t,
        mid = y(t),
        h = width(t) / 2
      const k = pos.length / 3
      print(x, mid - h, depth, false)
      print(x, mid + h, depth, false)
      if (i) index.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  const ink = 0x241b28,
    brow = [0x653324, 0x281828, 0x562e21, 0x41232a][id]
  for (const s of [-1, 1]) {
    const x = s * 0.076
    if (!low) {
      const rose = [0xf0835d, 0xb65742, 0xe9784e, 0xcb5f44][id]
      oval(rose, s * 0.127, 0.128, 0.029, 0.012, 0.002)
      for (const [u, v] of [
        [0.111, 0.128],
        [0.125, 0.137],
        [0.14, 0.126],
      ])
        oval(brow, s * u, v, 0.0031, 0.003, 0.003, false, 8)
      const arch = t => 0.237 + 0.009 * (1 - t * t) - s * t * 0.004 + (s === 1 ? 0.004 : 0)
      stroke(brow, x, 0.035, arch, t => 0.0135 - 0.007 * t * t, 0.002)
      for (const k of [-1, 1]) oval(brow, x + k * 0.035, arch(k), 0.0034, 0.0033, 0.002, false, 10)
    }
    oval(ink, x, body.eye, 0.0255, 0.034, low ? 0.005 : 0.0026, true)
    if (!low) {
      oval(0x644344, x, body.eye - 0.009, 0.019, 0.019, 0.0034, true)
      oval(0x171c26, x, body.eye + 0.002, 0.0185, 0.024, 0.0041, true)
      oval(0xfffdf5, x - 0.008, body.eye + 0.012, 0.0079, 0.0085, 0.005, true, 16)
      oval(0xffeed7, x + 0.009, body.eye - 0.013, 0.0039, 0.0039, 0.005, true, 12)
    }
  }
  const curve = t => 0.086 + 0.025 * t * t + 0.003 * t
  stroke(0x52242a, 0, 0.057, curve, t => 0.035 - 0.025 * t * t, low ? 0.004 : 0.0023)
  if (!low) {
    for (const s of [-1, 1]) oval(0x52242a, s * 0.057, curve(s), 0.0055, 0.0053, 0.0024, false, 10)
    stroke(
      0xfff4d8,
      0,
      0.046,
      t => 0.094 + 0.011 * t * t,
      t => 0.011 - 0.009 * t * t,
      0.0031,
    )
  }
}
