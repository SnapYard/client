// What a page that is not our game could send down the line. A guest's nonsense must not trouble the host, nor a host's its guest:
// nothing throws, nothing waits for ever, nothing is kept without end, and whoever is honest still sees the same world.
//   FUZZ_SEED=7 node --test tests/wire-fuzz.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import RAPIER from '@dimforge/rapier3d-compat'
import { startLook } from '../src/core/look.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { knock } from '../src/net/guest.ts'
import { VERSION } from '../src/net/messages.ts'
import { pair, type Wire } from '../src/net/wire.ts'
import { dice, HUGE, nested, pick, sane, shown, spoil, untouched, type Dice } from './fuzz.ts'
import { drop, facts, seatOf, start, world } from './worlds.ts'

await RAPIER.init()
const SEED = Number(process.env.FUZZ_SEED ?? 1),
  ROUNDS = Number(process.env.FUZZ_ROUNDS ?? 1)
type World = Awaited<ReturnType<typeof world>>
type Player = World['players'][number]
const wireOf = (p: Player) => (p.net as unknown as { wire: Wire }).wire

/**
 * As text, with what only a stranger would write: 1e999 is read as Infinity, and lists go deeper inside each other than
 * JSON.stringify can follow. How deep it can depends on the Node and the machine, so it only gets to write down how many.
 */
const written = (v: unknown) =>
  (
    JSON.stringify(v, (_, x: unknown) =>
      x === Infinity ? '∞' : x === -Infinity ? '-∞' : nested(x) > 40 ? `${nested(x)}⟦⟧` : x,
    ) ?? 'undefined'
  )
    .replace(/"(-?)∞"/g, '$11e999')
    .replace(/"(\d+)⟦⟧"/g, (_, n: string) => '['.repeat(Number(n)) + ']'.repeat(Number(n)))
/** Something like one of these messages: changed in a place or two, or cut short, or no message at all. */
function garbled(r: Dice, sound: readonly unknown[]): string {
  let m = pick(r, sound)
  const way = r()
  if (way < 0.03)
    return pick(r, ['', '{', 'null', '5', '[]', '[[]]', '{}', '"x"', '\u0000', '{"k":"__proto__"}', '[1e999]'])
  for (let n = 1 + Math.floor(r() * 2); n > 0; n--) m = spoil(r, m)
  const text = written(m)
  return way < 0.08 ? text.slice(0, Math.floor(r() * text.length)) : text
}
/** Every kind of thing that was said, the last few of each. */
class Said {
  readonly kinds = new Map<string, unknown[]>()
  note(text: string) {
    const m = JSON.parse(text) as { k?: string },
      kind = m.k ?? 'now',
      list = this.kinds.get(kind) ?? []
    list.push(m)
    if (list.length > 6) list.splice(Math.floor(list.length / 2), 1)
    this.kinds.set(kind, list)
  }
  any(r: Dice) {
    return pick(r, [...this.kinds.values()])
  }
}
/** What went wrong, each thing once, with what was sent. */
class Wrongs {
  private readonly list = new Map<string, string>()
  watch(what: () => void, sent: () => string) {
    try {
      what()
    } catch (e) {
      const at = (e as Error).stack?.split('\n').slice(0, 6).join('\n') ?? String(e)
      const key = at.replace(/ after .*/, '').slice(0, 300)
      if (!this.list.has(key)) this.list.set(key, `${at}\n  sent: ${sent()}`)
    }
  }
  done() {
    assert.equal([...this.list.values()].join('\n\n'), '')
  }
}
/** Without the words that either side says to its own console, which nonsense brings on. What the host could not do is a fault. */
async function quietly(what: () => Promise<void>, wrongs: Wrongs) {
  const { warn } = console
  console.warn = (...said: unknown[]) =>
    wrongs.watch(
      () => {
        if (said[1] instanceof Error) throw said[1]
      },
      () => String(said[0]),
    )
  try {
    await what()
  } finally {
    console.warn = warn
  }
}

/** Each kind of game, with things going on in it that there is something to say about. */
const GAMES: Record<string, (w: World) => void> = {
  island(w) {
    const [bo] = w.players,
      s = seatOf(w.h.sim)
    w.h.sim.build.release(s.links[0])
    w.run(0.5)
    w.h.sim.character.sit(s)
    w.h.seat = s
    w.h.controls = { ...IDLE, throttle: 0.4, steer: 0.5 }
    const f = seatOf(bo.sim, true)
    void bo.net.ask({ do: 'release', at: [f.id, 0] })
    w.run(0.5)
    bo.sim.character.sit(f)
    bo.seat = f
    w.run(0.2)
    void bo.net.ask({ do: 'press', seat: f.id, n: 2 })
    w.h.sim.emotes.start(2, 'dance', 1, w.h.sim.time)
  },
  desert() {},
  'siege-isles'(w) {
    for (const id of [0, 1, 2]) w.h.sim.match!.ready(id)
    for (const p of [w.h.sim.match!.of(0)!]) p.ready = true
    w.h.sim.match!.left = 0.4
  },
  'beacon-keep'(w) {
    w.h.sim.battle!.start()
    w.h.sim.battle!.left = 0.5
  },
  'four-forts'(w) {
    w.h.sim.battle!.start()
    w.h.sim.battle!.left = 0.5
  },
  'rivet-works'(w) {
    const lab = w.h.sim.engineering!
    lab.ask(0, { do: 'workshop', job: 'delivery', action: 'join' })
    lab.freight.send({ do: 'dispatch', crane: 0, stop: lab.freight.arms[0].stop, bay: 2, version: 0 })
  },
  'blitz-bay'(w) {
    w.h.sim.football!.ask(0, { do: 'kickoff' })
  },
}
/** A world in full swing with Bo and Cy in it, and all that was said each way meanwhile. */
async function busy(island: string) {
  const w = await world(2, island, 1, island === 'island' ? start : undefined),
    [bo] = w.players,
    down = new Said(),
    up = new Said(),
    theirs = w.host.guests.get(bo.net.id)!,
    ours = wireOf(bo),
    [hear, listen] = [ours.hear, theirs.wire.hear]
  ours.hear = t => {
    down.note(t)
    hear(t)
  }
  theirs.wire.hear = t => {
    up.note(t)
    listen(t)
  }
  GAMES[island](w)
  w.run(1.5)
  if (!w.h.sim.battle && !w.h.sim.football && !w.h.sim.match && !w.h.sim.engineering)
    void bo.net.ask(drop(bo.sim, 'brick-2x4', -5, 5))
  bo.net.wear(startLook())
  w.run(0.5)
  // The line breaks for a moment, and the whole world is said again.
  w.cuts[0](true)
  w.cuts[0](false)
  w.run(1)
  ours.hear = hear
  theirs.wire.hear = listen
  return { w, down, up, bo, theirs, hear, listen }
}

for (const island of Object.keys(GAMES)) {
  test(`${island}: a guest’s nonsense does not trouble the host (seed ${SEED})`, async t => {
    const { w, up, theirs, listen } = await busy(island),
      r = dice(SEED * 31 + island.length),
      wrongs = new Wrongs(),
      { sim } = w.h,
      calm = { add: () => 0 }
    let late = 0
    // As if there were time between all of it: a flood is turned away, and connection.test.ts sees to that.
    Object.assign(theirs, { asks: calm, looks: calm })
    const sound = [
      ...up.kinds.values(),
      [
        { k: 'hi', version: VERSION, name: 'Bo', look: startLook() },
        { k: 'ready' },
        { k: 'act', n: 5, a: { do: 'undo' } },
        [1e7, 0, 0, 5000, 0, 0, 0, 0, 0],
        [1e7, 64 | 256 | 512, 0, 5000, 0, 0, 0, 0, 0, 3, 0, 400, 0, 1, 100, 100, 3, 0, 0, 0, 1000, 0],
        [1e7, 2048, 0, 5000, 0, 0, 0, 0, 0, 0, 0, 0, 1, 100, 100, -100, 1],
      ],
    ]
    await quietly(async () => {
      let now = (up.kinds.get('now')?.at(-1) as number[] | undefined)?.[0] ?? 0
      for (let i = 0; i < 1500 * ROUNDS; i++) {
        const list = pick(r, sound).map(m => (Array.isArray(m) ? [(now += 300), ...(m as unknown[]).slice(1)] : m)),
          text = garbled(r, list),
          sent = () => shown(text.slice(0, 700))
        wrongs.watch(() => listen(text), sent)
        wrongs.watch(() => untouched(sent), sent)
        if (i % 5) continue
        wrongs.watch(() => {
          w.run(1 / 60)
          sane(sim, sent)
        }, sent)
      }
      for (const huge of HUGE)
        for (const m of [
          huge(),
          { k: huge() },
          { k: 'act', n: huge(), a: huge() },
          { k: 'look', look: huge() },
          { k: 'hands', v: huge() },
        ]) {
          const text = written(m),
            began = performance.now()
          wrongs.watch(
            () => listen(text),
            () => shown(m),
          )
          assert.ok(performance.now() - began < 900, `${(performance.now() - began).toFixed(0)} ms for ${shown(m)}`)
        }
      // Watched too, or a world that broke before would hide what broke it.
      wrongs.watch(
        () => w.run(2),
        () => 'nothing more',
      )
    }, wrongs)
    wrongs.done()
    assert.equal(w.host.guests.size, 2, 'both are still here')
    // A copy is a moment behind: what was shot down just now is still there. What it has not caught up with in a second, it never will.
    for (let i = 0; i < 60 && !isDeepStrictEqual(facts(w.players[1].sim), facts(sim)); i++) {
      w.run(1 / 60)
      late++
    }
    if (late) t.diagnostic(`the copy was ${late} frames behind`)
    assert.deepEqual(facts(w.players[1].sim), facts(sim), 'and the honest one sees what there is')
    t.diagnostic(`${sound.length} kinds`)
  })

  test(`${island}: a host’s nonsense does not trouble a guest (seed ${SEED})`, async t => {
    const { down, bo, hear } = await busy(island),
      r = dice(SEED * 57 + island.length),
      wrongs = new Wrongs(),
      net = bo.net as unknown as {
        open: boolean
        battle: { tales: unknown[]; queue: unknown[] } | null
      }
    let now = (down.kinds.get('now')?.at(-1) as number[] | undefined)?.[0] ?? 0
    const again = down.kinds.get('start')!.at(-1) as { t: number }
    await quietly(async () => {
      for (let i = 0; i < 1500 * ROUNDS; i++) {
        now += 300
        // A change or a world that it cannot read makes a guest leave. It is called back at once, or the rest would fall on deaf ears.
        net.open = true
        // The world as it is, now and then: nonsense may have taken away all that the rest is about.
        if (i % 60 === 0)
          wrongs.watch(
            () => hear(written({ ...again, t: now / 1e4 })),
            () => 'the whole world again',
          )
        const list = down
            .any(r)
            .map(m =>
              Array.isArray(m)
                ? [now, ...(m as unknown[]).slice(1)]
                : 't' in (m as object)
                  ? { ...(m as object), t: now / 1e4 }
                  : m,
            ),
          text = garbled(r, list),
          sent = () => shown(text.slice(0, 700))
        wrongs.watch(() => hear(text), sent)
        wrongs.watch(() => untouched(sent), sent)
        wrongs.watch(() => {
          bo.sim.advance(1 / 60)
          bo.net.tick(1 / 60)
          sane(bo.sim, sent)
        }, sent)
      }
      for (const huge of HUGE)
        for (const k of down.kinds.keys()) {
          const text = written(
              k === 'now' ? [now, huge(), huge(), huge(), huge(), huge()] : spoil(r, down.kinds.get(k)![0], [huge]),
            ),
            began = performance.now()
          net.open = true
          wrongs.watch(
            () => hear(text),
            () => `${k} with ${shown(huge())}`,
          )
          assert.ok(
            performance.now() - began < 900,
            `${(performance.now() - began).toFixed(0)} ms for ${k} with ${shown(huge())}`,
          )
        }
    }, wrongs)
    wrongs.done()
    t.diagnostic(`${[...down.kinds.keys()].join()}`)
  })
}

test('a piece that two take away at once is gone for everybody', async () => {
  const w = await world(2),
    [bo, cy] = w.players
  await w.ask(bo, drop(bo.sim, 'brick-2x4', 3, 3))
  w.run(0.5)
  const [id] = [...w.h.sim.build.parts.keys()]
  assert.ok(cy.sim.build.parts.has(id))
  const both = [bo, cy].map(p => p.net.ask({ do: 'remove', id }))
  w.run(1)
  await Promise.all(both)
  assert.equal(w.h.sim.build.parts.size, 0)
  for (const p of w.players) assert.equal(p.sim.build.parts.size, 0, 'nobody keeps what is not there')
})

test('a gun that somebody aims beyond all numbers does not hide the score from the others', async () => {
  const w = await world(2, 'siege-isles'),
    [bo, cy] = w.players,
    m = w.h.sim.match!
  for (const id of [0, 1, 2]) m.ready(id)
  for (let i = 0; i < 20 && m.phase !== 'play'; i++) {
    m.left = Math.min(m.left, 0.1)
    w.run(0.5)
    for (const id of [0, 1, 2]) m.ready(id)
  }
  assert.equal(m.phase, 'play')
  w.run(6)
  wireOf(bo).send('{"k":"act","n":1,"a":{"do":"fire","yaw":1e300,"pitch":0.5,"power":1}}')
  w.run(0.5)
  m.of(1)!.points = 77
  w.run(1)
  assert.equal(cy.sim.match!.places[m.of(1)!.n].points, 77)
})

test('what is to happen at the end of time is not kept until then', async () => {
  const w = await world(1, 'beacon-keep'),
    { hear } = wireOf(w.players[0]),
    net = w.players[0].net as unknown as { changes: { queue: unknown[] }; battle: { tales: unknown[] } }
  for (let i = 0; i < 9000; i++) {
    hear(written({ k: 'world', t: 1e12 + i, patch: null, seen: [{ type: 'impact' }] }))
    hear(written({ k: 'tales', t: 1e12 + i, list: [{ type: 'boom' }] }))
  }
  assert.ok(net.changes.queue.length < 5000, `${net.changes.queue.length} changes wait`)
  assert.ok(net.battle.tales.length < 5000, `${net.battle.tales.length} tales wait`)
})

test('nothing is put at the end of the world, or turned by nothing at all', async () => {
  const { bo, hear, down } = await busy('island'),
    [first] = (down.kinds.get('now')!.at(-1) as number[][])[1],
    t = (down.kinds.get('now')!.at(-1) as number[])[0]
  let n = 0
  for (const lying of [
    [1e300, 0, 0, 0, 0, 0, 1e4],
    [0, 5000, 0, 1e300, 0, 0, 0],
    [0, 5000, 0, 0, 0, 0, 0],
  ])
    for (let i = 0; i < 12; i++) {
      hear(written([t + 300 * ++n, [first, ...lying]]))
      bo.sim.advance(1 / 60)
      bo.net.tick(1 / 60)
      sane(bo.sim, () => shown(lying))
    }
})

test(`a stranger who answers the door of a world cannot trouble whoever knocks (seed ${SEED})`, async () => {
  const w = await world(0),
    r = dice(SEED * 91),
    wrongs = new Wrongs(),
    welcome = { k: 'welcome', works: 2, id: 1, name: 'Bo', island: w.h.sim.terrain.island }
  await quietly(async () => {
    for (let i = 0; i < 600 * ROUNDS; i++) {
      const line = pair(0),
        met = knock(line.b, 'Bo', startLook(), 1),
        text = garbled(r, [welcome, welcome, { k: 'no', why: 'Full' }])
      wrongs.watch(
        () => line.b.hear(text),
        () => shown(text.slice(0, 700)),
      )
      await met.then(
        m => assert.ok(Number.isInteger(m.id) && typeof m.name === 'string'),
        (e: unknown) => assert.ok(e instanceof Error),
      )
    }
  }, wrongs)
  wrongs.done()
})
