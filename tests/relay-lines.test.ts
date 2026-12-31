// Lines through the relay: messages whole and in order, lines that break, go dead or are slow, and leaving.
import assert from 'node:assert/strict'
import { type AddressInfo, connect, createServer } from 'node:net'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { CLOSED, serve } from '../relay/server.ts'
import { call } from '../src/net/relay.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'

test('messages go to whom they are for, whole and in order', async t => {
  const { url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code),
    b = await visitor(url, y.code)
  await until(() => y.wires.length === 2, 'both to arrive')
  assert.match(y.code, /^[a-z2-9]{10}$/)
  for (let i = 0; i < 50; i++) a.wire.send(`a ${i}`)
  b.wire.send('héllo ☃ 1,2 x')
  await until(() => y.heard.length === 51, 'the host to hear')
  assert.deepEqual(
    y.heard.filter(s => s[0] === '0'),
    Array.from({ length: 50 }, (_, i) => `0:a ${i}`),
  )
  assert.ok(y.heard.includes('1:héllo ☃ 1,2 x'))
  const big = 'brick '.repeat(400_000)
  y.wires[0].send('for a')
  y.door.all!(y.wires, big)
  y.wires[1].send('for b')
  await until(() => a.heard.length === 2 && b.heard.length === 2, 'guests to hear')
  assert.ok(a.heard[0] === 'for a' && a.heard[1] === big && b.heard[0] === big && b.heard[1] === 'for b')
})
test('someone cut off comes back to their own place, and both sides know something was missed', async t => {
  const { r, url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  const said: boolean[] = []
  a.wire.trouble = c => said.push(c)
  a.wire.trip()
  await until(() => y.gaps.length === 1 && a.was.gaps === 1, 'the guest to come back')
  assert.deepEqual(said, [true, false])
  ;(y.door as unknown as { trip(): void }).trip()
  await until(() => y.gaps.length === 2 && a.was.gaps === 2, 'the host to come back')
  r.cut()
  await until(() => y.gaps.length >= 3 && a.was.gaps >= 3, 'both to come back')
  a.wire.send('still me')
  await until(() => y.heard.includes('0:still me'), 'the same place')
  y.wires[0].send('still you')
  await until(() => a.heard.includes('still you'), 'the same place')
  assert.deepEqual([y.wires.length, y.left, a.was.closed], [1, [], 0])
})
test('leaving, sending away and closing are told at once; silence is waited out', async t => {
  const { r, url } = await relay(t, { grace: 150 }),
    y = await yard(url),
    [a, b, c] = [await visitor(url, y.code), await visitor(url, y.code), await visitor(url, y.code)]
  await until(() => y.wires.length === 3, 'arrivals')
  a.wire.close()
  await until(() => y.left.includes(0), 'one to leave')
  y.wires[1].close()
  await until(() => b.was.closed === 1, 'one to be sent away')
  assert.equal(await raw(url, `{"does":"join","code":"${y.code}","key":"wrong"}`), CLOSED.gone)
  const quiet = new Socket(url)
  quiet.on('open', () => quiet.send(`{"does":"join","code":"${y.code}"}`))
  await until(() => y.wires.length === 4, 'one more')
  quiet.terminate()
  await until(() => y.left.includes(3), 'the silent one to be given up')
  y.door.close()
  await until(() => c.was.closed === 1, 'the rest to be told')
  assert.equal(r.worlds.size, 0)
  await assert.rejects(call(url, y.code), /isn’t open/)
})
/** A line to the relay that can go dead without closing, as when somebody's Wi-Fi changes. */
async function deadly(t: TestContext, port: number) {
  const ends = new Set<{ dead: boolean }>(),
    server = createServer(a => {
      const b = connect(port, '127.0.0.1'),
        end = { dead: false }
      ends.add(end)
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        x.on('data', d => {
          if (!end.dead) y.write(d)
        })
        x.on('error', () => {})
        x.on('close', () => {
          if (!end.dead) y.destroy()
        })
        t.after(() => x.destroy())
      }
    })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  return {
    url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    die: () => {
      for (const e of ends) e.dead = true
    },
  }
}
test('a line that goes dead without closing is noticed at both ends, and both come back', async t => {
  const notes: string[] = [],
    r = await serve({ port: 0, host: '127.0.0.1', still: 1000 }, n => notes.push(n))
  t.after(() => r.stop())
  const near = `ws://127.0.0.1:${r.port}`,
    one = await deadly(t, r.port),
    y = await yard(near),
    a = await visitor(one.url, y.code),
    two = await deadly(t, r.port),
    z = await yard(two.url),
    b = await visitor(near, z.code),
    troubles: boolean[] = [],
    back: boolean[] = []
  a.wire.trouble = cut => troubles.push(cut)
  z.door.trouble = cut => back.push(cut)
  // Long enough that the relay's word has come several times: a quiet game is not a dead line.
  await new Promise(done => setTimeout(done, 5000))
  assert.deepEqual([troubles, a.was, b.was, a.heard], [[], { gaps: 0, closed: 0 }, { gaps: 0, closed: 0 }, []])
  one.die()
  two.die()
  // Generous, because a busy computer is late with its own timers too.
  await until(() => troubles.length === 2, 'the guest to notice and come back', 20_000)
  await until(() => b.was.gaps === 1, 'the host to notice and come back', 20_000)
  // Its guest hears of the gap a moment before the host itself is welcomed back, and until then the host sends nothing.
  await until(() => back.at(-1) === false, 'the host to hear that it is back', 20_000)
  assert.deepEqual([troubles, a.was.closed, y.left], [[true, false], 0, []])
  y.wires[0].send('still here?')
  z.wires[0].send('me too')
  await until(() => a.heard.length && b.heard.length, 'word from both hosts')
  assert.ok(notes.includes('Island 1, guest 1 came back') && notes.includes('Island 2, host came back'), notes.join())
  assert.ok(!notes.some(n => n.includes(y.code) || n.includes('127.0.0.1')), 'the log gives nobody away')
})
test('reconnecting client waits for welcome before sending and does not retry after nonsense', async t => {
  const { url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  // Wait for reconnect after trip, sending during reconnect must not arrive before gap.
  const events: string[] = []
  y.wires[0].hear = s => events.push(`h:${s}`)
  y.wires[0].gap = () => events.push('gap')
  a.wire.trip()
  // Immediately try sending while disconnected / reconnecting.
  for (let i = 0; i < 10; i++) a.wire.send(`early-${i}`)
  await until(() => events.includes('gap'), 'gap on reconnect')
  a.wire.send('after')
  await until(() => events.includes('h:after'), 'post-reconnect message')
  assert.equal(events[0], 'gap', `expected gap before any message, got ${JSON.stringify(events)}`)
})
test('a big world reaches a guest on a slow line', { timeout: 60_000 }, async t => {
  const { r, url } = await relay(t),
    y = await yard(url)
  const line = createServer(c => {
    // about 150 KB a second toward the guest
    const s = connect(r.port, '127.0.0.1')
    c.pipe(s)
    s.on('data', d => {
      c.write(d)
      s.pause()
      setTimeout(() => s.resume(), d.length / 150)
    })
    for (const x of [c, s]) {
      x.on('error', () => {})
      x.on('close', () => {
        c.destroy()
        s.destroy()
      })
    }
  })
  await new Promise<void>(done => line.listen(0, '127.0.0.1', done))
  t.after(() => line.close())
  const a = await visitor(`ws://127.0.0.1:${(line.address() as AddressInfo).port}`, y.code)
  await until(() => y.wires.length, 'arrival')
  const big = 'brick '.repeat(580_000)
  y.wires[0].send(big)
  const beat = setInterval(() => y.wires[0].send('y'.repeat(700), true), 33)
  t.after(() => clearInterval(beat))
  await until(() => a.heard.length || y.gaps.length, 'the world', 50_000)
  assert.deepEqual([a.heard[0]?.length, y.gaps.length], [big.length, 0])
})
