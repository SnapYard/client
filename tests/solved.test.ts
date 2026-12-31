// Around a puzzle: what is said about one that is solved, what hangs on its wall, and the room behind its door.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import type { SaveData } from '../src/core/build.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { checkDestination, DESTINATIONS, type Destination } from '../src/core/destination.ts'
import { Resident } from '../src/core/people.ts'
import { stock } from '../src/core/pit.ts'
import { putUp, wallOf, type PairsSpec } from '../src/core/puzzles.ts'
import { BURST, middleOf } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { holds, OPENING } from '../src/core/terrain/doors.ts'
import { run } from './help.ts'
import { world } from './worlds.ts'

await RAPIER.init()
const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!,
  KEY = 'sunstone-temple/sun-wall',
  [X, Z] = temple.at,
  KEPT = 'That belongs to the puzzle',
  me = { id: 0, pos: new Vector3(), seat: null, here: true }
const sahra = (sim: Sim, known: (key: string) => boolean = () => false) =>
  new Resident(sim.terrain.offshore[0], temple.people![0], known, k => sim.puzzles.of(k)).quest!

test('a world that is loaded solved knows it before its first step, and nothing has just happened in it', () => {
  const first = new Sim(RAPIER, new Terrain('desert'))
  first.terrain.solve([KEY])
  assert.deepEqual([...first.terrain.fresh], [KEY], 'solved while it was going')
  first.terrain.solve([KEY])
  const save = JSON.parse(JSON.stringify(first.build.save())) as SaveData,
    sim = new Sim(RAPIER, new Terrain('desert')),
    quest = sahra(sim, k => k.endsWith('taken'))
  // The save comes after the people are there, as in the game.
  assert.equal(quest.state, 'helping')
  sim.build.load(save)
  assert.deepEqual([quest.state, sim.puzzles.of(KEY)!.solved, sim.terrain.fresh.size], ['ready', true, 0])
  run(sim, 0.2)
  assert.deepEqual([quest.state, sim.terrain.fresh.size], ['ready', 0])
  // Said once, and again only after starting over.
  first.terrain.fresh.delete(KEY)
  first.terrain.solve([KEY])
  assert.equal(first.terrain.fresh.size, 0)
  first.build.clear()
  first.terrain.solve([KEY])
  assert.equal(first.terrain.fresh.size, 1)
  first.build.clear()
  assert.equal(first.terrain.fresh.size, 0)
})

test('Sahra thanks somebody who comes when the wall is whole already, and asks nothing', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    quest = sahra(sim)
  assert.deepEqual([quest.state, quest.says], ['offer', 'offer'])
  sim.terrain.solve([KEY])
  assert.deepEqual([quest.state, quest.says, quest.cheer], ['offer', 'ready', 'The sun has risen!'])
  assert.ok(!quest.collect() && quest.accept())
  assert.deepEqual([quest.says, quest.cheer], ['ready', 'The sun has risen! · Return to Priestess Sahra'])
  assert.ok(quest.collect())
  assert.deepEqual([quest.says, quest.cheer], ['done', 'The sun has risen!'])
  // Rings are asked for as ever.
  const sea = DESTINATIONS.find(d => d.people?.some(p => p.quest?.rings))!,
    t = new Terrain('island'),
    finn = new Resident(
      t.offshore.find(o => o.spec.id === sea.id)!,
      sea.people!.find(p => p.quest?.rings)!,
    ).quest!
  assert.deepEqual([finn.state, finn.says], ['offer', 'offer'])
  finn.accept()
  assert.equal(finn.says, 'helping')
})

/** The temple's wall on level ground at home, with one of these on a cell of it, and what stands there. */
function wall(id: string) {
  const sim = new Sim(RAPIER, new Terrain('island')),
    { build } = sim,
    spec = { ...(temple.puzzles![0] as PairsSpec), plates: Math.round(sim.terrain.heightAt(0, 0) / 0.14) + 3 }
  assert.ok(putUp(build, spec, 0, 0) || putUp(build, { ...spec, at: [4.9, 0] }, 0, 0))
  const [i, j] = middleOf(spec, 1),
    kept = [...build.parts.values()],
    face = [spec, { ...spec, at: [4.9, 0] as [number, number] }]
      .map(s => wallOf(s))
      .find(f => kept.some(p => p.links[0].pos.distanceTo(f.spot(4, 4)) < 1))!,
    on = kept.find(p => p.def.id.startsWith('sunwall-board') && p.links[0].pos.distanceTo(face.spot(i, j)) < 1.6)!
      .links[0],
    part = build.place(id, colorIndex('Red'), { pos: face.spot(i, j, 0.14), quat: face.quat.clone() }, on.group, on)
  assert.ok(part, id)
  sim.step()
  return { sim, build, kept, part: part!, face }
}
const poses = (sim: Sim) =>
  [...sim.build.parts.values()]
    .filter(p => p.kept)
    .map(p => [p.id, ...p.links.map(l => [l.group.fixed, ...l.pos.toArray(), ...sim.build.worldPose(l).pos.toArray()])])

test('nothing that turns on the wall lets the wall be lifted, serviced or saved', () => {
  const { sim, build, part, kept } = wall('turntable'),
    loose = part.links.find(l => !l.group.fixed)!
  assert.ok(loose, 'its other half turns')
  assert.ok([...build.mechanism(loose)].some(l => l.part.kept))
  const was = poses(sim)
  assert.equal(act(sim, me, { do: 'lift', at: [part.id, loose.index], color: 0 }).why, KEPT)
  assert.equal(build.lift(loose, 0), false)
  assert.equal(
    build.lift(loose, 0, { pos: new Vector3(20, 0, 20), quat: new Quaternion() }),
    false,
    'as a repair bench asks',
  )
  run(sim, 0.5)
  assert.deepEqual(poses(sim), was)
  assert.equal(build.parts.size, kept.length + 1)
})

test('a build that touches the wall is not saved with the wall in it', () => {
  const { sim, build, part } = wall('brick-2x2'),
    jack = build.place(
      'jack',
      0,
      { pos: new Vector3(14, sim.terrain.heightAt(14, 14), 14), quat: new Quaternion() },
      null,
      'ground',
    )!,
    top = build.place(
      'brick-2x2',
      0,
      { pos: jack.links[0].pos.clone().add(new Vector3(0, jack.def.h * 0.14, 0)), quat: new Quaternion() },
      null,
    )!
  assert.ok(jack && top)
  assert.equal(build.pack(top.links[0])!.parts.length, 2)
  // Joined to the wall, as by a beam between them.
  const e = { a: top.links[0], b: part.links[0], studs: 1, kind: 'clip' as const }
  top.edges.push(e)
  part.edges.push(e)
  assert.ok([...build.mechanism(top.links[0])].some(l => l.part.kept))
  assert.equal(build.pack(top.links[0]), null)
})

test('only the floor of the vault holds the door open', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    [door] = sim.terrain.doors,
    at = (x: number, z: number, y = 16.24) => holds(door, { x: X + x, y, z: Z + z })
  for (let x = -8.1 + 0.33; x <= 3.9 - 0.33; x += 0.5)
    for (let z = 24.5 + 0.33; z <= 34.5 - 0.33; z += 0.5) {
      assert.ok(at(x, z), `${x}, ${z}`)
      assert.ok(at(x, z, 17.8), 'in a jump')
    }
  assert.ok(at(-2.1, 23.3) && at(-2.1, 23.8), 'the doorway')
  for (const [x, z, y] of [
    [-9.7, 28, 16.1], // outside the west wall
    [-10.5, 25, 16.1],
    [-2.1, 36.4, 16.1], // behind the back wall
    [3, 37, 16.1],
    [-2.1, 22, 16.24], // in the hall
    [5, 22, 16.24],
    [-2.1, 29, 24], // on the roof
  ])
    assert.ok(!at(x, z, y), `${x}, ${z}, ${y}`)
  const { room: _, ...bare } = temple.doors![0],
    broken = (more: object) => checkDestination({ ...temple, doors: [{ ...bare, ...more }] } as Destination).join()
  assert.equal(broken({ room: [12, 11.2] }), '')
  assert.match(broken({ room: [12] }), /doors\[0\]\.room/)
  assert.match(broken({ room: [0, 9] }), /doors\[0\]\.room/)
  assert.equal(broken({}), '')
})

test('a guest who was cut off while the wall was solved and put up again finds the door as it stands', async () => {
  const w = await world(1, 'desert', 3, h => {
      h.sim.terrain.ensure(X - 2, Z + 24, 16)
      stock(h.sim)
    }),
    [bo] = w.players,
    open = () => [w.h, bo].map(p => p.sim.terrain.doors[0].open)
  assert.deepEqual(open(), [0, 0])
  w.cuts[0](true)
  w.h.sim.terrain.solve([KEY])
  w.h.sim.character.teleport(new Vector3(X - 2.1, 16.3, Z + 28))
  w.run(BURST + OPENING + 0.5)
  w.h.sim.build.clear()
  stock(w.h.sim)
  w.run(1)
  assert.deepEqual(open(), [1, 0], 'the host is still inside')
  w.cuts[0](false)
  w.run(1)
  assert.deepEqual(open(), [1, 1])
  assert.equal(bo.sim.terrain.fresh.size, 0)
  // Solved while they are there, it is news to them as well.
  w.h.sim.terrain.solve([KEY])
  w.run(1)
  assert.deepEqual([...bo.sim.terrain.fresh], [KEY])
})
