// A line that goes silent is as good as cut, and a slow one is not. What a player then sees is in tests/scenes/heart-refused.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { stream, received, warm, SILENCE } from '../client/scenery.mjs'

const whole = new TextEncoder().encode('one room, with all that is in it'),
  data = gzipSync(whole)
/** What a browser gives for a file that comes piece by piece: `next` says how many seconds until each, or never. */
function line(seconds, signal, bytes = data) {
  const size = Math.ceil(bytes.length / seconds.length)
  let i = 0
  const body = new ReadableStream(
    {
      pull: c =>
        new Promise(done => {
          signal.addEventListener('abort', () => (c.error(signal.reason), done()), { once: true })
          if (i === seconds.length) return (c.close(), done())
          if (seconds[i] === Infinity) return
          setTimeout(() => (c.enqueue(bytes.subarray(i * size, ++i * size)), done()), seconds[i] * 1000)
        }),
    },
    { highWaterMark: 0 },
  )
  return new Response(body, { headers: { 'Content-Length': String(bytes.length) } })
}
/** Lets that much time go by, with everything that hangs on it. */
async function pass(t, seconds) {
  for (let i = 0; i < seconds; i++) {
    t.mock.timers.tick(1000)
    for (let n = 0; n < 12; n++) await new Promise(setImmediate)
  }
}
function begin(t, answer) {
  const asked = []
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  t.mock.method(globalThis, 'fetch', (url, { signal } = {}) => {
    assert.ok(signal, 'a download can be given up')
    asked.push(String(url))
    return new Promise((done, no) => {
      signal.addEventListener('abort', () => no(signal.reason), { once: true })
      const got = answer(asked.length, signal, String(url))
      if (got) done(got)
    })
  })
  return asked
}
// The computer's own clock, taken before a test puts its own in its place.
const really = globalThis.setTimeout
/**
 * Waits for a download that has all its pieces to come to an end. A room is unpacked off this thread, and no clock of a
 * test drives that: a slower computer is not done with it by the time a fast one is.
 */
async function ended(o) {
  for (let n = 0; !o.done && n < 400; n++) await new Promise(done => really(done, 5))
  return o
}
/** What became of a download, without waiting for it. */
function outcome(promise) {
  const o = { done: false, value: undefined, error: undefined }
  promise.then(
    value => Object.assign(o, { done: true, value }),
    error => Object.assign(o, { done: true, error }),
  )
  return o
}

test('A first room that never answers is given up after three tries, and can be asked for again', async t => {
  let dead = true
  const asked = begin(t, (n, signal) => (dead ? null : line([0], signal)))
  const first = outcome(stream('portico'))
  await pass(t, SILENCE - 1)
  assert.equal(asked.length, 1, 'not too soon')
  await pass(t, 3 * SILENCE)
  assert.ok(first.error, 'it fails, and does not hang')
  assert.equal(asked.length, 3)
  assert.equal(received('portico'), 0)
  dead = false
  const again = outcome(stream('portico'))
  await pass(t, 3)
  await ended(again)
  assert.deepEqual(new Uint8Array(again.value), whole)
})

test('A later room that stops halfway fails too, also when it was already on its way ahead of time', async t => {
  const asked = begin(t, (n, signal) => line([1, Infinity], signal))
  warm('canyon')
  await pass(t, 5)
  assert.ok(received('canyon') > 0)
  const room = outcome(stream('canyon'))
  await pass(t, 3 * SILENCE + 10)
  assert.ok(room.error)
  assert.equal(asked.length, 3)
})

test('A line that comes back after one silence brings the room', async t => {
  begin(t, (n, signal) => line(n === 1 ? [1, Infinity] : [1, 1], signal))
  const room = outcome(stream('vault'))
  await pass(t, SILENCE + 10)
  await ended(room)
  assert.deepEqual(new Uint8Array(room.value), whole)
})

test('A slow line is never cut off while it still brings something', async t => {
  const pieces = 20,
    pause = SILENCE - 3
  const asked = begin(t, (n, signal) => line(Array(pieces).fill(pause), signal))
  const room = outcome(stream('crown'))
  await pass(t, pieces * pause - 5)
  assert.equal(room.done, false)
  await pass(t, 10)
  await ended(room)
  assert.deepEqual(new Uint8Array(room.value), whole)
  assert.equal(asked.length, 1, 'in one go')
})

test('A file that waits behind another on a slow line is not cut off, as long as the other one comes', async t => {
  const long = 3 * SILENCE
  const asked = begin(t, (n, signal, url) => line(url.includes('orchard') ? Array(long).fill(1) : [long, 1], signal))
  const ahead = outcome(stream('orchard')),
    behind = outcome(stream('well'))
  await pass(t, long + 10)
  await ended(ahead)
  await ended(behind)
  assert.ok(ahead.value)
  assert.deepEqual(new Uint8Array(behind.value), whole)
  assert.equal(asked.length, 2)
})

test('The players’ figure that stalls is an error that can be caught, and a second try can bring it', async t => {
  const file = readFileSync(new URL('../art/builder.binz', import.meta.url))
  let dead = true
  const asked = begin(t, (n, signal) => line(dead ? [Infinity] : [1], signal, file))
  // The module itself always starts: the page needs it to say what is wrong.
  const { loadFigure } = await import('../client/doll.mjs')
  const figure = outcome(loadFigure())
  await pass(t, 3 * SILENCE + 10)
  assert.ok(figure.error)
  assert.equal(asked.length, 3)
  dead = false
  const again = loadFigure()
  await pass(t, 5)
  await again
  assert.equal(asked.length, 4)
})
