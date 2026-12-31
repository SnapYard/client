// Count the two hits at the tips themselves. Pulling a rope back should never make a third.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three'
import { CALL } from '../src/core/lookout.ts'
import type { Game } from '../src/game/game.ts'
import { Breach } from '../src/render/breach.ts'
import { bow, brace, caught, tug } from '../src/render/tension.ts'
import { type Person } from '../src/core/character.ts'
import { FLIGHT, type Perch } from '../src/core/rider.ts'
import type { Sim } from '../src/core/sim.ts'
import { CRUISE } from '../src/core/worm-body.ts'
import type { Worm } from '../src/core/worms.ts'
import type { Assets } from '../src/render/assets.ts'
import type { Effects } from '../src/render/effects.ts'
import type { Figure } from '../src/render/figure.ts'
import { Harpoons } from '../src/render/harpoons.ts'

function lines() {
  const scene = new Scene(),
    gear = new Harpoons({ wardrobe: new Map() } as unknown as Assets, scene),
    sim = { alpha: 1 } as Sim,
    strikes: number[] = [],
    mark = (tip: Vector3) => strikes.push(Math.sign(tip.x)),
    effects = { strike: mark } as unknown as Effects,
    figure = { muzzle: (side: number, p: Vector3) => p.set(side * 0.3, 8, 0) } as unknown as Figure,
    worm = { speed: CRUISE, pull: 0, s: 10, s0: 10, at: (s: number, p: Vector3) => p.set(0, 0, -s) } as unknown as Worm,
    perch = { worm, since: 0, riding: true, back: 10, angle: 0, heading: 0 }
  const draw = (age: number) => {
    perch.since = age
    gear.update({ perch: age < 0 ? null : perch } as Person, sim, figure, effects, 1 / 60)
  }
  return { strikes, draw, scene }
}
test('the left rope catches first, the right 90 ms later, once each', () => {
  const { draw, strikes, scene } = lines()
  draw(0.1)
  draw(FLIGHT - 0.001)
  assert.deepEqual(strikes, [])
  draw(FLIGHT + 0.001)
  assert.deepEqual(strikes, [-1])
  draw(FLIGHT + 0.08)
  assert.deepEqual(strikes, [-1])
  draw(FLIGHT + 0.1)
  draw(2)
  assert.deepEqual(strikes, [-1, 1])
  for (let i = 0; i < 24; i++) draw(-1)
  assert.ok(scene.children.every(m => !m.visible))
  draw(0.1)
  draw(FLIGHT + 0.02)
  draw(-1)
  draw(-1)
  assert.deepEqual(strikes, [-1, 1, -1])
})
test('a late spectator sees taut ropes without a fresh hit', () => {
  const { draw, strikes, scene } = lines()
  draw(8)
  assert.ok(scene.children[0].visible)
  assert.deepEqual(strikes, [])
})

test('a taut line stays anchored on both ends, settles and slackens only on the outside of a turn', () => {
  for (let i = 0; i < 120; i++) {
    const t = i / 120,
      age = caught(t, 1)
    assert.equal(bow(0, age, 4, 0), 0)
    assert.equal(bow(1, age, 4, 0), 0)
    if (t < FLIGHT + 0.09 || t > 0.74) assert.equal(brace(t), 0)
    assert.ok(brace(t) >= 0 && brace(t) <= 1)
  }
  assert.ok(tug(caught(FLIGHT + 0.05, -1)) > 0.9)
  assert.equal(tug(caught(FLIGHT + 0.05, 1)), 0)
  assert.ok(bow(0.5, -0.1, 4, 0) < bow(0.5, 1, 4, 0) - 0.3)
  assert.ok(bow(0.5, 1, 4, -1) < bow(0.5, 1, 4, 1) - 0.3)
  assert.ok(brace(0.49) > 0.9)
})

function rising() {
  const head = new Vector3(-99, -11, 102),
    worm = {
      head,
      call: Number(CALL.rising),
      s0: 0,
      s: 0,
      out: 0,
      at(s: number, to: Vector3) {
        return to.copy(head).add(new Vector3(s, 0, 0))
      },
    },
    line = new Vector3(8.75, 23.1, 69.63),
    lookout = { called: worm, line, base: new Vector3(8.75, 2.94, 56) },
    sim = { worms: { lookout }, alpha: 1, terrain: { heightAt: () => 0 } } as unknown as Sim
  return { head, worm, line, sim }
}

test('one warning underground, then one burst at the surface even across uneven frames', () => {
  const { sim, head, line, worm } = rising(),
    camera = new PerspectiveCamera(),
    breach = new Breach(new Scene()),
    effects = { plume() {} } as unknown as Effects,
    draw = (dt = 1 / 60) => breach.update(sim, dt, effects, camera)
  camera.position.copy(line)
  camera.lookAt(line.x, 12, 102)
  const rise = draw()
  assert.ok(rise?.event === 'rise' && rise.pan > 0.6)
  head.y = -6.6
  assert.equal(draw(), undefined)
  head.y = -6.3
  assert.equal(draw(0.05)?.event, 'break')
  head.y = 3
  draw(0.18)
  assert.ok(breach.chunks.visible && breach.chunks.count > 100)
  head.y = -7
  draw()
  head.y = 2
  assert.equal(draw(), undefined)
  worm.call = CALL.ready
  for (let i = 0; i < 80; i++) draw(0.05)
  assert.ok(!breach.chunks.visible)
  worm.call = CALL.rising
  assert.equal(draw(), undefined, 'no eruption on joining after the teeth are up')
  assert.ok(!breach.chunks.visible)
  worm.call = CALL.free
  draw()
  camera.position.z = -450
  head.y = -12
  worm.call = CALL.rising
  assert.equal(draw(), undefined)
  head.y = 0
  assert.equal(draw(), undefined)
  draw(0.2)
  assert.ok(!breach.chunks.visible, 'no extra draw call across the island')
})

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) })
const { LookoutView, takeLoad, Winches } = await import('../src/game/view/lookout.ts')
test('the lookout leaves the controls alone, yields to a manual look and is clear before green', () => {
  const { sim, line, worm } = rising(),
    shot = new LookoutView(),
    look = new Quaternion(),
    input = { x: 0, z: 0, jump: false },
    view = { looked: -10 },
    game = {
      sim,
      clock: 4,
      yaw: Math.PI,
      pitch: -0.22,
      view,
      input: { buttons: [] },
      toolbox: {},
      eye: new Vector3(),
    } as unknown as Game
  Object.assign(sim, { input, character: { pos: line.clone(), grounded: true } })
  const frame = () => {
    game.eye.copy(line)
    look.identity()
    shot.shot(game, look, 1 / 60)
    return shot.field(58, 1.7)
  }
  for (let i = 0; i < 75; i++) {
    worm.out = i * 0.2
    frame()
  }
  assert.ok(frame() < 30 && !game.eye.equals(line))
  assert.equal(game.yaw, Math.PI)
  assert.equal(game.pitch, -0.22)
  view.looked = game.clock
  for (let i = 0; i < 14; i++) frame()
  assert.equal(frame(), 58)
  assert.ok(game.eye.equals(line))
  view.looked = -9
  for (let i = 0; i < 50; i++) assert.equal(frame(), 58, 'no second pan')
  shot.rest()
  for (let i = 0; i < 250; i++) {
    worm.out = i * 0.2
    frame()
  }
  assert.equal(frame(), 58)
  assert.ok(game.eye.equals(line))
  const c = new PerspectiveCamera()
  takeLoad(c, FLIGHT)
  assert.ok(c.position.length() === 0)
  takeLoad(c, FLIGHT + 0.17)
  assert.ok(c.position.length() > 0.07 && c.position.length() < 0.09)
  assert.ok(c.rotation.x < 0 && c.rotation.x > -0.013)
})

test('the near shoulder clears the studs on either flank and the normal chase returns', () => {
  for (const rate of [30, 60, 120])
    for (const side of [-1, 0, 1]) {
      const view = new Winches(),
        p = { angle: side * 0.35, since: 0, riding: true } as Perch
      let most = 0,
        last = 0
      for (let i = 0; i < rate * 3; i++) {
        p.since = i / rate
        const angle = view.turn(p, 1 / rate)
        assert.ok(Math.abs(angle - last) * rate < 1.1)
        assert.ok(angle * side >= 0 && Math.abs(angle) <= 0.201)
        most = Math.max(most, Math.abs(angle))
        last = angle
      }
      assert.ok(side ? most > 0.18 : !most)
      assert.ok(Math.abs(last) < 0.001)
      assert.ok(Math.abs(view.aim(2.5) + 0.3) < 1e-6)
    }
})
