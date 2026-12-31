// A relay with everything that it does to its callers' lines written down in order, for tests of what is said to whom and when.
import assert from 'node:assert/strict'
import type { TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { Rooms } from '../relay/rooms.ts'
import { type Options, serve } from '../relay/server.ts'
import type { Status } from '../relay/status.ts'
import { until } from './relays.ts'

/** A link of a party. */
export const LINK = 'abcdefghjkmnpqrstuvwx'
export type Numbers = ReturnType<Status['read']>

/** A caller who says what we want, and writes down what arrives and how it ended. */
interface Caller {
  s: Socket
  got: string[]
  end: string
  say(text: string | Buffer): void
  /** The key, and for a host the code, that the relay gave them. */
  told(): { key: string; code: string }
}
/**
 * A relay, callers with names, and all that the relay itself does to their lines, in order: what it says, what it closes them with, and
 * whom it cuts off. What it only passes on goes past this, so each caller's own `got` has that.
 */
export async function watched(t: TestContext, some: Partial<Options> = {}) {
  const done: string[] = [],
    notes: string[] = [],
    names = new WeakMap<object, string>(),
    coming: string[] = [],
    secret = new Map<string, string>(),
    plain = (text: string) => [...secret].reduce((s, [word, name]) => s.replaceAll(word, name), text)
  const { greet } = Rooms.prototype,
    { send, close, terminate } = Socket.prototype
  t.mock.method(Rooms.prototype, 'greet', function (this: Rooms, socket: Socket, address: string) {
    names.set(socket, coming.shift() ?? '?')
    greet.call(this, socket, address)
  })
  const write = (s: Socket, what: string) => {
    if (names.has(s) && s.readyState === 1) done.push(`${names.get(s)} ${what}`)
  }
  t.mock.method(Socket.prototype, 'send', function (this: Socket, ...said: [string, object]) {
    // Their keys and codes are other ones every time.
    if (names.has(this) && said[0][0] === 'w')
      for (const [k, v] of Object.entries(JSON.parse(said[0].slice(1)) as Record<string, string>))
        if (typeof v === 'string' && !secret.has(v)) secret.set(v, `<${k} ${secret.size}>`)
    if (names.has(this)) write(this, `< ${plain(said[0])}`)
    send.apply(this, said as never)
  })
  t.mock.method(Socket.prototype, 'close', function (this: Socket, code?: number, why?: string) {
    write(this, `closed ${code}${why ? ` ${why}` : ''}`)
    close.call(this, code, why)
  })
  t.mock.method(Socket.prototype, 'terminate', function (this: Socket) {
    write(this, 'cut')
    terminate.call(this)
  })
  const r = await serve({ port: 0, host: '127.0.0.1', secret: 's', still: 60_000, calls: 1e6, ...some }, n =>
    notes.push(n),
  )
  t.after(() => r.stop())
  const url = `ws://127.0.0.1:${r.port}`,
    headers = (ip: string) => ({ 'x-snapyard-origin': 's', 'x-forwarded-for': ip })
  /** Somebody calls and says this first. Over when they have heard something, or have been sent off. */
  const call = async (name: string, ip: string, first: object): Promise<Caller> => {
    coming.push(name)
    const s = new Socket(url, { headers: headers(ip) }),
      c: Caller = {
        s,
        got: [],
        end: '',
        say: text => s.send(text),
        told: () => JSON.parse(c.got.find(m => m[0] === 'w')!.slice(1)) as { key: string; code: string },
      }
    s.on('open', () => s.send(JSON.stringify(first)))
    s.on('message', d => c.got.push(String(d)))
    s.on('close', (code, why) => (c.end = `${code}${why.length ? ` ${String(why)}` : ''}`))
    s.on('error', () => {})
    await until(() => c.got.length || c.end, `an answer for ${name}`)
    return c
  }
  return {
    r,
    url,
    notes,
    call,
    headers,
    /** Everything that the relay did since the last look, once it does no more. */
    async did(...expected: string[]) {
      await until(() => done.length >= expected.length, `${expected.join(' | ')}\ninstead of ${done.join(' | ')}`)
      await new Promise(go => setTimeout(go, 30))
      assert.deepEqual(done.splice(0), expected)
    },
    /** Goes past what it did until now. */
    async skip() {
      await new Promise(go => setTimeout(go, 30))
      done.length = 0
    },
    numbers: async () => {
      const q = await fetch(`http://127.0.0.1:${r.port}/status.json`)
      return q.ok ? ((await q.json()) as Numbers) : assert.fail(`${q.status}`)
    },
  }
}
