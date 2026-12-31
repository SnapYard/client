/** What the game hears when something cannot be done. It has the words for each. */
export type Fault = 'signin' | 'name' | 'code' | 'busy' | 'full' | 'google' | 'discord' | 'broken'

/** Whoever asked is at fault, or has to do something first. */
export class Wrong extends Error {
  readonly why: Fault
  constructor(why: Fault) {
    super(why)
    this.why = why
  }
}
/** Google or Discord did not answer, or not as they should. */
export class Unwell extends Error {
  readonly why: Fault
  constructor(why: Fault) {
    super(why)
    this.why = why
  }
}
