import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { gaveUp, INTENTS, run } from '../discord/bot.ts'
import { commands } from '../discord/commands.ts'
import { readGames } from '../discord/islands.ts'
import { settings } from '../discord/settings.ts'
import { ISLANDS } from '../src/core/island.ts'
import { ADMIN, ADMIN_APP, APP, HOME, type Pretend, pretend, TOKEN } from './discord/pretend.ts'
import { until } from './relays.ts'

/** What Discord says of somebody who may see a channel and write in it. */
const WRITES = String((1 << 10) | (1 << 11))
const VOICE = '210000000000000001',
  person = (n: number) => `4000000000000000${String(n).padStart(2, '0')}`,
  state = (n: number, bot = false, channel: string | null = VOICE) => ({
    guild_id: HOME,
    channel_id: channel,
    user_id: person(n),
    member: { user: { id: person(n), bot, username: `Name${n}` } },
  }),
  /** A server with this many people in one voice channel, and a bot. */
  server = (people: number) => ({
    id: HOME,
    voice_states: [...Array.from({ length: people }, (_, i) => i + 1), 99].map(n => ({
      channel_id: VOICE,
      user_id: person(n),
    })),
    members: [...Array.from({ length: people }, (_, i) => i + 1), 99].map(n => ({
      user: { id: person(n), bot: n === 99, username: `Name${n}` },
    })),
  })

async function bot(t: TestContext, set: (p: Pretend) => void = () => {}, more: { source?: string } = {}) {
  const p = await pretend(t),
    notes: string[] = [],
    over: string[] = [],
    clock = { now: 1e6 }
  p.servers = [server(3)]
  p.make({ name: 'Yard 1', type: 2 })
  p.channels[0].id = VOICE
  set(p)
  const b = run(
    { token: TOKEN, app: APP, site: 'https://snapyard.org', source: more.source ?? '' },
    {
      api: p.api,
      pace: { first: 20, most: 200, session: 30, hello: 1000 },
      note: n => notes.push(n),
      over: why => over.push(why),
      now: () => clock.now,
    },
  )
  t.after(() => b.stop())
  let n = 0
  /** Somebody uses a command. Gives what they are answered, once they have been. */
  const use = async (who: number, name = 'play', more: object = {}, options: object[] = []) => {
    const id = `5000000000000000${String(++n).padStart(2, '0')}`,
      token = `word${n}`,
      was = p.requests.length
    p.tell('INTERACTION_CREATE', {
      id,
      token,
      application_id: APP,
      type: 2,
      guild_id: HOME,
      member: { user: { id: person(who) }, permissions: WRITES },
      data: { name, options },
      ...more,
    })
    const mine = () => p.requests.slice(was).filter(q => q.path.includes(token))
    await until(() => mine().some(q => q.body.type === 4 || q.method === 'PATCH'), 'an answer')
    return mine
  }
  const posts = () => p.asked('POST', new RegExp(`^/channels/${VOICE}/messages`)).map(q => q.body)
  await until(() => over.length || p.told(2).length, 'it to say who it is')
  if (p.servers.length) await until(() => b.voices.size === p.servers.length, 'the servers')
  return { p, b, notes, over, clock, use, posts }
}
const link = (body: object) =>
  (body as { components: { components: { url: string; style: number; label: string }[] }[] }).components[0]
    .components[0]

test('it says who it is, asks for no more than it needs, and keeps the line alive', async t => {
  const { p } = await bot(t, p => {
    p.every = 60
  })
  assert.equal(INTENTS, 129)
  const [{ d }] = p.told(2)
  assert.deepEqual([d.token, d.intents], [TOKEN, INTENTS])
  await until(() => p.told(1).length > 3, 'heartbeats')
  assert.ok(typeof p.told(1).at(-1)!.d === 'number', 'with the number of the last event')
  assert.equal(p.lines.length, 1)
  const n = p.told(1).length
  p.raw({ op: 1, d: null })
  await until(() => p.told(1).length > n, 'one when asked')
})
test('a dropped line is picked up where it was, with what was missed', async t => {
  const { p, b, use, posts } = await bot(t)
  p.missed = [{ t: 'VOICE_STATE_UPDATE', d: state(4) }]
  p.lines[0].terminate()
  await until(() => p.told(6).length, 'it to resume')
  const { d } = p.told(6)[0]
  assert.deepEqual([d.token, d.session_id, typeof d.seq], [TOKEN, 's1', 'number'])
  assert.equal(p.told(2).length, 1, 'without a new session')
  await until(() => b.voices.in(HOME, VOICE).length === 4, 'what was missed')
  await use(1)
  assert.match(String(posts()[0].content), new RegExp(person(4)))
})
test('a line that no longer answers, and being asked to go, both lead to a new line', async t => {
  const { p } = await bot(t, p => {
    p.every = 80
  })
  p.answers = false
  await until(() => p.lines.length === 2, 'it to give up a dead line')
  p.answers = true
  await until(() => p.told(6).length === 1, 'and pick up')
  p.raw({ op: 7, d: null })
  await until(() => p.told(6).length === 2, 'and again when asked to')
  assert.equal(p.told(2).length, 1)
})
test('a session that is over is begun afresh, and everything is learned again', async t => {
  const { p, b } = await bot(t)
  p.resumes = false
  p.servers = [server(1)]
  p.lines[0].close(4000)
  await until(() => p.told(2).length === 2, 'a new session')
  await until(() => b.voices.in(HOME, VOICE).length === 1, 'who is there now')
  p.lines.at(-1)!.close(4009)
  await until(() => p.told(2).length === 3, 'another, without trying to resume')
  assert.equal(p.told(6).length, 1)
})
test('it stops for good when calling again cannot help', async t => {
  const { p, over, notes } = await bot(t)
  p.lines[0].close(4004)
  await until(() => over.length, 'it to stop')
  await new Promise(done => setTimeout(done, 300))
  assert.equal(p.lines.length, 1)
  assert.match(over[0], /token/)
  assert.ok(!notes.concat(over).join().includes(TOKEN))
})
test('when the line is over for good the program leaves, unless pages still knock at its door', async () => {
  let left = 0
  const leave = () => void left++,
    opened = Promise.resolve()
  assert.equal(await gaveUp('of this', { opened, connecting: { door: null } as never }, leave), undefined)
  assert.equal(left, 1)
  const still = await gaveUp('of this', { opened, connecting: { door: {} } as never }, leave)
  assert.match(String(still), /because of this\. Accounts can still be connected and disconnected/)
  assert.equal(left, 1, 'it stays, so that nobody is kept from deleting their account')
})
test('it does not run as the bot that looks after a server', async t => {
  const p = await pretend(t),
    over: string[] = []
  p.app = ADMIN_APP
  const b = run(
    { token: ADMIN, app: APP, site: '', source: '' },
    { api: p.api, note: () => {}, over: why => over.push(why) },
  )
  t.after(() => b.stop())
  await until(() => over.length, 'it to stop')
  assert.match(over[0], /not that of the bot that people play with/)
})
test('a server where nobody is in a voice channel costs no more than its id', async t => {
  const { p, b } = await bot(t)
  for (let i = 0; i < 300; i++)
    p.tell('GUILD_CREATE', { id: `6000000000000000${i + 100}`, voice_states: [], members: [] })
  await until(() => b.voices.size === 301, 'all of them')
  assert.equal(b.voices.people, 4)
  for (const n of [1, 2, 3, 99]) p.tell('VOICE_STATE_UPDATE', state(n, n === 99, null))
  p.tell('VOICE_STATE_UPDATE', { ...state(5), guild_id: '700000000000000001' })
  await until(() => !b.voices.people, 'everybody to have gone')
})
test('events that it does not know, and nonsense, do no harm', async t => {
  const { p, use, posts } = await bot(t)
  p.raw('{not json')
  for (const f of [null, 7, { op: 99 }, { op: 0 }, { op: 0, t: 'NEW_THING', s: 5, d: null }]) p.raw(f)
  p.tell('VOICE_STATE_UPDATE', {})
  p.tell('GUILD_DELETE', {})
  p.tell('INTERACTION_CREATE', { type: 3 })
  p.tell('INTERACTION_CREATE', {})
  await use(1)
  assert.equal(posts().length, 1)
})
test('three people in a voice channel are called, each by name and nobody else, and the bot is not', async t => {
  const { use, posts, p, notes, b } = await bot(t),
    mine = await use(1, 'play', {}, [{ name: 'game', value: 'blitz-bay' }]),
    [post] = posts()
  assert.equal(
    post.content,
    `<@${person(1)}> started **Blitz Bay** for <@${person(2)}> <@${person(3)}>.\nPress the button and you all meet in the same game.\nFour play together. A fifth starts a second party.`,
  )
  assert.deepEqual(post.allowed_mentions, { parse: [], users: [person(1), person(2), person(3)] })
  // Who began it, as the steward reads it. Discord takes 25 letters at the most.
  assert.match(String(post.nonce), new RegExp(`^${person(1)}\\.[0-9a-z]{1,3}$`))
  assert.ok(`${'9'.repeat(20)}.zzz`.length <= 25)
  assert.equal(post.enforce_nonce, false)
  const { url, style, label } = link(post)
  assert.deepEqual([style, label], [5, 'Play together'])
  assert.match(url, /^https:\/\/snapyard\.org\/\?party=[a-z2-9]{24}&island=blitz-bay$/)
  const [first, last] = mine()
  assert.deepEqual(first.body, { type: 5, data: { flags: 64 } })
  assert.match(String(last.body.content), /2 others were told/)
  assert.equal(link(last.body).url, url)
  assert.ok(
    mine().every(q => !q.headers.authorization),
    'an answer does not need the token',
  )
  assert.equal(p.asked('POST', /users\/@me\/channels/).length, 0, 'no private messages')
  assert.ok(!`${notes.join()} ${b.counts()}`.match(/\d{17}|Name\d|Blitz/), 'the log names nobody')
})
test('people who come, go and move are followed', async t => {
  const { p, b, use, posts } = await bot(t)
  p.tell('VOICE_STATE_UPDATE', state(2, false, null))
  p.tell('VOICE_STATE_UPDATE', state(3, false, '210000000000000002'))
  p.tell('VOICE_STATE_UPDATE', state(5))
  p.tell('VOICE_STATE_UPDATE', state(6, true))
  await until(() => b.voices.of(HOME, person(6)), 'the last of them')
  await use(1)
  assert.deepEqual((posts()[0].allowed_mentions as { users: string[] }).users, [person(1), person(5)])
})
test('six people get one link', async t => {
  const { use, posts } = await bot(t, p => {
    p.servers = [server(6)]
  })
  await use(2)
  assert.equal(posts().length, 1)
  assert.equal((posts()[0].allowed_mentions as { users: string[] }).users.length, 6)
  assert.equal((posts()[0].components as unknown[]).length, 1)
})
test('somebody alone in a channel is told that nobody else is there', async t => {
  const { use, posts } = await bot(t, p => {
      p.servers = [server(1)]
    }),
    mine = await use(1)
  assert.match(String(posts()[0].content), /^<@\d+> started \*\*Green Isle\*\*\.\n/)
  assert.match(String(mine().at(-1)!.body.content), /Nobody else is in the channel yet/)
})
test('without a voice channel, in a private message, or where it is not a member, it answers in place', async t => {
  const { use, posts, p } = await bot(t),
    nobody = p.requests.length
  for (const more of [
    { member: { user: { id: person(50) }, permissions: WRITES } },
    { guild_id: undefined, member: undefined, user: { id: person(1) }, context: 1 },
    { guild_id: '220000000000000009', authorizing_integration_owners: { 1: person(1) } },
  ]) {
    const [{ body }] = (await use(1, 'play', more))(),
      { data } = body as { data: { content: string; flags?: number; allowed_mentions: unknown } }
    assert.equal(body.type, 4)
    assert.equal(data.flags, undefined)
    assert.match(data.content, /^A game of \*\*Green Isle\*\* for whoever is here\./)
    assert.ok(!/<@|told|voice/.test(data.content))
    assert.match(link(data).url, /party=/)
  }
  assert.equal(posts().length, 0)
  assert.equal(p.requests.length, nobody + 3)
})
test('whoever may not speak in the channel, or may not write where they ask, calls nobody', async t => {
  const { use, posts, p } = await bot(t)
  // In the audience of a stage, and silenced by the server.
  p.tell('VOICE_STATE_UPDATE', { ...state(1), suppress: true })
  p.tell('VOICE_STATE_UPDATE', { ...state(2), mute: true })
  for (const who of [1, 2]) {
    const [{ body }] = (await use(who))(),
      { data } = body as { data: { content: string; flags?: number } }
    assert.equal(body.type, 4)
    assert.equal(data.flags, undefined)
    assert.match(data.content, /^A game of \*\*Green Isle\*\* for whoever is here\./)
  }
  // Allowed to speak, but the command came from a channel where they may only read: nothing is written for them anywhere.
  for (const permissions of [String(1 << 10), '0', undefined, 'nonsense']) {
    const [{ body }] = (await use(3, 'play', { member: { user: { id: person(3) }, permissions } }))(),
      { data } = body as { data: { content: string; flags?: number; allowed_mentions: unknown } }
    assert.equal(body.type, 4)
    assert.equal(data.flags, 64, 'only they see it')
    assert.ok(!/<@|whoever is here/.test(data.content))
    assert.deepEqual(data.allowed_mentions, { parse: [] })
    assert.match(link(data).url, /party=/)
  }
  assert.equal(posts().length, 0, 'nobody was called')
  // Whoever may do everything may do this, and so may somebody who is let back on to the stage.
  p.tell('VOICE_STATE_UPDATE', { ...state(1), suppress: false })
  await use(1, 'play', { member: { user: { id: person(1) }, permissions: '8' } })
  assert.equal(posts().length, 1)
  assert.deepEqual(posts()[0].allowed_mentions, { parse: [], users: [person(1), person(2), person(3)] })
})
test('without permission to write there it says so, gives the link in place, and nobody has to wait', async t => {
  const { use, posts, p } = await bot(t)
  p.before = q =>
    q.path.startsWith(`/channels/${VOICE}`)
      ? { status: 403, body: { message: 'Missing Permissions', code: 50013 } }
      : undefined
  const mine = await use(1)
  await until(() => mine().length === 3, 'the link')
  const [, edit, more] = mine()
  assert.match(String(edit.body.content), /nobody there has been told/)
  assert.match(link(more.body).url, /party=/)
  assert.equal(more.body.flags, undefined)
  p.before = () => undefined
  await use(2)
  assert.equal(posts().length, 2, 'the next try gets through')
})
test('one invitation in half a minute, and so many from one person', async t => {
  const { use, posts, clock } = await bot(t)
  await use(1)
  const again = (await use(2))()[0].body as { data: { content: string; flags: number } }
  assert.match(again.data.content, /a moment ago.*Try again in 30 seconds/)
  assert.equal(again.data.flags, 64)
  assert.equal(posts().length, 1)
  for (let n = 0; n < 4; n++) {
    clock.now += 31_000
    await use(1)
  }
  assert.equal(posts().length, 5)
  clock.now += 31_000
  assert.match(JSON.stringify((await use(1))()[0].body), /a lot of invitations. Try again in 3 minutes/)
  await use(2)
  assert.equal(posts().length, 6, 'somebody else still may')
})
test('two who ask in the same instant make one invitation', async t => {
  const { use, posts } = await bot(t)
  await Promise.all([use(1), use(2)])
  assert.equal(posts().length, 1)
})
test('what somebody types is never repeated, and a fault is owned up to', async t => {
  const { use, posts, p } = await bot(t),
    odd = (await use(1, 'play', {}, [{ name: 'game', value: '@everyone' }]))()[0].body
  assert.ok(!JSON.stringify(odd).includes('everyone'))
  assert.equal(posts().length, 0)
  let n = 0
  p.before = q => (q.path.startsWith('/interactions') && !n++ ? { status: 500, body: {} } : undefined)
  const told = await use(50),
    sorry = () => told().some(q => /did not work/.test(JSON.stringify(q.body)))
  // The apology follows the answer that failed. Wait for it itself: whichever request is last at the moment may still be the failed one.
  await until(sorry, 'the fault to be owned up to')
  assert.match(JSON.stringify(told().at(-1)!.body), /did not work/)
})
test('/snapyard says what it is, privately, and shows the source only when there is one', async t => {
  const plain = await bot(t),
    data = async (b: typeof plain) =>
      (
        (await b.use(1, 'snapyard'))()[0].body as {
          data: { flags: number; components: { components: { url: string }[] }[] }
        }
      ).data,
    a = await data(plain)
  assert.equal(a.flags, 64)
  assert.deepEqual(
    a.components[0].components.map(c => c.url),
    ['https://snapyard.org'],
  )
  const c = await data(await bot(t, undefined, { source: 'https://example.org/source' }))
  assert.equal(c.components[0].components[1].url, 'https://example.org/source')
})
test('its games are the game’s own islands, with Green Isle first', () => {
  const games = readGames()
  assert.deepEqual(games.map(g => g.id).sort(), ISLANDS.map(i => i.id).sort())
  if (ISLANDS.every(i => 'order' in i))
    assert.deepEqual(
      games.map(g => g.id),
      ISLANDS.map(i => i.id),
      'in the order of the menu',
    )
  assert.equal(games[0].name, 'Green Isle')
  const [play] = commands(games, true)
  assert.deepEqual(
    [play.integration_types, play.contexts],
    [
      [0, 1],
      [0, 1, 2],
    ],
  )
  assert.ok(!('contexts' in commands(games, false)[0]))
})
test('islands go by their order, then by the names of their files, and a broken file is passed over', t => {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-'))
  t.after(() => rmSync(dir, { recursive: true }))
  for (const [f, v] of Object.entries({
    a: { id: 'late', name: 'Late' },
    b: { id: 'two', name: 'Two', order: 2 },
    c: { id: 'one', name: 'One', order: 1 },
    d: { id: 'island', name: 'Green Isle', order: 5 },
    e: { id: 'Not An Id', name: 'x' },
    f: [],
  }))
    writeFileSync(join(dir, `${f}.json`), JSON.stringify(v))
  writeFileSync(join(dir, 'broken.json'), '{')
  assert.deepEqual(
    readGames(dir).map(g => g.id),
    ['island', 'one', 'two', 'late'],
  )
})
test('the token is read from its file, and nothing about it is said when that fails', t => {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'token')
  t.after(() => rmSync(dir, { recursive: true }))
  assert.throws(() => settings({}), /DISCORD_TOKEN_FILE/)
  assert.throws(() => settings({ DISCORD_TOKEN_FILE: file }), /ENOENT/)
  writeFileSync(file, 'two words', { mode: 0o600 })
  assert.throws(
    () => settings({ DISCORD_TOKEN_FILE: file }),
    e => e instanceof Error && !e.message.includes('two words'),
  )
  writeFileSync(file, `${TOKEN}\n`)
  const s = settings({ DISCORD_TOKEN_FILE: file, DISCORD_PLAY_APP: APP })
  assert.deepEqual([s.token, s.app, s.site], [TOKEN, APP, 'https://snapyard.org'])
  assert.equal(settings({ DISCORD_TOKEN_FILE: file, DISCORD_APP: APP }).app, APP, 'as the relay’s server has it')
  assert.equal(settings({ DISCORD_TOKEN_FILE: file, DISCORD_APP: HOME, DISCORD_PLAY_APP: APP }).app, APP)
  assert.throws(() => settings({ DISCORD_TOKEN_FILE: file }), /^Error: Set DISCORD_PLAY_APP to the number/)
  assert.throws(() => settings({ DISCORD_TOKEN_FILE: file, DISCORD_APP: 'x' }), /^Error: DISCORD_APP must be/)
  assert.throws(
    () => settings({ DISCORD_TOKEN_FILE: file, DISCORD_PLAY_APP: APP, SNAPYARD_SITE: 'http://elsewhere.example' }),
    /https/,
  )
  assert.throws(() => settings({ DISCORD_TOKEN_FILE: file, DISCORD_PLAY_APP: 'x' }), /DISCORD_PLAY_APP/)
})

test('answers to two commands are one kind of request, whatever their tokens', async () => {
  const { kindOf } = await import('../discord/rest.ts'),
    app = '123456789012345678',
    edit = (token: string) => kindOf('PATCH', `/webhooks/${app}/${token}/messages/@original`)
  assert.deepEqual(edit('aW50ZXJhY3Rpb246MTIz'), edit('b3RoZXI6NDU2'))
  assert.deepEqual(edit('abc'), { major: `/webhooks/${app}`, kind: 'PATCH /token/messages/@original webhooks' })
  assert.equal(kindOf('POST', `/interactions/${app}/abc/callback`).kind, 'POST /token/callback interactions')
  // Where there is no token the address is as before.
  assert.equal(kindOf('GET', `/guilds/${app}/members/223456789012345678`).kind, 'GET /members/id guilds')
  assert.equal(kindOf('GET', '/applications/@me').kind, 'GET /applications/@me ')
})
