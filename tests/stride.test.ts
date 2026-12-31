import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onward, pace, Stride, type Hips } from '../src/render/figure/stride.ts'

// Where the boots go, on ground of any shape and at any speed, with nothing but where the figure is at each frame.
const flat = () => 0
interface Seen {
  t: number
  h: Hips
  s: Stride
}
/** Takes a figure along, and calls `each` after every frame. */
function go(
  seconds: number,
  at: (t: number) => { x: number; z: number; yaw?: number; y?: number },
  each: (seen: Seen) => void = () => {},
  { fps = 60, ground = flat as (x: number, z: number) => number, robe = false } = {},
) {
  const s = new Stride()
  for (let i = 0; i <= seconds * fps; i++) {
    const t = i / fps,
      { x, z, yaw = 0, y = ground(x, z) } = at(t),
      h = { x, y, z, yaw, robe }
    s.step(h, onward(), i ? 1 / fps : 0, ground)
    each({ t, h, s })
  }
  return s
}
const straight = (speed: number) => (t: number) => ({ x: 0, z: -speed * t })
/** The ground covered by a figure that sets off and stops as the game's do, from its speeds and when they begin. */
function played(plan: [from: number, speed: number][]) {
  let z = 0,
    v = 0,
    was = 0
  return (t: number) => {
    const want = plan.findLast(([from]) => t >= from)?.[1] ?? 0
    v += (want - v) * (1 - Math.exp(-14 * (t - was)))
    z -= v * (t - was)
    was = t
    return { x: 0, z }
  }
}

test('a boot on the ground stays exactly where it is, at every speed', () => {
  for (const speed of [0.6, 1.3, 2.4, 4.3, 7.4])
    for (const fps of [30, 60, 144]) {
      const was: (null | [number, number, number])[] = [null, null]
      let steps = 0
      go(
        4,
        straight(speed),
        ({ s }) => {
          for (const [i, b] of s.boots.entries()) {
            const now: [number, number, number] | null = b.down ? [b.x, b.y, b.z] : null
            if (now && was[i]) assert.deepEqual(now, was[i], `boot ${i} slides at ${speed}`)
            was[i] = now
          }
          if (s.plant) steps++
        },
        { fps },
      )
      assert.ok(steps > 4, `${steps} steps at ${speed}`)
    }
})
test('a walk always has a boot on the ground and for a moment both, and only a run has neither', () => {
  const share = (speed: number) => {
    const count = [0, 0, 0]
    let n = 0
    go(8, straight(speed), ({ t, s }) => {
      if (t < 2) return
      count[s.boots.filter(b => b.down).length]++
      n++
    })
    return count.map(c => c / n)
  }
  const walk = share(1.3),
    run = share(7.4)
  assert.equal(walk[0], 0)
  assert.ok(walk[2] > 0.04 && walk[2] < 0.3, `both down ${walk[2]}`)
  assert.ok(run[0] > 0.2 && run[2] === 0, `${run}`)
})
test('no boot is ever farther from the hips than a leg can reach, from setting off to standing still', () => {
  const at = played([
    [0.5, 4.3],
    [2.5, 7.4],
    [4.5, 0],
  ])
  go(7, at, ({ t, h, s }) => {
    for (const b of s.boots) assert.ok(Math.abs(b.z - h.z) < 0.62, `${b.z - h.z} at ${t}`)
  })
})
test('whoever stops ends with both boots under the hips, and then keeps still', () => {
  for (const speed of [1.3, 4.3, 7.4]) {
    const s = go(
      4,
      played([
        [0.2, speed],
        [2, 0],
      ]),
      ({ t, h, s }) => {
        if (t > 3.2) for (const b of s.boots) assert.ok(b.down && Math.hypot(b.x - h.x, b.z - h.z) < 0.17, `${speed}`)
      },
    )
    assert.equal(s.moving, false)
  }
})
test('nothing but numbers comes of standing, turning on the spot, and a frame that takes no time', () => {
  const numbers = (s: Stride) => {
    for (const b of s.boots) for (const v of [b.x, b.y, b.z, b.yaw, b.slope, b.u]) assert.ok(Number.isFinite(v))
    assert.ok(Number.isFinite(s.speed + s.turn + s.push + s.beat + s.run))
  }
  go(
    1,
    () => ({ x: 0, z: 0 }),
    ({ s }) => numbers(s),
  )
  const s = go(
    3,
    t => ({ x: 0, z: 0, yaw: t * 4 }),
    ({ s }) => numbers(s),
  )
  s.step({ x: 0, y: 0, z: 0, yaw: 0, robe: false }, onward(), 0, flat)
  numbers(s)
  assert.ok(Object.values(pace(0)).every(Number.isFinite))
})
test('somebody whose places come late and unevenly over the network walks as evenly', () => {
  const steps = (jitter: number) => {
    const found: number[] = []
    let n = 0
    go(
      6,
      t => ({ x: 0, z: -4.3 * t + jitter * Math.sin(n++ * 2.4) }),
      ({ t, s }) => {
        if (s.plant && t > 2) found.push(t)
      },
    )
    return found
  }
  const even = steps(0),
    rough = steps(0.008),
    gaps = rough.slice(1).map((t, i) => t - rough[i])
  assert.ok(Math.abs(even.length - rough.length) <= 1, `${even.length} and ${rough.length}`)
  assert.ok(Math.max(...gaps) < 1.5 * Math.min(...gaps), `${Math.min(...gaps)} to ${Math.max(...gaps)}`)
})
test('boots land on the ground whatever its shape, and whole on a stair', () => {
  const slope = (_: number, z: number) => -z * 0.35,
    stair = (_: number, z: number) => Math.max(0, Math.ceil((-z - 3) / 0.7)) * 0.14
  for (const ground of [slope, stair])
    for (const speed of [1.3, 4.3, 7.4])
      go(
        12 / speed,
        straight(speed),
        ({ s }) => {
          for (const b of s.boots) {
            if (b.down) assert.ok(Math.abs(b.y - ground(b.x, b.z)) < 0.02, `${b.y} over ${ground(b.x, b.z)} at ${b.z}`)
            else assert.ok(b.y > ground(b.x, b.z) - 0.02)
          }
        },
        { ground },
      )
})
test('the ground that moves under somebody takes the boots along', () => {
  const s = new Stride()
  for (let i = 0; i < 120; i++) {
    const t = i / 60
    if (i) s.carry(3 / 60, 0, 0, 0.5 / 60)
    const before = s.boots.map(b => b.down)
    s.step({ x: 3 * t, y: 0, z: 0, yaw: 0.5 * t, robe: false }, onward(), 1 / 60, flat)
    assert.ok(!s.moving && before.every(Boolean), 'they stand')
  }
})

test('backward, sideways and askew no boot skates, and none is left farther behind than a leg gives', () => {
  for (const speed of [1.4, 2.5, 4.3, 6])
    for (const way of [45, 90, 100, 135, 180]) {
      const yaw = (way * Math.PI) / 180,
        was: (null | [number, number])[] = [null, null]
      let most = 0
      go(
        4,
        t => ({ ...straight(speed)(t), yaw }),
        ({ t, h, s }) => {
          for (const [i, b] of s.boots.entries()) {
            const now: [number, number] | null = b.down ? [b.x, b.z] : null
            if (now && was[i]) assert.deepEqual(now, was[i], `boot ${i} slides at ${speed}, ${way} degrees off`)
            was[i] = now
            if (t < 1 || !now) continue
            const legs = yaw + s.twist,
              side = (i ? 1 : -1) * 0.108
            most = Math.max(most, Math.hypot(b.x - h.x - side * Math.cos(legs), b.z - h.z + side * Math.sin(legs)))
          }
        },
      )
      assert.ok(most < (way > 60 ? 0.42 : 0.52), `${most} from its hip at ${speed}, ${way} degrees off`)
    }
})

test('no boot in the air jumps or whips around when somebody turns about in a tenth of a second', () => {
  // As far as a boot gets in a frame of a run straight ahead, and a little more.
  for (const [speed, most] of [
    [0, 0.09],
    [1.4, 0.12],
    [4.3, 0.17],
    [7.4, 0.23],
  ])
    for (const follow of [true, false])
      for (let phase = 0; phase < 24; phase++) {
        const from = 1.5 + phase / 48
        let x = 0,
          z = 0,
          was: { x: number; z: number; yaw: number; down: boolean }[] | null = null
        go(
          2.8,
          t => {
            const yaw = Math.PI * Math.max(0, Math.min(1, (t - from) / 0.1)),
              way = follow ? yaw : 0
            if (t) {
              x -= (Math.sin(way) * speed) / 60
              z -= (Math.cos(way) * speed) / 60
            }
            return { x, z, yaw }
          },
          ({ t, s }) => {
            for (const [i, b] of s.boots.entries()) {
              const a = was?.[i]
              if (!a) continue
              const far = Math.hypot(b.x - a.x, b.z - a.z),
                spun = Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)))
              assert.ok(far < most, `boot ${i} jumps ${far} at ${speed}, ${t - from} after the turn began`)
              assert.ok(spun < 0.45, `boot ${i} whips around by ${spun} at ${speed}`)
              if (a.down && b.down) assert.equal(far, 0, 'a boot skates')
            }
            was = s.boots.map(({ x, z, yaw, down }) => ({ x, z, yaw, down }))
          },
        )
      }
})
test('whoever goes slowly to a side steps up and never crosses the legs, nor comes to rest with crossed legs', () => {
  for (const way of [45, 90, 135, -45, -90, -135]) {
    const yaw = (way * Math.PI) / 180,
      apart = (s: Stride) => {
        const [l, r] = s.boots
        return (r.x - l.x) * Math.cos(yaw) - (r.z - l.z) * Math.sin(yaw)
      }
    for (const speed of [0.25, 0.4, 0.6, 0.9])
      go(
        6,
        t => ({ ...straight(speed)(t), yaw }),
        ({ s }) => {
          assert.ok(apart(s) > 0.07, `${apart(s)} apart at ${speed}, ${way} degrees off`)
        },
      )
    for (const speed of [0.6, 1.4, 4.3])
      for (const fade of [0.05, 0.5, 2, 5])
        for (let phase = 0; phase < 5; phase++) {
          const from = 1.5 + phase * 0.09,
            // All of the way it still goes, slower and slower.
            s = go(from + 4 * fade + 1, t => {
              const on = Math.max(0, t - from)
              return { x: 0, z: -speed * (Math.min(t, from) + fade * (1 - Math.exp(-on / fade))), yaw }
            })
          assert.ok(apart(s) > 0.17, `rests ${apart(s)} apart after ${speed}, ${way} degrees off, in ${fade} s`)
        }
  }
})
