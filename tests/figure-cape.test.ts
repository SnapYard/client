// A cape on somebody on foot: it streams, sways and settles, and never turns up over the back, whatever they do.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { fresh, startLook } from '../src/core/look.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { BODY } from '../src/render/body.ts'
import { COLS, CUT, ROWS } from '../src/render/cape.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()
/** What is pressed from a moment on: which way, whether running, whether the view holds the figure facing north, and jumping. */
type Leg = [from: number, x: number, z: number, run?: boolean, north?: boolean, jump?: boolean]
const RUN: Leg = [1, 0, -1, true],
  WAYS: Record<string, Leg[]> = {
    'a start, a run and a stop': [RUN, [3, 0, 0]],
    'a walk and a stop': [
      [1, 0, -1],
      [3, 0, 0],
    ],
    'quick turns at a run': [RUN, [2, 1, 0, true], [2.8, -1, 0, true], [3.4, 0, 0]],
    'steps backward and to the sides': [
      [1, 0, 1, false, true],
      [2.2, 1, 0, false, true],
      [3.4, -1, 0, false, true],
      [4.4, 0, 0, false, true],
    ],
    'a running jump': [RUN, [2, 0, -1, true, false, true], [2.1, 0, -1, true], [3.8, 0, 0]],
    'a jump on the spot': [
      [1, 0, 0, false, false, true],
      [1.1, 0, 0],
    ],
    'up and down stairs': [RUN, [2.4, 0, 0], [3, 0, 1, true], [4.4, 0, 0]],
  }
const HEM = ROWS - 1,
  /** The heel, the rim behind and the toe of a boot, from the ankle, on both of its sides. */
  CORNERS = [-0.08, 0.08].flatMap(x => [
    [x, -BODY.ankle, 0.13],
    [x, 0.12, 0.125],
    [x, -BODY.ankle, -0.21],
  ]),
  _v = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _lean = new THREE.Matrix4()

type Cloth = (row: number, column: number, out: THREE.Vector3) => THREE.Vector3
/** How far a boot sticks out through the cloth, seen from behind: its corners against each patch of cloth that they are behind of. */
function poke(f: ReturnType<typeof walker>['f'], at: Cloth) {
  const cloth = Array.from({ length: ROWS * COLS }, (_, i) =>
    f.root.worldToLocal(at(Math.floor(i / COLS), i % COLS, new THREE.Vector3())),
  )
  let most = 0
  for (const side of ['L', 'R'])
    for (const [x, y, z] of CORNERS) {
      const p = f.root.worldToLocal(f.bone[`boot${side}`].localToWorld(new THREE.Vector3(x, y, z)))
      for (let row = 0; row < HEM; row++)
        for (let k = 0; k < COLS - 1; k++) {
          const a = cloth[row * COLS + k],
            b = cloth[row * COLS + k + 1],
            c = cloth[(row + 1) * COLS + k],
            d = cloth[(row + 1) * COLS + k + 1]
          for (const [u, v, w] of [
            [a, b, c],
            [d, c, b],
          ]) {
            const all = (v.x - u.x) * (w.y - u.y) - (w.x - u.x) * (v.y - u.y),
              m = ((p.x - u.x) * (w.y - u.y) - (w.x - u.x) * (p.y - u.y)) / all,
              n = ((v.x - u.x) * (p.y - u.y) - (p.x - u.x) * (v.y - u.y)) / all
            if (!(m >= 0 && n >= 0 && m + n <= 1)) continue
            const flat = Math.abs(_n.subVectors(v, u).cross(_w.subVectors(w, u)).normalize().z)
            most = Math.max(most, (p.z - u.z - m * (v.z - u.z) - n * (w.z - u.z)) * flat)
          }
        }
    }
  return most
}

/** Has somebody in a cape do all this for real, and says how the cloth hung, in the lengths of their body, at its worst. */
function wearing(id: string, hz: number, size: number, way: Leg[], stairs: boolean) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain, build } = sim,
    { f } = walker(undefined, size),
    { cape } = f,
    { now } = cape as unknown as { now: Float32Array },
    at = (row: number, column: number, out: THREE.Vector3) => out.fromArray(now, (row * COLS + column) * 3)
  f.wear({ ...startLook(), back: fresh('back', id) })
  terrain.ensure(0, 0, 26)
  const ground = terrain.heightAt(0, 0)
  if (stairs)
    for (let n = 0; n < 3; n++)
      build.place(
        'stairs-4x4',
        0,
        { pos: new THREE.Vector3(0, ground + n * 6 * PLATE, -3 - n * 3 * STUD), quat: new THREE.Quaternion() },
        null,
      )
  c.teleport(new THREE.Vector3(0, ground + 0.02, 0))
  const boxes = f.batches.flatMap(b =>
      b.pieces.flatMap(({ shape, group }) => {
        if (!/^(leg|knee|shin|shaft|boot)[LR]$/.test(Object.keys(f.bone).find(n => f.bone[n] === group) ?? ''))
          return []
        shape.computeBoundingBox()
        return [{ box: shape.boundingBox!, group }]
      }),
    ),
    worst = { hem: -9, fold: 0, lining: 0, legs: 0, through: 0, back: 0, jerk: 0 },
    when = { hem: 0, fold: 0, lining: 0, legs: 0, through: 0, back: 0, jerk: 0 },
    /** How far behind the figure the middle of the hem is, and how high over its feet, in every picture. */
    trail: number[][] = [],
    swing: number[][] = []
  let t = 0
  const note = (what: keyof typeof worst, value: number) => {
    if (value > worst[what]) {
      worst[what] = value
      when[what] = t
    }
  }
  for (let i = 0; i < (way.at(-1)![0] + 1.5) * hz; i++) {
    t = i / hz
    const [, x, z, run = false, north = false, jump = false] = way.findLast(w => w[0] <= t + 1e-6) ?? [0, 0, 0]
    c.face = north ? 0 : null
    Object.assign(sim.input, { x, z, run, jump })
    for (let tick = 0; tick < 120 / hz; tick++) sim.step()
    f.update(c, sim as never, 1 / hz, 0, false, 0)
    const hips = f.bone.hips.getWorldPosition(new THREE.Vector3()).y
    for (let k = 0; k < COLS; k++) note('hem', (at(HEM, k, _v).y - hips) / size)
    let turned = 0
    for (let row = 0; row < HEM; row++)
      for (let k = 0; k < COLS; k++) {
        at(row + 1, k, _n).sub(at(row, k, _v))
        if (row)
          note(
            'fold',
            _n.angleTo(
              at(row - 1, k, _w)
                .sub(_v)
                .negate(),
            ),
          )
        if (k === COLS - 1) continue
        _n.cross(at(row, k + 1, _w).sub(_v))
          .normalize()
          .transformDirection(_lean.copy(f.root.matrixWorld).invert())
        if (_n.z < -0.3) turned++
      }
    note('lining', turned / (HEM * (COLS - 1)))
    _lean.copy(f.bone.torso.matrixWorld).invert()
    for (let row = 1; row <= HEM; row++)
      for (let k = 0; k < COLS; k++) {
        for (const { box, group } of boxes) {
          group.worldToLocal(at(row, k, _v))
          if (box.containsPoint(_v))
            note('legs', Math.min(..._w.subVectors(box.max, _v).toArray(), ..._n.subVectors(_v, box.min).toArray()))
        }
        at(row, k, _v).applyMatrix4(_lean)
        if (_v.y > 0 && _v.y < 0.25 && Math.abs(_v.x) < 0.2 && _v.z > -0.2) note('back', BODY.back - _v.z)
      }
    note('through', poke(f, at))
    at(HEM, (COLS - 1) / 2, _w)
    swing.push(_w.toArray())
    const hem = f.root.worldToLocal(_w)
    trail.push([hem.x, hem.y, hem.z])
    if (i > 2) {
      const [a, b, d] = swing.slice(-3)
      note('jerk', (Math.hypot(...a.map((v, n) => v - 2 * b[n] + d[n])) * hz) / size)
    }
  }
  sim.physics.free()
  f.dispose()
  return { worst, when, trail }
}
const NAPE = BODY.nape[0] - BODY.hip[1]
for (const [name, way] of Object.entries(WAYS))
  test(`a cape hangs like cloth through ${name}`, () => {
    for (const id of ['dust', 'royal', 'short'])
      for (const hz of [30, 60])
        // Somebody small and somebody tall as well.
        for (const size of hz > 30 && id === 'dust' ? [0.83, 1, 1.2] : [1]) {
          const { worst, when } = wearing(id, hz, size, way, name.includes('stairs')),
            told = (what: keyof typeof worst) =>
              `${worst[what].toFixed(2)} at ${when[what].toFixed(2)} s, ${id}, ${size} as tall, ${hz} a second`,
            // There and back again, with half a turn at once.
            turns = /turns|stairs/.test(name),
            // A long one stays below the waist but for a moment, and a short one below the shoulders.
            high = id === 'short' ? NAPE : 0.2
          assert.ok(worst.hem < high, `the hem is above the hips by ${told('hem')}`)
          assert.ok(worst.lining < 0.12, `it is turned over, this much of it: ${told('lining')}`)
          // In a half turn at a run a short one crumples for a moment.
          assert.ok(worst.fold < (turns ? 1.9 : 1.4), `it folds by ${told('fold')}`)
          assert.ok(worst.legs < 0.05, `it is inside a leg by ${told('legs')}`)
          assert.ok(worst.through < 0.05, `a boot sticks out by ${told('through')}`)
          assert.ok(worst.back < 0.04, `it is inside the back by ${told('back')}`)
          assert.ok(
            worst.jerk < (turns ? 22 : 15),
            `its hem jumps, in meters a second from one picture to the next: ${told('jerk')}`,
          )
        }
  })
test('at a run a cape streams and sways, and it settles when they stop', () => {
  for (const id of ['dust', 'royal', 'short'])
    for (const hz of [30, 60]) {
      const { trail } = wearing(id, hz, 1, WAYS['a start, a run and a stop'], false),
        told = `${id} at ${hz} pictures a second`,
        part = (from: number, to: number) => trail.slice(from * hz, to * hz),
        over = (all: number[][], n: number) => Math.max(...all.map(p => p[n])) - Math.min(...all.map(p => p[n])),
        mean = (all: number[][], n: number) => all.reduce((sum, p) => sum + p[n], 0) / all.length,
        rest = part(0.5, 1),
        run = part(2, 3),
        // It takes about a second to come to rest.
        end = part(4, 4.5),
        length = CUT[id][2]
      assert.ok(mean(run, 2) - mean(rest, 2) > 0.3 * length, `it does not stream: ${told}`)
      assert.ok(over(run, 1) > 0.04 * length, `it does not sway: ${told}`)
      assert.ok(Math.abs(mean(end, 2) - mean(rest, 2)) < 0.1 && over(end, 2) < 0.05, `it does not settle: ${told}`)
    }
})
