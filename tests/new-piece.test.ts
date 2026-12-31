import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { Worker } from 'node:worker_threads'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Act } from '../src/core/act.ts'
import { COLORS } from '../src/core/catalog.ts'
import { startLook } from '../src/core/look.ts'
import { Host } from '../src/net/host.ts'
import type { Door, Wire } from '../src/net/wire.ts'
import { fresh } from './page.ts'
import { drop, Seat } from './worlds.ts'

await RAPIER.init()

// Why a new piece or color needs VERSION in src/net/messages.ts raised. Here a page from before them plays with a host that has them,
// and both say the same VERSION, as they would if nobody had raised it.
const NEW = 'brick-2x4'
interface Page {
  out: string[]
  said: string[]
  entered: boolean
  shut: boolean
  parts: string[]
}
/** The host puts one on the ground, this far east of the middle. */
function put(h: Seat, id: string, x: number, color = 3) {
  const a = drop(h.sim, id, x, 5) as Extract<Act, { do: 'place' }>
  const { build } = h.sim
  assert.ok(build.place(id, color, { pos: new Vector3(...a.pos), quat: new Quaternion(...a.quat) }, null))
}
async function olderPage(before?: (h: Seat) => void) {
  const h = new Seat('island'),
    door: Door = { answer: () => {}, close: () => {} }
  before?.(h)
  const host = new Host(h.sim, door, {
    me: () => ({ name: 'Ann', look: startLook(), stance: h.stance, seat: null }),
    joined: () => {},
    left: () => {},
    dressed: () => {},
  })
  const page = new Worker(new URL('./older-page.ts', import.meta.url), { workerData: { unknown: NEW } }),
    down: string[] = []
  await once(page, 'message')
  const wire: Wire = {
    send: text => {
      if (!lost) down.push(text)
    },
    hear: () => {},
    closed: () => {},
    gap: () => {},
    close: () => {},
  }
  let lost = false
  door.answer(wire)
  let now!: Page
  const run = async (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      h.sim.advance(1 / 60)
      host.tick(1 / 60)
      const back = once(page, 'message')
      page.postMessage(down.splice(0))
      now = ((await back) as [Page])[0]
      for (const text of now.out) wire.hear(text)
    }
    return now
  }
  /** Their line drops, and all that is said to them is lost. The host hears of it when it is back, and sends the whole world again. */
  const cut = (yes: boolean) => {
    lost = yes
    if (!yes) wire.gap()
  }
  return { h, run, cut, stop: () => page.terminate() }
}

test('a page without a piece cannot come into a world that holds one, and says that the versions differ', async () => {
  const w = await olderPage(h => put(h, NEW, -5)),
    p = await w.run(2)
  await w.stop()
  assert.deepEqual(p.said, ['console: Their world could not be read', 'over: versions'])
  assert.deepEqual([p.entered, p.shut, p.parts], [false, true, []])
})
test('a page without a piece leaves when one is placed while it plays, and says that the versions differ', async () => {
  const w = await olderPage()
  await w.run(2)
  put(w.h, 'brick-2x2', -5)
  assert.deepEqual((await w.run(1)).parts, ['brick-2x2'], 'it follows the host')
  // Two in one message, as when a saved build is put down.
  put(w.h, NEW, -8)
  put(w.h, 'brick-1x1', -11)
  const p = await w.run(1)
  await w.stop()
  assert.deepEqual([p.parts, p.said, p.shut], [['brick-2x2'], ['over: versions'], true])
  const page = fresh(),
    { farewell } = await import('../src/ui/notice.ts')
  farewell('versions', true)
  assert.match(page.textContent, /different versions\. Reload the page, both of you\./)
  assert.doesNotMatch(page.textContent, /connection/)
})
test('a page whose line drops leaves if the world that comes afterwards holds a piece it does not have', async () => {
  const w = await olderPage()
  put(w.h, 'brick-2x2', -5)
  assert.deepEqual((await w.run(2)).entered, true)
  w.cut(true)
  put(w.h, NEW, -8)
  assert.deepEqual((await w.run(0.5)).said, [], 'it knows of nothing')
  w.cut(false)
  const p = await w.run(1)
  await w.stop()
  assert.deepEqual([p.said, p.shut], [['console: Their world could not be read', 'over: versions'], true])
})
test('a color that a page does not have is as bad as a piece', async () => {
  const w = await olderPage(h => put(h, 'brick-2x2', -5, COLORS.length - 1)),
    p = await w.run(2)
  await w.stop()
  assert.deepEqual([p.said.at(-1), p.shut], ['over: versions', true])
})
