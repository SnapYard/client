import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Boat, type Leap, Pod } from '../src/render/world/pod.ts'

const dt = 1 / 60,
  everywhere = (_x: number, _z: number) => true
/** A boat holding a course at `speed`, `t` seconds out. */
const steady = (t: number, speed = 18): Boat => ({ x: 0, z: -speed * t, heading: 0, speed, turn: 0 })
/** Sails for `seconds` and gives every moment's dolphins, with the time and the boat. */
function sail(
  pod: Pod,
  seconds: number,
  boat: (t: number, out: boolean) => Boat | null,
  deep: (x: number, z: number) => boolean = everywhere,
) {
  const seen: { t: number; boat: Boat | null; leaps: (Leap | null)[] }[] = []
  for (let t = 0; t < seconds; t += dt) {
    const b = boat(t, pod.out)
    pod.step(t, dt, b, deep)
    seen.push({ t, boat: b, leaps: [0, 1, 2].map(i => pod.at(i, t)) })
  }
  return seen
}
/** The stretches of time in which some dolphin showed, as [from, to]. */
function visits(seen: ReturnType<typeof sail>) {
  const all: [number, number][] = []
  for (const { t, leaps } of seen) {
    if (!leaps.some(Boolean)) continue
    const last = all.at(-1)
    if (last && t - last[1] < 6) last[1] = t
    else all.push([t, t])
  }
  return all
}

test('once a pod is up it goes its own way, whatever the boat does', () => {
  for (const seed of [0.11, 0.42, 0.87]) {
    const calm = sail(new Pod(seed), 130, t => steady(t))
    // The same boat, thrown about from the moment the dolphins come up: it shakes, swerves, and then stops dead.
    let since = -1
    const rough = sail(new Pod(seed), 130, (t, out) => {
      if (!out) return ((since = -1), steady(t))
      if (since < 0) since = t
      if (t - since > 5) return null
      const b = steady(t)
      return {
        ...b,
        x: Math.sin(t * 31) * 1.5,
        heading: Math.sin(t * 17) * 0.9,
        speed: 9 + 9 * Math.sin(t * 5),
        turn: 3,
      }
    })
    const shown = calm.filter(c => c.leaps.some(Boolean)).length
    assert.ok(shown > 100, `${shown} moments with a dolphin in sight`)
    // The first visit is moment for moment the same. After it the two boats have sailed different seas.
    const [from, to] = visits(calm)[0]
    for (let n = 0; n < calm.length; n++)
      if (calm[n].t >= from && calm[n].t <= to) assert.deepEqual(rough[n].leaps, calm[n].leaps, `at ${calm[n].t} s`)
  }
})

test('dolphins are a sight now and then, not company for the whole crossing', () => {
  for (const seed of [0.05, 0.3, 0.55, 0.8]) {
    const seen = sail(new Pod(seed), 1200, t => steady(t)),
      all = visits(seen),
      shown = seen.filter(s => s.leaps.some(Boolean)).length / seen.length
    assert.ok(all[0][0] > 12, `none in the first twelve seconds: ${all[0][0].toFixed(0)}`)
    assert.ok(all.length >= 9 && all.length <= 20, `${all.length} visits in twenty minutes`)
    assert.ok(shown < 0.1, `a dolphin in sight ${(shown * 100).toFixed(0)}% of the time`)
    for (let n = 1; n < all.length; n++) assert.ok(all[n][0] - all[n - 1][1] > 40, 'a good while between two visits')
    for (const [from, to] of all) assert.ok(to - from < 16, `a visit of ${(to - from).toFixed(0)} s`)
  }
  // Two sessions do not meet them at the same moments.
  assert.notEqual(
    visits(sail(new Pod(0.2), 300, t => steady(t)))[0][0],
    visits(sail(new Pod(0.7), 300, t => steady(t)))[0][0],
  )
})

test('none without a boat under way, in a hard turn, or where the water is shallow', () => {
  const none = (boat: (t: number) => Boat | null, deep: (x: number, z: number) => boolean = everywhere) =>
    assert.equal(visits(sail(new Pod(0.4), 400, boat, deep)).length, 0)
  none(() => null)
  none(t => ({ ...steady(t), turn: 0.9 }))
  none(
    t => steady(t),
    () => false,
  )
  // Shallows ahead on one side only: the pod waits for open water rather than swim through them.
  const seen = sail(
    new Pod(0.4),
    400,
    t => steady(t),
    (_x, z) => z < -3000,
  )
  for (const s of seen) for (const l of s.leaps) assert.ok(!l || l.z < -3000, 'only over deep water')
  assert.ok(visits(seen).length > 0)
})

test('they come up clear of the boat, swim away from its course, and are left behind by a fast one', () => {
  for (const seed of [0.15, 0.6, 0.93]) {
    const seen = sail(new Pod(seed), 600, t => steady(t))
    let nearest = Infinity
    for (const { boat, leaps } of seen)
      for (const l of leaps) if (l) nearest = Math.min(nearest, Math.hypot(l.x - boat!.x, l.z - boat!.z))
    assert.ok(nearest > 6, `${nearest.toFixed(1)} m from the boat at the nearest`)
    for (const [from, to] of visits(seen)) {
      const at = (t: number) => seen.find(s => s.t >= t)!,
        first = at(from),
        last = at(to),
        a = first.leaps.find(Boolean)!,
        b = last.leaps.find(Boolean)!
      assert.ok(a.z < first.boat!.z, 'ahead of the boat when they come up')
      assert.ok(b.z > last.boat!.z, 'astern of an 18 m/s boat when they go')
      assert.ok(a.speed <= 13 && a.speed >= 5)
    }
  }
  // A slow boat keeps them alongside for the visit.
  const slow = sail(new Pod(0.5), 300, t => steady(t, 7))
  for (const { boat, leaps } of slow) for (const l of leaps) if (l) assert.ok(Math.abs(l.z - boat!.z) < 25)
})

test('a dolphin does not come up through a boat that has steered into its way', () => {
  const pod = new Pod(0.33)
  let t = 0
  for (; !pod.out; t += dt) pod.step(t, dt, steady(t), everywhere)
  // Find where the leader would be in mid leap, and put the boat there from now on.
  const free = new Pod(0.33)
  let mid: Leap | null = null
  for (let u = 0; u < t + 3 && !mid; u += dt) {
    free.step(u, dt, steady(u), everywhere)
    const l = free.at(0, u)
    if (l && Math.abs(l.f) < 0.05) mid = l
  }
  assert.ok(mid)
  const inTheWay = { x: mid.x, z: mid.z, heading: 0, speed: 6, turn: 0 }
  let shown = 0
  for (let u = t; u < t + 3; u += dt) {
    pod.step(u, dt, inTheWay, everywhere)
    if (pod.at(0, u)) shown++
  }
  assert.equal(shown, 0)
})
