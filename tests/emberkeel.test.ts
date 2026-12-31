// The forged flagship, eight metric tons of it. It has to float level, answer its helm and take a knock.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { MeshPhysicalMaterial, Quaternion, Texture, Vector3, type Mesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CASTING } from '../src/core/catalog/casting.ts'
import { assemble, waterline } from '../src/core/boatyard.ts'
import { clash, spotOf } from '../src/core/build/shapes.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { isKit, Plan, tidyKit, type KitBuild } from '../src/core/kit.ts'
import { Sim } from '../src/core/sim.ts'
import { STUD } from '../src/core/units.ts'
import { waterHeight } from '../src/core/water.ts'
import { drive, run } from './help.ts'
import { isCloth } from '../src/render/alive.ts'
import type { Assets } from '../src/render/assets.ts'
import { partMaterials } from '../src/render/parts/finishes.ts'

await RAPIER.init()
const { pieces } = DESTINATIONS.flatMap(d => d.finds ?? []).find(f => f.id === 'emberkeel')!.build!
const deg = 180 / Math.PI
/** Half its breadth and half its length, in meters. */
const HALF = [2.8, 10] as const

const built = () => {
  const sim = new Sim(RAPIER),
    parts = assemble(sim, pieces)
  return { sim, parts, kit: sim.build.pack(parts.find(p => p.def.seat)!.links[0])! }
}
const KIT = built().kit

/** Afloat at a place, off its jack. A place far from the island has a swell. */
function afloat(x = 10, z = -300, aboard = true, kit: KitBuild = KIT) {
  const sim = new Sim(RAPIER),
    plan = new Plan(kit, 0),
    seat = sim.build.stamp(plan, new Vector3(x, waterline(plan), z)).find(p => p.def.seat)!,
    link = seat.links[0],
    lost: string[] = [],
    hit = { most: 0 }
  sim.build.release(link)
  sim.build.listeners.push(e => {
    if (e.type === 'break') lost.push(e.part.def.id)
    if (e.type === 'impact') hit.most = Math.max(hit.most, e.impulse)
  })
  if (aboard) sim.character.sit(seat)
  const hulls = [...sim.vehicles.machineOf(seat)!.parts].filter(p => p.def.marine === 'hull'),
    q = new Quaternion(),
    f = new Vector3(),
    r = new Vector3()
  const now = () => {
    q.copy(link.group.body.rotation() as Quaternion)
    f.set(0, 0, -1).applyQuaternion(q)
    r.set(1, 0, 0).applyQuaternion(q)
    const c = new Vector3(),
      m = sim.vehicles.machineOf(seat)!
    let deep = 0
    for (const h of hulls) {
      const p = sim.build.worldPose(h.links[0]).pos
      c.add(p)
      deep += (waterHeight(p.x, p.z, sim.time, sim.terrain.roofs) - p.y) / hulls.length
    }
    c.divideScalar(hulls.length)
    return {
      x: c.x,
      z: c.z,
      pitch: Math.asin(f.y) * deg,
      roll: Math.asin(r.y) * deg,
      yaw: Math.atan2(-f.x, -f.z) * deg,
      speed: m.speed,
      deep,
    }
  }
  return { sim, seat, now, lost, hit, body: () => link.group.body, c: aboard ? drive(sim, seat) : null! }
}
type Ship = ReturnType<typeof afloat>

function watch(s: Ship, seconds: number, each?: (turned: number, t: number) => void) {
  const w = { pitch: 0, roll: 0, turned: 0, deep: 0 }
  let was = s.now().yaw
  run(s.sim, seconds, t => {
    const n = s.now()
    w.turned += ((n.yaw - was + 540) % 360) - 180
    was = n.yaw
    w.pitch = Math.max(w.pitch, Math.abs(n.pitch))
    w.roll = Math.max(w.roll, Math.abs(n.roll))
    w.deep = Math.max(w.deep, n.deep)
    each?.(w.turned, t)
  })
  return w
}
const whole = (s: Ship, why: string) => {
  assert.deepEqual(s.lost, [], `${why}: nothing broke off`)
  assert.equal(s.sim.vehicles.machineOf(s.seat)!.parts.size, pieces.length - 1, `${why}: all of it is there`)
}
const say = (what: string, o: Record<string, number>) =>
  console.log(
    `  ${what}: ${Object.entries(o)
      .map(([k, v]) => `${k} ${v.toFixed(2)}`)
      .join(', ')}`,
  )

test('it stands up piece by piece on its jack, all one, nothing inside anything, and the same on both sides', () => {
  const { sim, parts, kit } = built()
  assert.ok(parts[0].def.jack)
  assert.equal(parts.filter(p => p.def.seat).length, 1)
  assert.equal(new Set([...sim.build.mechanism(parts[0].links[0])].map(l => l.part)).size, pieces.length)
  assert.equal(kit.parts.length, pieces.length)
  const spots = parts.map(p => spotOf(p.def, p.links[0]))
  spots.forEach((a, i) =>
    spots.slice(i + 1).forEach((b, k) => {
      assert.ok(!clash(sim.build, a, b), `${pieces[i]} is inside ${pieces[i + 1 + k]}`)
    }),
  )
  for (const [id, color, x, y, z] of pieces)
    assert.ok(
      pieces.some(p => p[0] === id && p[1] === color && p[2] === -x && p[3] === y && p[4] === z),
      `nothing opposite ${id} at ${x}, ${y}, ${z}`,
    )
})

test('it is as long, as broad and as tall as its dock allows', () => {
  const plan = new Plan(KIT, 0),
    size = {
      long: plan.max.z - plan.min.z,
      broad: plan.max.x - plan.min.x,
      tall: plan.max.y + waterline(plan) - 0.06,
    }
  say('size, meters', size)
  assert.ok(size.long > 18 && size.long < 20.6 && size.broad < 6.3 && size.tall < 9)
})

test('it floats upright and level, empty and with its captain aboard', () => {
  for (const aboard of [false, true]) {
    const s = afloat(10, -300, aboard)
    run(s.sim, 5)
    const mass = s.body().mass(),
      w = watch(s, 10)
    say(aboard ? 'captain aboard' : 'empty', {
      mass,
      draft: s.now().deep,
      'most pitch': w.pitch,
      'most roll': w.roll,
    })
    assert.ok(mass > 6000 && mass < 10000)
    assert.ok(w.deep > 1.2 && w.deep < 1.8, 'its brass strake lies at the water')
    assert.ok(w.pitch < 2 && w.roll < 2)
    whole(s, 'at rest')
  }
})

test('W takes it straight ahead, faster than anybody runs and slower than a speedboat', () => {
  const s = afloat()
  run(s.sim, 3)
  const from = s.now()
  s.c.throttle = 1
  let tenth = 0
  const w = watch(s, 14, (_, t) => {
      if (!tenth && s.now().speed > 9) tenth = t
    }),
    n = s.now()
  say('full ahead', { speed: n.speed, 'seconds to 9 m/s': tenth, aside: Math.abs(n.x - from.x), pitch: w.pitch })
  assert.ok(n.speed > 9.5 && n.speed < 13 && Math.abs(n.x - from.x) < 1 && Math.abs(n.yaw - from.yaw) < 2)
  assert.ok(w.pitch < 5 && w.roll < 4)
  // Space stops it, and left alone it carries its way like a ship.
  for (const brake of [true, false]) {
    const t = afloat()
    t.c.throttle = 1
    run(t.sim, 12)
    const a = t.now()
    Object.assign(t.c, { throttle: 0, brake })
    let seconds = 0
    while (t.now().speed > 0.5 && seconds < 40) {
      run(t.sim, 0.1)
      seconds += 0.1
    }
    const meters = Math.hypot(t.now().x - a.x, t.now().z - a.z)
    say(brake ? 'Space' : 'let go', { seconds, meters })
    assert.ok(brake ? seconds < 6 && meters < 35 : seconds > 8 && meters < 80)
    whole(t, 'stopping')
  }
})

test('it turns both ways at speed without lying over, and comes round where it lies', () => {
  for (const way of [-1, 1]) {
    const s = afloat()
    s.c.throttle = 1
    run(s.sim, 10)
    const from = s.now()
    let half = 0,
      across = 0
    s.c.steer = way
    const w = watch(s, 25, (turned, t) => {
      if (half || Math.abs(turned) < 180) return
      half = t
      across = Math.hypot(s.now().x - from.x, s.now().z - from.z)
    })
    say(`hard over at speed, ${way < 0 ? 'left' : 'right'}`, { half, across, roll: w.roll })
    assert.ok(half > 0 && half < 16 && across < 85 && w.roll < 9 && Math.sign(w.turned) === -way)
    whole(s, 'turning')

    const t = afloat()
    run(t.sim, 3)
    const at = t.now()
    let quarter = 0
    t.c.steer = way
    watch(t, 14, (turned, k) => {
      if (!quarter && Math.abs(turned) >= 90) quarter = k
    })
    const moved = Math.hypot(t.now().x - at.x, t.now().z - at.z)
    t.c.steer = 0
    run(t.sim, 2)
    const on = Math.abs(t.body().angvel().y) * deg
    say('from rest', { quarter, moved, on })
    assert.ok(quarter > 0 && quarter < 12 && moved < 4 && on < 1)
  }
})

test('with care it keeps to a fairway 12.6 m wide that bends through 60 degrees', () => {
  const s = afloat(0, -300),
    R = 45,
    bend = Math.PI / 3
  run(s.sim, 2)
  const start = s.now(),
    z0 = start.z - 15
  /** How far to the right of the middle of the fairway a point is, and the heading there. It bends to the left. */
  const lane = (x: number, z: number) => {
    x -= start.x
    if (z > z0) return { off: x, heading: 0, done: false }
    const a = Math.atan2(z0 - z, x + R)
    if (a < bend) return { off: Math.hypot(x + R, z0 - z) - R, heading: a, done: false }
    const ex = R * Math.cos(bend) - R,
      ez = z0 - R * Math.sin(bend),
      along = -(x - ex) * Math.sin(bend) - (z - ez) * Math.cos(bend)
    return {
      off: (x - ex) * Math.cos(bend) - (z - ez) * Math.sin(bend),
      heading: bend,
      done: along > 25,
    }
  }
  let widest = 0,
    seconds = 0,
    done = false
  while (!done && seconds < 60) {
    // The keys of a careful captain: W in touches, and the helm over or not.
    const n = s.now(),
      yaw = n.yaw / deg,
      // Look a boat's length ahead, and lead into the bend, for a ship slides a little as it turns.
      here = lane(n.x - Math.sin(yaw) * 5, n.z - Math.cos(yaw) * 5),
      want =
        here.heading +
        Math.max(-0.35, Math.min(0.35, here.off * 0.09)) +
        (here.heading && here.heading < bend ? 0.12 : 0),
      rate = s.body().angvel().y,
      e = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) - rate * 1.1
    s.c.throttle = n.speed < 4.5 ? 1 : 0
    s.c.steer = Math.abs(e) > 0.035 ? -Math.sign(e) : 0
    run(s.sim, 0.1)
    seconds += 0.1
    done = here.done
    for (const a of [-1, 1])
      for (const b of [-0.8, 0, 0.8]) {
        const x = a * HALF[0],
          z = b * HALF[1]
        widest = Math.max(
          widest,
          Math.abs(lane(n.x + x * Math.cos(yaw) + z * Math.sin(yaw), n.z - x * Math.sin(yaw) + z * Math.cos(yaw)).off),
        )
      }
  }
  say('the fairway', { seconds, 'farthest from the middle': widest })
  assert.ok(done && widest < 6.3, `${widest.toFixed(2)} m from the middle`)
  whole(s, 'in the fairway')
})

test('in the swell of the open sea it neither rolls over nor takes on a lean, lying or under way', () => {
  for (const go of [0, 1])
    for (const yaw of [0, 1]) {
      const s = afloat(300, -300)
      if (yaw) {
        s.c.steer = 1
        run(s.sim, 8)
        s.c.steer = 0
      }
      s.c.throttle = go
      run(s.sim, 5)
      const w = watch(s, 30)
      say(`${go ? 'under way' : 'lying'}, ${yaw ? 'turned' : 'straight'}`, {
        roll: w.roll,
        pitch: w.pitch,
        deepest: w.deep,
      })
      assert.ok(w.roll < 12 && w.pitch < 9)
      whole(s, 'in the swell')
    }
})

test('it touches a quay at walking pace, bow first or with its side, and sheds nothing', () => {
  for (const [how, pace] of [
    ['bow', 1.5],
    ['bow', 4.3],
    ['side', 1],
  ] as const) {
    const s = afloat()
    run(s.sim, 3)
    const n = s.now(),
      bow = how === 'bow',
      gap = 0.6
    // A quay of stone, that goes down to the sea bed.
    const wall = bow ? { x: n.x, z: n.z - HALF[1] - 1.7 - gap - 2 } : { x: n.x + HALF[0] + gap + 2, z: n.z }
    s.sim.physics.createCollider(
      RAPIER.ColliderDesc.cuboid(bow ? 15 : 2, 3, bow ? 2 : 15).setTranslation(wall.x, -1.5, wall.z),
    )
    s.body().setLinvel(bow ? { x: 0, y: 0, z: -pace } : { x: pace, y: 0, z: 0 }, true)
    let slowest: number = pace
    const w = watch(s, 6, () => {
      const v = s.body().linvel()
      slowest = Math.min(slowest, bow ? -v.z : v.x)
    })
    say(`${how} at ${pace} m/s`, { impulse: s.hit.most, slowest, roll: w.roll })
    assert.ok(slowest < pace * 0.2, 'it did meet the quay')
    assert.ok(w.roll < 8)
    whole(s, `${how} on the quay`)
  }
})

test('it packs into My builds and floats the same from the shelf', () => {
  const kit = tidyKit(JSON.parse(JSON.stringify(KIT)) as KitBuild)
  assert.ok(isKit({ ...kit, id: 'x', name: 'x', at: 0 }))
  const s = afloat(10, -300, true, kit)
  s.c.throttle = 1
  const w = watch(s, 8)
  assert.ok(s.now().speed > 8 && w.roll < 4)
  whole(s, 'from the shelf')
})

test('the captain gets out onto the ship, within reach of the helm', () => {
  const s = afloat()
  run(s.sim, 2)
  s.sim.vehicles.vacate(s.sim.vehicles.machineOf(s.seat)!)
  s.sim.character.stand()
  run(s.sim, 3)
  const { pos } = s.sim.character,
    helm = s.sim.build.worldPose(s.seat.links[0]).pos
  say('on deck', { reach: pos.distanceTo(helm), 'over the helm': pos.y - helm.y, studs: (pos.x - helm.x) / STUD })
  assert.ok(pos.distanceTo(helm) < 3.2 && Math.abs(pos.y - helm.y) < 1.4)
})

// The shader shows bare metal wherever the fourth channel of a piece's color is below 1.
test('worn edges are marked on the ship and on what stands on the casting floor, and on no other piece', async () => {
  Object.assign(globalThis, { self: globalThis })
  const dir = new URL('../public/assets/parts/', import.meta.url),
    loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    worn = new Map<string, number>()
  let seen = 0
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.glb')) continue
    const { buffer, byteOffset, byteLength } = readFileSync(new URL(f, dir)),
      { scene } = await loader.parseAsync(buffer.slice(byteOffset, byteOffset + byteLength), '')
    scene.traverse(o => {
      if (!(o as Mesh).isMesh) return
      const c = (o as Mesh).geometry.getAttribute('color')
      assert.equal(c.itemSize, 4, `${f} keeps a fourth channel`)
      for (let i = 0; i < c.count; i++) if (c.getW(i) < 1) worn.set(f, (worn.get(f) ?? 0) + 1)
      seen += c.count
    })
  }
  const all = [...worn.values()].reduce((a, b) => a + b, 0)
  console.log(`  ${all} of ${seen} vertices are worn, in ${worn.size} pieces`)
  const names = [...worn.keys()].map(f => f.replace('.glb', '')),
    floor = CASTING.map(d => d.id),
    ship = names.filter(n => !floor.includes(n))
  assert.ok(ship.length > 15 && ship.every(n => n.startsWith('ironclad-')), ship.join())
  assert.deepEqual(
    names.filter(n => floor.includes(n)).sort(),
    floor.sort(),
    'every piece of the casting floor has them',
  )
})

// On cloth the same channel says how far it may move, so cloth must not read it as wear.
test('no cloth is shaded as worn metal', () => {
  const set = partMaterials({ plastic: new Texture() } as Assets)
  for (const [name, m] of Object.entries(set)) {
    if (!(m instanceof MeshPhysicalMaterial) || !m.userData.edit) continue
    const s = { uniforms: {}, vertexShader: '#include <color_vertex>', fragmentShader: '' }
    m.userData.edit(s)
    if (!s.vertexShader.includes('vWorn = ')) continue
    assert.equal(s.vertexShader.includes('color.a) * 1.34'), !isCloth(name), name)
  }
})
