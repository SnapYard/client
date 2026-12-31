// A pretend Discord on this computer: a gateway, and the part of the REST API that the bot and its tool use.
import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import { WebSocketServer, type WebSocket } from 'ws'

/** The bot that people play with, and the one that looks after a server. */
export const TOKEN = 'pretend.play.'.padEnd(60, 'x'),
  ADMIN = 'pretend.admin.'.padEnd(60, 'y')
export const ME = '100000000000000001',
  PLAYER = '100000000000000003',
  APP = '100000000000000004',
  ADMIN_APP = '100000000000000002',
  HOME = '200000000000000001'

type Json = Record<string, unknown>
export interface Channel extends Json {
  id: string
  name: string
  type: number
  position: number
  parent_id: string | null
  permission_overwrites: { id: string; type: number; allow: string; deny: string }[]
}
export interface Role extends Json {
  id: string
  name: string
  position: number
  permissions: string
}
export interface Message extends Json {
  id: string
  content: string
  author: { id: string }
}
export interface Request {
  method: string
  path: string
  body: Json
  headers: IncomingMessage['headers']
}
/** What somebody has arranged for a request to be answered with instead. */
export interface Answer {
  status: number
  body?: unknown
  headers?: Record<string, string>
}
const wrong = (status: number, code: number, message: string, errors?: Json): Answer => ({
  status,
  body: { message, code, ...(errors && { errors }) },
})

export class Pretend {
  readonly requests: Request[] = []
  readonly roles: Role[] = [{ id: HOME, name: '@everyone', position: 0, permissions: '0', managed: false }]
  readonly channels: Channel[] = []
  readonly messages = new Map<string, Message[]>()
  readonly pins = new Map<string, Set<string>>()
  readonly members: Json[] = []
  /** The bot's own roles. */
  mine: string[] = []
  readonly guild: Json = {
    id: HOME,
    name: 'Pretend',
    features: [] as string[],
    verification_level: 0,
    default_message_notifications: 0,
    explicit_content_filter: 0,
    system_channel_id: null,
    system_channel_flags: 0,
    rules_channel_id: null,
    public_updates_channel_id: null,
    description: null,
  }
  welcome: Json | null = null
  onboarding: Json = { guild_id: HOME, prompts: [], default_channel_ids: [], enabled: false, mode: 0 }
  commands: Json[] = []
  /** Looks at every request first. */
  before: (q: Request) => Answer | undefined = () => undefined
  private last = 300_000_000_000_000_000n
  api = ''
  // ---- signing in with Discord
  /** Codes that somebody's page has been given, and whose each is. `verifier` is what the page must know. */
  readonly codes = new Map<string, { user: string; challenge: string; app: string; redirect: string }>()
  /** What a token stands for. */
  readonly tokens = new Map<string, { user: string; app: string; scopes: string[] }>()
  /** What people are called. */
  readonly people = new Map<string, string>()
  // ---- the gateway
  readonly lines: WebSocket[] = []
  readonly heard: { op: number; d: Json }[] = []
  /** Whose token it takes the bot's to be. */
  app = APP
  /** Milliseconds between heartbeats, and whether they are answered. */
  every = 10_000
  answers = true
  /** What a new session is told after READY. */
  servers: Json[] = []
  /** Whether a session can be picked up again, and what was missed. */
  resumes = true
  missed: { t: string; d: Json }[] = []
  private seq = 0
  url = ''

  id() {
    return String((this.last += 4_194_304n))
  }
  /** Tells the bot of something. */
  tell(t: string, d: Json, line = this.lines.at(-1)) {
    line?.send(JSON.stringify({ op: 0, t, s: ++this.seq, d }))
  }
  raw(frame: unknown) {
    this.lines.at(-1)?.send(typeof frame === 'string' ? frame : JSON.stringify(frame))
  }
  told(op: number) {
    return this.heard.filter(h => h.op === op)
  }
  asked(method: string, path: RegExp) {
    return this.requests.filter(q => q.method === method && path.test(q.path))
  }
  /** Requests that would change something. */
  get changes() {
    return this.requests.filter(q => q.method !== 'GET')
  }
  line(s: WebSocket) {
    this.lines.push(s)
    s.send(JSON.stringify({ op: 10, d: { heartbeat_interval: this.every } }))
    s.on('message', data => {
      const f = JSON.parse(String(data)) as { op: number; d: Json }
      this.heard.push(f)
      if (f.op === 1 && this.answers) s.send('{"op":11}')
      else if (f.op === 2) {
        this.tell(
          'READY',
          {
            v: 10,
            application: { id: this.app },
            session_id: `s${this.lines.length}`,
            resume_gateway_url: `${this.url}/resume`,
            guilds: [],
          },
          s,
        )
        for (const g of this.servers) this.tell('GUILD_CREATE', g, s)
      } else if (f.op === 6) {
        if (!this.resumes) s.send('{"op":9,"d":false}')
        else {
          for (const m of this.missed.splice(0)) this.tell(m.t, m.d, s)
          this.tell('RESUMED', {}, s)
        }
      }
    })
  }

  /** The person presses Authorize on Discord's page. Gives the code that their page is sent back with. */
  agree(user: string, asked: URLSearchParams) {
    const code = `code-${this.id()}`
    this.codes.set(code, {
      user,
      challenge: asked.get('code_challenge') ?? '',
      app: asked.get('client_id') ?? '',
      redirect: asked.get('redirect_uri') ?? '',
    })
    return code
  }
  private oauth(q: Request): Answer {
    if (q.path === '/oauth2/@me') {
      const t = this.tokens.get(q.headers.authorization?.replace('Bearer ', '') ?? '')
      if (!t) return wrong(401, 0, '401: Unauthorized')
      return {
        status: 200,
        body: { application: { id: t.app }, scopes: t.scopes, user: { id: t.user, username: this.people.get(t.user) } },
      }
    }
    const f = q.body as Record<string, string>,
      c = this.codes.get(f.code)
    this.codes.delete(f.code)
    if (
      q.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded' ||
      f.grant_type !== 'authorization_code' ||
      !c ||
      c.app !== f.client_id ||
      c.redirect !== f.redirect_uri ||
      c.challenge !== createHash('sha256').update(f.code_verifier).digest('base64url')
    )
      return { status: 400, body: { error: 'invalid_grant' } }
    const token = `theirs-${this.id()}`
    this.tokens.set(token, { user: c.user, app: c.app, scopes: ['identify'] })
    return { status: 200, body: { access_token: token, token_type: 'Bearer', expires_in: 604800, scope: 'identify' } }
  }

  // ---- the REST API
  answer(q: Request): Answer {
    if (q.path.startsWith('/oauth2/')) return this.oauth(q)
    const [, a, b, c, d, e, f] = q.path.split('?')[0].split('/'),
      key = `${q.method} ${a}/${c ?? ''}`
    if (a === 'gateway')
      return { status: 200, body: { url: this.url, session_start_limit: { remaining: 900, reset_after: 0 } } }
    if (a === 'interactions') return { status: 204 }
    if (a === 'webhooks') return { status: 200, body: { id: this.id(), ...q.body } }
    const admin = q.headers.authorization === `Bot ${ADMIN}`
    if (q.path === '/users/@me')
      return {
        status: 200,
        body: {
          id: admin ? ME : PLAYER,
          username: admin ? 'snapyard-keeper' : 'snapyard',
          email: 'secret@example.org',
        },
      }
    if (q.path.startsWith('/users/@me/guilds'))
      return {
        status: 200,
        body: [{ id: HOME, name: this.guild.name, permissions: admin ? '8' : String(1 << 10), owner: false }],
      }
    if (q.path === '/applications/@me')
      return { status: 200, body: { id: admin ? ADMIN_APP : APP, name: admin ? 'Keeper' : 'Snapyard' } }
    if (a === 'users')
      return this.people.has(b)
        ? { status: 200, body: { id: b, username: this.people.get(b) } }
        : wrong(404, 10013, 'Unknown User')
    if (a === 'applications') {
      if (q.method === 'PUT') this.commands = q.body as unknown as Json[]
      return { status: 200, body: this.commands }
    }
    if (a === 'guilds' && b === HOME) return this.server(q, key, d, e, f)
    if (a === 'channels') return this.channel(q, b, c, d, e)
    return wrong(404, 0, '404: Not Found')
  }
  private server(q: Request, key: string, d?: string, e?: string, f?: string): Answer {
    const { body } = q,
      g = this.guild
    if (key === 'GET guilds/') return { status: 200, body: { ...g, roles: this.roles } }
    if (key === 'PATCH guilds/') {
      const now = { ...g, ...body } as Json,
        joins = (now.features as string[]).includes('COMMUNITY')
      if (
        joins &&
        (!now.rules_channel_id ||
          !now.public_updates_channel_id ||
          !now.verification_level ||
          now.explicit_content_filter !== 2)
      )
        return wrong(400, 50035, 'Invalid Form Body', {
          features: { _errors: [{ message: 'Community needs more than that' }] },
        })
      if (joins && !(now.features as string[]).includes('NEWS')) now.features = [...(now.features as string[]), 'NEWS']
      Object.assign(g, now)
      return { status: 200, body: g }
    }
    if (key === 'GET guilds/roles') return { status: 200, body: this.roles }
    if (key === 'POST guilds/roles') {
      const r = {
        id: this.id(),
        managed: false,
        hoist: false,
        mentionable: false,
        ...body,
        position: 1,
      } as unknown as Role
      for (const o of this.roles) if (o.position) o.position++
      this.roles.push(r)
      return { status: 200, body: r }
    }
    if (key === 'PATCH guilds/roles' || (key === 'PATCH guilds/channels' && !d)) {
      const list = key.endsWith('roles') ? (d ? null : this.roles) : this.channels
      if (list) {
        for (const p of body as unknown as { id: string; position: number }[])
          list.find(x => x.id === p.id)!.position = p.position
        return { status: key.endsWith('roles') ? 200 : 204, body: key.endsWith('roles') ? this.roles : undefined }
      }
      const r = this.roles.find(x => x.id === d)
      return r ? { status: 200, body: Object.assign(r, body) } : wrong(404, 10011, 'Unknown Role')
    }
    if (key === 'DELETE guilds/roles') {
      this.roles.splice(
        this.roles.findIndex(r => r.id === d),
        1,
      )
      return { status: 204 }
    }
    if (key === 'GET guilds/channels') return { status: 200, body: this.channels }
    if (key === 'POST guilds/channels') return this.make(body)
    if (key === 'GET guilds/welcome-screen')
      return this.welcome ? { status: 200, body: this.welcome } : wrong(404, 10069, 'Unknown Guild Welcome Screen')
    if (key === 'PATCH guilds/welcome-screen') {
      const { enabled, ...rest } = body
      this.welcome = rest
      if (enabled) (g.features as string[]).push('WELCOME_SCREEN_ENABLED')
      return { status: 200, body: this.welcome }
    }
    if (key === 'GET guilds/onboarding') return { status: 200, body: this.onboarding }
    if (key === 'PUT guilds/onboarding') {
      if (body.enabled && (body.default_channel_ids as string[]).length < 7)
        return wrong(400, 350001, 'Cannot update onboarding while below requirements')
      const prompts = (body.prompts as Json[]).map(p => ({
        ...p,
        options: (p.options as Json[]).map(({ emoji_name, ...o }) => ({
          ...o,
          emoji: { name: emoji_name ?? null, id: null },
        })),
      }))
      this.onboarding = { guild_id: HOME, ...body, prompts }
      return { status: 200, body: this.onboarding }
    }
    if (key === 'GET guilds/members' && d === ME) return { status: 200, body: { user: { id: ME }, roles: this.mine } }
    if (key === 'GET guilds/members') return { status: 200, body: q.path.includes('after=0') ? this.members : [] }
    if (/^(PUT|DELETE) guilds\/members$/.test(key) && e === 'roles') {
      const m = this.members.find(x => (x.user as Json).id === d)
      if (!m) return wrong(404, 10007, 'Unknown Member')
      m.roles = [...(m.roles as string[]).filter(r => r !== f), ...(q.method === 'PUT' ? [f] : [])]
      return { status: 204 }
    }
    return wrong(404, 0, '404: Not Found')
  }
  make(body: Json): Answer {
    if (body.type === 5 && !(this.guild.features as string[]).includes('NEWS'))
      return wrong(400, 50035, 'Invalid Form Body', { type: { _errors: [{ message: 'Not in this server' }] } })
    if (body.parent_id && !this.channels.some(c => c.id === body.parent_id && c.type === 4))
      return wrong(400, 50035, 'Invalid Form Body')
    const plain = ![2, 4].includes(Number(body.type)),
      c = {
        id: this.id(),
        type: 0,
        topic: null,
        rate_limit_per_user: 0,
        user_limit: 0,
        parent_id: null,
        position: this.channels.length,
        permission_overwrites: [],
        ...body,
        name: plain ? String(body.name).toLowerCase().replaceAll(' ', '-') : String(body.name),
      } as unknown as Channel
    if (c.type === 15)
      c.available_tags = ((body.available_tags as Json[]) ?? []).map(t => ({
        id: this.id(),
        moderated: false,
        emoji_id: null,
        emoji_name: null,
        ...t,
      }))
    this.channels.push(c)
    return { status: 201, body: c }
  }
  private channel(q: Request, id: string, what?: string, d?: string, e?: string): Answer {
    const c = this.channels.find(x => x.id === id),
      { body } = q
    if (!c) return wrong(404, 10003, 'Unknown Channel')
    if (!what) {
      if (q.method === 'DELETE') this.channels.splice(this.channels.indexOf(c), 1)
      if (q.method === 'PATCH') Object.assign(c, body)
      return { status: 200, body: c }
    }
    const all = this.messages.get(id) ?? [],
      pins = this.pins.get(id) ?? new Set<string>()
    this.messages.set(id, all)
    this.pins.set(id, pins)
    if (d === 'pins') {
      if (q.method === 'GET')
        return {
          status: 200,
          body: { has_more: false, items: all.filter(m => pins.has(m.id)).map(message => ({ message })) },
        }
      if (q.method === 'PUT') pins.add(e!)
      return { status: 204 }
    }
    if (q.method === 'GET')
      return {
        status: 200,
        body: q.path.includes('after=0') ? all.slice(0, 100).toReversed() : all.slice(-100).toReversed(),
      }
    if (q.method === 'POST') {
      const m = { type: 0, components: [], ...body, id: this.id(), author: { id: ME } } as unknown as Message
      all.push(m)
      return { status: 200, body: m }
    }
    const m = all.find(x => x.id === d)
    if (!m) return wrong(404, 10008, 'Unknown Message')
    if (q.method === 'DELETE') all.splice(all.indexOf(m), 1)
    else Object.assign(m, body)
    return { status: q.method === 'DELETE' ? 204 : 200, body: m }
  }
}

export async function pretend(t: Pick<TestContext, 'after'>) {
  const p = new Pretend(),
    http = createServer(async (q, r) => {
      let text = ''
      for await (const part of q) text += String(part)
      const asked: Request = {
          method: q.method!,
          path: q.url!,
          body: !text
            ? {}
            : q.headers['content-type']?.startsWith('application/x-www-form-urlencoded')
              ? Object.fromEntries(new URLSearchParams(text))
              : (JSON.parse(text) as Json),
          headers: q.headers,
        },
        open = /^\/(interactions|webhooks|oauth2)\//.test(asked.path)
      p.requests.push(asked)
      const a =
        !open && ![TOKEN, ADMIN].some(t => q.headers.authorization === `Bot ${t}`)
          ? wrong(401, 0, '401: Unauthorized')
          : (p.before(asked) ?? p.answer(asked))
      r.writeHead(a.status, { 'content-type': 'application/json', ...a.headers }).end(
        a.status === 204 ? undefined : JSON.stringify(a.body ?? null),
      )
    }),
    wss = new WebSocketServer({ server: http })
  wss.on('connection', s => p.line(s))
  await new Promise<void>(done => http.listen(0, '127.0.0.1', done))
  const { port } = http.address() as AddressInfo
  p.api = `http://127.0.0.1:${port}`
  p.url = `ws://127.0.0.1:${port}`
  t.after(async () => {
    for (const s of wss.clients) s.terminate()
    http.closeAllConnections()
    await new Promise(done => http.close(done))
  })
  return p
}
