import * as T from 'three'
import { templeBuilder } from '../../src/render/temple-builder.ts'
import { doll, names } from './doll.mjs'
import { body, boot } from '../sim/figure.mjs'
import { bend, mul, shade } from './sculpt.mjs'
import { xyz, mix, ease, clamp } from '../sim/parts.mjs'
import { rotation, at, TAU } from '../sim/math.mjs'
import { bootPose, bump } from '../sim/stride.mjs'

function arrive(deck, id, wide, outfit) {
  if (outfit) {
    try {
      return templeBuilder(deck, outfit, names, boot.back)
    } catch (error) {
      console.warn('Unable to fit the wardrobe for this crossing.', error)
    }
  }
  return doll(deck, id, wide)
}

const waistHeight = body.waist - body.hipHeight,
  shoulderHeight = body.shoulderHeight - body.waist,
  neck = body.neck - body.waist

function joint(b, p, q) {
  b.position.copy(p)
  b.quaternion.copy(q)
}
const down = new T.Vector3(0, -1, 0),
  bone = new T.Vector3()
function strand(b, a, z, size) {
  bone.set(z.x - a.x, z.y - a.y, z.z - a.z)
  const d = bone.length()
  b.position.copy(a)
  b.scale.set(1, d / size, 1)
  if (d > 1e-5) b.quaternion.setFromUnitVectors(down, bone.normalize())
  else b.quaternion.identity()
}
function bootJoint(j, k, origin, rotation, point) {
  const shoe = j['boot' + k],
    collar = j['gaiter' + k]
  joint(shoe, origin, rotation)
  // Turn the boot shaft toward the shin but keep the foot's heading and
  // leather folds at its ankle. Neither the sole nor the toe moves here.
  const q = collar.quaternion
  q.setFromUnitVectors(
    bone.copy(axis).applyQuaternion(shoe.quaternion),
    legAxis.copy(axis).applyQuaternion(j['shin' + k].quaternion),
  )
  q.multiply(shoe.quaternion).slerp(shoe.quaternion, 0.18)
  collar.position.copy(at(point, q, 0, -boot.ankle, -boot.back))
}
const legAxis = new T.Vector3()
function look(j, head, gaze, t, id) {
  joint(j.head, head, gaze)
  const blink = bump(0, 0.072, 0.159, (t + 1.41 * id + 0.723) % 3.636)
  joint(j.eyes, at(head, gaze, 0, body.eye, -0.0032 * blink), gaze)
  j.eyes.scale.y = 1 - 0.906 * blink
}

// Opposing arms follow the *actual* lead foot, not the travel odometer.
// Suspended running frames keep the knee recovery and head counter-rotation.
export function animateBuilder(rig, w, t, id, shadow, room, finishAge = 0) {
  const j = rig.joints
  rig.grasp(false, false)
  const { p, yaw, gait, effort, run, turn, lean, jump, impact } = w
  const ascent = w.ascent || 0
  const phase = TAU * gait,
    work = ease(0, 0.36, effort) * (1 - jump)
  const effortTurn = clamp(turn / 6, -1, 1)
  const focus = w.focus ?? 0,
    bank = w.bank ?? 0,
    absorb = w.absorb ?? 0
  rig.obj.position.copy(p)
  rig.obj.quaternion.setFromAxisAngle(axis, yaw)
  const pads = w.feet.map((f, i) => {
    const side = i ? 1 : -1
    const { base, q, ankle, lift, angle } = bootPose(f, side, p, yaw, jump)
    if (room === 'complex' && f && f.y > 0.14 && !lift && jump === 0) {
      // Keep the contact patch on the supporting tread. It shortens
      // toward the toe as the heel lifts.
      const shift = clamp(angle * 0.156, -0.113, 0.113)
      shadow.add(
        f.x + Math.sin(f.yaw) * shift,
        f.y - 0.038,
        f.z + Math.cos(f.yaw) * shift,
        0.34,
        0.001,
        0.392 - 2 * Math.abs(shift),
        0x293641,
        rotation(f.yaw),
      )
    } else if (f && base.y + p.y < 0.57 && room !== 'air' && jump < 0.65)
      shadow.add(
        f.x,
        room === 'tunnel' ? 1.049 : 0.0098,
        f.z,
        0.49 - lift * 0.105,
        0.001,
        0.625 - lift * 0.12,
        0x293641,
        rotation(f.yaw),
      )
    return { base, q, ankle, lift }
  })
  const left = pads[0],
    right = pads[1]
  const placement = clamp((left.ankle.z - right.ankle.z) / mix(0.65, 0.8, run), -1, 1)
  const transfer = clamp(left.lift - right.lift, -1, 1)
  const breath = Math.sin(2.72 * t + id * 1.152)
  const steady =
    ease(0.057, 0.231, effort) * (1 - jump) * (1 - ease(0.11, 0.6, impact)) * (1 - ease(1.58, 4.1, Math.abs(turn)))
  // A pendulum drifts through foot contact. Following the ankle alone
  // brakes the hands twice a stride and copies every heel flick into
  // the shoulders. Fade to the actual stance on a pivot or stop.
  const reachPhase = phase - TAU * mix(0.443, 0.566, run)
  const swing = mix(placement, Math.cos(reachPhase), 0.81 * steady * (1 - ease(0.18, 0.64, Math.abs(lean))))
  const shift = transfer * mix(0.026, 0.012, run)
  // The pelvis passes high over a planted walking foot, low over a
  // loaded running leg. Don't add another lift from the airborne boot.
  const walkingRise = 0.021 * Math.cos(2 * (phase - TAU * 0.216))
  const runningRise = 0.028 * Math.cos(2 * (phase - TAU * 0.071))
  const passing = steady * (1 - run) * ease(0.04, 0.86, Math.abs(transfer))
  const strideWeight = work * ease(0.08, 1.12, w.speed ?? 2) * (1 - 0.68 * ease(1.48, 5.16, Math.abs(turn)))
  const hipHeight =
    0.752 -
    0.008 * work -
    0.054 * run +
    strideWeight * mix(walkingRise, runningRise, run) * (1 - 0.75 * ascent) +
    0.009 * passing +
    0.003 * breath -
    0.082 * impact -
    0.043 * absorb -
    0.038 * jump
  const sway = 0.028 * transfer + bank * 0.27
  const hips = xyz(shift + (w.balanceX || 0) - bank * 0.27, hipHeight, -0.009 - 0.029 * lean + (w.balanceZ || 0))
  const hipFrame = rotation(0.209 * swing, -0.027 * work, sway)
  // A low heel on a long stride sets an upper bound on pelvis height.
  // Softly settle the hips before a knee has to snap fully straight.
  for (const [i, pad] of pads.entries()) {
    const hip = at(hips, hipFrame, (i ? 1 : -1) * body.hip, 0, 0)
    const a = pad.ankle
    const rise = Math.sqrt(Math.max(0.182, (0.613 + 0.0047 * passing) ** 2 - (hip.x - a.x) ** 2 - (hip.z - a.z) ** 2))
    const gap = hip.y - a.y - rise
    hips.y -= 0.5 * (gap + Math.sqrt(gap * gap + mix(0.000171, 0.000032, passing)))
  }
  joint(j.hips, hips, hipFrame)
  for (const [i, pad] of pads.entries()) {
    const s = i ? 1 : -1,
      k = i ? 'R' : 'L'
    const hip = at(hips, hipFrame, s * body.hip, 0, 0)
    const to = pad.ankle
    const drive = pad.lift - 0.26
    const knee = bend(hip, to, body.thigh, body.shin, s * (0.072 + 0.067 * drive), -0.042, -1)
    strand(j['thigh' + k], hip, knee, body.thigh)
    strand(j['shin' + k], knee, to, body.shin)
    bootJoint(j, k, pad.base, pad.q, pad.ankle)
  }
  // When the pair stops, look down at the scout. Lift one glove, then
  // nod back in the short space after its call. Use the shared lane clock.
  const glance = ease(0.18, 0.58, finishAge)
  const cheer = ease(0.32, 0.72, finishAge) * (1 - ease(1.13, 1.66, finishAge))
  const nod = ease(0.82, 0.99, finishAge) * (1 - ease(1.02, 1.29, finishAge))
  const alpha = mix(0.093, 0.151, run)
  const torsion = -swing * alpha + Math.sin(reachPhase - 0.2) * work * 0.025
  const shoulders = 0.069 * effortTurn * (1 - jump)
  const drop =
    -0.033 * work -
    0.147 * run -
    0.084 * ascent -
    0.158 * Math.max(0, lean) -
    0.154 * absorb -
    0.144 * jump -
    0.19 * impact
  const roll = -0.019 * transfer + bank
  const chest = rotation(torsion + shoulders, drop + 0.014 * breath - 0.083 * glance - 0.057 * nod, roll)
  const waist = at(hips, hipFrame, 0, waistHeight, 0)
  joint(j.torso, waist, chest)
  const head = at(waist, chest, 0, neck, 0)
  const gaze = rotation(
    torsion * mix(0.33, 0.8, ease(0.04, 0.3, Math.abs(focus))) + focus + 0.075 * Math.sin(t * 1.7 + id) * (1 - work),
    -0.037 - 0.285 * glance - 0.144 * nod + 0.19 * drop + Math.cos(2 * phase + 0.34) * work * 0.007 + 0.017 * breath,
    roll * 0.32,
  )
  look(j, head, gaze, t, id)
  // The wrist trails the upper arm by a fraction of a step. The elbow
  // flexes more as cadence rises, and spreads out for a landing.
  for (const s of [-1, 1]) {
    const k = s > 0 ? 'R' : 'L'
    const shoulder = at(waist, chest, s * body.shoulder, shoulderHeight, 0)
    const pump = swing * s
    const lift = transfer * s
    const gesture = s === 1 ? w.signal || 0 : 0
    const raise = s === 1 ? cheer : 0
    const front = -pump * mix(0.383, 0.98, run)
    // Reaching takes over the arm swing. Adding it to a sprint can
    // drive the thumb through the brim of the helmet.
    const biceps = mix(
      front - 0.15 - 0.074 * run + 0.049 * lift + 0.026 * Math.sin(t * 2.13 + s) + 0.37 * jump,
      1.36 - drop,
      gesture,
    )
    const curl = mix(0.269 + 0.959 * run + work * 0.076 - pump * 0.143 + 0.17 * jump, 0.19, gesture)
    // Lead the wrist around the tool belt and return the palm inward
    // only when the fingers swing clear of the thigh.
    const trail = ease(-0.45, 0.52, pump)
    const spread =
      s * (0.25 + 0.033 * work + 0.048 * run + 0.42 * Math.abs(bank) + 0.019 * lift + 0.67 * jump + 0.356 * impact)
    const upper = mul(
      chest,
      rotation(-s * 0.06, biceps + raise * (1.22 - 0.44 * nod), mix(spread, s * 0.104, gesture) + 0.26 * raise),
    )
    const elbow = at(shoulder, upper, 0, -body.elbow, 0)
    const across = mix(0.07 + 0.174 * run, -0.036 - 0.076 * run, trail)
    const fore = mul(upper, rotation(s * mix(across, 0.08, gesture), curl + 1.12 * raise, -s * 0.065))
    const wrist = at(elbow, fore, 0, body.elbow - body.wrist, 0)
    // The packer has already removed the arm splay. Turn about
    // the forearm here so the palm faces in and the thumb leads.
    const palm = mix(1.35 + 0.14 * run - 0.12 * jump, 2.59, gesture)
    const hand = mul(fore, rotation(s * palm, 0.042 - lift * 0.04, 0))
    joint(j['upper' + k], shoulder, upper)
    joint(j['lower' + k], elbow, fore)
    joint(j['hand' + k], wrist, hand)
  }
  if (p.y < 1.6) {
    const v = room === 'tunnel' ? 1.051 : 0.006
    shadow.add(p.x, v, p.z, 1.22, 0.001, 0.999, 0x6a7784, rotation(yaw))
  }
}
const axis = new T.Vector3(0, 1, 0)
function seated(rig, pose, host, t, id) {
  rig.grasp(true, true)
  const j = rig.joints,
    p = pose.ride
  rig.obj.position.copy(at(host.p, host.q, p.x, p.y, p.z))
  rig.obj.quaternion.copy(host.q)
  if (pose.seatYaw) rig.obj.rotateY(pose.seatYaw)
  const bob = Math.sin(t * 4 + id) * 0.012,
    waist = xyz(0, waistHeight + 0.03 + bob, 0.034)
  const q = rotation(0, -0.18 + bob * 2)
  joint(j.hips, xyz(0, 0.03 + bob, 0.034), rotation())
  joint(j.torso, waist, q)
  const head = at(waist, q, 0, neck, 0),
    gaze = rotation(0.075 * Math.sin(t), -0.02)
  look(j, head, gaze, t, id)
  for (const s of [-1, 1]) {
    const k = s > 0 ? 'R' : 'L'
    const hip = xyz(s * body.hip, 0.03 + bob, 0.034),
      knee = xyz(s * 0.325, -0.041 + bob, -0.177),
      ankle = xyz(s * 0.342, -0.348 + bob, -0.151)
    strand(j['thigh' + k], hip, knee, body.thigh)
    strand(j['shin' + k], knee, ankle, body.shin)
    const toes = rotation(-s * 0.12)
    bootJoint(j, k, at(ankle, toes, 0, -boot.ankle, -boot.back), toes, ankle)
    const up = rotation(0.08 * s, 0.53, 0.24 * s),
      lo = rotation(0.08 * s, 1.43, -0.13 * s)
    const sh = at(waist, q, body.shoulder * s, shoulderHeight, 0)
    const elbow = at(sh, up, 0, -body.elbow, 0)
    joint(j['upper' + k], sh, up)
    joint(j['lower' + k], elbow, lo)
    joint(j['hand' + k], at(elbow, lo, 0, body.elbow - body.wrist, 0), mul(lo, rotation(s * 1.35)))
  }
}
export class Builders {
  constructor(deck, outfit) {
    this.outfit = outfit
    this.root = deck
    this.rigs = new Map()
    this.shade = shade(deck, 12)
    this.shade.finish()
  }
  sync(s, room, wide = false) {
    const models = s.visitors?.length ? [...s.players, ...s.visitors] : s.players
    for (const [id, rig] of this.rigs)
      if (!models.some(m => m.id === id && m.walker)) {
        rig.dispose()
        this.rigs.delete(id)
      }
    for (const m of models) {
      if (m.echo) continue
      const suit = this.outfit?.(m.id)
      let rig = this.rigs.get(m.id)
      // A visitor can appear before their clothes finish loading. A new
      // player can also reuse the same seat between consecutive snapshots.
      if (!rig || (suit && rig.suit !== suit)) {
        rig?.dispose()
        rig = arrive(this.root, m.id, wide, suit)
        rig.suit = suit
        this.rigs.set(m.id, rig)
      }
      const host = m.walker.ride && s.players.find(other => other.id === m.mounted)
      if (host) seated(rig, m.walker, host.pet, s.t, m.id)
      else animateBuilder(rig, m.walker, s.t, m.id, this.shade, room, m.lane?.age)
      rig.syncWear?.(s.t, !!host, m.walker.speed, m.walker.jump)
    }
    this.shade.finish()
  }
  detail(camera, deck, far) {
    for (const rig of this.rigs.values()) {
      const range = bone
        .copy(rig.obj.position)
        .applyQuaternion(deck.quaternion)
        .add(deck.position)
        .distanceTo(camera.position)
      rig.detail(!far && range < 20)
    }
  }
  dispose() {
    for (const v of this.rigs.values()) v.dispose()
    this.rigs.clear()
  }
}
