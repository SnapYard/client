import { stat } from 'node:fs/promises'
import { linksIn } from '../link/store.ts'

/** Who has connected a Snapyard account, from the play bot's file. It is only ever read, and only when it has changed. */
export class Linked {
  private readonly file: string
  private ids = new Set<string>()
  private stamp = ''
  constructor(file: string) {
    this.file = file
  }
  has(id: string) {
    return this.ids.has(id)
  }
  get size() {
    return this.ids.size
  }
  /** Reads the file again if it is another than last time. Gives whether it was. Throws if it cannot be read. */
  async look() {
    let stamp: string
    try {
      const s = await stat(this.file)
      stamp = `${s.mtimeMs} ${s.size} ${s.ino}`
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      // Nobody has connected yet.
      stamp = 'none'
    }
    if (stamp === this.stamp) return false
    this.ids = new Set(stamp === 'none' ? [] : (await linksIn(this.file)).map(l => l.discord))
    this.stamp = stamp
    return true
  }
}
