// The drum promises a real worm, a clear runway and another try from the sand.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GLIDERS } from '../src/core/glider.ts'
import { CALL, clearRun } from '../src/core/lookout.ts'
import { NEAR } from '../src/core/rider.ts'
import { CRUISE } from '../src/core/worm-body.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'
import { world } from './worlds.ts'

function outpost() {
  const sim = new Sim(RAPIER, new Terrain('desert'))
  return { sim, l: sim.worms.lookout!, c: sim.character }
}

function waitFor(sim: Sim, when: () => boolean, seconds: number, what: string) {
  for (let i = 0; i < seconds * 120 && !when(); i++) sim.step()
  assert.ok(when(), what + ' at ' + sim.character.pos.toArray().join(', '))
}

test('only a free local worm answers, crossing at full speed even when nobody jumps', () => {
  const { sim, l } = outpost(),
    [a, b, c] = sim.worms.list
  assert.ok(clearRun(sim.terrain, l.base))
  a.rider = 0 // standing on a worm without steering counts too
  b.homing = true
  c.roped = true
  assert.ok(l.beat())
  c.roped = false
  assert.equal(l.beat(), '')
  assert.equal(l.called, c)
  assert.ok(l.beat(), 'the second person cannot call another worm')
  assert.equal(a.call, CALL.free)
  assert.equal(b.call, CALL.free)
  const heard: string[] = []
  sim.worms.listeners.push((what, w) => {
    if (w === c) heard.push(what)
  })
  waitFor(sim, () => c.call === CALL.rising, 18, 'the worm breached')
  assert.ok(heard.includes('breach'))
  const start = c.s
  let green = 0
  for (let i = 0; l.called && i < 120 * 16; i++) {
    assert.equal(c.speed, CRUISE)
    if (l.signal(GLIDERS.delta) === 'go') green++
    sim.step()
  }
  assert.ok(!l.called && c.s - start > 155 && c.speed === CRUISE)
  assert.ok(green > 120 && green < 240, 'a brief green window, no waiting at the line')
  sim.physics.free()
})

test('every glider can reach the back from a running jump, with or without holding forward', () => {
  const { sim, l, c } = outpost()
  for (const [i, [name, wing]] of Object.entries(GLIDERS).entries()) {
    if (!l.called) assert.equal(l.beat(), '')
    waitFor(sim, () => l.signal(wing) === 'go', 24, 'green for ' + name)
    const w = l.called!
    c.teleport(
      l.line
        .clone()
        .setZ(l.line.z - 3)
        .setY(l.line.y + 0.13),
    )
    sim.input.z = 0
    // Some take the first cue. Others set off in the last few frames of green.
    const late = i % 3 === 0
    run(sim, late ? 1.43 : 0.26)
    assert.equal(l.signal(wing), 'go')
    sim.input.z = 1
    waitFor(sim, () => c.pos.z >= l.line.z - 0.35, 2, 'walk up to the line')
    sim.input.jump = true
    sim.step()
    sim.input.jump = false
    waitFor(sim, () => c.canGlide, 0.5, 'room to open ' + name)
    run(sim, 0.16)
    assert.ok(c.glide(wing))
    sim.input.pitch = sim.input.z = i % 2
    waitFor(sim, () => !!c.perch, 8, name + ' landed')
    assert.equal(c.perch?.worm, w)
    assert.ok(!c.perch!.riding)
    assert.equal(w.speed, CRUISE)
    sim.input.pitch = sim.input.z = 0
    const landed = sim.time
    run(sim, 3)
    assert.ok(!l.called && w.speed === CRUISE, 'the pass has ended without slowing down')
    if (late) {
      assert.ok(!sim.worms.mount(c), 'too far back to fire yet')
      sim.input.x = 1
      waitFor(sim, () => c.perch!.back <= NEAR - 4, 4, 'walk up to the front')
      sim.input.x = 0
    }
    run(sim, 1)
    assert.ok(sim.worms.mount(c))
    sim.step()
    assert.ok(!l.called && w.roped && w.speed === CRUISE)
    const fired = sim.time
    waitFor(sim, () => sim.courses.run?.next === 1, 6, name + ' started the race without turning')
    assert.ok(sim.time - landed > 8 && sim.time - fired > 0.65, 'time to react, walk and aim before the arch')
    assert.equal(w.speed, CRUISE)
    sim.input.pitch = sim.input.z = 0
    c.teleport(l.line.clone().setZ(l.line.z - 3))
    sim.step()
  }
  sim.physics.free()
})

test('the return lift can be boarded from the sand and walked off beside the drum', () => {
  const { sim, l, c } = outpost()
  run(sim, 6.8)
  c.teleport(
    l.lift
      .clone()
      .setZ(l.lift.z + 5)
      .setY(l.base.y + 0.3),
  )
  sim.input.z = -1
  run(sim, 3)
  assert.ok(c.pos.z > l.lift.z + 1.3, 'cannot walk under the rising hoist')
  waitFor(sim, () => c.pos.z <= l.lift.z + 0.35, 8, 'step on at the bottom')
  sim.input.z = 0
  run(sim, 0.25)
  waitFor(
    sim,
    () => {
      assert.ok(Math.abs(c.pos.y - l.lift.y) < 0.06 && c.grounded, 'feet ride the hoist')
      return c.pos.y >= l.line.y
    },
    9,
    'up to the deck',
  )
  sim.input.z = -1
  waitFor(sim, () => l.atDrum(c.pos), 3, 'step off the top and walk to the drum')
  sim.physics.free()
})

test('a friend can call, a latecomer sees the same landing, and the host yields to the rider', async () => {
  const {
    h,
    players: [g],
    ask,
    join,
    run,
  } = await world(1, 'desert')
  const l = h.sim.worms.lookout!,
    guest = g.sim.worms.lookout!
  assert.ok(await ask(g, { do: 'drum' }))
  g.sim.character.teleport(l.drum.clone().setX(l.drum.x + 2.4))
  run(0.5)
  assert.equal(await ask(g, { do: 'drum' }), '')
  assert.ok(l.called && guest.called)
  for (let i = 0; i < 190 && l.called.call === CALL.coming; i++) run(0.1)
  const late = await join('Dee')
  const w = late.sim.worms.lookout!.called!,
    c = g.sim.character
  assert.equal(w.call, CALL.rising)
  assert.ok(l.called.head.distanceTo(w.head) < 2.2)
  c.teleport(
    guest.line
      .clone()
      .setY(guest.line.y + 0.1)
      .setZ(guest.line.z - 3),
  )
  for (let i = 0; i < 110 && guest.signal(GLIDERS.delta) !== 'go'; i++) run(0.1)
  assert.equal(guest.signal(GLIDERS.delta), 'go')
  assert.equal(l.signal(GLIDERS.delta), 'go')
  assert.equal(w.call, CALL.ready)
  g.sim.input.z = 1
  run(0.68)
  g.sim.input.jump = true
  run(0.1)
  g.sim.input.jump = false
  run(0.15)
  assert.ok(c.glide(GLIDERS.delta))
  g.sim.input.z = 0
  for (let i = 0; i < 65 && !c.perch; i++) run(0.1)
  assert.ok(c.perch && g.sim.worms.mount(c), 'the guest landed and fired the harpoons')
  run(0.6)
  assert.ok(!l.called && !guest.called && !w.call)
  assert.ok(h.sim.worms.list.some(o => o.roped && o.speed === CRUISE))
  run(9.4)
  assert.equal(g.sim.courses.run?.next, 1)
})
