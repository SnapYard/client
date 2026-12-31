import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3, type Group } from 'three'
import { BODY } from '../src/render/body.ts'
import { skeleton } from '../src/render/dress.ts'
import { elbows } from '../src/render/figure/elbows.ts'

// A cast poses its arms straight. Their elbows bend after that, and what is in the hands may not turn or leave its line for it.
const GRIP = BODY.reach - BODY.wrist,
  SIDES = [
    ['L', -1],
    ['R', 1],
  ] as const
/** Where the grip of a hand is, seen from its shoulder, and which way the hand is turned. */
function held(b: Record<string, Group>, side: 'L' | 'R', sign: number) {
  b[`arm${side}`].updateWorldMatrix(true, true)
  const hand = b[`hand${side}`],
    shoulder = b[`arm${side}`].getWorldPosition(new Vector3())
  return {
    grip: new Vector3(sign * Math.sin(BODY.splay) * GRIP, -Math.cos(BODY.splay) * GRIP, 0)
      .applyMatrix4(hand.matrixWorld)
      .sub(shoulder),
    turn: hand.getWorldQuaternion(new Quaternion()),
  }
}
const POSES: [number, number, number][] = [
  [0, 0, 0],
  [1.5, 0, 0.2],
  [2.8, -0.4, 0.5],
  [0.7, 0.5, -0.6],
]

test('a bent elbow brings a hand nearer on its line, and does not turn it', () => {
  for (const pose of POSES)
    for (const slack of [0.03, 0.1, 0.2]) {
      const { bone } = skeleton()
      for (const [side] of SIDES) bone[`arm${side}`].rotation.set(...pose)
      const before = SIDES.map(([side, sign]) => held(bone, side, sign))
      elbows(bone, [slack, slack])
      for (const [i, [side, sign]] of SIDES.entries()) {
        const now = held(bone, side, sign)
        assert.ok(now.turn.angleTo(before[i].turn) < 0.001, 'the hand is turned as it was')
        assert.ok(now.grip.angleTo(before[i].grip) < 0.002, 'the grip stays on its line')
        assert.ok(Math.abs(now.grip.length() - before[i].grip.length() * (1 - slack)) < 0.002)
        assert.ok(bone[`fore${side}`].quaternion.w < 0.999, 'the elbow is bent')
      }
    }
})
test('no slack leaves an arm straight, however it was bent before', () => {
  const { bone } = skeleton(),
    before = held(bone, 'R', 1)
  elbows(bone, [0.2, 0.2])
  bone.armL.quaternion.identity()
  bone.armR.quaternion.identity()
  bone.handL.quaternion.identity()
  bone.handR.quaternion.identity()
  elbows(bone, [0, 0])
  assert.ok(held(bone, 'R', 1).grip.distanceTo(before.grip) < 0.001)
})
