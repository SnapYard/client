// A relay of our own and callers for it, for the tests about connections.
import assert from 'node:assert/strict'
import type { TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { serve, type Options } from '../relay/server.ts'
import { call, open } from '../src/net/relay.ts'
import type { Wire } from '../src/net/wire.ts'

export const until = async (what: () => unknown, why: string, ms = 6000) => {
  const end = Date.now() + ms
  while (!what()) {
    if (Date.now() > end) assert.fail(`waited too long: ${why}`)
    await new Promise(r => setTimeout(r, 5))
  }
}
/**
 * Holds every wait of exactly so many milliseconds, which no clock then ends: `end` does, when the test says so. So a test can see
 * that something waits, and for how long, without waiting itself. Choose lengths that nothing else uses.
 */
export function held(t: TestContext, ...lengths: number[]) {
  const real = globalThis.setTimeout,
    waits: { ms: number; end(): void }[] = []
  t.mock.method(globalThis, 'setTimeout', ((does: () => void, ms?: number, ...more: []) => {
    if (!lengths.includes(ms!)) return real(does, ms, ...more)
    // Clearing it, as whoever began it may, has to be possible. Its own end is far beyond the test's.
    const timer = real(() => {}, 1e9).unref()
    waits.push({ ms: ms!, end: does })
    return timer
  }) as typeof setTimeout)
  return waits
}
export async function relay(t: TestContext, some: Partial<Options> = {}) {
  const r = await serve({ port: 0, host: '127.0.0.1', ...some })
  t.after(() => r.stop())
  return { r, url: `ws://127.0.0.1:${r.port}` }
}
/** An open world that writes down what it hears. */
export async function yard(url: string, group?: string) {
  const { door, code } = await open(url, group),
    wires: Wire[] = [],
    heard: string[] = [],
    gaps: number[] = [],
    left: number[] = []
  door.answer = w => {
    const n = wires.push(w) - 1
    w.hear = s => heard.push(`${n}:${s}`)
    w.gap = () => gaps.push(n)
    w.closed = () => left.push(n)
  }
  return { door, code, wires, heard, gaps, left }
}
export async function visitor(url: string, code: string) {
  const wire = (await call(url, code)) as Wire & { trip(): void },
    heard: string[] = [],
    was = { gaps: 0, closed: 0 }
  wire.hear = s => heard.push(s)
  wire.gap = () => {
    was.gaps++
  }
  wire.closed = () => {
    was.closed++
  }
  return { wire, heard, was }
}
/** What a raw connection is told, for callers that are not our game. */
export const raw = (url: string, first: string | null, headers: Record<string, string> = {}) =>
  new Promise<number | string>(done => {
    const s = new Socket(url, { headers })
    s.on('open', () => {
      if (first !== null) s.send(first)
    })
    s.on('message', d => {
      done(String(d))
      s.close()
    })
    s.on('close', n => done(n))
    s.on('error', () => {})
    s.on('unexpected-response', (_, r) => {
      done(r.statusCode ?? 0)
      s.terminate()
    })
  })
