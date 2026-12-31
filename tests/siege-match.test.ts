// A siege from start to end: rounds, points, who is out, who has left, and staying on one’s own isle.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { BOT } from '../src/core/match.ts'
import { FROG } from '../src/core/siege.ts'
import { run } from './help.ts'
import { phase, start } from './sieges.ts'
import { world } from './worlds.ts'

test('a match of bots smashes forts, knocks people out, and ends', () => {
  const { sim, m, siege } = start()
  m.places[0].bot = true
  m.level = 'hard'
  m.ready(0)
  run(sim, 45, () => {})
  assert.equal(m.phase, 'play')
  const t0 = sim.time
  let worst = 0
  for (let i = 0; i < 240 * 120 && m.phase === 'play'; i++) {
    const a = performance.now()
    sim.step()
    worst = Math.max(worst, performance.now() - a)
  }
  console.log(
    `# ${(sim.time - t0).toFixed(0)} s, worst step ${worst.toFixed(1)} ms`,
    m.places
      .map(
        p => `${p.name} ${p.points} ${p.out ? 'out ' + (p.out - t0).toFixed(0) : 'hp ' + siege.health[p.n].toFixed(0)}`,
      )
      .join(', '),
    'loose',
    sim.build.debris().length,
  )
  assert.equal(m.phase, 'over')
  assert.ok(m.places.some(p => p.out !== null))
  assert.equal(m.rules.ranking()[0].out, null)
  assert.ok(m.places[1].id > BOT)
  m.ready(0)
  assert.equal(m.phase, 'build', 'one round does not win a match')
  assert.equal(
    m.places.reduce((n, p) => n + p.wins, 0),
    1,
  )
})
test('two rounds win a match, and your fort is put back up for the next', () => {
  const { sim, m, siege, me, put } = start()
  m.ready(0)
  for (const [x, z] of [
    [-4, -5],
    [0, -5],
    [4, -5],
  ])
    assert.equal(put('brick-2x4', x, 0, z).why, '')
  assert.equal(put('brick-2x4', 2, 3, -5).why, '')
  const finish = () => {
    m.ready(0)
    for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
    for (const n of [1, 2, 3]) siege.health[n] = 0
    run(sim, 0.1)
    assert.equal(m.phase, 'over')
  }
  finish()
  assert.equal(me.wins, 1)
  assert.equal(m.champion, null)
  m.ready(0)
  assert.equal(m.phase, 'build')
  assert.equal(m.spent(me), 32)
  assert.equal([...sim.build.parts.values()].filter(p => p.def.id === FROG).length, 4)
  finish()
  assert.equal(m.champion, me)
  m.ready(0)
  assert.equal(m.phase, 'lobby')
  assert.equal(me.wins, 0)
  assert.equal(sim.build.parts.size, 0)
})
test('a match can be ended at any point, and your fort is kept', () => {
  const { sim, m, me, put } = start()
  m.end()
  assert.equal(m.phase, 'lobby')
  m.ready(0)
  assert.equal(put('brick-2x4', 0, 0, -6).why, '')
  m.end()
  assert.equal(m.phase, 'lobby')
  assert.equal(sim.build.parts.size, 0)
  assert.ok(m.places.every(p => p.ready === p.bot))
  m.ready(0)
  assert.equal(m.spent(me), 8)
  m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
  run(sim, 5)
  m.end()
  assert.equal(m.phase, 'lobby')
  assert.equal(sim.build.rules.brittle, 1)
  run(sim, 0.2)
  m.ready(0)
  assert.equal(m.spent(me), 8)
})
test('knocking somebody out takes the points they had, and theirs go to nobody else', () => {
  const { sim, m, siege } = start()
  m.ready(0)
  m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
  for (const g of siege.guns) g.wait = 99
  const [a, b] = [m.places[1], m.places[2]]
  a.points = 40
  b.points = 70
  const to = b.at.clone()
  to.y += 1
  siege.shots.push({ part: sim.build.toss('boulder', 0, to.setY(to.y + 6), new Vector3()), by: a, age: 0, hit: false })
  run(sim, 0.1)
  siege.health[2] = 0
  run(sim, 0.1)
  assert.notEqual(b.out, null)
  assert.equal(a.points, 110)
  assert.equal(b.points, 0)
  assert.ok(!siege.fire(b, 0, 0.5, 0.5), 'nobody fires once they are out')
})
test('nobody waits for a player who has left', () => {
  const { m } = start()
  m.join(1, 'Pal')
  m.leave(1)
  assert.equal(m.phase, 'lobby', 'you are not ready yourself')
  m.join(1, 'Pal')
  m.ready(0)
  assert.equal(m.phase, 'lobby')
  m.leave(1)
  assert.equal(m.phase, 'build')
  m.join(1, 'Pal')
  m.ready(0)
  for (const p of m.places) if (p.bot) p.ready = true
  m.leave(1)
  assert.equal(m.phase, 'play')
})
test('a boulder that lands after the round is over changes nothing', () => {
  const { sim, m, siege } = start()
  m.ready(0)
  m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
  for (const g of siege.guns) g.wait = 99
  const [, a, b] = m.places
  a.points = 50
  b.points = 45
  sim.build.struck!(siege.frogs[1]!, 500)
  assert.equal(a.points, 70, 'before the end it counts')
  m.left = 0.001
  sim.step()
  assert.equal(phase(sim), 'over')
  assert.equal(a.wins, 1)
  sim.build.struck!(siege.frogs[2]!, 900)
  assert.equal(b.points, 45)
  assert.equal(m.rules.ranking()[0], a)
})
test('while forts are built and fought over nobody leaves their own isle, on foot, swimming or by glider', () => {
  const { sim, m, me } = start(),
    c = sim.character,
    next = m.places[1].at,
    far = () => Math.hypot(c.pos.x - me.at.x, c.pos.z - me.at.z),
    toward = () => {
      const d = Math.hypot(next.x - c.pos.x, next.z - c.pos.z)
      Object.assign(sim.input, { x: (next.x - c.pos.x) / d, z: (next.z - c.pos.z) / d, run: true })
    }
  const between = Math.hypot(next.x - me.at.x, next.z - me.at.z)
  m.ready(0)
  assert.equal(phase(sim), 'build')
  // On foot and then swimming, straight at the neighbor.
  c.teleport(new Vector3(me.at.x, me.at.y + 0.05, me.at.z))
  run(sim, 20, toward)
  assert.ok(far() < between / 2 - 2.9, `stopped ${far().toFixed(1)} m out, of ${between.toFixed(1)} m between plots`)
  assert.ok(far() > 12, 'and the whole isle is theirs to walk')
  // From as high as building takes you, there is no glider to open.
  c.teleport(new Vector3(me.at.x, me.at.y + 0.05, me.at.z))
  Object.assign(sim.input, { x: 0, z: 0 })
  assert.ok(c.takeOff())
  run(sim, 4, () => (sim.input.y = 1))
  assert.ok(c.pos.y > me.at.y + 20)
  c.drop()
  run(sim, 0.5)
  assert.equal(c.canGlide, false)
  // Before the match the islands are anybody's.
  m.end()
  assert.equal(phase(sim), 'lobby')
  c.teleport(new Vector3(me.at.x, me.at.y + 0.05, me.at.z))
  run(sim, 20, toward)
  assert.ok(far() > between / 2, `in the lobby they swam ${far().toFixed(1)} m`)
})
test('a guest whose line drops while the match moves on is told so when it is back, and only once', async () => {
  const w = await world(1, 'siege-isles'),
    [bo] = w.players,
    m = w.h.sim.match!,
    theirs = bo.sim.match!,
    phases = () => theirs.news.splice(0).filter(n => n.type === 'phase').length
  const away = (change: () => void) => {
    w.cuts[0](true)
    change()
    w.run(1)
    w.cuts[0](false)
    w.run(1)
  }
  assert.equal(phases(), 0, 'coming in is no news: the game takes them to their place itself')
  away(() => {})
  assert.equal(phases(), 0, 'nor is a dropped line when nothing has changed')
  away(() => {
    m.ready(0)
    m.ready(bo.net.id)
  })
  assert.equal(m.phase, 'build')
  assert.equal(theirs.phase, 'build')
  assert.equal(phases(), 1, 'the building began while they were away')
  // The bots take their time to build.
  const fight = () => {
    m.ready(0)
    m.ready(bo.net.id)
    for (let i = 0; i < 120 && m.phase === 'build'; i++) w.run(1)
    assert.equal(m.phase, 'play')
  }
  fight()
  w.run(1)
  assert.equal(theirs.phase, 'play')
  assert.equal(phases(), 1, 'a change they were here for is told once')
  // Away for the end of one round and the whole start of the next.
  away(() => {
    m.left = 0
    w.run(0.1)
    assert.equal(m.phase, 'over')
    m.ready(0)
    fight()
  })
  assert.equal(m.round, 2)
  assert.equal(theirs.phase, 'play')
  assert.equal(phases(), 1, 'the same phase of another round is a new one')
})
