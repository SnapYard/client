import * as T from 'three'
import { span, slabPose, dropAt, winchTime } from '../sim/span.mjs'
import { keeper, turnedAway } from './keeper.mjs'
import { basin } from './basin.mjs'
import { guide, gleam, lure } from '../sim/paths.mjs'
import { friendGate } from '../sim/friend-gate.mjs'
import { ease, mix } from '../sim/parts.mjs'
import { rotation, TAU } from '../sim/math.mjs'
import { Batch, flat, block, round } from './mesh.mjs'
import { edge, plastic, alloy } from './sculpt.mjs'

const dark = 0x172e41,
  frame = 0x285368,
  copper = 0xb66332,
  brass = 0xe09a45,
  warm = 0xffcb57,
  shade = 0x416979,
  ice = 0x72ffe9,
  ivory = 0xf3ecce,
  coral = 0xfa5547
const sides = [-1, 1]

const lake = span.water
const mark = (b, p, r, col) => {
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    b.add(p.x + Math.sin(a) * r, p.y + 0.039, p.z + Math.cos(a) * r, r * 0.238, 0.025, r * 0.09, col, rotation(a))
  }
}

export function vaultGuide(parent) {
  const helper = keeper(parent, true)
  const g = new Batch(parent, 108, edge, plastic, true)
  const l = new Batch(parent, 48, block, flat, true)
  g.mesh.castShadow = true
  return s => {
    g.mesh.visible = l.mesh.visible = !s.charged && !s.waking
    helper(g, l, s)
    if (!g.mesh.visible) return
    const pulse = lure(s.t)
    // The lures have done their job. Keep the spark and the returning
    // carrier visible without sending particles through the chase camera.
    if (s.key?.holder != null || s.key?.delivered || s.players.some(p => p.pet.p.z < -142.8 && p.pet.p.z > -145.6)) {
      g.finish()
      l.finish()
      return
    }
    for (let i = 0; i < 3; i++) {
      const f = (s.t * 0.48 + i / 3) % 1
      const u = 0.195 * (1.2 - 0.61 * pulse) * Math.sin(Math.PI * f)
      l.add(gleam.x, gleam.y + f * 1.42, gleam.z, u, u, u, warm, rotation(s.t, 0, Math.PI / 4))
    }
    // No more beckoning once the keeper is called, or while somebody looks at the shut gate.
    for (let i = 0; i < 7 && s.friendAsked == null && !turnedAway(s); i++) {
      const u = (s.t * 0.57 + i / 7) % 1
      const h = (0.122 + 0.068 * pulse) * Math.sin(Math.PI * u)
      l.add(
        mix(guide.x - 0.21, friendGate.x, u),
        10.7 + 1.256 * Math.sin(Math.PI * u),
        guide.z - 0.2 * u,
        h,
        h,
        h,
        ice,
        rotation(s.t, 0, Math.PI / 4),
      )
    }
    g.finish()
    l.finish()
  }
}

export class Causeway {
  constructor(parent, boxes) {
    const root = (this.root = new T.Group())
    parent.add(root)
    const g = new Batch(root, 432, edge, plastic)
    const metal = new Batch(root, 68, round, alloy)
    const l = new Batch(root, 386, block, flat)
    this.helper = keeper(root)
    this.motion = new Batch(root, 633, edge, plastic, true)
    this.light = new Batch(root, 310, block, flat, true)
    this.motion.mesh.receiveShadow = this.motion.mesh.castShadow = true
    this.boxes = Array.from({ length: span.tiles }, () => ({
      x: 0,
      y: -10,
      z: 0,
      w: span.width,
      h: 0.4,
      d: 1,
      type: 'plank',
    }))
    boxes.push(...this.boxes)
    const top = span.level
    // The same basin is visible looking down from the next flight.
    this.water = basin(root)
    g.add(0, -1.04, -89.45, 31.65, 3.04, 1.08, frame)
    for (const s of sides) {
      for (let j = 0; j < 5; j++) {
        l.add(s * 1.98, top + 0.021, -88.77 + j * 0.54, 0.19, 0.043, 0.39, ivory)
      }
    }
    for (const [pad, r, col] of [
      [span.finish, 1.91, warm],
      [span.brake, 1.09, ice],
      [span.bell, 0.84, 0xff9890],
      [span.switch, 0.85, coral],
    ]) {
      metal.add(pad.x, pad.y + 0.002, pad.z, r * 2, 0.053, r * 2, dark)
      mark(l, pad, r * 0.9, col)
      metal.add(pad.x, pad.y + 0.024, pad.z, r * 1.44, 0.044, r * 1.44, pad === span.finish ? brass : frame)
    }
    for (let j = 0; j < 9; j++) {
      const a = (j * TAU) / 9
      l.add(
        span.brake.x + 0.46 * Math.cos(a),
        top + 0.061,
        span.brake.z + 0.46 * Math.sin(a),
        0.24,
        0.03,
        0.14,
        ice,
        rotation(-a),
      )
    }
    mark(l, span.brake, 0.417, ice)
    for (const p of [span.bell, span.switch]) {
      for (const s of sides) l.add(p.x + s * 0.177, top + 0.067, p.z, 0.42, 0.041, 0.48, coral, rotation(s * 0.72))
      l.add(p.x, top + 0.067, p.z + 0.11, 0.44, 0.043, 0.44, coral, rotation(0.785))
    }
    for (const b of [g, l, metal]) b.finish()
    g.mesh.castShadow = g.mesh.receiveShadow = true
  }
  rig(set) {
    const fly = set.groups.get('flywheel')
    fly.visible = false
    this.wheels = []
    for (const sign of sides)
      for (const z of [-90.9, -101.13]) {
        const rotor = fly.clone()
        rotor.position.set(sign * 3.67, span.level + 0.41, z + 1.098)
        rotor.visible = true
        set.root.add(rotor)
        this.wheels.push([rotor, sign])
      }
  }
  sync(s) {
    const t = s.t,
      state = s.span,
      g = this.motion,
      l = this.light
    const live = state?.begin != null
    const sec = live ? winchTime(state, t) : 0
    const seated = sec >= span.ready
    const y = span.level
    const ready = seated
    const drop = seated && !state?.lock
    const glow = ready ? (drop && sec > dropAt(0) ? coral : warm) : ice
    const a = ease(0, span.ready, sec) * Math.PI * 1.5
    for (const [rotor, sign] of this.wheels || []) {
      rotor.rotation.z = sign * a
      const { x, y, z } = rotor.position
      l.add(x, y, z + 0.289, 0.269, 0.269, 0.048, glow, rotation(0, 0, sign * a + 0.785))
    }
    for (const side of sides) {
      // Clock fills as the drive winds up. One broken notch per falling panel.
      for (let i = 0; i < 7; i++) {
        const unlocked = seated && (!drop || sec < dropAt(i * 1.77))
        l.add(
          side * (1.51 + i * 0.39),
          y + 0.035,
          -89.596,
          0.311,
          0.06,
          0.25,
          unlocked ? warm : seated ? coral : i <= sec * 2.88 ? ice : dark,
        )
      }
    }
    for (let i = 0; i < span.tiles; i++) {
      const box = this.boxes[i]
      if (!live) {
        box.y = -10
        continue
      }
      const f = slabPose(state, t, i)
      box.x = f.x
      box.y = f.y
      box.z = f.z
      if (f.falling > 0.67 && f.falling < 1) {
        const ripple = (f.falling - 0.67) / 0.33
        for (let j = 0; j < 12; j++) {
          const x = (j % 2 ? 1 : -1) * (1.62 + ripple * 0.76 + 0.79 * Math.sin(j * 11.2))
          const h = lake + 0.15 + (2.6 + (j % 5)) * ripple * (1 - ripple)
          l.add(
            x,
            h,
            f.z + 0.36 * Math.cos(j * 6.95),
            0.095,
            0.17,
            0.122,
            j % 4 ? 0xb0fcf8 : 0x7bd4e2,
            rotation(j, ripple * 2, j * 4),
          )
        }
      }
      if (f.y < lake - 1.64) continue
      const sn = Math.sin(f.tilt),
        cs = Math.cos(f.tilt),
        q = rotation(0, 0, f.tilt)
      const panel = (b, x, y, w, h, d, color, z = 0) =>
        b.add(f.x + x * cs - y * sn, f.y + y * cs + x * sn, f.z + z, w, h, d, color, q)
      const rem = dropAt(i) - sec
      const signal = state.lock ? ice : f.top < 1 ? shade : rem < 0.44 ? coral : warm
      panel(g, 0, -0.073, 4.48, 0.28, 0.985, dark)
      for (let split = 0; split < 3; split++) {
        panel(
          g,
          (split - 1) * 1.17,
          0.024,
          1.155,
          0.334,
          0.952,
          [0xad693d, 0xc38248, 0xcf8e53, 0xb47543][(split + i * 3) % 4],
        )
      }
      for (const side of sides) {
        panel(g, 1.82 * side, 0.12, 0.305, 0.16, 0.961, copper)
        panel(g, 2.093 * side, 0.026, 0.291, 0.36, 0.843, shade)
        panel(l, 2.094 * side, 0.22, 0.155, 0.04, 0.61, signal)
        panel(g, 1.633 * side, 0.188, 0.081, 0.031, 0.941, brass)
        for (const f of [-1, 1]) panel(g, 1.821 * side, 0.204, 0.112, 0.064, 0.113, warm, 0.253 * f)
        panel(g, 1.412 * side, 0.192, 0.27, 0.016, 0.035, 0x99542b, 0.121)
        panel(g, 1.199 * side, 0.192, 0.465, 0.016, 0.026, 0xdb9a58, -0.106)
      }
      if (i % 2) panel(l, 0, 0.201, 0.34, 0.02, 0.105, signal)
      if (f.falling > 0 && f.falling < 1) {
        for (let j = 0; j < 7; j++) {
          const t2 = f.falling
          const x = (j % 2 ? 1 : -1) * (0.8 + (j % 3) * 0.77 + t2 * 0.93)
          const h = y + 0.71 * (j % 3) * t2 - 4.46 * t2 * t2
          g.add(
            x,
            h,
            f.z + ((j % 4) - 1.5) * t2,
            0.063 + j * 0.014,
            0.102,
            0.17,
            j % 2 ? brass : ivory,
            rotation(t2 * 7, j * 1.76, t2 * 11),
          )
        }
      }
    }
    this.water(l, s)
    const won = state?.finished != null
    const age = won ? t - state.finished : 0
    const rise = ease(0, 0.58, age)
    if (s.stage === 2 && (!won || age < 0.55)) {
      const size = 0.89 * (1 - rise)
      l.add(
        span.finish.x,
        y + 1.53 + Math.sin(t * 2.87) * 0.15 + rise * 1.6,
        span.finish.z,
        size,
        size,
        size,
        warm,
        rotation(t * 1.2 + rise * 3, 0, Math.PI / 4),
      )
    }
    if (won) {
      mark(l, span.finish, 1.91 + Math.sin(age * 4) * 0.15, ice)
      for (let i = 0; i < 54; i++) {
        const life = (age - (i % 9) * 0.042) / 1.66
        if (life < 0 || life > 1) continue
        const dx = (i % 2 ? 1 : -1) * (1.35 + life * (0.8 + 0.18 * (i % 8)))
        const h = 0.56 + (10.3 + (i % 6)) * life * (1 - life)
        l.add(
          dx,
          y + h,
          span.finish.z + Math.sin(i * 8.61) * 1.67,
          0.097,
          0.128,
          0.068,
          i % 3 ? warm : ice,
          rotation(i + age * 6, age * 4, age * 7),
        )
      }
    }
    // Both halves of the cradle close flush with the dais as
    // the seal rises. Leave Pip's landing and the stairs in view.
    for (const side of sides) {
      const lift = 1 - ease(0, 0.48, age)
      g.add(side * 0.72, y + 0.093, span.finish.z, 0.46, 0.105, 0.4, brass)
      if (lift > 0.005) {
        g.add(
          side * (0.72 + 0.15 * lift),
          y + 0.096 + 0.452 * lift,
          span.finish.z,
          0.197,
          0.978 * lift,
          0.248,
          brass,
          rotation(0, 0, -side * 0.32),
        )
        l.add(
          side * (0.72 + 0.306 * lift),
          y + 0.1 + 0.912 * lift,
          span.finish.z,
          0.215,
          0.088,
          0.268,
          warm,
          rotation(0, 0, -side * 0.32),
        )
      }
    }
    if (state?.latched) mark(l, state.path === 'duet' ? span.switch : span.brake, 0.91 + 0.136 * Math.sin(6 * t), ice)
    this.helper(g, l, s)
    g.finish()
    l.finish()
  }
}
