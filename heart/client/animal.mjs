import * as T from 'three'
import { wings, crest, muzzle, spine, rudder, tapered } from './flight.mjs'
import { block, pose, sub, seats, release } from './mesh.mjs'
import { mold, parts, shade, along, addAt, mul, bend, pin, porcelain, alloy } from './sculpt.mjs'
import { xyz, anatomy, clamp, mix, ease, twist } from '../sim/parts.mjs'
import { rotate, at, rotation, angles, TAU } from '../sim/math.mjs'
import { sole, bump } from '../sim/stride.mjs'
import { trailTop } from '../sim/grounds.mjs'
import { cheer } from './praise.mjs'
const shell = [0xe4edec, 0xf5f1e3, 0xc5d7db],
  dark = 0x203443,
  carbon = 0x132230,
  steel = 0x788d9d
const axisX = rotation(0, 0, Math.PI / 2),
  axisZ = rotation(0, Math.PI / 2),
  ident = rotation()
export const palette = {
  heart: 0xf25657,
  brick: 0xd2d8d9,
  leg: 0x738b92,
  wing: 0x91b4bf,
  eye: 0xf7f9fa,
  jaw: 0xe4b16c,
}

function paws(model, state, local, inv) {
  const { a, mesh, detail: trim, discs, feet, center, shade } = model
  const { u } = a
  const stride = state.gait * TAU || 0,
    amount = (state.effort || 0) * (1 - ease(0, 0.205, state.air || 0))
  const flat = angles(state.q).yaw
  for (const [i, b] of a.legs.entries()) {
    const f = state.sleep ? null : state.feet[i]
    const side = Math.sign(b.x),
      front = b.z <= center
    const yaw = (f?.yaw ?? flat) + twist(b),
      pitch = f?.pitch || 0
    const q = mul(inv, rotation(yaw, pitch))
    const x = b.x * u,
      z = b.z * u,
      reach = b.n * u
    const heel = f ? local(sole(f, yaw, pitch, 0.095 * u, 0.462 * u)) : xyz(x, (b.y + 0.595 - b.n) * u, z)
    const off = (front ? 1 : -1) * (side || 1)
    const cycle = Math.sin(stride + 0.42) * amount * off
    const hip = xyz(
      x + side * (front ? (model.centerLeg ? 0.031 : -0.069) : 0.126) * u,
      u * (b.y + 0.46 + cycle * 0.077),
      z + cycle * u * 0.078,
    )
    const ankle = at(heel, q, 0, 0.164 * u, 0.085 * u)
    const short = b.n < 1.345
    const lift = f?.lift || 0
    // Fore elbows fold back. The hind knee points forward and its hock
    // folds the other way, leaving the toes free to push off the floor.
    const metatarsal = front || short ? 0 : u * (0.326 + 0.101 * lift)
    const hock = xyz(ankle.x, ankle.y + 0.781 * metatarsal, ankle.z + 0.624 * metatarsal)
    const flex = Math.max(0.38 * u, reach - 0.086 * u - 0.75 * metatarsal)
    const d = Math.hypot(hock.x - hip.x, hock.y - hip.y, hock.z - hip.z)
    const span = flex * (short ? 1.13 : 1.105)
    // A rigid upper link and a sliding piston preserve the proportions
    // of a short leg even at the very end of a loaded stride.
    const thigh = span * 0.505
    const shin = Math.max(span - thigh, d * 1.012 - thigh)
    const bendAxis = rotate(
      rotation(twist(b)),
      xyz(side * (front ? (model.centerLeg ? 0.36 : -0.199) : 1.37), 0, side === 0 ? (front ? -1 : 1) : front ? 1 : -1),
    )
    const knee = bend(hip, hock, thigh, shin, bendAxis.x, 0, bendAxis.z)
    const w = (short ? 0.83 : 1) * u
    mesh.add(hip.x, hip.y, hip.z, 0.722 * u, 0.5 * u, 0.685 * u, dark)
    mesh.bar(hip, knee, 0.57 * w, 0.55 * w, front ? shell[2] : steel)
    mesh.add(knee.x, knee.y, knee.z, 0.47 * w, 0.437 * w, 0.47 * w, dark)
    mesh.bar(knee, hock, 0.262 * w, 0.254 * w, 0xb4c6ce)
    feet[i] = mesh.n
    mesh.add(heel.x, heel.y, heel.z, 0.622 * u, 0.19 * u, 0.924 * u, carbon, q)
    if (!front && !short) {
      trim.bar(hock, ankle, 0.319 * w, 0.32 * w, dark)
      discs.add(hock.x, hock.y, hock.z, 0.342 * w, 0.454 * w, 0.342 * w, steel, axisX)
    }
    const seal = along(knee, hock, (0.772 * span * 0.495) / shin)
    trim.bar(knee, seal, 0.389 * w, 0.378 * w, steel)
    trim.bar(along(knee, seal, 0.778), seal, 0.421 * w, 0.416 * w, dark)
    discs.add(ankle.x, ankle.y, ankle.z, 0.261 * w, 0.49 * w, 0.261 * w, steel, axisX)
    const sock = along(hip, knee, 0.35)
    discs.add(hip.x, hip.y, hip.z, 0.66 * w, 0.8 * u, 0.66 * w, steel, axisX)
    if (side) {
      discs.add(hip.x + side * 0.427 * u, hip.y, hip.z, 0.436 * w, 0.065 * u, 0.436 * w, model.color, axisX)
      discs.add(hip.x + side * 0.462 * u, hip.y, hip.z, 0.205 * w, 0.049 * u, 0.205 * w, carbon, axisX)
      discs.add(knee.x + side * 0.237 * w, knee.y, knee.z, 0.29 * w, 0.075 * w, 0.29 * w, 0xb9c7ce, axisX)
    }
    if (!short) trim.bar(sock, along(hip, knee, 0.68), 0.59 * w, 0.586 * w, shell[0])
    addAt(trim, heel, q, 0, 0.126 * u, -0.055 * u, 0.576 * u, 0.183 * u, 0.751 * u, front ? model.color : steel)
    for (const j of [-1, 1])
      addAt(trim, heel, q, 0.144 * u * j, 0.12 * u, -0.36 * u, 0.252 * u, 0.15 * u, 0.21 * u, 0xe2ecee)
    if (f && !state.sleep && f.y < u * 0.74) {
      const size = 1 - ease(u * 0.14, u * 0.7, f.y)
      if (size > 0.03)
        shade.add(f.x, 0.0095, f.z, u * 1.37, 0.003, u * 1.57, size > 0.57 ? 0x1e2e3b : 0x657276, rotation(yaw))
    }
    model.claim?.(b)
  }
}
function joints(model, state, t, look) {
  const { u } = model.a
  const { turn = 0, effort = 0, lean = 0, sleep = false, alert = 0 } = state
  const expression = state.acting
  const down = (state.look || 0) * (1 - alert) - alert * 0.78
  const time = (state.gait || 0) * TAU,
    air = ease(0, 0.24, state.air || 0)
  const stroke = (state.flap || 0) * TAU
  const r = angles(state.q)
  const head = model.head
  const tick = Math.sin(t * 2.7 + (model.seed % 13))
  const nose = clamp(0.44 * r.pitch, -0.058, 0.044)
  const yaw = sleep ? 0 : clamp(turn * 0.045, -0.217, 0.217) + Math.sin(time + 0.7) * 0.038 * effort
  // A nose with real overhang follows the catch a fraction late.
  const load = model.a.frontLoad * ease(0.52, 0.91, effort) * (1 - air)
  const recoil = load * (-0.054 * Math.cos(2 * time - 0.48) - 0.014 * Math.cos(4 * time - 0.48))
  const pitch = sleep
    ? -0.17
    : recoil - nose + Math.sin(time * 2 + 0.414) * 0.044 * effort * (1 - air) - down * 0.2 + tick * 0.015 + lean * 0.067
  head.q = rotation(
    yaw + (expression?.sweep || 0),
    pitch + (expression?.pitch || 0),
    clamp(-r.roll * 0.61, -0.23, 0.23) + (expression?.tilt || 0),
  )
  const base = xyz(0, head.y, head.z)
  head.p = base
  const tail = model.tail
  let prev = xyz(0, tail.y, tail.z)
  for (const [i, link] of tail.links.entries()) {
    let sweep = sleep
      ? 0
      : (0.058 + effort * 0.245) * Math.sin(time - 0.64 * i + 0.52) +
        0.106 * tick * (1 - effort) -
        clamp(turn * 0.055, -0.41, 0.41)
    // The fin streams behind a flying body instead of beating in time
    // with its tucked feet. Let the tip follow the bank a little later.
    if (tail.finned && !sleep) {
      const trail = 0.16 * Math.sin(t * 2.41 - i * 0.48 + 1.25) - clamp(turn * 0.29, -0.32, 0.32)
      sweep = mix(0.69 * sweep, trail * (0.76 + 0.24 * i), air)
    }
    const twitch = mix(
      (0.19 * effort + 0.067) * Math.sin(2 * time - 0.54 * i) - 0.062 * Math.sin(t * 2.1 - 0.46 * i),
      0.129 * Math.sin(stroke - 0.52 * i - 0.96) - 0.29 * (state.flare || 0),
      air,
    )
    if (expression) sweep += expression.wag * Math.sin(15.8 * state.age - i * 0.74)
    link.q = rotation(
      sweep,
      -(expression?.lift || 0) - 0.14 - 0.039 * i + twitch * 0.53 + air * 0.21 + (sleep ? 0.32 : 0),
      0,
    )
    link.p = prev
    prev = at(prev, link.q, 0, 0, u)
  }
  const blinkT = (t + (model.seed % 11) * 0.702) % 3.829
  const normalBlink = sleep
    ? 1
    : state.paddling != null
      ? Math.max(1 - ease(0.115, 0.227, state.paddling), bump(0.823, 0.877, 0.972, state.paddling))
      : (1 - alert) * Math.max(bump(0, 0.078, 0.165, blinkT), model.seed % 3 ? 0 : bump(0.22, 0.267, 0.34, blinkT))
  const blink = Math.max(normalBlink, expression?.lid || 0)
  const target = look ? clamp(look.x * 0.071, -0.15, 0.15) : 0
  const pupil =
    (expression?.glance || 0) +
    target * (1 - effort) +
    0.024 * Math.sin(time - 0.55) * effort -
    clamp(turn * 0.03, -0.12, 0.12)
  const turnEye = rotation(0, -down * 0.275, 0)
  const { detail, discs, mesh } = model
  for (const { b, p, rig, top, color, fin } of model.rows) {
    const base = rig ? rig.q : ident
    const q = b.r ? mul(base, rotation(twist(b))) : base
    const o = rig ? at(rig.p, base, p.x, p.y, p.z) : p
    const tile = (x, y, z, w, h, d, c, angle) => addAt(detail, o, q, x * u, y * u, z * u, w * u, h * u, d * u, c, angle)
    const stud = (x, y, z, w, h, c, angle) => addAt(discs, o, q, x * u, y * u, z * u, w * u, h * u, w * u, c, angle)
    if (b.kind === 'brick') {
      if (fin) {
        rudder(model, o, q, state, air, t)
        model.claim?.(b)
        continue
      }
      mesh.add(o.x, o.y, o.z, u * 0.986, u * 0.986, u * 0.986, color, q)
      if (top) stud(0, 0.544, 0, 0.557, 0.13, 0xd2dfdd)
      if (b.r && top) tile(0, 0.501, -0.385, 0.243, 0.022, 0.074, model.color)
      if (model.dragon && top) spine(model, b, o, q)
    } else if (b.kind === 'eye') {
      const lens =
        expression && !rig
          ? mul(mul(q, rotation(expression.sweep * 0.48, expression.pitch * 0.7, expression.tilt * 0.82)), turnEye)
          : mul(q, turnEye)
      mesh.add(o.x, o.y, o.z, 0.99 * u, 0.99 * u, 0.99 * u, 0xf5f5ea, lens)
      addAt(detail, o, lens, 0, 0, -0.488 * u, 0.902 * u, 0.844 * u, 0.103 * u, dark)
      addAt(detail, o, lens, 0, 0, -0.544 * u, 0.787 * u, 0.726 * u, 0.039 * u, 0xf5f8fb)
      if (blink < 0.96) {
        const ir = at(o, lens, pupil * u, (-down * 0.17 - 0.05 * blink) * u, -0.566 * u)
        const wide = (expression?.wide || 0) * 0.42 + 0.516 + 0.074 * air + 0.095 * alert
        addAt(discs, ir, lens, 0, 0, 0, u * wide, u * 0.049, u * wide * (1 - 0.9 * blink), 0x102639, axisZ)
        if (blink < 0.7) {
          addAt(discs, ir, lens, -0.071 * u, 0.096 * u, -0.024 * u, 0.14 * u, 0.04 * u, 0.14 * u, 0xffffff, axisZ)
          addAt(discs, ir, lens, 0.101 * u, -0.065 * u, -0.027 * u, 0.066 * u, 0.029 * u, 0.066 * u, 0x95ebf6, axisZ)
        }
      } else if (expression?.arc > 0.8) {
        for (const s of [-1, 1])
          addAt(
            detail,
            o,
            lens,
            0.127 * u * s,
            0.009 * u,
            -0.565 * u,
            0.325 * u,
            0.079 * u,
            0.048 * u,
            dark,
            rotation(0, 0, -0.57 * s),
          )
      } else addAt(detail, o, lens, 0, -0.037 * u, -0.565 * u, u * 0.556, u * 0.064, u * 0.051, dark)
      if (expression?.flush > 0.02)
        for (const s of [-1, 1])
          addAt(
            detail,
            o,
            lens,
            0.277 * u * s,
            -0.209 * u,
            -0.574 * u,
            0.159 * u * expression.flush,
            0.075 * u * expression.flush,
            0.04 * u,
            0xff8991,
          )
      for (const side of [-1, 1]) {
        stud(0.492 * side, 0.006, 0.055, 0.59, 0.074, 0x6a8089, axisX)
        stud(0.542 * side, 0.006, 0.055, 0.445, 0.065, model.color, axisX)
        stud(0.583 * side, 0.006, 0.055, 0.229, 0.036, 0xbbe9df, axisX)
      }
      if (model.pup) {
        const s = Math.sign(b.x)
        const bounce = 0.14 * effort * Math.sin(time + 0.75 * s) + 0.047 * tick
        const sweep = 0.17 + (expression?.tilt || 0) * s + 0.32 * (expression?.lid || 0) + 0.5 * (state.nap ? 1 : 0)
        const ear = rotation(0, -0.18 - 0.11 * effort, s * (-sweep + bounce))
        tile(s * 0.47, 0.62, 0.12, 0.39, 0.79, 0.5, 0x114354, ear)
        tile(s * 0.463, 0.64, -0.155, 0.232, 0.51, 0.08, 0x16b4ad, ear)
        tile(
          0,
          0.356,
          -0.562,
          0.59,
          0.081,
          0.083,
          0x0a394b,
          rotation(0, 0, s * (0.065 + Math.abs(expression?.tilt || 0) * 0.29)),
        )
      }
      if (model.dragon) crest(model, o, q, tile, stud, top)
      if (top) stud(0, 0.531, 0, 0.5, 0.108, 0xd2dfdd)
    } else if (b.kind === 'jaw') {
      if (model.dragon) muzzle(model, o, q, tile)
      else if (model.pup) {
        tile(0, 0.234, 0, 0.98, 0.484, 0.986, 0xffeed5)
        tile(0, 0.382, -0.436, 0.587, 0.313, 0.279, 0x123245)
        tile(-0.081, 0.463, -0.576, 0.243, 0.046, 0.028, 0x77a1ac)
      } else tile(0, 0.221, 0, 0.975, 0.442, 0.991, 0xffb033)
      tile(0, 0.03, -0.057, 0.854, 0.144, 0.832, carbon)
      const gape = mix(0.078 + 0.07 * Math.cos(time * 2 + 0.32), 0.089 + 0.068 * Math.sin(stroke - 0.14), air)
      const ang = -(state.jaw || 0) * 0.79 - (sleep ? 0 : effort * gape)
      const joint = at(o, q, 0, -0.092 * u, 0.35 * u)
      const hinge = mul(q, rotation(0, ang))
      addAt(
        detail,
        joint,
        hinge,
        0,
        -0.106 * u,
        -(model.dragon ? 0.545 : 0.458) * u,
        0.91 * u,
        0.221 * u,
        (model.dragon ? 1.19 : 1.053) * u,
        model.dragon ? 0x14566d : model.pup ? 0xed8942 : 0xe68b1f,
      )
      tile(0, -0.046, 0.291, 0.91, 0.426, 0.33, dark)
      for (const side of [-1, 1])
        stud(0.477 * side, -0.071, 0.305, 0.232, 0.086, model.dragon ? 0xffb848 : steel, axisX)
    } else if (b.kind === 'ballast') {
      tile(0, 0, 0, 0.932, 0.99, 0.94, 0x1b334a)
      for (const s of [-1, 1]) {
        tile(0, s * 0.35, 0, 1.026, 0.126, 1.014, 0x7a9fb2)
        tile(s * 0.47, 0, 0, 0.085, 0.96, 0.173, 0xffb835)
        stud(0, 0, s * 0.465, 0.55, 0.082, 0xed9427, axisZ)
        stud(0, 0, s * 0.511, 0.31, 0.049, dark, axisZ)
      }
      if (top) stud(0, 0.53, 0, 0.5, 0.12, steel)
    } else if (b.kind === 'seat') {
      tile(0, -0.18, 0, 1.15, 0.56, 1.08, 0x713e2f)
      tile(0, 0.18, 0, 1.26, 0.245, 1.12, 0xdf803e)
      tile(0, 0.389, 0.455, 1.26, 0.51, 0.22, 0x89442b)
      tile(0, 0.62, 0.455, 1.26, 0.119, 0.24, 0xffbc61)
      for (const s of [-1, 1]) {
        tile(0.592 * s, -0.17, 0, 0.098, 0.73, 0.178, 0x462b24)
        stud(0.625 * s, -0.265, 0, 0.233, 0.129, 0xffca76, axisX)
      }
    } else if (b.kind === 'coil') {
      tile(0, 0, 0, 0.8, 0.98, 0.8, carbon)
      for (let i = -2; i <= 2; i++) stud(0, i * 0.169, 0, 1.055, 0.126, 0xc9702e)
      for (const s of [-1, 1]) {
        stud(0, s * 0.438, 0, 0.96, 0.164, 0x274456)
        stud(0, s * 0.534, 0, 0.74, 0.065, 0x48fff1)
        tile(0, 0, s * 0.51, 0.26, 0.767, 0.097, 0x63fdd6)
      }
    } else if (b.kind === 'heart') {
      const pulse = sleep ? 0.83 + 0.123 * Math.sin(t * 2.3) : 0.93 + 0.071 * Math.sin(t * 6.6)
      tile(0, 0, 0, pulse, pulse, pulse, model.info.echo ? 0x46c6bb : palette.heart)
      // The paired side badges are almost edge-on at the jack. Put a
      // matching heart on the exposed front stud until a muzzle covers it.
      if (model.freeChest) {
        const c = model.info.echo ? 0x83fff1 : 0xff5465
        stud(0, 0, -pulse * 0.492, pulse * 0.778, 0.048, 0xf6b64a, axisZ)
        stud(0, 0, -pulse * 0.492 - 0.025, pulse * 0.687, 0.036, 0x17394a, axisZ)
        const z = -pulse * 0.492 - 0.05
        tile(0, -0.039 * pulse, z, 0.292 * pulse, 0.292 * pulse, 0.04, c, rotation(0, 0, Math.PI / 4))
        for (const s of [-1, 1]) stud(0.102 * s * pulse, 0.065 * pulse, z, 0.291 * pulse, 0.04, c, axisZ)
      }
    }
    model.claim?.(b)
  }
}

export class Animal {
  constructor(parent, info) {
    this.info = info
    this.group = new T.Group()
    this.parent = parent
    parent.add(this.group)
    const a = (this.a = anatomy(info.design))
    const { u, legs } = a
    const cells = info.design.cells
    this.dragon = a.lift > 1 && a.wings.some(b => b.n >= 3.35)
    this.freeChest = !cells.some(c => c.x === 0 && c.y === 0 && c.z === -1)
    this.centerLeg = legs.some(b => b.x === 0)
    this.center = legs.reduce((s, l) => s + l.z, 0) / Math.max(1, legs.length)
    const low = Math.min(...legs.map(l => l.z), 0),
      high = Math.max(...legs.map(l => l.z), 0)
    const nose = a.eye?.z ?? a.jaw?.z ?? 0
    const cut = cells.filter(c => c.kind === 'wing' || c.kind === 'leg').map(c => c.z)
    const front = Math.min(low, ...cut)
    const end = Math.max(high, ...cut)
    // Only articulate overhangs beyond the last functional socket. Each
    // segment turns about the seam on its parent, never about world zero.
    const head = (this.head = {
      z: (front - 0.5) * u,
      y: (nose < front ? Math.max(0, (a.eye?.y || 0) * 0.52) : 0) * u,
    })
    const depth = Math.max(0, ...cells.map(c => c.z - end))
    const tail = (this.tail = {
      z: (end + 0.5) * u,
      y: 0,
      links: Array.from({ length: depth }, (_, i) => ({ y: 0, z: (end + 0.5 + i) * u })),
    })
    // Only fit the fin to an exposed centerline tail. A player's wider
    // counterweight or a custom attachment keeps its own brick silhouette.
    const last = cells.filter(b => b.z === end + depth)
    const tip = last[0]
    tail.finned = this.dragon && depth >= 2 && last.length === 1 && tip.kind === 'brick' && !tip.x && !tip.y
    this.rows = cells.map((b, i) => {
      const rig = b.z < front && nose < front ? head : b.z > end ? tail.links[b.z - end - 1] : null
      const top = !cells.some(c => c.x === b.x && c.z === b.z && c.y === b.y + 1)
      return {
        b,
        p: xyz(b.x * u, b.y * u - (rig?.y || 0), b.z * u - (rig?.z || 0)),
        rig,
        top,
        fin: tail.finned && b === tip,
        color: shell[(i + 1) % 3],
      }
    })
    this.edges = [-1, 1].map(
      s =>
        s *
        (Math.max(0, ...cells.filter(b => b.y === 0 && b.z === 0 && b.kind !== 'wing').map(b => s * b.x)) + 0.498) *
        u,
    )
    this.feet = []
    this.mesh = parts(this.group, cells.length * 6 + 12)
    this.detail = parts(this.group, cells.length * 9 + 30 + a.wings.length * 6, undefined, porcelain)
    this.discs = parts(this.group, cells.length * 11 + 22, pin, alloy)
    const accents = this.dragon ? cells.reduce((n, c) => n + (c.kind === 'eye' ? 8 : c.kind === 'jaw' ? 2 : 1), 0) : 0
    this.vanes = a.wings.length
      ? parts(this.group, a.wings.length * 14 + accents + (tail.finned ? 6 : 0), tapered, porcelain)
      : null
    this.shade = shade(parent, legs.length + 1)
    this.seed = info.who.seed
    this.color = seats[info.id % 4]
  }
  // Only the workbench builds this index. A tap on a boot, an eyelid
  // or the tip of a folded wing selects the underlying attachment cell.
  indexPieces() {
    this.pickable = [this.mesh, this.discs, this.detail, this.vanes].filter(Boolean)
    this.claim = b => {
      for (const batch of this.pickable) {
        const ids = (batch.mesh.userData.cells ??= [])
        while (batch.claimed < batch.n) ids[batch.claimed++] = b
      }
    }
  }
  sync(sample, t, room, player) {
    if (this.pickable) for (const batch of this.pickable) batch.claimed = 0
    const { a, mesh, detail, group, shade, discs } = this
    const { p, q, sleep } = sample
    pose(group, p, q)
    if (this.love || sample.praise != null)
      this.love = cheer(
        this.parent,
        this.love,
        sample.praise,
        sample,
        this.a,
        sample.praiseScale ?? Math.max(0.72, this.a.height),
        sample.heartAngle || 0,
      )
    const inv = { x: -q.x, y: -q.y, z: -q.z, w: q.w }
    const local = v => rotate(inv, sub(v, p))
    paws(this, sample, local, inv)
    wings(this, sample, room)
    joints(this, sample, t, player && local(player))
    const u = a.u
    for (const edge of this.edges) {
      const side = Math.sign(edge)
      discs.add(edge, 0, 0, 0.855 * u, 0.131 * u, 0.855 * u, this.info.inStep ? 0xffbc39 : dark, axisX)
      discs.add(
        edge + side * 0.074 * u,
        0,
        0,
        0.691 * u,
        0.083 * u,
        0.691 * u,
        this.info.inStep ? 0x125969 : this.color,
        axisX,
      )
      const beat = sleep || sample.nap ? 0.68 + 0.175 * Math.sin(t * 2.3) : 0.93 + 0.095 * Math.sin(t * 6.6)
      const hub = edge + side * 0.127 * u
      const size = 0.221 * u * beat
      detail.add(
        hub,
        -0.029 * u,
        0,
        0.052 * u,
        1.216 * size,
        1.216 * size,
        this.info.echo ? 0x65ffec : 0xff4857,
        rotation(0, Math.PI / 4),
      )
      for (const k of [-1, 1])
        discs.add(
          hub,
          0.066 * u,
          k * 0.099 * u,
          size * 1.19,
          0.056 * u,
          size * 1.19,
          this.info.echo ? 0x65ffec : 0xff4857,
          axisX,
        )
    }
    if (this.claim) this.claim(this.info.design.cells.find(b => b.kind === 'heart'))
    mesh.finish()
    detail.finish()
    discs.finish()
    this.vanes?.finish()
    const ground =
      room === 'yard' && Math.abs(p.x + 6) < 1.75 && p.z < 4.7 && p.z > -5.1
        ? 0.084 * (1 + Math.floor((4.7 - p.z) / 1.4))
        : room === 'complex'
          ? trailTop(p.z)
          : 0
    if (p.y - ground < a.height + 1.5)
      shade.add(p.x, ground + 0.006, p.z, a.width * 1.74, 0.006, a.length * 1.36, 0x687786, qYaw(q))
    shade.finish()
  }
  detailLevel(distance, far) {
    const tiny = far && distance > 77
    if (this.vanes) this.vanes.mesh.visible = this.vanes.mesh.castShadow = !tiny
    this.discs.mesh.visible = !tiny
    this.detail.mesh.visible = !tiny
    this.mesh.mesh.geometry = tiny ? block : mold
    this.shade.mesh.visible = !tiny
    this.mesh.mesh.castShadow = this.detail.mesh.castShadow = this.discs.mesh.castShadow = !tiny
  }
  dispose() {
    if (this.love) release(this.love)
    release(this.group)
    this.shade.dispose()
  }
}
function qYaw(q) {
  const l = Math.hypot(q.y, q.w) || 1
  return { x: 0, y: q.y / l, z: 0, w: q.w / l }
}
