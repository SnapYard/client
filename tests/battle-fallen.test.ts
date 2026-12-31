// Somebody who is down: how long it takes to help them up, and that it is over when everybody is.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { HELP } from '../src/core/battle.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { alone } from './alone.ts'

await RAPIER.init()

test('a friend can help somebody up, and everybody down is the end', () => {
  const sim = new Sim(RAPIER, new Terrain('training-ground')),
    b = sim.battle!
  b.choose('wizard')
  b.start()
  b.phase = 'wave'
  b.coming = ['goblin']
  ;(b as unknown as { spawnIn: number }).spawnIn = 1e9
  const [r, k] = b.heroes
  r.health = 1
  b.hurt(r, null, 50)
  assert.ok(r.down)
  for (let i = 0; i < 120 * 12 && r.down; i++) sim.step()
  assert.ok(!r.down, 'a bot helped')
  assert.ok(b.heroes.some(h => h.saved))
  void k
  for (const h of b.heroes) {
    h.until.safe = 0
    h.health = 1
    b.hurt(h, null, 999)
  }
  sim.step()
  assert.equal(b.phase, 'lost')
  b.start()
  assert.equal(b.phase, 'rest')
  assert.ok(b.heroes.every(h => h.health === h.max))
})
test('helping a friend up takes as long as the timer says, and only from where the prompt shows', () => {
  const { b, me, run } = alone('ranger'),
    o = b.heroes.find(h => h !== me)!,
    by = (d: number) => {
      o.body!.teleport(me.pos.clone().add(new Vector3(d, 0.05, 0)))
      run(0.1)
    }
  by(2.8)
  assert.equal(b.fallen(me), null)
  me.intent.help = true
  run(0.5)
  assert.equal(o.help, 0, 'too far')
  by(1.5)
  assert.equal(b.fallen(me), o)
  const was = o.help
  run(1)
  assert.ok(Math.abs(o.help - was - 1 / HELP.time) < 0.03, `${o.help - was}`)
  me.intent.help = false
  const k = o.help
  run(0.4)
  assert.ok(o.help > 0 && o.help < k, 'slips back when you let go')
  me.intent.help = true
  run(HELP.time)
  assert.ok(!o.down)
  assert.equal(me.saved, 1)
})
