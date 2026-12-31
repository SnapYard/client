import { openSide } from './celebrate.ts'
import * as T from 'three'
import {
  ball,
  clamp,
  control,
  loose,
  assigned,
  back,
  qb,
  team,
  touchdown,
  targets,
  base,
  pos as index,
  type Field,
  type Point,
} from '../../core/football/field.ts'
import { isKick } from '../../core/football/match.ts'
import { caughtKick } from '../../core/football/kicking.ts'
import { kickView } from './kick.ts'
import { grid, YARD } from './scale.ts'

const pos = new T.Vector3(),
  aim = new T.Vector3()
export const ANGLES = ['Island flight', 'Main gate', 'Club seats', 'End zone'] as const
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
/** Usable fraction of the picture between the score and the controls. */
export interface WindowFrame {
  top: number
  bottom: number
}

/** Frame the helmet and feet of both ends of a pass. Ground distance alone misses a high spiral. */
function layout(
  c: T.PerspectiveCamera,
  window: WindowFrame,
  actors: Point[],
  height: number,
  pitch: number,
  yaw: number,
  center: number,
  distance: number,
  flight?: { x: number; y: number; h: number },
) {
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch),
    a = Math.sin(yaw),
    b = Math.cos(yaw)
  const half = Math.tan((c.fov * Math.PI) / 360),
    right = c.aspect * half * 0.91
  const up = (1 - 2 * window.top) * half,
    low = (1 - 2 * window.bottom) * half,
    mid = (1 - 2 * center) * half
  const xs = actors.map(p => p.x),
    ys = actors.map(p => p.y)
  const x = (Math.min(...xs) + Math.max(...xs)) * YARD * 0.5,
    z = grid((Math.min(...ys) + Math.max(...ys)) * 0.5)
  let range = distance
  const fit = (p: Point, h: number) => {
    const dx = p.x * YARD - x,
      dz = grid(p.y) - z,
      dy = h - 1.08
    const back = dx * a + dz * b,
      depth = -dy * sin - back * cos,
      above = dy * cos - back * sin
    range = Math.max(
      range,
      (Math.abs(dx * b - dz * a) + 1) / right - depth,
      (above - up * depth) / (up - mid),
      (low * depth - above) / (mid - low),
    )
  }
  for (const p of actors) {
    fit(p, 2.34)
    fit(p, -0.46)
  }
  if (flight) fit(flight, flight.h + 0.65)
  const behind = range * (cos + mid * sin)
  pos.set(x + a * behind, height + 1.08 + range * (sin - mid * cos), z + b * behind)
  aim.set(pos.x - a * cos * range, pos.y - sin * range, pos.z - b * cos * range)
  // The camera must never pass through the seats on either end line.
  const extra = pos.z - 60
  if (extra > 0) {
    pos.z = 60
    pos.y += extra * 0.32
    aim.z -= extra * 0.19
  }
}

function live(c: T.PerspectiveCamera, s: Field, me: number, h: number, frame: WindowFrame) {
  const ps = s.players,
    carrier = ps[s.carrier],
    mine = ps[control(s, me)]
  const flight = s.flight

  const t = team(control(s, me)),
    off = t === s.offense
  const run = s.exchange || (!flight && s.passed)
  const aimPoint = flight ? ball(flight) : carrier
  const follow = !flight ? carrier : flight.away ? aimPoint : ps[flight.target]
  const phone = c.aspect < 0.83
  const line = s.spot
  const actors: Point[] = flight
    ? [follow, flight.to, aimPoint]
    : run
      ? [carrier, ps[s.exchange ? back(s) : s.carrier]]
      : [carrier]
  if (!run && !flight) {
    // The five targets need to stay visible simultaneously from the pocket.
    if (off) {
      for (const n of targets) actors.push(ps[qb(s) + n])
    } else {
      for (const n of targets) actors.push(ps[qb(s) + n])
      actors.push(mine)
    }
    actors.push({ x: s.hash, y: line + 9 })
  } else {
    if (!off || mine === carrier || Math.hypot(mine.x - follow.x, mine.y - follow.y) < 18) actors.push(mine)
    if (s.exchange) actors.push({ x: s.hash, y: line + 5 })
  }
  const free = loose(s)
  if (free) actors.push(free)
  // On a kickoff both lines set off as the ball is caught. Keep the men in
  // front of the runner in view, so that the picture closes in as they meet.
  else if (s.unit === 'kickoff' && s.picked)
    for (let i = qb(s) + 1; i < qb(s) + 11; i++) {
      const p = ps[i]
      if (p.y < carrier.y - 1 && Math.abs(p.x - carrier.x) < (phone ? 8 : 14)) actors.push(p)
    }
  const focus = frame.top + (frame.bottom - frame.top) * (s.picked ? 0.34 : flight ? 0.49 : run ? 0.63 : 0.52)
  const apex = free ?? (flight ? ball({ ...flight, age: Math.min(flight.duration, flight.age + 0.21) }) : undefined)
  let pitch = run ? 0.62 : flight ? 0.76 : 0.71
  if (phone) pitch = flight ? 0.94 : run ? 0.78 : 1.14
  const distance = flight ? 17.4 : s.exchange ? 21.5 : s.passed ? 16.8 : 22.5
  const behind = Math.max(0, grid(Math.min(...actors.map(n => n.y))) - 24)
  pitch = Math.min(1.45, pitch + clamp(behind / 29, 0, 0.59))
  layout(c, frame, actors, h, pitch, 0, focus, distance, apex)
}

export class SidelineCamera {
  private readonly look = new T.Vector3()
  private last = ''
  cutFilm() {
    this.last = ''
  }
  angle = 0
  private orbit = 0
  private ending = 0
  private side = 1
  private ratio = 0
  frame: WindowFrame = { top: 0.15, bottom: 0.83 }
  private travel(aspect: number, h: number, dt: number) {
    if (!reduced.matches) this.orbit += dt
    const sweep = Math.sin(this.orbit * 0.28),
      across = Math.cos(this.orbit * 0.28)
    switch (this.angle) {
      case 1: {
        const d = Math.max(1, 0.91 / aspect)
        pos.set((11 + 11 * sweep) * d, h + 14.5 + 5 * across, 92 + 71 * d)
        aim.set(0, h + 21.4, 90)
        break
      }
      case 2:
        pos.set(31, h + 23 + 2 * across, 10 + sweep * 13)
        aim.set(-7, h + 2, 1)
        break
      case 3:
        pos.set(-15 + 5 * sweep, h + 2.35, 46.6 + across * 3)
        aim.set(1, h + 14, 0)
        break
      default: {
        const a = 0.64 + this.orbit * 0.12,
          d = Math.max(1.12, 1.35 / aspect)
        pos.set(145 * Math.sin(a) * d, h + (123 + Math.sin(this.orbit * 0.34) * 26) * d, 168 * Math.cos(a) * d)
        aim.set(0, h - 4, 0)
      }
    }
  }
  private formation(c: T.PerspectiveCamera, s: Field, h: number, t: number, tour: boolean, dt: number) {
    const ratio = c.aspect,
      close = s.phase === 'over',
      gap = clamp(ratio * 1.3, 1.59, 1.82)
    const poses = s.players.map((_, i) => {
      const t = team(i),
        slot = index(i)
      const a = assigned(s, t * 2),
        b = assigned(s, t * 2 + 1)
      if (i === a || i === b) {
        const x = (t * 2 + (i === a ? 0 : 1) - 1.5) * gap
        return { x, z: Math.abs(x) * -0.15, yaw: Math.PI - Math.sign(x) * 0.24 + Math.sin(t + slot) * 0.047 }
      }
      // Two complete squads fan out behind the four featured uniforms.
      const n = i - base(t) - Number(i > a) - Number(i > b),
        row = n < 5 ? 0 : 1
      const x = (t ? 1 : -1) * ((row ? 0.86 : 1.58) + (n % 5) * 1.84)
      return { x, z: -2.94 - row * 1.98 - 0.07 * Math.abs(x), yaw: Math.PI - Math.sign(x) * (0.24 + n * 0.017) }
    })
    if (tour) this.travel(ratio, h, dt)
    else {
      const d = Math.max(close ? 8.85 : 6.24, (gap * 3 + 2.17) / (0.87 * ratio))
      const drift = reduced.matches ? 0 : Math.sin(t * 0.31) * Math.min(0.22, ratio * 0.13)
      const y = h + 1.04 + Math.sin(t * 0.56) * 0.04
      const center = Math.min(0.53, this.frame.bottom - 1.04 / (0.87 * d))
      pos.set(drift, y, d)
      aim.set(0, h + 1.12 + (center - 0.5) * d * 0.87, 0)
    }
    return poses
  }
  update(c: T.PerspectiveCamera, s: Field, me: number, h: number, dt: number, clock: number, tour: boolean) {
    const lobby = s.phase === 'lobby' || s.phase === 'over'
    // A knee in the end zone is a small thing at the far end of the field. Go in to it.
    const knee = s.unit === 'kickoff' && caughtKick(s)
    const kicking = !lobby && isKick(s.unit) && s.kick?.stage !== 'return' && !knee
    const mode = kicking
      ? 'kicking'
      : lobby
        ? tour
          ? 'tour' + this.angle
          : s.phase
        : s.phase === 'huddle'
          ? 'break' + s.wing[s.offense]
          : s.phase === 'dead'
            ? 'end'
            : 'field'
    const cut = mode !== this.last
    const score = touchdown(s)
    let poses = null
    if (lobby) poses = this.formation(c, s, h, clock, tour, dt)
    else if (kicking) kickView(pos, aim, s, h, c.aspect)
    else if (s.phase === 'huddle') {
      const f = this.frame
      const center = (f.top + f.bottom) * 0.5
      layout(c, { ...f, bottom: f.bottom - 0.022 }, s.players, h, c.aspect < 0.91 ? 1.25 : 0.79, 0, center, 11.9)
    } else if (mode === 'end') {
      if (cut) {
        this.ending = 0
        this.side = openSide(s)
      }
      if (!reduced.matches) this.ending += dt
      const p = s.flight ? ball(s.flight) : s.players[s.carrier],
        f = s.picked ? -1 : 1
      const x = p.x * YARD,
        z = grid(p.y),
        angle = (score ? 0.57 + this.ending * 0.116 : 0.48 + this.ending * 0.21) * this.side
      const window = clamp(this.frame.bottom - this.frame.top, 0.48, 0.76)
      const d = Math.max(score ? 4.28 / window : 7.45, 3.44 / c.aspect) * (knee ? 0.72 : 1)
      const face = score ? -f : 1
      pos.set(
        clamp(x + Math.sin(angle) * d, -26.5, 26.5),
        h + (score ? 2.02 : 5.8),
        clamp(z + Math.cos(angle) * d * face, -59.9, 59.9),
      )
      const middle = (this.frame.bottom + this.frame.top) * 0.5
      aim.set(x, h + (score ? 1.39 + (middle - 0.5) * d * 0.87 : 0.2), z)
    } else live(c, s, me, h, this.frame)
    const jump =
      (cut && ((mode !== 'field' && (mode !== 'end' || score)) || reduced.matches || this.last === '')) ||
      this.ratio !== c.aspect
    // A cut must discard both old vectors. Even lerp(..., 1) keeps a NaN forever.
    if (jump || !Number.isFinite(c.position.lengthSq() + this.look.lengthSq())) {
      c.position.copy(pos)
      this.look.copy(aim)
    } else {
      const k = 1 - Math.exp(-(kicking ? 17 : mode === 'end' ? 4.75 : mode === 'field' ? 10.9 : 7.8) * dt)
      c.position.lerp(pos, k)
      this.look.lerp(aim, k)
    }
    c.lookAt(this.look)
    c.updateMatrixWorld()
    this.last = mode
    this.ratio = c.aspect
    return poses
  }
}
