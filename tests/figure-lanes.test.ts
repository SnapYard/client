// A leg does not go off to a side. Its boot stays in a narrow lane under its own hip and points where the hips do, on level ground and on
// rough land, however somebody turns.
import RAPIER from '@dimforge/rapier3d-compat'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BRICK, STUD } from '../src/core/units.ts'
import { turned, wrap } from '../src/render/figure/math.ts'
import type { Figure } from '../src/render/figure.ts'
import type { Stride } from '../src/render/figure/stride.ts'
import { bend, pace as gait } from '../src/render/figure/pace.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()

type Keys = [from: number, x: number, z: number]
const PACES = { walk: [0.33, false], jog: [1, false], run: [1, true] } as const,
  YARD = [-6, -4],
  GRASS = [25, 21],
  /** Around in a circle, as with a camera that turns on the way. */
  circle = Array.from({ length: 75 }, (_, i): Keys => [i / 15, Math.cos(i * 0.147), Math.sin(i * 0.147)]),
  ROUTES: Record<string, { at: number[]; keys: Keys[]; secs: number }> = {}
for (const [land, at] of [
  ['the level yard', YARD],
  ['rolling land', GRASS],
] as const)
  Object.assign(ROUTES, {
    [`in a circle on ${land}`]: { at, keys: circle, secs: 5 },
    [`from ahead to a diagonal and back on ${land}`]: {
      at,
      keys: [
        [0, 1, 0],
        [0.8, 0.7, 0.7],
        [1.5, 1, 0],
        [2.1, 0.7, -0.7],
      ],
      secs: 2.8,
    },
    [`around sharp corners on ${land}`]: {
      at,
      keys: [
        [0, 1, 0],
        [1, 0, 1],
        [1.8, -1, 0],
        [2.6, 0, 0],
        [3.2, 0, -1],
      ],
      secs: 4,
    },
  })

/** The figure after each frame of a route: how far its boots are out from under their hips and point aside, and how far they are apart. */
function play(
  sim: Sim,
  { at, keys, secs }: (typeof ROUTES)[string],
  pace: keyof typeof PACES,
  each?: (f: Figure) => void,
) {
  const { character: c, input, terrain } = sim,
    { f } = walker(),
    worst = { out: 0, inward: 0, toe: 0, apart: Infinity, rough: 0 },
    walk = f['walk']
  terrain.ensure(at[0], at[1], 32)
  Object.assign(input, { x: 0, z: 0, run: false })
  c.pace = 1
  c.face = null
  c.teleport(new THREE.Vector3(at[0], terrain.heightAt(at[0], at[1]) + 0.05, at[1]))
  c.vel.set(0, 0, 0)
  c.yaw = -Math.PI / 2
  for (let i = -40; i < secs * 60; i++) {
    for (const [from, x, z] of keys)
      if (i >= 0 && i === Math.round(from * 60)) Object.assign(input, { x, z, run: PACES[pace][1] })
    if (!i) c.pace = PACES[pace][0]
    sim.step()
    sim.step()
    f.update(c, sim, 1 / 60, 0, false, 0)
    if (i < 0) continue
    f.root.updateMatrixWorld(true)
    each?.(f)
    const yaw = f.root.rotation.y + walk.stride.twist,
      x = (['L', 'R'] as const).map((side, j) => {
        const s = j ? 1 : -1,
          at = f.bone[`boot${side}`].getWorldPosition(new THREE.Vector3()),
          hip = f.bone[`leg${side}`].getWorldPosition(new THREE.Vector3()),
          out = turned(at.x - hip.x, at.z - hip.z, -yaw)[0] * s,
          toe = new THREE.Vector3(0, 0, -1).applyQuaternion(
            f.bone[`boot${side}`].getWorldQuaternion(new THREE.Quaternion()),
          )
        worst.out = Math.max(worst.out, out)
        worst.inward = Math.max(worst.inward, -out)
        // A sole that is nearly upright points nowhere.
        if (Math.hypot(toe.x, toe.z) > 0.3)
          worst.toe = Math.max(worst.toe, Math.abs(wrap(Math.atan2(-toe.x, -toe.z) - yaw)) * THREE.MathUtils.RAD2DEG)
        return turned(at.x - f.root.position.x, at.z - f.root.position.z, -yaw)[0]
      })
    worst.apart = Math.min(worst.apart, x[1] - x[0])
    worst.rough = Math.max(worst.rough, walk['hills'].blend)
  }
  return worst
}

test('legs keep to the lanes under their hips in every bend, and toes point where the hips do', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  for (const [name, route] of Object.entries(ROUTES))
    for (const pace of Object.keys(PACES) as (keyof typeof PACES)[]) {
      const { out, inward, toe, apart } = play(sim, route, pace),
        told = `${name}, at a ${pace}`
      assert.ok(out < 0.065, `a boot is ${out} out from under its hip ${told}`)
      assert.ok(inward < 0.055, `a boot is ${inward} in from under its hip ${told}`)
      assert.ok(toe < 21, `a toe points ${toe} degrees aside ${told}`)
      assert.ok(apart > 0.1, `the boots are only ${apart} apart ${told}`)
    }
})

test('a level floor is not rough land, whatever the boots do over it', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  for (const [name, route] of Object.entries(ROUTES))
    if (name.includes('yard'))
      for (const pace of Object.keys(PACES) as (keyof typeof PACES)[])
        assert.equal(play(sim, route, pace).rough, 0, `${name}, at a ${pace}`)
})

test('legs stay bent over rolling land: the knee that carries is soft, and the one that swings folds', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1],
    // What the owner of the game has approved, less a few degrees.
    LEAST = { walk: [31, 91], jog: [55, 103], run: [60, 108] }
  for (const pace of Object.keys(PACES) as (keyof typeof PACES)[]) {
    const carries: number[] = [],
      folds: number[] = []
    for (const z of [20, 21, 22, 23])
      for (const x of [23.5, 24, 24.5, 25, 25.5]) {
        const most = [0, 0]
        play(sim, { at: [x, z], keys: [[0, 1, 0]], secs: pace === 'run' ? 1.4 : 2.4 }, pace, f => {
          const { hills, stride, feet } = f['walk'] as unknown as {
            hills: { blend: number }
            stride: Stride
            feet: { back: number }[]
          }
          if (hills.blend < 1) return
          for (const [i, side] of (['L', 'R'] as const).entries()) {
            const [hip, knee, ankle] = (['leg', 'shin', 'boot'] as const).map(n =>
                f.bone[`${n}${side}`].getWorldPosition(new THREE.Vector3()),
              ),
              bent = knee.clone().sub(hip).angleTo(ankle.sub(knee)) * THREE.MathUtils.RAD2DEG
            if (!stride.boots[i].down) most[i] = Math.max(most[i], bent)
            else {
              if (most[i]) folds.push(most[i])
              most[i] = 0
              if (Math.abs(feet[i].back) < 0.08) carries.push(bent)
            }
          }
        })
      }
    const [carry, fold] = [middle(carries), middle(folds)]
    assert.ok(carry > LEAST[pace][0], `the knee that carries is bent by only ${carry} degrees at a ${pace}`)
    assert.ok(fold > LEAST[pace][1], `the knee that swings folds by only ${fold} degrees at a ${pace}`)
  }
})

test('nobody who goes around in a circle takes two quick steps for one, or sinks to the ground at a tall rock', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  for (const [name, most] of [
    ['the level yard', 0.03],
    ['rolling land', 0.08],
  ] as const) {
    let steps = 0,
      quick = 0
    for (const pace of Object.keys(PACES) as (keyof typeof PACES)[])
      for (let n = 0; n < 5; n++) {
        const { at, keys } = ROUTES[`in a circle on ${name}`],
          age = [1, 1],
          full = [false, false],
          down = [true, true]
        play(sim, { at: [at[0] + 0.37 * n, at[1] + 0.23 * n], keys, secs: 5 }, pace, f => {
          const { boots, speed, turn } = f['walk'].stride,
            p = bend(gait(speed), speed, turn)
          for (const [i, b] of boots.entries()) {
            if (down[i] && !b.down) {
              const step = b.full >= 0.3
              if (step) steps++
              // Not one that was only set down, by somebody who is about to go.
              if (step && full[i] && speed > 0.6 && age[i] < (0.5 * p.duty) / p.rate) quick++
              full[i] = step
            }
            down[i] = b.down
            if (b.down) age[i] = b.age + 1 / 60
          }
        })
      }
    assert.ok(steps > 100, `only ${steps} steps`)
    assert.ok(quick < most * steps, `${quick} of ${steps} steps are quick double steps on ${name}`)
  }
  // Around these corners it climbs a face as high as its hips.
  for (let n = 1; n < 6; n++) {
    let was = NaN
    const at = [25 + 0.37 * n, 21 + 0.23 * n],
      keys: Keys[] = [
        [0, 1, 0],
        [1 + 0.06 * n, 0, 1],
        [1.8 + 0.06 * n, -1, 0],
      ]
    play(sim, { at, keys, secs: 2.6 }, 'jog', f => {
      const { y } = f.bone.hips.getWorldPosition(new THREE.Vector3())
      assert.ok(!(Math.abs(y - was) > 0.09), `the hips jump by ${y - was}`)
      assert.ok(y - f.root.position.y > 0.2, `the hips are ${y - f.root.position.y} above the feet`)
      was = y
    })
  }
})

test('along a wall that somebody runs into at an angle the steps stay as even as on the open ground', () => {
  const Y = new THREE.Vector3(0, 1, 0)
  for (const angle of [10, 30, 45, 60])
    for (const [gait, [pace, run]] of Object.entries(PACES)) {
      const sim = new Sim(RAPIER, new Terrain('island', [])),
        { character: c, input, terrain } = sim,
        { f } = walker(),
        { stride } = f['walk'],
        told = `${angle} degrees into a wall at a ${gait}`,
        a = (angle * Math.PI) / 180,
        lands: [frame: number, side: number][] = [],
        was = [true, true],
        p = new THREE.Vector3()
      terrain.ensure(0, 0, 32)
      const y = terrain.heightAt(0, 0)
      for (let i = 0; i < 54; i++) {
        const pos = new THREE.Vector3(-2 * STUD, y + (i % 3) * BRICK, (14 - 4 * Math.floor(i / 3)) * STUD)
        const quat = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2)
        assert.ok(sim.build.place('brick-2x4', 0, { pos, quat }, null))
      }
      c.pace = pace
      c.teleport(new THREE.Vector3(0.1, y + 0.03, 2))
      c.vel.set(0, 0, 0)
      c.yaw = a
      let out = 0
      for (let i = 0; i < (run ? 170 : 220); i++) {
        if (i === 20) Object.assign(input, { x: -Math.sin(a), z: -Math.cos(a), run })
        sim.step()
        sim.step()
        f.update(c, sim, 1 / 60, 0, false, 0)
        f.root.updateMatrixWorld(true)
        if (i < 50) continue
        for (const [k, side] of (['L', 'R'] as const).entries()) {
          const b = stride.boots[k]
          if (b.down && !was[k]) lands.push([i, k])
          was[k] = b.down
          const { x } = f.root.worldToLocal(f.bone[`boot${side}`].getWorldPosition(p))
          out = Math.max(out, Math.abs(x) - 0.108)
        }
      }
      const gaps = lands.slice(1).map(([at], i) => at - lands[i][0]),
        usual = gaps.toSorted((p, q) => p - q)[gaps.length >> 1]
      assert.ok(gaps.length > 5, `only ${gaps.length} steps, ${told}`)
      assert.ok(
        gaps.every(g => Math.abs(g - usual) < 0.4 * usual),
        `uneven steps, so many frames apart: ${gaps}, ${told}`,
      )
      assert.ok(
        lands.slice(1).every(([, k], i) => k !== lands[i][1]),
        `a boot lands twice in a row, ${told}`,
      )
      assert.ok(out < 0.32, `a boot is ${out} m out, ${told}`)
      sim.physics.free()
    }
})

test('legs that a cast borrows after a walk on a slope no longer go by the rules for rough land', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, input, terrain } = sim,
    { f } = walker(),
    { stride } = f['walk'],
    go = (frames: number) => {
      for (let i = 0; i < frames; i++) {
        sim.step()
        sim.step()
        f.update(c, sim, 1 / 60, 0, false, 0)
      }
    }
  terrain.ensure(-155, 10.85, 40)
  c.teleport(new THREE.Vector3(-155, terrain.heightAt(-155, 10.85) + 0.05, 10.85))
  input.x = 1
  go(60)
  assert.ok(stride.rough, 'the slope is not rough land')
  f.over = () => {}
  f.lent = { legs: 1, arms: 1 }
  go(2)
  assert.ok(!stride.rough, 'lent legs still step as on rough land')
  sim.physics.free()
})
