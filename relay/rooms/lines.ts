import type { Socket } from 'node:net'
import { performance } from 'node:perf_hooks'
import type { WebSocket } from 'ws'
import { type Counts, CUT, type Ending } from '../counts.ts'
import type { Day } from '../day.ts'
import { capPayload, firstWords, heldFor, PIECE, rawSocket, unfinished } from '../frames.ts'
import type { Guard } from '../guard.ts'
import { BEHIND, LONGEST, type Options, SLOWEST } from '../options.ts'
import { codeOf, type Told } from '../refusals.ts'
import type { Seat } from '../seats.ts'

const SEND = { binary: false } as const
/** What one line may send of pings and pongs in a second: a ping counts two, since it is answered. We ask for one pong in ten seconds. */
const PINGS = 5

/** Somebody's line to the relay, whether or not they have a seat yet. */
interface Line {
  socket: WebSocket
  address: string
  under: Socket | null
  /** Something has come from there since the last ping. */
  alive: boolean
  /** When it must have said its first words, and when it must have closed. 0 for never. */
  helloBy: number
  closeBy: number
  /** Bytes that were counted, out and in. */
  counted: number
  heard: number
  pings: number
  /** Frames passed on that the network has not taken yet, and what is done when it takes one. */
  frames: number
  readonly taken: () => void
  seat: Seat | null
  /** Messages that came whole, how many there were at the last look, and since when one has been on its way. */
  whole: number
  seen: number
  since: number
}

/** Everybody's lines: what is said on them, the bytes that go over them, and who is cut off for being silent, slow or too heavy. */
export class Lines {
  readonly all = new Map<WebSocket, Line>()
  /** How many there are from each address. */
  readonly open = new Map<string, number>()
  /** Bytes of memory that whatever waits took at the last look. */
  held = 0
  private readonly o: Options
  private readonly day: Day
  private readonly counts: Counts
  private readonly guard: Guard
  /** Closes everything, because the day's traffic is used up. */
  private readonly halt: () => void
  /** Why we cut somebody off, until their line has closed. */
  private readonly cuts = new WeakMap<WebSocket, string>()
  constructor(o: Options, day: Day, counts: Counts, guard: Guard, halt: () => void) {
    this.o = o
    this.day = day
    this.counts = counts
    this.guard = guard
    this.halt = halt
  }

  /** Somebody has called. `hear` gets their first words, or null for what makes no sense, unless they were turned away before. */
  add(socket: WebSocket, address: string, hear: (said: Record<string, unknown> | null) => void) {
    capPayload(socket, LONGEST.hello)
    const l: Line = {
      socket,
      address,
      under: rawSocket(socket),
      alive: true,
      helloBy: performance.now() + 8000,
      closeBy: 0,
      counted: 0,
      heard: 0,
      pings: 0,
      frames: 0,
      taken: () => l.frames--,
      seat: null,
      whole: 0,
      seen: 0,
      since: performance.now(),
    }
    // Whoever is counted here is listened to first, so that no fault can leave them counted once they have gone.
    this.guard.on(socket, 'close', () => {
      this.all.delete(socket)
      const n = (this.open.get(address) ?? 1) - 1
      if (n) this.open.set(address, n)
      else this.open.delete(address)
      this.tally(l)
      if (this.day.capped()) this.halt()
    })
    this.all.set(socket, l)
    this.open.set(address, (this.open.get(address) ?? 0) + 1)
    this.guard.on(socket, 'pong', () => {
      l.alive = true
      if (++l.pings > PINGS) this.cut(socket, 'pings')
    })
    this.guard.on(socket, 'ping', d => {
      l.alive = true
      // The answer is ours to send, so it counts as theirs: otherwise it would be traffic that nobody answers for.
      this.day.charge(address, d.length + 2)
      if ((l.pings += 2) > PINGS || this.day.greedy(address) || this.day.capped()) {
        this.cut(socket, 'pings')
        return
      }
      if (socket.readyState === 1) socket.pong(d)
    })
    this.guard.on(socket, 'error', () => {
      if (!l.helloBy) return
      l.helloBy = 0
      this.counts.refuse('nonsense')
    })
    this.guard.once(socket, 'message', (b, isBinary) => {
      l.helloBy = 0
      if (socket.readyState !== 1) return // turned away already
      hear(isBinary || b.length > LONGEST.hello ? null : firstWords(b))
    })
  }
  /** Turns away somebody who has only just called. */
  refuse(socket: WebSocket, why: Told) {
    const code = codeOf(why)
    this.counts.refuse(why)
    socket.close(code, this.day.word(code, this.all.get(socket)?.address))
  }
  /** Turns away everybody who has not said anything yet. */
  refuseSilent() {
    for (const l of [...this.all.values()])
      if (l.helloBy) {
        l.helloBy = 0
        this.refuse(l.socket, 'day')
      }
  }
  cut(socket: WebSocket, why: Ending) {
    if (!this.cuts.has(socket)) this.counts.end(why)
    this.cuts.set(socket, CUT[why] ?? why)
    socket.terminate()
  }
  /** How the log puts it when we cut somebody off, or nothing if we did not. */
  cutFor(socket: WebSocket) {
    return this.cuts.get(socket)
  }

  // ---- what is said to those who have a seat
  /** Whether this many bytes more can go to them. Whoever is too far behind for it is cut off. */
  private ready(s: Seat, len: number, drop: boolean) {
    const { socket, under } = s
    if (!socket || !under || socket.readyState !== 1 || under.destroyed) return false
    if (this.day.capped()) {
      this.halt()
      return false
    }
    const now = performance.now(),
      n = under.writableLength
    if (n < BEHIND.some) s.level = now
    if (now - s.level > BEHIND.long) {
      this.cut(socket, 'slow')
      return false
    }
    if (drop && n > BEHIND.drop) return false
    if (n + len > BEHIND.most || this.framesFor(this.all.get(socket)) > BEHIND.frames) {
      this.cut(socket, 'behind')
      return false
    }
    // A whole world takes a while on a slow line. Cutting that off would only start it again, for ever.
    if (len > BEHIND.some) {
      s.level = Math.max(s.level, now + len / SLOWEST)
      socket.send(`:${Math.ceil(len / SLOWEST)}`, SEND)
    }
    return true
  }
  private framesFor(l: Line | undefined) {
    return l?.under?.writableLength ? l.frames : 0
  }
  /** Says something of the relay's own. */
  say(s: Seat, text: string) {
    if (this.ready(s, Buffer.byteLength(text), false)) s.socket!.send(text, SEND)
  }
  /** Passes on what somebody else said, as a whole frame. One to `drop` is left out when they are behind. */
  pass(s: Seat, frame: Buffer, drop: boolean) {
    if (!this.ready(s, frame.length, drop)) return
    const l = this.all.get(s.socket!)
    if (l) l.frames++
    s.under!.write(frame, l?.taken)
  }
  /** The word that says how many milliseconds a line may be silent before it counts as dead: two words missed, and some more. */
  get still() {
    return `.${this.o.still * 2 + 2000}`
  }

  // ---- once a second
  /** Counts the bytes that went over a line since the last time. */
  tally(l: Line) {
    const n = l.under?.bytesWritten ?? l.counted
    if (n > l.counted) {
      this.day.send(n - l.counted)
      l.counted = n
    }
    const heard = l.under?.bytesRead ?? l.heard
    // The answer to a ping waits behind a long message on its way up, so whatever arrives says as much.
    if (heard > l.heard) l.alive = true
    this.counts.in += heard - l.heard
    l.heard = heard
  }
  /** Looks at every line: bytes, first words that never came, and now and then a ping. */
  beat(now: number, ping: boolean, still: boolean) {
    this.guard.run('the look at what waits', () => this.squeeze())
    for (const l of this.all.values())
      this.guard.line(l.socket, 'the look at a line', () => this.check(l, now, ping, still))
  }
  /** Keeps what waits in memory within bounds, whoever it is for: those who hold the most go first. */
  private squeeze() {
    const held = [...this.all.values()].map(l => ({
      l,
      n:
        (l.under?.writableLength ?? 0) + (l.under?.readableLength ?? 0) + PIECE * this.framesFor(l) + heldFor(l.socket),
    }))
    let all = held.reduce((s, h) => s + h.n, 0)
    this.held = all
    if (all <= this.o.waiting) return
    for (const { l, n } of held.sort((a, b) => b.n - a.n)) {
      if (all <= this.o.waiting) return
      all -= n
      this.cut(l.socket, 'waiting')
    }
  }
  /** Whether somebody has not read what waits for them, or not finished what they began to say, in the time that a slow line takes. */
  private stuck(l: Line, now: number) {
    if (l.seat && (l.under?.writableLength ?? 0) > BEHIND.some && now - l.seat.level > BEHIND.long) return true
    const part = unfinished(l.socket)
    if (!part || l.whole !== l.seen) {
      l.seen = l.whole
      l.since = now
    }
    return now - l.since > BEHIND.long + part / SLOWEST
  }
  private check(l: Line, now: number, ping: boolean, still: boolean) {
    this.tally(l)
    l.pings = 0
    if (l.socket.readyState === 2) {
      if (!l.closeBy) l.closeBy = now + 3000
      else if (now >= l.closeBy) l.socket.terminate()
      return
    }
    if (l.helloBy && now >= l.helloBy) {
      l.helloBy = 0
      this.refuse(l.socket, 'silent')
      return
    }
    if (this.stuck(l, now)) {
      this.cut(l.socket, 'slow')
      return
    }
    // Behind a long download a ping would wait its turn, and look like silence.
    if ((l.under?.writableLength ?? 0) > BEHIND.some) {
      l.alive = true
      return
    }
    if (still && !l.helloBy && l.socket.readyState === 1) l.socket.send(this.still, SEND)
    if (ping && l.socket.readyState === 1) {
      if (!l.alive) {
        this.cut(l.socket, 'quiet')
        return
      }
      l.alive = false
      l.socket.ping()
    }
  }
}
