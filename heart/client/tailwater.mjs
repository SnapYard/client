// The pier is fixed in deck space. The little cutter and its wake belong
// to the ocean so no pitch, heave or subsequent stride can haul them aloft.
import { afloat } from './mooring.mjs'
import * as T from 'three'
import { Batch, block } from './mesh.mjs'
import { rotation, at } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'

const ink = 0x133448,
  cream = 0xffeabc,
  bronze = 0x985433,
  orange = 0xf08c37
const gold = 0xffbc4b,
  teal = 0x0a7d79
const sides = [-1, 1]
const hatch = new T.MeshBasicMaterial({ transparent: true, opacity: 0.74, depthWrite: false })
const onWater = new T.MeshBasicMaterial({
  color: 0x9cebec,
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
})
const mastwood = 0x5b3624
const ox = 21.3,
  oz = 85.3

export function seaLevel(t) {
  return {
    x: ox + Math.sin(0.59 * t) * 0.39,
    y: 0.36 + 0.19 * Math.sin(1.57 * t) + 0.053 * Math.sin(2.11 * t),
    z: oz + 0.38 * Math.cos(0.73 * t),
  }
}
export function cutter(root) {
  const boat = new T.Group()
  root.add(boat)
  boat.name = 'Cutter · sea level'
  const g = new Batch(boat, 110)
  const brow = [ink, 0x623929, 0x835130, 0xb57939, teal, gold]
  for (const [i, c] of brow.entries()) {
    g.add(0, -1.1 + i * 0.578, -i * 0.17, 4.77 + i * 0.462, 0.604, 12.24 + i * 1.34, c)
    if (i > 0)
      for (const s of sides)
        g.add(0, -0.54 + i * 0.578, s * (6.17 + i * 0.67) - i * 0.17, 4.72 + i * 0.455, 0.74, 0.42, bronze)
  }
  for (const s of sides) {
    for (let j = 0; j < 5; j++) g.add(3.36 * s, 2.78, -9.36 + j * 4.31, 0.21, 1.43, 0.26, mastwood)
    g.add(3.36 * s, 3.51, -0.7, 0.28, 0.22, 17.62, ink)
    for (let j = -1; j <= 1; j++) {
      g.add(3.34 * s, 1.42, j * 5.6 - 0.71, 0.35, 0.72, 1.51, gold)
      g.add(3.57 * s, 1.42, j * 5.6 - 0.71, 0.19, 0.49, 0.96, ink)
    }
  }
  g.add(0, 2.26, -0.58, 6.19, 0.51, 17.14, 0xc38549)
  for (const [z, height, f] of [
    [-1.4, 16.83, 1],
    [5.88, 11.2, 0.68],
  ]) {
    g.add(0, 2.43 + height / 2, z, 0.38, height, 0.4, mastwood)
    for (let k = 0; k < 9; k++) {
      const u = (k + 0.5) / 9
      const w = 8.38 * f * (1 - 0.24 * u)
      g.add(
        0.52 + Math.sin(u * Math.PI) * 0.79 * f,
        4.19 + u * height * 0.733,
        z - 0.7 * Math.sin(u * Math.PI),
        0.42,
        height * 0.086,
        w,
        k === 2 || k === 3 ? orange : cream,
        rotation(0.19, 0, Math.cos(u * Math.PI) * 0.199),
      )
    }
    for (const k of [0, 1])
      g.add(0.49, 4.14 + k * height * 0.733, z, 0.47, 0.33, 8.62 * f * (1 - 0.24 * k), bronze, rotation(0.19))
    for (let k = 0; k < 3; k++)
      g.add(
        0,
        2.1 + height - k * 0.18,
        z + 0.49 + k * 1.18,
        0.24,
        1.42 - k * 0.182,
        1.44,
        k === 0 ? 0xf93e23 : 0xff773b,
        rotation(0.24 * (k === 1 ? 1 : -1)),
      )
  }
  // The little jade heart on the cream mainsail repeats the colors of the lift.
  for (const s of sides) g.add(1.45, 13.89, -1.94 + s * 0.75, 0.21, 1.43, 1.42, teal, rotation(0.19, 0.785))
  g.add(1.53, 13.12, -1.94, 0.21, 1.66, 1.57, teal, rotation(0.19, 0.785))
  g.add(0, 3.35, -11, 0.52, 0.37, 6.4, bronze, rotation(0, 0.43))
  g.finish()
  const wakes = new Batch(boat, 24, block, onWater)
  for (let j = 0; j < 20; j++) {
    const a = 0.31416 * j
    wakes.add(
      3.47 * Math.cos(a),
      -0.15,
      -0.51 + 9.57 * Math.sin(a),
      0.43,
      0.11,
      1.04 + 1.39 * Math.abs(Math.cos(a)),
      0xdcffff,
      rotation(-a),
    )
  }
  wakes.finish()
  return t => {
    boat.position.copy(seaLevel(t))
    boat.rotation.set(0.018 * Math.sin(t * 1.73), -0.17 + 0.04 * Math.sin(t * 0.7), 0.038 * Math.cos(t * 1.57), 'YXZ')
  }
}
export class Tailwater {
  constructor(root, view) {
    this.view = view
    this.root = root
    this.threads = new Batch(root, 220, block, hatch, true)
  }
  sync(root, t, clock) {
    // On a restored game the frame may reach the deck before the boat arrives.
    if (this.view?.harbor && !this.arrival) {
      if (this.spare) this.spare.visible = false
      this.arrival = afloat(this.root, this.view.harbor)
      this.bob = this.arrival.bob
    }
    if (!this.bob) {
      this.spare = new T.Group()
      this.root.add(this.spare)
      this.bob = cutter(this.spare)
    }
    this.bob(clock)
    // Lift the outfalls with the scutes. Once freed, the spray falls vertically.
    const rain = this.threads,
      power = ease(2.41, 3.35, t) * (1 - ease(8.17, 11.21, t))
    rain.mesh.visible = power > 0.005
    if (!rain.mesh.visible) return
    for (const s of sides)
      for (const z of [-30, 5.82, 29.9])
        for (let i = 0; i < 8; i++) {
          const p = at(root.p, root.q, 45.56 * s, -3.88 + 0.52 * Math.cos(i * 4.33), z + (i - 3.5) * 0.5)
          const h = Math.min(
            p.y,
            power * (13 + 42 * ease(2.61, 6.31, t)) * (0.91 + 0.09 * Math.cos(i * 5.23 + clock * 2.45)),
          )
          if (h < 0.03) continue
          const u = (clock * 0.835 + i * 0.278 + z + 41) % 1
          rain.add(p.x, p.y - h / 2, p.z, 0.74, h, 0.596, i % 2 ? 0x65ceee : 0xb1eff4)
          rain.add(p.x + s * 0.61, p.y - h * u * u, p.z, 0.41, 1.13 + u * 2.26, 0.51, 0xffffff)
          if (h > p.y - 0.3)
            rain.add(p.x + s * 0.32, 0.46 + 0.21 * Math.sin(i + clock * 11), p.z, 3.19, 1.31, 1.53, 0xdeffff)
        }
    rain.finish()
  }
}
