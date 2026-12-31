import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { discreet, manage } from '../discord/manage.ts'
import { faults, type Layout } from '../discord/manage/layout.ts'
import { bits } from '../discord/manage/permissions.ts'
import { toolSettings, type ToolSettings } from '../discord/settings.ts'
import { ADMIN, ADMIN_APP, APP, HOME, ME, pretend, TOKEN } from './discord/pretend.ts'

const keys = (home = HOME, more: Partial<ToolSettings> = {}): ToolSettings => ({
  token: which => (which === 'play' ? TOKEN : ADMIN),
  has: () => true,
  apps: { play: APP, admin: ADMIN_APP },
  home,
  ...more,
})
const OWN = fileURLToPath(new URL('../discord/layout/', import.meta.url)),
  person = '400000000000000001'

/** A pretend server that the bot is an administrator of, and the tool to manage it with. */
async function server(t: TestContext) {
  const p = await pretend(t),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'layout.json')
  t.after(() => rmSync(dir, { recursive: true }))
  cpSync(OWN, dir, { recursive: true })
  p.roles[0].permissions = String(bits(['VIEW_CHANNEL', 'SEND_MESSAGES', 'MENTION_EVERYONE']))
  p.roles.push({ id: p.id(), name: 'SnapYard.org', position: 1, permissions: '8', managed: true, tags: { bot_id: ME } })
  p.mine = [p.roles[1].id]
  /** Runs one command and gives what it printed. */
  const run = async (...argv: string[]) => {
      const lines: string[] = []
      try {
        await manage(argv, keys(), l => lines.push(l), p.api)
      } catch (e) {
        lines.push(`FAILED ${(e as Error).message}`)
      }
      const all = lines.join('\n')
      assert.ok(!all.includes(TOKEN) && !all.includes(ADMIN), 'no token is ever printed')
      return all
    },
    layout = (...more: string[]) => ['--layout', file, ...more],
    change = (f: (l: Layout) => void) => {
      const l = JSON.parse(readFileSync(file, 'utf8')) as Layout
      f(l)
      writeFileSync(file, JSON.stringify(l))
    },
    channel = (name: string) => p.channels.find(c => c.name === name)!
  return { p, dir, run, layout, change, channel }
}
const steps = (said: string) => said.split('\n').filter(l => l.startsWith('  - '))

test('a plan for an empty server says everything and changes nothing', async t => {
  const { p, run } = await server(t),
    said = await run('plan')
  assert.equal(p.changes.length, 0)
  assert.match(said, /^Pretend: \d+ changes/)
  for (const w of [
    'Make the role Maintainer',
    'voice channel “Yard 2” in Voice. 4 people',
    'community server',
    'Post rules.md in #rules and pin it',
    '“What brings you here\\?”',
  ])
    assert.match(said, new RegExp(w))
  assert.match(said, /What everybody may do: .*take away MENTION_EVERYONE/)
})
test('the first layout can be put in place at one go, and then there is nothing left to change', async t => {
  const { p, run, channel } = await server(t),
    said = await run('apply')
  assert.match(said, /is as the layout says/, said)
  assert.ok(!said.includes('once more'), said)
  const n = p.changes.length
  assert.match(await run('plan'), /nothing to change/)
  assert.match(await run('apply'), /is as the layout says/)
  assert.equal(p.changes.length, n, 'a second time changes nothing')
  assert.ok((p.guild.features as string[]).includes('COMMUNITY'))
  assert.equal(p.guild.rules_channel_id, channel('rules').id)
  assert.deepEqual([channel('announcements').type, channel('bugs').type, channel('Yard 2').user_limit], [5, 15, 4])
  assert.equal(channel('Yard 1').parent_id, channel('Voice').id)
  const [everyone] = channel('rules').permission_overwrites
  assert.deepEqual([everyone.id, everyone.deny], [HOME, String(bits(['SEND_MESSAGES', 'CREATE_PUBLIC_THREADS']))])
  const [m] = p.messages.get(channel('welcome').id)!
  assert.ok(p.pins.get(channel('welcome').id)!.has(m.id))
  assert.ok(m.content.includes(`<#${channel('Yard 1').id}>`) && !m.content.includes('{'))
  assert.deepEqual(m.allowed_mentions, { parse: [] })
  assert.equal(p.pins.get(channel('Yard 1').id)?.size ?? 0, 0, 'nothing is pinned in a voice channel')
  const by = p.roles.toSorted((a, b) => b.position - a.position).map(r => r.name)
  assert.deepEqual(
    by.filter(n => n !== '@everyone' && n !== 'SnapYard.org'),
    [
      'Maintainer',
      'Contributor',
      'Yardmaster',
      'Architect',
      'Engineer',
      'Builder',
      'Apprentice',
      'Maker',
      'Video alerts',
    ],
    'the ladder of tiers stands in its order',
  )
  assert.ok(p.changes.every(q => q.headers['x-audit-log-reason']))
})
test('a changed layout changes only what is different, and messages in place', async t => {
  const { p, dir, run, layout, change, channel } = await server(t)
  await run('apply', ...layout())
  const { id } = p.messages.get(channel('rules').id)![0]
  change(l => {
    l.categories[1].channels[0].topic = 'Anything at all'
    l.categories[1].channels[2].name = 'builds'
    l.categories[1].channels[2].was = 'show-your-builds'
    l.onboarding = JSON.parse(JSON.stringify(l.onboarding).replaceAll('show-your-builds', 'builds'))
    l.roles!.find(r => r.name === 'Builder')!.may = ['STREAM']
  })
  writeFileSync(join(dir, 'rules.md'), 'Be kind.')
  writeFileSync(join(dir, 'welcome.md'), 'See {#builds}.')
  const said = await run('plan', ...layout())
  assert.equal(steps(said).length, 5, said)
  assert.match(said, /#talk: topic “Anything at all”/)
  assert.match(said, /#show-your-builds: call it builds/)
  assert.match(said, /Role Builder: add STREAM/)
  const n = p.channels.length
  assert.match(await run('apply', ...layout()), /is as the layout says/)
  assert.equal(p.channels.length, n)
  const now = p.messages.get(channel('rules').id)!
  assert.deepEqual([now.length, now[0].id], [1, id])
  assert.match(now[0].content, /^Be kind\./)
  assert.equal(steps(await run('plan', ...layout())).length, 0)
})
/** Makes the layout's roles by hand, the first of these names the oldest, each at the place that `at` says. */
function ladder(
  p: Awaited<ReturnType<typeof server>>['p'],
  names: string[],
  height: number,
  at: (n: number) => number,
) {
  p.roles[1].position = height
  names.forEach((name, n) => p.roles.push({ id: p.id(), name, position: at(n), permissions: '0', managed: false }))
}
const LADDER = (JSON.parse(readFileSync(join(OWN, 'layout.json'), 'utf8')) as Layout).roles!.map(r => r.name),
  ORDER = /Put the roles in this order/,
  TOO_LOW = /The roles are not in the order of the layout[^\n]*drag the bot’s role to the top[^\n]*run apply again/

test('of roles at one place the oldest is the highest, so new ones are in order as they were made', async t => {
  const { p, run } = await server(t)
  ladder(p, LADDER, 6, () => 1)
  const said = await run('plan')
  assert.doesNotMatch(said, ORDER)
  assert.doesNotMatch(said, TOO_LOW)
  p.roles.push({ id: p.id(), name: 'Older', position: 1, permissions: '0', managed: false })
  p.roles.push({ id: p.id(), name: 'Newer', position: 1, permissions: '0', managed: false })
  assert.match(await run('plan', '--only-layout'), /Delete the role Older[^]*Delete the role Newer/)
})
test('roles that would have to go as high as the bot’s own are left, with a word on what to do, and the rest is done', async t => {
  const { p, run } = await server(t)
  ladder(p, LADDER.toReversed(), 6, () => 1)
  const said = await run('plan')
  assert.doesNotMatch(said, ORDER)
  assert.match(said, TOO_LOW)
  const done = await run('apply')
  assert.match(done, /is as the layout says/)
  assert.match(done, TOO_LOW)
  assert.equal(p.asked('PATCH', /\/roles$/).length, 0)
  // As many places as there are roles is one too few, and the next is enough.
  p.roles[1].position = LADDER.length
  assert.match(await run('plan'), TOO_LOW)
  p.roles[1].position = LADDER.length + 1
  assert.match(await run('plan'), ORDER)
  // Nor can the bot move one that stands above it.
  p.roles.find(r => r.name === 'Builder')!.position = 30
  const above = await run('plan')
  assert.doesNotMatch(above, ORDER)
  assert.match(above, TOO_LOW)
})
test('roles in the wrong order are put right where the bot stands high enough', async t => {
  const { p, run } = await server(t)
  ladder(p, LADDER.toReversed(), 20, () => 1)
  const said = await run('plan')
  assert.match(said, ORDER)
  assert.doesNotMatch(said, TOO_LOW)
  assert.match(await run('apply'), /is as the layout says/)
  const [q, ...more] = p.asked('PATCH', /\/roles$/),
    sent = q.body as unknown as { id: string; position: number }[]
  assert.equal(more.length, 0)
  assert.deepEqual(
    sent.toSorted((a, b) => b.position - a.position).map(s => p.roles.find(r => r.id === s.id)!.name),
    LADDER,
  )
  assert.deepEqual(
    sent.map(s => s.position),
    LADDER.map((_, i) => i + 1),
  )
})
test('roles at places of their own in the order of the layout are left as they are', async t => {
  const { p, run } = await server(t)
  // The newest is the highest, so only the places can tell.
  ladder(p, LADDER.toReversed(), 20, n => n + 1)
  const said = await run('plan')
  assert.doesNotMatch(said, ORDER)
  assert.doesNotMatch(said, TOO_LOW)
})
test('what somebody else made is left alone, unless it is named', async t => {
  const { p, run, layout, channel } = await server(t)
  p.make({ name: 'general', type: 0 })
  p.make({ name: 'talk', type: 0, topic: 'Old' })
  p.roles.push({ id: p.id(), name: 'Friends', position: 2, permissions: '0', managed: false })
  const { id } = channel('talk')
  // It was hidden from everybody once. The layout gives it no rights, and that means none: it is not left hidden.
  p.channels[1].permission_overwrites = [
    { id: person, type: 1, allow: '0', deny: '2048' },
    { id: HOME, type: 0, allow: '0', deny: String(bits(['VIEW_CHANNEL'])) },
  ]
  p.messages.set(id, [{ id: p.id(), type: 0, content: 'Hello', author: { id: person } }])
  const said = await run('apply', ...layout())
  assert.match(said, /left alone: #general, role Friends/)
  assert.match(said, /#talk: [^\n]*forbidden to @everyone/)
  assert.equal(channel('talk').id, id, 'a channel of the same name is taken over, not made twice')
  assert.deepEqual(
    channel('talk').permission_overwrites.map(o => o.id),
    [person],
    'with what it says of a person, and nothing of what it said of everybody',
  )
  assert.equal(p.messages.get(id)!.length, 1)
  assert.equal(p.asked('DELETE', /./).length, 0)
  assert.match(await run('apply', ...layout('--delete', 'channel:talk')), /FAILED The channel talk is in the layout/)
  assert.match(
    await run('plan', ...layout('--delete', 'channel:general')),
    /Delete #general and everything in it, for good/,
  )
  assert.equal(p.asked('DELETE', /./).length, 0)
  await run('apply', ...layout('--delete', 'channel:general', '--delete', 'role:Friends'))
  assert.ok(!channel('general') && !p.roles.some(r => r.name === 'Friends'))
  assert.match(await run('apply', ...layout('--delete', 'channel:general')), /There is no channel general to delete/)
})
/** A server that people have used for a while, with the kinds of role that Discord looks after itself. */
function lived(p: Awaited<ReturnType<typeof server>>['p']) {
  const make = (c: Record<string, unknown>) => p.make(c).body as { id: string },
    rooms = make({ name: 'Text Channels', type: 4 }),
    ids = [rooms, make({ name: 'general', type: 0, parent_id: rooms.id }), make({ name: 'General', type: 2 })],
    role = (name: string, more: object) =>
      p.roles.push({ id: p.id(), name, position: 0, permissions: '0', managed: false, ...more })
  p.roles[1].position = 5
  role('Friends', { position: 2 })
  role('Boosters', { position: 3, managed: true, tags: { premium_subscriber: null } })
  role('Music', { position: 1, managed: true, tags: { bot_id: person } })
  role('Owner', { position: 9 })
  make({ name: 'talk', type: 0 })
  return ids.map(c => c.id)
}
const deleted = (p: Awaited<ReturnType<typeof server>>['p']) => p.asked('DELETE', /./).length

test('the server can be made exactly the layout, once its name has been repeated', async t => {
  const { p, run, layout, channel } = await server(t)
  lived(p)
  const plain = await run('plan', ...layout())
  assert.doesNotMatch(plain, /Delete|UNDONE/)
  assert.match(plain, /left alone: .*#general/)
  const said = await run('plan', ...layout('--only-layout'))
  for (const w of [
    'Delete the channel #general in Text Channels and everything written in it, for good',
    'Delete the voice channel “General”',
    'Delete the category “Text Channels”',
    'Delete the role Friends',
    'Stays: role Boosters, because Discord gives it to those who boost',
    'Stays: role Music, because it belongs to a bot',
    'Stays: role Owner, because it stands above',
    'they stay with what is written in them: #talk',
  ])
    assert.ok(said.includes(w), `${w}\n${said}`)
  assert.doesNotMatch(said, /Delete[^\n]*(@everyone|talk|Boosters|Music|Owner)/)
  assert.match(
    said.split('\n').at(-1)!,
    /^THIS CANNOT BE UNDONE: 2 channels with every message in them, 1 category and 1 role /,
  )

  for (const wrong of [[], ['--really', 'pretend'], ['--really', '']]) {
    const no = await run('apply', ...layout('--only-layout', ...wrong))
    assert.match(no, /to be deleted from Pretend for good:[^]*- #general[^]*FAILED Nothing was changed/)
  }
  assert.match(await run('apply', ...layout('--really', 'Pretend')), /FAILED --really goes with --only-layout/)
  assert.match(await run('apply', ...layout('--only-layout', '--delete', 'role:Friends')), /FAILED/)
  assert.equal(p.changes.length, 0)

  const { id } = channel('talk'),
    done = await run('apply', ...layout('--only-layout', '--really', 'Pretend'))
  assert.match(done, /to be deleted from Pretend for good:[^]*is as the layout says$|is as the layout says\n/)
  assert.deepEqual(
    ['general', 'General', 'Text Channels'].map(n => channel(n)),
    [undefined, undefined, undefined],
  )
  assert.equal(channel('talk').id, id)
  assert.equal(channel('Big yard').type, 2)
  assert.ok(['@everyone', 'SnapYard.org', 'Boosters', 'Music', 'Owner'].every(n => p.roles.some(r => r.name === n)))
  assert.ok(!p.roles.some(r => r.name === 'Friends'))
  const first = p.changes.findIndex(q => q.method === 'DELETE'),
    last = p.changes.findLastIndex(q => q.method === 'POST' && q.path.endsWith('/channels'))
  assert.ok(first > last, 'nothing is deleted before the layout’s own channels are there')
  assert.equal(deleted(p), 4)
  assert.doesNotMatch(await run('plan', ...layout('--only-layout')), /Delete|UNDONE/)
})
test('what somebody makes while the server is being replaced is not deleted unread', async t => {
  const { p, run, layout, channel } = await server(t)
  lived(p)
  p.before = q => {
    if (q.method === 'DELETE' && !channel('new-one')) p.make({ name: 'new-one', type: 0 })
    return undefined
  }
  const said = await run('apply', ...layout('--only-layout', '--really', 'Pretend'))
  assert.match(said, /left alone: #new-one/)
  assert.ok(channel('new-one') && !channel('general'))
})
test('a channel that Discord needs stays, and it says so', async t => {
  const { p, run, layout, channel, change } = await server(t),
    [, general] = lived(p)
  // One that Discord says no to.
  p.before = q =>
    q.method === 'DELETE' && q.path === `/channels/${general}`
      ? { status: 400, body: { message: 'Cannot delete a channel required for Community guilds', code: 50074 } }
      : undefined
  const said = await run('apply', ...layout('--only-layout', '--really', 'Pretend'))
  assert.match(said, /LEFT: Delete the channel #general[^\n]*Discord does not allow it[^\n]*required for Community/)
  assert.match(said, /is as the layout says, but for 1 that Discord would not delete/)
  assert.ok(channel('general') && !channel('General') && !channel('Text Channels'))
  assert.equal(p.asked('DELETE', new RegExp(general)).length, 1, 'it is asked for once')
  // One that is known to be needed is not tried: this layout does not say which channel has the rules.
  p.guild.rules_channel_id = general
  change(l => {
    delete l.server
    delete l.onboarding
    for (const c of l.categories)
      c.channels = c.channels.filter(x => x.kind !== 'forum' && x.kind !== 'announcement' && !x.posts)
  })
  const plan = await run('plan', ...layout('--only-layout'))
  assert.match(plan, /Stays: #general, because it is the rules channel of a community server/)
  assert.doesNotMatch(plan, /Delete the channel #general/)
  // Anything else that is refused stops it.
  p.before = q =>
    q.method === 'DELETE' ? { status: 403, body: { message: 'Missing Access', code: 50001 } } : undefined
  assert.match(await run('apply', ...layout('--only-layout', '--really', 'Pretend')), /NOT DONE: Delete[^]*50001/)
})
test('a layout without channels cannot replace a server', async t => {
  const { p, run, layout, change } = await server(t)
  lived(p)
  change(l => {
    l.categories = []
    delete l.server
    delete l.onboarding
  })
  assert.match(
    await run('apply', ...layout('--only-layout', '--really', 'Pretend')),
    /FAILED This layout has no channels/,
  )
  assert.equal(p.changes.length, 0)
})
test('two channels of one name are not guessed between', async t => {
  const { p, run } = await server(t)
  p.make({ name: 'talk', type: 0 })
  p.make({ name: 'talk', type: 0 })
  assert.match(await run('apply'), /FAILED There are 2 channels called talk/)
  assert.equal(p.changes.length, 0)
})
test('when Discord refuses, it stops there with Discord’s own words, and goes on from there later', async t => {
  const { p, run } = await server(t)
  p.before = q =>
    q.method === 'POST' && q.path.endsWith('/channels') && q.body.name === 'talk'
      ? { status: 403, body: { message: 'Missing Permissions', code: 50013 } }
      : undefined
  const said = await run('apply')
  assert.match(said, /NOT DONE: Make #talk/)
  assert.match(said, /FAILED [^]*50013[^]*Missing Permissions/)
  assert.match(said, /with \d+ more to do/)
  assert.equal(p.changes.at(-1)!.body.name, 'talk', 'nothing after it was tried')
  const roles = p.roles.length
  p.before = () => undefined
  assert.match(await run('apply'), /is as the layout says/)
  assert.equal(p.roles.length, roles)
})
test('it waits as long as Discord says, and does not go over a limit that it can see', async t => {
  const { p, run } = await server(t)
  let refused = 0
  const at: number[] = []
  p.before = q => {
    if (q.method !== 'POST' || !q.path.endsWith('/roles')) return undefined
    at.push(performance.now())
    if (!refused++)
      return { status: 429, body: { message: 'You are being rate limited.', retry_after: 0.3, global: false } }
    const a = p.answer(q)
    return {
      ...a,
      headers: {
        'x-ratelimit-bucket': 'roles',
        'x-ratelimit-limit': '1',
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset-after': '0.2',
      },
    }
  }
  assert.match(await run('apply'), /is as the layout says/)
  assert.equal(at.length, 10, 'nine roles, and one that had to be asked for twice')
  assert.ok(at[1] - at[0] >= 290, `it waited ${at[1] - at[0]} ms`)
  assert.ok(at[2] - at[1] >= 190 && at[3] - at[2] >= 190)
})
test('it will not run without being told which server', async t => {
  const p = await pretend(t),
    s = keys('')
  for (const what of ['plan', 'apply', 'members', 'roles', 'say', 'commands --here'])
    await assert.rejects(
      manage(what.split(' '), s, () => {}, p.api),
      /DISCORD_HOME/,
    )
  assert.equal(p.requests.length, 0)
})
test('the other commands', async t => {
  const { p, dir, run, channel } = await server(t)
  p.make({ name: 'talk', type: 0 })
  p.members.push({ user: { id: person, username: 'a\u001b[31mb', email: 'x@example.org' }, roles: [] })
  const both = await run('whoami')
  assert.match(both, new RegExp(`DISCORD_TOKEN_FILE: snapyard, the bot that people play with[^]*lacks SEND_MESSAGES`))
  assert.match(both, new RegExp(`snapyard-keeper, the bot that looks after your server[^]*${HOME}\\): administrator`))
  // Discord made this one when Activities were switched on. A new list has to say it again, or it is gone.
  const launch = { id: '77', type: 4, name: 'launch', description: 'Launch Snapyard', handler: 2 }
  p.commands = [{ ...launch, application_id: '1', version: '3', nsfw: false, contexts: null }]
  assert.match(await run('commands'), /Registered \/play[^]*everywhere\nLeft “launch” as it was/)
  assert.deepEqual(
    p.commands.map(c => c.name),
    ['play', 'snapyard', 'link', 'unlink', 'Add Snapyard friend', 'launch'],
  )
  assert.deepEqual(p.commands.at(-1), launch)
  assert.match(p.changes.at(-1)!.path, /^\/applications\/\d+\/commands$/)
  await run('commands', '--here')
  assert.match(p.changes.at(-1)!.path, new RegExp(`/guilds/${HOME}/commands$`))
  await run('commands', '--away')
  assert.deepEqual(p.commands, [])
  const file = join(dir, 'hello.txt')
  writeFileSync(file, 'Hello @everyone')
  const id = /message (\d+)/.exec(await run('say', '#talk', file))![1]
  writeFileSync(file, 'Hello again')
  await run('say', 'talk', file, id)
  const [m] = p.messages.get(channel('talk').id)!
  assert.deepEqual([m.content, m.allowed_mentions], ['Hello again', { parse: [] }])
  p.roles.push({ id: p.id(), name: 'Builder', position: 1, permissions: '0', managed: false })
  assert.match(await run('roles', 'give', 'Builder', person), /Gave Builder/)
  const people = await run('members')
  assert.match(people, /Builder/)
  assert.ok(!people.includes('\u001b') && !people.includes('example.org'))
  await run('roles', 'take', 'Builder', person)
  assert.deepEqual(p.members[0].roles, [])
  const me = await run('api', 'GET', '/users/@me')
  assert.ok(me.includes('(hidden)') && !me.includes('example.org'))
  assert.match(await run('api', 'GET', 'https://elsewhere.example/'), /FAILED api takes a path/)
  assert.match(await run('api', 'GET', '/a/../b'), /FAILED/)
  assert.match(await run('dance'), /Usage[^]*FAILED There is no command called dance/)
})
test('what is private is hidden however deep it is', () => {
  assert.deepEqual(discreet([{ user: { email: 'x', phone: null, name: 'y' } }]), [
    { user: { email: '(hidden)', phone: null, name: 'y' } },
  ])
})
test('a layout with slips in it is refused, with all of them', () => {
  const l = {
      server: { community: true, rules: 'nowhere' },
      roles: [
        { name: 'A', may: ['FLY'] },
        { name: 'A', paint: '#fff' },
      ],
      categories: [
        {
          name: 'One',
          rights: { B: { may: [] } },
          channels: [{ name: 'Big Room', kind: 'text', slow: -1, posts: [{ file: 'none.md' }] }],
        },
      ],
    } as unknown as Layout,
    said = faults(l, () => null).join('\n')
  for (const w of [
    'FLY',
    'called A',
    '“paint”',
    'nowhere',
    'called B',
    'small letters',
    '21600',
    'none.md',
    'needs a rules channel',
  ])
    assert.ok(said.includes(w), w)
})
test('each bot does its own work, and neither the other’s', async t => {
  const p = await pretend(t),
    swapped = keys(HOME, { token: which => (which === 'play' ? ADMIN : TOKEN) })
  for (const what of ['plan', 'apply', 'members', 'roles', 'api'])
    await assert.rejects(
      manage([what], swapped, () => {}, p.api),
      /that of the bot that people play with. This needs the bot that looks after/,
    )
  await assert.rejects(
    manage(['commands'], swapped, () => {}, p.api),
    /that of the bot that looks after your server. This needs the bot that people play with/,
  )
  await assert.rejects(
    manage(['plan'], keys(HOME, { apps: { play: APP, admin: HOME } }), () => {}, p.api),
    /that of another bot. This needs the bot that looks after your server/,
  )
  assert.equal(p.changes.length, 0)
  const said: string[] = []
  await manage(['whoami'], swapped, l => said.push(l), p.api)
  assert.match(said.join('\n'), /This is the wrong file for it. It belongs in DISCORD_ADMIN_TOKEN_FILE/)
})
test('the tool is told of its two tokens by their files, and reads only the one that it needs', () => {
  const s = toolSettings({ DISCORD_ADMIN_TOKEN_FILE: '/nowhere/at/all', DISCORD_HOME: HOME, DISCORD_PLAY_APP: APP })
  assert.deepEqual([s.has('admin'), s.has('play'), s.apps], [true, false, { play: APP, admin: '' }])
  assert.throws(() => s.token('admin'), /ENOENT/)
  assert.throws(() => s.token('play'), /Set DISCORD_TOKEN_FILE/)
  assert.throws(() => toolSettings({ DISCORD_HOME: 'x' }), /DISCORD_HOME/)
  assert.equal(toolSettings({ DISCORD_ADMIN_APP: ADMIN_APP }).apps.admin, ADMIN_APP)
  assert.throws(() => toolSettings({ DISCORD_ADMIN_APP: 'x' }), /DISCORD_ADMIN_APP/)
})
test('a number that was not given is asked for before Discord is, and whoami says which it is', async t => {
  const p = await pretend(t),
    none = { apps: { play: '', admin: '' } }
  await assert.rejects(
    manage(['commands'], keys(HOME, none), () => {}, p.api),
    /^Error: Set DISCORD_PLAY_APP to the number of the play bot’s application/,
  )
  await assert.rejects(
    manage(['plan'], keys(HOME, none), () => {}, p.api),
    /^Error: Set DISCORD_ADMIN_APP to the number of the management bot’s application/,
  )
  assert.equal(p.requests.length, 0)
  const said: string[] = []
  await manage(['whoami'], keys(HOME, none), l => said.push(l), p.api)
  assert.match(said.join('\n'), new RegExp(`\\(${APP}\\)\n  Set DISCORD_PLAY_APP to that number`))
  assert.match(said.join('\n'), new RegExp(`\\(${ADMIN_APP}\\)\n  Set DISCORD_ADMIN_APP to that number`))
  assert.doesNotMatch(said.join('\n'), /wrong file|neither/)
})
