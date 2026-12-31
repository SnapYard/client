// The steward and the server around it: in which order it asks for things, what it does when the server changes, and how it stops.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, type TestContext } from 'node:test'
import { Rest } from '../discord/rest.ts'
import { ADMIN_APP, APP, HOME, ME } from './discord/pretend.ts'
import { OTHER, person, VOICE, yard } from './discord/yard.ts'
import { until } from './relays.ts'

const MINUTE = 60_000,
  at = `/guilds/${HOME}`
/** Everything that is asked of Discord, in the order that it is asked and not in that in which it arrives. */
function asking(t: TestContext) {
  const all: string[] = [],
    { ask } = Rest.prototype
  t.mock.method(Rest.prototype, 'ask', function (this: Rest, ...q: Parameters<typeof ask>) {
    all.push(`${q[0]} ${q[1]}`)
    return ask.apply(this, q)
  })
  return all
}
const wait = (ms: number) => new Promise(done => setTimeout(done, ms))

test('it asks for what it needs in one order, and tells of a new tier before it gives the role', async t => {
  const asked = asking(t),
    { heard, game, channel, role, roles } = await yard(t)
  const look = ['', '/roles', '/channels', `/members/${ME}`].map(p => `GET ${at}${p}`)
  await until(() => asked.length === 15, 'all of its beginning')
  assert.deepEqual(asked.splice(0), [
    'GET /applications/@me',
    'GET /users/@me',
    ...look,
    `GET /applications/${ADMIN_APP}/guilds/${HOME}/commands`,
    `PUT /applications/${ADMIN_APP}/guilds/${HOME}/commands`,
    `GET ${at}/integrations`,
    `GET ${at}/members?limit=1000&after=0`,
    'GET /gateway/bot',
    // Again a moment after the line is open, because something may have changed until then.
    ...look,
  ])
  await wait(50)
  game(1, [])
  await heard()
  await until(() => roles().length === 1, 'the role')
  assert.deepEqual(asked, [
    `POST /channels/${channel('talk')}/messages`,
    `GET ${at}/members/${person(1)}`,
    `PUT ${at}/members/${person(1)}/roles/${role('Apprentice')}`,
  ])
})
test('when the server changes it looks again, once for many changes, and goes by what is there now', async t => {
  const { p, s, heard, post, react, voice, total, clock, notes, channel } = await yard(t),
    looks = () => p.asked('GET', new RegExp(`^${at}/channels$`)).length,
    build = p.channels[0]
  // Another look follows from the first word of the server itself.
  await until(() => looks() === 2, 'its first look', 3000)
  // Somebody else's roles, and what is of no matter, are no reason to look.
  p.tell('GUILD_MEMBER_UPDATE', { guild_id: HOME, user: { id: person(1) }, roles: [] })
  p.tell('GUILD_EMOJIS_UPDATE', { guild_id: HOME })
  p.tell('CHANNEL_UPDATE', { guild_id: OTHER })
  await heard()
  await wait(1200)
  assert.equal(looks(), 2)

  // The channel for builds goes by its name, and the one for idle people by what the server says.
  build.name = 'old-builds'
  p.make({ name: 'show-your-builds', type: 0 })
  Object.assign(p.guild, { afk_channel_id: VOICE })
  for (const type of ['CHANNEL_UPDATE', 'CHANNEL_CREATE', 'GUILD_UPDATE', 'GUILD_ROLE_DELETE'])
    p.tell(type, { guild_id: HOME, id: HOME })
  p.tell('GUILD_MEMBER_UPDATE', { guild_id: HOME, user: { id: ME }, roles: [] })
  await until(() => looks() === 3, 'one look', 3000)
  await until(() => s.answers && p.requests.at(-1)!.path === `${at}/members/${ME}`, 'the end of it')
  await wait(50)
  post(1, { channel_id: build.id })
  const a = post(2),
    b = post(2),
    c = post(2)
  voice(3)
  voice(4)
  await heard()
  for (let i = 0; i < 20; i++) {
    clock.now += MINUTE
    s.minute()
  }
  assert.deepEqual([total(1), total(2), total(3), total(4)], [0, 50, 0, 0])
  // Posts that are deleted together are forgotten together.
  p.tell('MESSAGE_DELETE_BULK', { guild_id: HOME, channel_id: channel('show-your-builds'), ids: [a, b, person(9)] })
  react(5, a)
  react(5, c)
  await heard()
  assert.deepEqual([[...s.book.posts.keys()], total(2)], [[c], 52])

  // A look that fails is made again a minute later, and is spoken of once.
  const was = p.before
  p.before = q => (q.path === `${at}/roles` ? { status: 403, body: { message: 'No' } } : was(q))
  p.tell('GUILD_ROLE_UPDATE', { guild_id: HOME })
  await until(
    () => notes.some(n => /The server could not be looked at: GET .*\/roles was refused \(403\): No$/.test(n)),
    'it to say so',
  )
  p.before = was
  s.minute()
  await until(() => looks() === 4, 'it to look again', 3000)
  await wait(50)
  s.minute()
  await wait(1200)
  assert.equal(looks(), 4, 'and no more, once it could')
})
test('it stops for good when it is taken out of the server, and not when Discord has trouble with it', async t => {
  const { p, s, over, heard, voice, game, total, file } = await yard(t)
  voice(1)
  await heard()
  assert.equal(s.voices.people, 1)
  p.tell('GUILD_DELETE', { id: HOME, unavailable: true })
  await heard()
  assert.deepEqual([s.voices.size, s.voices.people, over], [0, 0, []])
  p.tell('GUILD_CREATE', { id: HOME, voice_states: [], members: [] })
  game(1, [])
  await heard()
  assert.equal(total(1), 30)
  p.tell('GUILD_DELETE', { id: HOME })
  await until(() => over.length, 'it to stop')
  assert.deepEqual(over, ['the bot has been taken out of the server'])
  await until(() => !existsSync(`${file}.lock`), 'it to let go of the file')
  assert.match(readFileSync(file, 'utf8'), new RegExp(`"${person(1)}",30,`), 'with what it knew written down')
})
test('stopping waits for roles that are owed and writes everything down, and nothing goes on after it', async t => {
  const { p, s, heard, game, roles, file } = await yard(t)
  game(1, [2, 3])
  p.tell('GUILD_ROLE_UPDATE', { guild_id: HOME })
  await heard()
  const stopped = s.stop()
  assert.equal(s.stop(), stopped, 'whoever asks again waits for the same')
  assert.ok(existsSync(`${file}.lock`), 'it has the file until it is done')
  await stopped
  assert.ok(!existsSync(`${file}.lock`))
  assert.equal(roles().length, 3)
  const kept = readFileSync(file, 'utf8')
  assert.deepEqual(
    (JSON.parse(kept) as { members: unknown[][] }).members.map(m => m.slice(0, 2)),
    [
      [person(1), 30],
      [person(2), 5],
      [person(3), 5],
    ],
  )
  const asked = p.requests.length
  await wait(1200)
  assert.deepEqual([p.requests.length, readFileSync(file, 'utf8')], [asked, kept])
})
test('its counts are numbers in one line, also of what could not be written', async t => {
  const { s, dir, heard, game, use, notes, roles, said } = await yard(t)
  game(1, [2])
  await use(1, 'rank')
  await use(1, 'forget')
  await until(() => roles().length === 2 && said().length === 2, 'the roles')
  await until(() => s.ladder.count.announced === 2, 'the lines')
  rmSync(dir, { recursive: true, force: true })
  game(3, [])
  await heard()
  await until(() => s.count.unsaved === 1, 'it to try', 4000)
  assert.deepEqual(
    notes.filter(n => /could not be written/.test(n)),
    ['The file of points could not be written: ENOENT'],
  )
  await until(() => roles().length === 3 && s.ladder.count.announced === 3, 'the third')
  assert.match(
    s.counts(),
    /^3 members with points\. Earned: 65 points in 3 awards, 3 new tiers, 0 done by hand\. Roles: 3 given, 0 taken, 3 announced, 0 refused\. Asked: 1 rank, 0 top, 0 points, 0 forget, 0 failed\. Elsewhere: 1\. Not written: 1\. Line: 1 sessions, 0 picked up, 0 dropped, 0 faults\. Requests: \d+, 0 refused, 0 waits$/,
  )
})
test('as a program it ends in a way that nothing starts it again when the settings or the file are wrong', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    file = join(dir, 'points.json'),
    program = fileURLToPath(new URL('../discord/steward.ts', import.meta.url)),
    start = (env: Record<string, string>) =>
      new Promise<[code: unknown, said: string]>(done =>
        execFile(process.execPath, [program], { env: { PATH: dirname(process.execPath), ...env } }, (e, _, err) =>
          done([e?.code, err.trim()]),
        ),
      )
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.deepEqual(await start({}), [78, 'Set DISCORD_HOME to the id of the server whose points these are'])
  // It looks at the file before it says a word to Discord.
  writeFileSync(file, '{')
  const [code, said] = await start({
    DISCORD_HOME: HOME,
    SNAPYARD_POINTS: file,
    DISCORD_PLAY_APP: APP,
    DISCORD_ADMIN_APP: ADMIN_APP,
  })
  assert.equal(code, 78)
  assert.match(said, /points\.json is not whole, so it is left as it is/)
  assert.ok(!existsSync(`${file}.lock`))
})
