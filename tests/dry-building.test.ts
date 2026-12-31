// That nothing can be built on the open sand.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { def } from '../src/core/catalog.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import { run } from './help.ts'
import { land, shelf, spot } from './sands.ts'

await RAPIER.init()

test('nothing can be built on the open sand, by any way of building', () => {
  const t = new Terrain('desert', [shelf]),
    sim = new Sim(RAPIER, t),
    { build } = sim,
    says = /open sand/,
    down = new Vector3(0, -1, 0),
    me = { id: 0, pos: new Vector3(), seat: null, here: true }
  for (let n = 0; n < 3000; n++) {
    const { x, z } = spot(),
      stud = (v: number) => (Math.floor(v / 0.35) + 0.5) * 0.35,
      y = t.heightAt(stud(x), stud(z))
    assert.ok(!t.hasStud(stud(x), y, stud(z)) && !t.hasStud(stud(x), Math.round(y / PLATE) * PLATE, stud(z)))
  }
  const point = (id: string, x: number, z: number) => {
    t.ensure(x, z, 12)
    sim.step()
    const from = new Vector3(x, t.heightAt(x, z) + 5, z),
      aim = sim.snapper.aim(from, down, 12)
    assert.ok(aim, 'there is ground there')
    return sim.snapper.solve(def(id), new Orientation(), aim, from, down, 12)
  }
  const { x, z } = { x: 330.05, z: -40.05 }
  for (const id of ['brick-2x4', 'plate-1x1', 'jack', 'stairs-4x2']) {
    const s = point(id, x, z)
    assert.ok(!s?.valid, id)
    assert.match(s!.reason, says)
  }
  // Asked for straight, by somebody's own computer.
  const y = t.heightAt(x, z)
  for (const clip of ['ground', null] as const)
    assert.match(
      act(sim, me, { do: 'place', def: 'jack', color: 0, pos: [x, y + 0.1, z], quat: [0, 0, 0, 1], group: 0, clip })
        .why,
      says,
    )
  assert.equal(build.place('jack', 0, { pos: new Vector3(x, y, z), quat: new Quaternion() }, null, 'ground'), null)
  assert.equal(build.parts.size, 0)

  // On the island and on the destination everything is as usual, up to the last stud.
  for (const [a, b] of [
    [10, 0],
    [land.x, land.z],
  ])
    assert.ok(point('brick-2x4', a, b)?.valid)
  const put = (def: string, px: number, py: number, pz: number) =>
    build.place(def, 0, { pos: new Vector3(px, py, pz), quat: new Quaternion() }, null, 'ground')
  const h = t.heightAt(10, 0),
    jack = put('jack', 9.8, h, 0)!,
    deck = put('plate-4x6', 9.8, h + jack.def.h * PLATE, 0)!
  assert.ok(jack && deck)

  // A whole saved build.
  const kit = { id: 'k', name: 'k', at: 0, ...build.pack(deck.links[0])! }
  assert.match(act(sim, me, { do: 'stamp', kit, at: [x, y + 1, z], turns: 0 }).why, says)
  assert.equal(act(sim, me, { do: 'stamp', kit, at: [-9.8, h, 0], turns: 0 }).why, '')

  // A machine that is loose out there can be worked on, but not put back on a jack.
  build.release(deck.links[0])
  t.ensure(x, z, 20)
  const { group } = build.parts.get(deck.id)!.links[0]
  group.body.setTranslation({ x: x - 9.8, y: y + 1 - h, z }, true)
  run(sim, 2)
  const loose = build.parts.get(deck.id)!
  assert.ok(t.isWild(build.worldPose(loose.links[0]).pos.x, build.worldPose(loose.links[0]).pos.z))
  assert.notEqual(act(sim, me, { do: 'lift', at: [loose.id, 0], color: 0 }).why, '')
  assert.ok(!build.jacksOf(loose.links[0]).length)
  const { pos, quat } = loose.links[0],
    more = pos.clone().add(new Vector3(0, PLATE, 0).applyQuaternion(quat))
  assert.ok(
    build.place('brick-2x4', 0, { pos: more, quat: quat.clone() }, loose.links[0].group),
    'on the machine itself',
  )
})
