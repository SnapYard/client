import { at, base, captain, clamp, distance, qb, SIDE, type Field } from './field.ts'
import { separate } from './builds.ts'
import { beside } from './hash.ts'
import { call } from './plays.ts'
import { defense, sets, type Offense } from './book.ts'
import { skill } from './pursuit.ts'

type Shade = 'even' | 'inside' | 'outside' | 'vertical'
type Down = {
  formation: Offense['set']
  defense: number
  target: number
  depth: number
  lane: number
  shade: Shade
}
function direction(shift: number, depth: number): Shade {
  if (shift > 2.3) return 'outside'
  if (shift < -2.36 && depth < 8) return 'inside'
  if (depth >= 13 && Math.abs(shift) < 3.5) return 'vertical'
  return 'even'
}
function leverage(notes: Down[]): Shade {
  for (const shade of ['inside', 'outside', 'vertical'] as const) {
    if (notes.filter(note => note.shade === shade).length >= 2) return shade
  }
  return 'even'
}
const deepWide = (q: Down) => q.depth >= 16 && Math.abs(sets[q.formation][q.target - 1]) >= 12
const choose = (pool: number[], random: () => number) => pool[Math.floor(random() * pool.length)]
/** Coordinators remember the last few completed downs, separately for each
 * offense. They commit during the huddle, before a human has picked a play.
 * No catch odds, ratings, sprint speeds or dice change for a repeat call. */
export class Scouting {
  mark = 0
  private over = 0
  private shade: Shade = 'even'
  bracket(s: Field) {
    if (!this.mark || captain(s, 1 - s.offense) >= 0) return
    return new Bracket(s, this.mark, this.shade, this.over || this.mark)
  }
  private readonly history: Down[][] = [[], []]
  record(s: Field, target: number, depth: number, passX: number, runX?: number) {
    const notes = this.history[s.offense]
    // Judge the route by where the throw went. A runner can cross the
    // field after a catch and a defender can return an interception.
    const formation = call(s).set
    const start = target ? sets[formation][target - 1] * s.wing[s.offense] : 0
    const shade = direction(Math.sign(start) * (passX - start), depth)
    notes.push({
      formation,
      defense: s.calls[1 - s.offense],
      target,
      depth,
      lane: runX ?? beside(s, s.players[s.carrier].x),
      shade,
    })
    if (notes.length > 5) notes.shift()
  }
  adjust(s: Field, random: () => number) {
    this.mark = 0
    this.over = 0
    const notes = this.history[s.offense],
      last = notes.at(-1)
    if (!last || notes.length < 2) return
    const off = s.offense,
      d = 1 - off
    const recent = notes.slice(-3)
    const passing = recent.every(q => q.target > 0 && q.formation === last.formation)
    const spread = passing && recent.some(q => q.target !== last.target)
    const repeated = spread || recent.every(q => q.target === last.target)
    const confidence = Math.min(0.97, 0.55 + skill(s) * 0.16 + (repeated ? (notes.length >= 3 ? 0.22 : 0.12) : 0))
    if (captain(s, d) < 0 && random() < confidence) {
      const response = passing ? this.passDefense(recent, s.level, random) : undefined
      const pool = response ?? defend(notes, last, s)
      if (pool) {
        s.calls[d] = choose(pool, random)
        const favorites = recent.filter(a => a.target === last.target)
        if (last.target > 0 && favorites.length > 1 && !response) {
          this.mark = last.target
          this.shade = leverage(favorites)
        }
      }
    }
    if (captain(s, off) < 0 && random() < confidence) {
      const pool = attackLook(notes, last, s)
      if (pool) s.calls[off] = choose(pool, random)
    }
  }
  // Only past throws from the same formation reach this decision.
  private passDefense(recent: Down[], level: Field['level'], random: () => number) {
    const last = recent.at(-1)!,
      prior = recent.at(-2)!,
      first = recent[0]
    const changed = last.target !== prior.target
    const zone = changed ? [1, 4, 4, 5, 5, 7, 19] : undefined
    if (level === 'easy') return zone
    const rate = level === 'hard' ? 1 : 0.8

    // Two checkdowns shouldn't always pull a safety out of the deep half.
    if (!changed && first.target === last.target) {
      const outlets = last.target === 5 && recent.every(q => q.depth >= 0 && q.depth < 9)
      return outlets && random() > 1 - 0.4 * rate ? [1, 1, 4] : undefined
    }

    // A deep ball and a short outlet can beat a double on either one.
    // Keep the safety wide and let another defender play the short route.
    const consecutive = !changed || first.target === prior.target
    const alternating = recent.length === 3 && first.target === last.target
    if (recent.length === 3 && !consecutive && !alternating) return zone
    if (recent.length === 3 && (consecutive || last.depth >= 16)) {
      const deep = recent.findLast(deepWide)
      const short = deep && recent.findLast(q => q.target !== deep.target && q.depth < 13)
      const fade = deep?.shade === 'outside'
      const vertical = consecutive && deep?.shade === 'vertical' && short?.target === 5
      // Leave more room for go routes than for throws breaking to the sideline.
      const split = vertical ? 0.38 : consecutive ? 0.74 : 0.14
      if (deep && short && (vertical || fade) && random() < split * rate) {
        this.mark = short.target
        this.over = deep.target
        this.shade = 'even'
        return [1, 1, 1, 6, 18]
      }
    }
    if (!changed) return

    // A deep sideline shot still merits help after a change of target.
    // Otherwise wait for the passer to go back to the first receiver.
    const wide = deepWide(prior)
    const sideline = wide && prior.shade === 'outside'
    if (!sideline && !alternating) return zone
    const chance = sideline ? 0.8 : wide ? 0.4 : 0.28
    if (random() >= chance * rate) return zone
    const deep = prior.depth >= 13
    if (deep || (last.depth >= 13 && prior.target === 5)) {
      this.mark = prior.target
      this.shade = 'even'
    }
    // Against two short routes, mix man coverage and a low robber into the zone calls.
    return deep ? [1, 1, 5, 6, 7] : [0, 1, 16]
  }
}
function defend(notes: Down[], last: Down, s: Field) {
  const repeats = notes.filter(n => n.target === last.target)
  if (repeats.length < 2) return
  if (!last.target) {
    if (s.spot >= 96) return [12, 14, 15, 15]
    if (last.depth === -1) {
      // Hold the edges against bootlegs. Repeated keepers between the
      // guards need an A-gap fit instead. Both expose a quick outside throw.
      const central = repeats.filter(n => n.depth === -1 && Math.abs(n.lane) < 4)
      if (central.length >= 2) return [3, 3, 9, 8, 12, 14, 19]
      return [3, 3, 9, 13, 18]
    }
    // See where the back crossed the line. A cut upfield into the middle
    // after gaining the edge doesn't make the next snap an inside run.
    const edges = repeats.filter(n => Math.abs(n.lane) > 4.9)
    if (edges.length >= 2 && edges.length >= repeats.length / 2) {
      if (edges.filter(n => Math.abs(n.lane) > 8.5).length > edges.length / 2) return [0, 9, 10, 13, 13, 16]
      return [0, 1, 3, 10, 13, 13, 16, 17]
    }
    return [3, 8, 11, 12, 12, 14, 14]
  }
  if (last.target === 1 && last.depth >= 9) return [1, 5, 6, 18, 18]
  if (last.depth >= 13) return [1, 4, 5, 6, 6, 7, 19]
  return last.target === 5 ? [0, 1, 4, 7, 9, 16] : [0, 2, 4, 7, 9, 16, 19]
}
function attackLook(notes: Down[], last: Down, s: Field) {
  const repeated = notes.filter(n => n.defense === last.defense).length >= 2
  const look = defense[last.defense],
    jobs = look.jobs
  const blitz = jobs.filter(j => j === 'edge' || j === 'shoot').length >= 2
  if (
    !repeated &&
    !(blitz && notes.filter(n => defense[n.defense].jobs.some(j => j === 'edge' || j === 'shoot')).length >= 2)
  )
    return
  // Answer the rush with quick releases, or run into the space it left.
  // Avoid calling a draw into the teeth of a short-yardage front.
  const mustPass = s.down >= 3 && s.line - s.spot >= 8
  if (jobs[4] === 'shoot' && jobs[5] === 'shoot')
    return mustPass ? [2, 7, 11, 12, 17] : [2, 2, 7, 7, 11, 12, 17, 17, 17, 20]
  if (jobs[7] === 'press') return mustPass ? [0, 3, 6, 8, 12] : [0, 0, 3, 5, 6, 12, 16, 19]
  if (blitz) return mustPass ? [0, 7, 8, 10, 12] : [0, 3, 7, 8, 12, 23]
  // A low robber gives up the outside. Against two deep safeties attack
  // underneath and slow down an aggressive rush with a draw.
  if (jobs[7] === 'trail') {
    if (jobs[8] === 'robber') return mustPass ? [7, 9, 11, 13] : [0, 5, 7, 9, 11, 13, 19]
    return mustPass ? [5, 6, 11, 14] : [0, 5, 6, 11, 14, 19, 19]
  }
  // Four deep leaves room underneath. A Cover 2 corner squatting in
  // the flat can be stretched with two routes behind him.
  if (jobs[7] === 'quarter') return mustPass ? [2, 6, 8, 14] : [2, 3, 4, 6, 7, 11, 13, 14, 19, 22]
  if (jobs[8] === 'half' && jobs[5] === 'middle') return [3, 8, 10, 11, 14, 17, 22]
  if (jobs[5] === 'deep' || jobs[5] === 'middle') return [3, 5, 6, 8, 11, 13, 16, 22]
  if (jobs[7] === 'man') return [0, 4, 6, 8, 11, 19]
  return [0, 3, 4, 6, 7, 10, 13]
}
// Horizontal offsets (yards toward the sideline) of the trail and help defenders.
const cushions: Record<Shade, [number, number]> = {
  outside: [2.76, -0.71],
  inside: [-2.65, 0.37],
  even: [0.41, -2.63],
  vertical: [0.85, -0.55],
}
/** Show the rotation on the field. Stay underneath a favorite target and
 * roll a safety over the top. In split coverage they follow separate receivers. */
export class Bracket {
  private readonly low: number
  private readonly high: number
  private readonly mark: number
  private readonly deep: number
  private readonly flank: number
  private readonly side: number
  private readonly shade: Shade
  constructor(s: Field, target: number, shade: Shade = 'even', over = target) {
    this.shade = shade
    const outside = shade === 'outside',
      inside = shade === 'inside'
    const first = base(1 - s.offense)
    this.mark = qb(s) + target
    this.deep = qb(s) + over
    const w = s.players[this.mark],
      wide = s.players[this.deep]
    this.flank = Math.sign(beside(s, wide.x)) || s.wing[s.offense]
    this.side = Math.sign(beside(s, w.x)) || s.wing[s.offense]
    const cost = (n: number) => distance(w, s.players[first + n])
    this.low = first + [4, 5, 6, 7, 10].sort((a, b) => cost(a) - cost(b))[0]
    this.high = first + (distance(wide, s.players[first + 8]) < distance(wide, s.players[first + 9]) ? 8 : 9)
    const low = s.players[this.low],
      high = s.players[this.high]
    const back = target === 5
    low.x = clamp(w.x + this.side * (outside ? 3.07 : inside ? -2.62 : 1.3), 1 - SIDE, SIDE - 1)
    low.y = Math.min(106, s.spot + (back ? 3.5 : 4.1))
    high.x = wide.x - this.flank * (outside || shade === 'vertical' ? 0.68 : inside ? -0.72 : over === 5 ? 1.3 : 3.1)
    high.y = Math.min(107, s.spot + (over === 5 ? 6.6 : inside ? 8.15 : 10.8))
    separate(s, s.players, true)
  }
  watches(i: number) {
    return i === this.low || i === this.high
  }
  cover(s: Field, i: number) {
    if (i !== this.low && i !== this.high) return
    const underneath = i === this.low,
      w = s.players[underneath ? this.mark : this.deep]
    const [lowShade, highShade] = cushions[this.shade]
    const dx = underneath ? this.side * lowShade : this.flank * highShade
    // With no safety behind him, the underneath defender stays goal side.
    const y = w.y + w.vy * 0.22
    const low = this.mark === this.deep ? Math.max(s.spot + 0.45, y - 0.33) : Math.max(s.spot + 2.7, y + 0.72)
    const high = Math.min(107, Math.max(s.spot + 3.95, y + 1.86))
    return at(clamp(w.x + w.vx * 0.235 + dx, 0.6 - SIDE, SIDE - 0.6), underneath ? low : high)
  }
}
