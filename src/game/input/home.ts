import type { Game } from '../game.ts'
import { sound, ui } from '../page.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'building' | 'clock' | 'driver' | 'homeward' | 'playing' | 'sim' | 'voyage'>>

export const ASK = 'Press Home again to go back to the start',
  ASK_U = 'Press U again to go back to the start'
/** Seconds that the question stands. */
export const STANDS = 4

/** The Home key, its letter and the button go back to the start only when pressed twice: one press by accident would take somebody far from their build. */
export class HomeKey {
  private readonly g: Needs
  /** What was asked and when, and whether we were building and in which seat then. */
  private asked: { words: string; at: number; building: boolean; seat?: number } | null = null

  constructor(game: Needs) {
    this.g = game
  }
  private get seat() {
    return this.g.driver.machine?.seat?.id
  }
  /** Whether the question stands, so that the next press goes. */
  get asks() {
    return !!this.asked
  }
  /** Whether U would do the same as Home now. At a pier it may be a boat's, and on a companion's back only the keys for riding do anything. */
  get letter() {
    const { sim, voyage } = this.g
    return sim.homeward.here && !sim.character.saddle && !voyage.calls
  }
  /** `words` is what it asks: the letter and the button at the top right have their own. */
  press(words = ASK) {
    const { homeward } = this.g
    this.frame()
    // What is in the way is said at once, by the first press and by the second.
    if (this.asked || homeward.why) {
      this.drop()
      homeward.go()
      return
    }
    if (!this.g.sim.homeward.here) return
    this.asked = { words, at: this.g.clock, building: this.g.building, seat: this.seat }
    ui.toast(words, STANDS)
    sound.tick()
  }
  /** Lets the question go once its time is up, or somebody has turned to something else. */
  frame() {
    const { asked, g, seat } = this
    if (!asked) return
    const sat = seat !== undefined && seat !== asked.seat,
      builds = g.building && !asked.building
    if (!g.playing || sat || builds || g.clock - asked.at >= STANDS) this.drop()
  }
  private drop() {
    if (this.asked) ui.unsay(this.asked.words)
    this.asked = null
  }
}
