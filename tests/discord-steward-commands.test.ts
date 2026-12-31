// The steward’s own commands: /rank, /top and /points.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME } from './discord/pretend.ts'
import { DAY, person, yard } from './discord/yard.ts'
import { until } from './relays.ts'

test('/rank is for whoever asks, /top names the ten highest without calling anybody, and /points is the rules', async t => {
  const { p, s, heard, game, post, use, clock, channel } = await yard(t, {
    rules: r => {
      r.events = [{ name: 'Launch week', from: '2027-01-12', to: '2027-01-12', times: 2 }]
    },
  })
  const nobody = (await use(3, 'rank'))[0].body as { type: number; data: { content: string; flags: number } }
  assert.deepEqual([nobody.type, nobody.data.flags], [4, 64])
  assert.match(nobody.data.content, /You have no points yet/)
  game(1, [2])
  post(1)
  await heard()
  const [{ body }] = await use(1, 'rank'),
    { data } = body as { data: { content: string; flags: number; allowed_mentions: unknown } }
  assert.equal(data.flags, 64, 'only they see it')
  assert.equal(
    data.content,
    'You have **65** points and hold **Apprentice**.\n35 more for **Builder**.\n1 day in a row. 3 in a row give +20.',
  )
  assert.deepEqual(data.allowed_mentions, { parse: [] })
  clock.now += 2 * DAY
  assert.match(
    JSON.stringify((await use(1, 'rank'))[0].body),
    /No days in a row right now[^]*Launch week\*\* is on[^]*2 times/,
  )

  // Names can be anything. They are written plainly, and those who have left are not listed.
  p.members[1].nick = '@everyone **loud** <@&1> https://x.example'
  for (let n = 3; n <= 14; n++) s.book.enroll(person(n))!.total = 1000 + n
  p.members.push({ user: { id: person(14), username: 'fourteen' }, roles: [] })
  const top = await use(2, 'top'),
    [first, edit] = top
  assert.deepEqual(first.body, { type: 5 }, 'for everybody to see')
  const lines = String(edit.body.content).split('\n')
  assert.equal(lines[0], '**Most points**')
  assert.deepEqual(lines.slice(1, 4), ['1. fourteen: 1,014', '2. Name 8: 1,008', '3. Name 7: 1,007'])
  assert.equal(lines.length, 1 + 9, 'the seven who are in the server and have a thousand, then 1, 2 and nobody else')
  assert.equal(lines[8], '8. Name 1: 65, Apprentice')
  assert.equal(lines[9], '9. \\@everyone \\*\\*loud\\*\\* \\<\\@\\&1\\> https\\:\\/\\/x\\.example: 5, Apprentice')
  assert.deepEqual(edit.body.allowed_mentions, { parse: [] })
  assert.ok(!/<@\d/.test(String(edit.body.content)), 'nobody is mentioned')
  assert.ok(
    top.every(q => !q.headers.authorization),
    'an answer does not need the token',
  )
  const asked = p.asked('GET', /members\/\d+$/).length
  await use(2, 'top')
  assert.equal(p.asked('GET', /members\/\d+$/).length, asked, 'names are remembered for a while')

  const [{ body: about }] = await use(4, 'points'),
    text = (about as { data: { content: string; flags: number } }).data
  assert.equal(text.flags, 64)
  for (const w of [
    '`/play`: 10, and at most 30 a day',
    `A post in <#${channel('show-your-builds')}>: 15`,
    'Apprentice from 1, Builder from 100',
    '**Now: Launch week.** Everything you earn counts 2 times, until <t:',
  ])
    assert.ok(text.content.includes(w), `${w}\n${text.content}`)
  assert.ok(!text.content.includes('/link'), 'what it cannot see is not promised')
  assert.match(JSON.stringify((await use(4, 'dance'))[0].body), /don’t know that command/)
  p.before = q => (q.path.startsWith('/interactions') ? { status: 500, body: {} } : undefined)
  p.tell('INTERACTION_CREATE', { id: p.id(), token: 'broken', type: 2, guild_id: HOME, data: { name: 'rank' } })
  await until(() => s.answers.count.failed === 1, 'a fault to be counted')
})
