// What each hero’s skills do, and that they answer when they are pressed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alone } from './alone.ts'

test('every skill does what it says', () => {
  {
    const { b, me, dummy, tap, run, at } = alone('berserker'),
      f = [2, 4].map((d, i) => dummy('goblin', d, false, i))
    tap(0)
    assert.ok(f.every(x => x.target === me))
    const o = dummy('troll', 8)
    at(o)
    me.wait[1] = 0
    run(0.3)
    tap(1)
    run(1.6)
    assert.ok(o.health < o.max, 'landed on it')
    assert.ok(me.pos.distanceTo(o.pos) < 5)
    me.charge = 1
    me.health = 50
    tap(2)
    at(o)
    me.intent.attack = true
    run(1.5)
    assert.ok(me.health > 52, `rage heals ${me.health}`)
    assert.ok(b.on(me, 'rage'))
  }
  {
    const { b, me, dummy, tap, run, at } = alone('ranger'),
      f = dummy('troll', 14)
    at(f)
    tap(0)
    run(3)
    assert.ok(f.max - f.health > 17, `volley ${f.max - f.health}`)
    const g = dummy('brute', 6)
    g.until.hold = 0
    me.intent.aim.copy(g.pos)
    tap(1)
    run(1)
    assert.ok(b.on(g, 'hold'), 'snared')
  }
  {
    const { b, me, dummy, tap, run, at } = alone('wizard'),
      f = dummy('goblin', 3)
    at(f)
    tap(0)
    run(0.5)
    assert.ok(!b.foes.includes(f) || f.pos.distanceTo(me.pos) > 5, 'hurled away')
    tap(1)
    run(0.4)
    me.health = 50
    run(1)
    assert.ok(me.health > 54, 'dome heals')
    const a = dummy('archer', 14)
    b.shots.length = 0
    b.shoot(a, 'dart', a.pos.clone().setY(a.pos.y + 1), me.pos.clone().setY(me.pos.y + 1), 21, 9, 0)
    const hp = me.health
    run(1.2)
    assert.ok(me.health >= hp, 'dome stops arrows')
    me.charge = 1
    const t = dummy('troll', 15)
    at(t)
    tap(2)
    run(1.6)
    assert.ok(t.max - t.health > 120, `meteor ${t.max - t.health}`)
    assert.equal(me.charge < 0.5, true)
  }
  {
    const { b, me, dummy, tap, run } = alone('rogue'),
      y = me.pos.y
    me.intent.aim.set(me.pos.x, y + 9, me.pos.z - 12)
    tap(1)
    run(0.5)
    assert.ok(me.pos.y > y + 3, 'grappled up')
    run(3)
    const f = dummy('goblin', 4),
      far = dummy('troll', 8, false, 1),
      near = dummy('troll', 4, false, 2)
    me.charge = 1
    me.intent.aim.copy(f.pos)
    tap(2)
    run(0.3)
    for (const o of [f, far, near]) o.mind = 0
    run(0.2)
    assert.equal(f.target, null, 'lost in the smoke')
    assert.equal(far.target, null, 'a big one loses whoever is further off')
    assert.equal(near.target, me, 'and lashes out at whoever is right in front of it')
    assert.ok(b.on(f, 'weak') && b.on(near, 'weak'))
  }
})
test('a skill answers at once in the middle of a fight', () => {
  for (const id of ['berserker', 'rogue'] as const)
    for (const n of [0, 1, 2] as const)
      for (const wait of [0.1, 0.5, 0.9]) {
        const { b, me, run, dummy, at, tap } = alone(id),
          f = dummy('troll', 2.5)
        at(f)
        me.charge = 1
        me.intent.attack = true
        run(wait)
        b.news.length = 0
        tap(n)
        assert.ok(
          b.news.some(e => e.type === 'skill' && e.who === me),
          `${id} ${n} after ${wait} s of blows`,
        )
        // And the blows go on afterwards.
        b.news.length = 0
        run(3.5)
        assert.ok(
          b.news.some(e => e.type === 'swing' && e.who === me),
          `${id} fights on after ${n}`,
        )
      }
})
test('skills pressed together all happen, and so does one pressed while staggered', () => {
  const { b, me, run } = alone('berserker'),
    used = () => b.news.flatMap(e => (e.type === 'skill' && e.who === me ? [e.skill] : []))
  me.charge = 1
  me.intent.aim.set(me.pos.x, me.pos.y, me.pos.z - 6)
  b.news.length = 0
  me.intent.skill = [true, true, true]
  run(3)
  assert.deepEqual(used().sort(), ['leap', 'rage', 'taunt'])
  me.wait = [0, 0]
  b.news.length = 0
  me.until.stun = b.time + 1.1
  me.intent.skill[0] = true
  run(1)
  assert.deepEqual(used(), [])
  run(0.3)
  assert.deepEqual(used(), ['taunt'])
})
test('a skill that keeps you safe for a moment never cuts short a longer safety', () => {
  for (const [id, n] of [
    ['ranger', null],
    ['rogue', 0],
    ['rogue', 1],
    ['berserker', 1],
  ] as const) {
    const { b, me, run } = alone(id),
      until = b.time + 3
    me.until.safe = until
    me.intent.aim.set(me.pos.x, me.pos.y + 1, me.pos.z - 6)
    if (n === null) me.intent.dodge = true
    else me.intent.skill[n] = true
    run(0.05)
    assert.ok(n === null ? me.dodge > 0 : me.wait[n] > 0, `${id} ${n} was used`)
    assert.equal(me.until.safe, until, `${id} ${n}`)
  }
})
