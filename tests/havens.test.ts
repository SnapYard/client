import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { checkHavens, courseTo, faces, landingAt, pathTo } from '../src/core/terrain/havens.ts'
import { Terrain } from '../src/core/terrain.ts'
import { hosting } from './ends.ts'
import { seatOf, start } from './worlds.ts'

const t = new Terrain('island'),
  { havens } = t,
  range = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

test('a boat is led around the island to the entrance of a haven, and never over land', () => {
  assert.ok(havens.length)
  for (const h of havens) {
    const p = { x: h.land.pier!.x, z: h.land.pier!.z }
    let least = Infinity,
      steps = 0
    // From off the pier, always for where it is told to steer. It has to come by the front of the entrance.
    p.x += (p.x - h.land.x) * 0.3
    p.z += (p.z - h.land.z) * 0.3
    while (range(p, h.mouth) > 3) {
      const to = courseTo(h, p),
        d = range(p, to)
      assert.ok(d > 0 && steps++ < 900, 'it gets there')
      assert.ok(to.meters <= least + 1.5, 'and it is always less far than it was')
      least = Math.min(least, to.meters)
      p.x += ((to.x - p.x) / d) * Math.min(1, d)
      p.z += ((to.z - p.z) / d) * Math.min(1, d)
      assert.ok(
        t.heightAt(p.x, p.z) < -1,
        `water under the boat at ${(p.x - h.land.x).toFixed()} ${(p.z - h.land.z).toFixed()}`,
      )
    }
    assert.ok(faces(h, p))
  }
})

test('the entrance is seen from in front of it, and not from behind the island', () => {
  for (const h of havens) {
    const [x, z] = h.room.out
    assert.ok(faces(h, { x: h.mouth.x + x * 60, z: h.mouth.z + z * 60 }))
    assert.ok(!faces(h, { x: h.mouth.x - x * 60, z: h.mouth.z - z * 60 }))
  }
})

test('one can step out of a boat at the stairs, onto something to stand on, and nowhere else', () => {
  for (const h of havens) {
    assert.equal(landingAt(havens, { ...h.stairs, y: 0 }, 9), h)
    assert.equal(landingAt(havens, { x: h.offing.x, y: 0, z: h.offing.z }, 9), undefined)
    assert.ok(Math.abs(t.heightAt(h.ashore.x, h.ashore.z) - h.ashore.y) < 0.25)
    assert.ok(range(h.stairs, h.ashore) < 8)
  }
})

test('the way on foot leads from the pier to the door, by land and by water that can be swum', () => {
  for (const h of havens) {
    if (!h.walk.length) continue
    const p = { ...h.walk[0] },
      door = h.walk.at(-1)!
    assert.ok(range(p, h.land.pier!) < 30, 'it starts by the pier')
    let up = t.heightAt(p.x, p.z)
    for (let n = 0; range(p, door) > 1.5; n++) {
      assert.ok(n < 1200, 'it gets there')
      const to = pathTo(h, p)!,
        d = range(p, to)
      p.x += ((to.x - p.x) / d) * 0.25
      p.z += ((to.z - p.z) / d) * 0.25
      const y = t.heightAt(p.x, p.z)
      assert.ok(
        Math.max(y, -0.5) - Math.max(up, -0.5) < 0.6,
        `a step up at ${(p.x - h.land.x).toFixed()} ${(p.z - h.land.z).toFixed()}`,
      )
      up = y
    }
  }
})

test('a haven of a room that is not there is found out', () => {
  const out: string[] = []
  checkHavens([{ name: 'Nowhere', room: 'none', stairs: [0, 0], ashore: [0, 1, 0] }], [{ id: 'hall' }], out)
  assert.equal(out.length, 1)
})

test('we are told where our boat waits, also when it has been made again on a jack meanwhile', async () => {
  const page = `data:text/javascript,export const said = [], ui = { toasting: false, toast: t => said.push(t) }`
  registerHooks({
    resolve: (s, c, next) => (s === './page.ts' ? { url: page, shortCircuit: true, format: 'module' } : next(s, c)),
  })
  const { Havens } = await import('../src/game/havens.ts'),
    { said } = (await import(page)) as { said: string[] },
    { sim } = hosting('island', sim => start({ sim } as never)),
    boat = seatOf(sim),
    h = new Havens({ sim } as never)
  // Its body is gone, and another piece stands under its number.
  sim.build.load(sim.build.save())
  assert.notEqual(sim.build.parts.get(boat.id), boat)
  h.towed = { boat, land: sim.terrain.offshore[0] }
  h.tell()
  assert.match(said.join(), /^Your boat waits/)
})
