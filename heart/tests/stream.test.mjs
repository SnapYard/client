import test from 'node:test'
import assert from 'node:assert/strict'
import { Island } from '../sim/island.mjs'
import { Following, Telling, shown } from '../sim/stream.mjs'
import { validEvent, validMoment } from '../client/checked.mjs'
import { sharedVisit, validVisit } from '../client/manifest.mjs'
import { R, creature, choosePath, helpSpan } from './builders.mjs'
import { observations } from '../sim/paths.mjs'
import { freshPersonality, shape } from '../sim/personality.mjs'
import { heart } from './lock-view.mjs'
import { crew } from './crew.mjs'

const round = s => JSON.parse(JSON.stringify(s, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)))
const forms = {
  0: creature(),
  1: creature({ legs: 4, weight: 1, tail: 1, scale: 1 }),
  3: creature({ legs: 4, wing: 5.6, scale: 2 }),
}
/** An owner who plays, and a friend who has to understand every moment of it. */
function play(save) {
  const seen = { modes: new Set(), extras: new Set(), scenes: 0, frames: 0 },
    w = new Island(R, e => assert.ok(validEvent(round(e)), 'refused ' + JSON.stringify(e)), save)
  w.register(0, { ...save.identity, design: save.active, personality: save.personality })
  for (const id of [1, 2, 3]) w.register(id)
  const telling = new Telling(),
    following = new Following(validMoment)
  let known, ticks
  const run = (seconds, each = () => {}) => {
    for (let n = 0; n < seconds * 60; n++) {
      each()
      w.input(1, { x: Math.sin(w.t), z: -Math.cos(w.t * 0.6), up: Math.sin(w.t * 3) > 0.9 })
      if (n % 100 === 0) w.action(2, { type: 'point', x: 0, y: 1, z: 1 })
      w.step()
      if (known !== w.revision) {
        known = w.revision
        const info = JSON.parse(JSON.stringify(sharedVisit(w.describe())))
        for (const id of w.visitors.keys())
          assert.ok(validVisit(info, id), 'refused ' + JSON.stringify(info).slice(0, 900))
      }
      ticks = (ticks ?? 0) + 1
      if (ticks % 3) continue
      const word = JSON.parse(JSON.stringify(telling.next(w.sample(), ticks * 16)))
      if (word.kind === 'scene') seen.scenes++
      else seen.frames++
      const got = following.hear(word)
      assert.ok(got, 'refused ' + JSON.stringify(shown(w.sample())))
      assert.deepEqual(got, round(shown(w.sample())))
      seen.modes.add(got.players[0].mind.mode)
      for (const o of [got, got.players[0], got.players[0].mind, got.players[0].pet])
        for (const [k, v] of Object.entries(o)) if (v != null) seen.extras.add(k)
    }
  }
  const ok = (type, more) => {
    let no
    // A lift on its way has to arrive first.
    for (let n = 0; n < 40 && (no = w.action(0, { type, ...more })) === 'The lift is moving.'; n++) run(0.5)
    assert.equal(no, '', type)
  }
  return { w, run, ok, seen }
}

test('Everything that honest play brings about arrives as it was, in every room', () => {
  const { w, run, ok, seen } = play({ progress: 5, forms, active: forms[3], identity: { seed: 713, name: 'Mochi' } })
  try {
    run(12)
    for (const stage of [0, 1, 2, 3, 4]) {
      ok('visit', { stage })
      run(1)
      ok('jack')
      run(0.5)
      ok('draft', { ticket: w.bench.ticket, design: [forms[0], forms[1], forms[1], forms[3], forms[3]][stage] })
      ok('fit', { ticket: w.bench.ticket, name: 'Mochi' })
      run(2)
      ok('intent', { mode: 'task' })
      run(45, () => {
        const q = w.members.get(0).brain.prompt
        if (q && w.t - q.at > 1)
          for (const pick of ['curious', 'bold', 'friendly', 'focused', 'careful'])
            if (!w.action(0, { type: 'example', level: q.level, id: q.id, rev: q.rev, epoch: q.epoch, pick })) break
      })
      if (w.cleared && w.action(0, { type: 'next' }) === '') run(8)
    }
    ok('visit', { stage: 1 })
    ok('intent', { mode: 'point', p: { x: 1, y: 0, z: 0 } })
    run(3)
    ok('echo')
    ok('guide')
    run(25)
    ok('resume')
    ok('yard')
    run(1)
    ok('shuffle')
    run(25)
    assert.ok(seen.frames > 10 * seen.scenes, 'whole scenes are few: ' + seen.scenes + ' in ' + seen.frames)
    for (const k of [
      'key',
      'garden',
      'lane',
      'point',
      'ball',
      'path',
      'reason',
      'passage',
      'prompt',
      'consider',
      'watching',
    ])
      assert.ok(seen.extras.has(k), 'never seen: ' + k)
  } finally {
    w.close()
  }
})

test('The bridge, with its falls and what is tried after them, arrives as it was', () => {
  const all = new Set()
  for (const [pick, where, k] of [
    ['bold', 'drive', 0],
    ['curious', 'drive', 1],
    ['friendly', 'keeper', 3],
  ]) {
    const { w, run, ok, seen } = play({
      progress: 2,
      forms,
      active: creature({ scale: 2, wing: 1.9 }),
      identity: { seed: 123, name: 'P' },
      personality: shape(freshPersonality(123), observations[where], k, 1, 123).next,
    })
    try {
      run(1)
      ok('intent', { mode: 'task' })
      run(96, () => {
        const m = w.members.get(0),
          q = m.brain.prompt
        if (q) w.action(0, { type: 'example', level: q.level, id: q.id, rev: q.rev, epoch: q.epoch, pick })
        helpSpan(w, m)
      })
      assert.ok(w.cleared)
      for (const k of seen.extras) all.add(k)
    } finally {
      w.close()
    }
  }
  for (const k of ['cross', 'span', 'paddling']) assert.ok(all.has(k), 'never seen: ' + k)
})

test('The last gates and the way up to the deck arrive as they were', () => {
  const save = heart(true, true)
  const { w, run, seen } = play({ ...save, forms })
  try {
    run(80, () => choosePath(w))
    assert.equal(w.stage, 5)
    for (const k of ['locks', 'waking', 'answer']) assert.ok(seen.extras.has(k), k)
  } finally {
    w.close()
  }
})

test('A frame can be lost, and one without its scene is left out', () => {
  const { w } = play({ progress: 5, forms, active: forms[3], identity: {} })
  try {
    const [telling, a, b] = [new Telling(), new Following(validMoment), new Following(validMoment)],
      first = telling.next(w.sample(), 0)
    a.hear(first)
    for (let n = 1; n < 30; n++) {
      w.step()
      const m = telling.next(w.sample(), n)
      // Whole scenes are never lost on the way.
      if (m.kind === 'scene') a.hear(m)
      if (n % 7 || m.kind === 'scene') continue
      assert.deepEqual(a.hear(m), round(shown(w.sample())))
      assert.equal(b.hear(m), undefined)
    }
    assert.ok(b.hear(telling.scene))
    for (const moved of [undefined, 5, '', 'A', 'A_____', '!', 'gggg', '_'.repeat(5000), 'B'.repeat(9999)])
      assert.equal(a.hear({ kind: 'frame', n: telling.n, moved }), undefined)
  } finally {
    w.close()
  }
})

const nasty = [
  undefined,
  null,
  -1,
  1e300,
  0.5,
  99,
  'x',
  'constructor',
  '__proto__',
  'y'.repeat(300),
  true,
  [],
  {},
  [null],
  { length: 1e9 },
  Array(5000).fill(0),
]
/** Each value inside, with a way to put another there and take it back. */
function* places(o) {
  for (const k of Object.keys(o)) {
    yield v => {
      const old = o[k]
      o[k] = v
      return () => (o[k] = old)
    }
    if (o[k] && typeof o[k] === 'object') yield* places(o[k])
  }
}
const numbers = o =>
  typeof o === 'number' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(v => numbers(v)) : []
test('Whatever an owner sends, a friend’s page never throws and takes in nothing that is nowhere', async () => {
  let tried = 0,
    refused = 0
  for (const progress of [0, 2, 5]) {
    const it = await crew(progress, 1)
    it.run(1)
    it.act('jack')
    it.run(0.5)
    const [friend] = it.friends,
      { link, seen } = friend,
      { sim } = it.owner.link
    const info = JSON.parse(JSON.stringify(sharedVisit(sim.describe()))),
      scene = JSON.parse(JSON.stringify(new Telling().next(sim.sample(), 0))),
      bench = { kind: 'bench', epoch: sim.epoch, bench: structuredClone(info.bench) },
      clean = structuredClone(info),
      event = { kind: 'event', event: { type: 'voice', id: 0, detail: '', epoch: sim.epoch } }
    for (const m of [{ kind: 'info', info }, scene, bench, event, { kind: 'error', message: 'No', again: true }])
      for (const put of places(m))
        for (const v of nasty) {
          const back = put(v)
          link.broken = false
          link.info = structuredClone(clean)
          link.net.frames.length = 0
          tried++
          assert.doesNotThrow(() => friend.hear(m))
          if (link.broken) refused++
          assert.ok(validVisit(link.info, 1))
          for (const f of link.net.frames) assert.ok(numbers(f).every(n => Math.abs(n) < 1e12))
          back()
        }
    link.broken = false
    for (const m of [{}, { kind: 'info' }, { kind: 'scene' }, { kind: 'frame' }, { kind: 'bench' }, { kind: 'event' }])
      assert.doesNotThrow(() => friend.hear(m))
    link.broken = false
    seen.closed.length = 0
    friend.hear({ kind: 'info', info: { ...info, stage: 99 } })
    friend.hear({ kind: 'info', info: { ...info, stage: 99 } })
    assert.deepEqual(seen.closed, ['scene'], 'told once, with the card that there is')
    assert.ok(link.broken)
  }
  assert.ok(tried > 5000 && refused > 500, tried + ' tried, ' + refused + ' refused')
})

test('A scene that the page cannot open ends the visit instead of stopping the game', async t => {
  t.mock.method(console, 'error', () => {})
  const it = await crew(1, 1)
  it.run(0.5)
  const [{ link, hear, seen }] = it.friends
  link.h.info = () => {
    throw Error('No such room')
  }
  assert.doesNotThrow(() => hear({ kind: 'info', info: structuredClone(link.info) }))
  assert.deepEqual(seen.closed, ['scene'])
})
