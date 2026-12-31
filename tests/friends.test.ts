// Friends in battles and matches: taking over from the bots, playing, and handing back.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { TAP, type Fighter } from '../src/core/battle.ts'
import type { Siege } from '../src/core/siege.ts'
import { world } from './worlds.ts'

/** Two battles, side by side. */
async function battle(island: string, guests = 1) {
  const w = await world(guests, island),
    [p] = w.players,
    b = w.h.sim.battle!,
    c = p.sim.battle!
  const at = (f: Fighter) =>
    f.pos
      .toArray()
      .map(v => v.toFixed(1))
      .join()
  return { ...w, p, b, c, at, me: () => c.of(p.net.id)!, there: () => b.of(p.net.id)! }
}

test('a friend takes a hero from a bot, and the bot takes it back', async () => {
  const { b, c, p, run, h, me, there, host } = await battle('training-ground')
  assert.equal(b.heroes.filter(f => f.player !== null).length, 2)
  assert.equal(me().hero!.id, there().hero!.id)
  assert.equal(me().body, p.sim.character)
  assert.equal(b.names[b.heroes.indexOf(there())], 'Bo')
  assert.deepEqual(c.names, b.names)
  // Another hero, but not one that somebody has.
  let why = ''
  void p.net.ask({ do: 'hero', id: b.of(0)!.hero!.id }).then(s => (why = s))
  run(0.3)
  await null
  assert.match(why, /Somebody else/)
  const free = b.heroes.filter(f => f.player === null).at(-1)!.hero!.id
  void p.net.ask({ do: 'hero', id: free })
  run(0.4)
  assert.equal(there().hero!.id, free)
  assert.equal(me().hero!.id, free)
  assert.equal(c.heroes.filter(f => f.body === p.sim.character).length, 1)
  assert.equal(c.heroes.filter(f => f.player !== null).length, 2)
  const was = there()
  host.remove(p.net.id)
  run(0.1)
  assert.equal(was.player, null)
  assert.equal(was.body!.lead, null)
  assert.notEqual(b.names[b.heroes.indexOf(was)], 'Bo')
  assert.equal(h.sim.others.size, 0)
})

test('a guest’s hero walks, and hurts what it hits', async () => {
  const { b, c, p, run, me, there } = await battle('training-ground')
  b.start()
  run(0.5)
  assert.equal(c.phase, 'rest')
  b.phase = 'wave'
  b.round = 1
  b.coming = ['goblin']
  ;(b as unknown as { spawnIn: number }).spawnIn = 1e9
  for (const h of b.heroes) if (h.player === null) h.until.stun = 1e9 // or they kill it first
  const from = me().pos.clone()
  p.sim.input.z = -1
  run(1)
  p.sim.input.z = 0
  run(0.4)
  assert.ok(from.distanceTo(me().pos) > 2, 'walked')
  assert.ok(there().pos.distanceTo(me().pos) < 0.2, `the owner sees it there: ${there().pos.distanceTo(me().pos)}`)
  const f = b.spawn(
    'ogre',
    me()
      .pos.clone()
      .add(new Vector3(0, 0, -1.7)),
  )
  f.until.hold = 1e9
  f.since = -1e9
  run(0.4)
  const seen = c.foes.find(x => x.id === f.id)!
  assert.ok(seen && seen.pos.distanceTo(f.pos) < 0.5, 'the guest sees the foe')
  const full = f.health,
    news: string[] = []
  run(3, () => {
    me().intent.aim.copy(seen.pos).y += 1
    me().intent.attack = true
    for (const n of c.news.splice(0)) news.push(n.type)
  })
  me().intent.attack = false
  assert.ok(f.health < full, 'the ogre is hurt')
  run(0.5)
  assert.ok(Math.abs(seen.health - f.health) < 1, 'and the guest knows how much')
  assert.ok(news.includes('hit') && news.includes('swing'), news.join())
})

test('every press reaches the owner once', async () => {
  const { b, c, run, me, there } = await battle('four-forts')
  b.start()
  run(6)
  assert.equal(b.phase, 'play')
  assert.equal(c.phase, 'play')
  const skills: string[] = []
  run(2.5, () => {
    if (!skills.length && me().wait[1] <= 0 && !me().deed) me().intent.skill[1] = true
    for (const n of b.news.splice(0)) if (n.type === 'skill' && n.who === there()) skills.push(n.skill)
    if (skills.length) me().intent.skill[1] = false
  })
  assert.equal(skills.length, 1, skills.join())
  assert.ok(me().wait[1] > 0)
  me().intent.tap = TAP
  run(0.5)
  assert.ok(there().deed || b.time - there().since < 1, 'the tap swings')
})

test('a guest who strikes from the air does so for the owner too, however early they click', async () => {
  const { b, p, run, me, there } = await battle('four-forts')
  b.start()
  run(6)
  for (const h of b.heroes) if (h.player === null) h.until.stun = 1e9
  for (const early of [0.02, 0.3]) {
    const hits: number[] = [],
      o = b.heroes.find(h => h.player === null)!
    o.health = o.max
    o.until.safe = 0
    o.body!.teleport(
      there()
        .pos.clone()
        .add(new Vector3(0, 0.1, -2)),
    )
    run(0.5)
    p.sim.input.jump = true
    run(early)
    p.sim.input.jump = false
    me().intent.aim.copy(o.pos).y += 1
    me().intent.tap = TAP
    run(1.2, () => {
      for (const n of b.news.splice(0)) if (n.type === 'hit' && n.by === there()) hits.push(n.amount)
    })
    assert.deepEqual(hits, [me().hero!.plunge!.damage], `clicked after ${early} s`)
    run(1)
  }
})

test('a guest who falls comes back at their own fort', async () => {
  const { b, c, run, me, there } = await battle('four-forts')
  b.start()
  run(6)
  b.hurt(there(), null, 9999)
  run(0.4)
  assert.ok(there().down && me().down)
  run(9)
  assert.ok(!there().down && !me().down, 'up again')
  const home = c.camp(me())!
  assert.ok(me().pos.distanceTo(there().pos) < 0.5, `${me().pos.toArray()} ${there().pos.toArray()}`)
  assert.ok(me().pos.distanceTo(home) < 1, `${me().pos.distanceTo(home)}`)
})

test('winning is seen from each player’s own side', async () => {
  const { b, c, run, there } = await battle('four-forts')
  b.start()
  run(6)
  b.contest!.winner = there()
  b.decide(there())
  run(0.5)
  assert.equal(b.phase, 'lost')
  assert.equal(c.phase, 'won')
})

test('a guest buys a defense, and joins in the middle of a wave', async () => {
  const { b, c, run, p, there, join } = await battle('beacon-keep')
  b.start()
  run(0.5)
  const s = b.sites[0]
  there().body!.teleport(s.pos.clone().add(new Vector3(1, 0.1, 0)))
  run(0.4)
  there().coins = 500
  void p.net.ask({ do: 'buy', site: 0 })
  run(0.5)
  assert.equal(s.level, 1)
  assert.equal(c.sites[0].level, 1)
  b.left = 0.1
  run(6)
  assert.equal(c.phase, 'wave')
  assert.ok(c.foes.length > 5 && Math.abs(c.foes.length - b.foes.length) < 4, `${c.foes.length} ${b.foes.length}`)
  const late = await join('Cy')
  assert.equal(late.sim.battle!.phase, 'wave')
  assert.ok(late.sim.battle!.of(late.net.id)!.pos.distanceTo(b.of(late.net.id)!.pos) < 1)
  assert.equal(b.heroes.filter(f => f.player === null).length, 1)
})

test('nobody can walk through the world by saying so', async () => {
  const { b, run, p, there } = await battle('four-forts')
  b.start()
  run(6)
  const was = there().pos.clone()
  p.sim.character.pos.set(was.x + 60, was.y, was.z)
  p.sim.character.place()
  run(0.5)
  assert.ok(there().pos.distanceTo(was) < 12, `${there().pos.distanceTo(was)}`)
})

test('nor by saying that a lot of time has gone by', async () => {
  const { b, run, p, there } = await battle('four-forts')
  b.start()
  run(6)
  const was = there().pos.clone(),
    { net } = p as unknown as { net: { age: number; wire: { send(s: string): void } } },
    say = net.wire.send.bind(net.wire)
  // What they say by themselves is changed: each word claims a second and thirty meters more.
  let n = 0
  net.wire.send = s => {
    const m = JSON.parse(s) as { k?: string; v: number[] }
    if (m.k !== 'hands') return
    for (let i = 0; i < 3; i++) {
      n++
      const v = [...m.v]
      v[0] += n * 1e4
      v[2] = Math.round((was.x - Math.sign(was.x) * 30 * n) * 100)
      say(JSON.stringify({ k: 'hands', v }))
    }
  }
  run(0.3)
  assert.ok(there().pos.distanceTo(was) < 32, `${there().pos.distanceTo(was)}`)
})

test('nonsense from a guest’s hands is not listened to', async () => {
  const { b, run, there, host } = await battle('training-ground')
  const at = there().pos.clone()
  const inside = host as unknown as { battle: { hear(id: number, v: unknown, now: number): void } }
  for (const v of [null, [], 'x', Array(21).fill(NaN), Array(21).fill(1e9), Array(21).fill('1'), Array(500).fill(0)])
    inside.battle.hear(1, v, 0)
  run(0.2)
  assert.ok(there().pos.distanceTo(at) < 0.5)
  assert.equal(b.phase, 'lobby')
})

test('a friend takes a bot’s plot in the siege, builds, fires and leaves', async () => {
  const w = await world(1, 'siege-isles'),
    [p] = w.players,
    m = w.h.sim.match!,
    c = p.sim.match!,
    id = p.net.id
  const mine = () => c.of(id)!
  assert.equal(m.of(id)!.name, 'Bo')
  assert.equal(mine().name, 'You')
  assert.equal(c.places[0].name, 'Ann')
  m.ready(0)
  w.run(0.3)
  assert.equal(m.phase, 'lobby', 'waits for everyone')
  assert.ok(!mine().ready && c.places[0].ready)
  void p.net.ask({ do: 'ready' })
  w.run(0.6)
  assert.equal(m.phase, 'build')
  assert.equal(c.phase, 'build')
  let why = '?'
  const { at } = mine()
  void p.net
    .ask({
      do: 'place',
      def: 'brick-2x4',
      color: 1,
      pos: [at.x + 2.8, at.y, at.z],
      quat: [0, 0, 0, 1],
      group: 0,
      clip: null,
    })
    .then(s => (why = s))
  w.run(0.5)
  await null
  assert.equal(why, '')
  assert.ok(c.spent(mine()) > 0)
  assert.equal(c.spent(mine()), m.spent(m.of(id)!))
  void p.net.ask({ do: 'ready' })
  m.ready(0)
  m.left = 0.01
  w.run(3.5)
  assert.equal(c.phase, 'play')
  const siege = c.rules as Siege
  assert.ok(siege.guns[mine().n].wait <= 0)
  void p.net.ask({ do: 'fire', yaw: mine().facing, pitch: 0.6, power: 0.5 })
  const heard: string[] = []
  w.run(0.5, () => {
    for (const n of c.news.splice(0)) if (n.place === mine()) heard.push(n.type)
  })
  assert.ok(heard.includes('fire'), heard.join())
  assert.ok(siege.guns[mine().n].wait > 4)
  const place = m.of(id)!
  w.host.remove(id)
  w.run(0.2)
  assert.ok(place.bot && place.id >= 100)
  assert.equal(m.phase, 'play')
})
