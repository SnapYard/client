// A working pier for the optional Echo Walk. Use instancing for the built
// surfaces, including live indicators. The moving beams share their collider poses.
import * as T from 'three'
import { Batch, round, flat, block } from './mesh.mjs'
import { edge, mold, plastic, alloy, deckTile } from './sculpt.mjs'
import { TAU, rotation } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'
import { centerX, stations, axle, spin, barrier, beamY, pierBoxes, plate, padRadius } from '../sim/pier.mjs'

const ink = 0x173849,
  dark = 0x0b253a,
  steel = 0x486672,
  brass = 0xc17a3c,
  gold = 0xffaf26,
  lemon = 0xffed98,
  green = 0x1ec6b4,
  mint = 0x87fff1
const ring = (b, x, y, z, r, w, h, c, count = 32, start = 0) => {
  for (let i = 0; i < count; i++) {
    const a = ((i + start) * TAU) / 32
    b.add(x + r * Math.sin(a), y, z + r * Math.cos(a), r * 0.203, h, w, c, rotation(a))
  }
}

import { scenery } from './scenery.mjs'
import { standards, spill } from './spill.mjs'
import { candles, motes } from './temple-air.mjs'
import { horizon } from './headland.mjs'

function station(base, rings, trim, id, i) {
  const x = centerX(id),
    { z, span } = stations[i]
  const cross = z - 1.02
  base.add(x, 0.012, cross, 7.2, 0.025, 0.33, dark)
  for (const side of [-1, 1]) {
    const gx = x + 3.56 * side
    base.add(gx, 0.57, cross, 0.45, 1.34, 0.61, ink)
    base.add(gx, 1.25, cross, 0.51, 0.14, 0.65, brass)
    base.add(gx, 0.47, cross + 0.3, 0.32, 0.86, 0.07, steel)
    base.add(gx, 0.71, cross + 0.34, 0.18, 0.21, 0.066, ink)
    const center = x + side * span
    const tone = side < 0 ? gold : green
    rings.add(center, 0.012, z, 2 * padRadius + 0.21, 0.036, 2 * padRadius + 0.21, ink)
    rings.add(center, 0.038, z, 2 * padRadius + 0.077, 0.028, 2 * padRadius + 0.077, tone)
    rings.add(center, 0.059, z, 2 * padRadius - 0.13, 0.021, 2 * padRadius - 0.13, side < 0 ? 0x8a541e : 0x176776)
    // A pair of heel-and-toe prints on the gold half, a paw on teal.
    if (side < 0)
      for (const s of [-1, 1]) {
        const zp = z + s * 0.096
        rings.add(center + 0.178 * s, 0.081, zp - 0.08, 0.23, 0.022, 0.38, lemon)
        base.add(center + 0.182 * s, 0.081, zp + 0.177, 0.159, 0.022, 0.114, lemon)
      }
    else {
      rings.add(center, 0.078, z + 0.103, 0.52, 0.024, 0.39, mint)
      for (let k = -1; k <= 1; k++)
        rings.add(center + k * 0.242, 0.078, z - 0.251 + 0.095 * k * k, 0.174, 0.024, 0.211, mint)
    }
    for (let j = 0; j < 4; j++)
      trim.add(
        center + (j < 2 ? -1 : 1) * 0.85,
        0.026,
        z + (j % 2 ? 1 : -1) * 0.81,
        0.139,
        0.024,
        0.135,
        tone,
        rotation(Math.PI / 4),
      )
    trim.add(x + (side * (span - 0.97)) / 2, 0.021, z, span - 0.97, 0.019, 0.18, ink)
    for (let j = 0; j <= i; j++) trim.add(gx, 0.93 - j * 0.2, cross + 0.352, 0.16, 0.058, 0.035, lemon)
  }
}
function laneDeck(root, id, mech) {
  const x = centerX(id)
  const base = new Batch(root, 336, edge, plastic),
    tiles = new Batch(root, id === 0 ? 0 : 100, deckTile)
  const trim = new Batch(root, 480, mold),
    rings = new Batch(root, 98, round, alloy)
  base.mesh.receiveShadow = tiles.mesh.receiveShadow = rings.mesh.receiveShadow = true
  base.mesh.castShadow = rings.mesh.castShadow = true
  const boxes = pierBoxes(id)
  for (const b of boxes) {
    const floor = b.type === 'walkway'
    base.add(b.x, b.y - (floor ? 0.073 : 0), b.z, b.w, b.h - (floor ? 0.146 : 0), b.d, ink)
    if (floor && id !== 0) {
      for (let j = 0; j < 32; j++) {
        const z = 2.4 - 0.8 * j
        tiles.add(
          b.x,
          -0.076,
          z,
          b.w - 0.01,
          0.15,
          0.791,
          b.x < x ? (j % 2 ? 0xd8c8a9 : 0xe1d2b7) : j % 2 ? 0x92bdc1 : 0x9bc8cc,
        )
      }
    }
  }
  for (const side of [-1, 1]) {
    const gx = x + 3.67 * side
    const c = side < 0 ? gold : green
    trim.add(gx, 0.686, -10, 0.164, 0.046, 25.6, c)
    trim.add(x + side * 3.37, 0.005, -10, 0.089, 0.015, 25.4, steel)
    for (let i = 0; i < 16; i++) {
      const z = 2 - i * 1.6
      base.add(gx, 0.066, z, 0.28, 1.39, 0.27, steel)
      base.add(gx, 0.743, z, 0.28, 0.122, 0.27, ink)
      trim.add(gx, 0.804, z, 0.143, 0.066, 0.14, c)
      trim.add(x + side * 3.19, 0.015, z, 0.09, 0.022, 0.09, steel)
      if (i % 2 === 0) {
        base.add(gx, -1.24, z, 0.5, 2.2, 0.51, ink)
        base.add(gx, -0.49, z, 0.71, 0.22, 0.69, brass)
      }
    }
    for (let j = 0; j < 3; j++) {
      const pos = plate(id, j, side < 0)
      const prev = plate(id, j - 1, side < 0)
      const n = j === 2 ? 10 : 5
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / (n + 1),
          z = prev.z + (pos.z - prev.z) * t
        if (
          Math.abs(z - pos.z) < 1.16 ||
          Math.abs(z - prev.z) < (j ? 1.44 : 0.58) ||
          (side > 0 && Math.abs(z - axle(id).z) < 1.98)
        )
          continue
        for (const s of [-1, 1]) {
          const a = prev.x + (pos.x - prev.x) * t + s * 0.092
          trim.add(a, 0.009, z, 0.24, 0.014, 0.073, side < 0 ? 0xc58b36 : 0x298884, rotation(s * -0.58))
        }
      }
    }
    // A lit step at the starting positions, distinct from a switch.
    base.add(x + 1.78 * side, 0.006, 0.46, 1.47, 0.019, 0.12, c)
  }
  for (let i = 0; i < 3; i++) station(base, rings, trim, id, i)
  base.add(x, 0.248, -10, 0.177, 0.047, 25.58, steel)
  // Three resonators at the finish, one for each working pair.
  for (let i = 0; i < 3; i++) {
    const dx = x + (i - 1) * 1.04
    const top = i === 1 ? 4.23 : 3.35
    base.add(dx, top / 2, -22.15, 0.76, top, 0.71, ink)
    for (const j of [-1, 1]) base.add(dx + j * 0.38, top / 2, -21.86, 0.11, top + 0.1, 0.17, brass)
    base.add(dx, top, -22.15, 0.99, 0.22, 0.93, gold)
    base.add(dx, 0.48, -22.15, 0.98, 0.96, 0.87, steel)
    rings.add(dx, top + 0.13, -22.15, 0.65, 0.19, 0.65, brass)
  }
  tiles.finish()
  base.finish()
  trim.finish()
  rings.finish()
  const wheel = mech(root, [axle(id)])[0]
  return wheel
}
function animate(p, t, plasticParts, glow, collision) {
  const { id, lane: r } = p,
    x = centerX(id)
  for (let i = 0; i < stations.length; i++) {
    const { z, span } = stations[i]
    const lit = i < r.lit,
      aim = i === r.lit
    const f = lit ? 1 : aim ? r.charge : 0
    const b = collision[i]
    b.y = beamY(r.open[i])
    if (r.open[i] < 0.92) {
      plasticParts.add(x, b.y, b.z, b.w, b.h, b.d, ink)
      plasticParts.add(x, b.y + 0.498, b.z, 7.1, 0.13, 0.243, brass)
      plasticParts.add(x, b.y - 0.504, b.z, 7.12, 0.09, 0.237, steel)
      for (let k = -1; k <= 1; k += 2) {
        for (let j = 0; j < 5; j++) {
          const cx = x + k * (0.85 + j * 0.52)
          glow.add(cx, b.y, b.z + 0.112, 0.17, 0.48, 0.023, aim ? 0xffb754 : 0x617780, rotation(0, 0, -k * 0.58))
        }
      }
      for (let j = 0; j <= i; j++)
        glow.add(
          x + (j - i / 2) * 0.32,
          b.y,
          b.z + 0.114,
          0.17,
          0.17,
          0.036,
          aim ? lemon : steel,
          rotation(0, 0, Math.PI / 4),
        )
    }
    for (const side of [-1, 1]) {
      const on = lit || (aim && (side < 0 ? r.owner : r.pet))
      const hue = side < 0 ? gold : green,
        light = side < 0 ? lemon : mint
      const cx = x + span * side
      if (aim || lit) {
        ring(glow, cx, 0.078, z, 0.848, on ? 0.11 : 0.048, 0.025, lit ? mint : on ? light : hue)
        if (aim && !on) ring(glow, cx, 0.085, z, 0.853, 0.106, 0.024, light, 6, side * t * 8)
        if (f > 0) ring(glow, cx, 0.086, z, 0.736, 0.069, 0.026, 0xfffff0, Math.round(f * 32), 16)
        if (on) glow.add(x + side * (span - 0.9) * 0.5, 0.05, z, span - 0.855, 0.03, 0.106, light)
      }
      glow.add(x + side * 3.56, 1.36, b.z, 0.315, 0.124, 0.48, lit ? mint : on ? light : aim ? hue : steel)
      if (lit && r.open[i] < 1) {
        const h = 1 - r.open[i]
        for (let k = 0; k < 14; k++) {
          const a = (TAU * k) / 14
          glow.add(
            cx + Math.sin(a) * (0.87 + 0.32 * (1 - h)),
            0.09 + Math.sin(h * Math.PI) * (0.72 + (k % 3) * 0.26),
            z + Math.cos(a) * 0.94,
            0.075 * h,
            0.15 * h,
            0.08 * h,
            light,
            rotation(a, t * 3),
          )
        }
      }
    }
    const dx = x + (i - 1) * 1.04,
      h = i === 1 ? 3.02 : 2.18
    glow.add(dx, 1.03 + h * 0.5, -21.775, 0.42, h, 0.06, 0x436973)
    if (f > 0) glow.add(dx, 1.03 + h * f * 0.5, -21.724, 0.38, h * f, 0.06, lit ? mint : lemon)
    if (lit) glow.add(dx, h + 1.53, -22.14, 0.4, 0.36, 0.41, lemon, rotation(t + i))
  }
  if (r.lit === 3) {
    // The halo rises with the pullback so it stays inside the frame.
    const s = ease(0.28, 1.31, r.age)
    for (let j = 0; s > 0.045 && j < 26; j++) {
      const a = (TAU * j) / 26
      const rad = 1.95 * s
      glow.add(
        x + Math.sin(a) * rad,
        1.28 + 1.99 * s + Math.cos(a) * rad,
        -21.31,
        0.105,
        0.334,
        0.12,
        j % 2 === 0 ? gold : lemon,
        rotation(0, 0, -a + Math.PI / 2),
      )
    }
    if (r.age < 2.74)
      for (let j = 0; j < 65; j++) {
        const u = (r.age - (j % 11) * 0.048) * 0.54
        if (u < 0 || u > 1) continue
        const a = (TAU * j) / 13
        const q = rotation(a + u * 10, u * 13)
        glow.add(
          x + Math.sin(a) * 3.5 * u,
          0.5 + u * (1 - u) * (8 + (j % 5) * 2),
          -21 + Math.cos(a) * 1.3 * u,
          0.073,
          0.15,
          0.049,
          [mint, lemon, green, gold][j % 4],
          q,
        )
      }
  }
}
export class EchoPier {
  constructor(root, scene, mech) {
    this.root = root
    this.mech = mech
    this.notes = []
    this.rang = [-100, -100, -100]
    scene.fog = new T.Fog(0xfff3d6, 19, 66)
    this.art = scenery(root, 'cloister', set => {
      horizon(set.root, set.time, -2.2)
      spill(set.root, set.marks, set.time)
      standards(set.root, set.marks, set.time)
      const sparks = candles(set.root, set.marks, set.time)
      motes(set.root, [0, 0.62, -11, 14, 6, 28], sparks, set.time)
      const bell = set.groups.get('Resonator')
      for (let j = 0; j < 3; j++) {
        const copy = j === 0 ? bell : bell.clone()
        copy.position.set((j - 1) * 1.04, j === 1 ? 6.328 : 5.49, -21.78)
        copy.scale.setScalar(j === 1 ? 1 : 0.91)
        set.root.add(copy)
        this.notes.push(copy)
      }
    })
    this.boxes = []
    this.lanes = new Map()
    this.glow = new Batch(root, 2520, block, flat, true)
    this.hardware = new Batch(root, 44, edge, alloy, true)
    this.hardware.mesh.castShadow = this.hardware.mesh.receiveShadow = true
  }
  sync(s) {
    if (this.art.set) this.art.set.time.value = s.t
    const count = s.players[0]?.lane?.lit ?? 0
    if (this.count !== count) {
      if (this.count != null) for (let j = this.count; j < count; j++) this.rang[j] = s.t
      this.count = count
    }
    for (let j = 0; j < this.notes.length; j++) {
      const t = s.t - this.rang[j]
      this.notes[j].rotation.x = t <= 0 || t >= 4 ? 0 : Math.sin(11.3 * t) * 0.66 * Math.exp(-1.4 * t)
    }
    for (const group of this.lanes.values()) group.root.visible = false
    for (const p of s.players) {
      const id = p.id
      if (!p.lane) continue
      if (!this.lanes.has(id)) {
        const root = new T.Group()
        this.root.add(root)
        const beams = stations.map((_, i) => barrier(id, i))
        this.boxes.push(...pierBoxes(id), ...beams)
        this.lanes.set(id, { root, beams, wheel: laneDeck(root, id, this.mech) })
      }
      const { root, wheel, beams } = this.lanes.get(id)
      root.visible = true
      wheel.rotation.y = spin(id, s.t)
      animate(p, s.t, this.hardware, this.glow, beams)
    }
    this.hardware.finish()
    this.glow.finish()
  }
}
