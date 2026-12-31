import { base, qb, SIZE, type Field } from './field.ts'
import { stepUp, tuckRead } from './rollout.ts'
import type { Bracket } from './scouting.ts'

/** When each defender has seen what became of the ball, in seconds of the down. Until then he plays what he saw last. */
export class Reads {
  private readonly at: Float64Array
  private readonly s: Field
  private readonly reaction: number[]
  constructor(s: Field, reaction: number[]) {
    this.s = s
    this.reaction = reaction
    this.at = new Float64Array(s.players.length)
  }
  seen(i: number, time: number) {
    return time >= this.at[i]
  }
  /** Everybody has seen it by then. */
  all(time: number) {
    this.at.fill(time)
  }
  /** Defenders need time to read the release. They cannot all break on frame one. */
  released(time: number, random: () => number, bracket?: Bracket) {
    const first = base(1 - this.s.offense)
    for (let i = first; i < first + SIZE; i++) {
      const turned = this.s.players[i].vy > 4.2
      // A safety over a bracket is watching the QB. A trailing corner
      // with his back turned has to locate the football first.
      const eyes = bracket?.watches(i)
      this.at[i] = time + (eyes ? this.reaction[i] * 0.57 : this.reaction[i] + (turned ? 0.125 : 0)) + random() * 0.09
    }
  }
  /** No pass can come any more. Each defender leaves his receiver once he has seen it. */
  crossed(time: number) {
    const first = base(1 - this.s.offense),
      waiting = stepUp(this.s)
    for (let i = first; i < first + SIZE; i++)
      this.at[i] = i === waiting ? 0 : time + tuckRead(this.s, i, this.reaction[i])
  }
  /** Still covering a receiver after the quarterback has crossed the line. */
  fooled(i: number, time: number) {
    const s = this.s
    return s.carrier === qb(s) && !s.picked && !s.fumble && !this.seen(i, time)
  }
}
