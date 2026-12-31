import { rushed, type ThrowAway } from './away.ts'
import type { Field } from './field.ts'
import { openLane } from './rollout.ts'

/** Seconds before he would be sacked at which a computer passer throws the ball away. */
const LAST = 0.5
/** The first seconds of a down belong to the play as it was called. */
const EARLY = 1.2

/** What a computer passer with a rusher on him does when he has not picked anybody to throw to. */
export class Escape {
  /** He has taken off with the ball. */
  runs = false
  private stays = false
  private holds = false
  private readonly s: Field
  private readonly away: ThrowAway
  private readonly random: () => number
  constructor(s: Field, away: ThrowAway, random: () => number) {
    this.s = s
    this.away = away
    this.random = random
  }
  /** Runs for it when he can beat the rush to the line. He thinks of that once. Against the loose coverage of the easy level
   * waiting for a receiver is worth more than the run, so there he does it half as often. */
  takesOff(time: number, skill = 1) {
    if (this.stays || time < EARLY || !openLane(this.s, rushed(this.s).time)) return false
    this.stays = true
    return (this.runs = this.random() < Math.min(0.6, 0.3 + 0.33 * skill))
  }
  /** Throws it away, never against the rules. He thinks of that once as well, and a better one, with `skill`, more often does it. */
  dumps(skill: number) {
    if (this.holds || rushed(this.s).time > LAST || !this.away.legal) return false
    this.holds = true
    return this.random() < 0.18 + 0.14 * skill
  }
}
