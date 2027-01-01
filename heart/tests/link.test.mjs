import test from 'node:test'
import assert from 'node:assert/strict'
import { crew, HZ, saved } from './crew.mjs'
import { signature } from '../sim/parts.mjs'

const rate = (it, seconds, but = []) =>
  Object.entries(it.count).reduce((n, [k, v]) => n + (but.includes(k) ? 0 : v.bytes), 0) / seconds
const draft = (it, more = {}) => ({ kind: 'act', epoch: it.owner.link.sim.epoch, action: { type: 'draft', ...more } })
const lent = async (progress = 2, friends = 3) => {
  const it = await crew(progress, friends)
  assert.ok(it.act('jack'))
  assert.ok(it.act('passTools', { ticket: it.bench().ticket, to: 1 }))
  it.run(1)
  return it
}
/** Two bodies that differ in one leg, to go back and forth between. */
const bodies = d =>
  [0.05, 0.1].map(n => ({ ...d, cells: d.cells.map(c => (c.kind === 'leg' ? { ...c, n: c.n - n } : c)) }))

test('A visitor without the tools who asks and asks costs the owner almost nothing and is sent away', async () => {
  const it = await crew(5)
  it.run(1)
  it.clear()
  const { infos } = it.owner.seen,
    drawn = infos.length
  let gone = 0
  it.run(12, n => {
    if (n % (HZ / 30) === 0 && it.here(0)) it.say(0, draft(it))
    if (!gone && !it.here(0)) gone = n / HZ
  })
  assert.ok(gone > 0 && gone < 12, 'sent away')
  assert.ok(it.here(1) && it.here(2))
  assert.ok(infos.length - drawn <= 1, 'only the departure redraws the owner’s page: ' + (infos.length - drawn))
  const refusals = rate(it, gone, ['frame', 'scene', 'info', 'people', 'left'])
  assert.ok(refusals < 1000, 'bytes a second for refusals: ' + refusals)
})

test('A refused helper hears why, gets the tools working again and is answered at most three times a second', async () => {
  const it = await lent()
  const [friend] = it.friends,
    all = friend.seen.infos.length
  friend.link.act('draft', { ticket: it.bench().ticket, design: {} })
  it.run(0.1)
  assert.equal(friend.seen.errors.length, 1)
  assert.ok(friend.seen.infos.length > all, 'the workbench is told how it stands')
  it.friends[1].seen.errors.length = friend.seen.errors.length = 0
  it.run(5, n => n % 12 === 0 && friend.link.act('draft', { ticket: it.bench().ticket, design: {} }))
  assert.ok(friend.seen.errors.length >= 8 && friend.seen.errors.length <= 15, friend.seen.errors.length)
  assert.equal(it.friends[1].seen.errors.length, 0)
})

test('Valid edits without end are shown at a bounded rate, and the last one always arrives', async () => {
  const it = await lent(),
    [a, b] = bodies(it.bench().design)
  it.clear()
  const drawn = it.owner.seen.infos.length
  let n = 0
  it.run(4, t => {
    if (t % 6 === 0 && it.here(0)) it.say(0, draft(it, { ticket: it.bench().ticket, design: n++ % 2 ? a : b }))
  })
  assert.ok(n > 60)
  const shown = it.owner.seen.infos.length - drawn
  assert.ok(shown <= 41, 'drawn ' + shown)
  assert.ok(rate(it, 4, ['frame', 'scene']) < 65_000, 'bytes a second ' + rate(it, 4, ['frame', 'scene']))
  it.run(0.5)
  for (const f of [it.owner, ...it.friends]) assert.equal(f.link.info.bench.ticket, it.bench().ticket)
  assert.equal(signature(it.friends[2].link.info.bench.design), signature(it.bench().design))
})

test('The fastest honest helper can build on and on', async () => {
  const it = await lent(),
    [friend] = it.friends,
    [a, b] = bodies(it.bench().design)
  let waiting = 0,
    edits = 0
  // The page sends no second edit until it has heard of the first. Here every answer is followed by an edit at once.
  it.run(60, () => {
    const { bench } = friend.link.info
    if (bench.ticket === waiting) return
    waiting = bench.ticket
    if (friend.link.act('draft', { ticket: bench.ticket, design: edits++ % 2 ? a : b })) return
  })
  assert.ok(it.here(0), 'never sent away')
  assert.ok(edits > 400 && edits <= 602, 'edits in a minute: ' + edits)
  assert.equal(friend.seen.errors.length, 0)
})

const wander = it => n => {
  const t = n / HZ
  it.friends.forEach((f, i) => {
    f.walk = { x: Math.sin(t * 0.7 + i), z: Math.cos(t * 0.5 + i), yaw: t * 0.3 + i, up: Math.sin(t * 2 + i) > 0.95 }
  })
}
for (const progress of [0, 1, 2, 3, 4, 5])
  test(`Three friends cost at most 120 KB a second and see what the owner has, room ${progress}`, async () => {
    const it = await crew(progress)
    it.run(1)
    it.clear()
    it.act('intent', { mode: 'task' })
    it.run(12, wander(it), { x: 0.2, z: -0.7, yaw: 0.4 })
    assert.ok(it.count.frame.n + it.count.scene.n >= 12 * 19, 'as many moments as before')
    assert.ok(it.bytes / 12 < 120_000, 'bytes a second: ' + it.bytes / 12)
    for (const f of it.friends) {
      assert.deepEqual(f.seen.closed, [])
      const { frames } = f.link.net,
        last = frames.at(-1),
        now = it.owner.link.sim.sample()
      assert.ok(now.t - last.t < 0.08, 'late by ' + (now.t - last.t))
      assert.equal(last.players.length, now.players.length)
      assert.equal(last.visitors.length, 3)
      for (const [i, p] of now.players.entries())
        assert.ok(Math.hypot(p.pet.p.x - last.players[i].pet.p.x, p.pet.p.z - last.players[i].pet.p.z) < 0.8)
      assert.ok(f.seen.drawn[0].players[0].walker.p)
    }
  })

test('A friend follows into another room when the owner’s page loads again', async () => {
  const it = await crew(1, 1)
  it.run(1)
  const [friend] = it.friends,
    before = friend.link.info
  assert.equal(before.stage, 1)
  await it.reload(saved(3))
  it.run(1)
  assert.equal(friend.link.info.stage, 3)
  assert.notEqual(friend.link.info.epoch, before.epoch)
  assert.equal(friend.seen.drawn[0]?.stage, 3)
})

test('Whoever comes in the place of another, or comes back, sees the scene at once', async () => {
  const it = await crew(1, 1)
  it.run(1)
  const [friend] = it.friends
  const fresh = why => {
    const { frames } = friend.link.net
    assert.ok(frames.length && it.owner.link.sim.sample().t - frames.at(-1).t < 0.1, why)
  }
  fresh('at the start')
  // Gone and back between two frames, with nothing kept.
  it.owner.link.hear({ kind: 'left', id: 1 })
  friend.hear({ kind: 'rejoining' })
  it.say(0, { kind: 'hello' })
  it.run(0.2)
  fresh('after coming back')
  friend.hear({ kind: 'rejoining' })
  it.say(0, { kind: 'hello' })
  it.run(0.2)
  fresh('after a short cut of the line')
  assert.deepEqual(friend.seen.errors, ['Back with your friends.', 'Back with your friends.'])
})

test('A visitor who says hello again and again is answered alone, a few times a second', async () => {
  const it = await crew(5)
  it.run(1)
  it.clear()
  const drawn = it.owner.seen.infos.length,
    others = it.friends[1].seen.infos.length
  it.run(5, n => n % (HZ / 2) === 0 && it.say(0, { kind: 'hello' }))
  assert.equal(it.owner.seen.infos.length, drawn)
  assert.equal(it.friends[1].seen.infos.length, others)
  assert.ok(it.count.info.n <= 13, it.count.info.n)
})

test('A helper’s edits neither save anything over the owner’s draft nor stop the picture', async () => {
  const it = await lent(5),
    [friend] = it.friends,
    [a, b] = bodies(it.bench().design)
  let still = 0
  it.run(5, n => {
    if (n % 24 === 0) friend.link.act('draft', { ticket: friend.link.info.bench.ticket, design: n % 48 ? a : b })
    if (n > 24 && !it.friends[1].seen.drawn[0]) still++
  })
  assert.equal(still, 0, 'ticks without a scene for the others')
  assert.equal(it.owner.link.info.bench.editor, 1)
})
