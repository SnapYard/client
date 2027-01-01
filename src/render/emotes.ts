import { Euler, Quaternion, Vector3, type Group, type MeshPhysicalMaterial } from 'three'
import { CLAP_FIRST, CLAP_STEP, EMOTES, type Emote, type EmotePlay } from '../core/emotes.ts'
import { fresh, itemOf, type Look } from '../core/look.ts'
import { voiceOf } from '../core/voices.ts'
import { CHUCKLES } from './chuckles.ts'
import { CLAP, dance, type Arm } from './dance.ts'
import { BODY, BONES } from './body.ts'
import { canvasTexture, drawFaceSheet } from './dress.ts'
import { PALM, palmTurn } from './figure/hands.ts'

type Bones = Record<string, Group>
type Pose = {
  left: Arm
  right: Arm
  nod?: number
  glance?: number
  tilt?: number
  bend?: number
  twist?: number
  lean?: number
  jump?: number
  kickL?: number
  kickR?: number
  stride?: number
  shift?: number
  turn?: number
}

const { sin, cos, max } = Math
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))
function hop(t: number, start: number, span: number) {
  const u = (t - start) / span
  return max(0, 4 * u * (1 - u))
}

/** One held beat from every performance for the picker. */
export const SNAP: Record<Emote, number> = {
  wave: 0.74,
  cheer: 0.63,
  dance: 2.18,
  clap: 1.13,
  bow: 1,
  laugh: 0.62,
  shrug: 0.48,
  point: 0.82,
}

export function expression(l: Look, move: Emote): Look {
  const face = { ...l }
  const mouth = {
    wave: 'grin',
    cheer: 'open',
    dance: 'smirk',
    clap: 'grin',
    bow: 'smile',
    laugh: 'open',
    shrug: 'oh',
    point: 'smirk',
  }[move]
  // Keep painted masks, mechanical features and custom colors intact.
  if (l.mouth[0] !== 'none' && !itemOf('mouth', l.mouth[0])?.keeps) face.mouth = fresh('mouth', mouth)
  if (!itemOf('gaze', l.gaze[0])?.keeps) {
    if (move === 'laugh' || move === 'bow') face.gaze = fresh('gaze', 'happy')
    if (move === 'shrug' || move === 'cheer') face.gaze = fresh('gaze', 'wide')
  }
  if (move === 'shrug') face.brows = ['worried', l.brows[1], l.brows[2]]
  return face
}

const _armL: Arm = [0, 0, 0, 0],
  _armR: Arm = [0, 0, 0, 0],
  _pose: Pose = { left: _armL, right: _armR }

function clearPose() {
  _pose.left = _armL
  _pose.right = _armR
  _pose.nod =
    _pose.glance =
    _pose.tilt =
    _pose.bend =
    _pose.twist =
    _pose.lean =
    _pose.jump =
    _pose.kickL =
    _pose.kickR =
    _pose.stride =
    _pose.shift =
    _pose.turn =
      undefined
  return _pose
}

function setArm(out: Arm, lift: number, spread: number, roll = PALM.in, bend = 0) {
  out[0] = lift
  out[1] = spread
  out[2] = roll
  out[3] = bend
}

function laugh(t: number, voice: string): Pose {
  const times = CHUCKLES[voice] ?? CHUCKLES.builder
  const first = times[0] * 0.001,
    last = times[times.length - 1] * 0.001
  let pulse = 0
  for (let i = 0; i < times.length; i++) {
    const ms = times[i]
    const width = Math.min(0.17, (ms - (times[i - 1] ?? 0)) * 0.00066, ((times[i + 1] ?? 3000) - ms) * 0.00066)
    const strength = ((1 - (0.48 * i) / times.length) * width) / 0.17
    pulse = Math.max(pulse, strength * (1 - ease(Math.abs(t - ms * 0.001) / width)))
  }
  const fold = ramp(t, first - 0.26, first) * ramp(t, last + 0.27, last)
  const breath = ramp(t, last, last + 0.27)
  const p = clearPose()
  setArm(_armL, 1.1 + 0.1 * pulse, -0.66, 1.1)
  setArm(_armR, 1.83 + 0.14 * pulse, -0.39, 1.15)
  p.bend = 0.05 - 0.16 * fold - 0.2 * pulse + 0.075 * breath
  p.nod = 0.21 - 0.1 * fold - 0.18 * pulse + 0.11 * breath
  p.twist = 0.16 * sin(5 * t)
  p.tilt = 0.09 + 0.05 * pulse
  p.lean = 0.09 * sin(6 * t)
  return p
}

function sample(move: Emote, t: number, clock: number, pitch: number, voice: string): Pose {
  if (move === 'dance') return dance(clock, t)
  if (move === 'laugh') return laugh(t, voice)
  const p = clearPose()
  switch (move) {
    case 'wave': {
      const hi = sin((t - 0.28) * 10) * ramp(t, 0.16, 0.48) * ramp(t, 2.1, 1.7)
      setArm(_armL, 0.1, 0.28)
      setArm(_armR, 2.76 + 0.12 * hi, 0.59 + 0.36 * hi, PALM.back + 0.15 * hi)
      p.nod = 0.055 * sin(t * 6)
      p.tilt = 0.12 - 0.052 * hi
      p.twist = -0.12
      p.lean = 0.08
      p.glance = 0.1
      return p
    }
    case 'point': {
      const out = ramp(t, 0.18, 0.42),
        tap = hop(t, 0.42, 0.22) + 0.55 * hop(t, 0.95, 0.25)
      setArm(_armL, -0.35 * out, 0.27)
      setArm(_armR, (1.68 + pitch) * out + 0.13 * tap, 0.21 * cos(pitch), PALM.in + (PALM.back - PALM.in) * out)
      p.twist = 0.23 * out
      p.glance = -0.23 * out
      p.bend = -0.11 * out
      p.nod = 0.11 - 0.12 * tap + 0.58 * pitch * out
      return p
    }
    case 'cheer': {
      const a = hop(t, 0.35, 0.56),
        b = hop(t, 1.12, 0.45),
        jump = a + b
      const land = hop(t, 0.1, 0.25) + hop(t, 0.91, 0.21) + hop(t, 1.57, 0.22)
      const up = ramp(t, 0.21, 0.42) - 0.22 * land
      setArm(_armL, 2.82 * up, 0.36 + 0.32 * up, 2.5)
      setArm(_armR, 2.82 * up, 0.36 + 0.32 * up, 2.5)
      p.jump = a * 0.35 + b * 0.24 - 0.043 * land
      p.bend = jump * 0.13 - land * 0.28
      p.nod = 0.15 * jump
      p.tilt = 0.12 * (a - b)
      p.kickL = 0.64 * a - 0.38 * b
      p.kickR = 0.64 * b - 0.38 * a
      p.stride = 0.32 * jump
      return p
    }
    case 'clap': {
      // Brief contact followed by a slower release, with a little follow-through in the shoulders.
      const count = Math.min(4, max(0, Math.round((t - CLAP_FIRST) / CLAP_STEP)))
      const since = t - (CLAP_FIRST + count * CLAP_STEP)
      const hit = 1 - ease(Math.abs(since) / (since < 0 ? 0.12 : 0.18))
      setArm(_armL, 1.39 + 0.08 * hit, 0.04 + (CLAP.spread - 0.04) * hit, PALM.carry, CLAP.bend * hit)
      p.right = _armL
      p.bend = -hit * 0.06
      p.nod = 0.08 - 0.1 * hit
      p.tilt = 0.065
      p.twist = -0.06
      return p
    }
    case 'bow': {
      const fold = ramp(t, 0.19, 0.88) * ramp(t, 1.86, 1.29)
      setArm(_armL, -0.38 * fold, 0.42 - 0.12 * fold)
      setArm(_armR, 1.14, -0.69, 1.38)
      p.bend = -0.94 * fold
      p.twist = 0.12
      p.glance = -0.13
      p.nod = -0.23 * fold
      p.lean = 0.04
      return p
    }
    case 'shrug': {
      const up = hop(t, 0.25, 0.51) + 0.65 * hop(t, 1.13, 0.39)
      setArm(_armL, 1.7 + 0.63 * up, 0.87, 0.25)
      setArm(_armR, 1.65 + 0.61 * up, 0.88, 0.25)
      p.tilt = -0.23
      p.nod = 0.08 + up * 0.06
      p.glance = 0.25 * sin(t * 4)
      p.lean = 0.09
      p.bend = 0.075
      return p
    }
  }
}

const pivot = new Vector3().fromArray(BONES.torso.at),
  wrist = new Quaternion(),
  _bend = new Quaternion(),
  ACROSS = new Vector3(1, 0, 0),
  angles = new Euler()
const splay = BODY.splay,
  SIDES = [-1, 1] as const,
  JOINTS = ['head', 'armL', 'armR'] as const,
  REST_PARTS = ['head', 'armL', 'armR', 'torso'] as const
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const _poseOpts: { yaw: number; voice: string; robe: boolean } = { yaw: 0, voice: 'builder', robe: false }

// On this toy the head and arm pivots are siblings of the chest. Hinge them about
// the waist together, keeping the neck and shoulder pins seated through a deep bow.
export function poseEmote(
  b: Bones,
  body: Group,
  move: Emote,
  t: number,
  clock: number,
  k = 1,
  pitch = 0,
  { yaw = 0, voice = 'builder', robe = false }: { yaw?: number; voice?: string; robe?: boolean } = {},
) {
  const p = sample(move, t, clock, pitch, voice)
  body.position.y = mix(body.position.y, p.jump ?? 0, k)
  // A long robe is a single rigid piece. Shuffle inside its hem and turn on a narrower stance.
  const step = robe ? 0.05 : 1
  const stance = (p.stride ?? 0) * step
  const shift = (p.shift ?? 0) * (robe ? 0.22 : 1)
  const turn = (p.turn ?? 0) * k
  const pin = BONES.legR.at[0] + sin(stance) * BONES.legR.at[1]
  // Rotate about the supporting foot, even when the figure faces away from the camera.
  const x = shift * k + pin * (1 - cos(turn)),
    z = pin * sin(turn)
  body.position.x = x * cos(yaw) + z * sin(yaw)
  body.position.z = z * cos(yaw) - x * sin(yaw)
  body.rotation.y = yaw + turn
  const chest = b.torso
  chest.rotation.set((p.bend ?? 0) * k, mix(chest.rotation.y, p.twist ?? 0, k), (p.lean ?? 0) * k, 'YXZ')
  seatJoints(b)
  const head = b.head.rotation
  head.set(mix(head.x, p.nod ?? 0, k), mix(head.y, p.glance ?? 0, k), mix(head.z, p.tilt ?? 0, k))
  b.head.quaternion.premultiply(chest.quaternion)
  for (let si = 0; si < 2; si++) {
    const side = SIDES[si],
      right = side === 1,
      arm = right ? b.armR : b.armL,
      hand = right ? b.handR : b.handL,
      leg = right ? b.legR : b.legL
    const pair = right ? p.right : p.left,
      lift = pair[0],
      spread = pair[1],
      roll = pair[2] ?? 0
    angles.set(mix(arm.rotation.x, lift, k), arm.rotation.y * (1 - k), mix(arm.rotation.z, side * (spread - splay), k))
    arm.quaternion.setFromEuler(angles).premultiply(chest.quaternion)
    hand.quaternion.slerp(palmTurn(side, roll, wrist).multiply(_bend.setFromAxisAngle(ACROSS, -(pair[3] ?? 0))), k)
    leg.rotation.x = mix(leg.rotation.x, ((right ? p.kickR : p.kickL) ?? 0) * step, k)
    // Keep the planted foot on its stud as the weight shifts to the other side.
    const stride = side * stance
    const rollOut = p.shift === undefined ? stride : Math.asin(sin(stride) - shift / BONES.legR.at[1])
    leg.rotation.z = mix(leg.rotation.z, rollOut, k)
  }
}

export function seatJoints(b: Bones) {
  for (let i = 0; i < JOINTS.length; i++) {
    const part = JOINTS[i]
    b[part].position.fromArray(BONES[part].at).sub(pivot).applyQuaternion(b.torso.quaternion).add(pivot)
  }
}

export function restEmote(b: Bones, body: Group) {
  body.position.x = body.position.z = body.rotation.y = 0
  for (let i = 0; i < REST_PARTS.length; i++) {
    const part = REST_PARTS[i]
    b[part].position.fromArray(BONES[part].at)
    b[part].rotation.set(0, 0, 0, 'XYZ')
  }
}

// Hold just the last drawn pose when interrupting a loop or changing moves.
// The legs and hands blend into the current walking pose as soon as the player moves.
function snapshot(b: Bones, body: Group, at: number) {
  const parts = ['torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR'].map(
    key => [b[key], b[key].quaternion.clone()] as const,
  )
  const origin = body.position.clone(),
    facing = body.quaternion.clone().premultiply(body.parent!.quaternion)
  const local = new Quaternion()
  return (clock: number) => {
    const weight = ease(1 - (clock - at) / 0.19)
    if (!weight) return false
    body.position.lerp(origin, weight)
    body.quaternion.slerp(local.copy(body.parent!.quaternion).invert().multiply(facing), weight)
    for (const [part, q] of parts) part.quaternion.slerp(q, weight)
    seatJoints(b)
    return true
  }
}

/** A single extra face print per performer, allocated on the first expression. */
export class Performance {
  active = false
  private print: ReturnType<typeof canvasTexture> | null = null
  private painted: Emote | null = null
  private fade: ReturnType<typeof snapshot> | null = null
  private voice = 'builder'
  private joined = false
  private last: EmotePlay | undefined
  private robe = false
  /** For these clothes from now on. */
  reset(l: Look) {
    this.robe = !!itemOf('legs', l.legs[0])?.robe
    this.painted = null
    this.joined = false
    this.last = undefined
    this.fade = null
  }
  dispose() {
    this.print?.dispose()
  }
  prepare(b: Bones, body: Group, p: EmotePlay | undefined, clock: number, blend: boolean) {
    if (!this.active) return
    if (!blend || (!this.last && p)) this.fade = null
    if (this.last && (p?.start !== this.last.start || p.move !== this.last.move)) {
      const stillPlaying = clock - this.last.start < EMOTES[this.last.move].seconds - 0.05
      this.fade = blend && stillPlaying ? snapshot(b, body, p?.start ?? clock) : null
      this.joined = !!p && !!this.fade
    }
    restEmote(b, body)
  }

  play(b: Bones, body: Group, l: Look, m: MeshPhysicalMaterial, p: EmotePlay | undefined, clock: number, yaw: number) {
    this.perform(b, body, l, m, p, clock, yaw)
    this.last = p
    if (!p) this.joined = false
    if (this.fade) {
      if (this.fade(clock)) this.active = true
      else this.fade = null
    }
  }
  private perform(
    b: Bones,
    body: Group,
    l: Look,
    m: MeshPhysicalMaterial,
    p: EmotePlay | undefined,
    clock: number,
    yaw: number,
  ) {
    this.active = false
    if (!p || clock < p.start) return
    const t = clock - p.start,
      left = EMOTES[p.move].seconds - t
    if (left <= 0) return
    const k = (this.joined ? 1 : ease(t / 0.28)) * ease(left / 0.28)
    const turn = Math.atan2(sin(p.yaw - yaw), cos(p.yaw - yaw))
    const facing = mix(body.rotation.y, turn, (this.joined ? 1 : ease(t / 0.35)) * ease(left / 0.34))
    if (p.move === 'laugh' && (this.last?.move !== 'laugh' || p.start !== this.last.start)) this.voice = voiceOf(l)
    _poseOpts.yaw = facing
    _poseOpts.voice = this.voice
    _poseOpts.robe = this.robe
    poseEmote(b, body, p.move, t, clock, k, p.pitch, _poseOpts)
    this.active = true
    if (k < 0.4) return
    if (!this.print) this.print = canvasTexture(document.createElement('canvas'))
    if (this.painted !== p.move) {
      drawFaceSheet(expression(l, p.move), false, this.print.image as HTMLCanvasElement)
      this.print.needsUpdate = true
      this.painted = p.move
    }
    m.map = this.print
  }
}
