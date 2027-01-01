// Coming back, waiting for somebody who is cut off, and staying out.
import assert from 'node:assert/strict'
import { type AddressInfo, connect, createServer } from 'node:net'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { CLOSED } from '../relay/server.ts'
import { startLook } from '../src/core/look.ts'
import { Host } from '../src/net/host.ts'
import { VERSION } from '../src/net/messages.ts'
import { call, open } from '../src/net/relay.ts'
import { COMEBACKS, LATE, strike, struck } from '../relay/seats.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'
import { Seat, start } from './worlds.ts'

test('somebody sent away cannot come back to that world, but others in their house can', async t => {
  const { url } = await relay(t),
    y = await yard(url),
    z = await yard(url),
    old = (code: string) => raw(url, JSON.stringify({ does: 'join', code })),
    me = 'a-browser-of-mine'
  let closed = 0
  const a = await call(url, y.code, me)
  a.closed = how => {
    if (how === 'removed') closed++
  }
  await until(() => y.wires.length === 1, 'arrival')
  y.wires[0].bar!()
  await until(() => closed === 1, 'them to be sent away')
  await assert.rejects(call(url, y.code, me), /closed/)
  assert.equal(await old(y.code), CLOSED.away, 'saying nothing of who you are does not get you in')
  await call(url, y.code, 'their-brothers-browser')
  await call(url, z.code, me)
})
test('whoever comes while the host is cut off waits for them', async t => {
  const { url } = await relay(t),
    first = new Socket(url)
  let seat = { code: '', key: '' }
  first.on('open', () => first.send('{"does":"host"}'))
  first.on('message', d => {
    if (String(d)[0] === 'w') seat = JSON.parse(String(d).slice(1)) as typeof seat
  })
  await until(() => seat.code, 'a world')
  first.terminate()
  await new Promise(r => setTimeout(r, 50))
  assert.equal(await raw(url, JSON.stringify({ does: 'join', code: seat.code })), CLOSED.wait)
  let inside = false
  const coming = call(url, seat.code).then(() => {
    inside = true
  })
  await new Promise(r => setTimeout(r, 400))
  assert.equal(inside, false)
  const back = new Socket(url)
  back.on('open', () => back.send(JSON.stringify({ does: 'host', ...seat })))
  await coming
  back.terminate()
})
/** A door before a relay, with a port that stays ours all the time. Shut, it hangs up on whoever calls, and counts them. */
async function doorTo(t: TestContext, port: number) {
  const door = { open: false, turned: 0, url: '' },
    server = createServer(a => {
      a.on('error', () => {})
      t.after(() => a.destroy())
      if (!door.open) {
        door.turned++
        a.destroy()
        return
      }
      const b = connect(port, '127.0.0.1')
      b.on('error', () => a.destroy())
      t.after(() => b.destroy())
      a.pipe(b).pipe(a)
    })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  door.url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`
  return door
}
test('a relay that is away for some seconds is called again', async t => {
  const { r } = await relay(t),
    door = await doorTo(t, r.port)
  let code = ''
  const world = open(door.url).then(w => (code = w.code))
  // It is called again and again, however long that takes, and nobody has a world before it is back.
  await Promise.race([until(() => door.turned >= 3, 'the third call', 30_000), world])
  assert.deepEqual([door.turned >= 3, code, r.worlds.size], [true, '', 0])
  door.open = true
  assert.ok(await world)
  assert.equal(r.worlds.size, 1)
})
test('the game waits its turn when it has come back too often, and is let in again by itself', async t => {
  const was = { ...COMEBACKS.seat }
  t.after(() => Object.assign(COMEBACKS.seat, was))
  Object.assign(COMEBACKS.seat, { some: 2, minute: 30 })
  const { url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  for (let n = 1; n <= 4; n++) {
    a.wire.trip()
    await until(() => a.was.gaps === n, `return ${n}`, 12_000)
  }
  a.wire.send('here')
  await until(() => y.heard.includes('0:here'), 'word from them')
  assert.deepEqual([a.was.closed, y.left], [0, []])
})
test('back on a network, it calls again at once', async t => {
  const web = new EventTarget(),
    was = globalThis.addEventListener,
    off = globalThis.removeEventListener
  globalThis.addEventListener = web.addEventListener.bind(web) as typeof was
  globalThis.removeEventListener = web.removeEventListener.bind(web) as typeof off
  t.after(() => {
    globalThis.addEventListener = was
    globalThis.removeEventListener = off
  })
  const { url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  web.dispatchEvent(new Event('online'))
  // The old lines still work, so nothing but the news would ever make them call again. How long that takes is up to the computer.
  // Whoever is back second makes the other hear of it again, so there may be more than one gap.
  await until(() => a.was.gaps && y.gaps.length, 'both to come back')
  a.wire.send('here')
  await until(() => y.heard.includes('0:here'), 'word from them')
  a.wire.close()
  y.door.close()
  await new Promise(r => setTimeout(r, 100))
  const before = a.was.gaps
  web.dispatchEvent(new Event('online')) // whoever has left stays gone
  await new Promise(r => setTimeout(r, 100))
  assert.equal(a.was.gaps, before)
})
test('somebody sent away while the host is cut off is gone once the host is back', async t => {
  const { r, url } = await relay(t),
    y = await yard(url),
    me = 'a-browser-of-mine',
    a = await call(url, y.code, me)
  let how = ''
  a.closed = h => {
    how = String(h)
  }
  await until(() => y.wires.length === 1, 'arrival')
  ;(y.door as unknown as { trip(): void }).trip()
  y.wires[0].bar!()
  await until(() => how, 'them to be told')
  assert.deepEqual([how, y.wires.length, r.worlds.get(y.code)!.guests.size], ['removed', 1, 0])
  await assert.rejects(call(url, y.code, me), /closed/)
  await call(url, y.code, 'their-brothers-browser')
  await until(() => y.wires.length === 2, 'somebody else to be let in')
})
test('a guest cannot get somebody else’s island closed by asking for it again and again', async t => {
  const { r, url } = await relay(t),
    h = new Seat('island'),
    { door, code } = await open(url)
  start(h)
  let closed = false
  door.closed = () => {
    closed = true
  }
  const host = new Host(h.sim, door, {
      me: () => ({ name: 'Ann', look: startLook(), stance: h.stance, seat: null }),
      joined: () => {},
      left: () => {},
      dressed: () => {},
    }),
    going = setInterval(() => {
      h.sim.advance(1 / 60)
      host.tick(1 / 60)
    }, 16)
  t.after(() => clearInterval(going))
  const g = await call(url, code)
  g.send(JSON.stringify({ k: 'hi', version: VERSION, name: 'x', look: startLook() }))
  g.send('{"k":"ready"}')
  // Fewer a second than the relay allows, for as long as it once took.
  for (let i = 0; i < 160; i++) {
    for (let n = 0; n < 9; n++) g.send('{"k":"ready"}')
    await new Promise(done => setTimeout(done, 50))
  }
  assert.deepEqual([closed, r.worlds.size, host.guests.size], [false, 1, 1])
})

/** A host with an address of our choosing, and what it hears. */
async function hostAt(url: string, ip: string) {
  const s = new Socket(url, { headers: at(ip) }),
    got: string[] = []
  s.on('message', d => got.push(String(d)))
  s.on('open', () => s.send('{"does":"host"}'))
  await until(() => got.length, 'a world')
  const { code } = JSON.parse(got[0].slice(1)) as { code: string }
  return {
    s,
    got,
    /** What somebody from there is told first, or the code their line closes with. */
    join: (ip: string, who?: string) => raw(url, JSON.stringify({ does: 'join', code, who }), at(ip)),
    /** Waits for a guest, and sends them off with this word. */
    async off(id: number, how: string) {
      await until(() => got.includes(`+${id}`), 'them to be told of')
      s.send(`${how}${id}`)
      await until(() => got.includes(`-${id}`), 'them to be gone')
    },
  }
}
const at = (ip: string) => ({ 'x-snapyard-origin': 's', 'x-forwarded-for': ip })

test('a new name does not get somebody who was sent away back in, except in the host’s own house', async t => {
  const { url } = await relay(t, { secret: 's' }),
    y = await hostAt(url, '1.1.1.1')
  assert.match(String(await y.join('2.2.2.2', 'the-one-sent-away')), /^w/)
  await y.off(1, 'b')
  assert.equal(await y.join('2.2.2.2', 'the-one-sent-away'), CLOSED.away)
  assert.equal(await y.join('2.2.2.2', 'quite-another-name'), CLOSED.away, 'a new name from the same address')
  assert.equal(await y.join('2.2.2.2'), CLOSED.away, 'no name')
  assert.match(String(await y.join('3.3.3.3', 'quite-another-name')), /^w/, 'that name from somewhere else')
  // Where the host is, everybody has the host's address: only the browser that was sent away stays out.
  assert.match(String(await y.join('1.1.1.1', 'a-child-of-the-house')), /^w/)
  await y.off(3, 'b')
  assert.equal(await y.join('1.1.1.1', 'a-child-of-the-house'), CLOSED.away)
  assert.equal(await y.join('1.1.1.1'), CLOSED.away, 'no name')
  assert.match(String(await y.join('1.1.1.1', 'their-sister-there')), /^w/)
})
test('whoever keeps taking a place and never arrives is kept out for a while, and nobody else is', async t => {
  const { url } = await relay(t, { secret: 's' }),
    y = await hostAt(url, '1.1.1.1')
  for (let id = 1; id <= LATE.most; id++) {
    assert.match(String(await y.join('2.2.2.2', `a-new-name-${id}`)), /^w/)
    await y.off(id, 't')
  }
  assert.equal(await y.join('2.2.2.2', 'yet-another-name'), CLOSED.busy)
  // Being taken out for any other reason does not count, and a slow phone in the host's own house is no attack on it.
  let id = LATE.most
  for (const [ip, how] of [
    ['3.3.3.3', 'x'],
    ['1.1.1.1', 't'],
  ]) {
    for (let n = 0; n < LATE.most; n++) {
      assert.match(String(await y.join(ip)), /^w/)
      await y.off(++id, how)
    }
    assert.match(String(await y.join(ip)), /^w/, ip)
    await y.off(++id, 'x')
  }
  // The game's own host says so with `late`, which takes them out as `close` does, whatever the relay knows of it.
  const plain = await relay(t),
    z = await yard(plain.url),
    v = await visitor(plain.url, z.code)
  await until(() => z.wires.length === 1, 'arrival')
  z.wires[0].late!()
  await until(() => v.was.closed === 1 && z.left.length === 0, 'them to be taken out')
  // It counts for ten minutes.
  const late = new Map<string, number[]>()
  for (const now of [0, 1000, 2000]) strike(late, 'a', now)
  assert.deepEqual(
    [struck(late, 'a', 3000), struck(late, 'b', 3000), struck(late, 'a', LATE.ms + 500), LATE.ms],
    [true, false, false, 600_000],
  )
})
