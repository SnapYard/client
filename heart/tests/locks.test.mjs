import test from 'node:test'
import assert from 'node:assert/strict'
import { archive, storeArchive } from '../client/archive.mjs'
import { memoryPrompt } from '../client/forks.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { hall, forkZ, archZ, forkMask, forkBalance } from '../sim/lock-layout.mjs'
import { fits, openHall, response } from '../sim/locks.mjs'
import { freshPersonality, feel } from '../sim/personality.mjs'
import { demonstrate, lessonAt } from '../sim/examples.mjs'
import { starter, limits } from '../sim/trials.mjs'
import { point } from '../sim/parts.mjs'
import { dt } from '../sim/course.mjs'
import { R, creature } from './builders.mjs'
import { heart } from './lock-view.mjs'

function world(record, emit = () => {}) {
  const w = new Expedition(R, emit, record)
  w.register(0, { ...record.identity, design: record.active, personality: record.personality })
  return w
}
const pick = (w, side, id = 0, turn = w.locks?.turn) => w.action(id, { type: 'path', epoch: w.epoch, turn, side })
function wait(w, until, seconds = 19, continuous = false) {
  for (let i = 0; i < seconds / dt; i++) {
    if (until()) return
    const rb = w.members.get(w.locks?.id ?? 0)?.pet.rb
    const last = continuous && rb.translation()
    w.step()
    if (continuous && w.locks) {
      const p = rb.translation()
      assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.25, 'Skipped part of the path')
    }
  }
  const q = w.locks
  assert.fail(
    'Timed out in ' +
      (q && [q.index, q.phase, q.side].join('/')) +
      ' at ' +
      JSON.stringify(w.members.get(q?.id ?? 0).pet.rb.translation()),
  )
}
const here = w => w.locks?.phase === 'ready'

test('A bold dash and a careful climb can lead to either timing after the gorge', () => {
  const seed = 494
  for (const flight of ['curious', 'bold']) {
    let net = freshPersonality(seed)
    const lessons = ['bold', 'cautious', 'friendly', flight, 'friendly']
    for (const [i, pick] of lessons.entries()) net = demonstrate(net, lessonAt(i, pick), seed)
    const before = structuredClone(net)
    const atBell = forkBalance(0, feel(net, forkMask(0)).values)
    const atCall = forkBalance(1, feel(net, forkMask(1)).values)
    assert.equal(atBell > 0, flight === 'bold')
    assert.equal(atBell > 0, response(net, 0).step < hall.strike)
    assert.equal(atCall > 0, response(net, 1).calls)
    assert.deepEqual(net, before)
  }
})

test('A memory asks about a shared place, whichever way the creature solved it', () => {
  const reference = ['gearWait', 'keeper', 'vent']
  for (const gears of ['gearWait', 'gearWeave', 'gearSwitch'])
    for (const bridge of ['ran', 'bridgeBrake', 'keeper', 'partner'])
      for (const vault of ['duct', 'vent'])
        for (const index of [0, 1])
          assert.deepEqual(memoryPrompt(index, [gears, bridge, vault]), memoryPrompt(index, reference))

  for (const index of [0, 1])
    assert.doesNotMatch(memoryPrompt(index)[1], /gears|bridge|spark|owl|keeper|rush|wait|quiet|chirp/i)
})

test('Opposite reactions have identical poses and public gate state throughout the preview', () => {
  for (const index of [0, 1]) {
    const worlds = [true, false].map(early => world({ ...heart(early, !early), fork: index + 1 }))
    try {
      const [a, b] = worlds
      assert.notEqual(fits(index, 1, a.locks.reaction), fits(index, 1, b.locks.reaction))
      for (let i = 0; i < hall.cycle / dt; i++) {
        a.step()
        b.step()
        const x = a.sample(),
          y = b.sample()
        assert.deepEqual(x.locks, y.locks)
        assert.ok(!('step' in x.locks) && !('calls' in x.locks))
        assert.deepEqual(x.players[0].pet, y.players[0].pet)
      }
      // Send both to the same door. The first clue about this attempt
      // should come from the actual step or greeting.
      for (const w of worlds) {
        assert.equal(pick(w, 1), '')
        const going = w.sample().locks
        assert.ok(!('step' in going) && !('calls' in going))
        wait(w, () => w.locks.phase === 'read')
        const onPlate = w.sample().locks
        assert.equal(onPlate.calls, w.locks.reaction.calls)
        assert.equal(onPlate.step, w.locks.reaction.step)
        wait(w, () => ['pass', 'recoil'].includes(w.locks.phase))
      }
      assert.notEqual(a.locks.phase, b.locks.phase)
    } finally {
      for (const w of worlds) w.close()
    }
  }
})

for (const early of [false, true])
  for (const calls of [false, true]) {
    const sides = [early ? 1 : 2, calls ? 2 : 1]
    test('Same body, different lessons. Take ' + sides.join(' then ') + ' after missing both forks', () => {
      const record = heart(early, calls)
      const sounds = []
      const w = world(record, e => {
        if (e.type === 'lock') sounds.push(e.detail)
      })
      try {
        for (const [index, side] of sides.entries()) {
          assert.ok(here(w))
          const turn = w.locks.turn
          assert.equal(w.describe().fork, index + 1)
          assert.equal(w.locks.index, index)
          const reaction = response(record.personality, index)
          assert.deepEqual(w.locks.reaction, reaction)
          assert.ok(fits(index, side, reaction))
          assert.ok(!fits(index, 3 - side, reaction))
          // No autorun, no new lesson and no skipped checkpoint.
          for (let i = 0; i < 6.5 / dt; i++) w.step()
          assert.ok(here(w))
          for (const type of ['advise', 'rethink', 'jack', 'next', 'example', 'intent'])
            assert.ok(w.action(0, { type, mode: 'task' }))
          assert.ok(w.action(0, { type: 'visit', stage: 5 }))
          assert.ok(w.action(0, { type: 'visit', stage: 4, hall: true }))
          for (const bad of [0, 3, 1.1, '1', null]) assert.ok(pick(w, bad))
          assert.ok(w.action(0, { type: 'path', side, turn, epoch: w.epoch - 1 }))
          assert.equal(pick(w, 3 - side), '')
          assert.ok(pick(w, side))
          wait(w, () => here(w), 18, true)
          assert.equal(w.locks.miss, 3 - side)
          assert.equal(w.locks.index, index)
          assert.ok(pick(w, 3 - side, 0, turn))
          assert.deepEqual(w.locks.reaction, reaction)
          assert.equal(w.opened[5 + 2 * index], 0)
          assert.equal(w.opened[6 + 2 * index], 0)
          assert.equal(w.waking, null)
          assert.equal(w.progress, 4)
          assert.equal(pick(w, side), '')
          wait(w, () => here(w) || w.waking !== null, 19, true)
          assert.equal(w.opened[4 + side + 2 * index], 1)
          assert.equal(w.opened[4 + 3 - side + 2 * index], 0)
          assert.ok(w.members.get(0).pet.rb.translation().z < archZ(index))
          assert.deepEqual(w.members.get(0).personality.params, record.personality.params)
          assert.equal(w.members.get(0).personality.count, record.personality.count)
        }
        assert.equal(w.locks, null)
        assert.ok(w.waking !== null)
        assert.equal(sounds.filter(x => x === 'step').length, 2)
        assert.equal(sounds.filter(x => x === 'chime').length, 2)
        assert.equal(sounds.filter(x => x === 'reply').length, calls ? 2 : 0)
        assert.equal(sounds.filter(x => x === 'open').length, 2)
        assert.equal(sounds.filter(x => x === 'miss').length, 2)
        wait(w, () => !!w.titan, 14)
        assert.equal(w.progress, 5)
        assert.equal(w.action(0, { type: 'visit', stage: 4, hall: true }), '')
        assert.equal(w.locks.index, 0)
        assert.equal(w.progress, 5)
      } finally {
        w.close()
      }
    })
  }

test('A returning guest, their host and a friend arriving during the answer share one set of locks', () => {
  const r = heart(true, true),
    friend = heart(false, false, 494)
  const w = world(r)
  try {
    w.register(1, { ...friend.identity, name: 'Kit', design: friend.active, personality: friend.personality })
    // The guest reached the coil. The host cannot answer in their place.
    openHall(w, 1, 1)
    assert.equal(w.locks.id, 1)
    assert.ok(pick(w, 1, 0))
    assert.equal(pick(w, 2, 1), '')
    wait(w, () => here(w))
    assert.equal(w.locks.index, 1)
    assert.equal(w.locks.reaction.calls, false)
    const old = w.locks.turn
    w.remove(1)
    assert.equal(w.locks.id, 0)
    assert.equal(w.locks.index, 1)
    assert.equal(w.locks.reaction.calls, true)
    assert.ok(pick(w, 1, 0, old))
    assert.equal(pick(w, 2), '')
    wait(w, () => w.waking !== null)
    w.register(2, { ...friend.identity, name: 'Jules', design: friend.active })
    assert.equal(w.members.get(2).brain.mode, 'answer')
    assert.ok(w.members.get(2).pet.rb.translation().z < archZ(1))
    wait(w, () => !!w.titan)
  } finally {
    w.close()
  }
})

test('Checkpoint from before the extension still needs the coil. A stale tab cannot lose the halfway mark', () => {
  let raw = JSON.stringify({ ...heart(false, true), fork: undefined })
  const storage = {
    getItem: k => (k === 'snapyard.lost-heart.1' ? raw : null),
    setItem: (k, v) => {
      raw = v
    },
  }
  const stale = archive(storage),
    now = archive(storage)
  assert.equal(now.fork, 0)
  const w = world(JSON.parse(raw))
  try {
    assert.equal(w.locks, null)
    assert.equal(w.charged, true)
    assert.ok(pick(w, 1))
  } finally {
    w.close()
  }
  now.fork = 2
  assert.ok(storeArchive(storage, now))
  stale.fork = 1
  assert.ok(storeArchive(storage, stale))
  assert.equal(archive(storage).identity.fork, 2)
  const midway = world(JSON.parse(raw))
  try {
    assert.equal(midway.locks.index, 1)
    assert.ok(Math.abs(midway.members.get(0).pet.rb.translation().z - forkZ(1)) < 0.2)
    assert.ok(midway.opened[4] > 0.99)
    assert.equal(midway.action(0, { type: 'yard' }), '')
    assert.equal(midway.action(0, { type: 'resume' }), '')
    assert.equal(midway.locks.index, 1)
    assert.equal(midway.action(0, { type: 'echo' }), '')
    assert.equal(midway.action(0, { type: 'resume' }), '')
    assert.equal(midway.locks.index, 1)
  } finally {
    midway.close()
  }
})

test('A first-time co-op host can inherit the decision even with only a Heart on their jack', () => {
  for (const active of [starter(), creature({ legs: 1 }), creature({ legs: 4, scale: 2, wing: 7, coil: true })]) {
    const w = world({ ...heart(false, true), active })
    try {
      for (const index of [0, 1]) {
        assert.equal(w.locks?.index, index)
        assert.equal(pick(w, 2), '')
        wait(w, () => here(w) || w.waking !== null, 20, true)
      }
      assert.ok(w.waking !== null)
    } finally {
      w.close()
    }
  }
})

// Keep both wrong turns in these runs. Extra-wide wings can jam at a
// post on the way out. Long tails can get caught coming back to the pad.
test('Spreading the frame lets full-span wings and long bodies pass both gates after a miss', () => {
  for (const size of [2, 4, 6, 8, 10, 12])
    for (const axis of ['x', 'z', 'y']) {
      const d = creature({
        scale: 2,
        legs: 4,
        tail: axis === 'z' ? size : 2,
        wing: axis === 'x' ? 0 : 7,
        coil: true,
      })
      if (axis === 'x')
        for (const sign of [-1, 1]) {
          for (let i = 2; i < size; i++) d.cells.push(point(i * sign, 0, 0, 'brick'))
          d.cells.push(point(sign * size, 0, 0, 'wing', 7))
        }
      if (axis === 'y') for (let i = 2; i <= size; i++) d.cells.push(point(0, i, 0, 'brick'))
      assert.equal(limits(d, 4), '')
      const w = world({ ...heart(true, true), active: d })
      try {
        for (const [index, side] of [1, 2].entries()) {
          for (const option of [3 - side, side]) {
            wait(w, () => here(w) && w.t - w.locks.at > 0.8, 2, true)
            assert.equal(w.locks.index, index)
            assert.equal(pick(w, option), '')
            wait(w, () => here(w) || w.waking !== null, 29, true)
            if (option !== side) assert.equal(w.locks.miss, option)
          }
        }
        assert.ok(w.waking !== null)
      } finally {
        w.close()
      }
    }
})
test('The bell boundary and a very quiet voice still give one answer each', () => {
  for (const step of [0, hall.strike - 1e-9, hall.strike, hall.strike + 1e-9])
    for (const calls of [false, true])
      for (const index of [0, 1]) assert.notEqual(fits(index, 1, { step, calls }), fits(index, 2, { step, calls }))
})
