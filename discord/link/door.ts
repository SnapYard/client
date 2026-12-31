import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { exchange, holder } from './exchange.ts'
import { type Fault, Unwell, Wrong } from './faults.ts'
import type { Accounts } from './google.ts'
import { Limit } from './limits.ts'
import type { Links } from './store.ts'

/** The one path of the relay's host name that comes here. */
const PATH = '/discord/'
/** Bytes that a request may have. */
const LONGEST = 4000
const MINUTES = 60_000
/**
 * How long somebody who has shown who they are may take to send the few words of a request, in milliseconds. A request that is begun
 * and never finished holds one of the door's places, and there are only so many.
 */
export const PATIENCE = { body: 3000 }
const STATUS: Record<Fault, number> = {
  signin: 401,
  name: 409,
  code: 400,
  busy: 429,
  full: 503,
  google: 502,
  discord: 502,
  broken: 500,
}

export interface Around {
  app: string
  /** Where the game is. Only its pages may ask, and Discord sends people back there. */
  site: string
  links: Links
  accounts: Pick<Accounts, 'whose' | 'nameOf'>
  /** What somebody is called on Discord now. It is asked each time and not kept. */
  called(discord: string): Promise<string>
  api?: string
  now(): number
}
type Asked = Record<string, unknown>

/** Answers the game's pages. Whoever asks shows the token of their Snapyard account, and can only ever change what belongs to that one. */
export class Door {
  private readonly around: Around
  private readonly origin: string
  // It looks for requests that have taken too long every two seconds: left alone it looks twice a minute.
  private readonly server = createServer({ connectionsCheckingInterval: 2000 }, (q, r) => void this.answer(q, r))
  private readonly limits: Record<'address' | 'account' | 'connectAddress' | 'connectAccount', Limit>
  readonly count = { asked: 0, connected: 0, disconnected: 0, refused: 0 }
  constructor(around: Around) {
    this.around = around
    this.origin = new URL(around.site).origin
    const limit = (most: number, minutes: number) => new Limit(most, minutes * MINUTES, () => around.now())
    this.limits = {
      // A school may have one address.
      address: limit(150, 5),
      account: limit(40, 5),
      connectAddress: limit(20, 10),
      connectAccount: limit(5, 10),
    }
    this.server.headersTimeout = 10_000
    this.server.requestTimeout = 15_000
    this.server.maxConnections = 200
  }
  /** Only programs on this computer can reach it: the web server in front passes on what is meant for it. */
  async open(port: number) {
    await new Promise<void>((done, no) => {
      this.server.once('error', no)
      this.server.listen(port, '127.0.0.1', done)
    })
    return (this.server.address() as AddressInfo).port
  }
  close() {
    this.server.close()
    this.server.closeAllConnections()
  }

  private async answer(q: IncomingMessage, r: ServerResponse) {
    const say = (status: number, what?: object) => {
      if (r.destroyed || r.headersSent) return
      r.writeHead(status, {
        'cache-control': 'no-store',
        'access-control-allow-origin': this.origin,
        vary: 'origin',
        ...(what && { 'content-type': 'application/json' }),
        // What is left of a request that is too long is not read.
        ...(q.complete ? {} : { connection: 'close' }),
      }).end(what && JSON.stringify(what))
    }
    try {
      if (q.method === 'GET' && q.url === PATH) return say(200, { ok: true })
      const what = q.url?.startsWith(PATH) ? q.url.slice(PATH.length) : ''
      if (!['me', 'connect', 'disconnect'].includes(what)) return say(404)
      if (q.headers.origin !== this.origin) return say(403)
      if (q.method === 'OPTIONS') {
        r.setHeader('access-control-allow-headers', 'authorization, content-type')
        r.setHeader('access-control-max-age', '7200')
        return say(204)
      }
      if (q.method !== 'POST') return say(405)
      this.count.asked++
      // The web server puts the caller's address last, whatever they say about it themselves.
      const address = String(q.headers['x-forwarded-for'] ?? '')
        .split(',')
        .at(-1)!
        .trim()
      this.allow('address', address)
      if (what === 'connect') this.allow('connectAddress', address)
      // Who they are comes first: nothing of a request is waited for from somebody who has not shown it.
      const token = /^Bearer (\S+)$/.exec(q.headers.authorization ?? '')?.[1] ?? '',
        account = await this.around.accounts.whose(token)
      this.allow('account', account)
      if (what === 'connect') this.allow('connectAccount', account)
      const body = await read(q)
      const said =
        what === 'connect'
          ? await this.connect(account, token, body)
          : what === 'disconnect'
            ? await this.disconnect(account)
            : await this.me(account, token, body)
      say(200, said)
    } catch (e) {
      this.count.refused++
      const why = e instanceof Wrong || e instanceof Unwell ? e.why : 'broken'
      say(STATUS[why], { why })
    }
  }
  private allow(which: keyof Door['limits'], who: string) {
    if (this.limits[which].take(who)) throw new Wrong('busy')
  }
  /** Whether they are connected, and takes note of their name if it is another now. */
  private async me(account: string, token: string, { who }: Asked) {
    const { app, links, accounts, called } = this.around
    if (links.ofAccount(account)) {
      const name = await accounts.nameOf(account, token),
        // They may have disconnected while we asked.
        l = links.ofAccount(account)
      if (l && !name) await links.drop(l)
      else if (l && l.name !== name) await links.rename(l, name)
    }
    const l = links.ofAccount(account)
    return { app, connected: !!l, ...(l && who === true ? { called: await called(l.discord) } : {}) }
  }
  private async connect(account: string, token: string, { code, verifier }: Asked) {
    const { app, site, links, accounts, called, api, now } = this.around
    if (typeof code !== 'string' || !/^[\w.-]{1,200}$/.test(code)) throw new Wrong('code')
    if (typeof verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(verifier)) throw new Wrong('code')
    const name = await accounts.nameOf(account, token)
    if (!name) throw new Wrong('name')
    // The token that speaks for them on Discord is used this once and kept nowhere.
    const theirs = await exchange(code, { app, redirect: `${site}/connect.html`, verifier, api }),
      discord = await holder(theirs, app, api)
    if (!(await links.join({ discord, account, name, at: Math.floor(now() / 1000) }))) throw new Unwell('full')
    this.count.connected++
    return { app, connected: true, called: await called(discord) }
  }
  private async disconnect(account: string) {
    const l = this.around.links.ofAccount(account)
    if (l) {
      await this.around.links.drop(l)
      this.count.disconnected++
    }
    return { app: this.around.app, connected: false }
  }
}
async function read(q: IncomingMessage): Promise<Asked> {
  let text = ''
  // Closes the line, which frees its place. There is nobody to answer who would still be listening.
  const slow = setTimeout(() => q.destroy(new Error('slow')), PATIENCE.body)
  try {
    for await (const some of q) {
      text += String(some)
      if (text.length > LONGEST) throw new Wrong('code')
    }
  } finally {
    clearTimeout(slow)
  }
  try {
    const v = JSON.parse(text || '{}') as unknown
    return v && typeof v === 'object' ? (v as Asked) : {}
  } catch {
    throw new Wrong('code')
  }
}
