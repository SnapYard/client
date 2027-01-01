import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { connect as dial } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { run } from '../discord/bot.ts'
import { commands } from '../discord/commands.ts'
import { PATIENCE } from '../discord/link/door.ts'
import { exchange, holder } from '../discord/link/exchange.ts'
import { Accounts } from '../discord/link/google.ts'
import { Limit } from '../discord/link/limits.ts'
import { linkSettings } from '../discord/link/settings.ts'
import { Links } from '../discord/link/store.ts'
import { APP, HOME, pretend, TOKEN } from './discord/pretend.ts'
import { PROJECT, pretendGoogle } from './discord/pretend-google.ts'
import { held, until } from './relays.ts'

const SITE = 'https://snapyard.org',
  BACK = `${SITE}/connect.html`,
  [ANN, BO, CAT] = [1, 2, 3].map(n => `40000000000000000${n}`),
  ADD = 'Add Snapyard friend'

function folder(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-'))
  t.after(() => rmSync(dir, { recursive: true }))
  return join(dir, 'links.json')
}
async function yard(t: TestContext, file = folder(t)) {
  const clock = { now: Date.parse('2026-12-26T12:00:00Z') },
    now = () => clock.now,
    [p, g] = await Promise.all([pretend(t), pretendGoogle(t, clock)]),
    notes: string[] = [],
    project = { projectId: PROJECT, databaseURL: g.url },
    b = run(
      { token: TOKEN, app: APP, site: SITE, source: '' },
      {
        api: p.api,
        note: n => notes.push(n),
        now,
        links: { ...project, file, port: 0 },
        accounts: new Accounts(project, now, `${g.url}/keys`),
      },
    )
  t.after(() => b.stop())
  await b.opened
  await until(() => p.told(2).length, 'it to say who it is')
  for (const [uid, name] of [
    ['ann', 'Ann'],
    ['bo', 'Bo_B'],
    ['cat', 'Cat'],
  ])
    g.names.set(uid, name)
  for (const [id, name] of [
    [ANN, 'ann.d'],
    [BO, 'bo.d'],
    [CAT, 'cat.d'],
  ])
    p.people.set(id, name)
  const knock = async (what: string, token: string, body: object = {}, headers: Record<string, string> = {}) => {
      const r = await fetch(`http://127.0.0.1:${b.connecting.port}/discord/${what}`, {
          method: 'POST',
          headers: { origin: SITE, authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.5', ...headers },
          body: JSON.stringify(body),
        }),
        text = await r.text()
      return { status: r.status, said: (text ? JSON.parse(text) : null) as Record<string, unknown> | null, r }
    },
    /** What the page makes up, and the code that Discord sends it back with. */
    agree = (user: string, more: Record<string, string> = {}) => {
      const verifier = randomBytes(32).toString('base64url'),
        code = p.agree(
          user,
          new URLSearchParams({
            client_id: APP,
            redirect_uri: BACK,
            code_challenge: createHash('sha256').update(verifier).digest('base64url'),
            ...more,
          }),
        )
      return { code, verifier }
    },
    connect = (uid: string, user: string) => knock('connect', g.token(uid), agree(user))
  let n = 0
  /** Somebody uses a command. Gives what they are answered. */
  const use = async (who: string, name: string, data: object = {}, place: object = {}) => {
    const token = `word${++n}`
    p.tell('INTERACTION_CREATE', {
      id: `50000000000000000${n}`,
      token,
      application_id: APP,
      type: 2,
      guild_id: HOME,
      member: { user: { id: who } },
      data: { name, ...data },
      ...place,
    })
    const mine = () => p.requests.filter(q => q.path.includes(`/${token}/`))
    await until(() => mine().length, 'an answer')
    const { type, data: said } = mine()[0].body as {
      type: number
      data: { content: string; flags: number; components?: { components: { url: string; label: string }[] }[] }
    }
    assert.deepEqual([type, said.flags], [4, 64], 'only whoever asked sees it')
    return { text: said.content, button: said.components?.[0].components[0] }
  }
  const add = (who: string, target: string, bot = false) =>
    use(who, ADD, { type: 2, target_id: target, resolved: { users: { [target]: { id: target, bot } } } })
  return { p, g, b, clock, notes, file, knock, agree, connect, use, add }
}
const kept = (file: string) => (JSON.parse(readFileSync(file, 'utf8')) as { links: unknown[][] }).links

test('somebody connects, is found by a friend, and undoes it', async t => {
  const { p, b, file, notes, connect, knock, g, add, use } = await yard(t)
  assert.deepEqual((await knock('me', g.token('ann'))).said, { app: APP, connected: false })
  const { status, said, r } = await connect('ann', ANN)
  assert.deepEqual([status, said], [200, { app: APP, connected: true, called: 'ann.d' }])
  assert.equal(r.headers.get('access-control-allow-origin'), SITE)
  assert.equal(r.headers.get('cache-control'), 'no-store')
  await connect('bo', BO)
  assert.deepEqual(kept(file), [
    [ANN, 'ann', 'Ann', 1798286400],
    [BO, 'bo', 'Bo_B', 1798286400],
  ])
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.deepEqual((await knock('me', g.token('ann'), { who: true })).said, {
    app: APP,
    connected: true,
    called: 'ann.d',
  })
  assert.deepEqual(await add(ANN, BO), {
    text: `<@${BO}> is **Bo\\_B** on Snapyard. The game asks you before it sends a friend request.`,
    button: { type: 2, style: 5, label: 'Add Bo_B', url: `${SITE}/?befriend=Bo_B&of=bo` },
  })
  assert.deepEqual((await knock('disconnect', g.token('bo'))).said, { app: APP, connected: false })
  assert.equal(kept(file).length, 1, 'the record is gone from the disk')
  assert.match((await add(ANN, BO)).text, /hasn’t connected/)
  assert.match((await use(ANN, 'unlink')).text, /^Done\./)
  assert.deepEqual(kept(file), [])
  assert.match((await use(ANN, 'unlink')).text, /nothing to undo/)
  assert.equal((await knock('me', g.token('ann'))).said?.connected, false)
  assert.equal(p.asked('POST', /users\/@me\/channels|\/messages/).length, 0, 'nobody is written to')
  assert.ok(!`${notes.join()} ${b.counts()}`.match(/\d{17}|Ann|Bo_B|ann\.d|eyJ/), 'the log names nobody')
})
test('each case of the menu command has its own words, and none is a private message to the other', async t => {
  const { add, connect, use, p } = await yard(t),
    mine = `${SITE}/?connect=discord`
  await connect('bo', BO)
  const first = await add(ANN, BO)
  assert.match(first.text, /^Connect your own Snapyard account first\./)
  assert.match(first.text, /People on Discord will be able to see your Snapyard name/)
  assert.ok(!first.text.includes('Bo'), 'names are only for those who show theirs')
  assert.equal(first.button?.url, mine)
  assert.match((await add(ANN, ANN)).text, /That is you/)
  assert.match((await add(ANN, CAT, true)).text, /That is a bot/)
  const none = await add(BO, CAT)
  assert.match(none.text, /hasn’t connected Snapyard.*They haven’t been told/)
  assert.equal(none.button, undefined)
  const link = await use(ANN, 'link')
  assert.match(link.text, /^Connect your Discord to your Snapyard account\.\nPeople on Discord/)
  assert.equal(link.button?.url, mine)
  assert.match((await use(BO, 'link')).text, /connected as \*\*Bo\\_B\*\*/)
  // In a private message there is no member, only a user.
  assert.match((await use('', 'link', {}, { member: undefined, user: { id: BO }, guild_id: undefined })).text, /Bo/)
  assert.ok(p.changes.every(q => q.path.startsWith('/interactions/') || q.path === '/oauth2/token'))
})
test('people can only ask so often', async t => {
  const { use, clock, g, knock, agree } = await yard(t)
  for (let i = 0; i < 15; i++) await use(ANN, 'link')
  assert.match((await use(ANN, 'link')).text, /^That is a lot at once. Try again in 5 minutes\.$/)
  assert.match((await use(BO, 'link')).text, /^Connect/, 'somebody else still may')
  clock.now += 5 * 60_000
  assert.match((await use(ANN, 'link')).text, /^Connect/)
  // By account, whatever address it calls from, and then by address, whatever account it is.
  const from = (n: number) => ({ 'x-forwarded-for': `198.51.100.9, 203.0.113.${n}` }),
    connect = (uid: string, n: number) => knock('connect', g.token(uid), agree(ANN), from(n)).then(a => a.status)
  for (let i = 0; i < 5; i++) assert.equal(await connect('ann', 50 + i), 200)
  assert.equal(await connect('ann', 60), 429)
  for (let i = 0; i < 20; i++) await knock('connect', 'nonsense', {}, from(70))
  assert.equal(await connect('bo', 70), 429)
  assert.equal(await connect('bo', 71), 200)
  for (let i = 0; i < 150; i++) await knock('me', 'nonsense', {}, from(80))
  const { status, said } = await knock('me', g.token('cat'), {}, from(80))
  assert.deepEqual([status, said], [429, { why: 'busy' }])
  for (let i = 0; i < 40; i++) await knock('me', g.token('cat'), {}, from(90 + i))
  assert.equal((await knock('me', g.token('cat'), {}, from(140))).status, 429)
})
test('a code is only good with what the page made up, for our application, once', async t => {
  const { knock, agree, g, b, p, clock } = await yard(t),
    status = async (body: object) => {
      clock.now += 3 * 60_000
      return (await knock('connect', g.token('ann'), body)).status
    },
    links = b.connecting.answers.links!
  const theirs = agree(BO)
  // Somebody else's code, put into our page: our page made up something else.
  assert.equal(await status({ code: theirs.code, verifier: agree(ANN).verifier }), 400)
  assert.equal(await status(agree(ANN, { client_id: '100000000000000009' })), 400)
  assert.equal(await status(agree(ANN, { redirect_uri: 'https://elsewhere.example/' })), 400)
  for (const bad of [{}, { code: 'x' }, { code: 5, verifier: [] }, { ...agree(ANN), verifier: 'short' }, []])
    assert.equal(await status(bad), 400)
  assert.equal(await status({ code: 'x'.repeat(5000) }), 400)
  assert.equal(links.size, 0)
  const once = agree(BO)
  assert.equal((await knock('connect', g.token('bo'), once)).status, 200)
  assert.equal((await knock('connect', g.token('bo'), once)).status, 400)
  const asked = p.asked('POST', /oauth2\/token/).at(-1)!.body
  assert.equal(asked.redirect_uri, BACK)
  assert.ok(!('client_secret' in asked))
})
test('a token that Discord gave to another application, or that does not say who it is, is refused', async t => {
  const p = await pretend(t),
    give = (more: object) => p.tokens.set('t', { user: ANN, app: APP, scopes: ['identify'], ...more })
  give({})
  assert.equal(await holder('t', APP, p.api), ANN)
  for (const more of [{ app: '100000000000000009' }, { scopes: ['email'] }, { user: 'x' }]) {
    give(more)
    await assert.rejects(holder('t', APP, p.api), { why: 'code' })
  }
  await assert.rejects(holder('unknown', APP, p.api), { why: 'code' })
  p.before = () => ({ status: 503, body: null })
  await assert.rejects(holder('t', APP, p.api), { why: 'discord' })
  await assert.rejects(exchange('c', { app: APP, redirect: BACK, verifier: 'v', api: p.api }), { why: 'discord' })
  p.before = () => undefined
  // With a secret, for whoever needs one.
  p.before = () => ({ status: 200, body: { access_token: 'theirs' } })
  assert.equal(await exchange('c', { app: APP, secret: 'hush', api: p.api }), 'theirs')
  assert.deepEqual(p.requests.at(-1)!.body, {
    grant_type: 'authorization_code',
    client_id: APP,
    code: 'c',
    client_secret: 'hush',
  })
})
test('only a good token of our own project speaks for an account', async t => {
  const { knock, g, clock } = await yard(t),
    now = clock.now / 1000,
    try_ = async (token: string) => (await knock('me', token)).status
  assert.equal(await try_(g.token('ann')), 200)
  for (const [what, claims] of Object.entries({
    'another project': { aud: 'other' },
    'another issuer': { iss: 'https://securetoken.google.com/other' },
    old: { exp: now - 1 },
    'without an end': { exp: undefined },
    'from the future': { iat: now + 600 },
    'signed in later': { auth_time: now + 600 },
    'without a time': { auth_time: undefined },
    nobody: { sub: '' },
    'a path': { sub: 'ann/../bo' },
  }))
    assert.equal(await try_(g.token('ann', claims)), 401, what)
  assert.equal(await try_(g.token('ann', {}, {}, 'one', g.more().privateKey)), 401, 'signed by somebody else')
  const [head, , signature] = g.token('ann').split('.'),
    other = g.token('bo').split('.')[1]
  assert.equal(await try_(`${head}.${other}.${signature}`), 401, 'changed after signing')
  const none = Buffer.from('{"alg":"none"}').toString('base64url')
  for (const bad of [
    `${none}.${other}.`,
    `${none}.${other}.x`,
    'a.b',
    '',
    'a.b.c.d',
    `${head}.${other}.${signature}.x`,
  ])
    assert.equal(await try_(bad), 401)
  assert.equal(await try_(g.token('ann', {}, { alg: 'HS256' })), 401)
})
test('Google’s keys are kept as long as it says, and looked at again for one that is new', async t => {
  const { knock, g, clock } = await yard(t),
    try_ = async (token: string) => (await knock('me', token)).status
  for (let i = 0; i < 3; i++) await try_(g.token('ann'))
  assert.equal(g.looks, 1)
  g.keys.two = g.more()
  assert.equal(await try_(g.token('ann', {}, {}, 'two')), 401, 'not at once after the last look')
  assert.equal(g.looks, 1)
  clock.now += 61_000
  assert.equal(await try_(g.token('ann', {}, {}, 'two')), 200)
  assert.equal(g.looks, 2)
  for (let i = 0; i < 5; i++) await try_(g.token('ann', {}, { kid: `made-up-${i}` }))
  assert.equal(g.looks, 2, 'made-up names do not make us call Google each time')
  delete g.keys.one
  const old = { ...g.keys.two }
  clock.now += 3_599_000
  assert.equal(await try_(g.token('ann', {}, {}, 'two')), 200)
  clock.now += 2000
  g.well = false
  assert.equal(await try_(g.token('ann', {}, {}, 'two', old.privateKey)), 502, 'old keys are not trusted')
  g.well = true
  clock.now += 61_000
  assert.equal(await try_(g.token('ann', {}, {}, 'two')), 200)
  assert.equal(g.looks, 3)
})
test('nobody can change what belongs to somebody else, and only our own pages may ask', async t => {
  const { knock, connect, g, b } = await yard(t),
    links = b.connecting.answers.links!
  await connect('ann', ANN)
  await connect('bo', BO)
  await knock('disconnect', g.token('cat'), { account: 'ann', discord: ANN, uid: 'ann' })
  assert.equal(links.size, 2)
  assert.equal((await knock('disconnect', g.token('ann', {}, {}, 'one', g.more().privateKey))).status, 401)
  assert.equal((await knock('disconnect', g.token('ann'), {}, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal(links.size, 2)
  const at = `http://127.0.0.1:${b.connecting.port}`,
    ask = async (path: string, init: RequestInit = {}) => (await fetch(at + path, init)).status
  assert.equal(await ask('/discord/'), 200)
  assert.equal(await ask('/discord/me'), 403)
  assert.equal(await ask('/discord/me', { headers: { origin: SITE } }), 405)
  assert.equal(await ask('/discord/me', { headers: { origin: SITE }, method: 'OPTIONS' }), 204)
  for (const path of ['/', '/discord', '/discord/links.json', '/status']) assert.equal(await ask(path), 404, path)
})
test('a request that is begun and never finished holds no place for long, and none at all without a token', async t => {
  const { g, b } = await yard(t),
    usual = PATIENCE.body,
    waits = held(t, (PATIENCE.body = 30_011))
  t.after(() => (PATIENCE.body = usual))
  assert.ok(usual <= 5000, 'a few seconds, and no more')
  /** Says how long its request is, sends one letter of it, and waits. What came back, and whether the line has closed. */
  const stall = (token: string) => {
    const s = dial(b.connecting.port, '127.0.0.1'),
      line = { heard: '', closed: false }
    t.after(() => s.destroy())
    s.on('data', d => (line.heard += String(d)))
    s.on('error', () => {})
    s.on('close', () => (line.closed = true))
    s.write(
      `POST /discord/me HTTP/1.1\r\nhost: x\r\norigin: ${SITE}\r\nauthorization: Bearer ${token}\r\n` +
        'x-forwarded-for: 203.0.113.9\r\ncontent-type: application/json\r\ncontent-length: 10\r\n\r\n{',
    )
    return line
  }
  const stranger = stall('nothing')
  await until(() => stranger.closed || waits.length, 'the line of a stranger to close')
  assert.match(stranger.heard, /^HTTP\/1\.1 401/, 'told so')
  // Node would close the line by itself some seconds later. This says that the answer already ends it.
  assert.match(stranger.heard, /\r\nconnection: close\r\n/i)
  assert.equal(waits.length, 0, 'and nothing more of it is waited for')
  const known = stall(g.token('ann'))
  await until(() => waits.length, 'somebody we know to be waited for')
  assert.deepEqual([waits.length, known], [1, { heard: '', closed: false }])
  waits[0].end()
  await until(() => known.closed, 'the line to close when that is over')
  assert.equal(known.heard, '')
})
test('one Discord goes with one account: the last that somebody proved', async t => {
  const { connect, b, file } = await yard(t),
    links = b.connecting.answers.links!
  await connect('ann', ANN)
  await connect('bo', BO)
  await connect('ann', BO)
  assert.deepEqual(
    kept(file).map(l => l.slice(0, 2)),
    [[BO, 'ann']],
  )
  assert.deepEqual([links.ofAccount('bo'), links.ofDiscord(ANN)], [undefined, undefined])
})
test('a new name takes the place of the old one, and an account without a name is forgotten', async t => {
  const { connect, knock, g, add, file } = await yard(t)
  g.names.delete('ann')
  assert.deepEqual((await connect('ann', ANN)).said, { why: 'name' })
  g.names.set('ann', 'Ann')
  await connect('ann', ANN)
  await connect('bo', BO)
  g.names.set('bo', 'Robert')
  await knock('me', g.token('bo'), { name: 'Somebody' })
  assert.match((await add(ANN, BO)).text, /\*\*Robert\*\*/)
  assert.ok(!readFileSync(file, 'utf8').includes('Bo_B'))
  g.names.delete('bo')
  assert.equal((await knock('me', g.token('bo'))).said?.connected, false)
  assert.ok(!readFileSync(file, 'utf8').includes('Robert'))
})
test('connections stay for the next version, and a file that cannot be read is never written over', async t => {
  const one = await yard(t)
  await one.connect('ann', ANN)
  one.b.stop()
  writeFileSync(`${one.file}.new`, '{"links":[["4000')
  const two = await yard(t, one.file)
  assert.match((await two.use(ANN, 'link')).text, /connected as \*\*Ann\*\*/)
  assert.ok(!existsSync(`${one.file}.new`))
  two.b.stop()
  writeFileSync(one.file, '{"links":[[')
  const three = await yard(t, one.file)
  assert.ok(three.notes.some(n => /does not work/.test(n)))
  assert.match((await three.use(ANN, 'link')).text, /isn’t working right now/)
  assert.match((await three.use(ANN, 'snapyard')).text, /brick-building/, 'the rest goes on')
  assert.equal(readFileSync(one.file, 'utf8'), '{"links":[[')
})
test('tens of thousands of connections, and many at once', async t => {
  const file = folder(t),
    MANY = 49_990,
    row = (i: number) => [String(4e17 + i * 1000), `account${i}`.padEnd(28, 'x'), `Name-${i}`, 1798286400]
  writeFileSync(file, JSON.stringify({ links: Array.from({ length: MANY }, (_, i) => row(i)) }))
  const links = await Links.open(file),
    from = performance.now()
  await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      i % 2
        ? links.drop(links.ofAccount(row(i)[1] as string)!)
        : links.join({ discord: String(6e17 + i * 1000), account: `new${i}`, name: 'New', at: 1 }),
    ),
  )
  t.diagnostic(`50 changes among ${MANY}: ${Math.round(performance.now() - from)} ms, ${statSync(file).size} bytes`)
  assert.equal(kept(file).length, MANY)
  const again = await Links.open(file),
    more = (i: number) => again.join({ discord: String(7e17 + i * 1000), account: `more${i}`, name: 'More', at: 1 })
  assert.equal(again.size, MANY)
  for (let i = 0; i < 10; i++) assert.equal(await more(i), true)
  assert.equal(await more(10), false, 'and then there is no room')
  assert.equal(await more(3), true, 'but for those who are there already')
})
test('when the disk fails nothing is said to be done, and what was there stays', async t => {
  const { connect, use, file, b } = await yard(t)
  await connect('ann', ANN)
  rmSync(file)
  // A folder in the way of the new file.
  const { mkdirSync } = await import('node:fs')
  mkdirSync(`${file}.new`)
  assert.deepEqual((await connect('bo', BO)).said, { why: 'broken' })
  assert.match((await use(ANN, 'unlink')).text, /did not work/)
  assert.deepEqual([b.connecting.answers.links!.size, !!b.connecting.answers.links!.ofDiscord(ANN)], [1, true])
  rmSync(`${file}.new`, { recursive: true })
  assert.match((await use(ANN, 'unlink')).text, /^Done/)
})
test('without the accounts’ settings the bot runs as before', async t => {
  const file = folder(t)
  assert.equal(linkSettings({}), null)
  assert.equal(linkSettings({ SNAPYARD_FIREBASE_FILE: file }), null)
  writeFileSync(file, '{"projectId":"some-project","databaseURL":"http://elsewhere.example"}')
  const env = { SNAPYARD_FIREBASE_FILE: file, SNAPYARD_LINKS: '/x' }
  assert.throws(() => linkSettings(env), /must have projectId/)
  writeFileSync(file, '{"projectId":"some-project","databaseURL":"https://some.example"}')
  assert.equal(linkSettings(env)?.port, 5197)
  assert.throws(() => linkSettings({ SNAPYARD_FIREBASE_FILE: file }), /SNAPYARD_LINKS/)
})
test('the commands are offered everywhere, and the one in a person’s menu as Discord wants it', () => {
  const all = commands([{ id: 'island', name: 'Green Isle' }], true)
  assert.deepEqual(
    all.map(c => c.name),
    ['play', 'snapyard', 'link', 'unlink', ADD],
  )
  assert.deepEqual(all.at(-1), { type: 2, name: ADD, integration_types: [0, 1], contexts: [0, 1, 2] })
})

test('who asked for something is forgotten soon after they have nothing to wait for, though nobody else asks', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
  const spell = 600_000,
    l = new Limit(1, spell, () => Date.now())
  t.mock.timers.tick(spell - 1000)
  assert.equal(l.take('203.0.113.7'), 0)
  assert.ok(l.take('203.0.113.7') > 0)
  t.mock.timers.tick(1000)
  assert.equal(l.size, 1, 'while it counts it is remembered')
  assert.ok(l.take('203.0.113.7') > 0)
  t.mock.timers.tick(spell)
  assert.equal(l.size, 0)
  assert.equal(l.take('203.0.113.7'), 0)
})
