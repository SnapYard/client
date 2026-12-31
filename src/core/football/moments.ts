import { goalLength, touchdown, snapLimit, type Field, type Highlight } from './field.ts'
export const priority: Record<Highlight, number> = {
  Fumble: 13,
  'Pick six': 12,
  'Return TD': 12,
  'Onside recovery': 11,
  'Long field goal': 8,
  'Field goal': 2,
  'Extra point': 0,
  Punt: 0,
  Kickoff: 0,
  'Blocked kick': 10,
  'Kick return': 4,
  'Second effort': 7,
  'Gang tackle': 3,
  'Big hit': 5,
  Pancake: 3,
  'Tipped catch': 10,
  'Contested catch': 7,
  Interception: 11,
  'Swim & sack': 10,
  'Diving catch': 9,
  'One-handed catch': 9,
  'High point': 8,
  'Toe tap': 8,
  'Stiff arm': 7,
  Breakaway: 6,
  'Pass breakup': 6,
  Sack: 5,
  Touchdown: 4,
  'Fourth-down stop': 3,
  'Big gain': 2,
  'First down': 1,
  Completion: 0,
  'Pass attempt': 0,
  Run: 0,
  Stop: 0,
}
export function remember(s: Field, kind: Highlight, star: number, other: number) {
  if (s.moment && priority[s.moment.kind] >= priority[kind]) return
  s.moment = { kind, star, other, at: snapLimit(s) - s.left }
}
/** The camera can remember a catch or a tackle without interrupting play.
 * Use only the finished down's shared state so guests see the same cut. */
export function automaticReplay(s: Field) {
  if (s.phase !== 'dead') return false
  const kind = s.moment?.kind
  if (kind === 'Fumble' || touchdown(s)) return true
  const late = s.clock.period === 5 || (s.clock.period === 4 && s.clock.time <= 45)
  const margin = s.points[s.offense] - s.points[1 - s.offense]
  const close = late && Math.abs(margin) <= 8
  switch (s.result) {
    case 'Interception':
    case 'Safety':
    case 'Blocked kick':
    case 'Onside recovered':
    case 'Defensive two':
      return true
    case 'Field goal':
      return goalLength(s) >= 48 || (late && margin >= 0 && margin <= 3)
    case 'Two points':
      return late && margin >= 0 && margin <= 2
    case 'Punt return':
    case 'Kick return':
      return s.gain >= 40
    case 'Turnover on downs':
      return close || s.spot >= 80 || s.line - s.spot <= 2
    case 'Sack':
      return kind === 'Swim & sack' && (s.down >= 3 || s.gain <= -8)
    case 'First down':
      if (s.gain >= 23 || (close && s.down === 4)) return true
      if (kind === 'Breakaway' || kind === 'Stiff arm' || kind === 'Second effort') return s.gain >= 10
      return (
        (kind === 'Tipped catch' || kind === 'Diving catch' || kind === 'One-handed catch' || kind === 'Toe tap') &&
        (s.gain >= 18 || s.down === 4)
      )
    default:
      return false
  }
}
export const rest = (s: Field) => (touchdown(s) ? 3.9 : 2.45)

/** Let the score and celebration register before the cut. The last frame
 * ends the dead ball for everyone, with no second whistle pause. */
export const replaySeconds = 4.36
export const cueTime = 0.34
export const pauseTime = (s: Field) => (automaticReplay(s) ? (touchdown(s) ? 1.8 : cueTime) + replaySeconds : rest(s))
export const afterWhistle = (s: Field) => pauseTime(s) - s.left
export const replayTime = (s: Field) => replaySeconds - s.left
