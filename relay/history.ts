import { readFile, rename, stat, writeFile } from 'node:fs/promises'

/** What is kept for each minute: the most players and worlds at once, bytes, refusals, the longest delay in milliseconds, how much of the time the relay was working, and its memory. */
export const MINUTE = ['at', 'players', 'worlds', 'out', 'in', 'refused', 'delay', 'busy', 'memory'] as const
/** And for each day, in UTC so that relays in different places agree on when a day begins. `peak` is the most bytes sent in one minute. */
export const DAY = ['at', 'players', 'worlds', 'out', 'in', 'refused', 'peak'] as const
export type Minute = Record<(typeof MINUTE)[number], number>
export type Day = Record<(typeof DAY)[number], number>
export const KEPT = { minutes: 48 * 60, days: 30, file: 4e6 }
const VERSION = 1,
  SUMS = new Set(['out', 'in', 'refused'])

/** Puts a row at the end, or together with the last one if that is from the same time. Rows from a clock that was ahead go. */
function put<T extends { at: number }>(rows: T[], row: T, most: number) {
  while (rows.length && rows.at(-1)!.at > row.at) rows.pop()
  const last = rows.at(-1) as Record<string, number> | undefined
  if (last?.at === row.at)
    for (const [k, v] of Object.entries(row)) last[k] = SUMS.has(k) ? last[k] + v : Math.max(last[k], v)
  else rows.push(row)
  while (rows.length && rows[0].at <= row.at - most) rows.shift()
}
const pack = (rows: Record<string, number>[], names: readonly string[]) => rows.map(r => names.map(n => r[n]))
/** Reads rows back by the names of their columns, so that a file from before a column was added still counts. */
function unpack<T extends { at: number }>(names: readonly string[], columns: unknown, rows: unknown, most: number) {
  const good: T[] = []
  if (!Array.isArray(columns) || !Array.isArray(rows) || !columns.includes('at')) return good
  for (const r of rows as unknown[]) {
    if (!Array.isArray(r) || r.length !== columns.length) continue
    if (!r.every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0)) continue
    good.push(Object.fromEntries(names.map(n => [n, (r[columns.indexOf(n)] as number | undefined) ?? 0])) as T)
  }
  good.sort((a, b) => a.at - b.at)
  return good.filter((r, i) => r.at !== good[i - 1]?.at).slice(-most)
}

/** The last 48 hours by the minute and the last 30 days by the day, in memory and in a file. */
export class History {
  readonly minutes: Minute[] = []
  readonly days: Day[] = []
  /** Whether the file is as it should be. */
  kept = false
  private readonly file: string
  private writing: Promise<void> = Promise.resolve()
  constructor(file: string) {
    this.file = file
  }
  /** `at` counts minutes since 1970. */
  add(m: Minute) {
    put(this.minutes, { ...m }, KEPT.minutes)
    const { players, worlds, out, refused } = m,
      day = { at: Math.floor(m.at / 1440), players, worlds, out, in: m.in, refused, peak: out }
    put(this.days, day, KEPT.days)
  }
  /** What there is after a minute, small enough to send every time. */
  since(at: number) {
    let from = this.minutes.length
    while (from && this.minutes[from - 1].at > at) from--
    return {
      minuteColumns: MINUTE,
      minutes: pack(this.minutes.slice(from), MINUTE),
      dayColumns: DAY,
      days: pack(this.days, DAY),
    }
  }
  /** A file that is missing, damaged or not ours means starting afresh, never not starting. */
  async load(now = Date.now()) {
    await this.read(now)
    // Finds out now whether it can be written.
    await this.save()
  }
  private async read(now: number) {
    if (!this.file) return
    try {
      if ((await stat(this.file)).size > KEPT.file) return
      const f = JSON.parse(await readFile(this.file, 'utf8')) as Record<string, unknown>
      if (f?.version !== VERSION) return
      const minute = Math.floor(now / 60_000),
        day = Math.floor(minute / 1440)
      const minutes = unpack<Minute>(MINUTE, f.minuteColumns, f.minutes, KEPT.minutes),
        days = unpack<Day>(DAY, f.dayColumns, f.days, KEPT.days)
      this.minutes.push(...minutes.filter(m => m.at <= minute && m.at > minute - KEPT.minutes))
      this.days.push(...days.filter(d => d.at <= day && d.at > day - KEPT.days))
    } catch {}
  }
  /** Writes beside the file and then swaps, so that a crash leaves the old one whole. One at a time. */
  save() {
    if (!this.file) return this.writing
    const write = async () => {
      const text = JSON.stringify({ version: VERSION, ...this.since(-1) })
      try {
        await writeFile(`${this.file}.new`, text, { mode: 0o600 })
        await rename(`${this.file}.new`, this.file)
        this.kept = true
      } catch {
        this.kept = false
      }
    }
    return (this.writing = this.writing.then(write))
  }
}
