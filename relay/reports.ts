import { randomBytes } from 'node:crypto'
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'

/** The most that one bug report may weigh, how many are kept, for how long, and how many may come in one day from everybody together. */
const MOST = { bytes: 300_000, kept: 2000, age: 90 * 864e5, daily: 200 }

export const MOST_REPORTS = MOST.kept

/** Keeps bug reports as files, exactly as they were sent. It neither reads them nor notes who sent them. */
export class Reports {
  private readonly dir: string
  private readonly most: number
  private readonly daily: number
  private kept = 0
  private day = 0
  private today = 0
  constructor(dir: string, most = MOST.kept, daily = MOST.daily) {
    this.dir = dir
    this.most = most
    this.daily = daily
  }
  get held() {
    return this.kept
  }
  /** Makes room: what is too old goes. */
  async tidy(now = Date.now()) {
    await mkdir(this.dir, { recursive: true })
    let n = 0
    for (const f of await readdir(this.dir)) {
      const at = join(this.dir, f)
      if (now - (await stat(at)).mtimeMs > MOST.age) await unlink(at)
      else n++
    }
    this.kept = n
  }
  /** The oldest make room for the newest, so that nobody can fill the place and shut everyone else out. */
  private async squeeze() {
    const all = (await readdir(this.dir)).sort()
    for (const f of all.slice(0, -this.most)) await unlink(join(this.dir, f)).catch(() => {})
    this.kept = Math.min(all.length, this.most)
  }
  /** Takes one in, and says how that went as an HTTP status. */
  async take(q: IncomingMessage, now = Date.now()) {
    // The newest push out the oldest, so a hundred addresses with a day's worth each could push out all there is.
    // With this it takes them ten days, and the reports that were there are still to be read in the meantime.
    const day = Math.floor(now / 864e5)
    if (day !== this.day) {
      this.day = day
      this.today = 0
    }
    if (this.today >= this.daily) return 429
    this.today++
    const parts: Buffer[] = []
    let n = 0
    try {
      for await (const part of q as AsyncIterable<Buffer>) {
        if ((n += part.length) > MOST.bytes) break
        parts.push(part)
      }
    } catch (e) {
      this.today-- // it broke off
      throw e
    }
    if (!n || n > MOST.bytes) {
      this.today--
      return n ? 413 : 400
    }
    this.kept++
    const name = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${randomBytes(4).toString('hex')}`
    await writeFile(join(this.dir, name), Buffer.concat(parts), { mode: 0o600 })
    if (this.kept > this.most) await this.squeeze()
    return 204
  }
}
