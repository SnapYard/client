// Building for a siege: plots, money, the forts of the bots, and a fort that comes back for the next round.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act } from '../src/core/act.ts'
import { def } from '../src/core/catalog.ts'
import { fort } from '../src/core/forts.ts'
import { price } from '../src/core/price.ts'
import { FROG } from '../src/core/siege.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import { phase, start } from './sieges.ts'

const land = new Terrain('siege-isles')
test('every plot is level, studded and big enough, with sea between', () => {
  const { match } = land.island
  for (const [x, z] of match!.plots)
    for (let a = -match!.half; a < match!.half; a++)
      for (let b = -match!.half; b < match!.half; b++)
        assert.ok(
          land.hasStud(x + (a + 0.5) * 0.35, land.heightAt(x, z), z + (b + 0.5) * 0.35),
          `${x},${z} at ${a},${b}`,
        )
  assert.ok(land.heightAt(0, 0) < -3)
})
test('the match waits for you, gives everyone the same money, and takes no more than that', () => {
  const { sim, m, me, put } = start()
  assert.equal(m.phase, 'lobby')
  assert.match(put('brick-2x4', 6, 0, 6).why, /everyone is ready/)
  m.ready(0)
  assert.equal(m.phase, 'build')
  assert.equal([...sim.build.parts.values()].filter(p => p.def.id === FROG).length, 4)
  assert.equal(m.spent(me), 0)
  assert.equal(put('brick-2x4', 6, 0, 6).why, '')
  assert.equal(m.spent(me), price(def('brick-2x4')))
  assert.match(put('brick-2x4', 13, 0, 0).why, /outside your plot/)
  assert.match(put('brick-2x4', 0, 0, 0, m.places[1].at).why, /outside your plot/)
  assert.match(put('thruster', 6, 0, -6).why, /for sale/)
  assert.match(put('brick-2x4', 6, 59, 6).why, /high/)
  const mine = [...sim.build.parts.values()].find(p => p.by === 0 && !p.def.game)!
  assert.equal(act(sim, { id: 0, pos: me.at, seat: null }, { do: 'remove', id: mine.id }).why, '')
  assert.equal(m.spent(me), 0, 'the money comes back')
  let n = 0
  for (let y = 0; y < 60 && m.spent(me) < 480; y += 3)
    for (let x = -10; x <= 10; x += 4) for (let z = -11; z < -2; z += 2) if (!put('brick-2x4', x, y, z).why) n++
  assert.equal(n, 60)
  assert.match(put('brick-2x4', 6, 0, 6).why, /costs 8 and you have 0/)
})
test('bots build whole forts on their own plots, within their money', () => {
  for (let n = 0; n < 10; n++) {
    const f = fort(n, 480, 0)
    assert.ok(f.reduce((c, p) => c + price(def(p[0])), 0) <= 480)
  }
  for (let round = 0; round < 5; round++) {
    const { sim, m } = start()
    m.round = round
    m.ready(0)
    run(sim, 40)
    for (const p of m.places.slice(1)) {
      const want = p.plan!.list.length,
        got = [...sim.build.parts.values()].filter(x => x.by === p.id && !x.def.game).length
      assert.equal(got, want, `round ${round}, place ${p.n}: ${got} of ${want}`)
      assert.ok(p.ready)
    }
    m.ready(0)
    run(sim, 1.5)
    assert.equal(
      [...sim.build.parts.values()].filter(p => p.loose !== undefined).length,
      0,
      'they stand up by themselves',
    )
  }
})
test('a fort comes back whole for the next round, with what is glued and what rests on it', () => {
  const { sim, m, me, put } = start(),
    edge: [number, number, number, number] = [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    glue = (y: number, clip: 'ground' | [number, number]) =>
      act(
        sim,
        { id: 0, pos: me.at, seat: null, here: true },
        {
          do: 'place',
          def: 'plate-8x8',
          color: 3,
          pos: [me.at.x - 7 * 0.35, me.at.y + y * 0.35, me.at.z - 7 * 0.35],
          quat: edge,
          group: 0,
          clip,
        },
      ).parts![0],
    look = () => {
      const all = [...sim.build.parts.values()].filter(p => p.by === 0 && p.loose === undefined)
      return all
        .map(p => {
          const { x, y, z } = sim.build.worldPose(p.links[0]).pos,
            held = p.edges.map(e => e.kind + e.studs).sort()
          return `${p.def.id} ${p.color} ${[x, y, z].map(v => v.toFixed(3))} ${p.ground} ${held} ${p.links[0].group.fixed}`
        })
        .sort()
    }
  m.ready(0)
  const low = glue(4, 'ground')
  glue(12, [low.id, 0])
  assert.equal(put(FROG, 6, 0, 6).why, '')
  assert.equal(put('plate-6x12', 2, 0, 0).why, '')
  assert.equal(put('brick-2x4', 2, 1, 0).why, '')
  const was = look()
  assert.equal(was.length, 5)
  for (let round = 0; round < 2; round++) {
    m.ready(0)
    for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
    assert.equal(m.phase, 'play')
    assert.deepEqual(look(), was, 'nothing falls when the round starts')
    m.end()
    m.ready(0)
    assert.deepEqual(look(), was, `round ${round}`)
  }
})
test('undo and redo stop at a frog that was put somewhere new: they never bring back the old one, nor a brick inside it', () => {
  const { sim, m, siege, me, who, put } = start(),
    frogs = () => [...sim.build.parts.values()].filter(p => p.def.id === FROG && p.by === 0),
    bricks = () => [...sim.build.parts.values()].filter(p => p.def.id === 'brick-2x4' && p.by === 0).length,
    again = (what: 'undo' | 'redo') => act(sim, who, { do: what }).why
  m.ready(0)
  const plate = put('plate-8x8', 6, 0, 6).parts![0]
  assert.equal(put(FROG, 6, 1, 6).why, '')
  assert.equal(act(sim, who, { do: 'remove', id: plate.id }).why, '')
  assert.equal(put(FROG, -6, 0, 6).why, '')
  again('undo')
  assert.deepEqual(frogs(), [siege.frogs[me.n]], 'only the one that counts')

  for (let i = 0; i < 3; i++) assert.equal(put('brick-2x4', 6, i * 3, -6).why, '')
  for (let i = 0; i < 3; i++) assert.equal(again('undo'), '')
  assert.equal(put(FROG, 6, 0, -6).why, '')
  for (let i = 0; i < 3; i++) again('redo')
  assert.equal(bricks(), 0, 'nothing comes back where the frog stands')

  assert.equal(put('brick-2x4', -6, 0, -6).why, '')
  assert.equal(again('undo'), '', 'what is built after that can be taken back')
  assert.equal(bricks(), 0)
  assert.equal(again('redo'), '')
  assert.equal(bricks(), 1)
})
