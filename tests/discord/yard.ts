// A pretend server with the ladder of tiers in it, and a steward that looks after it.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TestContext } from 'node:test'
import { manage } from '../../discord/manage.ts'
import { type Rules, RULES_FILE, readRules } from '../../discord/points/rules.ts'
import type { ToolSettings } from '../../discord/settings.ts'
import { run, type Steward } from '../../discord/steward.ts'
import { until } from '../relays.ts'
import {
  ADMIN,
  ADMIN_APP,
  type Answer,
  APP,
  HOME,
  ME,
  PLAYER,
  type Pretend,
  pretend,
  type Request,
  TOKEN,
} from './pretend.ts'

export const VOICE = '210000000000000001',
  OTHER = '220000000000000009',
  NOON = Date.UTC(2027, 0, 10, 12),
  MINUTE = 60_000,
  DAY = 86_400_000,
  LADDER = ['Apprentice', 'Builder', 'Engineer', 'Architect', 'Yardmaster'],
  person = (n: number) => `4000000000000000${String(n).padStart(2, '0')}`

export interface Set {
  /** Changes the pretend server before the steward looks at it. */
  server?(p: Pretend): void
  /** Changes the rules that are shipped. */
  rules?(r: Rules): void
  /** The play bot's file of connected accounts, as its lines. */
  links?: [string, string, string, number][]
  keys?: Partial<ToolSettings>
}
/** What the pretend Discord does not answer by itself: one member, and the apps of the server. */
function more(p: Pretend) {
  return (q: Request): Answer | undefined => {
    const [path] = q.path.split('?'),
      one = new RegExp(`^/guilds/${HOME}/members/(\\d+)$`).exec(path)
    if (q.method === 'GET' && path === `/guilds/${HOME}/integrations`)
      return {
        status: 200,
        body: [{ id: '1', application: { id: APP, name: 'Snapyard', bot: { id: PLAYER, bot: true } } }],
      }
    if (q.method !== 'GET' || !one || one[1] === ME) return undefined
    const m = p.members.find(x => (x.user as { id: string }).id === one[1])
    return m ? { status: 200, body: m } : { status: 404, body: { message: 'Unknown Member', code: 10007 } }
  }
}

export async function yard(t: TestContext, set: Set = {}) {
  const p = await pretend(t),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'points.json'),
    rulesFile = set.rules ? join(dir, 'rules.json') : '',
    links = set.links ? join(dir, 'links.json') : '',
    notes: string[] = [],
    over: string[] = [],
    clock = { now: NOON },
    extra = more(p),
    stewards: Steward[] = []
  t.after(async () => {
    for (const s of stewards) await s.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  if (set.rules) {
    const r = readRules(RULES_FILE)
    set.rules(r)
    writeFileSync(rulesFile, JSON.stringify(r))
  }
  if (set.links) writeFileSync(links, JSON.stringify({ links: set.links }))
  p.app = ADMIN_APP
  for (const [i, name] of LADDER.entries())
    p.roles.push({ id: p.id(), name, position: i + 2, permissions: '0', managed: false })
  p.roles.push({ id: p.id(), name: 'Maker', position: 1, permissions: '0', managed: false })
  p.roles.push({ id: p.id(), name: 'Keeper', position: 10, permissions: '8', managed: true, tags: { bot_id: ME } })
  p.mine = [p.roles.at(-1)!.id]
  for (const [name, type] of [
    ['show-your-builds', 0],
    ['talk', 0],
    ['Yard 1', 2],
    ['Yard 2', 2],
  ] as const)
    p.make({ name, type })
  p.channels[2].id = VOICE
  for (let n = 1; n <= 8; n++)
    p.members.push({ user: { id: person(n), username: `name${n}`, global_name: `Name ${n}` }, nick: null, roles: [] })
  p.servers = [{ id: HOME, voice_states: [], members: [] }]
  p.before = extra
  set.server?.(p)

  const keys: ToolSettings = {
      token: which => (which === 'play' ? TOKEN : ADMIN),
      has: () => true,
      apps: { play: APP, admin: ADMIN_APP },
      home: HOME,
      points: { file, rules: rulesFile },
      ...set.keys,
    },
    channel = (name: string) => p.channels.find(c => c.name === name)!.id,
    role = (name: string) => p.roles.find(r => r.name === name)!.id,
    holds = (n: number) => (p.members.find(m => (m.user as { id: string }).id === person(n))?.roles ?? []) as string[]
  /** Starts a steward on the same file, and waits until it has heard of its server. */
  const start = async (k: ToolSettings = keys) => {
    const s = await run(
      { keys: k, file, rules: rulesFile, links },
      {
        api: p.api,
        pace: { first: 20, most: 200, session: 30, hello: 1000 },
        note: n => notes.push(n),
        over: why => over.push(why),
        now: () => clock.now,
        every: { minute: 0, desk: 20 },
      },
    )
    stewards.push(s)
    await until(() => over.length || s.voices.size === 1, 'it to hear of its server')
    return s
  }
  const s = await start()
  let made = 0
  /** Everything that Discord has said so far has been heard. */
  const heard = async (of: Steward = s) => {
    const n = of.count.elsewhere
    p.tell('TYPING_START', { guild_id: OTHER })
    await until(() => of.count.elsewhere > n, 'it to have heard')
  }
  /** Somebody posts where builds are shown. Gives the message's number. */
  const post = (who: number, change: object = {}) => {
    const id = p.id()
    p.tell('MESSAGE_CREATE', {
      id,
      guild_id: HOME,
      channel_id: channel('show-your-builds'),
      type: 0,
      content: '',
      attachments: [],
      author: { id: person(who), username: `name${who}` },
      member: { roles: holds(who) },
      mentions: [],
      ...change,
    })
    return id
  }
  const react = (who: number, message: string, change: object = {}) =>
    p.tell('MESSAGE_REACTION_ADD', {
      guild_id: HOME,
      channel_id: channel('show-your-builds'),
      message_id: message,
      user_id: person(who),
      member: { user: { id: person(who) }, roles: holds(who) },
      emoji: { id: null, name: '👍' },
      ...change,
    })
  /** The play bot says that a game began. `starter` is whoever Discord says used the command, if it says. */
  const game = (starter: number | null, called: number[], change: object = {}) =>
    p.tell('MESSAGE_CREATE', {
      id: p.id(),
      guild_id: HOME,
      channel_id: VOICE,
      type: starter ? 20 : 0,
      content: '',
      author: { id: PLAYER, bot: true },
      mentions: called.map(n => ({ id: person(n), member: { roles: holds(n) } })),
      ...(starter && {
        application_id: APP,
        interaction_metadata: {
          id: p.id(),
          type: 2,
          user: { id: person(starter) },
          authorizing_integration_owners: {},
        },
      }),
      ...change,
    })
  const voice = (who: number, to: string | null = VOICE, bot = false) =>
    p.tell('VOICE_STATE_UPDATE', {
      guild_id: HOME,
      channel_id: to,
      user_id: person(who),
      member: { user: { id: person(who), bot }, roles: holds(who) },
    })
  /** Somebody uses one of the steward's commands. Gives what they are answered, once they have been. */
  const use = async (who: number, name: string, change: object = {}) => {
    const token = `word${++made}`
    p.tell('INTERACTION_CREATE', {
      id: p.id(),
      token,
      application_id: ADMIN_APP,
      type: 2,
      guild_id: HOME,
      member: { user: { id: person(who) }, roles: holds(who) },
      data: { name },
      ...change,
    })
    const mine = () => p.requests.filter(q => q.path.includes(token))
    await until(() => mine().some(q => q.body.type === 4 || q.method === 'PATCH'), 'an answer')
    return mine()
  }
  /** Runs the tool, and gives what it printed. */
  const tool = async (argv: string[], k: ToolSettings = keys) => {
    const lines: string[] = []
    try {
      await manage(argv, k, l => lines.push(l), p.api)
    } catch (e) {
      lines.push(`FAILED ${(e as Error).message}`)
    }
    return lines.join('\n')
  }
  const total = (n: number, of: Steward = s) => of.book.of(person(n))?.total ?? 0,
    /** What was asked of Discord about roles: who, which role, and whether it was given. */
    roles = () =>
      p.requests
        .filter(q => /\/roles\/\d+$/.test(q.path) && q.method !== 'GET')
        .map(q => {
          const [, who, id] = /members\/(\d+)\/roles\/(\d+)$/.exec(q.path)!
          return `${q.method === 'PUT' ? '+' : '-'}${p.roles.find(r => r.id === id)?.name ?? id} ${who.slice(-2)}`
        }),
    said = (name = 'talk') => (p.messages.get(channel(name)) ?? []).map(m => m.content)
  return {
    p,
    s,
    dir,
    file,
    links,
    notes,
    over,
    clock,
    keys,
    extra,
    start,
    heard,
    post,
    react,
    game,
    voice,
    use,
    tool,
    total,
    roles,
    said,
    channel,
    role,
    holds,
  }
}
