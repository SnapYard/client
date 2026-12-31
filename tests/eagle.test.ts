import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Eagle } from '../src/core/eagle.ts'
import { GLIDERS } from '../src/core/glider.ts'
import { checkIsland, HOME, ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'

await RAPIER.init()
const run = (sim: Sim, seconds: number, each?: (t: number) => void) => {
  for (let i = 0; i < seconds * 120; i++) {
    sim.step()
    each?.(i / 120)
  }
}
const ground = (sim: Sim, p: Vector3) => Math.max(0, sim.terrain.heightAt(p.x, p.z))
/** A world with the figure dropped onto the eagle, this far right of and behind its middle. */
function aboard(x = 0, z = 0, terrain = new Terrain()) {
  const sim = new Sim(RAPIER, terrain),
    e = sim.eagles.list[0],
    c = sim.character
  run(sim, 4)
  c.teleport(new Vector3(x, 3.2, z).applyQuaternion(e.quat).add(e.pos))
  c.vel.copy(e.vel)
  for (let i = 0; i < 240 && !c.roost; i++) sim.step()
  return { sim, e, c }
}
const settle = (sim: Sim, on: Partial<Sim['input']>) =>
  Object.assign(sim.input, { x: 0, y: 0, z: 0, steer: 0, pitch: 0, jump: false, run: false }, on)

test('the eagle goes around and around, high over the land, and passes near the building platform', () => {
  const terrain = new Terrain(),
    e = new Eagle(terrain, terrain.island.eagles![0].path)
  let low = 99,
    high = 0,
    wide = 0,
    yard = 999,
    passes = 0,
    was = 999,
    jerk = 0
  const last = e.vel.clone()
  for (let i = 0; i < 240 * 120; i++) {
    e.step(1 / 120)
    if (i % 6) continue
    if (i > 600) {
      low = Math.min(low, e.pos.y - Math.max(0, terrain.heightAt(e.pos.x, e.pos.z)))
      jerk = Math.max(jerk, last.distanceTo(e.vel))
    }
    last.copy(e.vel)
    high = Math.max(high, e.pos.y)
    wide = Math.max(wide, Math.abs(e.pos.x), Math.abs(e.pos.z))
    const d = Math.hypot(e.pos.x, e.pos.z)
    yard = Math.min(yard, d)
    if (d < 25 && was >= 25) passes++
    was = d
  }
  assert.ok(low > 11, `as low as ${low.toFixed(1)} m`)
  assert.ok(high < 100 && wide < 230)
  assert.ok(yard < 20 && passes >= 2, `${passes} passes, nearest ${yard.toFixed(0)} m`)
  assert.ok(jerk < 1.5, `jolts by ${jerk.toFixed(2)} m/s`)
})
test('you land on its back by coming down on it, or scramble in from a wing', () => {
  for (const [x, z] of [
    [0, 0],
    [-1, 2.5],
    [5, 0.5],
    [-6, 0],
  ]) {
    const { sim, e, c } = aboard(x, z)
    assert.ok(c.roost?.eagle === e, `at ${x}, ${z}`)
    run(sim, 2.5)
    assert.ok(c.roost && Math.abs(c.roost.x) < 1.6, `stays on from ${x}`)
    assert.ok(c.pos.distanceTo(e.pos) < 4.5)
  }
  const under = aboard(0, 0),
    { sim, e, c } = under
  c.teleport(new Vector3(0, -4, 0).add(e.pos))
  c.vel.set(0, 12, 0)
  run(sim, 0.6)
  assert.ok(!c.roost, 'not from below')
  const miss = aboard(11, 0)
  assert.ok(!miss.c.roost, 'nor past the wing')
})
for (const [kind, up, behind] of [
  ['delta', 12, 30],
  ['delta', 4, 25],
  ['ray', 14, 45],
  ['kite', 8, 20],
  ['dune', 10, 30],
  ['leaf', 6, 25],
  ['parasol', 8, 15],
] as const)
  test(`a ${kind} glider can catch it from ${up} m up and ${behind} m behind`, () => {
    const sim = new Sim(RAPIER, new Terrain()),
      e = sim.eagles.list[0],
      c = sim.character
    run(sim, 6)
    // From behind and above, steering for it as a player would.
    c.teleport(new Vector3(-6, up, behind).applyQuaternion(e.quat).add(e.pos))
    c.vel.set(0, -2, 0)
    run(sim, 0.1)
    assert.ok(c.glide(GLIDERS[kind]), `opens: grounded ${c.grounded}, ${c.pos.y.toFixed(0)} up`)
    c.yaw = e.yaw
    let t = 0
    for (; t < 30 * 120 && !c.roost; t++) {
      const d = e.pos.clone().sub(c.pos),
        flat = Math.hypot(d.x, d.z),
        off = Math.atan2(-d.x, -d.z) - c.yaw,
        turn = Math.atan2(Math.sin(off), Math.cos(off)),
        over = -d.y - 1.6
      if (c.gliding) settle(sim, { steer: Math.max(-1, Math.min(1, -turn * 3)), pitch: over > 3 + flat * 0.3 ? 1 : 0 })
      if (c.gliding && flat < 3 && over < 6) c.gliding = false
      else if (!c.gliding && over < -2) c.glide(GLIDERS[kind])
      sim.step()
    }
    assert.ok(
      c.roost,
      `after ${(t / 120).toFixed(0)} s, ${c.pos.distanceTo(e.pos).toFixed(1)} m away, gliding ${c.gliding}, grounded ${c.grounded}`,
    )
  })
test('the rider steers, climbs, and trades height for speed', () => {
  const { sim, e, c } = aboard(0.4, 1)
  assert.ok(!e.rider)
  assert.ok(sim.eagles.mount(c))
  settle(sim, {})
  run(sim, 3)
  assert.ok(Math.abs(c.roost!.x) < 0.05 && c.roost!.z < -1.6, 'sits in the saddle')
  const y = e.pos.y
  run(sim, 3)
  assert.ok(Math.abs(e.pos.y - y) < 3 || e.pos.y > y, 'holds its height by itself')
  const yaw = e.yaw
  settle(sim, { steer: 1 })
  run(sim, 2)
  assert.ok(e.yaw < yaw - 0.9, 'right')
  assert.ok(new Vector3(1, 0, 0).applyQuaternion(e.quat).y < -0.4, 'leaning into it')
  const left = e.yaw
  settle(sim, { steer: -1 })
  run(sim, 3)
  assert.ok(e.yaw > left + 0.9, 'left')
  settle(sim, { pitch: -1 })
  const low = e.pos.y
  run(sim, 5)
  assert.ok(e.pos.y > low + 25, `climbs ${(e.pos.y - low).toFixed(0)} m in 5 s`)
  const top = e.pos.y
  settle(sim, { pitch: 1 })
  run(sim, 2.5)
  assert.ok(e.speed > 24, `dives at ${e.speed.toFixed(0)} m/s`)
  assert.ok(e.pos.y < top - 15)
  settle(sim, {})
  run(sim, 1)
  assert.ok(e.speed > 20, 'and keeps the speed a while')
  assert.ok(c.pos.distanceTo(e.pos) < 3, 'still aboard')
})
test('nobody can fly it into the ground, the mountain or off a single-island map', () => {
  // Without a destination across the strait, the original 250 m turn-back circle still applies.
  const { sim, e, c } = aboard(0, 0, new Terrain({ ...HOME, pier: undefined }))
  sim.eagles.mount(c)
  let least = 99,
    far = 0,
    tilt = 0
  // Straight at the mountain, nose down all the way, then on out to sea and up.
  run(sim, 40, t => {
    const off = Math.atan2(e.pos.x - 126, e.pos.z + 104) - e.yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off))
    settle(
      sim,
      t < 22
        ? { pitch: 1, run: true, steer: Math.max(-1, Math.min(1, -turn * 2)) }
        : { pitch: t < 30 ? 1 : -1, run: true },
    )
    least = Math.min(least, e.pos.y - ground(sim, e.pos))
    far = Math.max(far, Math.hypot(e.pos.x, e.pos.z))
    tilt = Math.max(tilt, Math.abs(e.bank))
  })
  assert.ok(least > 2.5, `nearest ${least.toFixed(1)} m`)
  assert.ok(far < 300, `went ${far.toFixed(0)} m out`)
  assert.ok(e.pos.y < 137)
  assert.ok(c.roost?.riding && tilt < 1.05)
})
test('the eagle clears the crater, turns back beyond the second island and can come home', () => {
  const { sim, e, c } = aboard()
  const v = sim.terrain.offshore[0]
  sim.eagles.mount(c)
  let away = Infinity,
    home = Infinity,
    far = 0,
    low = Infinity,
    returning = false,
    over = false
  run(sim, 74, t => {
    const x = returning ? 0 : v.x,
      z = returning ? 0 : v.z
    const angle = Math.atan2(e.pos.x - x, e.pos.z - z) - e.yaw
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
    const range = Math.hypot(e.pos.x, e.pos.z)
    away = Math.min(away, Math.hypot(e.pos.x - v.x, e.pos.z - v.z))
    far = Math.max(far, range)
    low = Math.min(low, e.pos.y - ground(sim, e.pos))
    if (away < 20) over = true
    if (over && range < far - 50) returning = true
    if (returning) home = Math.min(home, range)
    settle(sim, {
      pitch: t < 9 ? -0.31 : 0,
      run: true,
      steer: over && !returning ? 0 : Math.max(-1, Math.min(1, -turn * 2)),
    })
  })
  assert.ok(c.roost?.riding && low >= 2.59, 'stays safely above the mountain')
  assert.ok(away < 20, 'crosses the strait')
  const distance = Math.hypot(v.x, v.z)
  assert.ok(far > distance + 145 && far < distance + 220, 'turns back beyond the outer coast')
  assert.ok(home < 28, 'flies back to the starting island')
})

test('letting go, jumping off to glide, and walking off the side', () => {
  const { sim, e, c } = aboard()
  sim.eagles.mount(c)
  run(sim, 1)
  sim.eagles.release(c)
  run(sim, 1)
  assert.ok(c.roost && !e.rider, 'stands up')
  sim.eagles.mount(c)
  run(sim, 0.5)
  settle(sim, { jump: true })
  sim.step()
  settle(sim, {})
  assert.ok(!c.roost)
  run(sim, 0.7)
  assert.ok(!c.roost, 'does not land straight back on it')
  assert.ok(c.glide(GLIDERS.delta), 'the glider opens')
  run(sim, 1)
  assert.ok(c.gliding)
  const side = aboard()
  settle(side.sim, { x: Math.cos(side.e.yaw), z: -Math.sin(side.e.yaw) })
  run(side.sim, 1)
  assert.ok(!side.c.roost, 'walks off')
  for (let i = 0; i < 2400; i++) sim.step()
  assert.ok(e.pos.y - ground(sim, e.pos) > 9, 'and it goes back to its rounds')
})
test('it carries on along its way with somebody standing on it', () => {
  const { sim, e, c } = aboard()
  let low = 99
  const from = e.pos.clone()
  run(sim, 20, () => {
    low = Math.min(low, e.pos.y - ground(sim, e.pos))
  })
  assert.ok(
    c.roost && e.pos.distanceTo(from) > 90 && low > 11,
    `${e.pos.distanceTo(from).toFixed(0)} m on, ${low.toFixed(0)} m up`,
  )
})
test('islands without one have none', () => {
  assert.equal(new Sim(RAPIER, new Terrain('desert')).eagles.list.length, 0)
})

test('taking the reins while still out on a wing keeps you on', () => {
  for (const side of [-3, 3]) {
    const sim = new Sim(RAPIER, new Terrain('island')),
      c = sim.character,
      e = sim.eagles.list[0]
    for (let i = 0; i < 400 && !c.roost; i++) {
      c.teleport(new Vector3(side, 2.2, 0).applyQuaternion(e.quat).add(e.pos))
      c.vel.copy(e.vel)
      c.vel.y -= 4
      for (let k = 0; k < 40 && !c.roost; k++) sim.step()
    }
    assert.ok(c.roost && Math.abs(c.roost.x) > 1.5, `came down on the wing, ${c.roost?.x}`)
    assert.ok(sim.eagles.mount(c))
    for (let i = 0; i < 120; i++) sim.step()
    assert.ok(c.roost?.riding, 'still on')
  }
})
test('it gets around a path as far out as the checker allows', () => {
  const far = 169
  const path: [number, number, number][] = [
    [0, 60, 0],
    [far, 60, far],
    [far, 60, -far],
    [-far, 60, -far],
    [-far, 60, far],
  ]
  assert.deepEqual(checkIsland({ ...ISLANDS[0], eagles: [{ path }] }), [])
  const e = new Eagle(new Terrain(), path),
    near = path.map(() => Infinity)
  for (let i = 0; i < 300 * 120; i++) {
    e.step(1 / 120)
    path.forEach(([x, , z], n) => {
      near[n] = Math.min(near[n], Math.hypot(e.pos.x - x, e.pos.z - z))
    })
  }
  assert.ok(Math.max(...near) < 17, near.map(v => v.toFixed(0)).join())
})
