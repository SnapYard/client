import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { bite } from '../src/core/rider.ts'
import { GLIDERS } from '../src/core/glider.ts'
import { SLOTS } from '../src/core/look.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { GIRTH } from '../src/core/worm-body.ts'
import type { Worm } from '../src/core/worms.ts'
import { run } from './help.ts'

await RAPIER.init()
const steer = (sim: Sim, x: number, p = 0) => {
  sim.input.steer = x
  sim.input.pitch = p
}
/** Runs until a worm is well up, and drops the figure on it this far behind the head. */
function aboard(back: number) {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    all = sim.worms.list
  let w = all[0],
    n = 0
  const open = (w: Worm) => {
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9])
      for (const d of [15, 30, 45])
        if (!sim.terrain.isSoft(w.head.x - Math.sin(w.yaw + a) * d, w.head.z - Math.cos(w.yaw + a) * d)) return false
    return true
  }
  const ready = () => all.find(o => o.out >= back + 25 && open(o))
  while (!ready() && n++ < 90000) sim.worms.step(1 / 120, [], sim.character)
  w = ready()!
  assert.ok(n < 90000, 'found open sand')
  const p = w.at(w.s - back, new Vector3())
  p.y += GIRTH + 3
  sim.character.teleport(p)
  for (let i = 0; i < 120 && !sim.character.perch; i++) {
    w.at(w.s - back, p)
    sim.character.pos.x = p.x
    sim.character.pos.z = p.z
    sim.character.vel.x = sim.character.vel.z = 0
    sim.step()
  }
  return { sim, w, c: sim.character }
}
test('every glider in the wardrobe flies, each its own way', () => {
  assert.deepEqual(
    SLOTS.find(s => s.id === 'glider')!
      .items.map(i => i.id)
      .sort(),
    Object.keys(GLIDERS).sort(),
  )
  const seen = new Set<string>()
  for (const [id, g] of Object.entries(GLIDERS)) {
    const sim = new Sim(RAPIER, new Terrain('desert')),
      c = sim.character
    assert.ok(!c.glide(g), 'not from the ground')
    c.teleport(new Vector3(0, 32, 0))
    run(sim, 1)
    const fall = c.vel.y
    assert.ok(fall < -10 && c.glide(g))
    run(sim, 2.5)
    const y = c.pos.y,
      x = c.pos.x,
      z = c.pos.z
    run(sim, 3)
    const far = Math.hypot(c.pos.x - x, c.pos.z - z),
      down = y - c.pos.y
    seen.add(`${far.toFixed(0)} ${down.toFixed(0)}`)
    assert.ok(Math.abs(far - g.speed * 3) < 2 && Math.abs(down - g.sink * 3) < 1, `${id} ${far} ${down}`)
    const yaw = c.yaw
    steer(sim, 1)
    run(sim, 1)
    assert.ok(c.yaw < yaw - 0.5, 'right turns right')
    steer(sim, 0)
    let hit = 0
    for (let i = 0; i < 120 * 90 && !hit && !c.swimming; i++) {
      sim.step()
      hit = c.landed
    }
    assert.ok(!c.gliding && hit < 6, `${id} lands softly at ${hit}`)
  }
  assert.ok(seen.size >= 4)
})
test('you can land on a worm, walk to the front, and only ride from there', () => {
  const { sim, w, c } = aboard(45)
  assert.ok(c.perch && c.perch.worm === w, 'landed')
  assert.ok(!sim.worms.mount(c), 'too far back')
  for (let i = 0; i < 120 * 12 && c.perch && c.perch.back > 15; i++) {
    w.wait = Math.max(w.wait, 5)
    sim.input.x = -Math.sin(c.perch.heading)
    sim.input.z = -Math.cos(c.perch.heading)
    sim.input.run = true
    sim.step()
  }
  sim.input.x = sim.input.z = 0
  assert.ok(c.perch && sim.worms.mount(c), 'rides from the front')
  run(sim, 3)
  assert.ok(c.perch!.since > 0.5, 'fired')
  const d = w.at(w.s - c.perch!.back, new Vector3()).distanceTo(c.pos)
  assert.ok(Math.abs(d - GIRTH) < 0.5, `stands on the hide at ${d}`)
})
test('riding starts where you stand, with a harpoon in the hide just ahead on each side', () => {
  for (const back of [2, 11, 21]) {
    const { sim, w, c } = aboard(back),
      p = c.perch!
    run(sim, 0.2)
    const b = p.back,
      a = p.angle
    assert.ok(sim.worms.mount(c))
    steer(sim, 0.4)
    run(sim, 1.5)
    assert.ok(
      c.perch === p && p.since > 1.4 && Math.abs(p.back - b) < 1e-6 && Math.abs(p.angle - a) < 1e-6,
      `slid from ${b} to ${p.back}`,
    )
    const [l, r] = [-1, 1].map(s => bite(p, s, w.s, new Vector3())),
      mid = w.at(w.s - p.back + 3.6, new Vector3())
    for (const t of [l, r]) {
      const d = t.distanceTo(c.pos)
      assert.ok(d > 1.9 && d < 5.5, `${d.toFixed(1)} m from the feet`)
      assert.ok(Math.abs(t.distanceTo(mid) - GIRTH) < 0.8, 'in the hide')
    }
    assert.ok(l.distanceTo(r) > 2.5)
  }
})
test('hauling a rope turns the worm that way, and it keeps to the sand', () => {
  const path = (x: number) => {
    const { sim, w, c } = aboard(8)
    assert.ok(sim.worms.mount(c))
    const yaw = w.yaw
    steer(sim, x)
    run(sim, 1.6)
    return w.yaw - yaw
  }
  const [l, r] = [path(-1), path(1)]
  console.log(`  left ${l.toFixed(2)}, right ${r.toFixed(2)} rad in 1.6 s`)
  assert.ok(l > 0.4 && r < -0.4)
  const { sim, w, c } = aboard(8)
  sim.worms.mount(c)
  let hard = 0,
    n = 0,
    on = 0,
    jump = 0,
    obeyed = 0,
    asked = 0,
    was = w.yaw
  const last = c.pos.clone(),
    p = new Vector3()
  let end = ''
  run(sim, 90, t => {
    if (!c.perch && !end)
      end = `${t.toFixed(1)} s: worm ${w.out < 0 ? 'down' : 'up'} at ${w.head.x.toFixed(0)},${w.head.z.toFixed(0)}, figure ${(c.pos.y - sim.terrain.heightAt(c.pos.x, c.pos.z)).toFixed(1)} m up, speed ${c.vel.length().toFixed(0)}`
    steer(sim, Math.sin(t * 0.37) + Math.sin(t * 0.11) > 0.4 ? 1 : Math.sin(t * 0.37) < -0.3 ? -1 : 0)
    if (c.perch) {
      on++
      jump = Math.max(jump, c.pos.distanceTo(last))
    }
    last.copy(c.pos)
    if (c.perch && Math.abs(w.pull) > 0.5) {
      asked++
      if ((w.yaw - was) * w.pull < 0) obeyed++
    }
    was = w.yaw
    w.at(w.s, p)
    if (p.y - sim.terrain.heightAt(p.x, p.z) > -GIRTH + 1) {
      n++
      if (!sim.terrain.isSoft(p.x, p.z)) hard++
    }
  })
  console.log(
    `  rode for ${(on / 120).toFixed(0)} of 90 s, head off the sand ${hard}/${n}, biggest step ${jump.toFixed(2)} m, ${end} obeyed ${((obeyed / asked) * 100).toFixed(0)}%`,
  )
  assert.ok(on > 120 * 40 && hard === 0 && jump < 0.45)
})
test('jumping off a ride leaves room to open a glider', () => {
  const { sim, c } = aboard(8)
  sim.worms.mount(c)
  run(sim, 1)
  sim.input.jump = true
  sim.step()
  sim.input.jump = false
  assert.ok(!c.perch)
  run(sim, 0.6)
  assert.ok(c.glide(GLIDERS.delta))
  run(sim, 1)
  assert.ok(c.gliding && !c.perch)
})
export type { Worm }
