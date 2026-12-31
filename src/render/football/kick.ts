import * as T from 'three'
import { clamp, LENGTH, qb, SIDE, returner, team, type Field } from '../../core/football/field.ts'
import { freeKick, isKick, atPosts, kickState, type Kick } from '../../core/football/match.ts'
import {
  caughtKick,
  fieldKick,
  grazes,
  kickBall,
  kickerAt,
  kickPath,
  meters,
  onsideLine,
  powerTarget,
  trajectory,
  tune,
} from '../../core/football/kicking.ts'
import { isReturner, pitch, released, ZONE } from '../../core/football/landing.ts'
import { rest } from '../../core/football/moments.ts'
import { grid, YARD } from './scale.ts'
import { punting, puntStance } from './punt.ts'
import { flat, stripe } from './chalk.ts'
import { neutral, type Stance } from './technique.ts'

const smooth = (x: number) => T.MathUtils.smoothstep(x, 0, 1)
export function boots(a: Stance, s: Field, i: number, stop: number) {
  const p = s.players[i],
    k = s.kick
  if (p.move === 'kneel' || p.move === 'spike') {
    const reach = smooth((s.phase === 'live' ? 15 - s.left : 1) / 0.57)
    a.hip = (p.move === 'kneel' ? 0.36 : 0.14) * reach
    a.lean = (p.move === 'kneel' ? 0.63 : 0.89) * reach
    a.legL = 0.55 * reach
    a.legR = -0.89 * reach
    a.left = 0.53
    a.right = p.move === 'kneel' ? 1.37 : 0.45
    a.twist = -0.18
    a.nod = -0.29
    return
  }
  if (!isKick(s.unit) || k?.stage === 'return') return
  const ready = !k || meters(s)
  const punt = punting(s, i)
  // Both lines of a kickoff wait in their stance until the ball is down.
  const waits = s.unit === 'kickoff' && !!k && !released(k) && i !== qb(s) && !isReturner(s, i)
  if (k && (p.move === 'kick' || punt)) {
    // The boot is up at a falling ball a moment sooner than at one on the ground.
    const t = k.elapsed + stop + (punt ? 0.026 : 0),
      walks = { ...a }
    const strike = smooth((t + 0.171) / 0.258),
      relax = smooth((t - 0.1) / 0.44)
    const open = (1 - relax) * smooth((t + 0.235) / 0.17)
    a.lean = 0.26 - 0.48 * strike + 0.42 * relax
    a.tilt = -0.16 * open
    a.twist = -0.29 + 0.54 * strike - 0.25 * relax
    a.legL = -0.05
    a.legR = -0.85 + 2.46 * strike - 1.55 * relax
    a.wide = 0.018
    a.step = -0.06 * open
    a.left = 1.12 * (1 - strike) + 0.29 * relax
    a.right = 0.49 + 0.7 * open
    a.spreadL = -0.29 - 1.24 * open
    a.spreadR = 0.3 + 0.48 * open
    a.nod = 0.62 * strike - 0.21
    if (punt) puntStance(a, walks, t)
  } else if (i === qb(s) && ready) {
    Object.assign(a, neutral(), { legL: 0.2, legR: -0.24, left: 0.33, right: 0.19, lean: 0.12, nod: 0.16 })
  } else if ((p.move === 'holder' || (ready && atPosts(s.unit) && i === qb(s) + 5)) && stop < 0.79) {
    // Up for the snap, down to the spot, and up after the kick.
    const t = (k?.elapsed ?? 0) + stop,
      spot = p.move === 'holder' ? smooth((t + 0.87) / 0.17) * (1 - smooth((t - 0.1) / 0.4)) : 0
    Object.assign(a, neutral(), {
      hip: 0.37,
      lean: 0.68,
      left: 0.76,
      right: 0.46,
      legL: 0.77,
      legR: -0.9,
      nod: 0.2 - 0.4 * spot,
      crossL: 0.12,
      spreadL: -0.42,
    })
  } else if (p.move === 'signal') {
    a.right = 2.86
    a.spreadR = 0.51 * Math.sin((k?.elapsed ?? 0) * 11)
    a.nod = 0.55
  } else if ((s.unit === 'punt' || s.unit === 'kickoff') && i === returner(s) && k?.stage === 'air') {
    const { time, point, deep, out } = fieldKick(s)
    if (deep || out) {
      const spread = smooth((k.elapsed - time + 1.33) / 0.42)
      a.spreadL = -1.38 * spread
      a.spreadR = 1.38 * spread
      a.nod = 0.49 - 0.61 * smooth((k.elapsed - time + 0.75) / 0.64)
      a.twist = -Math.sign(point.x - p.x) * 0.53 * spread
    } else {
      a.nod = 0.57
      a.left = a.right = 0.48 + 1.49 * smooth((k.elapsed - time + 0.38) / 0.36)
    }
  } else if ((ready || waits) && (freeKick(s.unit) || (team(i) !== s.offense && i === returner(s)))) {
    const off = team(i) === s.offense
    Object.assign(a, neutral(), {
      lean: off ? 0.34 : 0.13,
      nod: 0.13,
      hip: 0.09,
      left: 0.36,
      right: 0.23,
      legL: 0.28,
      legR: -0.27,
      wide: 0.18,
    })
  }
}
/** Kickoff starts just behind the tee. The camera climbs with the ball, then
 * comes down before the return, leaving the return lanes in the same orientation. */
export function kickView(pos: T.Vector3, aim: T.Vector3, s: Field, h: number, ratio: number) {
  const k = s.kick,
    post = atPosts(s.unit),
    start = kickerAt(s),
    side = s.hash * YARD,
    // Behind the ball on the line from the middle of the goal, which is where a place kicker looks.
    turn = post ? side / (grid(start) - grid(110)) : 0
  const flight = k && (k.stage === 'air' || k.stage === 'down')
  const pad = clamp(1.06 / ratio, 1, 1.72)
  const behind = post ? 10.6 : 13
  if (!flight) {
    const lineup = s.phase === 'huddle'
    const low = ratio < 0.85
    const d = behind * pad * (lineup ? 1.25 : 1)
    pos.set(side + turn * d + (post ? 1.28 : 3.57), h + (post ? 3.5 : 4.44) * pad, grid(start) + d)
    aim.set(side - turn * 3.3, h + (lineup ? 2.56 : 1.7) + (low ? 1 : 0), grid(start) - 3.3)
    return
  }
  const b = kickBall(s)!
  const x = b.x * YARD,
    z = grid(b.y)
  const through = post ? smooth(k.elapsed / 0.98) : smooth(k.elapsed / 1.32)
  const fall = post ? 0 : smooth((k.elapsed / k.hang - 0.45) / 0.55)
  const distance = (post ? 13.6 : 16.1) * pad
  const end = grid(110)
  if (s.unit === 'onside') {
    pos.set(x * 0.83 + 1.64, h + 6.3 * pad, z + 9.4 * pad)
    aim.set(x * 0.88, h + 0.25, z - 2.3)
  } else if (post) {
    pos.set(
      (1.28 + side * 0.34) * (1 - through) + x * 0.66,
      h + 3.8 + (Math.min(10.4, b.h) * 0.68 + 1.7) * through,
      Math.max(end + 10.2, z + distance),
    )
    aim.set(x * 0.81 + side * 0.19 * (1 - through), h + Math.max(2, b.h * 0.91 + 0.72), z - (1 - through) * 3.2)
    if (s.phase === 'dead' && s.result !== 'Blocked kick') {
      const t = smooth((rest(s) - s.left - 0.14) / 0.91)
      const d = Math.max(10.3, 11.6 / ratio)
      pos.lerp(new T.Vector3(1.7, h + 2.43, end + d), t)
      aim.lerp(new T.Vector3(0, h + 1.12, end), t)
    }
  } else if (s.unit === 'kickoff') {
    // Up behind the two lines at once, high enough for the ball to cross the
    // picture instead of leading the camera away from them. They are still
    // while it is up. Close in as it drops, to see everybody go together.
    const climb = smooth(k.elapsed / (k.hang * 0.36)),
      near = smooth((k.elapsed / k.hang - 0.56) / 0.44)
    pos.set(
      3.57 * (1 - climb) + x * 0.16 * climb,
      h + 5.1 + climb * (19.6 * pad - 5.1 - 5 * near),
      T.MathUtils.lerp(grid(start) + distance, grid(30) + (pad - 1) * 9 - near * 7, climb),
    )
    aim.set(
      x * (1 - climb * 0.6),
      h + 1.3 * (1 - climb),
      T.MathUtils.lerp(z - 3.3, T.MathUtils.lerp(grid(86), grid(81), near), climb),
    )
  } else {
    // Keep the returner in the frame as he clears the path of a deep kick.
    const gap = fieldKick(s).deep ? clamp(b.y - s.players[returner(s)].y - 3, 0, 10) * fall : 0
    pos.set(
      x * 0.96 + (1 - through) * 3.57,
      h + 5.1 + through * (b.h * 0.83 + 6.45 + 3.4 * fall),
      z + distance * (1 - 0.43 * fall) + gap * 0.39,
    )
    aim.set(x, h + 1.3 + b.h * 0.8, z - 3.3 + fall * 6.3 + gap * 0.32)
  }
}
export function kickSpot(s: Field, h: number) {
  const k = s.kick
  const b = k ? kickBall(s)! : { x: s.hash, y: s.spot, h: 0.22 }
  const p = new T.Vector3(b.x * YARD, h + b.h, grid(b.y))
  if (s.phase === 'dead' && k?.stage === 'down') {
    const t = Math.max(0, rest(s) - s.left)
    if (caughtKick(s)) {
      const r = s.players[returner(s)]
      return p.lerp(new T.Vector3(r.x * YARD + 0.14, h + 1.26, grid(r.y) + 0.53), smooth(t / 0.12))
    }
    if (s.result === 'Touchback' && (s.unit !== 'kickoff' || pitch(k).y >= LENGTH)) {
      const b = trajectory(k, k.elapsed + t)
      const skip = clamp(k.elapsed + t - k.hang, 0, 0.86)
      const travel = (skip * (1 - skip / 1.72) * 0.45) / k.hang
      const hop = skip < 0.39 ? Math.sin((Math.PI * skip) / 0.39) * 0.47 : 0
      return p.set((b.x + k.drift * travel) * YARD, h + Math.max(0.19, b.h) + hop, grid(b.y + k.range * travel))
    }
    if (s.unit === 'kickoff') {
      const b = kickPath(s, k.elapsed + t)
      return p.set(b.x * YARD, h + Math.max(0.19, b.h), grid(b.y))
    }
    const rebound = s.result === 'Off the post' || s.result === 'Blocked kick'
    const drift = Math.min(rebound ? 0.71 : 0.61, t)
    const up = rebound ? 3.45 : -1.9
    // In off an upright: the ball turns toward the middle and carries on.
    const inside = atPosts(s.unit) && !rebound && grazes(k) && Math.abs(b.x) * YARD > 2.6
    p.z += drift * (rebound ? 5.6 : -9.37)
    p.x += (rebound ? -Math.sign(b.x || 1) * 4.16 : inside ? -Math.sign(b.x) * 2.3 : k.drift * 0.21) * drift
    p.y = h + Math.max(0.19, b.h + up * t - 4.9 * t * t)
  }
  return p
}
/** A kickoff is watched from high above both lines. Draw its ball larger up there, where it is far away. */
const afar = (s: Field, k: Kick, time: number) =>
  s.unit === 'kickoff' ? 1 + 0.95 * Math.sin(Math.PI * clamp(time / k.hang, 0, 1)) : 1
/** Keep the football moving after the whistle. The crossbar and post
 * rebound in different directions from a kick which clears the net. */
export function drawKick(s: Field, mesh: T.Group, shadow: T.Mesh, rim: T.Group, h: number) {
  const k = s.kick
  const post = atPosts(s.unit)
  const age = k?.elapsed ?? 0
  const airborne = k?.stage === 'air' || k?.stage === 'down'
  const t = s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0
  mesh.scale.setScalar(airborne && !caughtKick(s) ? (post ? 1.87 : 2.26) * afar(s, k!, age) : 1.34)
  mesh.position.copy(kickSpot(s, h))
  if (airborne) {
    let turn = age + t
    if (s.phase === 'dead' && k && s.result === 'Touchback') {
      const roll = clamp(turn - k.hang, 0, 0.86)
      turn = caughtKick(s) ? age : Math.min(turn, k.hang) + roll * (1 - roll / 1.72)
    } else if (s.unit === 'kickoff' && k) turn = Math.min(turn, k.hang + 1.2)
    mesh.rotation.set((s.unit === 'punt' ? 4 : 11) * turn, -0.17, age * 2.9)
  } else if (freeKick(s.unit) || s.unit === 'field goal' || s.unit === 'point') mesh.rotation.set(1.46, 0, 0.05)
  else mesh.rotation.set(0, 0, age * 14)
  shadow.visible = true
  shadow.position.set(mesh.position.x, h + 0.04, mesh.position.z)
  rim.visible = airborne
}
/** The landing zone, lit on the turf from the huddle until the ball is down. */
function landingZone() {
  const zone = new T.Group()
  const turf = new T.Mesh(
    new T.PlaneGeometry(SIDE * 2 * YARD, (LENGTH - ZONE) * YARD).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdd3b, transparent: true, opacity: 0.17, depthWrite: false }),
  )
  turf.renderOrder = 1
  turf.position.z = grid((LENGTH + ZONE) / 2)
  zone.add(turf)
  // The camera is far enough away here for the dark edge of a usual stripe to flicker through its gold.
  for (const y of [ZONE, LENGTH]) {
    const edge = flat(SIDE * 2 * YARD, 0.21, 0xffd220)
    edge.position.set(0, 0.03, grid(y))
    edge.renderOrder = 3
    zone.add(edge)
  }
  return zone
}
const dot = new T.Matrix4()
/** A dotted aiming guide shows wind drift at the recommended power.
 * Once the ball is in flight the dots change to a short wake. */
export class KickGuide {
  private readonly dots = new T.InstancedMesh(
    new T.SphereGeometry(0.145, 7, 6),
    new T.MeshBasicMaterial({ color: 0xffe868 }),
    52,
  )
  private readonly landing = new T.Mesh(
    new T.RingGeometry(1.18, 1.33, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdd41 }),
  )
  private readonly ten = stripe(0xffd220)
  private readonly zone = landingZone()
  private readonly preview = kickState()
  constructor(group: T.Object3D) {
    group.add(this.dots, this.landing, this.ten, this.zone)
    this.dots.frustumCulled = false
  }
  update(s: Field, show: boolean, h: number) {
    const k = s.kick
    this.ten.visible = show && s.unit === 'onside' && s.phase !== 'dead'
    if (this.ten.visible) this.ten.position.set(0, h + 0.025, grid(onsideLine(s)))
    this.zone.visible = show && s.unit === 'kickoff' && s.phase !== 'dead' && !(k && released(k))
    this.zone.position.y = h + 0.05
    const before = meters(s)
    const active = show && !!k && (before || k.stage === 'air')
    this.dots.visible = active
    this.landing.visible = active && !atPosts(s.unit)
    if (!active || !k) return
    const f = before ? this.preview : k
    if (before) {
      Object.assign(f, k)
      tune(s, f, k.stage === 'power' ? powerTarget(s) : k.power, 0)
    }
    const end = trajectory(f, f.hang)
    this.landing.position.set(
      clamp(end.x, -25, 25) * YARD,
      h + 0.071,
      grid(f.onside || s.unit === 'kickoff' ? Math.min(108, end.y) : Math.min(105, end.y - 1.4)),
    )
    const target = before ? 48 : 14
    this.dots.material.color.setHex(before ? 0xffdd3b : 0xfff3c2)
    let n = 0
    for (let j = 0; j < target; j++) {
      const z = before ? (f.hang * j) / target : k.elapsed - 0.019 * j
      if (z < 0) break
      const b = trajectory(f, z)
      if (b.y > 110) break
      const r = before ? 0.59 + (0.84 * j) / target : (1.15 - (1.05 * j) / target) * afar(s, k, z)
      dot.makeScale(r, r, r).setPosition(b.x * YARD, h + b.h, grid(b.y))
      this.dots.setMatrixAt(n++, dot)
    }
    this.dots.count = n
    this.dots.instanceMatrix.needsUpdate = true
  }
}
