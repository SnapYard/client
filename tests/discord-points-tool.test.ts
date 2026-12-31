import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { readRules, type Rules, RULES_FILE } from '../discord/points/rules.ts'
import { ADMIN, TOKEN } from './discord/pretend.ts'
import { LADDER, NOON, person, yard } from './discord/yard.ts'
import { until } from './relays.ts'

/** A tool that would say so if it read a token. */
const noToken = () => {
  throw new Error('a token was read')
}

test('the list, one member and the rules are read from the file alone', async t => {
  const { p, s, heard, game, post, tool, keys, file } = await yard(t)
  game(1, [2])
  post(1)
  await heard()
  await s.book.save()
  const asked = p.requests.length,
    alone = { ...keys, token: noToken, home: '' },
    list = await tool(['points'], alone)
  assert.equal(
    list,
    [
      ` 1. ${person(1)}  65 points, Apprentice, 35 more for Builder, 1 day in a row`,
      ` 2. ${person(2)}  5 points, Apprentice, 95 more for Builder, 1 day in a row`,
      `2 members in ${file}`,
    ].join('\n'),
  )
  assert.equal(
    await tool(['points', `<@${person(1)}>`], alone),
    [
      `${person(1)}  65 points, Apprentice, 35 more for Builder, 1 day in a row`,
      '  Today: nothing yet',
      '  Had once: play, shown',
    ].join('\n'),
    'by the real clock that day is long over',
  )
  assert.equal(await tool(['points', person(7)], alone), `${person(7)} has no points`)
  assert.match(
    await tool(['points', 'somebody'], alone),
    /FAILED points takes nothing, a member’s id, give, take, forget, sync/,
  )
  const rules = await tool(['points', 'rules'], alone)
  assert.match(rules, /^What earns points\n• Starting a game with \/play: 10, and at most 30 a day\n/)
  assert.match(rules, /Tiers\n• Apprentice from 1, Builder from 100/)
  assert.ok(!rules.includes('*') && !rules.includes('`'))
  assert.ok(!rules.includes('/link'), 'connecting an account is not promised where nothing says who has')
  assert.match(
    await tool(['points', 'rules'], { ...alone, points: { ...keys.points!, links: '/some/where' } }),
    /Connecting your Snapyard account with \/link: \+50/,
  )
  assert.match(await tool(['points'], { ...alone, points: undefined }), /FAILED Set SNAPYARD_POINTS/)
  assert.match(await tool(['help']), /points give\|take <member id> <n> <why>/)
  assert.equal(p.requests.length, asked, 'and Discord was asked nothing')
  assert.ok(!list.includes(ADMIN))
})
test('while the steward runs, what a maintainer gives or takes is handed to it, and the role follows', async t => {
  const { p, s, tool, keys, total, roles, said, dir, file } = await yard(t),
    alone = { ...keys, token: noToken },
    one = person(1)
  assert.equal(
    await tool(['points', 'give', one, '30', 'helped', 'a newcomer', '--by', person(9)], alone),
    ['Gave 30', `${one}  30 points, Apprentice, 70 more for Builder`, 'Gave the role Apprentice'].join('\n'),
  )
  assert.deepEqual(s.book.of(one)!.notes, [{ by: person(9), n: 30, why: 'helped a newcomer', at: NOON / 1000 }])
  assert.match(readFileSync(file, 'utf8'), /helped a newcomer/, 'it is on the disk before the tool is told')
  await until(() => said().length === 1, 'the line')
  assert.deepEqual(said(), [`<@${one}> has reached **Apprentice**.`])
  // Without a number it is what the rules say help is worth.
  assert.match(await tool(['points', 'give', one, 'answered', 'questions'], alone), /^Gave 25\n/)
  assert.match(
    await tool(['points', 'give', one, '100', 'wrote the guide'], alone),
    /Gave the role Builder\nTook the role Apprentice$/,
  )
  assert.equal(total(1), 155)
  // More than the rules allow in a day is refused, and changes nothing.
  assert.match(
    await tool(['points', 'give', one, '46', 'too much'], alone),
    /FAILED Nobody is given more than 200 by hand in a day, and 155/,
  )
  assert.equal(total(1), 155)
  // Taking is what makes the tier follow the total down.
  assert.equal(
    await tool(['points', 'take', one, '60', 'counted twice'], alone),
    [
      'Took 60',
      `${one}  95 points, Apprentice, 5 more for Builder`,
      'Gave the role Apprentice',
      'Took the role Builder',
    ].join('\n'),
  )
  assert.match(
    await tool(['points', 'take', one, '1000', 'starting over'], alone),
    /^Took 95, which is all there was\n.*  0 points, no tier, 1 more for Apprentice\nTook the role Apprentice$/,
  )
  assert.match(await tool(['points', 'take', one, '5', 'again'], alone), /^There was nothing to take\n/)
  assert.deepEqual(roles(), [
    '+Apprentice 01',
    '+Builder 01',
    '-Apprentice 01',
    '+Apprentice 01',
    '-Builder 01',
    '-Apprentice 01',
  ])
  assert.equal(said().length, 2, 'a tier that is reached is announced, and one that is lost is not')
  const notes = (await tool(['points', one], alone)).split('\n').slice(2)
  assert.match(notes[0], new RegExp(`^  2027-01-10 12:00 UTC: given 30 by ${person(9)}, “helped a newcomer”$`))
  assert.deepEqual(
    notes.slice(1).map(n => n.split('UTC: ')[1]),
    [
      'given 25, “answered questions”',
      'given 100, “wrote the guide”',
      '60 taken, “counted twice”',
      '95 taken, “starting over”',
    ],
  )
  // Somebody who is not in the server can be given points, and gets no role.
  assert.match(
    await tool(['points', 'give', person(40), '10', 'from afar'], alone),
    /They are not in the server, so no role was changed/,
  )
  for (const [argv, why] of [
    [['give', 'somebody', '5', 'x'], /takes a member’s id, a number of points and why/],
    [['take', one, 'because'], /takes a member’s id, a number of points and why/],
    [['give', one, '5'], /Say why/],
    [['give', one, '5', 'x', '--by', 'me'], /--by takes the Discord id/],
    [['give', one, '0', 'x'], /takes a member’s id, a number/],
    [['give', one, '5', 'x', '--dry'], /--dry goes with points sync/],
  ] as const)
    assert.match(await tool(['points', ...argv], alone), why)
  // A tool that has read other rules than the steward did is told so.
  const other = JSON.parse(readFileSync(RULES_FILE, 'utf8')) as Rules
  other.earn.helped.daily = 5000
  writeFileSync(join(dir, 'other.json'), JSON.stringify(other))
  const changed = { ...alone, points: { file, rules: join(dir, 'other.json') } }
  assert.match(
    await tool(['points', 'give', one, '900', 'x'], changed),
    /FAILED The rules have changed since the steward was started/,
  )
  assert.equal(total(1), 0)
  assert.equal(p.asked('GET', /applications\/@me/).length, 1, 'only the steward ever spoke to Discord')
  assert.equal(s.count.byHand, 9)
  assert.deepEqual(
    readdirSync(dir).filter(n => /job|done|doing|part/.test(n)),
    [],
    'nothing is left lying in the folder',
  )
})
test('with no steward running the tool does it itself, as the bot that looks after the server', async t => {
  const { p, s, tool, keys, file, roles, said, start, total, post, react, heard } = await yard(t),
    one = person(1)
  await s.stop()
  const asked = p.requests.length
  assert.equal(
    await tool(['points', 'give', one, '120', 'ran the build night']),
    ['Gave 120', `${one}  120 points, Builder, 280 more for Engineer`, 'Gave the role Builder'].join('\n'),
  )
  assert.deepEqual([roles(), said()], [['+Builder 01'], [`<@${one}> has reached **Builder**.`]])
  assert.ok(p.requests.slice(asked).every(q => q.headers.authorization === `Bot ${ADMIN}`))
  assert.ok(!existsSync(`${file}.lock`), 'and the file is free again')
  const before = readFileSync(file, 'utf8')
  // The play bot's token, and no server, are refused before anything is changed.
  assert.match(
    await tool(['points', 'take', one, '5', 'x'], { ...keys, token: () => TOKEN }),
    /FAILED The token in DISCORD_ADMIN_TOKEN_FILE is that of the bot that people play with/,
  )
  assert.match(await tool(['points', 'take', one, '5', 'x'], { ...keys, home: '' }), /FAILED Say which server/)
  assert.match(await tool(['points', 'sync', '--dry'], { ...keys, home: '' }), /FAILED Say which server/)
  assert.deepEqual([readFileSync(file, 'utf8'), existsSync(`${file}.lock`), roles().length], [before, false, 1])
  // The steward finds it all when it starts again.
  const again = await start()
  assert.deepEqual([total(1, again), again.book.of(one)!.tier], [120, 'Builder'])
  // Somebody asks to be forgotten: their line, their posts and their reactions go, and so does the role.
  const theirs = post(1),
    other = post(2)
  react(2, theirs)
  react(1, other)
  react(3, other)
  await heard(again)
  assert.deepEqual([again.book.posts.size, again.book.posts.get(other)!.liked.length], [2, 2])
  assert.equal(
    await tool(['points', 'forget', one], { ...keys, token: noToken }),
    [`${one} is out of the file, with their posts and reactions`, 'Took the role Builder'].join('\n'),
  )
  assert.deepEqual([again.book.of(one), [...again.book.posts.keys()]], [undefined, [other]])
  assert.deepEqual(again.book.posts.get(other)!.liked, [person(3)])
  assert.ok(!readFileSync(file, 'utf8').includes(one), 'and the file on the disk has nothing of them')
  assert.equal(await tool(['points', 'forget', one], { ...keys, token: noToken }), `${one} was not in the file`)
  assert.match(await tool(['points', 'forget', 'them']), /FAILED points forget takes a member’s id/)
  await until(() => roles().length === 3, 'the roles')
  assert.deepEqual(roles().sort(), ['+Apprentice 02', '+Builder 01', '-Builder 01'])
})
test('sync makes every tier and role follow its total, and with --dry only says what it would do', async t => {
  const { p, s, tool, keys, dir, file, roles, role, holds, start, game, heard, said } = await yard(t, {
      rules: () => {},
      // A bot that somebody gave a role of the ladder. It is left alone.
      server: p =>
        p.members.push({ user: { id: person(30), bot: true }, roles: [p.roles.find(r => r.name === 'Engineer')!.id] }),
    }),
    [one, two, three] = [person(1), person(2), person(3)]
  game(3, [])
  await tool(['points', 'give', one, '150', 'early help'])
  await heard()
  await until(() => roles().length === 2, 'the roles')
  await s.stop()
  // The thresholds are raised. Somebody was given a tier's role by hand, and somebody lost theirs.
  const r = readRules(RULES_FILE)
  r.tiers.find(x => x.role === 'Builder')!.from = 200
  writeFileSync(join(dir, 'rules.json'), JSON.stringify(r))
  p.members[1].roles = [role('Maker'), role('Yardmaster')]
  p.members[2].roles = []
  const changes = p.changes.length,
    before = readFileSync(file, 'utf8'),
    dry = await tool(['points', 'sync', '--dry'])
  assert.equal(
    dry,
    [
      `${one}: Builder would become Apprentice, with 150 points`,
      `${one}: would give Apprentice, take Builder`,
      `${two}: would take Yardmaster`,
      `${three}: would give Apprentice`,
      '4 changes would be made, with 9 members looked at',
    ].join('\n'),
  )
  assert.deepEqual([p.changes.length, readFileSync(file, 'utf8')], [changes, before], 'and nothing was changed')
  const done = await tool(['points', 'sync'])
  assert.equal(
    done,
    [
      `${one}: Builder becomes Apprentice, with 150 points`,
      `${one}: Gave the role Apprentice. Took the role Builder`,
      `${two}: Took the role Yardmaster`,
      `${three}: Gave the role Apprentice`,
      '4 changes made, with 9 members looked at',
    ].join('\n'),
  )
  assert.deepEqual([holds(1), holds(2), holds(3)], [[role('Apprentice')], [role('Maker')], [role('Apprentice')]])
  assert.match(readFileSync(file, 'utf8'), new RegExp(`"${one}",150,[^\\]]*\\],"Apprentice"`))
  assert.equal(await tool(['points', 'sync']), 'Every tier and role fits its total, with 9 members looked at')
  assert.equal(said().length, 2, 'sync announces nothing')
  const ladder = new Set(LADDER.map(role))
  assert.ok(p.requests.filter(q => /\/roles\/\d+$/.test(q.path)).every(q => ladder.has(q.path.split('/').at(-1)!)))
  // A steward that runs does the same when it is asked.
  const again = await start()
  p.members[2].roles = [role('Builder')]
  assert.equal(
    await tool(['points', 'sync'], { ...keys, token: noToken }),
    [`${three}: Gave the role Apprentice. Took the role Builder`, '1 change made, with 9 members looked at'].join('\n'),
  )
  assert.equal(again.count.byHand, 1)
})
