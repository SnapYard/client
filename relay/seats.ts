import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { Socket } from 'node:net'
import { performance } from 'node:perf_hooks'
import type { WebSocket } from 'ws'
import { PACE } from './options.ts'
import { slow } from './slow.ts'

/** Somebody's place in a world, which stays theirs for a while when their line drops. */
export interface Seat {
  address: string
  /** What a visitor's browser calls itself, or nothing. It is only for keeping out whoever was sent away. */
  who: string
  key: string
  socket: WebSocket | null
  under: Socket | null
  timer?: NodeJS.Timeout
  bytes: number
  frames: number
  /** Bytes over a longer time: see slow.ts. */
  long: number
  at: number
  level: number
  /** How often it was come back to lately, as a count that runs down, and when that was last worked out. */
  returns: number
  returnedAt: number
  /** They came, or came back, and have not been sent the world yet. */
  fresh: boolean
}
export const seat = (now: number, address: string, who = ''): Seat => ({
  address,
  who,
  key: randomBytes(18).toString('base64url'),
  socket: null,
  under: null,
  bytes: 0,
  frames: 0,
  long: 0,
  at: now,
  level: now,
  returns: 0,
  returnedAt: now,
  fresh: false,
})
/** Whether this much more is a fair share for whoever sits there. Whoever keeps close to the limit is slowed down. */
export function fair(s: Seat, pace: typeof PACE.host, bytes: number) {
  const now = performance.now(),
    dt = Math.max(0, (now - s.at) / 1000)
  s.at = now
  slow(s, pace, bytes, dt)
  s.bytes = Math.max(0, s.bytes - dt * pace.bytes) + bytes
  s.frames = Math.max(0, s.frames - dt * pace.frames) + 1
  return s.bytes <= pace.burst && s.frames <= pace.frames * 3
}
/** Times a minute that a seat may be come back to. Each makes the host send its whole world again. */
export const RETURNS = 10
/** Notes that somebody comes back to their seat, and says whether that is still seldom enough. */
export function returned(s: Seat, now: number) {
  s.returns = Math.max(0, s.returns - ((now - s.returnedAt) / 60_000) * RETURNS) + 1
  s.returnedAt = now
  return s.returns <= RETURNS
}
/**
 * Beside that, how often a seat may be come back to for longer, and how often all seats that one address took, in whatever worlds: so many
 * times at once, and so many a minute from then on. Three seats of a world make 12 worlds a minute that its host has to send again.
 * An address can be a school or a mobile network, so its number is twice what 24 players need who each drop once a minute. What it is
 * sent uses up its own share of the day: see share.ts.
 * Whoever is over it is told to wait, and the page calls again by itself: a turn for a seat comes within 15 seconds, and it tries for 28.
 */
export const COMEBACKS = { seat: { some: 12, minute: 4 }, address: { some: 96, minute: 48 } }
/** Counts those. */
export class Comebacks {
  private readonly counts = new Map<string, { n: number; at: number; minute: number }>()
  private left(name: string, now: number) {
    const c = this.counts.get(name)
    return c ? Math.max(0, c.n - ((now - c.at) / 60_000) * c.minute) : 0
  }
  /** Whether somebody may come back to this seat now. It counts only if they may, so that asking again does not put it off. */
  may(s: Seat, now: number) {
    const both = [
      { name: s.key, ...COMEBACKS.seat },
      { name: `@${s.address}`, ...COMEBACKS.address },
    ].map(c => ({ ...c, n: this.left(c.name, now) + 1 }))
    if (both.some(c => c.n > c.some)) return false
    for (const { name, n, minute } of both) this.counts.set(name, { n, at: now, minute })
    return true
  }
  /** Forgets those whose count has run down. */
  forgive(now: number) {
    for (const name of this.counts.keys()) if (!this.left(name, now)) this.counts.delete(name)
  }
}
export const same = (a: string, b: unknown) => {
  if (typeof b !== 'string') return false
  const x = Buffer.from(a),
    y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** What those who have gone had used of their pace, by address, so that calling again gives nobody a fresh start. */
export class Debts {
  private readonly owed = new Map<string, { bytes: number; at: number }>()
  /** What an address still owes, as a host or as a guest. */
  owes(kind: 'host' | 'guest', address: string) {
    const o = this.owed.get(`${kind} ${address}`)
    return o ? Math.max(0, o.bytes - ((performance.now() - o.at) / 1000) * PACE[kind].bytes) : 0
  }
  /** Notes what somebody who goes had used. */
  note(kind: 'host' | 'guest', s: Seat) {
    const now = performance.now(),
      left = Math.max(0, s.bytes - ((now - s.at) / 1000) * PACE[kind].bytes)
    if (left) this.owed.set(`${kind} ${s.address}`, { bytes: this.owes(kind, s.address) + left, at: now })
  }
  /** Forgets those who owe nothing any more. */
  forgive() {
    for (const [k, o] of this.owed)
      if (performance.now() - o.at > (o.bytes / PACE.guest.bytes) * 1000) this.owed.delete(k)
  }
}

/**
 * Whether a caller was sent away. A browser says what it is called, and can say anything, so the address of whoever was sent
 * away is kept out too, whatever it calls itself. All but the owner's own address: the rest of their house is there.
 */
export const keptOut = (barred: ReadonlySet<string>, who: string, address: string, home: string) =>
  (!!who && barred.has(who)) || ((!who || address !== home) && barred.has(`@${address}`))

/**
 * Times that one address may take a place in a world and never arrive, and the milliseconds that each of them counts for. `places` is how
 * many new places it may take there in that time at all: whoever leaves just before the host gives up on them is never called late.
 */
export const LATE = { most: 3, ms: 600_000, places: 10 }
const lately = (late: ReadonlyMap<string, number[]>, address: string, now: number) =>
  (late.get(address) ?? []).filter(t => now - t < LATE.ms)
/** Notes that somebody from there took a place and never arrived. */
export const strike = (late: Map<string, number[]>, address: string, now: number) =>
  late.set(address, [...lately(late, address, now), now])
/** Whether that address has done so too often lately: three empty places keep a world full, and off the list. */
export const struck = (late: ReadonlyMap<string, number[]>, address: string, now: number, most = LATE.most) =>
  lately(late, address, now).length >= most
