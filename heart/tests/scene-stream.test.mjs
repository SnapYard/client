import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { stream, received, warm } from '../client/scenery.mjs'

const bytes = new TextEncoder().encode('one scene')
function scene(expected = bytes.byteLength) {
  const data = gzipSync(bytes)
  return new Response(data, {
    headers: { 'Content-Length': String(data.length), 'X-Scene-Length': String(expected) },
  })
}

test('One shared read survives a lost prefetch and a short response before the lift', async t => {
  let reads = 0
  t.mock.method(globalThis, 'fetch', async () => {
    if (++reads === 1) throw TypeError('Network disconnected')
    if (reads === 2) return scene(bytes.byteLength + 1)
    return scene()
  })
  warm('lookout')
  const first = stream('lookout')
  assert.equal(stream('lookout'), first)
  assert.deepEqual(new Uint8Array(await first), bytes)
  assert.equal(received('lookout'), 1)
  assert.equal(stream('lookout'), first)
  assert.equal(reads, 3)
})

test('A missing room fails immediately and is never cached as a broken promise', async t => {
  let reads = 0
  t.mock.method(globalThis, 'fetch', async () => (++reads === 1 ? new Response(null, { status: 404 }) : scene()))
  await assert.rejects(stream('up'), /Unable to open up/)
  assert.equal(received('up'), 0)
  assert.deepEqual(new Uint8Array(await stream('up')), bytes)
  assert.equal(reads, 2)
})

test('A persistent outage gives control back to the player after two retries', async t => {
  let reads = 0
  t.mock.method(globalThis, 'fetch', async () => {
    reads++
    return new Response(null, { status: 503 })
  })
  await assert.rejects(stream('vault'), /Unable to open vault/)
  assert.equal(received('vault'), 0)
  assert.equal(reads, 3)
})
