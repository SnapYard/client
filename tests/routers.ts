// A router with cells of our own, for the tests about several relays behind one address.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import type { TestContext } from 'node:test'
import { route, type RouterOptions } from '../relay/router.ts'
import { serve, type Options } from '../relay/server.ts'

export const SECRET = 'only-the-router-knows',
  /** An id for a party, as a link has it. */
  link = () => randomBytes(12).toString('hex'),
  wait = (ms: number) => new Promise(done => setTimeout(done, ms))
export type Cell = Awaited<ReturnType<typeof serve>>

/**
 * A relay that answers a router. It lets one address look at the list as often as it likes: `eventually` asks a
 * hundred times a second, and on a busy machine what it waits for can take longer than a relay's own limit allows.
 */
export async function cell(t: TestContext, some: Partial<Options> = {}) {
  const c = await serve({ port: 0, host: '127.0.0.1', cell: true, secret: SECRET, looks: 1e6, ...some })
  t.after(() => c.stop())
  return c
}
const at = (c: { port: number }) => ({ host: '127.0.0.1', port: c.port })
/** A router in front of these cells, which looks at them often and does not wait long for them. */
export async function router(t: TestContext, cells: { port: number }[], some: Partial<RouterOptions> = {}) {
  const notes: string[] = [],
    r = await route(
      { port: 0, host: '127.0.0.1', secret: SECRET, cells: cells.map(at), every: 40, patience: 400, ...some },
      n => notes.push(n),
    )
  t.after(() => r.stop())
  return {
    r,
    notes,
    url: `ws://127.0.0.1:${r.port}`,
    web: `http://127.0.0.1:${r.port}`,
    set: (all: { port: number }[]) => r.set(all.map(at)),
  }
}
/** Which of these cells has a world, as its place in the list. */
export const cellOf = (cells: Cell[], code: string) => cells.findIndex(c => c.worlds.has(code))
/** Waits for something that has to be asked for each time. */
export const eventually = async (what: () => Promise<unknown>, why: string, ms = 6000) => {
  const end = Date.now() + ms
  while (!(await what())) {
    if (Date.now() > end) assert.fail(`waited too long: ${why}`)
    await new Promise(r => setTimeout(r, 10))
  }
}
