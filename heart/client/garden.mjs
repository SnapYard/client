import * as T from 'three'
import { scenery as gallery } from './scenery.mjs'
import { horizon } from './headland.mjs'
import { standards } from './spill.mjs'
import { candles, motes } from './temple-air.mjs'
import { Batch, flat, round } from './mesh.mjs'
import { edge, mold, soft, plastic, alloy } from './sculpt.mjs'
import { palm, pearl, scenery, rover, planters } from '../sim/garden.mjs'
import { rotation, TAU } from '../sim/math.mjs'
import { keeper } from './keeper.mjs'

const pine = 0x184e4d,
  green = 0x1b927a,
  fern = 0x54bb78,
  lime = 0x98da59,
  ink = 0x182f44,
  light = 0xaefdeb,
  cream = 0xfff5cb,
  rust = 0xc45938,
  orange = 0xff8136,
  gold = 0xffbe27

const spin = rotation(0, Math.PI / 2)
const colors = [gold, 0xf68995, cream, 0xff8453]
function shadowed(b) {
  b.mesh.castShadow = b.mesh.receiveShadow = true
  return b
}
function trolley(root) {
  const host = new T.Group()
  root.add(host)
  const b = shadowed(new Batch(host, 130, mold, plastic))
  b.add(0, 0.34, 0, 1.21, 0.32, 1.11, ink)
  b.add(0, 0.57, 0, 1.14, 0.36, 1.06, rust)
  b.add(0, 0.74, 0, 1.18, 0.105, 1.08, orange)
  b.add(-0.1, 0.88, 0, 0.74, 0.28, 0.82, orange)
  b.add(0, 0.99, 0, 0.43, 0.11, 0.49, gold)
  for (const s of [-1, 1]) {
    b.add(0, 0.54, s * 0.54, 1.19, 0.12, 0.047, cream)
    b.add(0, 0.67, s * 0.565, 0.65, 0.39, 0.059, ink)
    for (const q of [-1, 1]) b.add(q * 0.152, 0.68, s * 0.603, 0.087, 0.175, 0.048, light)
    b.add(s * 0.619, 0.39, 0, 0.052, 0.22, 0.72, cream)
  }
  b.finish()
  const tires = shadowed(new Batch(host, 22, round, alloy))
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      tires.add(d * 0.364, 0.22, s * 0.492, 0.441, 0.19, 0.441, ink, spin)
      tires.add(d * 0.364, 0.22, s * 0.596, 0.28, 0.041, 0.28, gold, spin)
    }
  tires.finish()
  return host
}
export class Garden {
  constructor(root, scene, info) {
    this.root = root
    this.scene = scene
    this.rims = []
    scene.fog = new T.Fog(0xfff1cd, 22, 74)
    this.art = gallery(root, 'orchard', set => {
      for (let i = 0; i < 4; i++) this.rims.push(set.groups.get('Rail ' + i))
      horizon(set.root, set.time, -3.48)
      standards(set.root, set.marks, set.time)
      const sparks = candles(set.root, set.marks, set.time)
      motes(set.root, [0, 0.22, 0, 24, 6, 24], sparks, set.time)
    })
    this.cart = trolley(root)
    this.friend = palm
    this.boxes = []
    this.pots = shadowed(new Batch(root, 900, mold, plastic))
    this.hardware = shadowed(new Batch(root, 128, mold, plastic, true))
    this.glow = new Batch(root, 168, edge, flat, true)
    this.keeper = keeper(root, false, palm)
    this.marble = shadowed(new Batch(root, 8, soft, plastic, true))
    this.platform = new Batch(root, 320, edge, plastic)
    const b = this.platform
    for (const [pos, tone] of [
      [pearl, gold],
      [palm, green],
    ]) {
      for (let j = 0; j < 36; j++) {
        const a = (TAU * j) / 36
        for (const r of [1.26, 1.39]) {
          const x = pos.x + Math.sin(a) * r,
            z = pos.z + Math.cos(a) * r
          b.add(x, 0.008, z, r * 0.174, 0.018, 0.128, r < 1.3 ? tone : cream, rotation(a))
        }
      }
    }
    b.finish()
    this.layout(info.beds)
    this.grid = new Batch(root, 220, edge, flat)
    for (let x = -10; x < 11; x += 2)
      for (let z = -10; z <= 4; z += 2) {
        if ((z === 0 && Math.abs(x) <= 6) || (Math.abs(x) === 6 && [-8, -6].includes(z))) continue
        this.grid.add(x, 0.046, z, 0.48, 0.025, 0.1, cream)
        this.grid.add(x, 0.049, z, 0.1, 0.025, 0.48, cream)
      }
    this.grid.finish()
    this.grid.mesh.visible = false
  }
  layout(beds) {
    const id = beds.join('|')
    if (this.key === id) return
    this.key = id
    this.boxes.length = 0
    this.mover = rover(0)
    this.boxes.push(...scenery(), ...planters(beds), this.mover)
    const m = this.pots
    for (const [x, z] of beds) {
      m.add(x, 0.19, z, 1.72, 0.34, 1.72, 0x743e36)
      m.add(x, 0.495, z, 1.83, 0.52, 1.83, rust)
      m.add(x, 0.68, z, 1.949, 0.19, 1.949, 0xe88846)
      m.add(x, 0.79, z, 1.75, 0.16, 1.75, pine)
      for (let i = 0; i < 9; i++) {
        const ox = x + ((i % 3) - 1) * 0.56,
          oz = z + (Math.floor(i / 3) - 1) * 0.56
        const h = 0.98 + Math.sin(x * 0.71 + z * 0.29 + i * 1.29) * 0.11
        m.add(
          ox,
          h,
          oz,
          0.65,
          0.33,
          0.61,
          [green, fern, lime][(i + Math.abs(x + z)) % 3],
          rotation(0.21 * Math.sin(i * 4)),
        )
        if (i % 3 !== 1) continue
        m.add(ox - 0.12, h + 0.24, oz, 0.303, 0.2, 0.31, colors[(i + Math.abs(x + z)) % 4], rotation(i * 0.3))
        m.add(ox - 0.12, h + 0.342, oz, 0.132, 0.084, 0.131, gold)
      }
    }
    m.finish()
    this.pots.mesh.computeBoundingSphere()
  }
  loft(center, angle, distance, base, players) {
    const dx = Math.sin(angle),
      dz = Math.cos(angle)
    let pitch = base
    const raise = (p, h, r) => {
      const x = p.x - center.x,
        z = p.z - center.z
      const along = x * dx + z * dz,
        perp = Math.abs(x * dz - z * dx)
      if (along < 0 || along > distance + r + 0.22 || perp >= r + 0.42 || h < center.y) return
      const edge = Math.min(1, Math.max(0, (r + 0.42 - perp) / 0.42))
      const front = Math.sqrt(Math.max(0, r * r - perp * perp))
      const min = Math.atan2(h - center.y, Math.max(0.135, along - front))
      pitch = Math.max(pitch, base + (min - base) * edge * edge * (3 - 2 * edge))
    }
    for (const b of this.boxes) {
      if (b.type === 'meadow' || b.type === 'fence' || b.type === 'friend') continue
      raise(b, b.y + b.h / 2 + 0.25, Math.hypot(b.w, b.d) * 0.49)
    }
    for (const player of players) raise(player.walker.p, player.walker.p.y + 2.34, 0.55)
    return Math.min(1.447, pitch)
  }
  cutaway(camera, edit) {
    const { x, z } = camera.position
    for (const [i, depth] of [z, x, -z, -x].entries()) if (this.rims[i]) this.rims[i].visible = depth < 11.56
    const fog = this.scene.fog
    if (fog) {
      fog.near = edit ? 180 : Math.max(22, camera.position.y + 17)
      fog.far = edit ? 250 : 74
    }
  }
  sync(s) {
    if (this.art.set) this.art.set.time.value = s.t
    const t = s.t,
      g = this.hardware,
      l = this.glow,
      ball = this.marble
    Object.assign(this.mover, rover(t))
    this.cart.position.x = this.mover.x
    for (const d of [-1, 1])
      for (const v of [-1, 1]) {
        g.add(this.mover.x + d * 0.364, 0.22, v * 0.624, 0.163, 0.061, 0.024, ink, rotation(0, 0, -this.mover.x / 0.22))
      }
    this.keeper(g, l, s)
    const pos = s.key?.p
    if (pos) {
      ball.add(pos.x, pos.y, pos.z, 0.183, 0.183, 0.183, gold, rotation(t * 0.58))
      ball.add(pos.x, pos.y, pos.z, 0.193, 0.053, 0.193, cream, rotation(t * 0.58))
      if (s.key.holder == null && !s.key.delivered) {
        const x = pos.x,
          z = pos.z,
          y = 1.37 + 0.11 * Math.sin(t * 2.74)
        l.add(x, y, z, 0.37, 0.37, 0.37, gold, rotation(t, 0.73, 0.64))
        l.add(x, y - 0.42, z, 0.136, 0.136, 0.136, cream, rotation(t, 0.73, 0.64))
        for (let j = 0; j < 10; j++) {
          const r = 0.43 + 0.116 * (j % 3)
          const a = t * 1.81 + (TAU * j) / 10
          const h = (j * 0.23 + t * 0.69) % 1
          const size = 0.073 * Math.sin(h * Math.PI)
          l.add(x + Math.sin(a) * r, h + 0.08, z + Math.cos(a) * r, size, size, size, cream, rotation(t))
        }
      }
    }
    for (const b of [g, l, ball]) b.finish()
  }
}
