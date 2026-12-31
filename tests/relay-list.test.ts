// The list of open worlds: what is on it, when, and for whom.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { CLOSED } from '../relay/server.ts'
import { directory, list } from '../src/net/relay.ts'
import { relay, until, visitor, yard } from './relays.ts'

test('packed public worlds count without exposing join codes. Private worlds never count', async t => {
  const { url, r } = await relay(t, { guests: 1 }),
    full = await yard(url, 'a'),
    second = await yard(url, 'a'),
    open = await yard(url, 'b')
  await yard(url, 'private')
  for (const w of [full, second, open]) w.door.list!('only while open')
  await visitor(url, full.code)
  await visitor(url, second.code)
  await until(() => r.worlds.get(open.code)!.text && full.wires.length && second.wires.length, 'rooms to fill')
  const d = await directory(url)
  assert.deepEqual(d.open, [{ code: open.code, free: 1, text: 'only while open', players: 1 }])
  assert.deepEqual([...d.more], [['a', 4]])
  assert.deepEqual(await list(url), [{ code: open.code, free: 1, text: 'only while open' }])
  full.door.list!(null)
  await until(() => !r.worlds.get(full.code)!.text, 'unlisted')
  await new Promise(done => setTimeout(done, 1050))
  assert.deepEqual([...(await directory(url)).more], [['a', 2]])
})
test('a listed world is on the list while it has room, and only then', async t => {
  const { r, url } = await relay(t, { guests: 1, looks: 40 }),
    y = await yard(url),
    codes = async () => (await list(url)).map(w => w.code)
  await yard(url) // never listed
  assert.deepEqual(await codes(), [])
  y.door.list!('{"name":"Rök ☃"}')
  await until(() => r.worlds.get(y.code)!.text, 'it to be listed')
  assert.deepEqual(await list(url), [{ code: y.code, free: 1, text: '{"name":"Rök ☃"}' }])
  const a = await visitor(url, y.code)
  await new Promise(done => setTimeout(done, 1050))
  assert.deepEqual(await codes(), [], 'full')
  a.wire.close()
  await until(() => y.left.length, 'them to leave')
  await new Promise(done => setTimeout(done, 1050))
  assert.deepEqual(await codes(), [y.code])
  y.door.list!(null)
  await until(() => !r.worlds.get(y.code)!.text, 'it to be taken off')
  assert.deepEqual(await codes(), [])
  await assert.rejects(async () => {
    for (let i = 0; i < 50; i++) await list(url)
  }, /Too many/)
})
test('the list comes back after a dropout as the host last left it, and long texts are refused', async t => {
  const { r, url } = await relay(t),
    y = await yard(url),
    line = y.door as unknown as { trip(): void }
  y.door.list!('one')
  await until(() => r.worlds.get(y.code)!.text === 'one', 'the first')
  line.trip()
  y.door.list!('two') // said while cut off
  await until(() => r.worlds.get(y.code)!.text === 'two', 'the second')
  const s = new Socket(url)
  let shut = 0
  s.on('close', n => {
    shut = n
  })
  s.on('open', () => s.send('{"does":"host"}'))
  s.once('message', () => s.send('p' + 'x'.repeat(300)))
  await until(() => shut === CLOSED.away, 'the long one to be refused')
})
test('the list answers only our own pages', async t => {
  const { r } = await relay(t, { origins: ['https://snapyard.org'], secret: 's' }),
    at = `http://127.0.0.1:${r.port}/list`,
    ask = async (headers: Record<string, string>) => {
      const a = await fetch(at, { headers })
      await a.text()
      return [a.status, a.headers.get('access-control-allow-origin')]
    }
  assert.deepEqual(await ask({ origin: 'https://elsewhere.example', 'x-snapyard-origin': 's' }), [403, null])
  assert.deepEqual(await ask({ origin: 'https://snapyard.org' }), [403, null])
  assert.deepEqual(await ask({ origin: 'https://snapyard.org', 'x-snapyard-origin': 's' }), [
    200,
    'https://snapyard.org',
  ])
})
