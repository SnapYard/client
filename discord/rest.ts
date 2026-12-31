import { setTimeout as sleep } from 'node:timers/promises'

export const API = 'https://discord.com/api/v10'
/** Tries at one request, when Discord says to wait. */
const TRIES = 6
/** Seconds that anything may take to answer. */
const SLOWEST = 15

/** Discord would not do something, in its own words. */
export class Refused extends Error {
  readonly status: number
  /** Discord's own number for what is wrong, or 0. */
  readonly code: number
  constructor(what: string, status: number, code: number, words: string) {
    super(`${what} was refused (${status}${code ? `, ${code}` : ''}): ${words}`)
    this.status = status
    this.code = code
  }
}
/** Discord wants a longer wait than whoever asked has time for. */
export class TooBusy extends Error {}

interface Bucket {
  left: number
  /** When it is full again, by `performance.now()`. */
  at: number
}
export interface Ask {
  /** Milliseconds that whoever asks can wait for a turn. */
  patience?: number
  /** An answer to somebody's command, which carries a token of its own instead of the bot's. */
  open?: boolean
}

/** What an address is called where somebody might read it: the tokens in it are secret. */
export const plainPath = (path: string) => path.replace(/^(\/(?:interactions|webhooks)\/\d+)\/[^/?]+/, '$1/…')

/** Everything Discord says is wrong with a form, as one line. */
function faults(errors: unknown, at = ''): string[] {
  if (!errors || typeof errors !== 'object') return []
  const own = (errors as { _errors?: { message?: string }[] })._errors
  return [
    ...(Array.isArray(own) ? own.map(e => `${at || 'It'}: ${e.message}`) : []),
    ...Object.entries(errors).flatMap(([k, v]) => (k === '_errors' ? [] : faults(v, at ? `${at}.${k}` : k))),
  ]
}

/**
 * What kind of request this is, for knowing which limit it falls under, and the channel or server that it is about: limits are kept
 * apart by that and by nothing else in its address.
 */
export function kindOf(method: string, place: string) {
  const major = /^\/(?:channels|guilds|webhooks|interactions)\/[^/]+/.exec(place)?.[0] ?? '',
    rest = place.slice(major.length),
    // After the id of a webhook or an interaction comes its token, and every command that is answered has one of its own:
    // left in, each would be a kind by itself, kept for as long as the bot runs.
    plain = /^\/(?:webhooks|interactions)\//.test(major) ? rest.replace(/^\/[^/]+/, '/token') : rest
  return { major, kind: `${method} ${plain.replace(/\d{15,}/g, 'id')} ${major.split('/')[1] ?? ''}` }
}

/** Calls Discord's API, waiting its turn as the answers say. */
export class Rest {
  private readonly token: string
  private readonly api: string
  /** Why, for the audit log of a server that is changed. */
  private readonly reason: string
  /** Which limit each kind of request falls under, once an answer has said so. */
  private readonly named = new Map<string, string>()
  private readonly buckets = new Map<string, Bucket>()
  /** Until when nothing at all may be asked. */
  private closedUntil = 0
  /** Requests, refusals and waits so far. */
  readonly count = { asked: 0, refused: 0, waited: 0 }
  constructor(token: string, api = API, reason = '') {
    this.token = token
    this.api = api
    this.reason = reason
  }
  /** Takes the token out of anything that is going to be read. */
  hide(text: string) {
    return text.replaceAll(this.token, '…')
  }
  get<T>(path: string, how?: Ask) {
    return this.ask<T>('GET', path, undefined, how)
  }
  async ask<T = unknown>(method: string, path: string, body?: unknown, how: Ask = {}): Promise<T> {
    const [place] = path.split('?'),
      { major, kind } = kindOf(method, place),
      what = `${method} ${plainPath(place)}`,
      end = performance.now() + (how.patience ?? Infinity),
      pause = async (ms: number) => {
        if (performance.now() + ms > end) throw new TooBusy(`${what} would have to wait ${Math.ceil(ms / 1000)} s`)
        this.count.waited++
        await sleep(ms)
      }
    for (let tries = 1; ; tries++) {
      for (;;) {
        const b = this.buckets.get(`${this.named.get(kind) ?? kind} ${major}`),
          now = performance.now(),
          until = Math.max(this.closedUntil, b && b.left <= 0 ? b.at : 0)
        if (until <= now) {
          if (b && b.at > now) b.left--
          break
        }
        await pause(until - now)
      }
      this.count.asked++
      const r = await fetch(this.api + path, {
          method,
          headers: {
            'user-agent': 'DiscordBot (https://snapyard.org, 1)',
            ...(how.open ? {} : { authorization: `Bot ${this.token}` }),
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
            ...(this.reason && method !== 'GET' ? { 'x-audit-log-reason': encodeURIComponent(this.reason) } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(SLOWEST * 1000),
        }),
        text = await r.text()
      this.learn(kind, major, r.headers)
      let said: { message?: string; code?: number; errors?: unknown; retry_after?: number; global?: boolean } | null
      try {
        said = text ? JSON.parse(text) : null
      } catch {
        said = null
      }
      if (r.ok) return said as T
      if (r.status === 429 && tries < TRIES) {
        const ms = Math.max(0, Number(said?.retry_after ?? r.headers.get('retry-after')) || 1) * 1000 + 50
        if (said?.global || r.headers.has('x-ratelimit-global')) this.closedUntil = performance.now() + ms
        await pause(ms)
        continue
      }
      // What only reads or sets something may be asked again. Making something twice would make two.
      if (r.status >= 500 && method !== 'POST' && tries < 3) {
        await pause(500 * tries)
        continue
      }
      this.count.refused++
      const words = [said?.message || r.statusText || 'no reason given', ...faults(said?.errors)].join('. ')
      throw new Refused(what, r.status, said?.code ?? 0, this.hide(words))
    }
  }
  private learn(kind: string, major: string, h: Headers) {
    const name = h.get('x-ratelimit-bucket'),
      left = h.get('x-ratelimit-remaining'),
      after = Number(h.get('x-ratelimit-reset-after'))
    if (!name || left === null || !Number.isFinite(after)) return
    this.named.set(kind, name)
    if (this.buckets.size > 500) for (const [k, b] of this.buckets) if (b.at < performance.now()) this.buckets.delete(k)
    const key = `${name} ${major}`,
      was = this.buckets.get(key),
      now = performance.now()
    // Answers can overtake each other. The lowest count of one spell is the true one.
    this.buckets.set(key, {
      left: was && was.at > now ? Math.min(was.left, Number(left)) : Number(left),
      at: now + after * 1000,
    })
  }
}
