/** What is worth saying again and again, but no more often than somebody can use it. Whatever waits is replaced by what is newer,
 * and the last always goes out. */
export class Pace {
  rows = new Map()
  /** Says it now, or as soon as the last word under this name is long enough ago. `say` gives the milliseconds until the next. */
  ask(name, now, say) {
    const row = this.rows.get(name) ?? { after: 0 }
    row.say = say
    this.rows.set(name, row)
    this.run(now)
  }
  run(now) {
    for (const row of this.rows.values()) {
      if (!row.say || now < row.after) continue
      const { say } = row
      row.say = null
      row.after = now + say()
    }
  }
  /** Nobody waits for it any longer. */
  drop(name) {
    const row = this.rows.get(name)
    if (row) row.say = null
  }
}
