import * as THREE from 'three'
import { BODY } from './body.ts'
import { grasp, PALM, palmTurn } from './figure/hands.ts'
import { lay } from './figure/riding.ts'
import { elbows } from './figure/elbows.ts'
import type { Lent } from './figure/walk.ts'
import { BOW, PLUNGE } from '../core/heroes.ts'
import type { Battle, Fighter } from '../core/battle.ts'

const _draw = new THREE.Euler(0, 0, 0, 'YXZ'),
  _turn = new THREE.Quaternion()
export function pull(f: Fighter, battle: Battle) {
  return f.deed?.do === 'draw' && !f.down && !battle.on(f, 'stun')
    ? Math.min(1, (f.deed.t / BOW.time) * (battle.on(f, 'hawk') ? 2.4 : 1))
    : 0
}

const X = new THREE.Vector3(1, 0, 0),
  _wrist = new THREE.Quaternion()
const ease = (k: number) => k * k * (3 - 2 * k),
  mix = (a: number, b: number, k: number) => a + (b - a) * k
const drawn = new WeakMap<THREE.Object3D, { at: number; charge: number; pitch: number }>()
/** Charge controls how far the shoulders turn, the aim controls the difference in hand height. */
function drawBow(b: Record<string, THREE.Group>, body: THREE.Object3D, f: Fighter, battle: Battle) {
  let shot = drawn.get(body)
  if (f.deed?.do === 'draw') {
    grasp(b.handR)
    const {
      pos,
      intent: { aim },
    } = f
    const pitch = aim.lengthSq() ? Math.atan2(aim.y - pos.y - 1.15, Math.hypot(aim.x - pos.x, aim.z - pos.z)) : 0
    if (!shot) drawn.set(body, (shot = { at: 0, charge: 0, pitch: 0 }))
    shot.at = battle.time
    shot.charge = pull(f, battle)
    shot.pitch = THREE.MathUtils.clamp(pitch, -0.63, 0.76)
  }
  if (!shot || battle.time < shot.at || battle.time - shot.at > 0.3) {
    if (shot) drawn.delete(body)
    return
  }
  const { charge, pitch, at } = shot,
    recovery = 1 - ease(THREE.MathUtils.clamp((battle.time - at - 0.047) / 0.253, 0, 1)),
    k = ease(Math.min(1, charge / 0.19)) * recovery,
    turn = 0.27 + 0.69 * ease(charge),
    lift = 0.085 + Math.sin(pitch) * 0.209,
    rise = Math.sin(turn) * Math.sin(pitch) * 0.266,
    kick = Math.sin(Math.min(1, (battle.time - at) * 6.35) * Math.PI)
  body.rotation.y = -turn * k
  body.rotation.x *= 1 - k
  body.rotation.z *= 1 - k
  b.head.rotation.y = turn * k
  b.head.rotation.x = mix(b.head.rotation.x, pitch * 0.81, k)
  b.torso.rotation.y = 0.08 * k
  for (const side of [-1, 1]) {
    const h = lift - side * rise,
      span = Math.asin((BODY.shoulder[0] * Math.cos(turn)) / Math.sqrt(BODY.reach ** 2 - h * h)),
      up = Math.PI / 2 + Math.asin(h / BODY.reach) + kick * (side < 0 ? 0.065 : 0.14),
      arm = side < 0 ? b.armL : b.armR
    arm.quaternion.slerp(_turn.setFromEuler(_draw.set(up, turn + side * span, -side * BODY.splay)), k)
  }
  b.legL.rotation.x = mix(b.legL.rotation.x, 0.19, k)
  b.legR.rotation.x = mix(b.legR.rotation.x, -0.19, k)
}

type Bones = Record<string, THREE.Group>
/** Both arms at once, forwards by `l` and `r`, out by `lz` and `rz`, and `k` of the way there. */
const armsOf =
  (b: Bones) =>
  (l: number, r: number, k = 1, lz = 0, rz = 0) => {
    b.armL.rotation.x = mix(b.armL.rotation.x, l, k)
    b.armR.rotation.x = mix(b.armR.rotation.x, r, k)
    b.armL.rotation.z = mix(b.armL.rotation.z, lz, k)
    b.armR.rotation.z = mix(b.armR.rotation.z, rz, k)
  }

/** A great axe in both hands: where the right one is on the figure, and which way the head of the axe is from there. */
type Haft = [at: THREE.Vector3, up: THREE.Vector3]
const haft = (at: [number, number, number], up: [number, number, number]): Haft => [
  new THREE.Vector3(...at),
  new THREE.Vector3(...up).normalize(),
]
const READY = haft([0.1, 0.82, -0.36], [0.5, 0.78, -0.37]),
  WARD = haft([0.14, 1, -0.43], [0.9, 0.42, -0.1]),
  // Over the right shoulder, clear of the head, and down across the front.
  RAISED = haft([0.05, 1.3, -0.3], [0.65, 0.6, 0.47]),
  FELLED = haft([0.05, 0.85, -0.4], [0.2, 0.3, -0.3]),
  // The body turns for these.
  COCKED = haft([0.2, 1, -0.42], [0.72, 0.62, -0.3]),
  SWEPT = haft([0.25, 0.95, -0.44], [0.8, 0.22, -0.55]),
  /** How far down the haft the left hand's grip is: `greataxe` and `titanaxe` in blender/wardrobe_held.py. */
  LOWER = 0.285
const _held = haft([0, 0, 0], [0, 1, 0]),
  _low = new THREE.Vector3(),
  _down = new THREE.Vector3()
/** Goes from one hold to the next. */
function heft(b: Record<string, THREE.Group>, ...way: [to: Haft, k: number][]) {
  const [at, up] = _held
  way.forEach(([to, k], i) => {
    at.lerp(to[0], i ? k : 1)
    up.lerp(to[1], i ? k : 1).normalize()
  })
  // The left hand goes where the haft really is once the right one has it.
  _down.copy(lay(b.armR, b.handR, 1, at, up)).negate()
  lay(b.armL, b.handL, -1, _low.copy(at).addScaledVector(_down, LOWER), _down)
}

/** Standing for the selection camera. */
function lineup(b: Bones, body: THREE.Object3D, f: Fighter, t: number) {
  const id = f.hero!.id,
    arms = armsOf(b)
  // Present the broad side of a weapon to the selection camera. The pose is kept on
  // the joints only. Everyone still starts the match at the normal spawn heading.
  const breathe = Math.sin(t * 2.1 + f.id * 2.31)
  const turn = id === 'ranger' ? 0.23 : id === 'rogue' ? -0.19 : id === 'berserker' ? -0.27 : -0.1
  body.rotation.y = turn + 0.014 * breathe
  b.head.rotation.y = -turn + 0.068 * Math.sin(t * 1.51 + f.id)
  b.head.rotation.z = (id === 'rogue' ? 0.067 : 0.01) + 0.021 * breathe
  b.head.rotation.x += 0.036 * breathe
  b.legL.rotation.z = -0.083
  b.legR.rotation.z = 0.083
  body.position.y += 0.008 + 0.008 * breathe
  if (id === 'rogue') {
    arms(1.11 + 0.035 * breathe, 0.74 - 0.03 * breathe, 1, -0.16, 0.26)
    b.armL.rotation.y = 0.54
    b.armR.rotation.y = -0.43
  } else if (id === 'berserker') {
    arms(0.18, 0.99 + 0.045 * breathe, 1, -0.12, 0.19)
    b.armR.rotation.y = -0.17
    b.handR.quaternion.premultiply(_wrist.setFromAxisAngle(X, 0.37))
  } else if (id === 'ranger') {
    arms(1.38 + 0.026 * breathe, 0.49, 1, -0.32, 0.21)
    b.armL.rotation.y = 0.06
    b.handL.quaternion.premultiply(_wrist.setFromAxisAngle(X, -0.16))
  } else if (id === 'wizard') {
    arms(0.41, 1.46 + 0.02 * breathe, 1, -0.24, 0.22)
    b.armR.rotation.y = -0.08
  } else arms(0.61, 0.97 + 0.027 * breathe, 1, -0.39, 0.24)
}

/** A swing of whatever they hold: up, through and back. */
function strike(b: Bones, body: THREE.Object3D, f: Fighter) {
  const id = f.hero!.id,
    d = f.deed!,
    arms = armsOf(b)
  const { wind, end } = d.blow!,
    lasts = Math.max(0.11, wind * 0.42),
    up = ease(Math.min(1, d.t / (wind * 0.8))),
    cut = ease(Math.min(1, Math.max(0, d.t - Math.min(wind * 0.85, wind - lasts * 0.6)) / lasts)),
    back = ease(Math.max(0, Math.min(1, (d.t - wind - 0.16) / Math.max(0.05, end - wind - 0.16)))),
    k = Math.min(1, d.t / 0.05) * (1 - back * 0.7),
    side = d.n! % 2 ? -1 : 1
  const high = mix(mix(1.2, 2.75, up), 0.55, cut),
    turn = side * mix(-0.65 * up, 0.75, cut)
  if (d.blow!.heavy) {
    heft(b, [READY, 1], [RAISED, up], [FELLED, cut], [READY, back])
    body.rotation.x = mix(0.16 * up, -0.55, cut) * k
  } else if (id === 'berserker') {
    heft(b, [READY, 1], [COCKED, up], [SWEPT, cut], [READY, back])
    b.torso.rotation.y = turn * 1.5 * k
    body.rotation.y = turn * 0.95 * k
  } else if (id === 'rogue') {
    const n = d.n!
    for (const [hand, on] of [
      [b.handR, n !== 1],
      [b.handL, n !== 0],
    ] as const)
      if (on) hand.quaternion.premultiply(_wrist.setFromAxisAngle(X, -1.05 * cut * k))
    const l = n === 1 || n === 2 ? high * 0.8 : 0.7,
      r = n === 0 || n === 2 ? high * 0.8 : 0.7
    arms(l, r, k, n === 1 ? 0.5 * cut : 0.1, n === 0 ? -0.5 * cut : -0.1)
    b.torso.rotation.y = (n === 0 ? 1 : n === 1 ? -1 : 0) * mix(-0.4, 0.6, cut) * k
  } else if (id === 'raider' || id === 'ranger') {
    // The whole body goes into it: right around one way, back the other, and the third straight over the top.
    if (id === 'ranger') palmTurn(1, PALM.carry, b.handR.quaternion)
    const over = d.n! >= 2,
      leap = d.n === PLUNGE,
      wide = side * mix(-1.2 * up, 1.15, cut)
    // The wrist straightens, so that the blade carries on where the arm ends.
    b.handR.quaternion.premultiply(_wrist.setFromAxisAngle(X, (over ? -1.05 * cut : -1.2 * up) * k))
    if (over) {
      arms(mix(0.5, 1.1, up), mix(mix(1.2, 3.05, up), 0.7, cut), k, -0.3, 0)
      body.rotation.x += mix(0.24 * up, -0.42, cut) * k
      if (leap) {
        // Both arms up and the knees tucked, then everything comes down at once.
        arms(mix(mix(0.7, 2.7, up), 1.2, cut), mix(mix(1.2, 3.25, up), 1.45, cut), k, -0.12, 0)
        body.rotation.x += mix(0.12 * up, 0.04, cut) * k
        b.legL.rotation.x = mix(b.legL.rotation.x, 1.05 * (1 - cut), up * k)
        b.legR.rotation.x = mix(b.legR.rotation.x, -0.5 * (1 - cut), up * k)
      }
    } else {
      arms(0.45, mix(mix(1.1, 1.85, up), 1.35, cut), k, -0.45, side * mix(0.95 * up, -0.55, cut))
      b.torso.rotation.y = wide * 0.7 * k
      body.rotation.y = wide * 0.5 * k
    }
  } else {
    arms(0.4, high, k, -0.3, mix(0.5, -0.55, cut))
    b.torso.rotation.y = -turn * k
  }
  b.legL.rotation.x += 0.35 * cut * k
  b.legR.rotation.x -= 0.3 * cut * k
}

/** What of a hero is posed with the legs, too: a fall, a leap, a roll. The rest is done on their feet. */
const legless = (f: Fighter, battle: Battle) =>
  f.down ||
  battle.phase === 'lobby' ||
  f.deed?.do === 'leap' ||
  f.deed?.do === 'grapple' ||
  f.deed?.do === 'dodge' ||
  (f.deed?.do === 'swing' && f.deed.n === PLUNGE && !f.body?.grounded)

/** Poses heroes one after another, and leaves their legs to the gait while they are on their feet. */
export class Stance {
  /** For the figure: what this leaves to the gait. */
  readonly lent: Lent = { legs: 0, arms: 0 }
  private readonly f: Fighter
  private readonly battle: Battle
  private was = 0
  private reach = 0

  constructor(f: Fighter, battle: Battle) {
    this.f = f
    this.battle = battle
  }
  readonly pose = (b: Bones, body: THREE.Object3D) => {
    const { f, battle, lent } = this,
      { time } = battle,
      dt = THREE.MathUtils.clamp(time - this.was, 0, 0.1),
      on = legless(f, battle) ? 0 : 1
    this.was = time
    lent.legs += THREE.MathUtils.clamp(on - lent.legs, -dt / 0.2, dt / 0.2)
    lent.aloft = !!f.body && !f.body.grounded
    // The gait has a bob and a sway of its own.
    if (body.position.y > 0) body.position.y *= 1 - lent.legs
    body.rotation.z *= 1 - lent.legs
    stance(b, body, f, battle)
    // Straight as a blow lands, and well bent on the way there and at a run.
    const d = f.deed,
      blow = d?.do === 'swing' ? Math.min(1, Math.max(0, 1 - Math.abs(d.t - d.blow!.wind) / 0.12)) : 0,
      run = f.body ? Math.min(1, Math.hypot(f.body.vel.x, f.body.vel.z) / 7) : 0,
      two = f.hero!.id === 'berserker' && !f.down && battle.phase !== 'lobby'
    this.reach += ((d || f.blocking ? 0.05 : 0.06 + 0.05 * run) - this.reach) * (1 - Math.exp(-12 * dt))
    const slack = two || d?.do === 'grapple' ? 0 : this.reach * (1 - blow)
    elbows(b, [slack, slack])
  }
}

/** Poses a hero's figure for whatever they are doing, over the top of how they walk. Arms at 0 hang down; more is forwards and up. */
export function stance(b: Record<string, THREE.Group>, body: THREE.Object3D, f: Fighter, battle: Battle) {
  const d = f.deed,
    id = f.hero!.id,
    t = battle.time,
    two = id === 'berserker'
  const arms = armsOf(b)
  if (f.down) {
    body.rotation.set((Math.PI / 2) * 0.97, 0, 0)
    body.position.y = 0.16
    body.position.z = -0.7
    arms(0.5, 0.25, 1, -0.7, 0.6)
    b.legL.rotation.x = 0.12
    b.legR.rotation.x = -0.05
    return
  }
  body.position.z = 0
  if (id === 'ranger' && (battle.phase === 'lobby' || (d && d.do !== 'draw'))) drawn.delete(body)
  if (battle.phase === 'lobby') {
    lineup(b, body, f, t)
    return
  }
  if (two && !d) heft(b, [READY, 1])
  if (battle.contest ? battle.contest.winner === f : battle.phase === 'won') {
    const k = 0.5 + Math.sin(t * 7 + f.id) * 0.5
    arms(id === 'ranger' ? 2.7 : 1.2, id === 'ranger' ? 0.4 : 2.5 + k * 0.3)
    body.position.y += k * 0.09
    return
  }
  if (battle.on(f, 'stun')) {
    body.rotation.z += Math.sin(t * 9) * 0.12
    body.rotation.x = 0.2
    arms(0.5, 0.4, 0.8, -0.4, 0.4)
    b.head.rotation.z = Math.sin(t * 7) * 0.2
    return
  }
  b.head.rotation.z = 0
  // Knocked back by a blow, over the top of anything else.
  const jolt = Math.max(0, Math.min(1, (f.until.hurt - t) / 0.18))
  if (jolt && !battle.on(f, 'shield')) {
    body.rotation.x += 0.3 * jolt
    b.head.rotation.x += 0.35 * jolt
    b.armL.rotation.z -= 0.5 * jolt
  }
  const guarding = id === 'raider' && battle.on(f, 'shield'),
    shield = () => {
      const k = ease(THREE.MathUtils.clamp(Math.min(t - f.raised, (f.until.shield - t) * 0.75) / 0.117, 0, 1))
      b.armL.quaternion.slerp(_turn.setFromEuler(_draw.set(1.23 - 0.22 * jolt, -0.76, 0.18)), k)
      if (!d) {
        b.armR.rotation.x = mix(b.armR.rotation.x, 1.45, k)
        b.armR.rotation.y = mix(b.armR.rotation.y, -0.28, k)
        b.legL.rotation.x = mix(b.legL.rotation.x, 0.23, k * 0.85)
        b.legR.rotation.x = mix(b.legR.rotation.x, -0.17, k * 0.85)
        body.rotation.y += 0.1 * k
        body.rotation.x -= 0.1 * k
        b.torso.rotation.y = mix(b.torso.rotation.y, 0.15, k)
      }
    }
  if (f.blocking) {
    if (two) heft(b, [WARD, 1])
    else if (id === 'rogue') arms(1.7, 1.7, 1, 0.45, -0.45)
    else arms(1.3, 1.75, 1, 0.2, -0.3)
    body.rotation.x -= 0.1
    b.torso.rotation.y = 0.15
    return
  }
  if (!d) {
    if (id === 'ranger') {
      b.armL.rotation.x = 0.91 + b.armL.rotation.x * 0.3
      drawBow(b, body, f, battle)
    }
    if (battle.on(f, 'unseen')) {
      body.rotation.x -= 0.28
      body.position.y -= 0.08
    }
    if (id === 'raider') {
      arms(0.69 + 0.12 * Math.sin(2.6 * t + f.id), 0.83, 0.78, -0.09, 0.22)
      b.armL.rotation.y = -0.28
      if (guarding) shield()
    }
    return
  }
  if (d.do === 'swing') {
    strike(b, body, f)
    // In the forts a timed shield can be up while the sword continues to strike.
    if (guarding) shield()
    return
  }
  if (d.do === 'draw') {
    b.armL.rotation.x = 0.91 + b.armL.rotation.x * 0.3
    drawBow(b, body, f, battle)
    return
  }
  if (d.do === 'cast') {
    const k = Math.sin(Math.min(1, d.t / d.end) * Math.PI)
    arms(0.5, 1.25 + k * 0.55, 1, -0.35 * k, -0.1)
    body.rotation.x -= 0.1 * k
    return
  }
  if (d.do === 'leap') {
    arms(2.6, 2.7, 1, 0.3, -0.25)
    b.legL.rotation.x = 0.9
    b.legR.rotation.x = -0.4
    body.rotation.x = -0.25
    return
  }
  if (d.do === 'grapple') {
    grasp(b.handR)
    arms(0.4, 2.0, 1, -0.5, 0)
    b.legL.rotation.x = -0.5
    b.legR.rotation.x = -0.2
    body.rotation.x = -0.5
    return
  }
  if (d.do === 'dodge') {
    const a = -ease(Math.min(1, d.t / d.end)) * Math.PI * 2,
      c = 0.72
    body.rotation.x = a
    body.position.y = c - c * Math.cos(a) - Math.sin(-a / 2) * 0.22
    body.position.z = -c * Math.sin(a)
    arms(1.6, 1.6, 1, 0.3, -0.3)
    b.legL.rotation.x = b.legR.rotation.x = 1.3 * Math.sin(-a / 2)
    return
  }
  if (id === 'ranger' && d.n === 0) {
    // A volley: leaning back with the bow to the sky, and the string let go halfway.
    const k = ease(Math.min(1, d.t / 0.12)) * (1 - ease(THREE.MathUtils.clamp((d.t - 0.4) / 0.2, 0, 1))),
      held = 1 - ease(THREE.MathUtils.clamp((d.t - 0.16) / 0.05, 0, 1))
    grasp(b.handR, k * held)
    arms(mix(0.9, 2.75, k), mix(0.4, 2.1 + 0.35 * held, k), 1, 0.1 * k, -0.35 * k * held)
    body.rotation.x = 0.34 * k
    b.head.rotation.x = 0.5 * k
    b.legR.rotation.x = -0.35 * k
    return
  }
  const k = Math.sin(Math.min(1, d.t / d.end) * Math.PI)
  arms(1.2 + k * 1.4, 1.2 + k * 1.5, 1, -0.4 * k, 0.4 * k)
  body.rotation.x = 0.12 * k
}
