// Whatever body a player brings to a gate, Pip either gets on or says what is wrong. Nobody is left watching.
import test from 'node:test'
import assert from 'node:assert/strict'
import { creature, R } from './builders.mjs'
import { more, card, flyer, stacked, oneSided } from './shapes.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { limits, kit, starter } from '../sim/trials.mjs'
import { sceneFor } from '../sim/examples.mjs'
import { misses } from '../client/choices.mjs'
import { point } from '../sim/parts.mjs'

/** Seconds that Pip may stay about one place without a word, and the longest walk that a body can make of a gate. */
const BOUND = 20,
  LONGEST = 200
const hauler = { scale: 1, legs: 4, weight: 1, tail: 1 },
  large = { scale: 2, legs: 4 }
const bodies = {
  'the Heart alone': starter(),
  'one leg and nothing else': creature({ legs: 1, eye: false, jaw: false }),
  'a scout without a jaw': creature({ jaw: false }),
  'a scout without an eye': creature({ eye: false }),
  'the Tiny Scout': creature(),
  'the Tiny Scout on one leg': creature({ legs: 1 }),
  'the Tiny Scout on four legs': creature({ legs: 4 }),
  'a blocked eye': more(creature(), [0, 1, -1]),
  'an eye that looks back': card(creature(), 'eye', [0, 1, 0, 2]),
  'an eye to the side': card(creature(), 'eye', [0, 1, 0, 1]),
  'a high jaw': more(card(creature({ eye: false }), 'jaw', [0, 2, -1]), [0, 0, -1], [0, 1, -1], [1, 1, 0, 'eye']),
  'a blocked jaw': more(creature(), [0, 0, -2]),
  'a leg on one side': oneSided(),
  'the Hauler': creature(hauler),
  'the Hauler without a jaw': creature({ ...hauler, jaw: false }),
  'the Hauler on short legs': creature({ ...hauler, n: 1.25 }),
  'no counterweight': creature({ scale: 1 }),
  'a long tail': creature({ scale: 1, legs: 4, tail: 7 }),
  'too much weight behind': stacked({ n: 2.65, weights: 4, tail: 3 }),
  'large without wings': creature(large),
  'the Glider': creature({ scale: 2, wing: 1.9 }),
  'a tiny glider': creature({ wing: 1.9 }),
  'the Flyer': flyer(),
  'the Flyer without a jaw': creature({ ...large, wing: 5.8, jaw: false }),
  'one wing': flyer({ wing: false }),
  'uneven wings': flyer({ R: 2 }),
  'a coil without wings': creature({ ...large, coil: true }),
  'a scout with a coil': creature({ coil: true }),
  'a glider with a coil': creature({ ...large, wing: 1.9, coil: true }),
  'the Flyer with a coil': creature({ ...large, wing: 5.8, coil: true, tail: 1 }),
  'a coil too high': more(flyer({ back: 1 }), ...[2, 3, 4, 5].map(y => [0, y, 0]), [0, 6, 0, 'coil']),
}
const gates = { 'Drain Gate': [0], 'Broken Climb': [1], 'First Glide and bridge': [2], 'Winged Flyer': [3] }
gates['Silent Vault, the spark'] = [4]
gates['Silent Vault, the socket'] = [4, true]

/** What Pip remembers of a keeper who helped at the bridge. */
const memory = { lessons: [], events: ['keeper'] }
/** Sends Pip off and answers its question. Returns how it ended, or nothing if it goes on and on. */
function attempt([stage, charged], design, answer, seed = 123, story) {
  const w = new Expedition(R, () => {}, { progress: stage, charged })
  try {
    w.register(0, { name: 'P', seed, design, story })
    assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
    let from,
      since = 0,
      t = 0,
      idle = 0
    const result = (words, won = false) => ({ words, won, t, idle })
    for (; t < LONGEST; t += 1 / 120) {
      const m = w.members.get(0),
        b = m.brain,
        p = m.pet.rb.translation()
      if (w.cleared || w.locks || (!charged && w.charged)) return result('', true)
      if (b.reason) {
        assert.equal(w.action(0, { type: 'jack' }), '', 'the player can build')
        return result(b.reason)
      }
      // These two have their own card, with Build and Change advice.
      if (b.cross?.phase === 'lesson') return result('bridge ' + b.cross.miss)
      if (b.waiting === 'passage') return result('torn')
      if (b.prompt) {
        const { options } = sceneFor(b.prompt)
        assert.equal(w.action(0, { ...b.prompt, type: 'example', pick: options[answer % options.length].id }), '')
      }
      if (!from || Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z) > 2.4) {
        from = { ...p }
        since = t
      }
      idle = Math.max(idle, t - since)
      if (idle > BOUND) return
      w.step()
    }
  } finally {
    w.close()
  }
}

for (const [gate, at] of Object.entries(gates))
  test(gate + ': every body gets on or says what to change', () => {
    let tried = 0,
      said = 0
    for (const [name, design] of Object.entries(bodies)) {
      if (limits(design, at[0])) continue
      for (const answer of [0, 1, 2]) {
        const r = attempt(at, design, answer)
        assert.ok(r, name + ' goes on without a word')
        tried++
        if (r.won) continue
        said++
        assert.ok(r.words.length > 5, name)
      }
    }
    assert.ok(tried > 30 && said > 20, tried + ' tried, ' + said + ' with words')
  })

test('With a friend in the vault every body still gets on or says what to change, and nobody is worse off', () => {
  const vault = gates['Silent Vault, the spark']
  for (const [name, design] of Object.entries(bodies)) {
    if (limits(design, 4)) continue
    for (const answer of [0, 1, 2]) {
      const r = attempt(vault, design, answer, 123, memory)
      assert.ok(r, name + ' goes on without a word')
      if (r.won) continue
      assert.ok(r.words.length > 5, name)
      assert.ok(!attempt(vault, design, answer).won, name + ' gets on alone, but not with a friend: ' + r.words)
    }
  }
})

test('Bodies thrown together at random get on or say what to change', () => {
  let s = 5077
  const next = n => Math.floor(((s = (s * 48271) % 2147483647) / 2147483647) * n)
  const some = (...list) => list[next(list.length)]
  const sides = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]
  function body(stage) {
    for (;;) {
      let d = creature({
        scale: next(kit(stage).scales),
        legs: 1 + next(4),
        n: stage ? some(0.8, 1.25, 1.9, 2.65) : some(0.8, 1.25),
        tail: next(stage ? 5 : 2),
        weight: stage ? next(2) : 0,
        wing: stage > 1 ? some(0, 1.9, stage > 2 ? 5.8 : 1.5) : 0,
        coil: stage === 4 && !next(2),
      })
      if (limits(d, stage)) continue
      for (let n = next(stage ? 14 : 5); n--;) {
        const c = some(...d.cells),
          [x, y, z] = some(...sides),
          kind = some('brick', 'brick', 'brick', 'eye', 'ballast')
        const taller = { ...d, cells: [...d.cells, point(c.x + x, c.y + y, c.z + z, kind)] }
        if (!limits(taller, stage)) d = taller
      }
      return d
    }
  }
  const vault = gates['Silent Vault, the spark']
  for (let i = 0; i < 120; i++) {
    const at = some(vault, vault, ...Object.values(gates)),
      design = body(at[0]),
      r = attempt(at, design, next(3), 100 + next(500), i % 2 ? memory : undefined)
    assert.ok(r, i + ' goes on without a word: ' + JSON.stringify([at, design]))
  }
})

test('Sun or Moon, Owl or Keeper: every body comes back from the wrong path and through the right one', () => {
  for (const fork of [1, 2])
    for (const [name, design] of Object.entries(bodies)) {
      const w = new Expedition(R, () => {}, { progress: 4, charged: true, fork })
      try {
        w.register(0, { name: 'P', seed: 123, design })
        let busy = 0,
          waking = false
        for (let t = 0; t < 90 && !waking; t += 1 / 120) {
          const q = w.locks
          waking = w.waking !== null || !q
          if (waking) break
          if (q.phase === 'ready') {
            const side = q.miss ? 3 - q.miss : 1
            assert.equal(w.action(0, { type: 'path', side, epoch: w.epoch, turn: q.turn }), '')
            busy = 0
          }
          busy += 1 / 120
          assert.ok(busy < BOUND, name + ' is lost in the hall: ' + q.phase)
          w.step()
        }
        assert.ok(waking, name)
      } finally {
        w.close()
      }
    }
})

test('A body that can hardly move says so', () => {
  const heavy = more(creature({ legs: 4, n: 0.8, tail: 4, weight: 1, wing: 1.9 }), [-1, -1, 2, 'eye', 0, 1])
  assert.equal(limits(heavy, 4), '')
  const r = attempt([4], heavy, 0)
  assert.match(r.words, /hardly move/)
  assert.ok(r.t < BOUND)
})

test('At the high socket the words name what this body needs, and that helps', () => {
  const socket = gates['Silent Vault, the socket'],
    coil = { ...large, coil: true }
  const tower = wing => {
    const d = creature({ ...coil, wing })
    for (const x of [-1, 1]) d.cells.push(point(x, 1, 0))
    for (let i = 0; i < 18; i++) d.cells.push(point((i % 3) - 1, 2 + Math.floor(i / 3), 0))
    return d
  }
  for (const [design, words, better] of [
    [creature(coil), /Add a long wing on each side/, creature({ ...coil, wing: 2.65 })],
    [flyer({ wing: false }), /Give each side a wing/],
    [creature({ ...coil, wing: 1.9 }), /Short wings can’t climb/, creature({ ...coil, wing: 2.65 })],
    [tower(2.3), /longer wings or a lighter body/, tower(5.8)],
    [tower(2.3), /longer wings or a lighter body/, creature({ ...coil, wing: 2.3 })],
  ]) {
    assert.match(attempt(socket, design, 0).words, words)
    if (better) assert.ok(attempt(socket, better, 0).won, String(words))
  }
})

test('After a fall from the bridge the words name what helps', () => {
  const bridge = gates['First Glide and bridge'],
    [race, brake, keeper] = [0, 1, 2],
    tiny = creature({ wing: 1.9 })
  assert.match(misses.slow, /the brake or the keeper/)
  assert.equal(attempt(bridge, tiny, race).words, 'bridge slow')
  for (const answer of [brake, keeper]) assert.ok(attempt(bridge, tiny, answer).won)
  for (const words of Object.values(misses)) assert.ok(words.length <= 80, words)
})
