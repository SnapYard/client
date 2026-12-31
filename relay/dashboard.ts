import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { joined } from './dashboard/joined.ts'
import type { Guard } from './guard.ts'
import { NAMES } from './refusals.ts'
import { same } from './seats.ts'
import { isHere, Watchers } from './watchers.ts'

const HEAD = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
}
const hash = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
/** Puts the page together from its HTML, its style and its script, and says what a browser may do with it: run these very lines and no others. */
export async function makePage() {
  const at = (name: string) => new URL(`dashboard/${name}`, import.meta.url),
    [html, style, plain] = await Promise.all([
      readFile(at('page.html'), 'utf8'),
      readFile(at('page.css'), 'utf8'),
      joined(at('page.mjs')),
    ]),
    // The numbers only say which reason: what it is called is part of the page.
    script = plain.replace('/*refused*/', () => JSON.stringify(NAMES).slice(1, -1))
  return {
    body: Buffer.from(html.replace(/\s*\/\*style\*\/\s*/, () => style).replace(/\s*\/\*script\*\/\s*/, () => script)),
    policy: [
      "default-src 'none'",
      `style-src ${hash(style)}`,
      `script-src ${hash(script)}`,
      "connect-src 'self'",
      'img-src data:',
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  }
}

/** Whatever has the numbers. A router has to ask its cells for them first: see router.ts. */
export interface Numbers {
  read(since: number): unknown
}
/** Shows the relay's numbers to those on the list, and to nobody else that there is anything to see. */
export class Dashboard {
  private readonly status: Numbers
  private readonly watchers: Watchers
  private readonly secret: string
  private readonly addressOf: (q: IncomingMessage) => string
  private readonly guard: Guard
  private page = { body: Buffer.alloc(0), policy: '' }
  constructor(status: Numbers, file: string, secret: string, addressOf: (q: IncomingMessage) => string, guard: Guard) {
    this.status = status
    this.watchers = new Watchers(file)
    this.secret = secret
    this.addressOf = addressOf
    this.guard = guard
  }
  async open() {
    this.page = await makePage()
    await this.watchers.open()
  }
  close() {
    this.watchers.close()
  }
  private allowed(q: IncomingMessage) {
    // Without the secret the call did not come through the proxy, and what it says about its address is only a claim.
    if (this.secret && !same(this.secret, q.headers['x-snapyard-origin'])) return false
    const address = this.addressOf(q)
    if (this.watchers.has(address)) return true
    // Another proxy on this computer, or a page elsewhere whose name was pointed here, also calls from this computer.
    return (
      !this.secret &&
      isHere(address) &&
      !q.headers['x-forwarded-for'] &&
      !q.headers.forwarded &&
      /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(q.headers.host ?? '')
    )
  }
  /** Answers if it is for us and from a watcher. Otherwise it does nothing, and says so. */
  answer(q: IncomingMessage, r: ServerResponse) {
    const asked = q.method === 'GET' && q.url?.match(/^\/status(\.json(?:\?since=(\d{1,12}))?)?$/)
    if (!asked || !this.allowed(q)) return false
    const [, json, since] = asked
    const send = (numbers: unknown) => {
      const body = json ? Buffer.from(JSON.stringify(numbers)) : this.page.body
      r.writeHead(200, {
        ...HEAD,
        'content-type': json ? 'application/json' : 'text/html; charset=utf-8',
        'content-length': body.length,
        ...(json ? {} : { 'content-security-policy': this.page.policy }),
      }).end(body)
    }
    const numbers = json ? this.status.read(since ? Number(since) : -1) : null
    if (numbers instanceof Promise) this.guard.answer(r, () => numbers.then(send, () => r.writeHead(503, HEAD).end()))
    else send(numbers)
    return true
  }
}
