import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { v3 } from '../src/core/build.ts'
import { boundsOf, def, PARTS } from '../src/core/catalog.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster, placer } from '../src/core/starter.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { DOWN, run, upright } from './help.ts'

await RAPIER.init()

test('every part can be created in all 48 orientations', () => {
  const o = new Orientation(),
    ways: Quaternion[] = []
  for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)])
    for (let i = 0; i < 4; i++) {
      for (let h = 0; h < 8; h++) {
        const q = o.quaternion()
        // The two signs of a quaternion are the same way around.
        if (!ways.some(w => Math.abs(w.dot(q)) > 0.9999)) ways.push(q)
        o.turn(1)
      }
      o.tip(axis)
    }
  assert.equal(ways.length, 48)
  assert.equal(new Set(PARTS.map(p => p.id)).size, PARTS.length, 'two pieces share an id')
  const sim = new Sim(RAPIER),
    { build } = sim,
    pos = new Vector3(0, sim.terrain.heightAt(0, 0) + 60, 0)
  for (const d of PARTS)
    for (const quat of ways) {
      const part = build.place(d.id, 0, { pos, quat }, null, 'ground')!,
        colliders = part.links.flatMap(l => l.colliders),
        b = boundsOf(d, quat)
      assert.ok(colliders.length >= part.links.length, `${d.id} has nothing to bump into`)
      for (const c of colliders) {
        const t = c.translation(),
          r = c.rotation()
        assert.ok([t.x, t.y, t.z, r.x, r.y, r.z, r.w].every(Number.isFinite), `${d.id} is somewhere`)
      }
      for (const k of ['x', 'y', 'z'] as const) {
        const size = b.max[k] - b.min[k]
        assert.ok(size > 0.01 && size < 20, `${d.id} is ${size} m along ${k}`)
      }
      build.remove(part, false)
    }
  assert.equal(build.parts.size, 0)
})

test('orientation can be read back from a placed part', () => {
  const a = new Orientation(),
    b = new Orientation()
  a.tip(new Vector3(1, 0, 0))
  a.turn(3)
  a.tip(new Vector3(0, 0, 1))
  b.copy(a.quaternion())
  assert.ok(Math.abs(a.quaternion().dot(b.quaternion())) > 0.9999)
})

test('bricks snap to ground studs, stack, turn 45 degrees on one stud and hang from undersides', () => {
  const sim = new Sim(RAPIER),
    o = new Orientation(),
    y = sim.terrain.heightAt(3, 3)
  const drop = (id: string, x: number, z: number) => {
    const from = new Vector3(x, y + 6, z),
      aim = sim.snapper.aim(from, DOWN, 20)
    const s = sim.snapper.solve(def(id), o, aim, from, DOWN, 20)!
    const part = s.valid ? sim.build.place(id, 0, s.pose, s.group, s.clip) : null
    sim.step()
    return { s, part }
  }
  const a = drop('brick-2x4', 3.03, 3.1)
  assert.equal(a.s.studs, 8)
  assert.ok(Math.abs(a.s.pose.pos.y - y) < 1e-6)
  const b = drop('brick-2x4', 3.03, 3.1)
  assert.equal(b.s.studs, 8)
  assert.ok(Math.abs(b.s.pose.pos.y - y - 3 * PLATE) < 1e-6)
  o.turn(1)
  const c = drop('plate-1x4', 3.03, 3.1)
  assert.ok(c.s.valid)
  assert.equal(c.s.studs, 1)
  assert.equal(b.part!.links[0].group, a.part!.links[0].group)
  o.reset()
  o.tip(new Vector3(1, 0, 0))
  const d = drop('brick-1x2', 3.0, 5)
  assert.ok(d.s.valid && !d.s.studs, 'a part on its side clips to the surface')
  // From below.
  o.reset()
  const over = drop('plate-4x4', 3.03, 3.1)
  assert.ok(over.s.valid)
  const edge = over.part!.links[0].pos.clone().add(new Vector3(-STUD * 1.5, 0, -STUD * 1.5)),
    from = edge.clone().setY(edge.y - 0.5),
    up = new Vector3(0, 1, 0)
  const s = sim.snapper.solve(def('brick-1x1'), o, sim.snapper.aim(from, up, 5), from, up, 5)
  assert.ok(s?.valid && s.studs === 1 && s.pose.pos.y < edge.y)
})

test('removing a support splits the build and undo restores it', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6)
  const base = put('brick-2x2', 'Red', 0, 0, 0),
    top = put('brick-2x8', 'Blue', 3, 3, 0)
  assert.ok(top.links[0].group.fixed)
  sim.build.remove(base)
  assert.ok(!top.links[0].group.fixed)
  run(sim, 2)
  assert.ok(v3(top.links[0].group.body.translation()).y < -0.3, 'it fell')
  const put2 = placer(sim, 12, 6)
  put2('brick-2x2', 'Red', 0, 0, 0)
  const p = sim.build.place(
    'brick-2x2',
    1,
    {
      pos: new Vector3(
        Math.round(12 / STUD) * STUD,
        sim.terrain.heightAt(12, 6) + 3 * PLATE,
        Math.round(6 / STUD) * STUD,
      ),
      quat: new Quaternion(),
    },
    null,
  )!
  const n = sim.build.parts.size
  assert.ok(sim.build.undo())
  assert.equal(sim.build.parts.size, n - 1)
  assert.ok(sim.build.redo())
  assert.equal(sim.build.parts.size, n)
  assert.equal(sim.build.parts.get(p.id)!.edges[0].studs, 4)
})

test('bricks float, ballast sinks', () => {
  const sim = new Sim(RAPIER)
  sim.terrain.ensure(-40, 92, 20)
  const at = (id: string, x: number) => {
    const p = sim.build.place(id, 0, { pos: new Vector3(x, 1.5, 92), quat: new Quaternion() }, null, 'ground')!
    sim.build.unground(p.links[0])
    return p.links[0].group.body
  }
  const raft = at('plate-8x16', -40),
    iron = at('weight', -30)
  run(sim, 8)
  console.log(`  raft at ${raft.translation().y.toFixed(2)}, ballast at ${iron.translation().y.toFixed(2)}`)
  assert.ok(Math.abs(raft.translation().y + 1.5) < 0.2 && Math.abs(raft.linvel().y) < 0.3 && iron.translation().y < -2)
})

test('the figure walks, jumps and climbs plates', () => {
  const sim = new Sim(RAPIER),
    c = sim.character,
    put = placer(sim, 0, 4)
  put('plate-8x8', 'Red', 0, 0, 0)
  run(sim, 0.5)
  const y = c.pos.y
  sim.input.z = -1
  run(sim, 1.2)
  assert.ok(c.pos.y - y > 0.1 && c.grounded, `stepped up to ${c.pos.y - y}`)
  sim.input.z = 0
  sim.input.jump = true
  sim.step()
  sim.input.jump = false
  let top = 0
  run(sim, 0.6, () => {
    top = Math.max(top, c.pos.y - y)
  })
  assert.ok(top > 1.1, `jumped ${top}`)
})

test('saving and loading keeps everything', () => {
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, -4)
  const put = placer(sim, 8, 8),
    base = put('turntable', 'Red', 0, 0, 0)
  // The top of a turntable has a grid of its own.
  const { group, pos, quat } = base.links[1],
    on = (id: string, x: number, y: number) =>
      sim.build.place(id, 3, { pos: pos.clone().add(new Vector3(x * STUD, y * PLATE, STUD / 2)), quat }, group)!
  on('brick-1x2', 0, 2)
  const core = on('antigravity-small', 0.5, 5)
  core.up = true
  sim.build.setChannel(core, 7)
  sim.build.setKey(car.seat, 'w', [1, 3])
  sim.build.release(car.seat.links[0])
  run(sim, 1)
  const data = JSON.parse(JSON.stringify(sim.build.save()))
  const other = new Sim(RAPIER)
  other.build.load(data)
  const tell = (s: Sim) =>
    [...s.build.parts.values()].map(p => ({
      is: [p.id, p.def.id, p.color, p.ground, p.up, p.channel, JSON.stringify(p.keys)],
      at: p.links.flatMap(l => {
        const { pos, quat } = s.build.worldPose(l)
        return [...pos.toArray(), ...quat.toArray()].map(n => Math.round(n * 1000) + 0)
      }),
      held: p.edges.map(e => [e.a.part.id, e.a.index, e.b.part.id, e.b.index, e.studs, e.kind].join()).sort(),
      fixed: p.links.map(l => l.group.fixed),
      jointed: !!p.joint,
    }))
  assert.deepEqual(tell(other), tell(sim))
  assert.ok(other.build.parts.get(base.id)!.joint)
  run(other, 1)
  assert.equal(other.build.parts.size, sim.build.parts.size)
  const seat = other.build.parts.get(car.seat.id)!
  assert.ok(!seat.links[0].group.fixed && upright(seat) > 0.99)
  assert.equal(other.vehicles.machineOf(seat)!.wheels.length, 4)
})

test('two hundred loose bricks do not bog the physics down', () => {
  const sim = new Sim(RAPIER)
  for (let i = 0; i < 200; i++) {
    const p = sim.build.place(
      'brick-2x4',
      i % 9,
      { pos: new Vector3((i % 5) * 1.6 - 3, 4 + Math.floor(i / 5) * 0.6, (i % 3) - 6), quat: new Quaternion() },
      null,
      'ground',
    )!
    p.ground = 0
    sim.build.unground(p.links[0])
    p.ground = 1
    sim.build.unground(p.links[0])
  }
  const t = performance.now()
  run(sim, 3)
  const ms = (performance.now() - t) / 360
  console.log(`  ${ms.toFixed(2)} ms per step`)
  // Real time is 8.3 ms. A busy or shared computer can be several times slower than it should be.
  assert.ok(ms < 40, `${ms.toFixed(1)} ms per step`)
})

test('the ground is there wherever you land, even far from everything loaded so far', () => {
  for (const [x, z] of [
    [60, 40],
    [-80, 30],
    [-50, -90],
    [100, 10],
    [31, 31],
  ]) {
    const sim = new Sim(RAPIER),
      c = sim.character
    c.teleport(new Vector3(x, sim.terrain.heightAt(x, z) + 0.05, z))
    let low = 9
    run(sim, 1, () => {
      low = Math.min(low, c.pos.y - sim.terrain.heightAt(c.pos.x, c.pos.z))
    })
    assert.ok(low > -0.15, `sank ${low} at ${x}, ${z}`)
  }
})
