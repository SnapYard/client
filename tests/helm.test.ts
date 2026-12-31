import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { atBridge, bridge, LEVEL, overBridge } from '../src/game/bridge.ts'
import { DOWN, EASE, Helm, HOLD } from '../src/game/helm.ts'

const DEG = Math.PI / 180,
  dt = 1 / 60,
  /** How many degrees the view trails a hull that turns at 90 a second. */
  BEHIND = 13.3,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** A boat turning at `rate` degrees a second for `seconds`, with whatever the player does each frame.
 * Gives the furthest the view got from the bow, and the fastest it turned of its own accord, apart from the
 * hull's turning and the player's hand, once the boat has been turning a second. In degrees. */
function sail(
  rate: number,
  seconds: number,
  player: (t: number, view: { yaw: number; pitch: number }) => boolean = () => false,
  view = { yaw: 0, pitch: DOWN },
  helm = new Helm(),
) {
  let bow = 0,
    looked = -9,
    off = 0,
    swing = 0
  const offsets: number[] = []
  for (let t = 0; t < seconds; t += dt) {
    if (player(t, view)) looked = t
    bow += rate * DEG * dt
    const was = view.yaw
    helm.turn('boat', bow, true, t - looked, dt, view)
    const now = wrap(view.yaw - bow)
    off = Math.max(off, Math.abs(now))
    if (t > 1) swing = Math.max(swing, Math.abs(view.yaw - was - rate * DEG * dt) / dt)
    offsets.push(now / DEG)
  }
  return { off: off / DEG, swing: swing / DEG, offsets, view, bow, helm }
}

test('with the mouse left alone the view keeps a little behind the bow of a turning boat', () => {
  const { off, offsets, view } = sail(90, 3)
  assert.ok(off > 12 && off < 15, `${off.toFixed(1)} degrees behind`)
  assert.ok(Math.abs(offsets.at(-1)! + BEHIND) < 0.6, 'settled')
  assert.equal(view.pitch, DOWN)
  assert.ok(sail(0, 2).off < 1e-9, 'and dead astern on a straight course')
})

test('a stray pixel from a resting hand does not leave the boat to turn away from the view', () => {
  // The mouse counts as moved every 0.4 seconds, without having turned the view at all.
  let next = 0
  const { off } = sail(90, 5, t => {
    if (t < next) return false
    next += 0.4
    return true
  })
  assert.ok(off < 15, `${off.toFixed(1)} degrees: it was 55 when the view stopped for the mouse`)
})

test('a look to the side is kept while the boat turns, then given up gently', () => {
  const look = 40 * DEG
  const { offsets, swing, view } = sail(90, 7, (t, view) => {
    if (Math.abs(t - 1) > dt / 2) return false
    view.yaw += look
    view.pitch = -0.9
    return true
  })
  const at = (t: number) => offsets[Math.round(t / dt)]
  // 40 degrees to the side of where it would have been, all the while it is kept.
  for (const t of [1.2, 1.8, 1 + HOLD - 0.05]) assert.ok(Math.abs(at(t) - (40 - BEHIND)) < 0.6, `${at(t)} at ${t} s`)
  assert.ok(at(1 + HOLD + EASE) + BEHIND > 8, 'not all at once')
  assert.ok(Math.abs(at(6.9) + BEHIND) < 0.6, 'back astern')
  assert.ok(view.pitch > -0.34, 'and looking down only a little again')
  // It used to come back at 260 degrees a second.
  assert.ok(swing > 30 && swing < 60, `${swing.toFixed(0)} degrees a second at most`)
})

test('at rest nothing follows, and a boat that sets off draws the view in behind it without a jerk', () => {
  const helm = new Helm(),
    view = { yaw: 90 * DEG, pitch: -0.8 }
  // Moored and swinging: the player looks at it from the side.
  for (let i = 0; i < 120; i++) helm.turn('boat', i * 0.002, false, 99, dt, view)
  assert.deepEqual(view, { yaw: 90 * DEG, pitch: -0.8 })
  let fastest = 0,
    first = 0
  const bow = 0.238
  for (let t = 0; t < 5; t += dt) {
    const was = view.yaw
    helm.turn('boat', bow, true, 99, dt, view)
    fastest = Math.max(fastest, Math.abs(view.yaw - was) / dt / DEG)
    if (t < 0.1) first = fastest
  }
  assert.ok(
    Math.abs(wrap(view.yaw - bow)) < 0.5 * DEG && Math.abs(view.pitch - DOWN) < 0.01,
    'astern, looking down a little',
  )
  // It used to start at 500 degrees a second.
  assert.ok(
    first < 20 && fastest > 40 && fastest < 76,
    `${first.toFixed(0)} then ${fastest.toFixed(0)} degrees a second at most`,
  )
  // From looking straight back over the stern it comes around at the same steady pace.
  const round = { yaw: bow + Math.PI - 0.01, pitch: DOWN }
  let quick = 0
  for (let t = 0; t < 6; t += dt) {
    const was = round.yaw
    helm.turn('boat', bow, true, 99, dt, round)
    quick = Math.max(quick, Math.abs(round.yaw - was) / dt / DEG)
  }
  assert.ok(quick < 76 && Math.abs(wrap(round.yaw - bow)) < DEG, `${quick.toFixed(0)} degrees a second`)
  // Another boat starts from its own bow, however far around that is.
  helm.rest()
  view.yaw = -2
  helm.turn('other', -2, true, 99, dt, view)
  helm.turn('other', -2, true, 99, dt, view)
  assert.ok(Math.abs(view.yaw + 2) < 1e-9)
})

/** What the bridge of a ship looks like from where her helm is seen, on a screen of this shape. */
const seen = (aspect: number, p: Vector3) => {
  const eye = overBridge(0, aspect, new Vector3()),
    camera = new PerspectiveCamera(60, aspect)
  camera.position.copy(eye)
  camera.rotation.set(LEVEL, -bridge(aspect).turn, 0, 'YXZ')
  camera.updateMatrixWorld()
  return p.clone().project(camera)
}
const SHAPES = [0.46, 0.75, 1.33, 1.78, 2.16]

test('over the bridge the captain and the bow are both in the picture, whatever its shape', () => {
  for (const aspect of SHAPES) {
    const { turn } = bridge(aspect)
    assert.ok(turn >= 0 && turn < 0.2, 'and the view is all but straight ahead')
    for (const [who, p] of [
      ['captain', new Vector3(0, 0.2, 0)],
      ['bow', new Vector3(0, -2.6, -8.5)],
    ] as const) {
      const at = seen(aspect, p)
      assert.ok(
        Math.abs(at.x) < 0.95 && Math.abs(at.y) < 0.95 && at.z < 1,
        `${who} at ${aspect}: ${at.x.toFixed(2)} ${at.y.toFixed(2)}`,
      )
    }
  }
})

test('all that is tall of hers is behind that eye', () => {
  // Her mast and her funnels, as far aft of the captain and as thick as they are in her plan.
  const stands = [
    { aft: 1.93, thick: 0.35 },
    { aft: 2.63, thick: 0.75 },
    { aft: 4.38, thick: 0.75 },
  ]
  for (const aspect of SHAPES) {
    const { aft, port, turn } = bridge(aspect)
    for (const s of stands) {
      // How far ahead of the eye its nearest side is, along the view: not at all.
      const ahead = (aft - s.aft) * Math.cos(turn) + port * Math.sin(turn)
      assert.ok(
        ahead < 0 && Math.hypot(aft - s.aft, port) > s.thick,
        `what stands ${s.aft} m aft is in view at ${aspect}`,
      )
    }
  }
})

test('whoever looks around from the bridge, or pulls back, sees the whole ship', () => {
  assert.equal(atBridge(0, 1), 1)
  assert.equal(atBridge(Math.PI, 1), 0)
  assert.equal(atBridge(2 * Math.PI, 1), 1, 'and a whole turn is none')
  assert.equal(atBridge(0, 2), 0)
})
