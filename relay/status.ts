import { availableParallelism, freemem, loadavg, totalmem } from 'node:os'
import { basename } from 'node:path'
import { type EventLoopUtilization, monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { census, ENDED } from './counts.ts'
import { History, type Minute } from './history.ts'
import { MOST_REPORTS, type Reports } from './reports.ts'
import { MAX_CALLERS } from './options.ts'
import { REFUSED } from './refusals.ts'
import type { Rooms } from './rooms.ts'

/** Milliseconds between looks at the event loop. What it measures includes them. */
const LOOK = 20
/** Seconds that the traffic of the moment is averaged over, and minutes between writing the history down. */
const RECENT = 10
const SAVED = 5

/** A limit, how much of it is used, and whether it is for everybody together or for each address. */
interface Limit {
  name: string
  used: number
  most: number
  each: boolean
}
export interface Sources {
  rooms: Rooms
  /** The most addresses remembered by any one of the door's counts. */
  callers: () => number
  /** Connections allowed in all. */
  connections: number
  reports: Reports | null
  history: string
}
/** The name a release was unpacked under, which holds its time and commit. A copy that was not deployed has none. */
export const releaseOf = (dir: string) => (/^\d{14}-[0-9a-f]{7,40}$/.test(basename(dir)) ? basename(dir) : '')
const most = (counts: Map<string, number>) => {
  let n = 0
  for (const v of counts.values()) if (v > n) n = v
  return n
}
const empty = (at: number): Minute => ({
  at,
  players: 0,
  worlds: 0,
  out: 0,
  in: 0,
  refused: 0,
  delay: 0,
  busy: 0,
  memory: 0,
})

/**
 * What this one relay knows about itself, as numbers. It knows nothing of who may see them or how they look, and every
 * number can be added to, or compared with, the same number from another relay.
 */
export class Status {
  readonly history: History
  private readonly from: Sources
  private readonly started = performance.now()
  private readonly loop = monitorEventLoopDelay({ resolution: LOOK })
  private used: EventLoopUtilization = performance.eventLoopUtilization()
  /** The minute that is running, and the totals when it began. */
  private minute: Minute
  private was = { in: 0, out: 0, refused: 0 }
  /** How the last whole minute was, because the running one has only just begun. */
  private last = { usual: 0, worst: 0, busy: 0 }
  private readonly recent: { at: number; in: number; out: number }[] = []
  /** The totals of refusals and endings at each of the last 60 minutes. */
  private readonly hour: { refused: number[]; ended: number[] }[] = []
  constructor(from: Sources, now = Date.now()) {
    this.from = from
    this.history = new History(from.history)
    this.minute = empty(Math.floor(now / 60_000))
    this.loop.enable()
    this.hour.push(this.whys())
    this.recent.push({ at: this.started, in: 0, out: 0 })
  }
  private whys() {
    const { counts } = this.from.rooms
    return { refused: [...counts.refused.values()], ended: [...counts.ended.values()] }
  }
  private people() {
    const { rooms } = this.from
    return census(rooms.worlds.values(), rooms.o.guests + 1)
  }
  private delay() {
    const past = (n: number) => (this.loop.count ? Math.max(0, n / 1e6 - LOOK) : 0)
    return { usual: past(this.loop.percentile(50)), worst: past(this.loop.max) }
  }
  /** Once a second. */
  tick(now = Date.now()) {
    const at = Math.floor(now / 60_000),
      { counts } = this.from.rooms
    if (at !== this.minute.at) {
      this.close()
      this.minute = empty(at)
      if (at % SAVED === 0) void this.history.save()
    }
    const all = this.people()
    this.minute.players = Math.max(this.minute.players, all.hosts + all.guests)
    this.minute.worlds = Math.max(this.minute.worlds, all.worlds)
    this.recent.push({ at: performance.now(), in: counts.in, out: counts.out })
    if (this.recent.length > RECENT + 1) this.recent.shift()
  }
  /** Notes the minute that is over. */
  private close() {
    const { counts } = this.from.rooms,
      m = this.minute,
      used = performance.eventLoopUtilization(),
      delay = this.delay()
    this.last = { ...delay, busy: performance.eventLoopUtilization(used, this.used).utilization }
    this.used = used
    this.loop.reset()
    m.in = counts.in - this.was.in
    m.out = counts.out - this.was.out
    m.refused = counts.refusedInAll - this.was.refused
    m.delay = Math.round(delay.worst)
    m.busy = Math.round(this.last.busy * 1000) / 1000
    m.memory = process.memoryUsage.rss()
    this.was = { in: counts.in, out: counts.out, refused: counts.refusedInAll }
    this.history.add(m)
    this.hour.push(this.whys())
    if (this.hour.length > 60) this.hour.shift()
  }
  private limits(memory: number, room: number): Limit[] {
    const { rooms, callers, connections } = this.from,
      { o } = rooms,
      all = [
        ['traffic', rooms.day.sent, o.daily * 1e9],
        ['worlds', rooms.worlds.size, o.worlds],
        ['parties', rooms.parties.size, o.parties],
        ['connections', rooms.lines.all.size, connections],
        ['waiting', rooms.lines.held, o.waiting],
        ['callers', callers(), MAX_CALLERS],
        ...(room ? [['memory', memory, room] as const] : []),
      ] as const,
      each = [
        ['share', rooms.day.topSpent, rooms.day.allowance],
        ['lines', most(rooms.lines.open), o.perAddress],
        ['places', most(rooms.worldsByAddress), o.worldsPerAddress],
      ] as const
    return [
      ...all.map(([name, used, top]) => ({ name, used, most: top, each: false })),
      ...each.map(([name, used, top]) => ({ name, used, most: top, each: true })),
    ]
  }
  /** Everything, with the history after a minute. */
  read(since = -1) {
    const { rooms, reports } = this.from,
      memory = process.memoryUsage(),
      total = totalmem(),
      room = process.constrainedMemory(),
      [first, last] = [this.recent[0], this.recent.at(-1)!],
      seconds = Math.max(1, (last.at - first.at) / 1000),
      now = this.whys(),
      then = this.hour[0],
      tell = (names: readonly string[], totals: number[], before: number[]) =>
        names.map((why, i) => ({ why, hour: totals[i] - before[i], all: totals[i] })),
      delay = this.delay()
    return {
      version: 1,
      at: Date.now(),
      release: releaseOf(import.meta.dirname),
      uptime: Math.round((performance.now() - this.started) / 1000),
      now: {
        ...this.people(),
        connections: rooms.lines.all.size,
        parties: rooms.parties.size,
        inParties: rooms.parties.people,
        in: (last.in - first.in) / seconds,
        out: (last.out - first.out) / seconds,
      },
      /** Seconds until the day's traffic counts from nothing again. */
      dayLeft: Math.max(0, Math.round(86_400 - (performance.now() - rooms.day.dayFrom) / 1000)),
      limits: this.limits(memory.rss, room > 0 && room < total ? room : 0),
      refused: tell(REFUSED, now.refused, then.refused),
      ended: tell(ENDED, now.ended, then.ended),
      reports: reports && { kept: reports.held, most: MOST_REPORTS },
      process: {
        memory: memory.rss,
        heap: memory.heapUsed,
        // Until a minute has gone by there is only the running one.
        busy: this.hour.length > 1 ? this.last.busy : performance.eventLoopUtilization(this.used).utilization,
        delay: { usual: Math.max(delay.usual, this.last.usual), worst: Math.max(delay.worst, this.last.worst) },
      },
      machine: { load: loadavg(), cores: availableParallelism(), free: freemem(), total },
      history: { kept: this.history.kept, ...this.history.since(since) },
    }
  }
  async stop() {
    this.close()
    this.loop.disable()
    await this.history.save()
  }
}
