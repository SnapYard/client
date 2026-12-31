import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alone } from './alone.ts'

test('rage heals as much against a crowd as against one, and not much', () => {
  const healed = (n: number) => {
    const { b, me, dummy, at, run, tap } = alone('berserker')
    const all = Array.from({ length: n }, (_, k) => {
      const f = dummy('troll', 2.4)
      f.pos.x += (k - (n - 1) / 2) * 0.5
      f.health = f.max = 1e6
      return f
    })
    at(all[0])
    me.max = 1e4
    me.health = 100
    me.charge = 1
    tap(2)
    me.intent.attack = true
    run(8)
    assert.ok(b.on(me, 'rage'))
    return me.health - 100
  }
  const one = healed(1),
    many = healed(5)
  assert.ok(one > 15 && many < 60 && many >= one - 0.1, `${one} ${many}`)
})
test('a rogue’s grapple never fails for being aimed too far, and ends in a stab', () => {
  const { b, me, dummy, tap, run, at } = alone('rogue'),
    f = dummy('troll', 14)
  at(f)
  tap(1)
  run(1.5)
  assert.ok(f.health < f.max && me.pos.distanceTo(f.pos) < 4, `${f.max - f.health} ${me.pos.distanceTo(f.pos)}`)
  b.foes.length = 0
  me.wait[1] = 0
  const from = me.pos.clone()
  me.intent.aim.set(me.pos.x, me.pos.y + 1, me.pos.z + 90)
  tap(1)
  run(0.6)
  assert.ok(me.pos.distanceTo(from) > 6, `${me.pos.distanceTo(from)}`)
})
test('what a player shoots at an enemy finds them as they run, and what goes past them stays past', () => {
  for (const id of ['ranger', 'wizard'] as const) {
    const { b, me, dummy, run, at } = alone(id),
      f = dummy('troll', 14)
    const speed = 4.5
    let n = 0
    const walk = (secs: number) => {
      for (let i = 0; i < secs * 60; i++) {
        const x = f.pos.x + (speed * (n++ % 120 < 60 ? 1 : -1)) / 60
        run(1 / 60, () => f.vel.set((x - f.pos.x) * 60, 0, 0))
        f.pos.x = x
      }
    }
    let hits = 0
    for (let k = 0; k < 6; k++) {
      f.health = f.max
      at(f)
      me.intent.attack = true
      if (id === 'ranger') {
        for (let i = 0; i < 9; i++) {
          walk(0.1)
          at(f)
        }
      } else walk(0.15)
      me.intent.attack = false
      walk(1.1)
      if (f.health < f.max) hits++
    }
    assert.ok(hits >= 5, `${id} ${hits}/6`)
    b.foes.length = 0
  }
})
test('a stab from hiding goes past a shield', () => {
  const { b, me, dummy, tap, run, at } = alone('rogue'),
    f = dummy('brute', 2.2)
  f.health = f.max = 1000
  at(f)
  tap(0)
  assert.ok(b.on(me, 'unseen'))
  me.intent.attack = true
  run(0.3)
  assert.ok(f.max - f.health > 70, `${f.max - f.health}`)
})
