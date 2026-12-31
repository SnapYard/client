/** How far loading has come, by bytes and not by the number of files: a few files are most of it. A file that did not come is asked for again. */

/** A guess at a file's bytes, until the server says how many there are. As they travel: models are published squeezed. */
export const GUESS = {
  part: 20_000,
  model: 800_000,
  far: 450_000,
  clothes: 170_000,
  figure: 70_000,
  sky: 320_000,
  light: 450_000,
  small: 60_000,
}

/** What a loader says of a file on its way. */
export interface Some {
  lengthComputable: boolean
  loaded: number
  total: number
}

const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** Tries again what failed: a server that refused for a moment, or a line that was cut. The last failure is the one that is thrown. */
export async function again<T>(get: () => Promise<T>, waits = [600, 2000, 5000], wait = pause): Promise<T> {
  for (const ms of waits) {
    try {
      return await get()
    } catch {
      await wait(ms)
    }
  }
  return get()
}

export class Loading {
  private readonly files: { bytes: number; share: number }[] = []
  private best = 0
  private readonly report: (done: number) => void
  private readonly waits?: number[]
  private readonly wait: (ms: number) => Promise<void>
  constructor(report: (done: number) => void, waits?: number[], wait = pause) {
    this.report = report
    this.waits = waits
    this.wait = wait
  }

  /** Fetches one file, with `some` for what its loader says on the way. It counts as done when it is here, and also when it never came: what goes on without it is not held up. */
  async get<T>(guess: number, load: (some: (e: Some) => void) => Promise<T>): Promise<T> {
    const f = { bytes: guess, share: 0 }
    this.files.push(f)
    const some = (e: Some) => {
      if (!e.lengthComputable || !(e.total > 0)) return
      f.bytes = e.total
      // A file that was packed for the way brings more bytes than were announced.
      f.share = Math.min(1, e.loaded / e.total)
      this.tell()
    }
    try {
      return await again(() => load(some), this.waits, this.wait)
    } finally {
      f.share = 1
      this.tell()
    }
  }

  /** It never goes back, though a file may turn out bigger than was guessed. */
  private tell() {
    let all = 0,
      here = 0
    for (const f of this.files) {
      all += f.bytes
      here += f.bytes * f.share
    }
    const now = all ? here / all : 0
    if (now > this.best) this.report((this.best = now))
  }
}
