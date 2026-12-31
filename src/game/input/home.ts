import type { Game } from '../game.ts'
import { sound, ui } from '../page.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'building' | 'clock' | 'driver' | 'homeward' | 'playing' | 'sim'>>

export const ASK = 'Press Home again to go back to the start'
/** Seconds that the question stands. */
export const STANDS = 4

/** The Home key and the button go back to the start only when pressed twice: one press by accident would take somebody far from their build. */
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
  /** `words` is what it asks: the button at the top right has its own. */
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
