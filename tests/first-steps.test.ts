// The box of first steps: who sees it, what counts as done, and what it says for keys and for fingers.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ISLANDS } from '../src/core/island.ts'
import { run } from './help.ts'
import { pilot, yard } from './prompts.ts'

const { achieved, finished, lines, offers, welcome, written } = await import('../src/game/first-steps/rules.ts'),
  { lifts } = await import('../src/game/touch/aboard.ts')
type Check = Parameters<typeof written>[1] extends ReadonlySet<infer C> ? C : never
type Now = Parameters<typeof achieved>[1]
type Telling = Parameters<typeof lines>[1]

const island = (id: string) => ISLANDS.find(i => i.id === id)!,
  green = island('island'),
  amber = island('desert'),
  done = (...c: Check[]) => new Set(c),
  /** At rest, on foot, with nothing done. */
  rest: Now = { dropped: false, kind: null, jacked: false, pulling: false, speed: 0, aloft: false, height: 0 },
  foot: Telling = { vehicles: green.vehicles, touch: false, kind: null, jacked: false, near: 'car', lift: 0 },
  marks = { done: 'x', now: '>', later: ' ' },
  /** The box as it reads: a cross for what is done, an arrow for where they are, and keys in brackets. */
  box = (c: Set<Check>, t: Partial<Telling> = {}) =>
    lines(c, { ...foot, ...t }).map(
      l => `${marks[l.look]} ${l.says.map(w => (typeof w === 'string' ? w : `[${w.key}]`)).join('')}`,
    ),
  /** What is done after these moments, one after another. */
  after = (...moments: Partial<Now>[]) => {
    const c = done()
    for (const m of moments) for (const more of achieved(c, { ...rest, ...m })) c.add(more)
    return c
  }

test('it begins with the walk to the car or the plane', () => {
  assert.deepEqual(box(done()), [
    '> Walk up to the car or plane and press [F] to drop it off the jack',
    '  Press [F] to get in',
    '  Then drive or fly',
  ])
  assert.match(box(done(), { vehicles: amber.vehicles })[0], /the buggy or skiff and press/)
})

test('off the jack, in, and away in the car', () => {
  assert.equal(box(after({ dropped: true }))[1], '> Press [F] to get in')
  const c = after({ dropped: true }, { kind: 'car' })
  assert.deepEqual(box(c, { kind: 'car' }).slice(1), [
    'x Press [F] to get in',
    '> [W A S D] to drive',
    '  Press [F] to get out',
  ])
  const drove = after({ dropped: true }, { kind: 'car', pulling: true, speed: 4 })
  assert.deepEqual([...drove], ['dropped', 'seated', 'driven'])
  assert.deepEqual(box(drove, { kind: 'car' }).slice(2), ['x [W A S D] to drive', '> Press [F] to get out'])
  assert.ok(!finished(drove))
})

test('getting out is the end, and only after driving or flying', () => {
  const sat = { dropped: true, kind: 'car' } as const,
    went = { ...sat, pulling: true, speed: 4 }
  assert.deepEqual([...after(sat, {}, sat)], ['dropped', 'seated'], 'in and out again without driving')
  assert.ok(finished(after(sat, went, {})))
  const up = { kind: 'plane', aloft: true, height: 30, speed: 9 } as const
  assert.ok(finished(after({ dropped: true, kind: 'plane' }, up, { height: 30 })), 'high in the air as well')
  assert.ok(!finished(done('seated', 'driven', 'left')), 'what is missing is still asked for')
})

test('getting in first is as good, and G then drops it', () => {
  const c = after({ kind: 'plane', jacked: true })
  assert.deepEqual(box(c, { kind: 'plane', jacked: true, lift: 2 }), [
    '> Press [G] to drop it off the jack',
    'x Press [F] to get in',
    '  Press [2] to take off',
    '  [W A S D] to fly',
    '  Press [2] to land, then [F] to get out',
  ])
  assert.deepEqual([...after({ kind: 'plane', jacked: true }, { kind: 'plane', dropped: true })], ['seated', 'dropped'])
  // One of the two is down, and they sit in the other.
  assert.equal(
    box(done('dropped', 'seated'), { kind: 'plane', jacked: true, lift: 2 })[2],
    '> Press [G] to drop it off the jack',
  )
  // Up on the lift of a garage after a drive, what they did still reads as they did it.
  assert.equal(box(done('dropped', 'seated', 'driven'), { kind: 'car', jacked: true })[2], 'x [W A S D] to drive')
})

test('the plane takes off and then flies, and is not flown by a taxi or a hop', () => {
  const sat: Partial<Now>[] = [{ dropped: true, kind: 'plane' }],
    up = { kind: 'plane', aloft: true, height: 6 } as const
  assert.ok(!finished(after(...sat, { kind: 'plane', pulling: true, speed: 9 })), 'on its wheels')
  assert.deepEqual([...after(...sat, { ...up, height: 1, speed: 9 })], ['dropped', 'seated'], 'a hop off the jack')
  assert.deepEqual([...after(...sat, { ...up, jacked: true, speed: 9 })], ['dropped', 'seated'], 'on the jack')
  const rose = after(...sat, up)
  assert.deepEqual(box(rose, { kind: 'plane', lift: 2 }).slice(2), [
    'x Press [2] to take off',
    '> [W A S D] to fly',
    '  Press [2] to land, then [F] to get out',
  ])
  assert.ok(!finished(rose))
  const flew = after(...sat, up, { ...up, speed: 5 })
  assert.ok(!finished(flew))
  // The key is the one that lifts this plane, whatever it is.
  assert.equal(box(flew, { kind: 'plane', lift: 7 })[4], '> Press [7] to land, then [F] to get out')
  assert.ok(finished(after(...sat, up, { ...up, speed: 5 }, {})))
})

test('a car that rolls by itself was not driven, nor is a boat a car', () => {
  assert.deepEqual([...after({ kind: 'car', speed: 5 })], ['seated'])
  assert.deepEqual([...after({ kind: null, pulling: true, speed: 5 })], [])
})

test('what was done stays done, and whoever gets out is not told to drive', () => {
  const c = after({ dropped: true, kind: 'plane' }, { kind: 'plane', aloft: true, height: 5 }, {})
  assert.deepEqual([...c], ['dropped', 'seated', 'aloft'])
  assert.equal(box(c)[2], '> Then drive or fly')
})

test('at the end every line is checked', () => {
  for (const c of [done('dropped', 'seated', 'driven', 'left'), done('dropped', 'seated', 'aloft', 'flown', 'left')])
    for (const kind of ['car', 'plane', null] as const) {
      assert.equal(box(c, { kind, lift: 2 }).length, c.size)
      assert.ok(
        box(c, { kind, lift: 2 }).every(l => l[0] === 'x'),
        `${[...c]} ${kind}`,
      )
    }
})

test('with fingers it names the buttons', () => {
  const t = { touch: true, vehicles: amber.vehicles }
  assert.equal(box(done(), t)[0], '> Walk up to the buggy or skiff and tap [Drop it off the jack]')
  assert.equal(box(done('seated'), { ...t, kind: 'plane', jacked: true })[0], '> Tap [Drop it off the jack]')
  assert.equal(box(done('dropped'), t)[1], '> Tap [Drive] to get in')
  assert.equal(box(done('dropped'), { ...t, near: 'plane' })[1], '> Tap [Pilot] to get in')
  assert.equal(box(done('dropped', 'seated'), { ...t, kind: 'car' })[2], '> Hold [Gas] and steer with the arrows')
  assert.deepEqual(box(done('dropped', 'seated'), { ...t, kind: 'plane' }).slice(2), [
    '> Tap [Up] to take off',
    '  Push the stick to fly',
    '  Tap [Down] to land, then tap [Get out]',
  ])
  assert.equal(box(done('dropped', 'seated', 'driven'), { ...t, kind: 'car' })[3], '> Tap [Get out]')
})

test('it is for somebody new, in a world of their own, where a car and a flyer wait', () => {
  let asked = 0
  const who = {
    island: green,
    visiting: false,
    over: false,
    halfway: '',
    fresh: () => (asked++, true),
  }
  assert.deepEqual(welcome(who), done())
  assert.equal(asked, 1)
  assert.equal(welcome({ ...who, fresh: () => false }), 'seen')
  assert.equal(welcome({ ...who, visiting: true }), null)
  assert.equal(welcome({ ...who, over: true }), null)
  assert.deepEqual(
    ISLANDS.filter(offers)
      .map(i => i.id)
      .sort(),
    ['desert', 'island'],
  )
  for (const i of ISLANDS.filter(i => !offers(i))) assert.equal(welcome({ ...who, island: i }), null, i.id)
  // Whether they have built is costly to say, so nobody else is asked.
  assert.equal(asked, 1)
})

test('another visit goes on where they were, and another island begins again', () => {
  const who = { island: green, visiting: false, over: false, fresh: () => assert.fail('they have begun') }
  assert.deepEqual(
    welcome({ ...who, halfway: written('island', done('seated', 'dropped')) }),
    done('dropped', 'seated'),
  )
  assert.deepEqual(welcome({ ...who, halfway: written('island', done()) }), done())
  assert.deepEqual(welcome({ ...who, halfway: written('desert', done('dropped')) }), done())
  assert.deepEqual(welcome({ ...who, halfway: 'island dropped nonsense' }), done('dropped'))
  assert.deepEqual(welcome({ ...who, halfway: 'island dropped seated aloft' }), done('dropped', 'seated', 'aloft'))
  // They come back in the seat that they were in, and still have to get out of it.
  assert.deepEqual(
    welcome({ ...who, halfway: written('island', done('dropped', 'seated', 'driven')) }),
    done('dropped', 'seated', 'driven'),
  )
  assert.deepEqual(welcome({ ...who, halfway: written('desert', done('dropped', 'seated', 'driven')) }), done())
})

test('the key that it gives for taking off and landing is the one that the row of keys has', () => {
  for (const kind of ['plane', 'skiff'] as const) {
    const y = pilot(kind),
      n = lifts({ sim: y.sim } as never, y.m()).main[0]
    assert.ok(y.row(y.m()).includes(`${n}: Take off`), `${kind}: ${y.row(y.m())}`)
    y.sim.vehicles.press(y.m(), n)
    run(y.sim, 3)
    assert.ok(y.row(y.m()).includes(`${n}: Land`), `${kind}: ${y.row(y.m())}`)
    assert.ok(y.row(y.m()).includes('F: Get out'), `${kind}: ${y.row(y.m())}`)
  }
})

test('F and the words after it are those of the row of keys', () => {
  const y = yard()
  y.stand('ashore')
  y.aim(y.car('seat'))
  assert.ok(y.row().includes('F: Drop it off the jack'), y.row().join())
})
