// Fighting by hand: blows, arrows, blocking, dodging, the shield, and keeping one’s eyes on a target.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Fighter } from '../src/core/battle.ts'
import { alone } from './alone.ts'

test('daggers do double from behind, and triple once from hiding', () => {
  const { me, run, dummy, at, tap, b } = alone('rogue'),
    hit = (f: Fighter) => {
      const was = f.health
      at(f)
      me.intent.attack = true
      run(0.16)
      me.intent.attack = false
      run(1)
      return was - f.health
    }
  const front = hit(dummy('troll', 2.4))
  b.foes.length = 0
  const back = hit(dummy('troll', 2.4, true))
  b.foes.length = 0
  assert.ok(front > 0 && Math.abs(back - front * 2) < 0.1, `${front} ${back}`)
  tap(0)
  assert.ok(b.on(me, 'unseen'))
  assert.ok(Math.abs(hit(dummy('troll', 2.4)) - front * 3) < 0.1)
  assert.ok(!b.on(me, 'unseen'), 'seen again')
})
test('a brute’s shield stops blows from in front but not heavy ones', () => {
  const { me, run, dummy, at, b } = alone('berserker'),
    f = dummy('brute', 2.2)
  f.until.hold = 0
  f.foe = { ...f.foe!, speed: 0 }
  f.max = f.health = 1000
  f.target = me
  at(f)
  me.intent.attack = true
  const lost: number[] = []
  run(3.6, () => {
    for (const n of b.news.splice(0)) if (n.type === 'hit') lost.push(n.amount)
  })
  assert.ok(lost[0] < 6, `${lost}`)
  assert.ok(lost[2] > 20 && lost[3] > 20, `${lost}`)
})
test('blocking takes the sting out, runs out, and at the last moment turns it back', () => {
  const { me, b, run, dummy, at } = alone('berserker'),
    f = dummy('goblin', 2)
  at(f)
  me.intent.alt = true
  run(0.5)
  const hp = me.health
  b.hurt(me, f, 20)
  assert.ok(hp - me.health < 3 && me.guard < 90)
  for (let i = 0; i < 6; i++) b.hurt(me, f, 20)
  assert.ok(b.on(me, 'stun'), 'guard broken')
  me.intent.alt = false
  run(3)
  me.intent.alt = true
  run(0.05)
  const was = me.health
  b.hurt(me, f, 20)
  assert.equal(me.health, was)
  assert.ok(b.on(f, 'stun'), 'thrown off by a parry')
})
test('dodging goes through a blow', () => {
  const { me, b, run, dummy } = alone('ranger'),
    f = dummy('troll', 3)
  me.intent.x = 1
  me.intent.dodge = true
  const x = me.pos.x
  run(0.1)
  assert.equal(b.hurt(me, f, 50), 0)
  run(0.4)
  assert.ok(me.pos.x - x > 2.2, `${me.pos.x - x}`)
  assert.ok(b.hurt(me, f, 5) > 0)
})
test('a full draw flies far, hits hard, and hawk-eye goes through a line', () => {
  const { me, b, run, dummy, at } = alone('ranger'),
    shoot = (f: Fighter, s: number) => {
      at(f)
      me.intent.attack = true
      run(s)
      me.intent.attack = false
      run(1)
    }
  const far = dummy('troll', 22)
  shoot(far, 0.25)
  const weak = far.max - far.health
  assert.ok(weak > 2, `${weak}`)
  const was = far.health
  shoot(far, 1.1)
  assert.ok(was - far.health > weak * 2)
  b.foes.length = 0
  me.until.hawk = 1e9
  const line = [5, 8, 11].map(d => dummy('troll', d))
  shoot(line[0], 1)
  assert.ok(
    line.every(f => f.health < f.max),
    'through all three',
  )
})
test('one tap puts up the magic shield, which goes down by itself and has to recharge', () => {
  const { b, me, run, dummy } = alone('wizard'),
    f = dummy('goblin', 2, false, 0)
  f.until.hold = f.until.stun = 1e9
  const tap = () => {
      me.intent.shield = true
      run(0.05)
    },
    lost = () => {
      const was = me.health
      b.hurt(me, f, 20)
      return was - me.health
    }
  tap()
  assert.ok(b.on(me, 'shield'))
  assert.equal(lost(), 0, 'just in time')
  run(0.5)
  assert.ok(lost() < 3)
  me.yaw += Math.PI
  assert.ok(lost() < 3, 'from behind too')
  run(2.7)
  assert.ok(!b.on(me, 'shield'), 'nothing is held')
  assert.ok(lost() > 15)
  tap()
  assert.ok(!b.on(me, 'shield'), 'not yet')
  run(5)
  tap()
  assert.ok(b.on(me, 'shield'), 'ready again')
  me.intent.alt = true
  run(3.5)
  assert.ok(!b.on(me, 'shield') && !me.blocking, 'holding does nothing')
})
test('somebody who watches their target keeps their eyes on it, running to it or away, and a roll goes where it goes', () => {
  const { sim, me, run, dummy, at } = alone('berserker'),
    f = dummy('troll', 6),
    far = () => Math.hypot(me.pos.x - f.pos.x, me.pos.z - f.pos.z),
    /** How far they are turned from it: 0 is looking straight at it. */
    off = () => {
      const a = me.yaw - Math.atan2(me.pos.x - f.pos.x, me.pos.z - f.pos.z)
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    },
    walk = (ahead: number, aside = 0) => {
      const l = far(),
        x = (f.pos.x - me.pos.x) / l,
        z = (f.pos.z - me.pos.z) / l
      sim.input.x = me.intent.x = x * ahead - z * aside
      sim.input.z = me.intent.z = z * ahead + x * aside
      at(f)
    }
  let d = far()
  run(0.7, () => walk(-1))
  assert.ok(far() - d > 2 && off() > 2.6, `left to themselves they look where they run: ${off().toFixed(2)}`)
  me.intent.watch = true
  d = far()
  run(0.7, () => walk(-1))
  const back = far() - d
  assert.ok(off() < 0.12, `watching, they back away with their eyes on it: ${off().toFixed(2)}`)
  assert.ok(back > 2, `and no slower for it: ${back.toFixed(1)} m`)
  run(0.7, () => walk(0, 1))
  assert.ok(off() < 0.2, `around it too: ${off().toFixed(2)}`)
  run(0.5, () => walk(1))
  assert.ok(off() < 0.12)
  // Standing still they turn to it as well.
  me.body!.yaw += 2
  sim.input.x = sim.input.z = me.intent.x = me.intent.z = 0
  run(0.5, () => at(f))
  assert.ok(off() < 0.12, `standing: ${off().toFixed(2)}`)
  walk(-1)
  me.intent.dodge = true
  run(0.15, () => walk(-1))
  assert.equal(me.deed?.do, 'dodge')
  run(0.6, () => walk(-1))
  assert.ok(off() < 0.12, 'and after the roll their eyes are back on it')
})
