// The return shaft is independent of the sealed rooms. Release it when the
// carriage docks instead of dragging all the underground geometry out to sea.
import * as T from 'three'
import { Batch, block, flat, release, pose } from './mesh.mjs'
import { scenery } from './scenery.mjs'
import { ease, mix } from '../sim/parts.mjs'
import { rotation } from '../sim/math.mjs'
import { restAt, liftY, returnLift as cue } from '../sim/return-lift.mjs'

const teal = 0x1d535e,
  stone = 0x416876,
  amber = 0xf5ad45

const faint = 0x82e6d1,
  bright = 0xffefbe
const side = [-1, 1]
const center = -52.03
const group = (p, name) => {
  const g = new T.Group()
  g.name = name
  p.add(g)
  return g
}
export function dust(parent) {
  // Gravity starts with the rumble, after the deep call. At different
  // heights the first pieces reach the pool of light at different times.
  const chips = new Batch(parent, 146, block, flat, true)
  chips.mesh.name = 'Dust from the vault'
  return s => {
    const since = s.answer - 0.46
    chips.mesh.visible = since > 0
    if (since <= 0) return
    for (let i = 0; i < 143; i++) {
      const t = since - ((i * 0.436712) % 0.61)
      const x = 6.42 * Math.sin(i * 2.4136)
      const z = -211.2 + 4.49 * ((i * 0.215762) % 1)
      const y = 16.35 + 4.28 * ((i * 0.726914) % 1) - 6.9 * t * t
      if (t <= 0 || y < 9.7) continue
      const w = (0.019 + 0.048 * ((i * 0.33621) % 1)) * ease(0, 0.24, t)
      chips.add(
        x + 0.23 * Math.sin(i + t * 3),
        y,
        z,
        w,
        w * (i % 4 ? 1.08 : 2.44),
        w,
        i % 4 ? 0xf8d496 : 0xfff3da,
        rotation(i + 3 * t, 0, t * 3 + i),
      )
    }
    chips.finish()
  }
}
// This floor remains when the shaft has gone and when a save is reopened.
export function landing(deck) {
  return group(deck, 'Neck Lookout')
}
export class ReturnShaft {
  constructor(root, floor) {
    this.well = group(root, 'Return shaft')
    this.hatch = []
    this.art = scenery(this.well, 'well', () => {})
    for (const s of side) {
      const gate = group(this.well, 'Lookout hatch')
      const slab = new Batch(gate, 20)
      const lamp = new Batch(gate, 20, block, flat)
      for (let j = 0; j < 10; j++) {
        slab.add(s * (1.19 + 2.39 * j), 0.44, center, 2.43, 1.13, 14.76, j % 2 ? stone : teal)
        lamp.add(s * (0.3 + 2.39 * j), -0.162, center, 0.089, 0.05, 14.62, j % 2 ? bright : amber)
      }
      slab.finish()
      lamp.finish()
      this.hatch.push(gate)
    }
    this.fallout = group(floor, 'Dust in the shaft')
    this.dust = new Batch(this.fallout, 82, block, flat, true)
  }
  sync(pose0, t) {
    pose(this.well, pose0.p, pose0.q)
    if (this.art.set) this.art.set.time.value = t
    for (let i = 0; i < 2; i++) this.hatch[i].position.x = (i ? 1 : -1) * 24.36 * ease(1.58, 3.61, t)
    this.well.position.y -= 1.31 * ease(3.5, cue.arrive, t)
    for (let i = 0; i < 76; i++) {
      const v = (t * 0.4 + i * 0.71584) % 1
      const r = 0.028 * Math.sin(v * Math.PI) * (1 - ease(3.1, 4.32, t))
      this.dust.add(
        21 * Math.sin(i * 8.51) + 0.48 * Math.sin(t * 4 + i),
        6.76 * (1 - v),
        center - 4.97 + 8.1 * ((i * 0.52811) % 1),
        r,
        r * (1 + 4 * ease(0, 1.9, t)),
        r,
        i % 4 ? bright : faint,
      )
    }
    this.dust.finish()
  }
  release() {
    release(this.well)
    // The flush top is the permanent landing at the lookout.
    release(this.fallout)
  }
}
const a = new T.Vector3(),
  b = new T.Vector3(),
  up = new T.Vector3(0, 1, 0)
export function carryDeck(deck, t) {
  a.set(0, liftY(t), 0).applyQuaternion(deck.quaternion)
  deck.position.add(a)
}
const local = (v, deck) => v.applyQuaternion(deck.quaternion).add(deck.position)
// Hold a low over-the-shoulder view through the entire eye contact beat.
// Then rise above the rim and crane out to the same player-controlled camera.
export function arriveCamera(view, s, m, c, reduce) {
  const cam = view.camera,
    deck = view.world.deck,
    t = s.t
  // The owner and every visitor see the same Heart meet the giant.
  const { x, z } = restAt(0)
  const height = Math.max(0.46, Math.min(m.pet.p.y, 1.81))
  const mount = (v, dx, y, dz) => local(v.set(x + dx, y, z + dz), deck)
  const awe = ease(2.26, 4.48, t),
    meet = ease(3.67, 5.89, t)
  const widen = reduce ? Number(t >= 6.43) : ease(6.16, cue.wide, t)
  const shift = reduce ? 0 : Math.sin(t * 1.05) * 0.23
  const distance = Math.max(1, 1.19 / cam.aspect)
  const lift = ease(0.46, 1.57, t) * (1 - ease(2.72, 3.83, t))
  const aim = mount(a, 0.49 * meet, 1.22 + height * 0.3 + lift * 0.75 + 0.69 * awe + 1.03 * ease(4.68, 5.67, t), -1.8)
  mount(
    cam.position,
    0.69 + shift + meet * 0.79,
    2.14 + height * 0.68 + lift * 0.42 - 0.16 * meet,
    5.59 + 0.7 * ease(4.42, 5.39, t) + Math.min(1.64, distance - 1) * ease(4.46, 5.42, t) + 1.29 * meet,
  )
  // Use the actual moving eye socket. At the rim show both Pip and the face.
  const h = view.world.frames[14]
  const eye = b.set(15.62, 2.05, -9.41).applyQuaternion(h.quaternion).add(h.position)
  const goal = eye.sub(cam.position)
  const d = aim.distanceTo(cam.position) / Math.max(0.1, goal.length())
  goal.multiplyScalar(d).add(cam.position)
  goal.x = T.MathUtils.clamp(goal.x, aim.x - 1.75, aim.x + 1.65)
  goal.y = T.MathUtils.clamp(goal.y, aim.y - 0.63, aim.y + 1.29)
  aim.lerp(goal, 0.43 * awe)
  const mid = b.copy(deck.position)
  mid.y = mid.y * 0.61 + 1.96
  mid.z -= 6
  const fov = Math.min(88, 55 + 13.25 * awe + 18 * Math.max(0, 1.35 - cam.aspect))
  view.projection(mix(fov, 46, widen), 0.073 + 0.147 * widen, 2100)
  if (widen > 0) {
    // Avoid pulling backwards through the last door. The first part of the
    // move travels up and right. Only then do we reveal the water and pier.
    const yaw = mix(1.93, c.yaw, ease(0.54, 1, widen)) - 0.61 * Math.sin(Math.PI * widen)
    const pitch = mix(-0.18, c.pitch, widen)
    const range = 257 * Math.max(1, 1.205 / cam.aspect) * c.zoom
    const wide = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(range)
      .add(mid)
    const pan = ease(0.14, 0.93, widen)
    cam.position.lerp(wide, widen)
    cam.position.z -= 23.25 * Math.sin(Math.PI * widen)
    cam.position.addScaledVector(up, 17.64 * Math.sin(Math.PI * widen))
    aim.lerp(mid, pan)
    aim.z -= 12.5 * Math.sin(Math.PI * widen)
  }
  cam.lookAt(aim)
}
