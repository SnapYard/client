// Forts that are kept from one siege to another: kept on any of the four plots, brought back on any other, under the same rules as
// building by hand, by the owner of the match and by a guest.
import { clear, kept, storage } from './browser-store.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import type { Told } from '../src/core/build.ts'
import { askFor, fortFacts, isKeptFort, packFort, PLACES, type KeptFort } from '../src/core/kept-fort.ts'
import type { KitBuild, KitPart } from '../src/core/kit.ts'
import type { Match, Place } from '../src/core/match.ts'
import { FROG } from '../src/core/siege.ts'
import type { Sim } from '../src/core/sim.ts'
import { heard } from '../src/game/earshot.ts'
import { readForts, readKits, stored, writeFort, writeKits } from '../src/game/store.ts'
import { run } from './help.ts'
import { phase, start } from './sieges.ts'
import { world } from './worlds.ts'

const EDGE: [number, number, number, number] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]
type Ask = Extract<Act, { do: 'stamp' }>

/** A match with a player on every plot, in which building has begun. */
function four() {
  const s = start()
  for (const n of [1, 2, 3]) s.m.join(n, `Player ${n}`)
  for (const p of s.m.places) s.m.ready(p.id)
  assert.equal(phase(s.sim), 'build')
  return s
}
const whoIs = (p: Place, here = false) => ({ id: p.id, pos: p.at, seat: null, here })
/** Places a piece by hand, so many studs from the middle of a plot and plates up. */
function put(sim: Sim, p: Place, id: string, x: number, y: number, z: number, more: Partial<Act> = {}) {
  const done = act(sim, whoIs(p, 'clip' in more), {
    do: 'place',
    def: id,
    color: 3,
    pos: [p.at.x + x * 0.35, p.at.y + y * 0.14, p.at.z + z * 0.35],
    quat: [0, 0, 0, 1],
    group: 0,
    clip: null,
    ...more,
  } as Act)
  assert.equal(done.why, '', `${id} at ${x}, ${y}, ${z}`)
  return done.parts![0]
}
/** Something with no two sides alike: a wall, a roof on it, a slab on its edge that is only glued, and the frog aside on a plate. */
function build(sim: Sim, p: Place) {
  put(sim, p, 'plate-6x12', 2, 0, 5)
  put(sim, p, FROG, 2, 1, 5)
  put(sim, p, 'brick-2x4', 4, 0, -5)
  put(sim, p, 'brick-2x4', 4, 3, -5)
  put(sim, p, 'brick-2x2', -5, 0, 7)
  put(sim, p, 'plate-6x12', 6, 6, -4)
  const slab = put(sim, p, 'plate-8x8', -7, 4 / 0.4, -7, { quat: EDGE, clip: 'ground' })
  put(sim, p, 'plate-8x8', -7, 12 / 0.4, -7, { quat: EDGE, clip: [slab.id, 0] })
}
function fortOf(m: Match, p: Place): KitBuild {
  const packed = packFort(m, p)
  assert.ok('fort' in packed, 'why' in packed ? packed.why : '')
  return packed.fort
}
/** A fort in words, whatever order its pieces are in and whichever way around a turn is written. */
function look({ parts, edges }: KitBuild) {
  const name = (p: KitPart) => {
    const sign = Math.sign(p.quat.find(v => Math.abs(v) > 1e-3)!)
    return `${p.def} ${p.color} ${[...p.pos, ...p.quat.map(v => v * sign)].map(v => (Math.round(v * 1e3) || 0) / 1e3)}`
  }
  return {
    parts: parts.map(p => `${name(p)} ground ${p.ground ?? 0}`).sort(),
    edges: edges
      .map(([a, , b, , n, kind]) => [name(parts[a]), name(parts[b])].sort().join(' + ') + ` ${kind} ${n}`)
      .sort(),
  }
}
const standing = (sim: Sim, p: Place) => [...sim.build.parts.values()].filter(x => x.by === p.id)
const bring = (sim: Sim, p: Place, fort: KitBuild, more: Partial<Ask> = {}, here = false) =>
  act(sim, whoIs(p, here), { ...askFor(fort, p), ...more }).why
/** One piece of a fort by itself, beside a frog. */
const piece = (id: string, x: number, y: number, z: number, more: Partial<KitPart> = {}): KitPart => ({
  def: id,
  color: 0,
  pos: [x * 0.35, y * 0.14, z * 0.35],
  quat: [0, 0, 0, 1],
  ...more,
})
const frog = piece(FROG, 0, 0, 0),
  made = (...parts: KitPart[]): KitBuild => ({ parts: [frog, ...parts], edges: [] })

test('a fort kept on any plot comes back on any other, turned to face the middle, with all that holds it', () => {
  const first = four()
  for (const p of first.m.places) build(first.sim, p)
  for (const from of first.m.places) {
    const fort = fortOf(first.m, from),
      right = new Vector3(...fort.parts.find(x => x.def === 'brick-2x2')!.pos),
      { sim, m, siege } = four()
    assert.ok(fort.edges.some(e => e[5] === 'clip') && fort.parts.length === 8)
    for (const to of m.places) {
      assert.equal(bring(sim, to, JSON.parse(JSON.stringify(fort))), '')
      assert.deepEqual(look(fortOf(m, to)), look(fort), `from ${from.n} to ${to.n}`)
      assert.equal(
        siege.frogs[to.n],
        standing(sim, to).find(x => x.def.id === FROG),
      )
      // As the plot faces the middle, so does the fort: what was built to the right of the frog is still there.
      const wall = standing(sim, to)
        .find(x => x.def.id === 'brick-2x2')!
        .links[0].pos.clone()
        .sub(to.at)
      wall.applyAxisAngle(new Vector3(0, 1, 0), -to.facing)
      assert.ok(wall.distanceTo(right) < 1e-3)
    }
    for (const p of m.places) m.ready(p.id)
    run(sim, 1.5)
    assert.equal(phase(sim), 'play')
    assert.ok(
      [...sim.build.parts.values()].every(x => x.loose === undefined),
      'nothing falls when the round starts',
    )
  }
})
test('every fort that the bots know comes back on the next plot', () => {
  const { sim, m } = start()
  m.ready(0)
  run(sim, 40)
  const all = m.places.slice(1).map(p => fortOf(m, p))
  const next = four()
  all.forEach((fort, i) => {
    const to = next.m.places[(i + 2) % 4]
    assert.equal(bring(next.sim, to, fort), '')
    assert.deepEqual(look(fortOf(next.m, to)), look(fort))
  })
})

test('it takes the place of what stood there, is there for the next round, and is told of once', () => {
  const { sim, m, me, siege } = four(),
    told: Told[] = []
  build(sim, me)
  const fort = fortOf(m, me)
  put(sim, me, 'brick-2x4', 4, 7, -5)
  put(sim, m.places[1], 'brick-2x4', 4, 0, -5)
  const old = standing(sim, me).map(x => x.id),
    theirs = standing(sim, m.places[1]).map(x => x.id)
  sim.build.listeners.push(e => told.push(e))
  assert.equal(bring(sim, me, fort, {}, true), '')
  assert.deepEqual(
    told.map(e => [e.type, e.by]),
    [['stamp', me.id]],
    'one thing to hear, not one for each piece',
  )
  assert.ok(heard(told[0], me.id, me.at, true) && !heard(told[0], 1, me.at, true), 'and the others hear nothing')
  assert.ok(old.every(id => !sim.build.parts.has(id)))
  assert.deepEqual(
    standing(sim, m.places[1]).map(x => x.id),
    theirs,
  )
  assert.deepEqual(look(fortOf(m, me)), look(fort))
  assert.equal([...sim.build.parts.values()].filter(x => x.def.id === FROG).length, 4)
  assert.equal(m.spent(me), fortFacts(fort).coins)
  // What was there before does not come back into the new one, but what is built on it can be undone.
  assert.equal(act(sim, whoIs(me), { do: 'undo' }).why, 'Nothing to undo')
  put(sim, me, 'brick-2x2', 9, 0, 9)
  assert.equal(act(sim, whoIs(me), { do: 'undo' }).why, '')
  assert.deepEqual(look(fortOf(m, me)), look(fort))
  for (const p of m.places) m.ready(p.id)
  m.end()
  for (const p of m.places) m.ready(p.id)
  assert.deepEqual(look(fortOf(m, me)), look(fort), 'the next match begins with it')
  assert.ok(siege.frogs[0] && sim.build.parts.has(siege.frogs[0].id))
})

test('only a fort that could be built by hand may stand, and one that may not changes nothing', () => {
  const { sim, m, me } = four()
  build(sim, me)
  const was = standing(sim, me).map(x => x.id),
    whole = fortOf(m, me),
    refused = (fort: unknown, why: RegExp, more: Partial<Ask> = {}) => {
      for (const here of [true, false]) assert.match(bring(sim, me, fort as KitBuild, more, here), why)
      assert.deepEqual(
        standing(sim, me).map(x => x.id),
        was,
      )
    },
    rich = Array.from({ length: 61 }, (_, n) =>
      piece('brick-2x4', -10 + 4 * (n % 6), 3 * Math.floor(n / 36), -10 + 2 * (Math.floor(n / 6) % 6)),
    )
  refused(made(...rich), /costs 488 and you have 480/)
  refused(made(piece('brick-2x4', 12, 0, 0)), /outside your plot/)
  refused(whole, /outside your plot/, { at: m.places[1].at.toArray() })
  refused(made(...Array.from({ length: 21 }, (_, n) => piece('brick-2x2', 5, n * 3, 5))), /as high as you may build/)
  refused(made(piece('thruster', 5, 0, 5)), /isn’t for sale/)
  refused(made(piece('brick-2x2', 5, 6, 5)), /nothing to hold on to/)
  refused(made(piece('brick-2x2', 5, 0, 5), piece('brick-2x2', 6, 0, 5)), /run through each other/)
  refused(made(piece('brick-2x2', 0, 0, 0)), /run through each other/)
  refused(made(piece('brick-2x2', 5, -2, 5)), /in the way/)
  // Joins that are not there hold nothing.
  refused({ ...made(piece('brick-2x2', 5, 6, 5)), edges: [[0, 0, 1, 0, 900, 'clip']] }, /nothing to hold on to/)
  const air = { ...made(piece('brick-2x2', 5, 6, 5, { ground: 4 })), edges: [[0, 0, 1, 0, 900, 'stud']] }
  assert.match(
    act(sim, whoIs(me), { ...askFor(air as KitBuild, me), kit: air as KitBuild }).why,
    /nothing to hold on to/,
  )
  for (const bad of [
    null,
    {},
    { parts: [], edges: [] },
    { parts: [piece('brick-2x2', 5, 0, 5)], edges: [] },
    made(frog),
  ])
    assert.match(act(sim, whoIs(me), { ...askFor(whole, me), kit: bad as KitBuild }).why, /can’t be used here/)
  assert.ok(act(sim, whoIs(me), { ...askFor(whole, me), turns: 0.5 }).why)
  assert.ok(act(sim, whoIs(me), { ...askFor(whole, me), at: [NaN, 0, 0] }).why)
  assert.ok(act(sim, { ...whoIs(me), id: 9 }, askFor(whole, me)).why, 'nor may somebody who only watches')
  assert.deepEqual(
    standing(sim, me).map(x => x.id),
    was,
  )
  assert.equal(bring(sim, me, whole), '')
})

test('the studs between pieces are counted where they are, whatever a fort says of itself', () => {
  const { sim, m, me } = four(),
    fort = made(piece('brick-2x4', 5, 0, 5), piece('brick-2x4', 5, 3, 5))
  fort.edges = [[1, 0, 2, 0, 1000, 'stud']]
  assert.equal(act(sim, whoIs(me), { ...askFor(fort, me), kit: fort }).why, '')
  assert.deepEqual(
    fortOf(m, me).edges.map(e => [e[4], e[5]]),
    [[8, 'stud']],
  )
})

test('it is only for the time of building, and not for whoever is ready', () => {
  const { sim, m, me } = four()
  build(sim, me)
  const fort = fortOf(m, me)
  m.ready(0)
  assert.equal(bring(sim, me, fort), 'You said you were ready')
  for (const p of m.places) m.ready(p.id)
  assert.equal(phase(sim), 'play')
  assert.equal(bring(sim, me, fort), 'Building time is over')
  m.end()
  assert.equal(bring(sim, me, fort), 'Building starts when everyone is ready')
})

test('a bare plot is not kept, nor one whose frog has fallen', () => {
  const { sim, m, me } = four()
  assert.deepEqual(packFort(m, me), { why: 'Build something first' })
  const plate = put(sim, me, 'plate-8x8', 6, 0, 6)
  put(sim, me, 'brick-2x2', -6, 0, -6)
  put(sim, me, FROG, 6, 1, 6)
  sim.build.remove(plate)
  assert.deepEqual(packFort(m, me), { why: 'Put your frog back first' })
})

test('a guest keeps a fort as well, and brings it back into the world of the host', async () => {
  const w = await world(2, 'siege-isles'),
    [bo, cy] = w.players,
    m = w.h.sim.match!,
    theirs = bo.sim.match!,
    ready = () => [0, bo.net.id, cy.net.id].forEach(id => m.ready(id))
  ready()
  const mine = m.of(bo.net.id)!
  bo.sim.character.teleport(mine.at.clone())
  w.run(0.5)
  build(w.h.sim, mine)
  w.run(0.5)
  const fort = fortOf(theirs, theirs.of(bo.net.id)!)
  assert.deepEqual(look(fort), look(fortOf(m, mine)), 'the guest’s copy tells all there is to keep')
  m.scrap(bo.net.id)
  w.run(0.5)
  bo.events.length = cy.events.length = 0
  assert.equal(await w.ask(bo, askFor(fort, theirs.of(bo.net.id)!)), '')
  for (const [who, sim] of [
    ['host', w.h.sim],
    ['guest', bo.sim],
    ['other guest', cy.sim],
  ] as const)
    assert.deepEqual(look(fortOf(sim.match!, sim.match!.of(bo.net.id)!)), look(fort), who)
  assert.deepEqual(
    bo.events.map(e => [e.type, e.by]),
    [['stamp', bo.net.id]],
  )
  const far = { ...askFor(fort, theirs.of(bo.net.id)!), at: m.places[0].at.toArray() }
  assert.match((await w.ask(bo, far))!, /outside your plot/)
})

test('each of the three places has a fort of its own, beside the saved builds', () => {
  clear()
  assert.deepEqual(readForts(), [null, null, null], 'an older save has none')
  const fort = (at: number): KeptFort => ({ ...made(piece('brick-2x2', 5, 0, 5)), at })
  assert.ok(writeFort(1, fort(1)) && writeFort(2, fort(2)))
  assert.deepEqual(readForts(), [null, fort(1), fort(2)])
  assert.ok(writeFort(1, fort(3)))
  assert.deepEqual(readForts(), [null, fort(3), fort(2)], 'the new one replaces the old one')
  assert.ok(readForts().slice(1).every(isKeptFort))
  assert.deepEqual([readKits(), [...kept.keys()]], [[], ['snapyard-forts']])
  writeKits([])
  assert.equal(readForts().length, PLACES)
})

test('what cannot be read stays where it is, and so does all of it when the browser is full', () => {
  clear()
  const newer = { parts: [piece('brick-of-tomorrow', 0, 0, 0)], edges: [], at: 1 },
    fort: KeptFort = { ...made(piece('brick-2x2', 5, 0, 5)), at: 2 }
  kept.set('snapyard-forts', JSON.stringify([newer, null, null, 'a fourth']))
  assert.ok(!isKeptFort(readForts()[0]))
  assert.ok(writeFort(2, fort))
  assert.deepEqual(JSON.parse(kept.get('snapyard-forts')!), [newer, null, fort, 'a fourth'])
  storage.room = 200
  assert.equal(writeFort(1, fort), false)
  assert.deepEqual(readForts(), [newer, null, fort])
  clear()
  kept.set('snapyard-forts', '[{"parts"')
  assert.deepEqual(readForts(), [null, null, null])
  assert.ok(writeFort(0, fort))
  assert.equal(kept.get('snapyard-forts-unread'), '[{"parts"', 'damaged text is put aside')
  assert.deepEqual(stored, {})
})
