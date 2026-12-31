import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, Group, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { empty, type Field } from '../src/core/football/field.ts'
import { kickState } from '../src/core/football/match.ts'
import type { Assets } from '../src/render/assets.ts'
import { skeleton } from '../src/render/dress.ts'
import { Bench } from '../src/render/football/bench.ts'
import { Motion } from '../src/render/football/motion.ts'
import { Officials } from '../src/render/football/officials.ts'
import { grid } from '../src/render/football/scale.ts'

// A positive pitch looks up: nothing here reads the numbers of the poses, only where the face of the real rig points.
const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
Object.assign(globalThis, {
  document: { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) },
  Path2D: class {},
})
const box = [{ geometry: new BoxGeometry(), material: 'main' }]
/** Every part is a box. */
class Boxes extends Map<string, typeof box> {
  override get() {
    return box
  }
}
const parts = new Boxes([['torso', box]]),
  assets = { figure: parts, wardrobe: parts, scenery: parts } as unknown as Assets
/** How far up a face looks, from -1 to 1. */
const up = (head: Matrix4) => new Vector3(0, 0, -1).transformDirection(head).y

function play(over: Partial<Field>) {
  return Object.assign(empty(), { phase: 'live', left: 12, passed: true, spot: 49, carrier: 5 }, over)
}
function player(s: Field, i: number, held = false) {
  const { bone, root } = skeleton(),
    motion = new Motion(i)
  motion.update(s, undefined, 1 / 60, true)
  // Long enough to have fallen, or to have gone over to a celebration.
  for (let n = 0; n < 60; n++) motion.update(s, undefined, 1 / 60, false)
  motion.pose(s, bone, root, false, held)
  root.updateMatrixWorld(true)
  return up(bone.head.matrixWorld)
}

test('receivers look up at a high ball, also with one hand, and down at one they trap on the chest', () => {
  const caught = (move: Field['players'][0]['move'], action: number) => {
    const s = play({ carrier: 1 })
    Object.assign(s.players[1], { x: -5, y: 50, vy: 5, move, action })
    return player(s, 1, true)
  }
  assert.ok(caught('high', 0.28) > 0.3)
  assert.ok(caught('snag', 0.31) > 0.2)
  assert.ok(caught('layout', 0.3) > 0)
  assert.ok(caught('pin', 0.29) < -0.15)
})
test('a player who signals for a fair catch looks up, and one who takes a knee looks down', () => {
  const s = play({ unit: 'punt', kick: { ...kickState(), stage: 'air', elapsed: 1 } })
  s.players[10].move = 'signal'
  assert.ok(player(s, 10) > 0.4)
  const knee = play({ left: 13 })
  knee.players[0].move = 'kneel'
  assert.ok(player(knee, 0) < -0.25)
})
test('after a touchdown the beaten side looks down', () => {
  for (const i of [11, 12, 13, 14, 15, 19]) {
    const s = play({ phase: 'dead', result: 'Touchdown', left: 2 })
    assert.ok(player(s, i) < -0.1, `player ${i}`)
  }
})

/** The faces that a crowd of figures sharing one rig shows. */
function faces(root: Group) {
  const found: InstancedMesh[] = []
  root.traverse(o => {
    if (o instanceof InstancedMesh) found.push(o)
  })
  const at = new Matrix4()
  return Array.from({ length: found[0].count }, (_, i) => {
    found[0].getMatrixAt(i, at)
    return up(at)
  })
}
test('officials under the posts look up at a kick', () => {
  const root = new Group(),
    judges = new Officials(assets, root),
    camera = new PerspectiveCamera()
  camera.position.set(0, 3, grid(110) + 14)
  camera.updateMatrixWorld(true)
  const s = play({ unit: 'field goal', kick: { ...kickState(), from: 65, stage: 'air', elapsed: 0.5 } })
  judges.update(s, camera, 1, 1 / 60, false)
  const looks = faces(root)
  assert.equal(looks.length, 2)
  for (const v of looks) assert.ok(v > 0.4)
})
test('the bench looks up when it cheers', () => {
  const root = new Group(),
    bench = new Bench(assets, root, 0),
    camera = new PerspectiveCamera()
  camera.position.set(0, 4, 0)
  camera.lookAt(-27, 1, 0)
  camera.updateMatrixWorld(true)
  const score = (attack: number) => {
    const s = play({ phase: 'dead', result: 'Touchdown', left: 2, carrier: attack * 11 + 5, offense: attack ? 1 : 0 })
    for (let n = 0; n < 120; n++) bench.update(s, camera, n / 60, 1 / 60, false)
    return faces(root)
  }
  const cheer = score(0)
  assert.ok(cheer.length > 4)
  for (const v of cheer) assert.ok(v > 0.08, `cheer ${v}`)
  // When the other side scores, some throw their heads back and every third one hangs it.
  const groan = score(1)
  assert.ok(groan.some(v => v < -0.1) && groan.some(v => v > 0.05), groan.join(' '))
})
