// The steward as a program: what it starts with, what it keeps over a restart, and what it does when Discord refuses something.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { Linked } from '../discord/points/linked.ts'
import { INTENTS, run, stewardSettings } from '../discord/steward.ts'
import { ADMIN, ADMIN_APP, APP, HOME, TOKEN } from './discord/pretend.ts'
import { DAY, OTHER, person, yard } from './discord/yard.ts'
import { until } from './relays.ts'

test('it says who it is, asks to hear of no more than it needs, and offers its commands in its own server only', async t => {
  const { p, s, start, notes } = await yard(t)
  assert.equal(INTENTS, (1 << 0) | (1 << 7) | (1 << 9) | (1 << 10))
  assert.equal(INTENTS & ((1 << 1) | (1 << 8) | (1 << 15)), 0, 'nothing privileged, and never what messages say')
  const [{ d }] = p.told(2)
  assert.deepEqual([d.token, d.intents], [ADMIN, 1665])
  const put = p.asked('PUT', /commands/)
  assert.deepEqual(
    put.map(q => q.path),
    [`/applications/${ADMIN_APP}/guilds/${HOME}/commands`],
  )
  assert.deepEqual(
    p.commands.map(c => [c.type, c.name]),
    [
      [1, 'rank'],
      [1, 'top'],
      [1, 'points'],
      [1, 'forget'],
      [1, 'count'],
    ],
  )
  assert.equal(p.asked('GET', /integrations/).length, 1)
  await s.stop()
  await start()
  assert.equal(p.asked('PUT', /commands/).length, 1, 'commands that are there already are not sent again')
  assert.ok(!notes.join().includes(ADMIN))
})
test('it runs only as the bot that looks after the server, only in that server, and only once', async t => {
  const { p, s, start, keys, file, over } = await yard(t),
    lines = p.lines.length
  await assert.rejects(start(), /Another program \(process \d+\) has .*points\.json open/)
  await s.stop()
  assert.ok(!existsSync(`${file}.lock`))
  await assert.rejects(
    start({ ...keys, token: () => TOKEN }),
    /DISCORD_ADMIN_TOKEN_FILE is that of the bot that people play with. This needs the bot that looks after your server/,
  )
  await assert.rejects(start({ ...keys, home: OTHER }), /The bot is not in the server that DISCORD_HOME names/)
  assert.equal(p.lines.length, lines, 'and it never called Discord’s gateway for any of that')
  assert.ok(!existsSync(`${file}.lock`), 'the file is free again')
  // The line itself says whose token it is, too.
  p.app = APP
  await start()
  assert.match(over[0], /not that of the bot that looks after your server/)
  await until(() => !existsSync(`${file}.lock`), 'it to let go of the file')
})
test('its settings are the token’s file, the server and the file of points', () => {
  const env = {
    DISCORD_ADMIN_TOKEN_FILE: '/nowhere/at/all',
    DISCORD_HOME: HOME,
    SNAPYARD_POINTS: '/tmp/p.json',
    DISCORD_PLAY_APP: APP,
    DISCORD_ADMIN_APP: ADMIN_APP,
  }
  assert.throws(() => stewardSettings({ ...env, DISCORD_HOME: '' }), /DISCORD_HOME/)
  assert.throws(() => stewardSettings({ ...env, SNAPYARD_POINTS: ' ' }), /SNAPYARD_POINTS/)
  const s = stewardSettings({ ...env, SNAPYARD_LINKS: '/tmp/links.json', DISCORD_TOKEN_FILE: '/the/play/bots' })
  assert.deepEqual([s.file, s.rules, s.links, s.keys.home], ['/tmp/p.json', '', '/tmp/links.json', HOME])
  assert.deepEqual(s.keys.apps, { play: APP, admin: ADMIN_APP })
  for (const name of ['DISCORD_PLAY_APP', 'DISCORD_ADMIN_APP'])
    assert.throws(() => stewardSettings({ ...env, [name]: '' }), new RegExp(`^Error: Set ${name} to the number`))
  assert.throws(
    () => s.keys.token('admin'),
    /ENOENT/,
    'the token is read from DISCORD_ADMIN_TOKEN_FILE, when it is needed',
  )
  return assert.rejects(run(s), /could not be read: ENOENT/)
})
test('a restart keeps everything: totals, what the day has given, streaks, tiers and who reacted', async t => {
  const { p, s, clock, heard, game, post, react, total, start, file, roles } = await yard(t)
  game(1, [2])
  const mine = post(1)
  react(2, mine)
  await heard()
  await until(() => roles().length === 2, 'the roles')
  const before = JSON.stringify([...s.book.all()])
  await s.stop()
  const kept = readFileSync(file, 'utf8')
  assert.ok(!/name|Name|content/.test(kept), 'no names and no words of anybody’s')
  assert.deepEqual(Object.keys(JSON.parse(kept)), ['members', 'posts'])
  const again = await start()
  assert.equal(JSON.stringify([...again.book.all()]), before)
  assert.equal(total(1, again), 30 + 35 + 2)
  // The day's limits go on from where they were: two more games count for 1, and no third.
  for (let i = 0; i < 5; i++) game(1, [])
  react(2, mine)
  await heard(again)
  assert.equal(total(1, again), 67 + 20)
  assert.equal(roles().length, 2, 'and nobody is given again a role that they hold')
  // The next day is the second of the streak, although the program was stopped in between.
  await again.stop()
  clock.now += DAY
  const third = await start()
  game(1, [])
  await heard(third)
  assert.deepEqual([total(1, third), third.book.of(person(1))!.streak], [97, 2])
  assert.equal(p.lines.length, 3)
})
test('without its commands, or a channel to announce in, it counts all the same', async t => {
  const { p, s, heard, game, total, notes, roles, said } = await yard(t, {
    server: p => {
      const was = p.before
      p.before = q =>
        q.method === 'PUT' && /commands$/.test(q.path)
          ? { status: 403, body: { message: 'Missing Access', code: 50001 } }
          : was(q)
      p.channels.splice(1, 1)
      p.channels[0].name = 'builds'
    },
  })
  assert.equal(notes.filter(n => /commands could not be registered[^]*50001[^]*counted all the same/.test(n)).length, 1)
  assert.equal(notes.filter(n => /There is no channel #talk, so new tiers are not announced/.test(n)).length, 1)
  assert.equal(
    notes.filter(n => /There is no channel #show-your-builds, so nothing posted there counts/.test(n)).length,
    1,
  )
  game(1, [2])
  await heard()
  assert.deepEqual([total(1), total(2)], [30, 5])
  await until(() => roles().length === 2, 'the roles')
  assert.equal(p.asked('POST', /messages$/).length, 0)
  assert.deepEqual(said('builds'), [])
  assert.match(s.counts(), /^2 members with points\. Earned: 35 points in 2 awards, 2 new tiers/)
})
test('what Discord refuses is said once, without saying for whom, and points are counted all the same', async t => {
  const { p, s, heard, game, total, notes, tool, keys } = await yard(t),
    was = p.before
  p.before = q =>
    q.method === 'PUT' && /\/roles\/\d+$/.test(q.path)
      ? { status: 403, body: { message: 'Missing Permissions', code: 50013 } }
      : was(q)
  game(1, [2, 3])
  await heard()
  await until(() => s.ladder.count.refused === 3, 'three refusals')
  assert.deepEqual([total(1), total(2), total(3)], [30, 5, 5])
  const said = notes.filter(n => /A role could not be changed/.test(n))
  assert.equal(said.length, 1)
  assert.match(said[0], /members\/…\/roles\/\d+ was refused \(403, 50013\): Missing Permissions$/)
  assert.ok(!notes.some(n => [1, 2, 3].some(who => n.includes(person(who)))), 'the log has nobody’s number')
  // Whoever asks about one member is told about that member.
  const told = await tool(['points', 'give', person(1), '5', 'x'], { ...keys, token: () => assert.fail('no token') })
  assert.match(told, new RegExp(`A role could not be changed: PUT /guilds/${HOME}/members/${person(1)}/roles/`))
})
test('whoever stops it while it reads who has connected an account waits for that, and nothing is written later', async t => {
  const { s, file, links, heard, game, total } = await yard(t, { links: [] })
  game(1, [])
  await heard()
  const had = total(1),
    { look } = Linked.prototype
  let go = () => {}
  const slow = new Promise<void>(done => (go = done))
  t.mock.method(Linked.prototype, 'look', async function (this: Linked) {
    await slow
    return look.call(this)
  })
  writeFileSync(links, JSON.stringify({ links: [[person(1), 'account-1', 'Brick', 1]] }))
  s.minute()
  const stopped = s.stop()
  await new Promise(done => setTimeout(done, 200))
  assert.ok(existsSync(`${file}.lock`), 'the file is not free while there may be more to write')
  go()
  await stopped
  assert.ok(!existsSync(`${file}.lock`))
  assert.ok(total(1) > had, 'the bonus counts')
  const kept = readFileSync(file, 'utf8')
  assert.ok(kept.includes(`"${person(1)}",${total(1)},`), 'and is written down')
  // As the tool would, now that the file is free.
  writeFileSync(file, 'another’s')
  await new Promise(done => setTimeout(done, 2300))
  assert.equal(readFileSync(file, 'utf8'), 'another’s')
})
