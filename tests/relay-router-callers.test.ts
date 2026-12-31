// What the router tells a relay of a caller, and what a caller hears: the same as from a relay by itself.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { ASKS } from '../relay/cell.ts'
import { aimOf } from '../relay/router/hello.ts'
import { CLOSED } from '../relay/server.ts'
import { raw, relay, visitor, yard } from './relays.ts'
import { cell, link, router, SECRET } from './routers.ts'

test('a cell hears each caller’s own address from the router, and from nobody else', async t => {
  const cells = [await cell(t, { worldsPerAddress: 1, perAddress: 3 })],
    // On every address, because it is called over IPv6 as well.
    { r } = await router(t, cells, { host: '' }),
    four = `ws://127.0.0.1:${r.port}`,
    six = `ws://[::1]:${r.port}`,
    address = (code: string) => (cells[0].worlds.get(code) as unknown as { address: string }).address,
    y = await yard(four)
  assert.match(address(y.code), /^(::ffff:)?127\.0\.0\.1$/)
  // A limit for each address still counts each address, and not the router's for everybody.
  assert.equal(await raw(four, '{"does":"host"}'), CLOSED.busy)
  const z = await yard(six)
  assert.equal(address(z.code), '::1')
  assert.equal(await raw(six, '{"does":"host"}'), CLOSED.busy)
  // Whatever a caller says about their address, and even with the secret, the router says where they really are.
  const forged = { 'x-forwarded-for': '203.0.113.9', 'x-snapyard-origin': SECRET, [ASKS]: SECRET }
  assert.equal(await raw(four, '{"does":"host"}', forged), CLOSED.busy)
  await visitor(four, y.code)
  await visitor(four, y.code)
  assert.equal(
    await raw(four, JSON.stringify({ does: 'join', code: y.code }), forged),
    429,
    'three lines from one address',
  )
  // The cell itself takes nobody's word but the router's: without the secret a caller is a stranger to it.
  const direct = `ws://127.0.0.1:${cells[0].port}`
  assert.equal(await raw(direct, '{"does":"host"}', { 'x-forwarded-for': '203.0.113.9' }), 403)
  assert.equal(await raw(direct, '{"does":"host"}', { 'x-forwarded-for': '203.0.113.9', [ASKS]: SECRET }), 403)
})
test('behind a web server the router takes its word for who is calling, and nobody else’s', async t => {
  const cells = [await cell(t, { worldsPerAddress: 1, origins: ['https://snapyard.org'] })],
    { url } = await router(t, cells, { behind: true }),
    from = (address: string, secret = SECRET) => ({
      origin: 'https://snapyard.org',
      'x-forwarded-for': address,
      'x-snapyard-origin': secret,
    }),
    hosted = async (headers: Record<string, string>) => {
      const s = new Socket(url, { headers })
      t.after(() => s.terminate())
      return new Promise<string>(done => {
        s.on('open', () => s.send('{"does":"host"}'))
        s.on('message', d => done((JSON.parse(String(d).slice(1)) as { code: string }).code))
      })
    },
    address = (code: string) => (cells[0].worlds.get(code) as unknown as { address: string }).address
  assert.equal(address(await hosted(from('203.0.113.7'))), '203.0.113.7')
  assert.equal(
    address(await hosted(from('198.51.100.1, 203.0.113.8'))),
    '203.0.113.8',
    'the last is the web server’s own word',
  )
  assert.equal(await raw(url, '{"does":"host"}', from('203.0.113.7')), CLOSED.busy)
  for (const headers of [from('203.0.113.9', 'a-guess'), from('203.0.113.9', ''), { origin: 'https://snapyard.org' }])
    assert.equal(await raw(url, '{"does":"host"}', headers), 403, 'not through the web server')
  assert.equal(await raw(url, '{"does":"host"}', { ...from('203.0.113.9'), origin: 'https://elsewhere.example' }), 403)
})
test('what no cell has is answered as a relay by itself answers it', async t => {
  const alone = await relay(t, { calls: 30, origins: ['https://snapyard.org', 'http://localhost'] }),
    cells = [await cell(t, { calls: 30, origins: ['https://snapyard.org'] }), await cell(t, { calls: 30 })],
    routed = await router(t, [cells[0]]),
    good = { origin: 'https://snapyard.org' },
    id = link()
  const asked: [string | null, Record<string, string>][] = [
    ['{"does":"join","code":"abcdefghjk"}', good],
    ['{"does":"join","code":"abcdefghjk","key":"x"}', good],
    ['{"does":"join"}', good],
    ['{"does":"host","code":"abcdefghjk","key":"0123456789abcdefghijklmn"}', good],
    [JSON.stringify({ does: 'host', party: id, seat: 'nobody' }), good],
    [JSON.stringify({ does: 'host', party: id }), good],
    ['{"does":"party","party":"short","island":"island"}', good],
    ['{"does":"fly"}', good],
    ['', good],
    ['{', good],
    ['[]', good],
    [JSON.stringify({ does: 'host', pad: 'a'.repeat(1024) }), good],
    ['{"does":"host"}', { origin: 'https://elsewhere.example' }],
    ['{"does":"host"}', {}],
  ]
  for (const [first, headers] of asked) {
    const direct = await raw(alone.url, first, headers)
    assert.equal(await raw(routed.url, first, headers), direct, `${first}: ${direct}`)
  }
  // And when there are two cells and the first one asked is not the one with the world: the same again.
  await routed.set(cells)
  for (const [first, headers] of asked.slice(0, 12))
    assert.equal(await raw(routed.url, first, headers), await raw(alone.url, first, headers), String(first))
  // Too many calls in a minute are refused at the door with the same answer.
  for (const { url } of [alone, routed]) {
    let last: number | string = 0
    for (let i = 0; i < 31 && last !== 429; i++) last = await raw(url, asked[0][0], good)
    assert.equal(last, 429)
  }
})
/** What a caller sends as one frame: masked, as everything from a caller is. */
function frame(text: string | Buffer, kind = 1, whole = true) {
  const data = Buffer.from(text),
    mask = randomBytes(4),
    head = [
      (whole ? 0x80 : 0) | kind,
      ...(data.length < 126 ? [data.length] : [126, data.length >> 8, data.length & 255]),
    ]
  head[1] |= 0x80
  return Buffer.concat([Buffer.from(head), mask, data.map((b, i) => b ^ mask[i & 3])])
}
test('the first words are found behind pings and pongs, and nothing else is taken for them', () => {
  const join = '{"does":"join","code":"abcdefghjk"}',
    id = link(),
    aim = (...parts: Buffer[]) => aimOf(Buffer.concat(parts))
  assert.deepEqual(aim(frame(join)), { key: 'code=abcdefghjk' })
  assert.deepEqual(aim(frame('{"does":"host"}')), { begins: true })
  assert.deepEqual(aim(frame('{"does":"host","group":"island"}')), { begins: true })
  assert.deepEqual(aim(frame('{"does":"host","code":"abc","key":"k"}')), { key: 'code=abc' })
  assert.deepEqual(aim(frame(JSON.stringify({ does: 'host', party: id, seat: 's' }))), { key: `party=${id}` })
  assert.deepEqual(aim(frame(JSON.stringify({ does: 'party', party: id, island: 'island' }))), {
    key: `party=${id}`,
    fresh: true,
  })
  // A browser answers a relay's ping by itself, and that may come before the page says anything.
  assert.deepEqual(aim(frame('', 10), frame('ping', 9), frame(join)), { key: 'code=abcdefghjk' })
  // Whatever comes in pieces is waited for.
  const whole = Buffer.concat([frame('x', 10), frame(join)])
  for (let n = 0; n < whole.length; n++) assert.equal(aimOf(whole.subarray(0, n)), null, `${n} bytes`)
  const long = frame(JSON.stringify({ does: 'join', code: 'abcdefghjk', who: 'w'.repeat(300) }))
  assert.equal(aimOf(long.subarray(0, 200)), null)
  assert.deepEqual(aimOf(long), { key: 'code=abcdefghjk' })
  // What is not first words has no aim: the cell that hears it says what is wrong with it.
  for (const not of [
    frame(join, 2),
    frame(join, 1, false),
    frame('', 8),
    frame(JSON.stringify({ does: 'join', code: 'x', pad: 'p'.repeat(600) })),
    frame('{"does":"join","code":"a b"}'),
    frame('{"does":"join","code":7}'),
    frame('{"does":"host","code":7}'),
    frame('{"does":"party","party":"short"}'),
    frame('{"does":"host","party":["x"]}'),
    frame('null'),
    frame('{'),
    Buffer.from([0x81, 5, 1, 2, 3, 4, 5]),
    Buffer.from([0xc1, 0x85, 1, 2, 3, 4, 5]),
    Buffer.concat(Array.from({ length: 9 }, () => frame('', 9))),
  ])
    assert.deepEqual(aimOf(not), {}, not.toString('hex').slice(0, 40))
})
