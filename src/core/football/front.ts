import { remember } from './moments.ts'
import { build, separate, width } from './builds.ts'
import {
  at,
  back,
  base,
  clamp,
  COUNT,
  distance,
  lineman,
  loose,
  pos,
  qb,
  SIDE,
  SIZE,
  team,
  type Field,
  type Point,
  type Runner,
} from './field.ts'
import { call, change, duty, pattern, front, gap, edge, setPoint } from './plays.ts'
import { leadBlock, ability } from './pursuit.ts'
import { beside } from './hash.ts'
import { linemanLimit, mayBlock } from './downfield.ts'

interface Lock {
  a: number
  b: number
  left: number
  dx: number
  dy: number
  swim: boolean
  time: number
  help: number
  push: boolean
  force: number
  rush: number
}
export const busy = (p: Runner) =>
  p.move === 'wrap' ||
  p.move === 'churn' ||
  p.move === 'pancake' ||
  p.move === 'pin' ||
  p.move === 'snag' ||
  p.move === 'toes' ||
  p.move === 'down' ||
  p.move === 'spin' ||
  p.move === 'dive' ||
  p.move === 'jump' ||
  p.move === 'setJump' ||
  p.move === 'setDive' ||
  p.move === 'engaged' ||
  p.move === 'layout' ||
  p.move === 'swat' ||
  p.move === 'rip' ||
  p.move === 'high' ||
  p.move === 'reach'

/** A blocker seals one opponent at a time. Guards can pull across the formation.
 * Give the defense a real edge to turn, and an unblocked rusher a short path home. */
export class Front {
  readonly pancakes: number[] = []
  readonly escaped = new Float32Array(COUNT)
  private readonly locks: Lock[] = []
  private readonly wait = new Float32Array(COUNT)
  private readonly s: Field
  private readonly rand: () => number
  constructor(s: Field, rand: () => number) {
    this.s = s
    this.rand = rand
  }
  private help = -1
  /** Check-release backs step up into a free blitzer before turning out.
   * Watch the gap opening, never the other team's play selection. */
  check(t: number) {
    const s = this.s,
      i = back(s),
      q = s.players[qb(s)]
    this.help = -1
    if (t > 1.16 || this.wait[i] > 0 || pattern(s, i) !== 'check') return
    const first = base(1 - s.offense)
    let near = 7.52
    for (let n = first; n < first + SIZE; n++) {
      const d = s.players[n]
      if (busy(d) || d.vy >= -2.2 || d.y > s.spot + 1.56 || d.y < q.y || Math.abs(d.x - q.x) > 3.6) continue
      const gap = distance(d, q)
      if (gap < near) {
        near = gap
        this.help = n
      }
    }
    if (this.help < 0) return
    const d = s.players[this.help]
    return at(d.x + d.vx * 0.08, Math.max(q.y + 1.68, d.y - 1.91))
  }
  private pull(i: number) {
    const s = this.s,
      n = pos(i),
      pick = change(s, i)
    if (pick) return pick === 5 ? -1 : pick === 6 ? 1 : 0
    const g = gap(s),
      r = call(s).run
    if ((r === 'power' || r === 'trap' || r === 'counter' || r === 'sweep') && n === (g > 0 ? 7 : 9))
      return Math.sign(g)
    if (r === 'sweep' && n === (g > 0 ? 9 : 7)) return Math.sign(g)
    return 0
  }
  target(i: number, t: number): Point {
    const s = this.s,
      p = s.players[i],
      n = pos(i),
      pick = change(s, i),
      g = gap(s),
      b = s.hash
    const x = front[n - 6]
    const pull = this.pull(i)
    if (pull && t < (Math.abs(g) > 7 ? 1.72 : 1.4)) {
      const lead = Math.abs(g) > 7 && (g > 0 ? n === 9 : n === 7)
      const atGap = b + pull * (lead ? 11.4 : Math.max(2.4, Math.abs(g)))
      if (t < 0.19) return at(p.x + pull * 0.85, s.spot - 1.97)
      return at(atGap, s.spot + (Math.abs(p.x - atGap) > 1.8 ? -1.71 : linemanLimit(s, 4)))
    }
    if (pick === 4) return at(b + beside(s, p.x) * 0.92, s.spot + linemanLimit(s, 7))
    if (pick === 2 || pick === 3) return at(b + x + (pick === 2 ? -2.94 : 2.94), s.spot + linemanLimit(s, 1.15))
    const push = g && !s.picked && pick !== 1 && (call(s).run !== 'draw' || t > 0.68)
    if (s.passed && !s.flight && s.players[s.carrier].y > s.spot + 1.65) return leadBlock(s, i)
    if (push) {
      const offset = Math.abs(g) > 5 ? Math.sign(g) * 1.02 : x < g ? -1 : 1
      return at(b + x + offset, s.spot + (t > 1 ? 5 : 2.15))
    }
    // Maintain a curved pocket, slide toward a free blitzer threatening this gap.
    const q = s.players[qb(s)],
      start = base(1 - s.offense)
    const set = setPoint(n),
      outside = edge(n)
    const anchor = at(b + set.x + beside(s, q.x) * 0.17, s.spot + set.y)
    // The first kick slide gains depth. Make the rusher run the arc rather
    // than opening the outside shoulder while chasing an interior tackle.
    if (t < (outside ? 0.29 : 0.165)) return anchor
    let near = 6.5,
      threat: Runner | undefined
    for (let j = start; j < start + SIZE; j++) {
      const d = s.players[j]
      if (busy(d) || d.y > s.spot + 3 || d.y < q.y - 0.8) continue
      if (outside && beside(s, d.x) * Math.sign(x) < 3.37 && t < 1.72) continue
      if (!outside && Math.abs(beside(s, d.x)) > 4.52 && t < 0.65) continue
      const dist = distance(p, d) + Math.abs(anchor.x - d.x) * 0.69
      if (dist < near) {
        near = dist
        threat = d
      }
    }
    if (!threat) return anchor
    const tx = threat.x * 0.94 + q.x * 0.06
    if (outside && t < 1.78) {
      const sign = Math.sign(x),
        width = clamp(beside(s, tx) * sign - 0.31, 4.44, 7.38)
      return at(b + width * sign, clamp(threat.y - 0.96, q.y + 0.62, s.spot - 2.36))
    }
    return at(tx, clamp(threat.y - 0.93, q.y + 0.65, s.spot - 0.77))
  }
  private start(i: number, j: number, t: number) {
    const s = this.s,
      p = s.players[i],
      d = s.players[j]
    const line = lineman(s, i) && !s.picked,
      g = gap(s)
    const play = call(s),
      push = line && !!g && !(play.run === 'draw' && t < 0.68)
    const assist = p.move === 'block' ? 0.7 : p.move === 'punch' ? 1.04 : 0
    // Blocking into the gap closes it. Leverage on the defender's inside shoulder opens it.
    const pick = line ? change(s, i) : 0
    const seal = play.run === 'sweep' && push ? g * 1.55 : g
    const side =
      pick === 2
        ? -1
        : pick === 3
          ? 1
          : push
            ? Math.sign(beside(s, (d.x + p.x) * 0.5) - seal) || 1
            : Math.sign(beside(s, d.x)) || 1
    const shedding = d.move === 'shed' || d.move === 'fill' || d.boost > 0
    const strength = 1 + ability(s, j) - ability(s, i)
    let duration = line
      ? (push ? 1.28 : 1.96) + this.rand() * (push ? 0.96 : 1.39) - strength * 0.19
      : play.run && !s.picked && t < 2
        ? 1.38 + this.rand() * 0.94
        : 0.45 + this.rand() * 0.58
    if (!lineman(s, j)) duration *= push ? 0.93 : 0.78
    if (s.kick && s.picked) {
      const lead = s.players[s.carrier]
      const leverage = Math.abs(d.x - lead.x) - Math.abs(p.x - lead.x)
      duration += clamp(0.72 + leverage * 0.31 - 0.13 * strength, 0.08, 1.28)
      if (s.unit === 'kickoff') duration = this.wall(duration)
    }
    if (push) {
      // Head-up blocks can be split. A defender outside the intended
      // crease is easier to turn than one set over the inside shoulder.
      const leverage = Math.abs(beside(s, d.x) - g)
      const square = leverage < 1.58
      const set = duty(s, j) === 'fit' || duty(s, j) === 'shoot'
      const stuff = 0.032 + 0.034 * strength + (set ? 0.24 : 0) + (square ? 0.078 : 0)
      if (this.rand() < stuff) duration = 0.31 + this.rand() * 0.54
      else duration += 0.28
    }
    if (pick === 7) duration = 0.81
    const dx = (push ? (duration < 1 ? 0.42 : 1.97) : line ? 0.57 : 1.23) * side
    const dy = push ? (duration < 1 ? -0.38 : 1.76) : line ? -0.82 : 0.76 * (s.picked ? -1 : 1)
    const swim = d.move === 'swim'
    this.locks.push({
      a: i,
      b: j,
      left: swim ? 0.24 : Math.max(0.21, duration + assist - (shedding ? 0.58 : 0)),
      dx,
      dy,
      swim,
      push,
      help: -1,
      force: assist,
      time: 0,
      rush: (strength - 1) * 0.24 + (shedding ? 0.6 : 0) + (build(s, j).breadth - build(s, i).breadth) * 1.1,
    })
    p.link = j
    d.link = i
    p.move = d.move = 'engaged'
    p.action = d.action = 0
    p.vx = d.vx = p.vy = d.vy = 0
  }
  /** Two lines five yards apart meet at full speed. On some returns the whole
   * wall holds and on others it breaks, and one man can always lose his. */
  private wall(duration: number) {
    this.together ??= this.rand() + this.rand()
    return Math.max(0.24, duration * (0.43 * this.together ** 3 + 0.36 * this.rand()))
  }
  private together?: number
  fight(i: number, technique = false) {
    const s = this.s,
      p = s.players[i]
    if (p.cool > 0) return
    for (const l of this.locks) {
      if (l.b === i) {
        if (technique) {
          l.left = Math.min(l.help < 0 ? 0.18 : 0.41, l.left)
          l.rush += 0.47
          l.swim = true
        } else {
          l.left = Math.max(0.05, l.left - 1.12)
          l.rush += 1.12
        }
      } else if (l.a === i || l.help === i) {
        l.left = Math.min(l.left + (technique ? 0.55 : 0.8), 3.75 - l.time)
        l.force += technique ? 0.4 : 1.1
        if (technique) l.dx = 2.83 * (Math.sign(beside(s, p.x) - gap(s)) || 1)
        else l.dy += 1.39
      } else continue
      p.cool = 1.45
      p.action = 0.32
      break
    }
  }
  /** A free inside lineman can work a hip alongside a teammate. He
   * climbs to the next level on a run, or peels off for an A-gap blitz. */
  private assist() {
    const s = this.s
    if (s.flight || s.picked || (!call(s).run && s.passed)) return
    for (const l of this.locks) {
      if (l.help >= 0 || l.swim || l.time > 0.38 || l.left < 0.48 || !lineman(s, l.b) || !lineman(s, l.a)) continue
      const d = s.players[l.b]
      let best = -1,
        near = 2.38
      for (let n = 7; n <= 9; n++) {
        const i = qb(s) + n,
          p = s.players[i]
        const r = distance(p, d)
        if (i === l.a || this.wait[i] > 0 || busy(p) || this.pull(i) || r > near || d.y < p.y - 0.38) continue
        // Never double across a free rusher's path.
        const first = base(1 - s.offense)
        let unsafe = false
        for (let j = first; j < first + SIZE; j++) {
          const q = s.players[j]
          if (j !== l.b && !busy(q) && q.vy < -1 && distance(p, q) < 3.58) {
            unsafe = true
            break
          }
        }
        if (!unsafe) {
          near = r
          best = i
        }
      }
      if (best < 0) continue
      const helper = s.players[best]
      l.help = best
      helper.move = 'engaged'
      helper.link = l.b
      helper.action = 0
      l.left += l.push ? 0.18 : 0.29
      l.force += 0.24
    }
  }
  private peel(l: Lock) {
    if (l.help < 0) return
    const helper = this.s.players[l.help]
    helper.move = 'idle'
    helper.action = 0
    helper.link = -1
    this.wait[l.help] = 0.21
    l.help = -1
  }
  private flatten(l: Lock) {
    const s = this.s,
      p = s.players[l.a],
      d = s.players[l.b]
    if (!l.push || l.swim || l.left < 0.32 || l.time < 0.46 || l.time > 1.11 || s.flight || s.picked) return false
    const leverage = (l.help < 0 ? 0 : 0.73) + l.force - l.rush + 1.35 * (build(s, l.a).breadth - build(s, l.b).breadth)
    if (leverage < 0.95 || d.y < p.y || l.dy < 1.1 || d.y > s.spot + 5.2) return false
    if (l.time < 1.04 - clamp(leverage - 0.94, 0, 1.2) * 0.37) return false
    this.pancakes.push(l.a)
    d.move = 'pancake'
    d.action = 0.97
    d.cool = 1.31
    d.link = l.a
    d.vx = l.dx * 1.54
    d.vy = 4.8
    p.move = 'punch'
    p.action = 0.34
    p.link = -1
    this.wait[l.a] = 0.33
    this.wait[l.b] = 1.15
    this.peel(l)
    if (distance(d, s.players[s.carrier]) < 4.1 && s.down >= 3) remember(s, 'Pancake', l.a, l.b)
    return true
  }
  private move(dt: number) {
    const s = this.s,
      lead = s.players[s.carrier]
    for (let k = this.locks.length - 1; k >= 0; k--) {
      const l = this.locks[k],
        p = s.players[l.a],
        d = s.players[l.b]
      l.left -= dt
      l.time += dt
      if (this.flatten(l)) {
        this.locks.splice(k, 1)
        continue
      }
      if (
        l.left <= 0 ||
        s.flight?.target === l.a ||
        s.picked !== (team(l.a) !== s.offense) ||
        (!s.flight && (lead.y - d.y) * (s.picked ? -1 : 1) > 2.48)
      ) {
        this.locks.splice(k, 1)
        this.peel(l)
        p.link = d.link = -1
        const release = l.a === back(s) && !call(s).run && !s.picked
        p.move = release ? 'idle' : 'spin'
        p.action = release ? 0 : 0.29
        if (l.swim) {
          d.move = 'swim'
          d.action = 0.48
        } else if (lineman(s, l.b) && !s.passed) {
          d.move = 'swim'
          d.action = 0.46
        } else d.move = 'idle'
        if (d.move === 'swim') this.escaped[l.b] = 1.41
        this.wait[l.a] = 0.88
        this.wait[l.b] = 0.6
        const sign = Math.sign(d.x - p.x) || Math.sign(lead.x - d.x)
        d.vx = (sign || 1) * (d.move === 'swim' ? 6.84 : 4.4)
        d.vy = s.picked ? 3 : -3
        continue
      }
      const x = d.x - p.x,
        y = d.y - p.y
      const dist = Math.max(0.01, Math.hypot(x, y))
      const pull = clamp((dist - width(s, l.a, l.b)) * 10, -3.7, 4.2)
      // Heel-to-toe progress under pressure. A pass set eventually
      // buckles at the hips, quicker against a bull rush and slower with help.
      const pedal = Math.sin(l.time * 16 + l.a) * 0.18
      const drive = l.push ? 0 : clamp((l.time - 0.7) * 0.62, 0, 1.27)
      const resistance = clamp(l.rush - l.force * 0.37 - (l.help >= 0 ? 0.57 : 0), -0.91, 1.24)
      const drag = s.flight || s.passed ? 0.78 : 1
      const vx = l.dx * drag + pedal
      const vy = (l.dy + pedal + (l.push && l.help >= 0 ? 0.52 : 0) - drive * 0.83 - resistance * 0.94) * drag
      p.vx = vx + (x * pull) / dist
      p.vy = vy + (y * pull) / dist
      d.vx = vx - (x * pull) / dist
      d.vy = vy - (y * pull) / dist
      if (l.help >= 0) {
        const b = s.players[l.help]
        const angle = Math.sign(b.x - p.x) || 1
        const aim = d.x + angle * 1.05
        b.vx = vx + clamp((aim - b.x) * 5.1, -3.6, 3.6)
        b.vy = vy + clamp((d.y - 1.29 - b.y) * 6.8, -3.84, 3.84)
        b.x += dt * b.vx
        b.y += dt * b.vy
        if (l.time > (l.push ? 1.01 : 1.44) || distance(d, b) > 2.66) this.peel(l)
      }
      for (const q of [p, d]) {
        q.x = clamp(q.x + dt * q.vx, -SIDE + 0.25, SIDE - 0.25)
        q.y = clamp(q.y + dt * q.vy, -9, 109)
      }
    }
  }
  private engage(t: number) {
    const s = this.s,
      first = base(team(s.carrier)),
      other = base(1 - team(s.carrier))
    for (let order = 0; order < SIZE; order++) {
      const i = first + ((order + 6) % SIZE)
      const p = s.players[i]
      if (this.wait[i] > 0 || i === s.carrier || busy(p) || i === s.flight?.target) continue
      const line = lineman(s, i) && !s.picked
      const protect = i === back(s) && !s.passed && this.help >= 0
      if (!protect && !line && (s.flight || !s.passed) && p.move !== 'block') {
        if (!call(s).run || i === qb(s) || pos(i) === 5) continue
      }
      if (line && this.pull(i) && t < 0.68) continue
      let target = -1,
        near = p.move === 'block' ? 2.04 : line || protect ? 1.86 : 1.54
      for (let j = other; j < other + SIZE; j++) {
        if (protect && j !== this.help) continue
        const d = s.players[j]
        if (busy(d) || this.wait[j] > 0 || Math.abs(d.x - p.x) > near || Math.abs(d.y - p.y) > near) continue
        if (line && !call(s).run && t < 1.24 && edge(pos(i)) && beside(s, d.x) * Math.sign(beside(s, p.x)) < 3.12)
          continue
        if ((d.y - p.y) * (s.picked ? -1 : 1) < -0.74) continue
        if (s.passed && !s.flight && distance(d, s.players[s.carrier]) < width(s, j, s.carrier) + 0.18) continue
        const gap = distance(p, d)
        if (gap < near && mayBlock(s, i, j)) {
          near = gap
          target = j
        }
      }
      if (target >= 0) this.start(i, target, t)
    }
  }
  step(t: number, dt: number) {
    for (let i = 0; i < COUNT; i++) {
      if (this.wait[i] > 0) this.wait[i] -= dt
      if (this.escaped[i] > 0) this.escaped[i] -= dt
    }
    if (loose(this.s)) {
      // Release blockers on both sides so they can contest the pickup.
      for (const lock of this.locks) {
        for (const i of [lock.a, lock.b, lock.help]) {
          const p = this.s.players[i]
          if (p?.move === 'engaged') {
            p.move = 'idle'
            p.link = -1
            p.action = 0
          }
        }
      }
      this.locks.length = 0
      separate(this.s, this.s.players)
      return
    }
    this.move(dt)
    this.engage(t)
    if (t < 1.12 && t > 0.28) this.assist()
    separate(this.s, this.s.players)
  }
}
