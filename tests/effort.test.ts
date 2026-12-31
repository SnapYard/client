// A guest can ask for little that is much work for the host, and a host can send more than a guest's page can build. Neither may
// stop the other's game, and somebody who only builds fast never hears of it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { fresh } from './page.ts'
import type { Act } from '../src/core/act.ts'
import { PARTS } from '../src/core/catalog.ts'
import type { KitBuild } from '../src/core/kit.ts'
import { SHAPES } from '../src/net/ceiling.ts'
import { Efforts, EFFORT, WORLDS } from '../src/net/effort.ts'
import type { Host } from '../src/net/host.ts'
import { WORLD } from '../src/net/messages.ts'
import { drop, world } from './worlds.ts'

await RAPIER.init()

/** A block of bricks on a jack, all joined up: fifteen across and ten deep. */
function block(n: number): KitBuild {
  const kit: KitBuild = { parts: [{ def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] }], edges: [] }
  for (let i = 0; i < n; i++) {
    const layer = Math.floor(i / 150)
    kit.parts.push({
      def: 'brick-2x4',
      color: 1,
      pos: [(i % 15) * 1.4, 0.42 + layer * 0.42, (Math.floor(i / 15) % 10) * 0.7],
      quat: [0, 0, 0, 1],
    })
    kit.edges.push([layer ? i - 149 : i, 0, i + 1, 0, 8, i ? 'stud' : 'clip'])
  }
  return kit
}
/** Where such a block can stand, held clear of the ground. */
const stamp = (n: number, y: number): Act => ({ do: 'stamp', kit: block(n), turns: 0, at: [-28, y + 3, 8] })
const TOO_MUCH = /too much at once/

/** Counts the seconds that the host really spends on what guests say. */
function timed(host: Host) {
  const h = host as unknown as { hear(g: unknown, m: unknown): void },
    hear = h.hear.bind(host),
    out = { spent: 0 }
  h.hear = (g, m) => {
    const began = performance.now()
    hear(g, m)
    out.spent += (performance.now() - began) / 1000
  }
  return out
}

test('a guest who has a big build lifted and let down without end takes only a small share of the host’s time', async t => {
  const w = await world(1, 'island', 0),
    [bo] = w.players,
    y = w.h.sim.terrain.heightAt(-8, 20)
  bo.sim.character.teleport(bo.sim.character.pos.clone().set(-8, y + 1, 12))
  w.run(0.5)
  assert.equal(await w.ask(bo, stamp(1500, y)), '')
  w.run(10)
  const brick = [...w.h.sim.build.parts.values()].find(p => p.def.id === 'brick-2x4')!.id,
    host = timed(w.host),
    said: string[] = [],
    seconds = 5
  let n = 0
  w.run(seconds, () => {
    if (n++ % 2) return
    const at: [number, number] = [brick, 0]
    void bo.net.ask(n % 4 === 1 ? { do: 'release', at } : { do: 'lift', at, color: 2 }).then(why => said.push(why))
  })
  await new Promise(done => setTimeout(done, 0))
  t.diagnostic(`${host.spent.toFixed(2)} s of the host's time in ${seconds} s, for ${said.length} asks`)
  assert.ok(said.some(why => TOO_MUCH.test(why)))
  // Slow or fast, a computer gives the same share of its time, and the last ask may go over by as long as it takes.
  assert.ok(host.spent < EFFORT.some + EFFORT.rate * seconds + 1.5, `${host.spent} s`)
  assert.equal(w.host.guests.size, 1, 'and they may stay')
})

test('big builds one after another are refused before any work is done, and a while later they are welcome again', async t => {
  const w = await world(2, 'island', 0),
    [bo, cy] = w.players,
    { build, terrain } = w.h.sim,
    y = terrain.heightAt(-8, 20)
  bo.sim.character.teleport(bo.sim.character.pos.clone().set(-8, y + 1, 12))
  w.run(0.5)
  // A computer that takes nine tenths of a second for each, however fast this one is.
  let now = 0,
    did = 0
  t.mock.method(performance, 'now', () => now)
  const real = build.stamp.bind(build)
  build.stamp = (plan, at) => {
    now += 900
    did++
    return real(plan, at)
  }
  const put = () => w.ask(bo, stamp(60, y)),
    back = () => w.ask(bo, { do: 'undo' })
  assert.deepEqual([await put(), await back(), await put(), await back()], ['', '', '', ''], 'tried in two places')
  assert.equal(await put(), '')
  assert.match((await back())!, TOO_MUCH)
  assert.match((await put())!, TOO_MUCH)
  assert.equal(did, 3, 'nothing was done for that one')
  assert.equal(await w.ask(cy, drop(cy.sim, 'brick-2x4', 5, -5)), '', 'the others go on')
  w.run(6)
  assert.deepEqual([await back(), await put()], ['', ''])
  did = 0
  const { clock } = w.host as unknown as { clock: number }
  for (let i = 0; i < 60; i++) {
    await back()
    await put()
  }
  const seconds = (w.host as unknown as { clock: number }).clock - clock
  assert.ok(
    did >= 2 && did * 0.9 < EFFORT.some + EFFORT.rate * seconds + 0.9,
    `${did} in ${seconds.toFixed(0)} seconds`,
  )
})

test('leaving and coming back does not wipe out what a guest has taken, and a computer that fell asleep is forgiven', t => {
  const e = new Efforts()
  let now = 0
  t.mock.method(performance, 'now', () => now)
  e.spend(1, 0, () => (now += 3_600_000))
  assert.ok(!e.rested(1, 0))
  assert.ok(e.rested(2, 0), 'each has their own')
  assert.ok(e.rested(1, 8), 'an hour asleep counts as three seconds')
  assert.throws(() =>
    e.spend(1, 8, () => {
      now += 2000
      throw new Error('no')
    }),
  )
  assert.ok(!e.rested(1, 8), 'what fails is counted too')
})

test('somebody who builds as fast as anyone can is never told to wait', async () => {
  const w = await world(1, 'island', 0),
    [bo] = w.players,
    y = w.h.sim.terrain.heightAt(-8, 20)
  bo.sim.character.teleport(bo.sim.character.pos.clone().set(-8, y + 1, 12))
  w.run(0.5)
  for (const a of [stamp(900, y), { do: 'undo' }, { do: 'redo' }] as Act[]) assert.equal(await w.ask(bo, a), '')
  // Eight pieces a second for ten seconds on that build, each taken off again.
  const last = [...w.h.sim.build.parts.values()].at(-1)!.links[0].pos,
    said: string[] = []
  let n = 0
  w.run(10, () => {
    if (n++ % 7) return
    const a: Act =
      n % 2
        ? {
            do: 'place',
            def: 'brick-2x4',
            color: 3,
            pos: [last.x, last.y + 0.42, last.z],
            quat: [0, 0, 0, 1],
            group: 0,
            clip: null,
          }
        : { do: 'undo' }
    void bo.net.ask(a).then(why => said.push(why))
  })
  await new Promise(done => setTimeout(done, 0))
  assert.ok(said.length > 80)
  assert.deepEqual([...new Set(said)], [''])
})

test('a guest who drops the line again and again does not keep the others from seeing anything move', async t => {
  const w = await world(2, 'island', 0),
    { build } = w.h.sim,
    real = build.describe.bind(build)
  // As if a world of the biggest size that guests can build in stood here.
  let sent = 0
  build.describe = parts => {
    const patch = real(parts)
    sent++
    return Object.assign(patch, { padding: 'x'.repeat(WORLDS.some) })
  }
  let still = 0,
    longest = 0,
    n = 0,
    from = w.host.sent
  w.run(30, () => {
    if (n++ % 30 === 0) w.cuts[0](false)
    still = w.host.sent === from ? still + 1 : 0
    longest = Math.max(longest, still / 60)
    from = w.host.sent
  })
  t.diagnostic(`${sent} worlds, and at most ${longest.toFixed(1)} s in which nothing was sent`)
  assert.ok(sent >= 2 && sent <= 5, `${sent} worlds`)
  assert.ok(longest < 5, `${longest} s`)
})

test('a world bigger than any island is not built, whether it comes at once or bit by bit, and the page says why', async () => {
  const dear = PARTS.reduce((a, b) => (b.shapes.length > a.shapes.length ? b : a)),
    of = (id: string, n: number, from = 1e6) => {
      const d = PARTS.find(p => p.id === id)!
      return {
        gone: [],
        edges: [] as unknown[],
        groups: [{ id: 5e5, t: [0, 0, 0], r: [0, 0, 0, 1], fixed: true }],
        parts: Array.from({ length: n }, (_, i) => ({
          id: from + i,
          def: id,
          color: 0,
          ground: 0,
          pos: [0, 60, 0],
          quat: [0, 0, 0, 1],
          groups: Array.from({ length: d.links }, () => 5e5),
        })),
      }
    },
    most = Math.floor(SHAPES / dear.shapes.length),
    joined = of('brick-1x1', 2)
  joined.edges = Array.from({ length: 5000 }, () => [1e6, 0, 1e6 + 1, 0, 1, 'stud'])
  for (const [what, k, patches] of [
    ['shapes at once', 'start', [of(dear.id, most + 1)]],
    ['pieces at once', 'start', [of('brick-1x1', WORLD + 1)]],
    ['joins at once', 'start', [joined]],
    ['pieces in one change', 'world', [of('brick-1x1', WORLD + 1)]],
    ['joins bit by bit', 'world', [joined, joined]],
    ['shapes bit by bit', 'world', [of(dear.id, 40), of(dear.id, most - 39, 2e6)]],
  ] as const) {
    const w = await world(1, 'island', 0),
      [bo] = w.players,
      net = bo.net as unknown as { hear(m: unknown): void; side: { over(how: string): void } },
      size = bo.sim.build.parts.size,
      ends: string[] = []
    net.side.over = how => ends.push(how)
    for (const patch of patches) net.hear({ k, t: 0, patch, seen: [], worms: [], at: [0, 5, 0], clips: true })
    assert.deepEqual(ends, ['huge'], what)
    assert.ok(bo.sim.build.parts.size <= size + 40, what)
  }
  const page = fresh(),
    { farewell } = await import('../src/ui/notice.ts')
  farewell('huge', true)
  assert.match(page.textContent, /too big/)
  assert.doesNotMatch(page.textContent, /connection|Rejoin/)
})
