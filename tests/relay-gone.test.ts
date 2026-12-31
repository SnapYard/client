// That the relay keeps nothing of anybody once they have gone, however they went.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { WebSocket as Socket } from 'ws'
import { Guard } from '../relay/guard.ts'
import { Lines } from '../relay/rooms/lines.ts'
import { serve } from '../relay/server.ts'
import { LINK, type Numbers, watched } from './overheard.ts'
import { raw, until } from './relays.ts'

test('nothing of a world, a guest or a party is left once they have gone, however they went', async t => {
  setFlagsFromString('--expose-gc')
  const gc = runInNewContext('gc') as () => void,
    r = await serve({
      port: 0,
      host: '127.0.0.1',
      grace: 60,
      brief: 30,
      moving: 400,
      calls: 1e6,
      worldsPerAddress: 50,
    }),
    url = `ws://127.0.0.1:${r.port}`
  t.after(() => r.stop())
  const books = async () => {
    const s = (await (await fetch(`http://127.0.0.1:${r.port}/status.json`)).json()) as Numbers,
      used = (name: string) => s.limits.find(l => l.name === name)!.used
    return {
      worlds: s.now.worlds,
      guests: s.now.guests + s.now.away,
      connections: s.now.connections,
      parties: s.now.parties,
      inParties: s.now.inParties,
      lines: used('lines'),
      places: used('places'),
    }
  }
  const nobody = { worlds: 0, guests: 0, connections: 0, parties: 0, inParties: 0, lines: 0, places: 0 },
    timers = () => process.getActiveResourcesInfo().filter(k => k === 'Timeout').length
  assert.deepEqual(await books(), nobody)
  const before = timers(),
    /** What the relay had for each of them, held here so that it can go. */
    were: WeakRef<object>[] = []
  const line = async (first: object) => {
    const s = new Socket(url),
      got: string[] = []
    s.on('open', () => s.send(JSON.stringify(first)))
    s.on('message', d => got.push(String(d)))
    s.on('error', () => {})
    await until(() => got.length, 'an answer')
    const { key, code } = JSON.parse(got[0].slice(1)) as { key: string; code: string }
    return { s, got, key, code, say: (text: string) => s.send(text) }
  }
  const world = async (more: object = {}) => {
    const host = await line({ does: 'host', ...more }),
      { code } = host,
      guests = [await line({ does: 'join', code }), await line({ does: 'join', code })]
    await until(() => host.got.includes('+2'), 'both')
    const w = r.worlds.get(code)!
    for (const seat of [w.host, ...w.guests.values()]) were.push(new WeakRef(seat), new WeakRef(seat.socket!))
    were.push(new WeakRef(w))
    return { host, guests, code }
  }
  type World = Awaited<ReturnType<typeof world>>
  const ways: ((w: World) => unknown)[] = [
    w => w.host.say('q'),
    w => w.host.s.terminate(),
    w => (w.guests[0].say('q'), w.guests[1].s.terminate(), w.host.s.close()),
    w => (w.host.say('x1'), w.host.say('b2'), w.host.say('q')),
    w => (w.guests[0].s.send(Buffer.from('mx')), w.guests[1].say(`m${'x'.repeat(1.9e6)}`), w.host.say('')),
    w => w.host.say('p' + 'x'.repeat(300)),
    // Back in their places on new lines, and then away.
    async w => {
      const host = await line({ does: 'host', code: w.code, key: w.host.key }),
        guest = await line({ does: 'join', code: w.code, key: w.guests[0].key })
      guest.s.terminate()
      host.s.terminate()
    },
  ]
  for (const way of ways) await way(await world())
  await raw(url, '{"does":"dance"}')
  await raw(url, '{"does":"join","code":"nowhere"}')
  // Parties: one that moves on and is left to run out, and one whose members leave.
  for (const over of ['tdesert', 'q']) {
    const party = { does: 'party', party: LINK, island: 'island' },
      a = await line(party),
      b = await line(party)
    await world({ party: LINK, seat: a.key })
    a.say(over)
    if (over === 'q') b.say('q')
    else for (const c of [a, b]) c.s.terminate()
    await until(() => !r.parties.size, 'the party to be over')
  }
  await until(() => !r.worlds.size, 'all worlds to have closed')
  let now = await books()
  for (let i = 0; i < 100 && JSON.stringify(now) !== JSON.stringify(nobody); i++) {
    await new Promise(done => setTimeout(done, 50))
    now = await books()
  }
  assert.deepEqual(now, nobody)
  // The second in which a line that is closing is still watched may have to go by first.
  const left = () => were.filter(w => w.deref()).length
  for (let i = 0; i < 100 && left(); i++) {
    await new Promise(done => setTimeout(done, 50))
    gc()
  }
  assert.equal(left(), 0, `of ${were.length} worlds, places and lines`)
  await until(() => timers() <= before, 'its timers to have ended')
})
test('a place that is kept for somebody has no clock running any more once the place itself is gone', async t => {
  const { r, call } = await watched(t, { secret: '', grace: 60_000 }),
    timers = () => process.getActiveResourcesInfo().filter(k => k === 'Timeout').length,
    leader = await call('ann', '', { does: 'party', party: LINK, island: 'island' }),
    before = timers(),
    host = await call('ann’s world', '', { does: 'host', party: LINK, seat: leader.told().key }),
    { code } = host.told(),
    guest = await call('bob', '', { does: 'join', code }),
    w = r.worlds.get(code)!
  guest.s.terminate()
  await until(() => !w.guests.get(1)!.socket && w.guests.get(1)!.timer, 'the guest’s place to be kept')
  host.say('x1')
  await until(() => !w.guests.size, 'the guest to be taken out')
  host.s.terminate()
  await until(() => !w.host.socket && w.host.timer, 'the host’s place to be kept')
  // The leader goes elsewhere, which ends the world while its host is away.
  leader.say('tdesert')
  await until(() => !r.worlds.size, 'the world to end')
  await until(() => timers() <= before, 'both clocks to have stopped')
})
test('a fault as a line begins or ends leaves neither the line nor its address counted', async t => {
  const { url, numbers } = await watched(t, { secret: '', perAddress: 2 }),
    counted = async () => {
      const s = await numbers()
      return [s.now.connections, s.limits.find(l => l.name === 'lines')!.used]
    },
    lost = async () => {
      const s = new Socket(url)
      let gone = false
      s.on('error', () => {})
      s.on('open', () => s.send('{"does":"host"}'))
      s.on('message', () => s.terminate())
      s.on('close', () => (gone = true))
      await until(() => gone, 'the line to end')
      await new Promise(go => setTimeout(go, 20))
    }
  const { on } = Guard.prototype,
    broken = () => {
      throw new TypeError('broken')
    }
  // As it begins: whatever is listened to after the first.
  let heard = 0
  const begins = t.mock.method(Guard.prototype, 'on', function (this: Guard, ...what: Parameters<typeof on>) {
    if (++heard % 2 === 0) broken()
    return on.apply(this, what)
  })
  for (let i = 0; i < 3; i++) await lost()
  begins.mock.restore()
  assert.deepEqual(await counted(), [0, 0])
  // As it ends: its bytes are counted then.
  const ends = t.mock.method(Lines.prototype, 'tally', broken)
  for (let i = 0; i < 3; i++) await lost()
  ends.mock.restore()
  assert.deepEqual(await counted(), [0, 0])
  assert.ok((await raw(url, '{"does":"host"}')).toString().startsWith('w'), 'and somebody from there can still play')
})
