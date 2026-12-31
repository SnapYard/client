// Strangers for the test that sends a relay garbage: what they send it with, and two people who must not notice any of it.
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { connect } from 'node:net'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { until } from './relays.ts'

const SEED = Number(process.env.FUZZ_SEED) || 20261228
export const nap = (ms: number) => new Promise(r => setTimeout(r, ms))

/** The same numbers every time for the same seed. */
export function dice(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  const below = (n: number) => Math.floor(next() * n)
  return {
    below,
    chance: (p: number) => next() < p,
    pick: <T>(all: readonly T[]) => all[below(all.length)],
    bytes: (n: number) => Buffer.from(Array.from({ length: n }, () => below(256))),
    /** An address that nobody else here is likely to have. */
    ip: () => `10.${below(256)}.${below(256)}.${1 + below(254)}`,
  }
}
export type Dice = ReturnType<typeof dice>

/** Runs a test with its dice, says the seed if it fails, and lets nothing be thrown that nobody caught. */
export const fuzz = (name: string, run: (t: TestContext, d: Dice) => Promise<void>) =>
  test(name, { timeout: 90_000 }, async t => {
    const thrown: unknown[] = [],
      caught = (e: unknown) => void thrown.push(e)
    process.on('uncaughtException', caught)
    process.on('unhandledRejection', caught)
    try {
      await run(t, dice(SEED))
      await nap(20)
      assert.deepEqual(
        thrown.map(e => String((e as Error)?.stack ?? e)),
        [],
        'nothing was thrown',
      )
    } catch (e) {
      console.error(
        `FUZZ_SEED=${SEED} makes this again. Thrown meanwhile: ${thrown.map(String).join('; ') || 'nothing'}`,
      )
      throw e
    } finally {
      process.off('uncaughtException', caught)
      process.off('unhandledRejection', caught)
    }
  })

const from = (ip: string) => ({ 'x-snapyard-origin': 's', 'x-forwarded-for': ip })
/** A caller who says exactly what we want, and writes down what they hear and how it ended. */
export function caller(url: string, ip: string, ...first: (string | Buffer)[]) {
  const s = new Socket(url, { headers: from(ip), perMessageDeflate: false }),
    c = {
      s,
      got: [] as string[],
      /** The code that the line closed with, or the status it was refused with. */
      end: 0,
      say: (what: string | Buffer) => s.readyState === 1 && s.send(what),
      /** Bytes as they are, not made into a frame. */
      write: (b: Buffer) => (s as unknown as { _socket?: { write(b: Buffer): void } })._socket?.write(b),
      told: () => JSON.parse(c.got.find(m => m[0] === 'w')!.slice(1)) as { code: string; key: string },
      in: () => until(() => c.got.length || c.end, 'an answer').then(() => assert.equal(c.end, 0, 'let in')),
      out: (why: string, ms?: number) => until(() => c.end, why, ms).then(() => c.end),
    }
  s.on('open', () => first.forEach(c.say))
  s.on('message', d => c.got.push(String(d)))
  s.on('close', n => (c.end ||= n))
  s.on('error', () => {})
  s.on('unexpected-response', (_, r) => {
    c.end = r.statusCode ?? 1
    s.terminate()
  })
  return c
}
export type Caller = ReturnType<typeof caller>
export const joins = (code: string, more: object = {}) => JSON.stringify({ does: 'join', code, ...more })
export const link = (d: Dice) =>
  Array.from({ length: 26 }, () => d.pick([...'abcdefghjkmnpqrstuvwxyz23456789'])).join('')

/** Whatever comes back when these bytes are sent to the port. */
export const tcp = (port: number, ms: number, ...parts: (string | Buffer)[]) =>
  new Promise<string>(done => {
    let got = ''
    const s = connect(port, '127.0.0.1', () => parts.forEach(p => s.write(p))),
      late = setTimeout(() => s.destroy(), ms)
    s.on('data', b => (got += b.toString('latin1')))
    s.on('error', () => {})
    s.on('close', () => {
      clearTimeout(late)
      done(got)
    })
  })
/** How often `ask` waits for this computer to have a port free. Each is held for half a minute after it was used. */
const TRIES = 160
/** Asks for a page, and gives its status and what it says, or 0 and what went wrong when nobody answers. */
export const ask = (port: number, path: string, ip: string, tries = TRIES) =>
  new Promise<{ status: number; body: string }>(done => {
    const q = request({ host: '127.0.0.1', port, path, headers: from(ip), agent: false }, r => {
      let body = ''
      r.on('data', b => (body += b))
      r.on('end', () => done({ status: r.statusCode!, body }))
    })
    q.on('error', (e: NodeJS.ErrnoException) => {
      // Nobody has heard this one, so it is no answer of the relay's.
      if (e.code === 'EADDRNOTAVAIL' && tries) setTimeout(() => done(ask(port, path, ip, tries - 1)), 250)
      else done({ status: 0, body: e.code ?? '' })
    })
    q.end()
  })

/** Two people who play on in a world of their own, and count what they say to each other. */
export async function quiet(url: string) {
  const host = caller(url, '1.1.1.1', '{"does":"host"}')
  await host.in()
  const guest = caller(url, '2.2.2.2', joins(host.told().code))
  await until(() => host.got.includes('+1') && guest.got.length, 'the quiet guest')
  let said = 0
  const text = (n: number) => `${n}${n % 25 ? '' : ' brick'.repeat(8000)}`,
    timer = setInterval(() => {
      said++
      host.say(`m1 h${text(said)}`)
      guest.say(`mg${text(said)}`)
    }, 40)
  // Beside each other's words they hear only that their line is alive, and that something long is on its way.
  const heard = (c: Caller) => c.got.filter(m => !/^[.:w+]/.test(m))
  return {
    /** All that was said has arrived, once, in order, and with nothing in between. */
    async check(when: string) {
      const n = said
      await until(() => heard(host).length >= n && heard(guest).length >= n, `the quiet world, ${when}`, 5000)
      const all = Array.from({ length: n }, (_, i) => text(i + 1))
      assert.ok(
        heard(host)
          .slice(0, n)
          .every((m, i) => m === `m1 g${all[i]}`),
        `the quiet host, ${when}`,
      )
      assert.ok(
        heard(guest)
          .slice(0, n)
          .every((m, i) => m === `mh${all[i]}`),
        `the quiet guest, ${when}`,
      )
      assert.equal(host.end + guest.end, 0, `both are still there, ${when}`)
      assert.ok(n > 0)
    },
    stop() {
      clearInterval(timer)
      host.s.terminate()
      guest.s.terminate()
    },
  }
}
