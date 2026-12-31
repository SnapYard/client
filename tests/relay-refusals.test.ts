// Whom the relay turns away, and that nonsense and floods do it no harm.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { Parties } from '../relay/parties.ts'
import { CLOSED } from '../relay/server.ts'
import { LINK, watched } from './overheard.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'

test('a full world, too many worlds and a stranger’s page are turned away', async t => {
  const { url } = await relay(t, {
      guests: 1,
      worldsPerAddress: 1,
      origins: ['https://snapyard.org'],
      secret: 'let-me-in',
    }),
    good = { origin: 'https://snapyard.org', 'x-snapyard-origin': 'let-me-in' }
  assert.equal(await raw(url, '{"does":"host"}', { ...good, origin: 'https://elsewhere.example' }), 403)
  assert.equal(await raw(url, '{"does":"host"}', { origin: good.origin }), 403)
  const host = new Socket(url, { headers: good }),
    got: string[] = []
  host.on('message', d => got.push(String(d)))
  host.on('open', () => host.send('{"does":"host"}'))
  await until(() => got.length, 'a world')
  const { code } = JSON.parse(got[0].slice(1)) as { code: string }
  assert.equal(await raw(url, '{"does":"host"}', good), CLOSED.busy)
  const one = new Socket(url, { headers: good })
  one.on('open', () => one.send(JSON.stringify({ does: 'join', code })))
  await until(() => got.some(m => m.startsWith('+')), 'a guest')
  assert.equal(await raw(url, JSON.stringify({ does: 'join', code }), good), CLOSED.full)
  one.terminate()
  host.terminate()
})
test('nonsense does not hurt it, and a flood or guessing is stopped', async t => {
  const { url } = await relay(t, { calls: 25 }),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  for (const s of ['', 'null', '7', '[]', '{"does":"fly"}', '{']) assert.equal(await raw(url, s), CLOSED.nonsense)
  // As many characters as a real key, but more bytes.
  assert.equal(await raw(url, JSON.stringify({ does: 'host', code: y.code, key: 'é'.repeat(24) })), CLOSED.gone)
  const flood = new Socket(url)
  let shut = 0
  flood.on('close', n => {
    shut = n
  })
  flood.on('open', () => {
    flood.send(`{"does":"join","code":"${y.code}"}`)
    for (let i = 0; i < 2000; i++) flood.send('mx')
  })
  await until(() => shut, 'the flood to be cut off')
  assert.equal(shut, CLOSED.away)
  a.wire.send('fine')
  await until(() => y.heard.includes('0:fine'), 'others to be unaffected')
  let last: number | string = 0
  for (let i = 0; i < 30 && last !== 429; i++) last = await raw(url, '{"does":"join","code":"guess"}')
  assert.equal(last, 429)
})
test('binary invalid UTF-8, oversized hello, ping floods and duplicate target ids are stopped', async t => {
  const { url } = await relay(t),
    y = await yard(url),
    good = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'good guest')
  // Oversized unauthenticated hello is rejected before parsing.
  const bigCode = await raw(url, JSON.stringify({ does: 'host', pad: 'a'.repeat(1024) }))
  assert.ok(bigCode === 1009 || bigCode === CLOSED.nonsense, `expected rejection, got ${bigCode}`)
  // Binary frame with invalid UTF-8 from a rogue guest must not disconnect the host.
  const rogue = new Socket(url)
  let rogueClose = 0
  rogue.on('close', c => {
    rogueClose = c
  })
  await new Promise<void>(r => {
    rogue.on('open', () => rogue.send(JSON.stringify({ does: 'join', code: y.code })))
    rogue.once('message', () => r())
  })
  rogue.send(Buffer.from([0x6d, 0xff, 0xfe]), { binary: true })
  await until(() => rogueClose === CLOSED.nonsense, 'rogue closed with nonsense')
  good.wire.send('still-alive')
  await until(() => y.heard.includes('0:still-alive'), 'host stayed up')
  // Ping flood is cut off.
  const pinger = new Socket(url)
  let pingClose = 0
  pinger.on('close', c => {
    pingClose = c
  })
  pinger.on('open', () => {
    for (let i = 0; i < 20; i++) pinger.ping('x'.repeat(100))
  })
  await until(() => pingClose !== 0, 'ping flood cut off')
  // Obfuscated and repeated recipient ids cannot amplify delivery to a guest.
  const host = new Socket(url),
    hGot: string[] = []
  host.on('message', d => hGot.push(String(d)))
  host.on('open', () => host.send('{"does":"host"}'))
  await until(() => hGot.length, 'raw host')
  const { code } = JSON.parse(hGot[0].slice(1)) as { code: string }
  const g = await visitor(url, code)
  await until(() => hGot.some(s => s === '+1'), 'guest 1')
  host.send('m1,01,1.0,+1,0x1 bad')
  host.send('m1,1,1 once')
  host.send('m1 end')
  await until(() => g.heard.includes('end'), 'end marker')
  assert.deepEqual(g.heard, ['once', 'end'])
  host.terminate()
  g.wire.close()
})
test('those who are turned away because of a party, or while the relay drains, are counted by their reason', async t => {
  const { r, call, numbers } = await watched(t, { secret: '', guests: 1 }),
    party = { does: 'party', party: LINK, island: 'island' },
    ann = await call('ann', '', party),
    bob = await call('bob', '', party),
    why = async () =>
      Object.fromEntries((await numbers()).refused.filter(e => e.all).map(e => [e.why, e.all])) as Record<
        string,
        number
      >
  assert.equal((await call('bob’s world', '', { does: 'host', party: LINK, seat: bob.told().key })).end, '4001')
  assert.deepEqual(await why(), { follower: 1 })
  const world = await call('ann’s world', '', { does: 'host', party: LINK, seat: ann.told().key })
  // The one place that is left is bob's, who is still loading.
  assert.equal((await call('cat', '', { does: 'join', code: world.told().code })).end, '4002')
  assert.deepEqual(await why(), { follower: 1, kept: 1 })
  void r.drain()
  assert.equal((await call('dan', '', { does: 'host' })).end, '1013')
  assert.equal((await call('eve', '', { ...party, party: LINK.replace('a', 'b') })).end, '1013')
  assert.deepEqual(await why(), { follower: 1, kept: 1, again: 2 })
})
test('those who are turned away from a party are counted by their reason, with the codes that pages know', async t => {
  // Whether the day is nearly over, or an address has had its share, is for the caller of `come` to say.
  const { come } = Parties.prototype
  t.mock.method(Parties.prototype, 'come', function (this: Parties, ...[s, address, m]: Parameters<typeof come>) {
    come.call(this, s, address, m, m.who === 'browser-greedy', m.who === 'browser-nearly')
  })
  const { call, numbers } = await watched(t, { secret: '', guests: 1, parties: 2, worldsPerAddress: 1 }),
    party = (n: number, who: string, island = 'island') => ({ does: 'party', party: LINK.slice(1) + n, island, who }),
    end = async (first: object) => (await call('?', '', first)).end
  assert.equal(await end(party(1, 'browser-1', '../')), '4006')
  const ann = await call('ann', '', party(1, 'browser-of-ann')),
    bob = await call('bob', '', party(1, 'browser-of-bob'))
  assert.equal(await end(party(2, 'browser-2')), '4005', 'one address has the one party that it may have')
  assert.equal(await end(party(1, 'browser-greedy')), '4005')
  assert.equal(await end(party(1, 'browser-nearly')), '4005')
  const world = await call('ann’s world', '', { does: 'host', party: LINK.slice(1) + 1, seat: ann.told().key }),
    { code } = world.told()
  await call('bob in it', '', { does: 'join', code, seat: bob.told().key, who: 'browser-of-bob' })
  world.say('b1')
  await until(() => bob.end, 'him to be sent away')
  assert.equal(await end(party(1, 'browser-of-bob')), '4004')
  const { refused } = await numbers()
  assert.deepEqual(Object.fromEntries(refused.filter(e => e.all).map(e => [e.why, e.all])), {
    nonsense: 1,
    busy: 2,
    nearly: 1,
    away: 1,
  })
})
test('when there are as many parties as there may be, whoever would begin another is counted for that', async t => {
  const { call, numbers } = await watched(t, { secret: '', parties: 1 }),
    party = { does: 'party', party: LINK, island: 'island' }
  await call('ann', '', party)
  assert.equal((await call('bob', '', { ...party, party: LINK.replace('a', 'b') })).end, '4005')
  assert.equal((await numbers()).refused.find(e => e.why === 'parties')!.all, 1)
})
