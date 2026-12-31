/** How often one address, account or person may ask for something. It is only in memory, and for no longer than two spells. */
export class Limit {
  private readonly most: number
  private readonly spell: number
  private readonly now: () => number
  private readonly asked = new Map<string, number[]>()
  /** `most` times in `spell` milliseconds. */
  constructor(most: number, spell: number, now: () => number) {
    this.most = most
    this.spell = spell
    this.now = now
    // It keeps nothing running by itself.
    setInterval(() => this.tidy(), spell).unref()
  }
  /** Of how many it remembers that they asked. */
  get size() {
    return this.asked.size
  }
  private fresh(all: number[]) {
    const now = this.now()
    return all.filter(at => now - at < this.spell)
  }
  /** Forgets everybody who has nothing to wait for. */
  private tidy() {
    for (const [who, all] of this.asked) if (!this.fresh(all).length) this.asked.delete(who)
  }
  /** Counts one more, and gives 0. Or gives how many milliseconds they have to wait, and counts nothing. */
  take(who: string) {
    const now = this.now(),
      mine = this.fresh(this.asked.get(who) ?? [])
    if (mine.length >= this.most) return mine[0] + this.spell - now
    this.asked.set(who, [...mine, now])
    return 0
  }
}
