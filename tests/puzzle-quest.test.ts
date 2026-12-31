// Sahra’s quest about the temple’s wall.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act } from '../src/core/act.ts'
import { Resident } from '../src/core/people.ts'
import { click, fill, fresh, missing, STUDS, temple, visitor } from './sun-wall.ts'

test('Sahra asks, counts what is still dark but never what is wrong, and thanks each visitor once', () => {
  const sim = fresh(),
    [o] = sim.terrain.offshore,
    known = new Set<string>(),
    meet = () =>
      new Resident(
        o,
        temple.people![0],
        k => known.has(k),
        k => sim.puzzles.of(k),
      ),
    who = meet(),
    quest = who.quest!
  assert.ok(Math.abs(who.body.pos.y - 16.26) < 0.01, 'stands on the floor of the temple')
  assert.deepEqual([quest.state, quest.rings.length, who.spec.quest!.rings.length], ['offer', 0, 0])
  assert.ok(!quest.collect() && quest.accept())
  known.add(quest.keys.taken)
  assert.equal(quest.state, 'helping')
  // In squares, as the tiles are: four studs to each.
  assert.match(quest.helping, new RegExp(`Dark squares: ${STUDS / 4}\\.$`))
  const [last, ...rest] = missing()
  fill(sim, rest)
  assert.match(quest.helping, /: 1\.$/)
  assert.equal(meet().quest!.state, 'helping')
  // A wrong color covers studs as well as a right one, so nobody can find it by asking.
  const wrong = act(sim, visitor, click(sim, last[0], 'Red', last[2], last[3])).parts![0]
  sim.step()
  assert.ok(quest.stuck && quest.left === 0 && quest.state === 'helping')
  assert.equal(quest.helping, temple.people![0].quest!.stuck)
  assert.doesNotMatch(quest.helping, /\d|\{/)
  assert.equal(act(sim, visitor, { do: 'remove', id: wrong.id }).why, '')
  sim.step()
  assert.deepEqual([quest.stuck, quest.left], [false, 1])
  fill(sim, [last])
  assert.deepEqual([quest.state, quest.left], ['ready', 0])
  assert.ok(quest.collect() && !quest.collect())
  known.add(quest.keys.reward)
  assert.deepEqual([quest.state, meet().quest!.state], ['done', 'done'])
})
