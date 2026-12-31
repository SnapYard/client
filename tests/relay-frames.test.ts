import assert from 'node:assert/strict'
import type { Socket as Line } from 'node:net'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { capPayload, chunksFor, frameFromHost } from '../relay/frames.ts'
import { relay, until, visitor } from './relays.ts'

/** What a frame says, without its header. */
const said = (f: Buffer) => String(f.subarray(f[1] < 126 ? 2 : f[1] === 126 ? 4 : 10))

test('a few bytes for a guest do not keep alive the large piece that they arrived in', () => {
  // As a host would send them in one write: something large for nobody, and then a word for guest 1.
  const piece = Buffer.alloc(30_000, 120),
    word = Buffer.from('m1 a')
  word.copy(piece, piece.length - word.length)
  const small = piece.subarray(piece.length - word.length),
    frame = frameFromHost(small, 2)
  assert.equal(said(frame), 'ma')
  assert.ok(frame.buffer.byteLength < 64, `it holds ${frame.buffer.byteLength} bytes, not the piece’s 30,000`)
  assert.notEqual(frame.buffer, piece.buffer)
  // Something that is most of what it arrived in is sent from where it lies: nothing is copied.
  const alone = Buffer.alloc(4006, `m1234 ${'x'.repeat(4000)}`),
    whole = frameFromHost(alone, 5)
  assert.equal(whole.buffer, alone.buffer)
  assert.equal(said(whole), `m${'x'.repeat(4000)}`)
  // What is only half of it is copied: it would hold twice what it is counted as.
  const half = Buffer.alloc(4000, 'x'),
    part = frameFromHost(half.subarray(0, 2400), 5)
  assert.ok(part.buffer.byteLength < 2500, `it holds ${part.buffer.byteLength}`)
  // And with no room for a header before it, it is copied as before.
  assert.equal(said(frameFromHost(Buffer.from('m1 hello'), 2)), 'mhello')
})

test('a message may wait in only so many pieces as an honest one of its size needs', () => {
  assert.equal(chunksFor(64), 16)
  assert.equal(chunksFor(512), 16)
  assert.equal(chunksFor(4 << 20), 8192)
  // A browser on the slowest line sends 1,400 bytes at the least in a piece.
  for (const n of [64, 512, 65_536, 4 << 20]) assert.ok(chunksFor(n) > (n / 1400) * 2, String(n))
  const receiver = { _maxPayload: 0, _maxFragments: 0, _maxBufferedChunks: 0 }
  capPayload({ _receiver: receiver } as never, 4 << 20)
  assert.deepEqual(receiver, { _maxPayload: 4 << 20, _maxFragments: 64, _maxBufferedChunks: 8192 })
})

test('a first word that comes a byte at a time is cut off long before it has all come', async t => {
  const { url } = await relay(t),
    s = new Socket(url)
  let closed = 0
  s.on('close', code => (closed = code))
  s.on('error', () => {})
  await until(() => s.readyState === Socket.OPEN, 'the line')
  const line = (s as unknown as { _socket: Line })._socket
  line.setNoDelay(true)
  // A text frame of 400 bytes, masked with nothing, and then its bytes one by one.
  line.write(Buffer.from([0x81, 0x80 | 126, 400 >> 8, 400 & 255, 0, 0, 0, 0]))
  let sent = 0
  for (; sent < 400 && !closed; sent++) {
    line.write('x')
    await new Promise(done => setTimeout(done, 3))
  }
  await until(() => closed, 'it to be cut off')
  assert.ok(sent < 100, `after ${sent} bytes`)
})

test(
  'a host whose world takes longer than two pings to go up is not cut off, and one who says nothing is',
  { timeout: 60_000 },
  async t => {
    const { url } = await relay(t),
      host = new Socket(url, { autoPong: false }),
      mute = new Socket(url, { autoPong: false }),
      told: string[] = []
    t.after(() => [host, mute].forEach(s => s.terminate()))
    let cut = false,
      silent = false
    for (const s of [host, mute]) {
      s.on('error', () => {})
      s.on('open', () => s.send('{"does":"host"}'))
    }
    host.on('close', () => (cut = true))
    mute.on('close', () => (silent = true))
    host.on('message', d => told.push(String(d)))
    await until(() => told.length, 'a world')
    const { code } = JSON.parse(told[0].slice(1)) as { code: string },
      guest = await visitor(url, code)
    await until(() => told.includes('+1'), 'the guest')
    // One frame masked with nothing, at 64 kB a second for 25 seconds. The answers to pings have to wait until all of it has gone.
    const size = 1_600_000,
      line = (host as unknown as { _socket: Line })._socket,
      head = Buffer.from([0x81, 0x80 | 127, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      world = Buffer.alloc(size, 120),
      from = performance.now()
    head.writeUInt32BE(size, 6)
    world.write('m1 ')
    line.write(head)
    for (let sent = 0; sent < size && !cut;) {
      const due = Math.min(size, Math.floor((performance.now() - from) * 64))
      line.write(world.subarray(sent, due))
      sent = due
      await new Promise(done => setTimeout(done, 50))
    }
    assert.ok(!cut, `cut off after ${Math.round((performance.now() - from) / 1000)} seconds`)
    host.pong()
    await until(() => guest.heard.length, 'the world to arrive')
    assert.equal(guest.heard[0].length, size - 3)
    assert.ok(silent, 'the silent one is cut off as before')
  },
)
