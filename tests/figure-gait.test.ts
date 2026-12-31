// The gait as it is drawn: the soles of the boots, on the bones of the figure itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { BODY } from '../src/render/body.ts'
import type { Figure } from '../src/render/figure.ts'
import { sole, walker } from './on-foot.ts'

interface Gaits {
  walk: { stride: { boots: { down: boolean; u: number }[] } }
}
const boots = (f: Figure) => (f as unknown as Gaits).walk.stride.boots

test('a boot leaves the ground cleanly, passes well above the studs, and throws its heel up at a run', () => {
  const LEG = BODY.hip[1]
  // How fast, how high the lowest point of the sole is as the boot swings through, and how high the heel gets, in lengths of the leg.
  for (const [speed, through, heel] of [
    [1.4, 0.07, 0.4],
    [4.3, 0.1, 0.55],
    [7.4, 0.14, 0.7],
  ])
    for (const size of [0.83, 1, 1.2]) {
      const { f, pos, person, frame } = walker(undefined, size),
        was: ({ toe: THREE.Vector3 } | null)[] = [null, null]
      let high = 0
      person.vel.z = -speed * size
      for (let i = 0; i < 360; i++) {
        pos.z -= (speed * size) / 60
        frame()
        if (i < 90) continue
        for (const [k, side] of (['L', 'R'] as const).entries()) {
          const { down, u } = boots(f)[k],
            points = sole(f, side),
            toe = points.at(-1)!,
            low = Math.min(...points.map(p => p.y)) / size,
            told = `at ${speed}, ${size} as tall, ${u.toFixed(2)} of the way`
          assert.ok(low > -0.005, `a boot is ${-low} in the ground ${told}`)
          if (!down) {
            high = Math.max(high, points[0].y / size)
            if (u > 0.2 && u < 0.65) assert.ok(low > through, `a boot is only ${low} off the ground ${told}`)
            // The toe has come up as the boot passes under the hips.
            if (u > 0.55 && u < 0.8) assert.ok(points[0].y - toe.y < 0.13 * size, `the toe hangs down ${told}`)
          }
          // Until it lets go, a toe that carries stays where it is.
          if (down && toe.y < 0.002 * size) {
            const slid = was[k] ? was[k].toe.distanceTo(toe) : 0
            assert.ok(slid < 0.004, `a toe on the ground slid ${slid} ${told}`)
            was[k] = { toe }
          } else was[k] = null
        }
      }
      assert.ok(high > heel * LEG, `the heel only gets ${high} high at ${speed}`)
    }
})

test('whoever pushes against a wall stands square to it, and slides along it without turning the legs', () => {
  for (const push of [4.3, 7.4])
    // How far off straight ahead, in degrees.
    for (const askew of [0, 3, 10, 25]) {
      const { f, pos, person, frame } = walker(),
        a = (askew * Math.PI) / 180,
        { stride } = (f as unknown as { walk: { stride: { twist: number; moving: boolean } } }).walk
      person.yaw = -a
      person.vel.set(push * Math.sin(a), 0, -push * Math.cos(a))
      let low = 9
      for (let i = 0; i < 200; i++) {
        // It gets to the wall at a run, and from then on only along it.
        pos.x += person.vel.x / 60
        if (i < 30) pos.z += person.vel.z / 60
        frame()
        if (i < 75) continue
        const told = `${askew} degrees askew at ${push}`
        assert.ok(Math.abs(stride.twist) < 0.05, `the legs turn by ${stride.twist}, ${told}`)
        if (push * Math.sin(a) < 0.3) assert.ok(!stride.moving, `the legs still go, ${told}`)
        low = Math.min(low, f.bone.hips.getWorldPosition(new THREE.Vector3()).y)
      }
      assert.ok(low > 0.44, `the hips dip to ${low}, ${askew} degrees askew at ${push}`)
    }
})
