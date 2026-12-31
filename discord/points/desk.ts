import { randomUUID } from 'node:crypto'
import {
  closeSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs'
import { basename, dirname } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { isId } from '../settings.ts'
import { WHY } from './book.ts'

/**
 * Who may write the file of points. Only one program can at a time, because each writes all of it. Whoever has it says so in a file beside
 * it. While the steward runs it is the steward, and the tool hands it what a maintainer asked for, as small files in the same folder.
 */

/** What a maintainer can ask for by hand. `n` is below 0 to take. `mark` says which rules whoever asks has read. */
export type Job = { mark: string } & (
  | { what: 'adjust'; member: string; n: number; why: string; by: string }
  | { what: 'sync' }
  | { what: 'forget'; member: string }
)
interface Answer {
  ok: boolean
  lines: string[]
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // Not ours to signal, but there.
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}
/** Takes the file for this program. Gives how to let go of it, or the process that has it. */
export function hold(file: string): { release(): void } | { by: number } {
  const lock = `${file}.lock`
  for (let tries = 0; ; tries++) {
    try {
      const f = openSync(lock, 'wx', 0o600)
      writeSync(f, String(process.pid))
      closeSync(f)
      return { release: () => rmSync(lock, { force: true }) }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
    const by = Number(readFileSync(lock, 'utf8').trim())
    if (Number.isInteger(by) && by > 0 && alive(by)) return { by }
    // Left behind by a program that is gone.
    if (tries) throw new Error(`${lock} is in the way. Delete it`)
    rmSync(lock, { force: true })
  }
}

const tidy = (why: string) =>
  why
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .trim()
    .slice(0, WHY)
/** A job as it must be, whoever wrote it down. Throws in words if it is not. */
export function checked(j: unknown): Job {
  const job = j as Partial<Record<string, unknown>> | null
  if (!job || typeof job !== 'object' || typeof job.mark !== 'string') throw new Error('That is not something to do')
  if (job.what === 'sync') return { what: 'sync', mark: job.mark }
  const { member, n, why, by } = job
  if (job.what !== 'adjust' && job.what !== 'forget') throw new Error('That is not something to do')
  if (!isId(member)) throw new Error('A member is named by their Discord id: a number of 17 to 20 digits')
  if (job.what === 'forget') return { what: 'forget', mark: job.mark, member }
  if (!Number.isSafeInteger(n) || !n || Math.abs(n as number) > 1_000_000)
    throw new Error('The points must be a whole number from 1 to 1000000')
  if (typeof why !== 'string' || !tidy(why)) throw new Error('Say why, in a few words')
  if (by !== '' && !isId(by)) throw new Error('--by takes the Discord id of the maintainer')
  return { what: 'adjust', mark: job.mark, member, n: n as number, why: tidy(why), by }
}

/** Milliseconds that a job may take once it is begun, and after which one that nobody began is too old to do. */
const LONGEST = 120_000
const jobAt = (file: string, id: string) => `${file}.job-${id}`,
  doneAt = (file: string, id: string) => `${file}.done-${id}`
/** Writes a small file so that nobody ever reads half of it. */
function put(at: string, what: unknown) {
  writeFileSync(`${at}.part`, JSON.stringify(what), { mode: 0o600 })
  renameSync(`${at}.part`, at)
}
const gone = (at: string) => {
  try {
    rmSync(at)
    return true
  } catch {
    return false
  }
}

/** Hands a job to the steward that has the file, and waits for what it says. Throws with its words if it would not do it. */
export async function handOver(file: string, job: Job, patience = 20_000): Promise<string[]> {
  const id = randomUUID(),
    at = jobAt(file, id)
  let end = Date.now() + patience,
    taken = false
  put(at, job)
  for (;;) {
    let a: Answer | undefined
    try {
      a = JSON.parse(readFileSync(doneAt(file, id), 'utf8')) as Answer
    } catch {
      // Not there yet.
    }
    if (a) {
      gone(doneAt(file, id))
      if (!a.ok) throw new Error(a.lines.join('\n'))
      return a.lines
    }
    if (Date.now() > end) {
      if (taken) throw new Error('The steward took this up and has not said how it went. Its log and “points” will')
      // If it is still where we put it, nobody has begun, and now nobody will.
      if (gone(at))
        throw new Error(
          `Whoever has the file of points did not take this up, so nothing was changed. If no steward is running, delete ${file}.lock and ask again`,
        )
      taken = true
      end = Date.now() + LONGEST
    }
    await sleep(50)
  }
}

/** The steward's side: takes up what the tool left, one at a time, and leaves the answer where the tool looks for it. */
export class Inbox {
  private readonly file: string
  private readonly run: (job: Job) => Promise<string[]>
  private at: Promise<void> | null = null
  constructor(file: string, run: (job: Job) => Promise<string[]>) {
    this.file = file
    this.run = run
  }
  private names(kind: string) {
    const start = `${basename(this.file)}.${kind}-`
    return readdirSync(dirname(this.file))
      .filter(n => n.startsWith(start) && !n.endsWith('.part'))
      .map(n => n.slice(start.length))
  }
  /** What a steward before this one took up and never answered, and answers that nobody came for. */
  clear() {
    for (const kind of ['doing', 'done']) for (const id of this.names(kind)) gone(`${this.file}.${kind}-${id}`)
  }
  /** Takes up whatever is there. Asked again meanwhile, it gives the same look. */
  look() {
    return (this.at ??= this.all().finally(() => (this.at = null)))
  }
  /** Over once nothing is being done, without beginning anything. */
  idle() {
    return this.at ?? Promise.resolve()
  }
  private async all() {
    try {
      for (const id of this.names('job')) {
        const mine = `${this.file}.doing-${id}`
        let a: Answer
        try {
          // Whoever left one this long ago has stopped waiting, and must not be surprised by it later.
          if (statSync(jobAt(this.file, id)).mtimeMs < Date.now() - LONGEST) {
            gone(jobAt(this.file, id))
            continue
          }
          // Taking it away is what says that it has begun.
          renameSync(jobAt(this.file, id), mine)
        } catch {
          continue
        }
        try {
          a = { ok: true, lines: await this.run(checked(JSON.parse(readFileSync(mine, 'utf8')))) }
        } catch (e) {
          a = { ok: false, lines: [e instanceof Error ? e.message : 'It failed'] }
        }
        put(doneAt(this.file, id), a)
        gone(mine)
      }
    } catch {
      // A folder that cannot be read now can be read later.
    }
  }
}
