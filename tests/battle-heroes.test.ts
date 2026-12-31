// Who the heroes are, what each is needed for, and who plays which.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { act } from '../src/core/act.ts'
import type { Battle, Fighter } from '../src/core/battle.ts'
import { HEROES, type HeroId, heroOf } from '../src/core/heroes.ts'
import type { FoeId } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { alone } from './alone.ts'

await RAPIER.init()

test('there is always one of each hero, and nobody can take a taken one', () => {
  const sim = new Sim(RAPIER, new Terrain('training-ground')),
    b = sim.battle!
  assert.deepEqual(
    b.heroes.map(h => h.hero!.id),
    HEROES.map(h => h.id),
  )
  b.choose('wizard')
  assert.equal(b.of(0)!.hero!.id, 'wizard')
  assert.equal(b.names[3], 'Wizard')
  assert.ok(!b.choose('wizard', 2))
  assert.ok(b.choose('rogue', 2))
  b.choose('ranger')
  assert.ok(b.choose('wizard', 3))
  assert.equal(new Set(b.heroes.map(h => h.body)).size, 4, 'a figure each')
  assert.equal(b.of(0)!.body, sim.character)
  assert.ok(act(sim, { id: 0, pos: sim.character.pos, seat: null, here: true }, { do: 'undo' }).why, 'no building')
})
test('each hero is needed for something', () => {
  const take = (id: HeroId, foe: FoeId, set?: (f: Fighter, b: Battle) => void, heavy = false, far = false) => {
    const { b, me, dummy } = alone(id),
      f = dummy(foe, 3)
    set?.(f, b)
    b.hurt(f, me, 20, { heavy, far })
    return f.max - f.health
  }
  const ward = (f: Fighter) => {
    f.ward = true
  }
  for (const id of ['berserker', 'ranger', 'wizard'] as const)
    assert.ok(take('rogue', 'ogre', ward) > take(id, 'ogre', ward) * 3, `ward ${id}`)
  assert.ok(take('wizard', 'troll') > take('ranger', 'troll') * 2, 'stone')
  assert.ok(take('ranger', 'bat', undefined, false, true) > take('wizard', 'bat', undefined, false, true) * 3, 'bats')
  const { sim, b, me, dummy } = alone('berserker'),
    t = dummy('troll', 3)
  b.hurt(t, me, 20, { heavy: true })
  assert.ok(!b.on(t, 'crack'))
  b.hurt(t, me, 20, { heavy: true })
  assert.ok(b.on(t, 'crack'))
  const was = t.health
  b.hurt(t, me, 20)
  assert.equal(was - t.health, 20, 'cracked, so anyone can hurt it')
  const s = dummy('shaman', 6),
    g = dummy('goblin', 8)
  for (let i = 0; i < 20; i++) sim.step()
  assert.ok(g.ward && s.ward, 'a shaman wards itself and its friends')
})
test('every hero wears what was written for them', () => {
  for (const h of HEROES) {
    const [item] = h.look.held
    assert.equal(
      item,
      { rogue: 'longknives', berserker: 'titanaxe', ranger: 'hunter', wizard: 'staff', raider: 'broad' }[h.id],
    )
  }
  const w = heroOf('wizard')
  assert.equal(w.name, 'Wizard')
  assert.deepEqual([w.look.beard[0], w.look.beard[1], w.look.hair[1]], ['long', 'snow', 'snow'])
})
