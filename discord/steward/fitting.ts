import type { Book } from '../points/book.ts'
import type { Ladder } from '../points/roles.ts'

/** Milliseconds before a member whose roles did not fit is looked at again, so that one who cannot be helped is not tried at every turn. */
const PATIENCE = 600_000
/** Members to remember the last try of. */
const MOST = 10_000

/** Makes the roles that members hold fit their tiers, one member at a time. */
export class Fitting {
  private readonly book: Book
  private readonly ladder: Ladder
  private readonly now: () => number
  /** Members whose roles are to be made to fit, with the roles that an event said they hold. */
  private readonly due = new Map<string, string[] | undefined>()
  private readonly tried = new Map<string, number>()
  private at: Promise<void> | null = null
  constructor(book: Book, ladder: Ladder, now: () => number) {
    this.book = book
    this.ladder = ladder
    this.now = now
  }
  /** Somebody did something. `holds` are their roles, if the event said them, and `reached` says that they have a new tier. */
  see(user: string, reached: boolean, holds?: string[]) {
    const m = this.book.of(user)
    if (!m || (!reached && (!holds || this.ladder.fits(m.tier, holds)))) return
    const now = this.now()
    if (!reached && now - (this.tried.get(user) ?? -Infinity) < PATIENCE) return
    if (this.tried.size > MOST) this.tried.clear()
    this.tried.set(user, now)
    // What an event said they hold may be older than a role that was given a moment ago, so a new tier asks Discord afresh.
    this.owe(user, reached ? undefined : holds)
  }
  /** Has somebody's roles made to fit when it is their turn. */
  owe(user: string, holds?: string[]) {
    this.due.set(user, holds)
    this.begin()
  }
  /** Knows nothing of them any more. */
  forget(user: string) {
    this.due.delete(user)
    this.tried.delete(user)
  }
  /** Over once nobody is owed anything. */
  async idle() {
    while (this.at) await this.at
  }
  private begin() {
    this.at ??= this.all().finally(() => {
      this.at = null
      if (this.due.size) this.begin()
    })
  }
  private async all() {
    for (const [user, holds] of this.due) {
      this.due.delete(user)
      // Whoever is out of the file by now holds no tier.
      await this.ladder.settle(user, this.book.of(user)?.tier ?? '', holds)
    }
  }
}
