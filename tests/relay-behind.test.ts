// Whoever reads slowly or not at all: what they miss, and when they are cut off.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { WebSocket as Socket } from 'ws'
import { PACE } from '../relay/options.ts'
import { relay, until, visitor, yard } from './relays.ts'

test('droppable frames skip backed-up receivers while reliable frames stay whole and in order', async t => {
  const { r, url } = await relay(t),
    y = await yard(url),
    fast = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'fast guest')
  // Connect a raw guest whose TCP socket pauses reads to trigger backpressure.
  const slow = new Socket(url),
    slowHeard: string[] = []
  await new Promise<void>(met => {
    slow.on('open', () => slow.send(JSON.stringify({ does: 'join', code: y.code })))
    slow.once('message', () => met())
  })
  await until(() => y.wires.length === 2, 'slow guest')
  slow.on('message', d => slowHeard.push(String(d)))
  const rawSock = (slow as unknown as { _socket: { pause(): void; resume(): void } })._socket
  rawSock.pause()
  // Send until slow's line is full. How much that takes depends on the system: Linux holds megabytes by itself.
  const pad = randomBytes(24_000).toString('base64'),
    under = [...r.worlds.get(y.code)!.guests.values()][1].under!
  let n = 0
  while (under.writableLength < 200_000 && n < 220) {
    y.door.all!(y.wires, `rel-${n++}-${pad}`, false)
    await until(() => fast.heard.length === n, 'fast guest to keep up')
  }
  assert.ok(under.writableLength >= 200_000, 'the slow line is full')
  // Now fast's buffer is empty while slow's is backed up past BEHIND.drop.
  for (let i = 0; i < 40; i++) {
    y.door.all!(y.wires, `drop-${i}`, true)
    await new Promise(done => setTimeout(done, 2))
  }
  y.door.all!(y.wires, 'final', false)
  await until(() => fast.heard.includes('final'), 'fast guest got everything')
  assert.equal(fast.heard.filter(s => s.startsWith('drop-')).length, 40, 'fast guest received all droppable frames')
  rawSock.resume()
  await until(() => slowHeard.includes('mfinal'), 'slow guest got final reliable frame')
  assert.equal(slowHeard.filter(s => s.startsWith('mrel-')).length, n, 'slow guest got all reliable frames in order')
  assert.ok(
    slowHeard.filter(s => s.startsWith('mdrop-')).length < 40,
    `slow guest should have dropped stale frames, got ${slowHeard.filter(s => s.startsWith('mdrop-')).length}`,
  )
  slow.terminate()
})
/** A guest that never reads. */
async function deaf(url: string, code: string) {
  const s = new Socket(url)
  s.on('open', () => s.send(JSON.stringify({ does: 'join', code })))
  await new Promise(done => s.once('message', done))
  const under = (s as unknown as { _socket: { pause(): void; write(b: Buffer): void } })._socket
  return { s, under }
}
test(
  'whoever stops reading, or never ends what they say, is cut off though nobody sends to them',
  { timeout: 60_000 },
  async t => {
    const { r, url } = await relay(t),
      y = await yard(url),
      fine = await visitor(url, y.code),
      slow = await deaf(url, y.code),
      long = await deaf(url, y.code)
    t.after(() => [slow, long].forEach(g => g.s.terminate()))
    await until(() => y.wires.length === 3, 'arrival')
    const seats = [...r.worlds.get(y.code)!.guests.values()]
    slow.under.pause()
    // How much it takes depends on the system, as above.
    for (let i = 0; i < 300 && seats[1].under!.writableLength <= 100_000; i++) {
      y.wires[1].send('x'.repeat(30_000))
      await new Promise(done => setTimeout(done, 2))
    }
    assert.ok(seats[1].under!.writableLength > 100_000, 'the line is full')
    // The first part of a message of 100 kB, and no more.
    const part = Buffer.alloc(50_000)
    part[0] = 0x81
    part[1] = 0x80 | 127
    part.writeUInt32BE(100_000, 6)
    long.under.write(part)
    await until(() => !seats[1].socket && !seats[2].socket, 'both to be cut off', 40_000)
    y.wires[0].send('fine')
    await until(() => fine.heard.includes('fine'), 'the other to be unaffected')
    assert.ok(seats[0].socket)
  },
)
test('when too much waits in memory, those who hold the most go first', async t => {
  const { r, url } = await relay(t, { waiting: 3e6 }),
    y = await yard(url),
    fine = await visitor(url, y.code),
    slow = await deaf(url, y.code)
  t.after(() => slow.s.terminate())
  await until(() => y.wires.length === 2, 'arrival')
  const seats = [...r.worlds.get(y.code)!.guests.values()]
  slow.under.pause()
  y.wires[1].send('x'.repeat(3.9e6))
  await until(() => !seats[1].socket, 'the one who holds the most to be cut off')
  y.wires[0].send('fine')
  await until(() => fine.heard.includes('fine'), 'the other to be unaffected')
})

test('callers who fill rooms with messages in small pieces cannot make the relay hold more than it may', async t => {
  const waiting = 20e6,
    { r, url } = await relay(t, { waiting }),
    yards = [await yard(url), await yard(url), await yard(url), await yard(url)],
    deafs = await Promise.all(yards.flatMap(y => [1, 2, 3].map(() => deaf(url, y.code))))
  t.after(() => deafs.forEach(g => g.s.terminate()))
  setFlagsFromString('--expose-gc')
  const gc = runInNewContext('gc') as () => void,
    memory = () => {
      gc()
      return process.memoryUsage.rss()
    },
    seats = [...r.worlds.values()].flatMap(w => [w.host, ...w.guests.values()])
  assert.equal(seats.length, 16)
  const before = memory()
  // As they come from the network when somebody sends them one by one: the most of a message that is never finished.
  const head = Buffer.alloc(14)
  head[0] = 0x81
  head[1] = 0x80 | 127
  head.writeUInt32BE(1_950_000, 6)
  for (const s of seats) {
    const { _receiver: to } = s.socket as unknown as { _receiver: { write(b: Buffer): void } }
    to.write(Buffer.from(head))
    for (let i = 0; i < 3600; i++) to.write(Buffer.allocUnsafeSlow(520))
  }
  // What the whole process grew by. It gives little of that back, so what is left later is worked out from this.
  const each = (memory() - before) / seats.length
  assert.ok(each > 3600 * 520, `${each} bytes for each`)
  await until(() => seats.some(s => !s.socket), 'the look at what waits')
  await new Promise(done => setTimeout(done, 100))
  const left = seats.filter(s => s.socket).length,
    held = left * each
  t.diagnostic(`${left} of 16 are left and hold ${(held / 1e6).toFixed(1)} MB of ${waiting / 1e6}`)
  assert.ok(held <= waiting, `${held} bytes are held`)
  assert.ok(left > 0, 'and no more are cut off than need be')
})
test('whoever does not read is cut off for the number of messages that wait for them too, however short they are', async t => {
  const was = { ...PACE.host }
  t.after(() => Object.assign(PACE.host, was))
  Object.assign(PACE.host, { frames: 1e6 })
  const { r, url } = await relay(t),
    y = await yard(url),
    fine = await visitor(url, y.code),
    slow = await deaf(url, y.code)
  t.after(() => slow.s.terminate())
  await until(() => y.wires.length === 2, 'arrival')
  const seat = [...r.worlds.get(y.code)!.guests.values()][1]
  // Nothing goes out to them any more, as when their network and ours are full.
  seat.under!.cork()
  for (let i = 0; i < 9000; i++) y.wires[1].send('')
  await until(() => !seat.socket, 'them to be cut off')
  y.wires[0].send('fine')
  await until(() => fine.heard.includes('fine'), 'the other to be unaffected')
})
