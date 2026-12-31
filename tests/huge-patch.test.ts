// The biggest changes a host can send. The relay takes no message above four million characters, and `isPatch` no more than 40,000
// builds: a visitor's page must have done all of it in a moment, or leave.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Patch } from '../src/core/build.ts'
import { tooBig } from '../src/net/ceiling.ts'
import { isPatch } from '../src/net/messages.ts'
import { Seat, start, world } from './worlds.ts'

const r = [0, 0, 0, 1],
  /** Loose builds of one piece each, behind some that hold nothing. */
  change = (loose: number, empty: number) =>
    JSON.stringify({
      gone: [],
      edges: [],
      groups: [
        ...Array.from({ length: empty }, (_, i) => ({ id: 5e6 + i, t: [0, 0, 0], r, fixed: true })),
        ...Array.from({ length: loose }, (_, i) => ({
          id: 1e6 + i,
          t: [(i % 200) * 2, 60, Math.floor(i / 200) * 2],
          r,
          fixed: false,
        })),
      ],
      parts: Array.from({ length: loose }, (_, i) => ({
        id: 1e6 + i,
        def: 'brick-1x1',
        color: 1,
        ground: 0,
        pos: [0, 0, 0],
        quat: r,
        groups: [1e6 + i],
      })),
    })

test('as many loose builds as one message holds are there in a moment', () => {
  const { sim } = new Seat('island'),
    text = change(24_000, 0)
  assert.ok(text.length > 3.8e6 && text.length < 4.1e6, `${text.length} characters`)
  const patch = JSON.parse(text) as Patch
  assert.ok(isPatch(patch) && !tooBig(patch, sim.build), 'it is let in')
  for (const what of ['first', 'again']) {
    const from = performance.now()
    sim.build.patch(patch)
    const took = performance.now() - from
    console.log(`# ${what}: ${took.toFixed(0)} ms`)
    assert.ok(took < 1500, `${what}: ${took.toFixed(0)} ms`)
  }
  assert.equal(sim.build.parts.size, 24_000)
})

test('a visitor leaves a host that tells of builds with nothing in them, and builds none of it', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    size = bo.sim.build.parts.size,
    patch = JSON.parse(change(18_000, 20_000)) as Patch
  assert.ok(isPatch(patch))
  ;(bo.net as unknown as { hear(m: unknown): void }).hear({ k: 'world', t: 0, patch, seen: [] })
  w.run(0.5)
  assert.ok(bo.news.includes('over'), 'it left')
  assert.equal(bo.sim.build.parts.size, size)
  // What an honest host tells of its whole world names no such build.
  assert.ok(!tooBig(w.h.sim.build.describe(w.h.sim.build.parts.values())))
})
