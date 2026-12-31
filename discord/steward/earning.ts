import type { Book } from '../points/book.ts'
import { connected, earn, type Outcome } from '../points/earn.ts'
import type { Linked } from '../points/linked.ts'
import type { Ladder } from '../points/roles.ts'
import type { Kind, Rules } from '../points/rules.ts'
import { isId } from '../settings.ts'
import type { Fitting } from './fitting.ts'

/** What earning needs of the steward around it. */
interface EarningNeeds {
  book: Book
  rules: Rules
  ladder: Ladder
  fitting: Fitting
  /** Who has connected an account, or null where that earns nothing. */
  links: Linked | null
  now(): number
  count: { awards: number; points: number; tiers: number; unsaved: number }
}
/** Turns what somebody did into points, writes them down, and tells of a new tier. */
export class Earning {
  private readonly r: EarningNeeds
  /** The look at who has connected an account, while it goes on. */
  private reading: Promise<void> | null = null
  constructor(r: EarningNeeds) {
    this.r = r
  }
  /** Somebody earned something. `holds` are their roles, when the event said them. */
  gain(user: string, kind: Kind, holds?: string[], n = 1) {
    const { book, rules, ladder } = this.r
    if (!rules.earn[kind].points || book.leavesOut(user)) return
    const m = book.enroll(user)
    if (!m) return ladder.once('The file of points is full, so nobody new is counted')
    this.after(user, [earn(m, kind, rules, this.r.now(), n), this.bonus(user)], holds)
  }
  /** Somebody is known to be here. They may be owed the bonus for an account, or a role. */
  seen(user: string, holds?: string[]) {
    if (isId(user)) this.after(user, [this.bonus(user)], holds)
  }
  /** The bonus for a connected account, when it is due. */
  private bonus(user: string): Outcome {
    const { links, rules, book } = this.r,
      m = links?.has(user) && rules.firsts.linked ? book.enroll(user) : undefined
    return m ? connected(m, rules, this.r.now()) : { points: 0 }
  }
  /** Writes down what was earned, announces a new tier, and has the roles made to fit. */
  private after(user: string, outs: Outcome[], holds?: string[]) {
    const { count, ladder, fitting } = this.r,
      points = outs.reduce((n, o) => n + o.points, 0),
      reached = outs.findLast(o => o.reached)?.reached
    if (points) {
      count.awards++
      count.points += points
      this.save()
    }
    if (reached) {
      count.tiers++
      void ladder.cheer(user, reached)
    }
    fitting.see(user, !!reached, holds)
  }
  /** Has what is known written down within two seconds. */
  save() {
    const { book, count, ladder } = this.r
    book.touch(e => {
      count.unsaved++
      ladder.once(`The file of points could not be written: ${(e as NodeJS.ErrnoException).code ?? 'unknown error'}`)
    })
  }
  /** Reads who has connected an account, if that file has changed, and gives the bonus to those who are known here. */
  connections() {
    return (this.reading ??= this.read().finally(() => (this.reading = null)))
  }
  /** Over once that is not being read, without beginning to. */
  idle() {
    return this.reading ?? Promise.resolve()
  }
  private async read() {
    const { links, rules, book, ladder } = this.r
    if (!links || !rules.firsts.linked) return
    try {
      if (!(await links.look())) return
      for (const [id] of book.all()) if (links.has(id)) this.seen(id)
    } catch (e) {
      const why = e instanceof Error ? e.message : 'unknown fault'
      ladder.once(`The connected accounts could not be read, so they earn no bonus: ${why}`)
    }
  }
}
