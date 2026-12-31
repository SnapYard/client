import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { piecesOf } from '../src/core/blueprints.ts'
import { BUILDINGS, type BuildingKind } from '../src/core/scenery.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import { world } from './worlds.ts'

await RAPIER.init()
const sims: Record<string, Sim> = {}
const on = (island: string) => (sims[island] ??= new Sim(RAPIER, new Terrain(island)))
const me = (sim: Sim) => ({ id: 0, pos: sim.character.pos, seat: null, here: true })
const loose = (sim: Sim) => [...sim.build.parts.values()].filter(p => p.links.some(l => !l.group.fixed))
const kinds = (Object.keys(BUILDINGS) as BuildingKind[]).filter(k => piecesOf(k))

test('no two pieces of a building are in the same place', () => {
  assert.ok(kinds.length >= 6)
  for (const island of ['island', 'desert']) {
    const { build, terrain } = on(island)
    for (const kind of kinds) {
      const n = terrain.buildings.findIndex(b => b.kind === kind)
      if (n < 0) continue
      const all = build.open(n)!
      run(sims[island], 0.05)
      // Something in there does get noticed.
      assert.ok(build.overlaps(all[0].def, build.worldPose(all[0].links[0])))
      for (const p of all) {
        // The curve of a wall comes a little way into the back of what hangs on it.
        const hung = (id: string) => !id.startsWith('curved'),
          other = (c: RAPIER.Collider) => {
            const q = build.byCollider.get(c.handle)?.part
            return !q || q === p || (kind === 'lighthouse' && hung(q.def.id) !== hung(p.def.id))
          }
        assert.ok(!build.overlaps(p.def, build.worldPose(p.links[0]), other), `${kind}: ${p.def.id}`)
      }
      build.clear()
    }
  }
})

test('every building on Green Isle and Amber Reach comes apart, stands by itself and is put back whole by a reset', () => {
  for (const island of ['island', 'desert']) {
    const sim = on(island),
      { terrain, build } = sim
    assert.ok(terrain.buildings.length)
    terrain.buildings.forEach((b, n) => {
      const parts = build.open(n)
      assert.ok(parts, `${b.kind} has no pieces`)
      const falling = parts.filter(p => !p.links[0].group.fixed)
      assert.deepEqual([...new Set(falling.map(p => p.def.id))], [], `${b.kind} ${n} does not hold together`)
      assert.equal(build.open(n), null, 'only once')
    })
    run(sim, 1)
    assert.equal(loose(sim).length, 0)
    const saved = JSON.parse(JSON.stringify(build.save())),
      size = build.parts.size
    build.clear()
    assert.equal(terrain.opened.size, 0)
    assert.equal(build.parts.size, 0)
    build.load(saved)
    assert.equal(terrain.opened.size, terrain.buildings.length, 'remembered')
    assert.equal(build.parts.size, size)
    run(sim, 0.5)
    assert.equal(loose(sim).length, 0, 'and still standing')
    build.clear()
  }
})

test('taking one piece takes only that piece, and undo puts it back', () => {
  const sim = on('desert'),
    { build, terrain } = sim,
    n = terrain.buildings.findIndex(b => b.kind === 'tower'),
    all = piecesOf('tower')!.length,
    wall = () => [...terrain.walls].filter(([, b]) => b === n).map(([h]) => sim.physics.getCollider(h).isEnabled())
  assert.ok(wall().every(Boolean))
  assert.equal(act(sim, me(sim), { do: 'chip', building: n, piece: 5 }).why, '')
  assert.ok(
    wall().every(e => !e),
    'nothing invisible is left to bump into',
  )
  assert.equal(build.parts.size, all - 1)
  assert.notEqual(act(sim, me(sim), { do: 'chip', building: n, piece: 5 }).why, '')
  assert.equal(act(sim, me(sim), { do: 'undo' }).why, '')
  assert.equal(build.parts.size, all)
  run(sim, 0.5)
  assert.equal(loose(sim).length, 0)
  build.clear()
})

test('with its walls gone, the top of a tower falls', () => {
  const sim = on('desert'),
    { build, terrain } = sim,
    n = terrain.buildings.findIndex(b => b.kind === 'tower'),
    parts = build.open(n)!,
    dome = parts.find(p => p.def.id === 'dome-8x8')!,
    y = () => build.worldPose(dome.links[0]).pos.y,
    from = y()
  for (const p of parts) if (p.ground) build.remove(p)
  run(sim, 3)
  assert.ok(y() < from - 0.2, `${from} to ${y()}`)
  build.clear()
})

test('a whole building goes at once, and undo and redo work', () => {
  for (const island of ['island', 'desert']) {
    const sim = on(island),
      { build, terrain } = sim
    for (const kind of new Set(terrain.buildings.map(b => b.kind))) {
      const n = terrain.buildings.findIndex(b => b.kind === kind),
        solid = () => [...terrain.walls].some(([h, b]) => b === n && sim.physics.getCollider(h).isEnabled())
      assert.equal(act(sim, me(sim), { do: 'raze', building: n }).why, '')
      run(sim, 0.05)
      assert.ok(!solid() && !build.parts.size, kind)
      assert.notEqual(act(sim, me(sim), { do: 'raze', building: n }).why, '', 'only once')
      assert.equal(act(sim, me(sim), { do: 'undo' }).why, '')
      assert.ok(solid() && !terrain.opened.size, `${kind} is whole again`)
      assert.equal(act(sim, me(sim), { do: 'redo' }).why, '')
      assert.ok(!solid())
      build.clear()
    }
  }
})

test('what is left of a building goes too, but not what else was built, and undo puts it back standing', () => {
  const sim = on('desert'),
    { build, terrain } = sim
  for (const kind of ['hall', 'gate', 'shade'] as const) {
    const n = terrain.buildings.findIndex(b => b.kind === kind)
    assert.equal(act(sim, me(sim), { do: 'chip', building: n, piece: 1 }).why, '')
    const own = build.place(
      'brick-2x2',
      0,
      { pos: new Vector3(0.35, terrain.heightAt(0.35, 0.35), 0.35), quat: new Quaternion() },
      null,
    )
    assert.ok(own)
    const size = build.parts.size
    build.load(JSON.parse(JSON.stringify(build.save())))
    assert.equal(act(sim, me(sim), { do: 'raze', building: n }).why, '')
    run(sim, 0.05)
    assert.deepEqual([...build.parts.keys()], [own.id], kind)
    assert.equal(act(sim, me(sim), { do: 'undo' }).why, '')
    assert.equal(build.parts.size, size)
    run(sim, 0.5)
    assert.equal(loose(sim).length, 0, `${kind} stands`)
    assert.equal(act(sim, me(sim), { do: 'redo' }).why, '')
    assert.equal(build.parts.size, 1)
    build.clear()
  }
})

test('rubble goes with its building', () => {
  const sim = on('desert'),
    { build, terrain } = sim,
    n = terrain.buildings.findIndex(b => b.kind === 'tower')
  for (const p of build.open(n)!) if (p.ground) build.remove(p)
  run(sim, 1)
  const size = build.parts.size
  assert.equal(act(sim, me(sim), { do: 'raze', building: n }).why, '')
  run(sim, 0.05)
  assert.equal(build.parts.size, 0)
  assert.equal(act(sim, me(sim), { do: 'undo' }).why, '')
  assert.equal(build.parts.size, size)
  build.clear()
})

test('a building does not come back on top of somebody, and can be tried again', () => {
  const sim = on('desert'),
    { build, terrain, character } = sim,
    n = terrain.buildings.findIndex(b => b.kind === 'tower'),
    b = terrain.buildings[n],
    was = character.pos.clone()
  act(sim, me(sim), { do: 'raze', building: n })
  character.teleport(new Vector3(b.x + 1.05, b.y + 0.1, b.z))
  run(sim, 0.2)
  assert.equal(act(sim, me(sim), { do: 'undo' }).why, 'Something is in the way')
  character.teleport(was)
  run(sim, 0.2)
  assert.equal(act(sim, me(sim), { do: 'undo' }).why, '')
  assert.equal(terrain.opened.size, 0)
  build.clear()
})

test('nobody takes a building apart during a match', () => {
  const sim = new Sim(RAPIER, new Terrain('four-forts')),
    n = sim.terrain.buildings.findIndex(b => piecesOf(b.kind))
  assert.notEqual(act(sim, me(sim), { do: 'chip', building: Math.max(n, 0), piece: 0 }).why, '')
  assert.notEqual(act(sim, me(sim), { do: 'raze', building: Math.max(n, 0) }).why, '')
  assert.equal(sim.terrain.opened.size, 0)
})

test('nonsense is refused', () => {
  const sim = on('desert')
  for (const [building, piece] of [
    [-1, 0],
    [999, 0],
    [0, -1],
    [0, 1e6],
    [0.5, 0],
    ['constructor', 0],
  ] as [number, number][]) {
    if (piece === 0) assert.notEqual(act(sim, { ...me(sim), here: false }, { do: 'raze', building }).why, '')
    assert.notEqual(act(sim, { ...me(sim), here: false }, { do: 'chip', building, piece }).why, '')
  }
  assert.equal(sim.build.parts.size, 0)
})

test('a guest can take a building apart, and everybody sees it, also who comes later', async () => {
  const w = await world(1, 'desert'),
    [p] = w.players,
    { terrain } = w.h.sim,
    n = terrain.buildings.findIndex(b => b.kind === 'shade'),
    b = terrain.buildings[n]
  for (const s of [w.h.sim, p.sim]) s.character.teleport(new Vector3(b.x + 5, b.y + 0.1, b.z))
  w.run(0.5)
  const size = w.h.sim.build.parts.size,
    asked = p.net.ask({ do: 'chip', building: n, piece: piecesOf('shade')!.length - 1 })
  w.run(1)
  assert.equal(await asked, '')
  assert.equal(w.h.sim.build.parts.size, size + piecesOf('shade')!.length - 1)
  assert.equal(p.sim.build.parts.size, w.h.sim.build.parts.size)
  assert.ok(p.sim.terrain.opened.has(n))
  const late = await w.join('Cy')
  w.run(1)
  assert.ok(late.sim.terrain.opened.has(n))
  // Another, that nobody had touched, all at once. It has no pieces to send, only that it has gone.
  const other = terrain.buildings.findIndex((o, i) => i !== n && Math.hypot(o.x - b.x, o.z - b.z) < 40)
  assert.ok(other >= 0)
  const all = p.net.ask({ do: 'raze', building: other })
  w.run(1)
  assert.equal(await all, '')
  for (const s of [w.h.sim, p.sim, late.sim]) assert.ok(s.terrain.opened.has(other))
  const back = p.net.ask({ do: 'undo' })
  w.run(1)
  assert.equal(await back, '')
  for (const s of [w.h.sim, p.sim, late.sim]) assert.ok(!s.terrain.opened.has(other))
  const rest = p.net.ask({ do: 'raze', building: n })
  w.run(1)
  assert.equal(await rest, '')
  assert.equal(p.sim.build.parts.size, size)
  w.h.sim.build.clear()
  w.run(1)
  assert.equal(p.sim.terrain.opened.size, 0, 'a reset puts it back for them too')
})
