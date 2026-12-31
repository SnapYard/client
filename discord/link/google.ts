import { type KeyObject, verify, X509Certificate } from 'node:crypto'
import { Unwell, Wrong } from './faults.ts'
import { isAccount, isName } from './store.ts'

/** Where Google keeps the keys that Firebase signs with, as its page on verifying ID tokens says. */
const KEYS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
/** Milliseconds: the least between two looks at the keys, and the longest that one may take. */
const AGAIN = 60_000,
  SLOWEST = 8000
/** Seconds that Google's clock may be ahead of ours. */
const AHEAD = 30

/** The Firebase project that keeps the game's accounts. Neither is secret: every visitor's page has them. */
export interface Project {
  projectId: string
  databaseURL: string
}
const part = (text: string) => {
  try {
    const v = JSON.parse(Buffer.from(text, 'base64url').toString()) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Finds out which Snapyard account somebody is signed in to, from the token that Firebase gave their page. */
export class Accounts {
  private readonly project: Project
  private readonly url: string
  private readonly now: () => number
  private keys = new Map<string, KeyObject>()
  /** Until when Google says that they are good, and when we last looked. */
  private until = 0
  private lookedAt = -Infinity
  private looking: Promise<void> | null = null
  constructor(project: Project, now: () => number = Date.now, url = KEYS) {
    this.project = project
    this.now = now
    this.url = url
  }

  /** The id of the account. Throws `Wrong` for a token that is not a good one of our own project. */
  async whose(token: string) {
    const [head, body, signature, ...more] = token.split('.'),
      { alg, kid } = part(head ?? ''),
      no = () => new Wrong('signin')
    if (!signature || more.length || alg !== 'RS256' || typeof kid !== 'string') throw no()
    const key = await this.key(kid)
    if (!key || !verify('sha256', Buffer.from(`${head}.${body}`), key, Buffer.from(signature, 'base64url'))) throw no()
    const c = part(body),
      now = this.now() / 1000,
      past = (t: unknown) => typeof t === 'number' && t <= now + AHEAD
    if (
      c.aud !== this.project.projectId ||
      c.iss !== `https://securetoken.google.com/${this.project.projectId}` ||
      typeof c.exp !== 'number' ||
      c.exp <= now ||
      !past(c.iat) ||
      !past(c.auth_time) ||
      !isAccount(c.sub)
    )
      throw no()
    return c.sub
  }
  private async key(kid: string) {
    const old = this.now() >= this.until
    if (!old && this.keys.has(kid)) return this.keys.get(kid)
    // Anybody can make up the name of a key, so an unknown one is only worth a look now and then.
    if (this.looking || this.now() - this.lookedAt >= AGAIN) await (this.looking ??= this.look())
    else if (old) throw new Unwell('google')
    return this.keys.get(kid)
  }
  private async look() {
    this.lookedAt = this.now()
    try {
      const r = await fetch(this.url, { signal: AbortSignal.timeout(SLOWEST) })
      if (!r.ok) throw new Error(String(r.status))
      const all = (await r.json()) as Record<string, string>,
        seconds = (name: string, from: RegExp) => Number(from.exec(r.headers.get(name) ?? '')?.[1] ?? 0),
        left = seconds('cache-control', /max-age=(\d+)/) - seconds('age', /^(\d+)$/)
      this.keys = new Map(Object.entries(all).map(([kid, pem]) => [kid, new X509Certificate(pem).publicKey]))
      this.until = this.now() + Math.max(left * 1000, AGAIN)
    } catch {
      throw new Unwell('google')
    } finally {
      this.looking = null
    }
  }

  /** What the account is called, or nothing if it has no name. It is read as they themselves, so that nobody can say a name that is not theirs. */
  async nameOf(account: string, token: string) {
    const at = new URL(this.project.databaseURL)
    at.pathname = `/people/${account}/name.json`
    at.searchParams.set('auth', token)
    let name: unknown
    try {
      const r = await fetch(at, { signal: AbortSignal.timeout(SLOWEST) })
      if (!r.ok) throw new Error(String(r.status))
      name = await r.json()
    } catch {
      throw new Unwell('google')
    }
    return isName(name) ? name : ''
  }
}
