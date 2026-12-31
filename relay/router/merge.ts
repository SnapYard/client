import { type EventLoopUtilization, monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { History, MINUTE, type Minute } from '../history.ts'
import type { Status } from '../status.ts'

/** What one relay says of itself: see status.ts. Every number in it can be added to, or compared with, the same one from another. */
export type Numbers = ReturnType<Status['read']>

interface Listed {
  free: number
}
/**
 * One list of open games from those of the cells, the busiest first as each of them has it. With `extended` it is the directory, which
 * also counts players by group. Each cell has cut its own list short already, so nothing is left out here.
 */
export function mergeLists(bodies: string[], extended: boolean) {
  const open: Listed[] = [],
    more = new Map<string, number>()
  for (const body of bodies) {
    let said: unknown
    try {
      said = JSON.parse(body)
    } catch {
      continue
    }
    const whole = said as { open?: unknown; more?: unknown } | null,
      list = extended ? whole?.open : said
    if (Array.isArray(list)) open.push(...(list as Listed[]))
    if (extended && Array.isArray(whole?.more))
      for (const [group, players] of whole.more as [string, number][]) more.set(group, (more.get(group) ?? 0) + players)
  }
  open.sort((a, b) => a.free - b.free)
  return JSON.stringify(extended ? { open, more: [...more] } : open)
}

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0)
/** Adds up reasons by name, so that cells of two versions that do not know the same reasons still add up. */
function whys(lists: Numbers['refused'][]) {
  const by = new Map<string, { why: string; hour: number; all: number }>()
  for (const r of lists.flat()) {
    const had = by.get(r.why)
    if (had) {
      had.hour += r.hour
      had.all += r.all
    } else by.set(r.why, { ...r })
  }
  return [...by.values()]
}
/** A limit for everybody is the cells' limits together. One for each address is that of the cell where an address is nearest to it. */
function limits(lists: Numbers['limits'][]) {
  const by = new Map<string, Numbers['limits'][number]>()
  for (const l of lists.flat()) {
    const had = by.get(l.name)
    if (!had) by.set(l.name, { ...l })
    else if (!l.each) {
      had.used += l.used
      had.most += l.most
    } else if (l.used / (l.most || 1) > had.used / (had.most || 1)) by.set(l.name, { ...l })
  }
  return [...by.values()]
}
/**
 * The numbers of all the cells as those of one relay, for the dashboard. Counts and traffic are added up. How busy and how late it is are
 * those of the worst, the router among them, because each is one process. `history` is the router's own: see Past.
 */
export function mergeStatus(
  all: Numbers[],
  history: Numbers['history'],
  router: Numbers['process'],
  draining: number,
): Numbers & { cells: { all: number; draining: number } } {
  // The release and the age are those of the cell that started last: the one that new worlds go to.
  const newest = all.reduce((a, b) => (b.uptime < a.uptime ? b : a)),
    add = (pick: (s: Numbers) => number) => sum(all.map(pick)),
    worst = (pick: (s: Numbers['process']) => number) => Math.max(pick(router), ...all.map(s => pick(s.process))),
    kept = all.filter(s => s.reports).map(s => s.reports!),
    spread: number[] = []
  for (const s of all) s.now.spread.forEach((n, i) => (spread[i] = (spread[i] ?? 0) + n))
  return {
    version: 1,
    at: Date.now(),
    release: newest.release,
    uptime: newest.uptime,
    cells: { all: all.length, draining },
    now: {
      worlds: add(s => s.now.worlds),
      listed: add(s => s.now.listed),
      hosts: add(s => s.now.hosts),
      guests: add(s => s.now.guests),
      away: add(s => s.now.away),
      spread,
      connections: add(s => s.now.connections),
      parties: add(s => s.now.parties),
      inParties: add(s => s.now.inParties),
      in: add(s => s.now.in),
      out: add(s => s.now.out),
    },
    dayLeft: Math.min(...all.map(s => s.dayLeft)),
    limits: limits(all.map(s => s.limits)),
    refused: whys(all.map(s => s.refused)),
    ended: whys(all.map(s => s.ended)),
    // Cells on one computer keep their reports in one folder, and each counts what is in it.
    reports: kept.length
      ? { kept: Math.max(...kept.map(r => r.kept)), most: Math.max(...kept.map(r => r.most)) }
      : null,
    process: {
      memory: router.memory + add(s => s.process.memory),
      heap: router.heap + add(s => s.process.heap),
      busy: worst(p => p.busy),
      delay: { usual: worst(p => p.delay.usual), worst: worst(p => p.delay.worst) },
    },
    machine: newest.machine,
    history,
  }
}

/** A minute's numbers that are the worst of the cells. The others are added up. */
const WORST = new Set(['delay', 'busy'])
/**
 * The dashboard's history behind a router: what the cells counted in each minute, put together, in the file that a lone relay keeps. A cell
 * that stops takes its own history with it, so this is the one thing a router keeps that it cannot ask the cells for again.
 */
export class Past {
  readonly history: History
  constructor(file: string) {
    this.history = new History(file)
  }
  /** The last minute that is noted, to ask the cells for what came after it. */
  get last() {
    return this.history.minutes.at(-1)?.at ?? -1
  }
  /** Notes the minutes that are over and not noted yet, from what each cell has of them. */
  note(cells: Numbers['history'][], now = Date.now()) {
    const running = Math.floor(now / 60_000),
      last = this.last,
      by = new Map<number, Minute>()
    for (const { minuteColumns, minutes } of cells)
      for (const row of minutes) {
        const m = Object.fromEntries(MINUTE.map(n => [n, row[minuteColumns.indexOf(n)] ?? 0])) as Minute,
          had = by.get(m.at)
        if (m.at <= last || m.at >= running) continue
        if (!had) by.set(m.at, m)
        else for (const k of MINUTE) if (k !== 'at') had[k] = WORST.has(k) ? Math.max(had[k], m[k]) : had[k] + m[k]
      }
    for (const at of [...by.keys()].sort((a, b) => a - b)) this.history.add(by.get(at)!)
  }
}

/** How the router itself is doing, in the words of status.ts: it is one process too, and every byte passes through it. */
export class Self {
  private readonly loop = monitorEventLoopDelay({ resolution: 20 })
  private used: EventLoopUtilization = performance.eventLoopUtilization()
  private last = { busy: 0, usual: 0, worst: 0 }
  private minutes = 0
  constructor() {
    this.loop.enable()
  }
  private delay() {
    const past = (n: number) => (this.loop.count ? Math.max(0, n / 1e6 - 20) : 0)
    return { usual: past(this.loop.percentile(50)), worst: past(this.loop.max) }
  }
  /** Once a minute. */
  minute() {
    const used = performance.eventLoopUtilization()
    this.last = { busy: performance.eventLoopUtilization(used, this.used).utilization, ...this.delay() }
    this.used = used
    this.minutes++
    this.loop.reset()
  }
  read(): Numbers['process'] {
    const memory = process.memoryUsage(),
      now = this.delay()
    return {
      memory: memory.rss,
      heap: memory.heapUsed,
      busy: this.minutes ? this.last.busy : performance.eventLoopUtilization(this.used).utilization,
      delay: { usual: Math.max(now.usual, this.last.usual), worst: Math.max(now.worst, this.last.worst) },
    }
  }
  stop() {
    this.loop.disable()
  }
}
