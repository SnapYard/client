// Foes: that big ones strike back, and that all of them find their way.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import type { FoeId } from '../src/core/horde.ts'
import { alone } from './alone.ts'

test('a big foe strikes back however many hits it takes', () => {
  for (const id of ['ogre', 'troll', 'giant'] as const) {
    const { b, me, run } = alone('berserker'),
      f = b.spawn(id, new Vector3(me.pos.x, me.pos.y, me.pos.z - 5))
    let swings = 0,
      n = 0
    // Long enough for the slowest of them, which first has to walk up, to strike three times whatever the dice say.
    run(18, () => {
      me.health = me.max
      f.health = f.max
      f.until.stun = 0
      if (n++ % 40 === 0) b.hurt(f, me, 9)
      for (const e of b.news.splice(0)) if (e.type === 'swing' && e.who === f) swings++
    })
    assert.ok(swings >= 3 && swings <= 9, `${id} struck ${swings} times`)
  }
})
test('foes and bots find their way around the walls, banners and rails of the arena', () => {
  const { b, me, run } = alone('ranger'),
    [gate] = b.entrances!.gates,
    ids: FoeId[] = ['runt', 'goblin', 'brute', 'ogre', 'troll', 'giant']
  // Behind each wall, in the corner of a tower, and with a rail, a banner and a target in the way.
  const from = [
    [-20, -4],
    [20, -4],
    [-12, 4],
    [-14.9, 25],
    [14.9, 25],
    [10.84, 24],
    [-15, 28],
  ]
  gate.hold = 1e9
  run(2)
  for (const [x, z] of from)
    for (const id of ids) {
      const at = gate.world(x, 0, z)
      at.y = b.sim.terrain.heightAt(at.x, at.z)
      b.foes.length = 0
      const f = b.spawn(id, at)
      let near = false
      for (let i = 0; i < 120 * 35 && !near; i++) {
        me.health = me.max
        b.sim.step()
        near = Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z) < f.foe!.reach + 2
      }
      assert.ok(near, `${id} from ${x}, ${z} got to ${f.pos.x.toFixed(1)}, ${f.pos.z.toFixed(1)}`)
    }
  // And everybody goes around the end of the wall while the bars are down.
  b.foes.length = 0
  gate.hold = 0
  run(3)
  assert.equal(gate.open, 0)
  for (const [x, z] of [
    [0, -4],
    [-20, -4],
  ]) {
    const at = gate.world(x, 0, z)
    at.y = b.sim.terrain.heightAt(at.x, at.z)
    b.foes.length = 0
    for (const h of b.heroes) {
      b.heal(h)
      if (h !== me) h.body!.teleport(me.pos.clone().add(new Vector3(h.id, 0.2, 2)))
    }
    const f = b.spawn('goblin', at)
    f.until.hold = f.mind = 1e9
    run(25, () => {
      for (const h of b.heroes) h.health = h.max
    })
    assert.ok(f.health <= 0, `nobody got at the goblin behind the wall: ${b.heroes.map(h => h.pos.z.toFixed(1))}`)
  }
})
