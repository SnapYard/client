import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { FOES } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { hearFight, sayFight } from '../src/net/battle.ts'
import { run } from './help.ts'

await RAPIER.init()

const field = () => new Sim(RAPIER, new Terrain('training-ground'))
test('warning fires precede the lift, first group and following gate, also for guests', () => {
  const sim = field(),
    b = sim.battle!,
    gates = b.entrances!.gates
  const guest = field().battle!
  assert.equal(gates.length, 4)
  b.start()
  assert.ok(gates.every(g => !g.open && !g.lit))
  run(sim, 2.51)
  assert.ok(gates[0].lit)
  assert.equal(gates[0].open, 0)
  run(sim, 1.25)
  assert.ok(gates[0].open > 0 && gates[0].open < 1)
  assert.equal(b.foes.length, 0)
  for (const remaining of [1.41, 0.42]) {
    const s = sayFight(b, true)
    hearFight(guest, s, false, id => guest.foes.find(f => f.id === id))
    gates.forEach((g, i) => {
      const seen = guest.entrances!.gates[i]
      assert.equal(g.lit, seen.lit)
      assert.ok(Math.abs(g.open - seen.open) < 0.001)
      assert.ok(Math.abs(g.grille.translation().y - seen.grille.translation().y) < 0.01)
    })
    run(sim, remaining)
  }
  assert.equal(gates[0].open, 1)
  assert.ok(gates[1].lit)
  assert.ok(b.foes.length)
  assert.ok(b.foes.every(f => f.pos.distanceTo(gates[0].position) < 12))
  b.end()
  run(sim, 2)
  assert.ok(gates.every(g => !g.open && !g.lit))
})

test('a skipped countdown never spawns through a closed gate', () => {
  const sim = field(),
    b = sim.battle!
  b.start()
  b.left = 0.01
  run(sim, 0.22)
  assert.equal(b.foes.length, 0)
  run(sim, 0.31)
  assert.ok(b.foes.length)
  assert.equal(b.entrances!.gates[0].open, 1)
})

test('physical iron, towers, practice targets, and a clear path even for a giant at every gate', () => {
  const sim = field(),
    b = sim.battle!
  const { radius, tall } = FOES.giant
  const solid = (p: { x: number; y: number; z: number }, shape: RAPIER.Shape) =>
    sim.physics.intersectionWithShape(p, { x: 0, y: 0, z: 0, w: 1 }, shape)
  const ball = new RAPIER.Ball(0.23)
  for (const gate of b.entrances!.gates) {
    const block = gate.world(0, 1.4, 0)
    assert.equal(solid(block, ball)?.handle, gate.grille.handle)
    assert.ok(solid(gate.world(8, 2, 0), ball))
    for (const p of gate.props) {
      const h = p.kind === 'target' ? 2.18 : p.kind === 'rail' ? 0.71 : 0.36
      assert.ok(solid(gate.world(p.x, p.y + h, p.z), ball), p.kind)
    }
    gate.set(1, true)
    assert.equal(solid(block, ball), null)
    const giant = new RAPIER.Capsule(tall / 2 - radius, radius)
    for (let i = -6; i <= 9; i++) {
      const p = gate.world(0, 0, i)
      p.y = sim.terrain.heightAt(p.x, p.z) + tall / 2 + 0.05
      assert.ok(!solid(p, giant), 'a giant fits at ' + gate.position.toArray() + ' step ' + i)
    }
    b.heroes[0].pos.copy(gate.position)
    gate.step(b, 0.8, Infinity)
    assert.equal(gate.open, 1)
    b.heroes[0].pos.copy(b.entrances!.center)
    gate.step(b, 2, Infinity)
    assert.equal(gate.open, 0)
  }
})

test('giants walk through every entrance from behind a closed shutter', () => {
  const sim = field(),
    b = sim.battle!
  for (const [i, gate] of b.entrances!.gates.entries()) {
    b.start()
    b.round = i
    b.go('rest', 0.5)
    b.go('wave')
    b.coming = ['giant']
    run(sim, 0.3)
    assert.equal(b.foes.length, 0)
    run(sim, 4.7)
    const f = b.foes[0]
    assert.equal(f.foe?.id, 'giant')
    const along =
      (f.pos.x - gate.position.x) * Math.sin(gate.angle) + (f.pos.z - gate.position.z) * Math.cos(gate.angle)
    assert.ok(along > 5, 'giant clears gate ' + i)
    b.end()
  }
})

test('other battles retain their own gates and victory conditions', () => {
  assert.equal(new Sim(RAPIER, new Terrain('beacon-keep')).battle!.entrances, null)
  assert.equal(new Sim(RAPIER, new Terrain('four-forts')).battle!.entrances, null)
})
