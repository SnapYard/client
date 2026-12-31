// Catapults and their boulders: reloading, aiming, and that a boulder flies as shown.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { PARTS } from '../src/core/catalog.ts'
import { RELOAD } from '../src/core/siege.ts'
import { run } from './help.ts'
import { phase, start } from './sieges.ts'

await RAPIER.init()

test('a catapult reloads, its boulder flies where it was aimed, and nothing is for sale that belongs to the match', () => {
  const { sim, m, siege, me } = start()
  m.ready(0)
  m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
  assert.equal(m.phase, 'play', 'it starts early once everyone is ready')
  for (const g of siege.guns) g.wait = 99
  siege.guns[0].wait = 0
  const o = m.places[2],
    a = siege.aim(me, o)!
  assert.ok(a)
  assert.ok(siege.fire(me, a.yaw, a.pitch, a.power))
  assert.ok(!siege.fire(me, a.yaw, a.pitch, a.power))
  assert.equal(siege.guns[0].wait, RELOAD)
  let near = 99
  const s = siege.shots[0]
  run(sim, 4, () => {
    if (sim.build.parts.has(s.part.id))
      near = Math.min(
        near,
        sim.build.worldPose(s.part.links[0]).pos.distanceTo(new Vector3(o.at.x, o.at.y + 0.6, o.at.z)),
      )
  })
  assert.ok(near < 5, `passed ${near.toFixed(1)} m away`)
  assert.ok(PARTS.filter(d => d.game).length === 2)
})
/** As src/core/siege.ts has them: how big a boulder is, and the piece that it is. */
const ROCK = 0.42,
  BOULDER = 'boulder'
/**
 * Five boulders fired at the forts that the bots build in one of their seven ways: how far each strays from the flight
 * that was shown for it, how far from the shown end it first touches anything, and whether that was shown to be a piece.
 */
function fired(forts: number) {
  const { sim, m, siege, me } = start(),
    { physics, byCollider } = sim.build,
    { terrain } = sim
  // The bots build by this count, so that they do not always build the same: the next seven are all the ways there are.
  Object.assign(m, { forts })
  m.ready(0)
  m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(sim) === 'build'; i++) sim.step()
  assert.equal(m.phase, 'play')
  const at = (o: (typeof m.places)[number]) => siege.aim(me, o)!,
    // Low at each of the others, high over a wall, and short into the sea.
    shots = [at(m.places[1]), at(m.places[2]), at(m.places[3]), { ...at(m.places[2]), pitch: 0.96, power: 0.74 }]
  shots.push({ yaw: shots[1].yaw, pitch: 0.42, power: 0.1 })
  const ball = new RAPIER.Ball(ROCK),
    still = { x: 0, y: 0, z: 0, w: 1 },
    // What stops a boulder: anything built or standing, but no other boulder and not the bare ground, which `floor` is for.
    solid = (c: { handle: number }) =>
      terrain.solid.has(c.handle) || (byCollider.has(c.handle) && byCollider.get(c.handle)!.part.def.id !== BOULDER),
    floor = (q: Vector3) => q.y - ROCK - Math.max(0, terrain.heightAt(q.x, q.z))
  return shots.map(a => {
    for (const g of siege.guns) g.wait = 99
    siege.guns[0].wait = 0
    const { path, struck } = siege.flight(me, a.yaw, a.pitch, a.power)
    assert.ok(siege.fire(me, a.yaw, a.pitch, a.power))
    const { part } = siege.shots[siege.shots.length - 1],
      body = part.links[0].group.body
    let off = 0,
      end: Vector3 | null = null
    for (let i = 0; i < 8 * 120 && !end; i++) {
      const before = new Vector3().copy(body.translation())
      sim.step()
      if (!sim.build.parts.has(part.id)) break
      const p = new Vector3().copy(body.translation()),
        way = p.clone().sub(before),
        far = way.length()
      // The first thing in its way through this step. The step after is when it is thrown back, and by then it is
      // a step's flight further on: 17 to 20 cm at these speeds, which is not how far it strayed.
      const hit =
        far > 0
          ? physics.castShape(
              before,
              still,
              way.divideScalar(far),
              ball,
              0,
              far,
              true,
              undefined,
              undefined,
              undefined,
              body,
              solid,
            )
          : null
      const under = floor(p)
      if (hit) end = before.clone().addScaledVector(way, hit.time_of_impact)
      else if (under <= 0) {
        const over = floor(before)
        end = before.clone().lerp(p, over > 0 ? over / (over - under) : 0)
      } else {
        let near = Infinity
        for (let n = 1; n < path.length; n++) {
          const ab = path[n].clone().sub(path[n - 1]),
            t = Math.max(
              0,
              Math.min(
                1,
                p
                  .clone()
                  .sub(path[n - 1])
                  .dot(ab) / ab.lengthSq(),
              ),
            )
          near = Math.min(near, p.distanceTo(path[n - 1].clone().addScaledVector(ab, t)))
        }
        off = Math.max(off, near)
      }
    }
    assert.ok(end, 'it came down')
    run(sim, 1.5)
    return { off, miss: path[path.length - 1].distanceTo(end), struck }
  })
}
test('the flight that is shown is the flight the boulder takes, as far as the first thing it touches, whichever forts the bots build', () => {
  for (let forts = 0; forts < 7; forts++) {
    const all = fired(forts)
    for (const [n, { off, miss, struck }] of all.entries()) {
      const which = `forts ${forts}, shot ${n}`
      assert.ok(off < 0.12, `${which}: in the air it was ${off.toFixed(2)} m from the way shown`)
      assert.ok(
        miss < 0.6,
        `${which}: it struck ${miss.toFixed(2)} m from where it was shown to (${struck ? 'a piece' : 'the ground'})`,
      )
    }
    const ends = all.map(a => a.struck)
    assert.ok(
      ends.includes(true) && ends.includes(false),
      `forts ${forts}: some of these strike a fort and some do not`,
    )
  }
})
