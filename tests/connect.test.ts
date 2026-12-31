import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { askServer, begin, pending, takePending } from '../src/net/discord.ts'

const kept = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => kept.set(k, v),
  removeItem: (k: string) => kept.delete(k),
} as unknown as Storage

test('what Discord answers is only taken by the browser that asked, once, and not for long', async t => {
  assert.equal(pending(undefined), null)
  assert.equal(pending(''), null)
  const one = await begin('123', 'ann', 'https://snapyard.org/connect.html'),
    two = await begin('123', 'ann', 'https://snapyard.org/connect.html'),
    q = new URL(two.url).searchParams
  assert.notEqual(one.state, two.state)
  assert.equal(pending(one.state), null, 'a second try takes the place of the first')
  assert.equal(pending(null), null)
  const p = pending(two.state)!
  assert.match(p.verifier, /^[\w-]{43}$/)
  assert.equal(q.get('code_challenge'), createHash('sha256').update(p.verifier).digest('base64url'))
  assert.ok(!two.url.includes(p.verifier), 'the verifier goes nowhere but to our own server')
  assert.deepEqual([q.get('scope'), q.get('state'), q.get('client_id')], ['identify', two.state, '123'])
  assert.equal(takePending(two.state)?.account, 'ann')
  assert.equal(takePending(two.state), null)
  const three = await begin('123', 'ann', 'https://snapyard.org/connect.html'),
    now = Date.now()
  t.mock.method(Date, 'now', () => now + 11 * 60_000)
  assert.equal(pending(three.state), null)
})
test('what the server refuses is said in words, and what it says is not trusted to be right', async t => {
  let answer: [number, string] = [200, '']
  const s = createServer((_, r) => void r.writeHead(answer[0]).end(answer[1]))
  await new Promise<void>(done => s.listen(0, '127.0.0.1', done))
  t.after(() => s.close())
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}/discord`,
    ask = (status: number, text: string) => {
      answer = [status, text]
      return askServer(base, 'me', 'token')
    }
  assert.deepEqual(await ask(200, '{"app":"1","connected":"yes","called":7}'), {
    app: '1',
    connected: false,
    called: '',
  })
  await assert.rejects(ask(429, '{"why":"busy"}'), /Wait a few minutes/)
  await assert.rejects(ask(400, '{"why":"code"}'), /did not confirm/)
  for (const [status, text] of [
    [200, 'null'],
    [500, '{"why":"constructor"}'],
    [502, '<html>'],
  ] as const)
    await assert.rejects(ask(status, text), e => e instanceof Error && /could not be reached/.test(e.message))
})
