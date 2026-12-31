import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { act } from '../src/core/act.ts'
import { v3 } from '../src/core/build.ts'
import { def } from '../src/core/catalog.ts'
import { Orientation } from '../src/core/orientation.ts'
import { plantVariant } from '../src/core/scenery.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, startersOf } from '../src/core/starter.ts'
import { CHUNK_SIZE, Terrain } from '../src/core/terrain.ts'
import { bushId, bushStud, crowns } from '../src/core/terrain/bushes.ts'
import { rocks } from '../src/core/terrain/solids.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { DOWN, drive, run, upright } from './help.ts'
import { world } from './worlds.ts'

await RAPIER.init()
const make = () => new Sim(RAPIER, new Terrain('island'))
// The small stepped pile beside the bend on Green Isle.
const x = -158.55,
  z = -38.85,
  n = bushId(x, z)
const me = (sim: Sim) => ({ id: 0, pos: sim.character.pos, seat: null, here: true })
function wall(sim: Sim, id: number) {
  const h = [...sim.terrain.walls].find(([, which]) => which === id)?.[0]
  return h === undefined ? null : sim.physics.getCollider(h)
}

test('bushes and rocks agree with both Blender models down to the missing corners', async () => {
  const bytes = readFileSync(new URL('../public/assets/scenery.glb', import.meta.url))
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(new Uint8Array(bytes).buffer, '')
  scene.updateMatrixWorld()
  const ray = new Raycaster(new Vector3(), DOWN)
  for (const [kind, tiers] of [
    ['bush', crowns],
    ['rock', rocks],
  ] as const)
    for (const [variant, heights] of tiers.entries())
      for (const lod of [0, 1]) {
        const mesh = scene.getObjectByName(`${kind}${variant}@${lod}`)
        assert.ok(mesh)
        // Aim between the round stud and the bevel on each square.
        heights.forEach((h, i) => {
          ray.ray.origin.set(((i % 6) - 3 + 0.2) * STUD, 2, (Math.floor(i / 6) - 3 + 0.31) * STUD)
          const y = ray.intersectObject(mesh)[0]?.point.y ?? 0
          assert.ok(
            Math.abs(y - h * PLATE) < 0.01,
            `${mesh.name} square ${i}, expected ${h} plates, found ${y / PLATE}`,
          )
        })
      }
})

test('walk and run over the two bushes and the little rock by the road on Green Isle', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { terrain, character, input } = sim
  terrain.ensure(-74, -65, 14)
  const cross = (start: number, lane: number, peaks: [number, number][], fast: boolean) => {
    character.teleport(new Vector3(start, terrain.heightAt(start, lane) + 0.25, lane))
    input.x = 0
    input.run = false
    run(sim, 0.45)
    input.x = 1
    input.run = fast
    for (const [center, plates] of peaks) {
      const pile = terrain.scenery.find(s => Math.hypot(s.x - center, s.z - lane) < 0.01)!
      const top = pile.y + PLATE * plates
      let high = -Infinity
      for (let i = 0; i < 360 && character.pos.x < center + 1.5; i++) {
        sim.step()
        if (Math.abs(center - character.pos.x) < 0.45) high = Math.max(high, character.pos.y)
      }
      assert.ok(character.pos.x >= center + 1.5, `stuck at ${character.pos.x} on the way over ${center}`)
      assert.ok(Math.abs(character.pos.z - lane) < 0.08, 'walked around the side')
      assert.ok(Math.abs(high - top) < 0.05, `crossed ${center} at ${high}, expected ${top}`)
    }
  }
  for (const fast of [false, true]) {
    cross(
      -79.55,
      -65.45,
      [
        [-76.65, 5],
        [-71.75, 6],
      ],
      fast,
    )
    cross(-71.65, -62.65, [[-68.95, 4]], fast)
  }
  assert.equal(terrain.opened.size, 0)
  sim.physics.free()
})

test('all twelve rotations and shapes have the same exposed studs before and after editing', () => {
  const sim = make(),
    { terrain, build } = sim,
    seen = new Set<string>()
  for (const [id, s] of terrain.bushes) {
    const kind = plantVariant(s.tint),
      key = kind + ':' + s.yaw
    if (seen.has(key)) continue
    seen.add(key)
    terrain.ensure(s.x, s.z, 2)
    sim.step()
    const collider = wall(sim, id)!,
      plan = terrain.plan(id)!
    const tops: Vector3[] = []
    crowns[kind].forEach((h, i) => {
      const o = new Vector3(((i % 6) - 2.5) * STUD, 1.5, (Math.floor(i / 6) - 2.5) * STUD)
        .applyQuaternion(plan.quat)
        .add(plan.pos)
      const dist = collider.castRay(new RAPIER.Ray(o, DOWN), 2, true)
      if (!h) {
        assert.equal(dist, -1)
        return
      }
      assert.ok(Math.abs(1.5 - dist - h * PLATE) < 0.001)
      const y = s.y + h * PLATE
      if (y <= terrain.heightAt(o.x, o.z) + 0.01) return
      assert.equal(bushStud(terrain, o.x, y, o.z), id)
      tops.push(o.setY(y))
    })
    assert.equal(build.parts.size, 0)
    const parts = build.open(id)!
    assert.ok(parts.length && parts.every(p => p.links[0].group.fixed))
    assert.ok(!collider.isEnabled())
    for (const pos of tops) {
      assert.equal(bushStud(terrain, pos.x, pos.y, pos.z), undefined)
      assert.ok(build.connections(def('brick-1x1'), { pos, quat: new Quaternion() }, build.worldIndex).length)
    }
    build.clear()
    if (seen.size === 12) break
  }
  assert.equal(seen.size, 12)
})

test('the roadster loads the step with W, then backs off it with S', () => {
  const sim = make(),
    { terrain, build } = sim
  const { seat } = startersOf(terrain.island).car(sim, ...CAR_SPOT)
  const frame = seat.links[0]
  build.release(frame)
  const controls = drive(sim, seat),
    b = frame.group.body,
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
  const start = -153.7
  terrain.ensure(start, z, 40)
  b.setRotation(q, true)
  b.setTranslation(
    new Vector3(start, terrain.heightAt(start, z) + 1.22, z).sub(v3(b.localCom()).applyQuaternion(q)),
    true,
  )
  run(sim, 1)
  const h = b.worldCom().y,
    initial = build.parts.size
  let far = start,
    peak = h,
    up = 1
  run(sim, 5.5, t => {
    controls.throttle = t < 2.9 ? 1 : -1
    const p = frame.group.body.worldCom()
    far = Math.min(far, p.x)
    peak = Math.max(peak, p.y)
    up = Math.min(up, upright(seat))
  })
  assert.ok(far < start - 2 && far > x, `reached ${far}`)
  assert.ok(peak > h + 0.16 && up > 0.9)
  assert.ok(frame.group.body.worldCom().x > far + 1, 'backed away')
  assert.equal(build.parts.size, initial, 'a slow approach does not split the bush or car')
  assert.equal(terrain.opened.size, 0)
})

test('a brick on an intact bush is attached to the right studs and has no invisible foundation', () => {
  const sim = make(),
    { terrain, build, snapper } = sim
  terrain.ensure(x, z, 4)
  sim.step()
  const o = new Vector3(x + STUD / 2, terrain.bushes.get(n)!.y + 2, z + STUD / 2),
    aim = snapper.aim(o, DOWN, 4)
  assert.equal(aim?.building, n)
  const snap = snapper.solve(def('brick-1x1'), new Orientation(), aim, o, DOWN, 4)
  assert.ok(snap?.valid && snap.studs === 1 && !snap.clip)
  // From the side it is shown against the bush, and says where it would go.
  const from = new Vector3(x + STUD / 2 + 1.5, terrain.bushes.get(n)!.y + 0.2, z + STUD / 2),
    west = new Vector3(-1, 0, 0),
    side = snapper.aim(from, west, 4),
    beside = snapper.solve(def('brick-1x1'), new Orientation(), side, from, west, 4)
  assert.ok(side?.building === n && side.normal.x > 0.9)
  assert.ok(beside && !beside.valid && beside.action === 'none')
  assert.equal(beside.reason, 'Build on top of the bush')
  assert.equal(terrain.opened.size, 0, 'aiming never edits the world')
  const result = act(sim, me(sim), {
    do: 'place',
    def: 'brick-1x1',
    color: 0,
    pos: snap.pose.pos.toArray(),
    quat: snap.pose.quat.toArray(),
    group: 0,
    clip: null,
  })
  assert.equal(result.why, '')
  const brick = result.parts![0]
  assert.equal(brick.ground, 0)
  assert.ok(brick.edges.some(e => e.b.part.of === n))
  assert.ok([...build.parts.values()].every(p => p === brick || p.of === n))
  assert.ok(build.raze(n))
  assert.ok(!brick.links[0].group.fixed)
  run(sim, 0.25)
  assert.ok(build.worldPose(brick.links[0]).pos.y < snap.world.pos.y - 0.1)
})

test('unloading, undo, and loading a saved island never put a solid bush back in a gap', () => {
  const sim = make(),
    { terrain, build } = sim
  assert.equal(wall(sim, n), null)
  const visit = () => {
    terrain.ensure(x, z, 3)
    sim.step()
  }
  const leave = () => {
    for (let i = 0; i < 405; i++) terrain.ensure(0, 0, 1)
    terrain.trim(1)
    assert.equal(wall(sim, n), null)
  }
  visit()
  assert.ok(wall(sim, n)!.isEnabled())
  assert.ok(build.raze(n))
  leave()
  visit()
  assert.ok(!wall(sim, n)!.isEnabled())
  assert.ok(build.undo())
  assert.ok(wall(sim, n)!.isEnabled())
  const count = terrain.plan(n)!.pieces.length
  assert.equal(act(sim, me(sim), { do: 'chip', building: n, piece: count - 1 }).why, '')
  const data = JSON.parse(JSON.stringify(build.save()))
  assert.equal(build.parts.size, count - 1)
  assert.ok(build.undo())
  assert.equal(build.parts.size, count)
  build.clear()
  leave()
  build.load(data)
  visit()
  assert.equal(build.parts.size, count - 1)
  assert.ok([...build.parts.values()].every(p => p.of === n && p.links[0].group.fixed))
  assert.ok(!wall(sim, n)!.isEnabled())
})

test('the host retires old terrain and bush colliders during a long drive', () => {
  const sim = make(),
    { terrain } = sim
  terrain.ensure(x, z, 2)
  const c = wall(sim, n)!
  assert.ok(c && terrain.mounds.has(c.handle))
  // More than the 90 cached chunks have been visited since the car was here.
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 10; i++) terrain.ensure(-120 + i * CHUNK_SIZE, -120 + j * CHUNK_SIZE, 1)
  for (let i = 0; i < 405; i++) terrain.ensure(0, 0, 1)
  sim.steps = 1200
  sim.step()
  assert.ok(!c.isValid())
  assert.ok(!terrain.solid.has(c.handle) && !terrain.walls.has(c.handle) && !terrain.mounds.has(c.handle))
  terrain.ensure(x, z, 2)
  assert.ok(wall(sim, n)?.isEnabled())
})

test('a hard blow knocks out bricks only when breakage is on', () => {
  const sim = make(),
    { build, terrain } = sim
  terrain.ensure(x, z, 8)
  sim.step()
  for (const on of [false, true]) {
    build.rules.breakage = on
    const broken: number[] = []
    build.listeners.push(e => {
      if (e.type === 'break' && e.part.of === n) broken.push(e.part.id)
    })
    build.toss(
      'boulder',
      0,
      new Vector3(x + STUD / 2, terrain.bushes.get(n)!.y + 3, z + STUD / 2),
      new Vector3(0, -25, 0),
    )
    run(sim, 0.3)
    assert.equal(terrain.opened.has(n), on)
    assert.equal(broken.length > 0, on)
    build.clear()
  }
})

test('a guest edits one bush and the same brick stays gone for a late joiner', async () => {
  const w = await world(1, 'island'),
    [p] = w.players
  const { terrain } = w.h.sim,
    count = terrain.plan(n)!.pieces.length
  for (const sim of [w.h.sim, p.sim]) sim.character.teleport(new Vector3(x + 6, terrain.heightAt(x + 6, z) + 0.1, z))
  w.run(0.5)
  const a = p.net.ask({ do: 'chip', building: n, piece: count - 1 })
  w.run(0.6)
  assert.equal(await a, '')
  const late = await w.join('Cy')
  w.run(0.6)
  for (const sim of [w.h.sim, p.sim, late.sim]) {
    assert.ok(sim.terrain.opened.has(n))
    assert.equal([...sim.build.parts.values()].filter(p => p.of === n).length, count - 1)
  }
})
