// What earns points on the Discord server, what earns none, and how much a day.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { LIKES } from '../discord/points/book.ts'
import { HOME, PLAYER } from './discord/pretend.ts'
import { DAY, MINUTE, OTHER, person, VOICE, yard } from './discord/yard.ts'
import { until } from './relays.ts'

test('a game gives its starter and those who were called their points, a role and a line that calls nobody', async t => {
  const { p, heard, game, total, roles, said, s } = await yard(t)
  // As Discord tells it of an answer to /play: who used the command, and whom the message mentions.
  game(1, [2, 3])
  await heard()
  assert.deepEqual([total(1), total(2), total(3)], [10 + 20, 5, 5], 'the first game that somebody starts gives 20 more')
  await until(() => roles().length === 3, 'the roles')
  assert.deepEqual(roles().sort(), ['+Apprentice 01', '+Apprentice 02', '+Apprentice 03'])
  await until(() => said().length === 3, 'the lines')
  assert.deepEqual(
    said().sort(),
    [1, 2, 3].map(n => `<@${person(n)}> has reached **Apprentice**.`),
  )
  assert.ok(p.asked('POST', /messages$/).every(q => JSON.stringify(q.body.allowed_mentions) === '{"parse":[]}'))
  assert.ok(
    p.changes.filter(q => /roles/.test(q.path)).every(q => q.headers['x-audit-log-reason'] === 'Snapyard%20tiers'),
  )
  // As the play bot posts in a voice channel's chat today: Discord does not say who used the command, so all were called.
  game(null, [1, 2, 3, 4])
  await heard()
  assert.deepEqual([total(1), total(2), total(3), total(4)], [35, 10, 10, 5])
  // If the play bot names the starter in the message's nonce, that is the starter.
  game(null, [4, 5], { nonce: person(4) })
  game(null, [6], { nonce: person(7) })
  await heard()
  assert.deepEqual(
    [total(4), total(5), total(6), total(7)],
    [5 + 30, 5, 5, 0],
    'a nonce that names nobody in it is not believed',
  )
  // Something after a dot makes each nonce another, which is still the starter's.
  game(null, [7, 6], { nonce: `${person(7)}.a1` })
  await heard()
  assert.deepEqual([total(6), total(7)], [10, 30])
  // An answer in place mentions nobody. Whoever is mentioned and is a bot earns nothing.
  game(5, [])
  game(null, [8], { mentions: [{ id: person(8), bot: true }] })
  // Not the play bot's, and not about /play.
  game(6, [7], { author: { id: person(8) }, application_id: undefined })
  game(6, [7], { interaction: { name: 'snapyard' } })
  await heard()
  assert.deepEqual([total(5), total(6), total(7), total(8)], [5 + 30, 10, 30, 0])
  assert.ok(!s.counts().match(/\d{17}|Name/), 'its counts name nobody')
})
test('ten minutes in a voice channel with somebody else earn points, and nothing alone or beside a bot', async t => {
  const { p, s, clock, heard, voice, total } = await yard(t, {
      server: p => {
        p.servers = [
          {
            id: HOME,
            voice_states: [1, 2, 9].map(n => ({ channel_id: n === 9 ? p.channels[3].id : VOICE, user_id: person(n) })),
            members: [1, 2, 9].map(n => ({ user: { id: person(n), bot: n === 9 } })),
          },
        ]
      },
    }),
    pass = (minutes: number) => {
      for (let i = 0; i < minutes; i++) {
        clock.now += MINUTE
        s.minute()
      }
    },
    two = p.channels[3].id
  // 3 is alone with a bot in the other channel.
  voice(3, two)
  await heard()
  pass(9)
  assert.deepEqual([total(1), total(2), total(3)], [0, 0, 0])
  pass(1)
  assert.deepEqual([total(1), total(2), total(3), total(9)], [2, 2, 0, 0])
  // Somebody leaves after five more minutes, and the one who stays is alone.
  pass(5)
  voice(2, null)
  await heard()
  pass(30)
  assert.deepEqual([total(1), total(2)], [2, 2])
  // 3 comes over. Each goes on from the minutes that they had.
  voice(3, VOICE)
  await heard()
  pass(5)
  assert.deepEqual([total(1), total(3)], [4, 0])
  pass(5)
  assert.deepEqual([total(1), total(3)], [4, 2])
  // A gap that nobody watched counts for nobody, and neither does a line that is down.
  clock.now += 3 * 60 * MINUTE
  s.minute()
  assert.deepEqual([total(1), total(3)], [4, 2])
  // No more than the day gives, however long they stay. After midnight UTC it is another day, and the second of a streak.
  pass(300)
  assert.deepEqual([total(1), total(3)], [24, 24])
  assert.equal(s.book.of(person(1))!.streak, 1)
  // Five hours on it is 00:55. The ten minutes that end at midnight count for the new day.
  pass(240)
  assert.deepEqual([total(1), s.book.of(person(1))!.streak], [24 + 12, 2])
  assert.equal(p.asked('GET', /voice/).length, 0)
})
test('a post where builds are shown counts twice a day, and each person who reacts to it once', async t => {
  const { p, s, clock, heard, post, react, total, channel, start } = await yard(t)
  const first = post(1)
  post(1)
  post(1)
  // An answer to somebody, a notice, a bot, a webhook and another channel are not builds.
  post(2, { type: 19, message_reference: { message_id: first } })
  post(2, { type: 18 })
  post(2, { author: { id: person(2), bot: true } })
  post(2, { webhook_id: '1' })
  post(2, { channel_id: channel('talk') })
  post(2, { guild_id: OTHER })
  await heard()
  assert.deepEqual([total(1), total(2)], [15 + 20 + 15, 0])
  assert.equal(s.book.posts.size, 3)
  react(2, first)
  react(2, first, { emoji: { id: null, name: '🔧' } })
  react(3, first)
  // Their own, a bot's, one that does not say who, one in another channel and one to a message that is not a post.
  react(1, first)
  react(4, first, { member: { user: { id: person(4), bot: true } } })
  react(5, first, { member: undefined })
  react(6, first, { channel_id: channel('talk') })
  react(7, person(77))
  await heard()
  assert.equal(total(1), 50 + 2 + 2)
  assert.deepEqual(s.book.posts.get(first)!.liked, [person(2), person(3)])
  // Counted once, after the steward has stopped and started as well.
  await s.stop()
  const again = await start()
  react(2, first)
  react(3, first)
  react(4, first)
  await heard(again)
  assert.equal(total(1, again), 54 + 2)
  // The next day two more posts count. A reaction to a post that is too old, or deleted, does not.
  clock.now += DAY
  const next = post(1)
  await heard(again)
  assert.equal(total(1, again), 56 + 15)
  p.tell('MESSAGE_DELETE', { id: next, channel_id: channel('show-your-builds'), guild_id: HOME })
  react(5, next)
  clock.now += 30 * DAY
  react(5, first)
  await heard(again)
  assert.equal(total(1, again), 71)
  assert.ok(!again.book.posts.has(next))
})
test('bots, other servers and the play bot itself earn nothing', async t => {
  const { p, s, heard, post, react, game, voice, total, use, roles } = await yard(t),
    elsewhere = { guild_id: OTHER }
  p.tell('GUILD_CREATE', {
    id: OTHER,
    voice_states: [1, 2].map(n => ({ channel_id: VOICE, user_id: person(n) })),
    members: [1, 2].map(n => ({ user: { id: person(n) } })),
  })
  game(1, [2], elsewhere)
  const there = post(1, elsewhere)
  react(2, there, elsewhere)
  voice(3, VOICE, false)
  p.tell('VOICE_STATE_UPDATE', {
    ...elsewhere,
    channel_id: VOICE,
    user_id: person(4),
    member: { user: { id: person(4) } },
  })
  p.tell('INTERACTION_CREATE', { id: p.id(), token: 'elsewhere', type: 2, ...elsewhere, data: { name: 'rank' } })
  p.tell('GUILD_DELETE', { id: OTHER })
  // In its own server: a bot posts, a bot reacts, a bot is called and a bot sits in voice.
  const mine = post(1)
  post(8, { author: { id: person(8), bot: true } })
  react(8, mine, { member: { user: { id: person(8), bot: true } } })
  game(1, [], { mentions: [{ id: PLAYER, bot: true }] })
  voice(8, VOICE, true)
  // Nonsense does no harm.
  for (const d of [
    {},
    { guild_id: HOME },
    { guild_id: HOME, id: 'x', author: { id: 'y' } },
    { guild_id: HOME, author: null },
  ])
    for (const type of [
      'MESSAGE_CREATE',
      'MESSAGE_REACTION_ADD',
      'MESSAGE_DELETE',
      'MESSAGE_DELETE_BULK',
      'VOICE_STATE_UPDATE',
    ])
      p.tell(type, d)
  await heard()
  assert.equal(s.voices.size, 1, 'it knows of one server')
  assert.deepEqual(
    [1, 2, 3, 4, 8].map(n => total(n)),
    [35 + 30, 0, 0, 0, 0],
  )
  assert.equal(s.book.size, 1)
  assert.equal(p.requests.filter(q => q.path.includes('elsewhere')).length, 0)
  await until(() => roles().length === 1, 'the one role')
  assert.match(JSON.stringify((await use(1, 'rank'))[0].body), /You have \*\*65\*\* points/)
})
test('a storm of events stays within the day’s limits, and asks little of Discord', async t => {
  const { p, s, heard, post, react, game, voice, total, roles, said, file, channel } = await yard(t)
  for (let i = 0; i < 200; i++) game(1, [2, 3])
  const posts = Array.from({ length: 60 }, () => post(4))
  for (let i = 0; i < 300; i++) react(5, posts[0])
  for (let i = 0; i < 400; i++)
    p.tell('MESSAGE_REACTION_ADD', {
      guild_id: HOME,
      channel_id: channel('show-your-builds'),
      message_id: posts[1],
      user_id: `41${String(i).padStart(16, '0')}`,
      member: { user: { id: `41${String(i).padStart(16, '0')}` }, roles: [] },
    })
  for (let i = 0; i < 300; i++) voice(6 + (i % 2), i % 3 ? VOICE : null)
  await heard()
  const r = s.rules.earn
  assert.deepEqual(
    [total(1), total(2), total(3), total(4)],
    [r.play.daily + 20, r.joined.daily, r.joined.daily, r.shown.daily + 20 + r.liked.daily],
  )
  assert.deepEqual([total(5), total(6), total(7)], [0, 0, 0])
  assert.equal(s.book.posts.size, 60)
  assert.equal(s.book.posts.get(posts[1])!.liked.length, LIKES, 'no more are remembered for one post than this')
  assert.equal(s.book.size, 4)
  await until(() => roles().length === 4 && said().length === 4, 'four roles and four lines')
  await new Promise(done => setTimeout(done, 100))
  assert.deepEqual([roles().length, said().length], [4, 4], 'one role and one line for each, however much they did')
  assert.ok(p.requests.length < 40, `${p.requests.length} requests`)
  await s.stop()
  assert.ok(readFileSync(file, 'utf8').length < 12_000)
})
test('connecting a Snapyard account counts once, when the steward is shown the play bot’s file, which it only reads', async t => {
  const { p, s, heard, game, total, links, use, notes } = await yard(t, {
      links: [[person(2), 'account-2', 'Brick', 1]],
    }),
    write = (who: number[]) =>
      writeFileSync(links, JSON.stringify({ links: who.map(n => [person(n), `account-${n}`, 'Brick', n]) }))
  // What the play bot is writing at this moment is not the steward's to touch.
  writeFileSync(`${links}.new`, 'half')
  game(1, [2])
  await heard()
  assert.deepEqual([total(1), total(2)], [30, 5 + 50])
  // Somebody who is known here connects later, and somebody who is not known yet.
  write([1, 2, 3])
  s.minute()
  await until(() => total(1) === 80, 'the bonus')
  assert.equal(total(3), 0, 'nobody is counted before they are seen in the server')
  assert.match(JSON.stringify((await use(3, 'rank'))[0].body), /You have \*\*50\*\* points and hold \*\*Apprentice\*\*/)
  // Disconnecting and connecting again gives nothing more.
  write([2])
  s.minute()
  write([1, 2, 3])
  s.minute()
  game(null, [1, 2, 3])
  await heard()
  assert.deepEqual([total(1), total(2), total(3)], [85, 60, 55])
  assert.match(JSON.stringify((await use(1, 'points'))[0].body), /Connecting your Snapyard account with `\/link`: \+50/)
  // A file that cannot be read is said once, and what was given stays.
  writeFileSync(links, '{')
  s.minute()
  await until(() => notes.some(n => /connected accounts could not be read/.test(n)), 'it to say so')
  s.minute()
  await heard()
  assert.equal(notes.filter(n => /connected accounts could not be read/.test(n)).length, 1)
  assert.deepEqual([readFileSync(links, 'utf8'), readFileSync(`${links}.new`, 'utf8')], ['{', 'half'])
  assert.equal(p.changes.filter(q => /links/.test(q.path)).length, 0)
})
