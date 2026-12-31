import type { Rest } from './rest.ts'

/** Closing codes after which calling again cannot help, and why. */
const HOPELESS: Record<number, string> = {
  4004: 'Discord does not accept the token',
  4010: 'Discord wants the bot split up differently',
  4011: 'the bot is in too many servers for one connection',
  4012: 'this version of the gateway is no longer there',
  4013: 'Discord does not know what we ask to hear of',
  4014: 'the bot may not hear what it asks for: see the Bot page of the application',
}
/** Closing codes after which a session cannot be picked up again. */
const OVER = new Set([4003, 4007, 4009])

/** Milliseconds. */
export interface Pace {
  /** The first wait before calling again. Each one after that is twice as long, up to `most`. */
  first: number
  most: number
  /** Between one new session and the next, whatever happens: a bot has a thousand a day. */
  session: number
  /** For the first word on a new line. */
  hello: number
}
export const PACE: Pace = { first: 1000, most: 60_000, session: 5000, hello: 20_000 }

interface Session {
  id: string
  url: string
}
interface Frame {
  op: number
  d?: unknown
  s?: number | null
  t?: string | null
}
export interface Ears {
  /** Something happened. Whatever this throws is counted, and does no harm. */
  hear(type: string, data: Record<string, unknown>): void
  /** What happens to the line, in words and numbers for the log. */
  note(text: string): void
  /** Calling again cannot help. */
  over(why: string): void
}

/** One line to Discord's gateway, which picks itself up when it drops. It is for any bot: `intents` says what that one asks to hear of. */
export class Gateway {
  private readonly rest: Rest
  private readonly token: string
  private readonly intents: number
  private readonly ears: Ears
  private readonly pace: Pace
  private socket: WebSocket | null = null
  private session: Session | null = null
  private url = ''
  private seq: number | null = null
  private beat: ReturnType<typeof setTimeout> | undefined
  private again: ReturnType<typeof setTimeout> | undefined
  /** Whether our last heartbeat has been answered. */
  private answered = true
  /** Calls since the line last worked. */
  private tries = 0
  private startedAt = -Infinity
  private stopped = false
  readonly count = { sessions: 0, resumed: 0, dropped: 0, faults: 0 }

  constructor(rest: Rest, token: string, intents: number, ears: Ears, pace: Pace = PACE) {
    this.rest = rest
    this.token = token
    this.intents = intents
    this.ears = ears
    this.pace = pace
  }
  start() {
    void this.dial()
  }
  /** Whether the line is open at this moment, so that what Discord says is being heard. */
  get up() {
    return this.socket?.readyState === 1
  }
  /** Says goodbye, so that the bot is shown as offline at once. */
  stop() {
    this.stopped = true
    this.hangUp(1000)
  }
  private hangUp(code: number) {
    clearTimeout(this.beat)
    clearTimeout(this.again)
    const s = this.socket
    this.socket = null
    // A line that is dead may never say that it has closed, so nobody waits for it.
    if (s && s.readyState < 2) s.close(code)
  }
  /** Calls again after a while. The session goes on if there still is one: any code but 1000 and 1001 leaves it open. */
  private drop(why: string) {
    if (this.stopped) return
    this.hangUp(4900)
    this.count.dropped++
    // An address that does not answer three times is not worth more: a new session begins at the usual one.
    if (this.session && this.tries >= 3) this.session = null
    const wait = Math.min(this.pace.most, this.pace.first * 2 ** this.tries++) * (0.5 + Math.random() / 2)
    this.ears.note(`Line dropped (${why}). Calling again in ${(wait / 1000).toFixed(1)} s`)
    this.again = setTimeout(() => void this.dial(), wait)
  }
  private async dial() {
    if (!this.session) {
      try {
        await this.look()
      } catch (e) {
        const status = (e as { status?: number }).status
        if (status === 401) this.fail(HOPELESS[4004])
        else this.drop(e instanceof Error ? e.message : 'no address')
        return
      }
    }
    if (this.stopped) return
    const at = new URL(this.session?.url ?? this.url)
    at.searchParams.set('v', '10')
    at.searchParams.set('encoding', 'json')
    const s = (this.socket = new WebSocket(at))
    this.answered = true
    this.beat = setTimeout(() => {
      if (s === this.socket) this.drop('no hello')
    }, this.pace.hello)
    s.onmessage = e => {
      if (s !== this.socket) return
      let f: Frame
      try {
        f = JSON.parse(String(e.data)) as Frame
      } catch {
        this.count.faults++
        return
      }
      if (f && typeof f === 'object') this.frame(f)
    }
    s.onclose = e => {
      if (s !== this.socket) return
      if (HOPELESS[e.code]) {
        this.fail(HOPELESS[e.code])
        return
      }
      if (OVER.has(e.code)) this.session = null
      this.drop(`closed with ${e.code}`)
    }
  }
  /** Stops for good. */
  fail(why: string) {
    this.stop()
    this.ears.over(why)
  }
  /** Where to call for a new session, and whether we may have one yet. */
  private async look() {
    const g = await this.rest.get<{ url: string; session_start_limit?: { remaining: number; reset_after: number } }>(
        '/gateway/bot',
      ),
      limit = g.session_start_limit,
      wait = Math.max(
        this.startedAt + this.pace.session - performance.now(),
        limit?.remaining === 0 ? limit.reset_after : 0,
      )
    this.url = g.url
    if (wait > 0) await new Promise(done => setTimeout(done, wait))
  }
  private send(op: number, d: unknown) {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify({ op, d }))
  }
  private frame(f: Frame) {
    if (typeof f.s === 'number') this.seq = f.s
    if (f.op === 0) this.told(String(f.t), (f.d ?? {}) as Record<string, unknown>)
    else if (f.op === 1) this.send(1, this.seq)
    else if (f.op === 7) this.drop('asked to')
    else if (f.op === 9) {
      if (f.d !== true) this.session = null
      this.drop('session refused')
    } else if (f.op === 10) this.greet(Number((f.d as { heartbeat_interval?: unknown })?.heartbeat_interval) || 41_250)
    else if (f.op === 11) this.answered = true
  }
  private greet(every: number) {
    const s = this.socket
    clearTimeout(this.beat)
    const tick = () => {
      if (s !== this.socket) return
      if (!this.answered) {
        this.drop('no answer')
        return
      }
      this.answered = false
      this.send(1, this.seq)
      this.beat = setTimeout(tick, every)
    }
    this.beat = setTimeout(tick, every * Math.random())
    if (this.session) {
      this.send(6, { token: this.token, session_id: this.session.id, seq: this.seq })
      return
    }
    this.seq = null
    this.startedAt = performance.now()
    this.send(2, {
      token: this.token,
      intents: this.intents,
      properties: { os: process.platform, browser: 'snapyard', device: 'snapyard' },
    })
  }
  private told(type: string, d: Record<string, unknown>) {
    if (type === 'READY') {
      this.session = { id: String(d.session_id), url: String(d.resume_gateway_url ?? this.url) }
      this.tries = 0
      this.count.sessions++
    } else if (type === 'RESUMED') {
      this.tries = 0
      this.count.resumed++
    }
    try {
      this.ears.hear(type, d)
    } catch {
      this.count.faults++
    }
    if (this.stopped) return
    if (type === 'READY') this.ears.note('Connected to Discord')
    else if (type === 'RESUMED') this.ears.note('Connected again, with nothing missed')
  }
}
