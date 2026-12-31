import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Book } from '../discord/points/book.ts'
import { GRACE } from '../discord/points/leaving.ts'
import { ME } from './discord/pretend.ts'
import { person, yard } from './discord/yard.ts'
import { until } from './relays.ts'

const MINUTE = 60_000,
  DAY = 86_400_000

const SURE = { data: { name: 'forget', options: [{ name: 'sure', type: 5, value: true }] } }
test('/forget takes out everything about whoever asks, and they are not counted again until they say /count', async t => {
  const { p, s, clock, heard, game, post, react, voice, use, tool, total, roles, holds, file, start } = await yard(t)
  game(1, [2])
  const mine = post(1),
    theirs = post(2)
  react(1, theirs)
  react(2, mine)
  await tool(['points', 'give', person(2), '5', 'kind', '--by', person(1)])
  await heard()
  await until(() => holds(1).length === 1 && holds(2).length === 1, 'the roles')
  const before = total(2)
  // Without the answer that it takes nothing goes, and nobody is named but whoever asks.
  assert.match(JSON.stringify((await use(1, 'forget'))[0].body), /Nothing was removed/)
  assert.ok(total(1))
  const [{ body }] = await use(1, 'forget', SURE),
    { data } = body as { data: { content: string; flags: number } }
  assert.equal(data.flags, 64, 'only they see it')
  assert.match(data.content, /everything else I kept about you are removed/)
  const kept = JSON.parse(readFileSync(file, 'utf8')) as object
  assert.ok(!JSON.stringify({ ...kept, uncounted: [] }).includes(person(1)), 'it is off the disk when they are told')
  assert.deepEqual((kept as { uncounted: string[] }).uncounted, [person(1)], 'but for the number that says so')
  assert.equal(total(2), before, 'nobody else loses anything')
  await until(() => !holds(1).length, 'the role to go')
  // They go on taking part, also after the steward has been started again, and nothing is written down.
  await s.stop()
  const again = await start(),
    text = readFileSync(file, 'utf8')
  game(1, [])
  game(null, [1])
  post(1)
  react(1, theirs)
  voice(1)
  voice(2)
  await heard(again)
  for (let i = 0; i < 10; i++) {
    clock.now += MINUTE
    again.minute()
  }
  assert.equal(again.book.of(person(1)), undefined)
  assert.equal(total(2, again), before + 2, 'who is not counted is company all the same')
  assert.match(await tool(['points', 'give', person(1), '5', 'x']), /FAILED They asked not to be counted/)
  assert.match(JSON.stringify((await use(1, 'rank'))[0].body), /You are not counted, as you asked/)
  assert.match(await tool(['points', 'forget', person(1)]), /They asked not to be counted, and that stays/)
  await again.book.save()
  const now = JSON.parse(readFileSync(file, 'utf8')) as { posts: unknown }
  assert.deepEqual(now.posts, (JSON.parse(text) as { posts: unknown }).posts)
  assert.equal(readFileSync(file, 'utf8').split(person(1)).length, 2, 'their number is there once')
  // Until they want to be counted.
  assert.match(JSON.stringify((await use(1, 'count'))[0].body), /counted from now on, beginning at nothing/)
  assert.match(JSON.stringify((await use(1, 'count'))[0].body), /counted already/)
  assert.ok(!readFileSync(file, 'utf8').includes('uncounted'))
  game(1, [])
  await heard(again)
  assert.equal(total(1, again), 30)
  assert.ok(roles().includes('-Apprentice 01'))
  assert.ok(!p.requests.some(q => q.path.includes(`/members/${person(2)}/roles`) && q.method === 'DELETE'))
})
test('who has left the server is forgotten after a while, unless they come back or the list is not whole', async t => {
  const { p, s, clock, heard, game, notes, start, file } = await yard(t, {
      server: p => p.members.push({ user: { id: ME, bot: true }, roles: [] }),
    }),
    gone = (n: number) => s.book.of(person(n))?.gone,
    today = async () => {
      s.minute()
      await until(() => p.asked('GET', /members\?/).length === looks + 1, 'a look at the members')
      looks++
      await heard()
    },
    away = (n: number) =>
      p.members.splice(
        p.members.findIndex(m => (m.user as { id: string }).id === person(n)),
        1,
      )[0]
  let looks = p.asked('GET', /members\?/).length
  assert.equal(looks, 1, 'it looks when it starts')
  game(1, [2, 3])
  await heard()
  away(1)
  const two = away(2)
  s.minute()
  assert.equal(gone(1), undefined, 'and then once a day')
  clock.now += DAY
  await today()
  await until(() => gone(1) && gone(2), 'the mark')
  assert.equal(gone(3), undefined)
  await s.book.save()
  assert.equal((await Book.read(file)).of(person(1))!.gone, gone(1), 'the mark outlives a restart')
  p.members.push(two)
  clock.now += (GRACE - 1) * DAY
  await today()
  await until(() => gone(2) === undefined, 'the mark to go from who came back')
  assert.ok(s.book.of(person(1)), 'not yet')
  // A list that cannot be had, or that lacks the bot itself, says nothing about anybody.
  clock.now += DAY
  const bot = p.members.findIndex(m => (m.user as { id: string }).id === ME),
    [me] = p.members.splice(bot, 1)
  await today()
  await until(() => notes.some(n => /It could not be seen who has left/.test(n)), 'it to say so')
  assert.ok(s.book.of(person(1)))
  p.members.push(me)
  await s.stop()
  const again = await start()
  await until(() => !again.book.of(person(1)), 'them to be forgotten')
  assert.ok(again.book.of(person(2)) && again.book.of(person(3)))
})
