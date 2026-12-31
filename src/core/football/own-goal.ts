import { captain, LENGTH, loose, team, type Field, type Finish } from './field.ts'
import { kickPath } from './kicking.ts'
import { falling } from './low.ts'
import { threat } from './pursuit.ts'

/** How far, in yards, a man running toward his own goal line at one yard a second needs to pull up. It grows with the square
 * of his speed: about four and a half yards from a full run. Whoever goes farther than that goes because he wants to. */
const PULL_UP = 1 / 16

/** Whether the computer goes down at once in its own end zone, with a ball it took away there or was carried in with. A player decides for themselves. */
export function goesDown(s: Field, i: number) {
  const p = s.players[i],
    depth = s.picked ? p.y - LENGTH : -p.y
  return captain(s, team(i)) < 0 && (depth > 4 || threat(s, i).near < 6)
}

/** Whoever takes the ball away near his own goal line did not put it there. While he has not brought it out of his end zone he
 * cannot give up a safety: the ball is dead for a touchback if he got it in there, and where he got it if only his momentum
 * carried him in. The host follows that from the moment he gets the ball, whether he took it away or caught a kick. */
export class OwnGoal {
  private side: number
  private how: 'played' | 'inside' | 'running' | 'carried' = 'played'
  private spot = 0
  private aside = 0
  private readonly s: Field
  constructor(s: Field) {
    this.s = s
    this.side = team(s.carrier)
  }
  /** After every step of the play. */
  follow() {
    const s = this.s
    if (s.flight || falling(s) || loose(s) || s.fumble?.won === -2) return
    const p = s.players[s.carrier],
      away = s.picked ? 1 : -1,
      depth = s.picked ? p.y - LENGTH : -p.y,
      back = p.vy * away
    if (team(s.carrier) !== this.side) {
      this.side = team(s.carrier)
      // A kick is spotted by the ball, as it is on a fair catch.
      const kick = s.fumble ? null : s.kick
      this.spot = kick ? kick.caught : p.y
      this.aside = kick ? kickPath(s).x : p.x
      this.how = 'played'
      if (depth >= 0) this.how = 'inside'
      else if (-depth <= back * Math.abs(back) * PULL_UP) this.how = 'running'
    } else if (this.how === 'running') {
      if (depth >= 0) this.how = 'carried'
      else if (back < 1) this.how = 'played'
    } else if (depth < 0) this.how = 'played'
    s.out = this.how === 'played' || this.how === 'running'
  }
  /** What a safety comes to for the side that has the ball. */
  rule(why: Finish | null): Finish | null {
    const s = this.s
    if (why !== 'Safety' || this.how === 'played') return why
    if (this.how === 'inside') return 'Touchback'
    s.mark = this.spot
    s.aside = this.aside
    return s.fumble ? 'Tackle' : 'Interception'
  }
}
