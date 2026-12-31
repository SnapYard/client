// What Wren asks for at the hoist.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Resident } from '../src/core/people.ts'
import { LASTS } from '../src/core/puzzles/rig.ts'
import { run } from './help.ts'
import { alone, lay, pull, RAISES, rock, SHORT, SHUTTER } from './rigs.ts'

test('Wren asks for the shutter to be raised, says what a wrong try means, and is gone back to once it is up', () => {
  const s = alone(),
    wren = new Resident(s.terrain.offshore[0], rock.people![0], undefined, key => s.puzzles.of(key)),
    quest = wren.quest!,
    spec = rock.people![0].quest!
  assert.deepEqual([quest.state, quest.puzzle?.key, quest.puzzle?.rig?.key], ['offer', SHUTTER, SHUTTER])
  assert.ok(quest.accept())
  assert.deepEqual([quest.state, quest.stuck, quest.helping], ['helping', false, spec.helping])
  // The right pieces alone are nothing to her: the lever is.
  lay(s, SHUTTER, RAISES)
  run(s, 0.5)
  assert.deepEqual([quest.state, quest.stuck], ['helping', false])
  lay(s, SHUTTER, SHORT)
  assert.equal(pull(s, SHUTTER), '')
  assert.deepEqual([quest.state, quest.stuck, quest.helping], ['helping', true, spec.stuck])
  run(s, LASTS.short + 0.1)
  lay(s, SHUTTER, RAISES)
  assert.equal(pull(s, SHUTTER), '')
  assert.deepEqual([quest.state, quest.stuck, quest.says], ['ready', false, 'ready'])
  assert.equal(quest.cheer, 'The shutter is open! · Return to Rigger Wren')
  assert.ok(quest.collect())
  assert.equal(quest.state, 'done')
  // What she says fits what is heard and what is shown.
  for (const line of [spec.offer, spec.helping, spec.stuck!, spec.ready, spec.finished!])
    assert.ok(line.length <= 90, `${line.length} letters: ${line}`)
  assert.ok(spec.title.length <= 30)
})
