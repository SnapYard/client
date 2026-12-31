// Sets up and manages a Discord server from the command line. See README.md here.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { commands, keptOf, type Held } from './commands.ts'
import { readGames } from './islands.ts'
import { readLayout } from './manage/layout.ts'
import { type Channel, Live, type Message, type Role } from './manage/live.ts'
import { bits, namesIn } from './manage/permissions.ts'
import { type Plan, plan } from './manage/plan.ts'
import { points } from './manage/points.ts'
import { videos } from './manage/videos.ts'
import { Rest } from './rest.ts'
import { APPS, FILES, isId, type ToolSettings, toolSettings } from './settings.ts'
import { BOTS, speakAs, whose } from './speak.ts'

const HELP = `Usage: node discord/manage.ts <command> [--server <id>]
  whoami                                  which bot each token is for, and the servers it is in
  plan [--layout file] [--delete what]    what would change, in words. Changes nothing
  apply [--layout file] [--delete what]   makes those changes. --delete can be given more than once:
                                          channel:<name>, voice:<name>, category:<name>, role:<name>, message:<channel>/<id>
  plan --only-layout                      the same, and deletes every channel, category and role that the layout does not have
  apply --only-layout --really <name>     does that. <name> is the server's name, in quotes. What is deleted cannot be brought back
  commands [--here | --away]              registers the commands everywhere, in this server only, or takes them out of it again
  say <channel> <text file> [message id]  posts a message as the bot, or changes one of its own
  members                                 everybody in the server, with their roles
  roles [give|take <role> <member id>]    the roles, or gives or takes one
  videos make <new file>                  makes the address that new videos are posted through, and keeps it in that file only
  videos remove                           takes it away again
  points [member id]                      the members with the most points, or everything about one
  points give|take <member id> <n> <why>  gives or takes points by hand. The tier's role follows
  points forget <member id>               takes everything about somebody out of the file, and their tier’s role from them
  points sync [--dry]                     makes every tier and role fit its total. --dry only says what it would do
  points rules                            what earns points, as members read it
  api <METHOD> <path> [json file]         anything else that Discord’s API can do
There are two bots. DISCORD_ADMIN_TOKEN_FILE names the file with the token of the one that looks after your server, which does all of this
but commands. Those belong to the bot that people play with: DISCORD_TOKEN_FILE. DISCORD_ADMIN_APP and DISCORD_PLAY_APP are the numbers of
their applications. The server is DISCORD_HOME. Points are in SNAPYARD_POINTS.`
/** Rounds of changes before giving up on a server that will not stay as it was set. */
const ROUNDS = 3
const REASON = 'Snapyard server layout'
/** What /play needs in a server. */
const NEEDED = bits(['VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS', 'CONNECT'])

interface Member {
  user: { id: string; username: string; global_name?: string | null; bot?: boolean }
  nick?: string | null
  roles: string[]
}
/** Takes out what nobody needs to see, however deep it is. */
export function discreet(v: unknown): unknown {
  if (typeof v === 'string') return v.replace(/(\/webhooks\/\d+)\/[\w-]+/g, '$1/(hidden)')
  if (Array.isArray(v)) return v.map(discreet)
  if (!v || typeof v !== 'object') return v
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      /^(email|phone|token|secret|client_secret)$/.test(k) && x ? '(hidden)' : discreet(x),
    ]),
  )
}

/** Whose work each command is, and whether it is about one server. */
const NEEDS = {
  plan: { bot: 'admin', server: true },
  apply: { bot: 'admin', server: true },
  say: { bot: 'admin', server: true },
  members: { bot: 'admin', server: true },
  roles: { bot: 'admin', server: true },
  videos: { bot: 'admin', server: true },
  api: { bot: 'admin', server: false },
  commands: { bot: 'play', server: false },
} as const

/** One command line. What it prints has no token in it, and nothing that could steer the terminal: names come from strangers. */
export async function manage(
  argv: string[],
  s: ToolSettings,
  print: (line: string) => void = console.log,
  api?: string,
) {
  const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        server: { type: 'string' },
        layout: { type: 'string', default: fileURLToPath(new URL('./layout/layout.json', import.meta.url)) },
        delete: { type: 'string', multiple: true, default: [] },
        'only-layout': { type: 'boolean', default: false },
        really: { type: 'string' },
        here: { type: 'boolean', default: false },
        away: { type: 'boolean', default: false },
        dry: { type: 'boolean', default: false },
        by: { type: 'string' },
      },
    }),
    [what = 'help', ...words] = positionals,
    plain = (line: string) => line.replace(/[^\P{Cc}\n]|[\u202a-\u202e\u2066-\u2069]/gu, ' ')
  if (what === 'whoami') {
    await whoami(s, line => print(plain(line)), api)
    return
  }
  if (what === 'points') {
    // Looking needs no bot, so this asks for one by itself when it gives or takes a role.
    await points(words, { dry: values.dry, by: values.by, server: values.server }, s, line => print(plain(line)), api)
    return
  }
  if (!Object.hasOwn(NEEDS, what)) {
    print(HELP)
    if (what !== 'help') throw new Error(`There is no command called ${what}`)
    return
  }
  const only = values['only-layout']
  if ((only || values.really !== undefined) && what !== 'plan' && what !== 'apply')
    throw new Error('--only-layout and --really are for plan and apply')
  if (values.really !== undefined && !only) throw new Error('--really goes with --only-layout')
  if (only && values.delete.length)
    throw new Error('--only-layout deletes everything that is not in the layout, so leave out --delete')
  // There is no guessing which server is meant, and no asking Discord anything before that is known.
  const { bot, server } = NEEDS[what as keyof typeof NEEDS],
    here = values.here || values.away,
    home = values.server ?? s.home
  if ((server || here) && !isId(home))
    throw new Error('Say which server: set DISCORD_HOME to its id, or add --server <id>')
  const { rest, id } = await speakAs(bot, s, api, REASON),
    out = (line: string) => print(plain(rest.hide(line))),
    look = async () => new Live(rest, home, (await rest.get<{ id: string }>('/users/@me')).id).look()

  if (what === 'plan') {
    const { layout, text } = readLayout(values.layout),
      live = await look(),
      p = await plan(layout, live, text, { remove: values.delete, exact: only ? { spare: () => false } : undefined })
    out(`${live.guild.name}: ${p.steps.length ? `${p.steps.length} changes` : 'nothing to change'}`)
    show(p, out)
    if (p.doomed.length) out(forGood(p, live))
  } else if (what === 'apply')
    await apply(values.layout, { remove: values.delete, only, really: values.really }, look, out)
  else if (what === 'commands') {
    const list = values.away ? [] : commands(readGames(), !here),
      path = `/applications/${id}${here ? `/guilds/${home}` : ''}/commands`,
      // Only the list for everywhere can hold the command that starts the game inside Discord.
      kept = here ? [] : keptOf(await rest.get<Held[]>(path))
    await rest.ask('PUT', path, [...list, ...kept])
    out(
      values.away
        ? 'This server no longer has commands of its own'
        : `Registered ${list.map(c => (c.type === 1 ? `/${c.name}` : `“${c.name}”`)).join(', ')} ${here ? 'in this server only' : 'everywhere'}`,
    )
    for (const c of kept) out(`Left “${String(c.name)}” as it was: it starts the game inside Discord`)
  } else if (what === 'say') await say(words, await look(), out)
  else if (what === 'members') await members(await look(), out)
  else if (what === 'roles') await roles(words, await look(), out)
  else if (what === 'videos') await videos(words, id, await look(), out)
  else await anything(words, rest, out)
}

async function anything([method = '', path = '', file]: string[], rest: Rest, out: (line: string) => void) {
  if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(method)) throw new Error('api takes GET, POST, PUT, PATCH or DELETE first')
  if (!/^\/[^\s#]*$/.test(path) || /(^|\/)\.\.?(\/|$)/.test(path))
    throw new Error('api takes a path such as /guilds/123/channels')
  const body: unknown = file ? JSON.parse(readFileSync(file, 'utf8')) : undefined
  out(JSON.stringify(discreet(await rest.ask(method, path, body)), null, 2))
}
function show(p: Plan, out: (line: string) => void) {
  for (const s of p.steps) out(`  - ${s.say}`)
  for (const n of p.notes) out(`  (${n})`)
}
/** How many of a thing, in words. */
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
function forGood({ doomed }: Plan, live: Live) {
  const n = (kind: string) => doomed.filter(d => d.kind === kind).length
  return `THIS CANNOT BE UNDONE: ${many(n('channel'), 'channel')} with every message in them, ${many(n('category'), 'category', 'categories')} and ${many(n('role'), 'role')} would be deleted for good. To do it: apply --only-layout --really "${live.guild.name}"`
}
/** Says of each token that there is which bot it belongs to, and what that may do in the servers it is in. */
async function whoami(s: ToolSettings, tell: (line: string) => void, api?: string) {
  const ours = (['play', 'admin'] as const).filter(w => s.has(w))
  if (!ours.length)
    throw new Error(`Set ${FILES.admin} or ${FILES.play} to the path of a file that holds a bot’s token`)
  for (const which of ours) {
    const rest = new Rest(s.token(which), api),
      out = (line: string) => tell(rest.hide(line)),
      me = await rest.get<{ id: string; username: string }>('/users/@me'),
      app = await rest.get<{ id: string; name: string }>('/applications/@me'),
      servers = await rest.get<{ id: string; name: string; permissions: string }[]>('/users/@me/guilds'),
      is = whose(app.id, s)
    // Without its number there is no telling whether the token is the right one, unless it is the other bot's.
    const untold = !is && !s.apps[which]
    out(
      `${FILES[which]}: ${me.username}${untold ? '' : `, ${is ? BOTS[is] : 'which is neither of the two bots'}`}. Its application is ${app.name} (${app.id})`,
    )
    if (untold) out(`  Set ${APPS[which]} to that number if this is ${BOTS[which]}`)
    else if (is !== which) out(`  This is the wrong file for it.${is ? ` It belongs in ${FILES[is]}` : ''}`)
    if (!servers.length) out('  It is in no server yet')
    for (const g of servers) {
      const may = BigInt(g.permissions),
        missing = is === 'play' ? namesIn(NEEDED & ~may) : []
      out(
        `  ${g.name} (${g.id}): ${may & bits(['ADMINISTRATOR']) ? 'administrator' : `may ${namesIn(may).join(', ') || 'do nothing'}${missing.length ? `. For /play it lacks ${missing.join(', ')}` : ''}`}`,
      )
    }
  }
}

interface How {
  remove: string[]
  /** Delete what is not in the layout, once `really` has repeated the server's name. */
  only: boolean
  really?: string
}
async function apply(
  file: string,
  { remove, only, really }: How,
  look: () => Promise<Live>,
  out: (line: string) => void,
) {
  const { layout, text } = readLayout(file),
    refused = new Map<string, string>()
  /** What was read out and agreed to. Whatever somebody makes meanwhile is not in it. */
  let agreed: Set<string> | null = null
  for (let round = 1; ; round++) {
    const live = await look(),
      p = await plan(layout, live, text, {
        remove: round === 1 ? remove : [],
        exact: only ? { spare: id => refused.has(id) || !(agreed?.has(id) ?? true) } : undefined,
      })
    if (only && !agreed) {
      agreed = new Set(p.doomed.map(d => d.id))
      if (agreed.size) {
        out(`Not in the layout, and to be deleted from ${live.guild.name} for good:`)
        for (const d of p.doomed) out(`  - ${d.say}`)
        for (const n of p.notes) out(`  (${n})`)
        if (really !== live.guild.name) {
          out(forGood(p, live))
          throw new Error(
            `Nothing was changed. ${really === undefined ? 'Say that you mean it, with the server’s name' : `This server is not called “${really}”`}: --really "${live.guild.name}"`,
          )
        }
      }
    }
    if (!p.steps.length) {
      out(
        `${live.guild.name} is as the layout says${refused.size ? `, but for ${refused.size} that Discord would not delete` : ''}`,
      )
      show(p, out)
      return
    }
    if (round > ROUNDS) {
      show(p, out)
      throw new Error('The server does not stay as it was set. The changes above are still to be made')
    }
    if (round > 1) out('Discord changed some of that by itself, so once more:')
    for (const [i, s] of p.steps.entries())
      try {
        const no = await s.act()
        if (s.id && typeof no === 'string') {
          refused.set(s.id, no)
          out(`  LEFT: ${s.say}. ${no}`)
        } else out(`  done: ${s.say}`)
      } catch (e) {
        const left = p.steps.length - i - 1
        out(`  NOT DONE: ${s.say}`)
        throw new Error(
          `${e instanceof Error ? e.message : 'It failed'}\nStopped there${left ? `, with ${left} more to do` : ''}. What was done stays, and apply goes on from here`,
          { cause: e },
        )
      }
  }
}

const named = (live: Live, name: string): Channel => {
  const plain = name.replace(/^#/, ''),
    c = isId(plain)
      ? live.channels.find(c => c.id === plain)
      : (live.channel(plain, false) ?? live.channel(plain, true))
  if (!c) throw new Error(`There is no channel called ${name}`)
  return c
}
async function say([channel, file, id]: string[], live: Live, out: (line: string) => void) {
  if (!channel || !file) throw new Error('say takes a channel and a text file')
  if (!existsSync(file)) throw new Error(`There is no file ${file}`)
  if (id && !isId(id)) throw new Error('A message’s id is a number of 17 to 20 digits')
  const content = readFileSync(file, 'utf8').trim(),
    c = named(live, channel)
  if (!content || content.length > 2000)
    throw new Error(`A message has 1 to 2000 characters, and this has ${content.length}`)
  const m = await live.rest.ask<Message>(id ? 'PATCH' : 'POST', `/channels/${c.id}/messages${id ? `/${id}` : ''}`, {
    content,
    allowed_mentions: { parse: [] },
  })
  out(`${id ? 'Changed' : 'Posted'} message ${m.id} in ${c.name}`)
}
async function members(live: Live, out: (line: string) => void) {
  const names = new Map(live.roles.map(r => [r.id, r.name]))
  let after = '0',
    n = 0
  for (;;) {
    const some = await live.rest.get<Member[]>(`/guilds/${live.id}/members?limit=1000&after=${after}`)
    for (const { user, nick, roles } of some)
      out(
        `${user.id}  ${user.username}${nick || user.global_name ? ` (${nick || user.global_name})` : ''}${user.bot ? ' [bot]' : ''}  ${roles.map(r => names.get(r) ?? r).join(', ')}`,
      )
    n += some.length
    if (some.length < 1000) break
    after = some.at(-1)!.user.id
  }
  out(`${n} members`)
}
async function roles([how, name, member]: string[], live: Live, out: (line: string) => void) {
  if (!how) {
    for (const r of live.roles.toSorted((a: Role, b: Role) => b.position - a.position))
      out(
        `${r.id}  ${r.name}${r.managed ? ' [made by Discord for a bot]' : ''}  ${namesIn(BigInt(r.permissions)).join(', ')}`,
      )
    return
  }
  const role = name ? live.role(name) : undefined
  if (!/^(give|take)$/.test(how) || !name || !isId(member))
    throw new Error('roles takes give or take, a role’s name and a member’s id')
  if (!role || role.id === live.id) throw new Error(`There is no role called ${name} to ${how}`)
  await live.rest.ask(how === 'give' ? 'PUT' : 'DELETE', `/guilds/${live.id}/members/${member}/roles/${role.id}`)
  out(`${how === 'give' ? 'Gave' : 'Took'} ${name} ${how === 'give' ? 'to' : 'from'} ${member}`)
}

if (import.meta.main)
  try {
    const help = !process.argv[2] || /^(help|--help|-h)$/.test(process.argv[2])
    if (help) console.log(HELP)
    else await manage(process.argv.slice(2), toolSettings())
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'It failed')
    process.exitCode = 1
  }
