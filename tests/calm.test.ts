// The sea comes in at the door of a building and lies down inside, for what floats in it and for what is drawn of it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Texture, Vector3, type Material } from 'three'
import { boatKit, waterline } from '../src/core/boatyard.ts'
import { calmAt, INWARD, NO_ROOFS, roofsOf, type Roof } from '../src/core/calm.ts'
import { Plan } from '../src/core/kit.ts'
import { alignKit } from '../src/core/showroom.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { headroom, roomsOf } from '../src/core/terrain/rooms.ts'
import { WATER_LEVEL, waterHeight } from '../src/core/water.ts'
import { waterMaterial } from '../src/render/world/ocean.ts'
import { run } from './help.ts'

await RAPIER.init()
const land = new Terrain('island'),
  volcano = land.offshore.find(o => o.spec.id === 'volcano-island')!
/** A hall far out at sea that opens to each side in turn, with a second room behind it. No file has these. */
const boathouse = (entrance: 'north' | 'south' | 'east' | 'west') => {
  const [x, z] = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] }[entrance],
    wide = x ? ([20, 9, 12] as const) : ([12, 9, 20] as const),
    room = (id: string, n: number) => ({
      id,
      at: [x * 20 * n, 0, z * 20 * n] as [number, number, number],
      size: [...wide] as [number, number, number],
      entrance,
      sound: 'stone-hall',
    })
  return roofsOf(
    roomsOf([
      { x: -400, z: 390, spec: { id: 'boathouse', rooms: [room('front', 0), room('back', 1)] } },
    ] as unknown as Parameters<typeof roomsOf>[0]),
  )
}
/** The most that the water leaves its level there within two minutes. */
const lively = (x: number, z: number, roofs: readonly Roof[]) => {
  let most = 0
  for (let t = 0; t < 120; t += 0.1) most = Math.max(most, Math.abs(waterHeight(x, z, t, roofs) - WATER_LEVEL))
  return most
}

test('the hall and the dock of the forge lie still, and the sea outside is as it was', () => {
  const { roofs } = land,
    at = (x: number, z: number) => [volcano.x + x, volcano.z + z] as const
  assert.equal(roofs.length, 2, 'both rooms have the sea in them')
  for (const [name, x, z] of [
    ['hall', 72, 3.5],
    ['between hall and dock', 60.9, 3.5],
    ['berth', 48.3, 3.5],
  ] as const) {
    const most = lively(...at(x, z), roofs),
      was = lively(...at(x, z), NO_ROOFS)
    console.log(`  ${name}: ${most.toFixed(3)} m, and ${was.toFixed(3)} m without a roof`)
    assert.ok(most > 0.005 && most < 0.02 && was > 0.3)
  }
  for (const [x, z] of [at(90, 3.5), at(125, 3.5), at(72, 40), [0, 250], [-300, -300]])
    for (let t = 0; t < 30; t += 0.7) assert.equal(waterHeight(x, z, t, roofs), waterHeight(x, z, t, NO_ROOFS))
  assert.deepEqual(new Terrain('desert').roofs, [], 'a dry world has none')
})

test('the swell dies away over the first meters, whichever side the entrance is on, and nowhere at a line', () => {
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const roofs = boathouse(side),
      [front, back] = roofs,
      on = (meters: number) => [
        front.x + front.out[0] * (front.reach - meters),
        front.z + front.out[1] * (front.reach - meters),
      ]
    assert.ok(back.inner && !front.inner)
    let last = 0
    for (let meters = -5; meters < 38; meters += 0.05) {
      const [x, z] = on(meters),
        calm = calmAt(roofs, x, z)
      assert.ok(calm >= last - 1e-9, `${side}: it only gets calmer, ${meters} m in`)
      assert.ok(calm - last < 0.012, `${side}: a step ${meters} m in`)
      last = calm
    }
    assert.equal(calmAt(roofs, ...(on(0) as [number, number])), 0)
    assert.equal(calmAt(roofs, ...(on(INWARD) as [number, number])), 1)
    // Never a step anywhere around the building, walls included.
    let most = 0
    for (let a = -50; a <= 50; a += 0.37)
      for (let b = -50; b <= 50; b += 0.37) {
        const x = front.x + a,
          z = front.z + b,
          here = calmAt(roofs, x, z)
        most = Math.max(most, Math.abs(calmAt(roofs, x + 0.05, z) - here), Math.abs(calmAt(roofs, x, z + 0.05) - here))
      }
    assert.ok(most < 0.06, `${side}: ${most} in 5 cm`)
  }
})

/** Works out the height that the shader gives a place, from the shader's own text. */
function drawn(roofs: readonly Roof[]) {
  const m: Material = waterMaterial(new Texture(), new Texture(), { value: 0 }, undefined, roofs),
    s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '' }
  ;(m.userData.edit as (s: object) => void)(s)
  const from = s.vertexShader.indexOf('float fade'),
    body = s.vertexShader
      .slice(from, s.vertexShader.indexOf('transformed.y'))
      .replace('vec3 swell=vec3(0.);', 'let swell={x:0,y:0,z:0};')
      .replace(/\bfloat /g, 'let ')
  assert.ok(from > 0 && !/\bvec\d/.test(body), 'plain arithmetic, which this can read')
  const work = new Function(
    'xz',
    'uTime',
    `const {sin,cos,abs,max}=Math, cameraPosition={xz},
      smoothstep=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)},
      dot=(a,b)=>a.x*b.x+a.y*b.y, distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    ${body}
    return swell.y`,
  ) as (xz: { x: number; y: number }, t: number) => number
  return (x: number, z: number, t: number) => WATER_LEVEL + work({ x, y: z }, t)
}
test('what is drawn is as high as what floats feels, inside, outside and between', () => {
  for (const roofs of [land.roofs, boathouse('north'), boathouse('west'), NO_ROOFS]) {
    const draw = drawn(roofs),
      middle = roofs[0] ?? { x: 300, z: 300 }
    let most = 0,
      calm = 0
    for (let n = 0; n < 6000; n++) {
      const x = middle.x + (((n * 0.754877) % 1) - 0.5) * 90,
        z = middle.z + (((n * 0.56984) % 1) - 0.5) * 90,
        t = (n * 0.37) % 400
      most = Math.max(most, Math.abs(draw(x, z, t) - waterHeight(x, z, t, roofs)))
      if (calmAt(roofs, x, z) > 0) calm++
    }
    assert.ok(most < 2e-4, `they differ by ${most} m`)
    assert.ok(!roofs.length || calm > 300)
  }
})

test('a ship, a skiff and a swimmer hardly move indoors, and still ride the waves outside', () => {
  const heave = (x: number, boat: boolean) => {
    const sim = new Sim(RAPIER, new Terrain('island')),
      at = new Vector3(volcano.x + x, 0.2, volcano.z + 3.5)
    sim.terrain.ensure(at.x, at.z, 50)
    sim.character.teleport(at)
    let height = () => sim.character.pos.y
    if (boat) {
      sim.character.teleport(
        at
          .clone()
          .setZ(at.z - 10)
          .setY(2),
      )
      const kit = boatKit(sim, 'launch')!,
        plan = new Plan(kit, alignKit(kit, Math.PI / 2)),
        seat = sim.build.stamp(plan, at.setY(waterline(plan))).find(p => p.def.seat)!
      sim.build.release(seat.links[0])
      height = () => sim.build.worldPose(seat.links[0]).pos.y
    }
    run(sim, 5)
    let low = Infinity,
      high = -Infinity
    run(sim, 25, () => {
      low = Math.min(low, height())
      high = Math.max(high, height())
    })
    return high - low
  }
  for (const boat of [true, false]) {
    const inside = heave(72, boat),
      outside = heave(125, boat)
    console.log(
      `  ${boat ? 'a skiff' : 'a swimmer'}: ${inside.toFixed(3)} m in the hall, ${outside.toFixed(3)} m at sea`,
    )
    assert.ok(inside < 0.05 && outside > 0.3)
  }
})

test('the view behind a boat keeps under what hangs from a roof, and is free again outside', () => {
  const at = (x: number, y: number, z = 3.5) => ({ x: volcano.x + x, y, z: volcano.z + z }),
    { rooms } = land
  assert.ok(headroom(rooms, at(72, 8)) < 11.7, 'under the beams of the hall, and the crown of its arch')
  assert.ok(headroom(rooms, at(48, 8)) > 8.9, 'over the masthead of the ship in the dock')
  assert.equal(headroom(rooms, at(72, 30)), Infinity, 'not for what is over the roof')
  assert.equal(headroom([], at(72, 8)), Infinity)
  // Out through the arch it opens up a little with every meter.
  let last = headroom(rooms, at(86, 8))
  for (let x = 86; x < 120; x += 0.1) {
    const now = headroom(rooms, at(x, 8))
    assert.ok(now >= last - 1e-9 && now - last < 0.08)
    last = now
  }
  assert.ok(last > 30)
})
