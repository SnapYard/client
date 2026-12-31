import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import type { WebSocketServer } from 'ws'
import { dayWord } from './day.ts'
import { frameOf, isApp, keyOf, playerOf } from './discord.ts'
import { MAX_CALLERS } from './options.ts'
import type { Rooms } from './rooms.ts'
import type { Refusal } from './refusals.ts'
import { same } from './seats.ts'

/** Requests a minute from one address that are refused or ask for nothing we have, before it gets no answer at all. */
const OTHERS = 300

/** Who may ask, and how often. Counts for each address start again every minute, and those of reports every hour and every day. */
export class Door {
  readonly rooms: Rooms
  readonly calls = new Map<string, number>()
  readonly looks = new Map<string, number>()
  readonly told = new Map<string, number>()
  readonly toldToday = new Map<string, number>()
  /** And whatever else each address asked for that was refused, or that there is nothing of. */
  readonly others = new Map<string, number>()
  stopping = false
  /** The page that Discord shows the game on, if that may connect, and the key that says who is on it. */
  private readonly frame: string
  private readonly key: ReturnType<typeof keyOf>
  /** Whom each request was found to be from: a signature takes a while to check, and that is asked several times. */
  private readonly from = new WeakMap<IncomingMessage, string>()
  constructor(rooms: Rooms) {
    this.rooms = rooms
    const { discordApp: app, discordKey: key } = rooms.o
    this.frame = isApp(app) ? frameOf(app) : ''
    this.key = this.frame ? keyOf(key) : null
  }
  /** Whom to count a caller as. Inside Discord everybody has Discord's address, so there it is who Discord says they are. */
  addressOf(q: IncomingMessage) {
    const known = this.from.get(q) ?? this.find(q)
    this.from.set(q, known)
    return known
  }
  private find(q: IncomingMessage) {
    const { o } = this.rooms
    return (
      playerOf(q.headers, o.discordApp, this.key) ||
      (o.secret &&
        String(q.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          ?.trim()) ||
      q.socket.remoteAddress ||
      '?'
    )
  }
  /** Whether this comes from elsewhere than our own pages. */
  stranger(q: IncomingMessage) {
    const { o } = this.rooms
    return (
      (o.secret && !same(o.secret, q.headers['x-snapyard-origin'])) ||
      (o.origins.length && !o.origins.includes(String(q.headers.origin)) && q.headers.origin !== (this.frame || null))
    )
  }
  /** Why nobody new can come in at the moment, if so. */
  shut(asked: Map<string, number>, address: string): Refusal | 'stopping' | null {
    if (this.stopping) return 'stopping'
    if (!asked.has(address) && asked.size >= MAX_CALLERS) return 'callers'
    return this.rooms.day.capped() ? 'day' : null
  }
  /** The most addresses that any of these remembers. */
  get callers() {
    return Math.max(this.calls.size, this.looks.size, this.told.size, this.toldToday.size, this.others.size)
  }
  /**
   * Counts a request that is refused, or that asks for nothing we have. Saying no costs a little too, so it counts toward the day, and
   * an address that keeps at it gets no answer any more: false then, and whoever asked is hung up on.
   */
  other(q: IncomingMessage) {
    const address = this.addressOf(q),
      n = (this.others.get(address) ?? 0) + 1
    if (n > OTHERS || (n === 1 && this.others.size >= MAX_CALLERS)) return false
    this.others.set(address, n)
    this.rooms.day.send(300)
    return true
  }
  /** A minute is over, and perhaps an hour or a day: the counts for it begin again. */
  forget(hour: boolean, day: boolean) {
    this.calls.clear()
    this.looks.clear()
    this.others.clear()
    if (hour) this.told.clear()
    if (day) this.toldToday.clear()
  }
  /** Counts somebody who is turned away. A relay that is closing down turns everybody away, which says nothing. */
  refuse(why: Refusal | 'stopping') {
    if (why !== 'stopping') this.rooms.counts.refuse(why)
  }
  /** Whether one of our own pages may ask this, with no more than `most` from one address. Gives what every answer to it says, or answers no by itself. */
  allow(q: IncomingMessage, r: ServerResponse, asked: Map<string, number>, most: number) {
    const { o } = this.rooms
    const from = q.headers.origin,
      address = this.addressOf(q),
      n = (asked.get(address) ?? 0) + 1,
      no = (code: number, why: Refusal | 'stopping') => {
        this.refuse(why)
        if (this.other(q)) r.writeHead(code).end()
        else q.socket.destroy()
      }
    if (this.stranger(q)) return no(403, 'origin')
    const head = {
        'access-control-allow-origin': o.origins.length ? from : '*',
        vary: 'Origin, Accept-Encoding',
        'cache-control': 'no-store',
      },
      shut = this.shut(asked, address)
    if (shut === 'day') return this.full(q, r, head, 'day')
    if (shut) return no(503, shut)
    if (n > most) {
      this.refuse(asked === this.looks ? 'looks' : 'reports')
      if (this.other(q)) r.writeHead(429, head).end()
      else q.socket.destroy()
      return
    }
    asked.set(address, n)
    return head
  }
  /** Says that the day's traffic is used up, or nearly, or this address's share of it, so that the page can say when it begins again: see day.ts. */
  full(q: IncomingMessage, r: ServerResponse, head: Record<string, string | undefined>, why: Refusal) {
    this.refuse(why)
    const word = dayWord(this.rooms.day, undefined, why === 'busy')
    if (this.other(q)) r.writeHead(503, { ...head, 'content-type': 'text/plain' }).end(word)
    else q.socket.destroy()
  }
}

/** Takes a call for a WebSocket, or says why not. `most` is how many lines there may be in all. */
export function callsFor(door: Door, wss: WebSocketServer, most: number) {
  const { rooms } = door,
    { o } = rooms
  return (q: IncomingMessage, socket: Duplex, head: Buffer) => {
    const no = (code: string, why: Refusal | 'stopping') => {
      door.refuse(why)
      if (!door.other(q)) return void socket.destroy()
      socket.once('finish', () => socket.destroy())
      socket.end(`HTTP/1.1 ${code}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    }
    const address = door.addressOf(q),
      called = (door.calls.get(address) ?? 0) + 1
    socket.on('error', () => {})
    if (door.stranger(q)) return no('403 Forbidden', 'origin')
    const shut = door.shut(door.calls, address)
    // A page cannot read why it got no line. So when the day is used up it gets one, and that is closed with the reason.
    if (shut && shut !== 'day') return no('503 Service Unavailable', shut)
    if (rooms.lines.all.size >= most) return no('503 Service Unavailable', 'connections')
    if (called > o.calls) return no('429 Too Many Requests', 'calls')
    if ((rooms.lines.open.get(address) ?? 0) >= o.perAddress) return no('429 Too Many Requests', 'lines')
    door.calls.set(address, called)
    wss.handleUpgrade(q, socket, head, s => {
      rooms.greet(s, address)
      if (shut) rooms.halt()
    })
  }
}
