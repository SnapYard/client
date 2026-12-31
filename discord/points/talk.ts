import type { Voices } from '../voices.ts'
import { dayOf } from './earn.ts'

/** A gap between two looks that is longer than this was not watched, and counts for nobody. */
const LONGEST = 90_000

/**
 * How long each person has been in a voice channel with somebody else. It is only ever in memory: when the program stops, what was short
 * of a whole spell is gone.
 */
export class Company {
  private readonly voices: Voices
  private readonly home: string
  /** Milliseconds that each person has toward the next spell. */
  private readonly toward = new Map<string, number>()
  private last = 0
  private day = 0

  constructor(voices: Voices, home: string) {
    this.voices = voices
    this.home = home
  }
  /**
   * Counts the time since it was last asked, for everybody who was not alone in a channel through it, and gives how many whole spells each
   * has completed. Ask before anything about who is where changes. `heard` is whether the line to Discord was up, for otherwise nobody
   * knows who was there. Nobody earns in the channel that Discord moves idle people to. The
   * time of whoever `skip` names is not kept, and they are company for the others all the same.
   */
  since(now: number, spell: number, heard: boolean, idle = '', skip = (_: string) => false) {
    const earned = new Map<string, number>(),
      gap = now - this.last,
      rooms = this.voices.rooms(this.home),
      there = new Set([...rooms.values()].flat())
    this.last = now
    if (this.day !== dayOf(now)) {
      this.day = dayOf(now)
      // Once a day, so that it does not grow for ever: what somebody had who has left since.
      for (const id of this.toward.keys()) if (!there.has(id)) this.toward.delete(id)
    }
    if (!heard || gap <= 0 || gap > LONGEST) return earned
    for (const [channel, people] of rooms) {
      if (people.length < 2 || channel === idle) continue
      for (const id of people) {
        if (skip(id)) {
          this.toward.delete(id)
          continue
        }
        const t = (this.toward.get(id) ?? 0) + gap,
          n = Math.floor(t / spell)
        this.toward.set(id, t - n * spell)
        if (n) earned.set(id, n)
      }
    }
    return earned
  }
}
