import { blockMoment } from '../../core/football/blocked.ts'
import * as T from 'three'
import { ball, clamp, distance, END, LENGTH, returner, type Field, type Moment } from '../../core/football/field.ts'
import { build } from '../../core/football/builds.ts'
import { kickerAt, trajectory } from '../../core/football/kicking.ts'
import { atPosts } from '../../core/football/match.ts'
import { kickSpot } from './kick.ts'
import { YARD, grid } from './scale.ts'
import type { Shot } from './replay.ts'

const air = (m: Moment) =>
  [
    'Interception',
    'Pass attempt',
    'Completion',
    'High point',
    'Diving catch',
    'One-handed catch',
    'Pass breakup',
    'Toe tap',
    'Tipped catch',
    'Contested catch',
  ].includes(m.kind)
const trench = (m: Moment) =>
  m.kind === 'Blocked kick' ||
  m.kind === 'Pancake' ||
  m.kind === 'Gang tackle' ||
  m.kind === 'Big hit' ||
  m.kind === 'Fumble' ||
  m.kind === 'Second effort' ||
  m.kind === 'Swim & sack' ||
  m.kind === 'Sack' ||
  m.kind === 'Fourth-down stop'
/** Rate several sideline, end line and elevated views, including lead-in and follow-through.
 * A teammate between camera and football is costlier than a shallow angle. */
function rate(shot: Shot, angle: number, slope: number) {
  const m = shot.moment,
    pass = air(m),
    dx = Math.sin(angle),
    dy = -Math.cos(angle)
  let value = 0
  // See the ball arrive at the chest or the extended hand, including
  // when its direction changes after hitting a defender's glove.
  const face = shot.receivingAngle
  if (pass && face !== undefined && m.kind !== 'Diving catch') {
    const forward = -Math.sin(face) * dx + Math.cos(face) * dy
    const side = Math.cos(face) * dx + Math.sin(face) * dy
    value -= Math.abs(forward - 0.49) * 10
    if (m.kind === 'One-handed catch' || m.kind === 'Pass breakup') value += side * 6
  }
  for (const [index, s] of shot.marks.entries()) {
    const focus = s.players[m.star],
      other = s.players[m.other]
    const scale = index === 2 || index === 3 ? 2.3 : 1
    const x = focus.x,
      z = focus.y
    // Keep boundary catches unobstructed by benches and the down crew.
    if (Math.abs(x + dx * 7.7) > 26.1 || Math.abs(z + dy * 6.7 - 50) > 60) value -= 45
    if (Math.abs(x) > 22) value -= 5 * dx * Math.sign(x)
    if (m.kind === 'Kick return' && shot.opening) value -= Math.abs(dy + 0.71) * 4
    const front = pass && s.flight ? s.flight.from : other
    if (front) {
      const lead = (front.x - x) * dx + (front.y - z) * dy
      const size = Math.max(1, distance(front, focus))
      value += (pass ? 1.8 : 1.1) * (1 - Math.abs(lead / size))
      if (pass && lead > 0) value += Math.min(0.94, lead / size)
    }
    for (const [i, p] of s.players.entries()) {
      if (i === m.star) continue
      const fx = p.x - x,
        fy = p.y - z
      const depth = fx * dx + fy * dy
      if (depth < 0.1 || depth > 7.7) continue
      const side = Math.abs(fx * dy - fy * dx)
      if (side > 1.47) continue
      const cover = (1 - side / 1.47) * clamp(1.65 - depth * slope, 0, 1.52)
      value -= cover * scale * (i === m.other ? 6 : 3)
    }
    const speed = Math.max(1, Math.hypot(focus.vx, focus.vy))
    const approach = (focus.vx * dx + focus.vy * dy) / speed
    value += 0.41 * approach
    // Separate the glove from both helmets on a fend or cut.
    if (other && (m.kind === 'Stiff arm' || m.kind === 'Breakaway') && (index === 2 || index === 3)) {
      const across = Math.abs((other.x - x) * dy - (other.y - z) * dx) / Math.max(0.1, distance(other, focus))
      value += 4.7 * across + 1.8 * approach
    }
    // The receiving glove is on the runner’s right. Keep the helmet out of
    // its line of sight as the player extends both arms toward the pass.
    if (m.kind === 'Diving catch') {
      const side = (focus.vy * dx - focus.vx * dy) / speed
      value += (1.84 * side - 0.75 * Math.abs(approach - 0.26)) * scale
    }
  }
  return value - slope * (trench(m) ? 0.89 : 3)
}
/** Test the line of sight to both players. A camera that sees a blocker
 * clearly but loses the defender behind another lineman misses the play. */
function sight(s: Field, id: number | 'ball', x: number, y: number, h: number) {
  const p = id === 'ball' ? s.fumble! : s.players[id],
    vx = x - p.x,
    vy = y - p.y,
    len = Math.hypot(vx, vy)
  if (len < 0.1) return 3
  const height =
    'h' in p
      ? p.h
      : p.move === 'pancake' || p.move === 'down'
        ? 0.72
        : p.move === 'wrap' || p.move === 'churn'
          ? 1.06
          : 1.37
  let cost = 0
  for (let i = 0; i < s.players.length; i++) {
    if (i === id) continue
    const q = s.players[i],
      ox = q.x - p.x,
      oy = q.y - p.y
    const depth = (ox * vx + oy * vy) / len
    if (depth < 0.08 || depth > len + 0.27) continue
    const across = Math.abs(ox * vy - oy * vx) / len
    if (across > 1.58) continue
    const shape = build(s, i)
    const span = shape.radius + 0.56 * (1 - (0.65 * depth) / len)
    const high =
      q.move === 'down' || q.move === 'pancake' ? 1.23 : q.move === 'wrap' || q.move === 'churn' ? 1.99 : 2.39
    const up = high * shape.height - height - ((h - height) * depth) / len
    if (up < -0.55) continue
    cost += clamp(1 - across / span, 0, 1) * clamp((up + 0.55) / 1.1, 0, 1)
  }
  return cost
}
function contactView(shot: Shot, angle: number, slope: number) {
  const spill = shot.moment.kind === 'Fumble'
  let result = -slope * (spill ? 2.5 : 3.2)
  for (const [j, s] of shot.marks.entries()) {
    const { star, other } = shot.moment
    const p = s.players[star],
      q = s.players[other]
    const angleNow = angle + [-0.095, -0.064, -0.019, 0.023, 0.075][j]
    const dx = Math.sin(angleNow),
      dy = -Math.cos(angleNow)
    const width = 5.45 / Math.sqrt(1 + slope * slope)
    const w = spill ? 0.5 : q ? 0.46 * clamp((5 - distance(p, q)) / 2.8, 0, 1) : 0
    const eyeX = p.x + dx * width + (q ? (q.x - p.x) * w : 0)
    const eyeY = p.y + dy * width + (q ? (q.y - p.y) * w : 0)
    const high = 1.18 + slope * width
    if (Math.abs(eyeX) > 25.7 || Math.abs(eyeY - 50) > 59.3) result -= 25
    const weight = [0.21, 0.48, 1.4, 1.9, 0.9][j]
    let cover = sight(s, star, eyeX, eyeY, high)
    if (q && w > 0.05) {
      const opening = Math.abs((q.x - p.x) * dy - (q.y - p.y) * dx) / Math.max(0.25, distance(p, q))
      result += weight * 1.49 * opening
      cover += sight(s, other, eyeX, eyeY, high) * (other === s.carrier ? 1.56 : 1.21)
    }
    // Look from the side the ball comes out on. A clear view of the
    // tackler alone can lose the actual strip behind the quarterback.
    if (spill && s.fumble) {
      const b = s.fumble
      const toward = (b.vx * dx + b.vy * dy) / Math.max(1, Math.hypot(b.vx, b.vy))
      result += weight * (1.65 * toward - 0.65 * toward ** 2)
      cover += 2.2 * sight(s, 'ball', eyeX, eyeY, high)
    }
    const approach = (p.vx * dx + p.vy * dy) / Math.max(1, Math.hypot(p.vx, p.vy))
    result += weight * (0.54 * approach - 4.83 * cover)
  }
  return result
}
function select(shot: Shot) {
  let best = -Infinity,
    view = 0,
    tilt = 0
  const close = trench(shot.moment) && shot.moment.kind !== 'Blocked kick'
  const slopes = close ? [0.17, 0.39, 0.66, 0.91, 1.26, 1.57] : [0.09, 0.25, 0.51]
  for (let i = 0; i < 20; i++) {
    const a = i * (Math.PI / 10) + 0.13
    for (const h of slopes) {
      const rank = close ? contactView(shot, a, h) : rate(shot, a, h)
      if (rank > best) {
        best = rank
        view = a
        tilt = h
      }
    }
  }
  return { view, tilt }
}
function focus(s: Field, m: Moment, h: number) {
  const p = s.players[m.star],
    other = s.players[m.other],
    flight = s.flight
  const b = flight && air(m) ? ball(flight) : null
  const landing = ['down', 'layout', 'dive', 'slide', 'grounded', 'rise'].includes(p.move)
  const lift =
    p.move === 'jump' || p.move === 'swat' ? 0.94 : p.move === 'high' ? 0.89 * clamp(p.action / 0.19, 0, 1) : 0
  const point = new T.Vector3(p.x * YARD, h + (landing ? 0.81 : 1.17) + lift, grid(p.y))
  if (b) {
    const weight = clamp((9 - distance(b, p)) / 6, 0, 1) * 0.31
    point.lerp(new T.Vector3(b.x * YARD, h + Math.min(4, b.h), grid(b.y)), weight)
  } else if (other && m.other !== m.star) {
    const w =
      m.kind === 'Fumble'
        ? 0.5
        : (m.kind === 'Diving catch' ? 0.08 : trench(m) ? 0.46 : 0.31) * clamp((5 - distance(other, p)) / 2.8, 0, 1)
    point.lerp(new T.Vector3(other.x * YARD, h + 1.1, grid(other.y)), w)
  }
  return point
}

/** Follow the arc across the goal line from a shallow angle. Keep some
 * separation between the ball and the near post on a doink. */
function uprights(c: T.PerspectiveCamera, s: Field, h: number, offset: number) {
  const k = s.kick!
  const ball = kickSpot(s, h)
  const end = grid(110)
  // The side of the middle on which it gets there. From a hash mark that isn't the way it is drifting.
  const over = trajectory(k, (k.hang * (LENGTH + END - k.from)) / k.range).x,
    hand = over < -0.01 ? -1 : 1
  const pan = clamp(-offset / 0.82, 0, 1)
  const rim = 1.48 + Math.min(6, Math.abs(ball.x) * 0.34)
  const focus = new T.Vector3(
    ball.x * 0.72,
    Math.max(h + 2.4, ball.y * 0.8 + (h + 3.4) * 0.2),
    ball.z * 0.78 + end * 0.22,
  )
  const width = Math.max(9.4, 8.4 / c.aspect) + pan * 3.9
  c.position.set(focus.x - hand * (rim + width * (0.38 + pan * 0.18)), focus.y + 1.94 + pan * 1.51, focus.z + width)
  c.lookAt(focus)
  c.updateMatrixWorld()
}
/** Left of the plant foot, clear of the holder and behind the rush. */
function swing(c: T.PerspectiveCamera, s: Field, h: number, offset: number) {
  const p = s.players[s.carrier]
  const spot = grid(kickerAt(s)),
    zoom = clamp(1.19 / c.aspect, 1, 1.85)
  const pan = clamp((offset + 0.89) / 1.4, 0, 1)
  const ball = kickSpot(s, h)
  const track = clamp((offset + 0.014) / 0.29, 0, 1),
    side = s.hash * YARD
  const target = new T.Vector3(side * 0.49 + p.x * YARD * 0.51, h + 1.06, spot * 0.63 + grid(p.y) * 0.37)
  target.lerp(ball, track * 0.66)
  c.position.set(side - zoom * (4.75 - pan), h + 1.39 + 0.34 * zoom, spot + zoom * (3.03 + pan) - 1.14 * track)
  c.lookAt(target)
  c.updateMatrixWorld()
}
/** Along the two lines of a kickoff from above one sideline, so that both are seen to wait and then go. */
function release(c: T.PerspectiveCamera, s: Field, h: number, offset: number) {
  const zoom = clamp(1.5 / c.aspect, 1, 1.75)
  const pan = clamp((offset + 0.9) / 1.8, 0, 1)
  const side = Math.sign(s.players[returner(s)].x || 1)
  c.position.set(-side * (15.5 - 2.5 * pan) * zoom, h + 7.4 * zoom, grid(47.5 + pan * 3) + (zoom - 1) * 8)
  c.lookAt(side * 2.6, h + 0.4, grid(68 + pan * 2.5))
  c.updateMatrixWorld()
}
export class OnField {
  private readonly eye = new T.Vector3()
  private readonly aim = new T.Vector3()
  private view = 0
  private tilt = 0.1
  private zoom = 0
  update(c: T.PerspectiveCamera, shot: Shot, h: number, dt: number) {
    const { moment: m, field: s, progress, offset } = shot
    if (atPosts(s.unit) && s.kick && m.kind !== 'Blocked kick' && !blockMoment(s, m)) {
      if (shot.opening) return swing(c, s, h, offset)
      return uprights(c, s, h, offset)
    }
    if (shot.opening && s.unit === 'kickoff' && m.kind === 'Kick return' && !shot.reel) return release(c, s, h, offset)
    if (shot.start) {
      const angle = select(shot)
      this.view = angle.view
      this.tilt = angle.tilt
    }
    const q = focus(s, m, h)
    const spill = m.kind === 'Fumble'
    if (spill && s.fumble) {
      // Start tight on both sets of pads, then pan with the tumbling ball.
      const b = s.fumble,
        target = b.won >= 0 ? s.players[b.won] : b
      q.lerp(
        new T.Vector3(target.x * YARD, h + (b.won >= 0 ? 1.1 : Math.max(0.68, b.h)), grid(target.y)),
        T.MathUtils.smoothstep(offset, 0.04, 0.69),
      )
    }
    if (m.kind === 'Pancake' && s.players[m.other]?.move === 'pancake') q.y -= 0.42 * clamp(offset / 0.38, 0, 1)
    if (
      s.kick &&
      !s.fumble &&
      (blockMoment(s, m) || m.kind === 'Blocked kick' || m.kind === 'Kickoff' || m.kind === 'Punt')
    ) {
      const b = kickSpot(s, h)
      q.lerp(b, 0.3 + 0.64 * clamp((b.distanceTo(q) - 1.6) / 4, 0, 1))
    }
    const turn = this.view + (progress - 0.5) * (trench(m) ? 0.26 : 0.39)
    const b = air(m),
      width = b ? 4.54 : trench(m) ? 4.95 : 4.51
    const wide = 1 + clamp(Math.abs(offset), 0, 1) * (b ? 0.52 : 0.36)
    // Hold both players on the approach. Rise above the converging
    // helmets for the first bounce without cutting away from the impact.
    const gap = spill && offset < 0 ? distance(s.players[m.star], s.players[m.other]) : 0
    const radius = Math.max(Math.max(width, 3.31 / c.aspect) * wide, ((gap + 2.25) * 1.08) / c.aspect)
    const tilt = spill
      ? this.tilt + Math.max(0, 1.3 - this.tilt) * T.MathUtils.smoothstep(offset, 0.16, 0.8)
      : this.tilt
    if (shot.start || !Number.isFinite(this.zoom + this.aim.lengthSq())) {
      this.zoom = radius
      this.aim.copy(q)
    } else {
      const ease = 1 - Math.exp(-dt * 19.6)
      this.zoom += (radius - this.zoom) * ease
      this.aim.lerp(q, ease)
    }
    this.eye.set(Math.sin(turn), tilt, Math.cos(turn)).normalize().multiplyScalar(this.zoom).add(this.aim)
    this.eye.x = clamp(this.eye.x, -23.95, 23.95)
    this.eye.z = clamp(this.eye.z, -59.4, 59.4)
    this.eye.y = Math.max(h + 1.5, this.eye.y)
    c.position.copy(this.eye)
    c.lookAt(this.aim)
    c.updateMatrixWorld()
  }
}
