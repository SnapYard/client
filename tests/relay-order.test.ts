// What the relay says to whom, word by word and in the order that it says it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINK, watched } from './overheard.ts'
import { until } from './relays.ts'

test('a world from its first word to its last, in the relay’s own words', async t => {
  const { call, did, notes, r } = await watched(t),
    host = await call('host', '1.1.1.1', { does: 'host' }),
    { code, key } = host.told()
  await did('host < w{"code":"<code 0>","key":"<key 1>","guests":[]}', 'host < .122000')
  const ann = await call('ann', '2.2.2.2', { does: 'join', code })
  await did('ann < w{"key":"<key 2>"}', 'ann < .122000', 'host < +1')
  const bob = await call('bob', '3.3.3.3', { does: 'join', code })
  await did('bob < w{"key":"<key 3>"}', 'bob < .122000', 'host < +2')

  // What it passes on. A letter that it does not know, or a guest who is not there, is nothing to anybody.
  host.say('m1,2 to both')
  host.say('d2 to bob')
  host.say('m9 to nobody')
  host.say('m1x no such number')
  host.say('? what')
  ann.say('mfrom ann')
  ann.say('dalso from ann')
  ann.say('? what')
  await until(() => bob.got.length === 4 && host.got.length === 6, 'all of it')
  assert.deepEqual(ann.got.slice(2), ['mto both'])
  assert.deepEqual(bob.got.slice(2), ['mto both', 'mto bob'])
  assert.deepEqual(host.got.slice(4), ['m1 from ann', 'm1 also from ann'])
  await did()

  // A guest whose line drops, and one who calls again while their old line is still there.
  ann.s.terminate()
  await until(() => notes.some(n => /guest 1 cut off/.test(n)), 'the relay to notice')
  await did()
  const again = await call('ann again', '2.2.2.2', { does: 'join', code, key: ann.told().key })
  await did('ann again < w{"key":"<key 2>"}', 'ann again < .122000', 'host < ~1')
  const third = await call('ann a third time', '2.2.2.2', { does: 'join', code, key: ann.told().key })
  await did('ann again cut', 'ann a third time < w{"key":"<key 2>"}', 'ann a third time < .122000', 'host < ~1')
  assert.equal(again.end, '1006')

  // The host does the same, and hears who is there.
  const back = await call('host again', '1.1.1.1', { does: 'host', code, key })
  await did(
    'host cut',
    'host again < w{"code":"<code 0>","key":"<key 1>","guests":[1,2]}',
    'host again < .122000',
    'host again < ~1',
    'ann a third time < ~',
    'host again < ~2',
    'bob < ~',
  )
  bob.say('q')
  await did('bob closed 4003', 'host again < -2')
  // Taken out, and sent away for good. Numbers are never used again.
  back.say('x1')
  await did('ann a third time closed 4001', 'host again < -1')
  const cat = await call('cat', '4.4.4.4', { does: 'join', code, who: 'the-browser-of-cat' })
  await did('cat < w{"key":"<key 4>"}', 'cat < .122000', 'host again < +3')
  back.say('b3')
  await did('cat closed 4004', 'host again < -3')
  await call('cat again', '5.5.5.5', { does: 'join', code, who: 'the-browser-of-cat' })
  await did('cat again closed 4004')
  const dan = await call('dan', '6.6.6.6', { does: 'join', code }),
    eve = await call('eve', '7.7.7.7', { does: 'join', code })
  await did(
    ...['dan < w{"key":"<key 5>"}', 'dan < .122000', 'host again < +4'],
    ...['eve < w{"key":"<key 6>"}', 'eve < .122000', 'host again < +5'],
  )
  back.say('q')
  await did('host again closed 4003', 'dan closed 4003', 'eve closed 4003')
  await until(() => [cat, dan, eve, back, bob, third].every(c => c.end), 'all to have heard')
  assert.deepEqual(
    [cat, dan, eve, back, bob, third].map(c => c.end),
    ['4004', '4003', '4003', '4003', '4003', '4001'],
  )
  assert.equal(r.worlds.size, 0)
  assert.deepEqual(notes, [
    'Island 1, host opened',
    'Island 1, guest 1 joined',
    'Island 1, guest 2 joined',
    'Island 1, guest 1 cut off: their side closed (1006)',
    'Island 1, guest 1 came back',
    'Island 1, guest 1 came back',
    'Island 1, host came back',
    'Island 1, guest 2 left',
    'Island 1, guest 1 sent away by the host',
    'Island 1, guest 3 joined',
    'Island 1, guest 3 sent away by the host',
    'Island 1, guest 4 joined',
    'Island 1, guest 5 joined',
    'Island 1, host closed it',
  ])
})
test('who is given up after a silence, and who is shown out for what they say', async t => {
  const { call, did, notes, r, numbers } = await watched(t, { secret: '', grace: 120 }),
    open = async (n: number) => {
      const host = await call('host', '', { does: 'host' }),
        { code } = host.told(),
        guests = []
      for (let i = 1; i <= n; i++) guests.push(await call(`guest ${i}`, '', { does: 'join', code }))
      return { host, guests }
    },
    from = () => notes.splice(0).filter(n => !/opened|joined/.test(n))
  const a = await open(2)
  await did(
    ...['host < w{"code":"<code 0>","key":"<key 1>","guests":[]}', 'host < .122000'],
    ...['guest 1 < w{"key":"<key 2>"}', 'guest 1 < .122000', 'host < +1'],
    ...['guest 2 < w{"key":"<key 3>"}', 'guest 2 < .122000', 'host < +2'],
  )
  a.guests[0].s.terminate()
  await did('host < -1')
  a.host.s.terminate()
  await did('guest 2 closed 4003')
  assert.deepEqual(from(), [
    'Island 1, guest 1 cut off: their side closed (1006)',
    'Island 1, guest 1 did not come back',
    'Island 1, host cut off: their side closed (1006)',
    'Island 1, host did not come back',
  ])
  const b = await open(2)
  from()
  await until(() => b.host.got.includes('+2'), 'both')
  b.guests[0].say(Buffer.from('mx'))
  await until(() => b.host.got.includes('-1') && b.guests[0].end, 'nonsense to be shown out')
  b.host.say('p' + 'x'.repeat(241))
  await until(() => b.host.end && b.guests[1].end, 'too much to be shown out')
  assert.deepEqual(
    [b.guests[0], b.host, b.guests[1]].map(c => c.end),
    ['4006', '4004', '4003'],
  )
  assert.deepEqual(from(), ['Island 2, guest 1 sent nonsense', 'Island 2, host sent too much'])
  assert.equal(r.worlds.size, 0)
  // Why it ended lines, in the numbers.
  const { ended } = await numbers(),
    counted = Object.fromEntries(ended.filter(e => e.all).map(e => [e.why, e.all]))
  assert.deepEqual(counted, { over: 2, nonsense: 1, much: 1 })
})
test('a party from island to island, on both lines of everybody in it', async t => {
  const { call, did, r } = await watched(t),
    party = (who: string, key?: string) => ({ does: 'party', party: LINK, island: 'island', who, key }),
    a = await call('ann', '1.1.1.1', party('browser-of-ann')),
    b = await call('bob', '2.2.2.2', party('browser-of-bob')),
    state = (me: number, lead: number, island: string, code: string | null) =>
      `< P{"me":${me},"lead":${lead},"island":"${island}","code":${code ? `"<code ${code}>"` : null},"nth":0}`
  await did(
    ...['ann < w{"key":"<key 0>"}', 'ann < .122000', `ann ${state(1, 1, 'island', null)}`],
    ...['bob < w{"key":"<key 1>"}', 'bob < .122000', `bob ${state(2, 1, 'island', null)}`],
  )
  const world = await call('ann’s world', '1.1.1.1', { does: 'host', party: LINK, seat: a.told().key })
  await until(() => b.got.at(-1)!.includes(world.told().code), 'the other to hear')
  // The members hear of the world before its host does, so its code is not known to the test yet.
  await did(
    ...[a, b].map(
      (_, i) => `${['ann', 'bob'][i]} ${state(i + 1, 1, 'island', null).replace('null', `"${world.told().code}"`)}`,
    ),
    'ann’s world < w{"code":"<code 2>","key":"<key 3>","guests":[]}',
    'ann’s world < .122000',
  )
  const guest = await call('bob in it', '2.2.2.2', { does: 'join', code: world.told().code, seat: b.told().key })
  await did('bob in it < w{"key":"<key 4>"}', 'bob in it < .122000', 'ann’s world < +1')
  // The leader takes both elsewhere: they hear where, and then the world closes.
  a.say('tdesert')
  await did(
    `ann ${state(1, 1, 'desert', null)}`,
    `bob ${state(2, 1, 'desert', null)}`,
    'ann’s world closed 4003',
    'bob in it closed 4003',
  )
  await until(() => guest.end, 'its end')
  const next = await call('ann’s next', '1.1.1.1', { does: 'host', party: LINK, seat: a.told().key })
  await call('bob in that', '2.2.2.2', { does: 'join', code: next.told().code, seat: b.told().key })
  await until(() => next.got.includes('+1'), 'both there')
  await did(
    ...[1, 2].map(
      n => `${n === 1 ? 'ann' : 'bob'} ${state(n, 1, 'desert', null).replace('null', `"${next.told().code}"`)}`,
    ),
    'ann’s next < w{"code":"<code 5>","key":"<key 6>","guests":[]}',
    'ann’s next < .122000',
    'bob in that < w{"key":"<key 7>"}',
    'bob in that < .122000',
    'ann’s next < +1',
  )
  // She makes him the leader, and he opens it anew.
  next.say('l1')
  await did(
    `bob ${state(2, 2, 'desert', null)}`,
    `ann ${state(1, 2, 'desert', null)}`,
    'ann’s next closed 4003',
    'bob in that closed 4003',
  )
  const his = await call('bob’s world', '2.2.2.2', { does: 'host', party: LINK, seat: b.told().key })
  await call('ann in it', '1.1.1.1', { does: 'join', code: his.told().code, seat: a.told().key, who: 'browser-of-ann' })
  await until(() => his.got.includes('+1'), 'both there')
  await did(
    ...[2, 1].map(
      n => `${n === 1 ? 'ann' : 'bob'} ${state(n, 2, 'desert', null).replace('null', `"${his.told().code}"`)}`,
    ),
    'bob’s world < w{"code":"<code 8>","key":"<key 9>","guests":[]}',
    'bob’s world < .122000',
    'ann in it < w{"key":"<key 10>"}',
    'ann in it < .122000',
    'bob’s world < +1',
  )
  // And sends her away for good: out of the party first, and then out of the world.
  his.say('b1')
  await did('ann closed 4004', 'ann in it closed 4004', 'bob’s world < -1')
  await call('ann again', '1.1.1.1', party('browser-of-ann'))
  await did('ann again closed 4004')
  b.say('q')
  await did('bob closed 4003')
  his.say('q')
  await did('bob’s world closed 4003')
  assert.deepEqual([r.worlds.size, r.parties.size], [0, 0])
})
test('something long is announced, and whoever cannot take any more is cut off and may come back', async t => {
  const { call, notes, numbers } = await watched(t, { secret: '' }),
    host = await call('host', '', { does: 'host' }),
    { code } = host.told(),
    a = await call('ann', '', { does: 'join', code }),
    b = await call('bob', '', { does: 'join', code })
  await until(() => host.got.includes('+2'), 'both')
  const before = (await numbers()).limits.find(l => l.name === 'share')!.used
  // Each frame counts as often as it goes out, for the address that it is from: here four bytes, two of them the header, to two guests.
  host.say('m1,2 x')
  await until(() => a.got.at(-1) === 'mx' && b.got.at(-1) === 'mx', 'it to arrive')
  a.say('mx')
  await until(() => host.got.at(-1) === 'm1 x', 'the answer')
  assert.equal((await numbers()).limits.find(l => l.name === 'share')!.used - before, 2 * 4 + 6)
  // Said before it, so that a slow line is not taken for a dead one: the milliseconds that it may take.
  host.say(`m1 ${'x'.repeat(100_000)}`)
  host.say(`d1 ${'y'.repeat(31_000)}`)
  await until(() => a.got.length === 6, 'the long one')
  assert.deepEqual(
    a.got.slice(3).map(m => m.slice(0, 8)),
    [':2501', 'mxxxxxxx', 'myyyyyyy'],
  )
  a.say(`m${'z'.repeat(40_000)}`)
  await until(() => host.got.at(-1)!.endsWith('z'), 'the long answer')
  assert.equal(host.got.at(-2), ':1001')

  const line = (b.s as unknown as { _socket: { pause(): void } })._socket
  line.pause()
  for (let i = 0; i < 2; i++) host.say(`m2 ${'x'.repeat(3.9e6)}`)
  await until(() => notes.includes('Island 1, guest 2 cut off: too far behind'), 'it to have enough')
  assert.equal((await numbers()).ended.find(e => e.why === 'behind')!.all, 1)
  assert.ok(!host.got.includes('-2'), 'the place is still theirs')
  b.s.terminate()
  await call('bob again', '', { does: 'join', code, key: b.told().key })
  await until(() => host.got.at(-1) === '~2', 'them to be back')
})
test('each way of being turned away has its own code, and is counted by its reason', async t => {
  const { call, numbers, r } = await watched(t, { secret: '', worldsPerAddress: 2, guests: 1 }),
    host = await call('host', '', { does: 'host' }),
    { code, key } = host.told(),
    end = async (first: object) => (await call('?', '', first)).end
  assert.equal(await end({ does: 'host', code, key: 'wrong' }), '4001')
  assert.equal(await end({ does: 'host', code: 'nowhere', key }), '4001')
  assert.equal(await end({ does: 'join', code: 'nowhere' }), '4001')
  assert.equal(await end({ does: 'join', code, key: 'wrong' }), '4001')
  assert.equal(await end({ does: 'dance' }), '4006')
  await call('ann', '', { does: 'join', code })
  assert.equal(await end({ does: 'join', code }), '4002')
  host.say('x1')
  await until(() => host.got.includes('-1'), 'her to go')
  host.s.terminate()
  await until(() => !r.worlds.get(code)!.host.socket, 'the relay to notice')
  assert.equal(await end({ does: 'join', code }), '4007')
  // Whoever has used up their pace does not begin afresh by closing a world and opening another. Without the word for a day that is over.
  const heavy = await call('heavy', '', { does: 'host' })
  heavy.say(`m9 ${'x'.repeat(3.9e6)}`)
  heavy.say(`m9 ${'x'.repeat(3.9e6)}`)
  heavy.say('q')
  await until(() => heavy.end, 'its end')
  assert.equal(await end({ does: 'host' }), '4005')
  const { refused } = await numbers()
  assert.deepEqual(Object.fromEntries(refused.filter(e => e.all).map(e => [e.why, e.all])), {
    nonsense: 1,
    gone: 4,
    full: 1,
    wait: 1,
    busy: 1,
  })
})
test('when a party’s world closes by itself, the party hears of it before any line of that world is closed', async t => {
  const { call, did, skip } = await watched(t),
    party = (who: string) => ({ does: 'party', party: LINK, island: 'island', who }),
    a = await call('ann', '1.1.1.1', party('browser-of-ann')),
    b = await call('bob', '2.2.2.2', party('browser-of-bob')),
    host = await call('ann’s world', '1.1.1.1', { does: 'host', party: LINK, seat: a.told().key })
  await call('bob in it', '2.2.2.2', { does: 'join', code: host.told().code, seat: b.told().key })
  await until(() => host.got.includes('+1'), 'both there')
  await skip()
  host.say('q')
  await did(
    'ann < P{"me":1,"lead":1,"island":"island","code":null,"nth":0}',
    'bob < P{"me":2,"lead":1,"island":"island","code":null,"nth":0}',
    'ann’s world closed 4003',
    'bob in it closed 4003',
  )
})
test('somebody who leads a party and is kept out of its world is sent away in the log too, though the world closes first', async t => {
  const { call, did, notes, skip } = await watched(t),
    ann = await call('ann', '1.1.1.1', { does: 'party', party: LINK, island: 'island', who: 'browser-of-ann' }),
    world = await call('the world', '1.1.1.1', { does: 'host', party: LINK, seat: ann.told().key })
  await call('ann in it', '2.2.2.2', { does: 'join', code: world.told().code, seat: ann.told().key })
  await call('bob', '3.3.3.3', { does: 'party', party: LINK, island: 'island', who: 'browser-of-bob' })
  await skip()
  world.say('b1')
  await did(
    'ann closed 4004',
    'bob < P{"me":2,"lead":2,"island":"island","code":null,"nth":0}',
    'the world closed 4003',
    'ann in it closed 4003',
  )
  assert.deepEqual(notes, [
    'Island 1, host opened',
    'Island 1, guest 1 joined',
    'Island 1, guest 1 sent away by the host',
  ])
})
