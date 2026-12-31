// The roles that the steward gives and takes as members rise.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME } from './discord/pretend.ts'
import { DAY, LADDER, MINUTE, person, yard } from './discord/yard.ts'
import { until } from './relays.ts'

test('a member holds the role of their tier and no other of the ladder, and no other role is ever touched', async t => {
  const { p, s, heard, post, game, total, roles, role, holds, clock, notes, use } = await yard(t, {
    rules: r => {
      r.tiers = [
        { role: 'Yardmaster', from: 110 },
        { role: 'Architect', from: 90 },
        { role: 'Engineer', from: 80 },
        { role: 'Builder', from: 40 },
        { role: 'Apprentice', from: 1 },
      ]
    },
    server: p => {
      // The owner has not dragged the bot's role above this one, and that one was never made.
      p.roles.find(r => r.name === 'Engineer')!.position = 11
      p.roles.splice(
        p.roles.findIndex(r => r.name === 'Yardmaster'),
        1,
      )
      p.members[0].roles = [p.roles.find(r => r.name === 'Maker')!.id]
    },
  })
  assert.equal(notes.filter(n => /The role Engineer does not stand below the bot’s own/.test(n)).length, 1)
  assert.equal(notes.filter(n => /There is no role called Yardmaster/.test(n)).length, 1)
  game(1, [])
  await heard()
  await until(() => roles().length === 1, 'Apprentice')
  post(1)
  await heard()
  assert.equal(total(1), 30 + 35)
  await until(() => roles().length === 3, 'Builder for Apprentice')
  assert.deepEqual(roles(), ['+Apprentice 01', '+Builder 01', '-Apprentice 01'])
  assert.deepEqual(holds(1), [role('Maker'), role('Builder')])
  // The tier that the bot cannot give is counted all the same, and the role that they have stays.
  clock.now += DAY
  post(1)
  game(1, [])
  await heard()
  assert.deepEqual([total(1), s.book.of(person(1))!.tier], [65 + 15 + 10, 'Architect'])
  await until(() => roles().length === 5, 'Architect')
  assert.deepEqual(roles().slice(3), ['+Architect 01', '-Builder 01'])
  // A role that somebody else gave or took is put right when the member is next seen, but not at every turn.
  p.members[0].roles = [role('Maker'), role('Apprentice'), role('Builder')]
  await use(1, 'rank')
  await heard()
  assert.equal(roles().length, 5, 'not within ten minutes of the last time')
  clock.now += 11 * MINUTE
  await use(1, 'rank')
  await until(() => roles().length === 8, 'the ladder put right')
  assert.deepEqual(roles().slice(5).sort(), ['+Architect 01', '-Apprentice 01', '-Builder 01'])
  assert.deepEqual(holds(1), [role('Maker'), role('Architect')])
  // The owner drags the bot's role up and makes the missing one. From then on those are given too.
  p.roles.find(r => r.name === 'Engineer')!.position = 4
  p.roles.push({ id: p.id(), name: 'Yardmaster', position: 6, permissions: '0', managed: false })
  p.tell('GUILD_ROLE_UPDATE', { guild_id: HOME, role: {} })
  p.tell('GUILD_ROLE_CREATE', { guild_id: HOME, role: {} })
  await until(() => s.ladder.has(role('Yardmaster')), 'it to look at the roles again', 3000)
  clock.now += DAY
  game(1, [])
  post(1)
  await heard()
  assert.deepEqual(
    [total(1), s.book.of(person(1))!.tier],
    [90 + 10 + 20 + 15, 'Yardmaster'],
    'with 20 for three days in a row',
  )
  await until(() => roles().length === 10, 'Yardmaster')
  assert.deepEqual(holds(1), [role('Maker'), role('Yardmaster')])
  const ladder = new Set(LADDER.map(role))
  assert.ok(
    p.requests.filter(q => /\/roles\/\d+$/.test(q.path)).every(q => ladder.has(q.path.split('/').at(-1)!)),
    'every role that it ever gave or took is one of the ladder',
  )
  assert.equal(notes.filter(n => /does not stand below|There is no role/.test(n)).length, 2, 'each was said once')
  // Somebody who has left is counted, and nothing is said of the role that could not be given.
  p.members.splice(1, 1)
  game(2, [])
  await heard()
  await until(() => p.asked('GET', new RegExp(`members/${person(2)}$`)).length === 1, 'it to look for them')
  assert.equal(total(2), 30)
})
