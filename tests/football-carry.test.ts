import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Group, Raycaster, Vector3, type Quaternion } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { width, build } from '../src/core/football/builds.ts'
import { empty, LIMIT, type Field } from '../src/core/football/field.ts'
import { untilHit } from '../src/core/football/cover.ts'
import { protect, tackle } from '../src/core/football/contact.ts'
import { technique } from '../src/core/football/skills.ts'
import { Football } from '../src/core/football.ts'
import { board, accept } from '../src/net/football.ts'
import { skeleton } from '../src/render/dress.ts'
import { palmAt, type Side } from '../src/render/figure/hands.ts'
import { LONG, THICK } from '../src/render/football/hands.ts'
import { BADGE, NUMBER, onPads, onShell } from '../src/render/football/kit.ts'
import { HAND, type Bones } from '../src/render/football/rig.ts'
import { HEIGHT, YARD } from '../src/render/football/scale.ts'
import { Grip, contacts, reaching, type Reach } from '../src/render/football/reception.ts'
import { kickState } from '../src/core/football/match.ts'
import { Motion } from '../src/render/football/motion.ts'
import { Film } from '../src/render/football/replay.ts'

function duel(i: number, side: number, direction: number) {
  const s = empty()
  s.carrier = i
  s.phase = 'live'
  s.passed = true
  s.left = LIMIT - 2
  s.picked = i >= 11
  for (const p of s.players) p.y = 94
  const j = s.picked ? 2 : 19
  const v = width(s, i, j),
    x = Math.sin(direction),
    y = Math.cos(direction)
  Object.assign(s.players[i], { x: 0, y: 40, vx: 8 * x, vy: 8 * y })
  Object.assign(s.players[j], { x: v * (0.82 * y * side + 0.57 * x), y: 40 + v * (0.57 * y - 0.82 * x * side) })
  return { s, j }
}
function reach(s: Field, transfer = 1) {
  const i = s.carrier,
    motion = new Motion(i),
    figure = new Group(),
    { root, bone } = skeleton()
  figure.add(root)
  figure.scale.setScalar(HEIGHT)
  motion.update(s, undefined, 1 / 120, true)
  figure.rotation.y = motion.yaw
  motion.pose(s, bone, root, false, true, transfer)
  figure.updateMatrixWorld()
  const arm = s.tuck < 0 ? bone.armR : bone.armL
  const pad = s.players[s.fend],
    runner = s.players[i]
  const target = new Vector3(
    (pad.x - runner.x) * YARD,
    1.015 * build(s, s.fend).height * HEIGHT,
    (runner.y - pad.y) * YARD,
  )
  const shoulder = arm.getWorldPosition(new Vector3())
  const glove = new Vector3(-HAND[0] * s.tuck, HAND[1], 0).applyMatrix4(arm.matrixWorld)
  const ball = motion.tuck.center.clone().applyMatrix4(figure.matrixWorld)
  const pointing = glove.clone().sub(shoulder).normalize().dot(target.clone().sub(shoulder).normalize())
  return { pointing, target, glove, ball }
}
test('a stiff arm points the free glove at the tackler on either side, including on an interception return', () => {
  for (const i of [5, 1, 2, 3, 19])
    for (const side of [-1, 1])
      for (const yaw of [-0.25, 0, 0.25]) {
        const { s, j } = duel(i, side, (i >= 11 ? Math.PI : 0) + yaw)
        const p = s.players[i]
        technique(s, i)
        assert.equal(s.fend, j)
        assert.equal(s.tuck, -side)
        p.action = 0.24
        for (const step of ['power', 'through']) {
          if (step === 'through') assert.equal(tackle(s), null)
          assert.equal(p.move, step)
          const { pointing, target, glove, ball } = reach(s)
          assert.ok(pointing > 0.98)
          assert.ok(target.distanceTo(glove) < 0.32)
          assert.ok(target.distanceTo(ball) > target.distanceTo(glove) + 0.53)
        }
      }
})
test('the two hands meet during the transfer and a juke protects the ball on the side of the cut', () => {
  for (const side of [-1, 1]) {
    const { s, j } = duel(5, side, 0)
    protect(s, j)
    Object.assign(s.players[5], { move: 'juke', action: 0.15, vx: -side * 8, vy: 7 })
    const mid = reach(s, 0.48)
    assert.ok(mid.glove.distanceTo(mid.ball) < 0.35)
    const { target, glove, ball, pointing } = reach(s)
    assert.ok(pointing > 0.91)
    assert.ok(target.distanceTo(glove) + 0.52 < target.distanceTo(ball))
  }
})
/** About how far a point is from the leather, and negative inside it, in the player's own meters. */
function off(p: Vector3, center: Vector3, turn: Quaternion) {
  const v = p.clone().sub(center).applyQuaternion(turn.clone().invert())
  const k = Math.hypot(v.x / THICK, v.y / THICK, v.z / LONG)
  return (k * (k - 1)) / Math.hypot(v.x / THICK ** 2, v.y / THICK ** 2, v.z / LONG ** 2)
}
/** How the ball is held after this field has been played for a while: how far each palm is from it, and how far it is ahead of the
 * pads and out to the side, in the frame of the chest. */
function held(s: Field, motion: Motion, seconds: number, dt = 1 / 60) {
  const { root, bone } = skeleton()
  for (let t = 0; t < seconds; t += dt) motion.update(s, undefined, dt, false)
  motion.pose(s, bone, root, false, true)
  root.updateMatrixWorld(true)
  const { center, turn, cover } = motion.tuck,
    palm = (side: Side, b: Bones) => palmAt(side).applyMatrix4((side < 0 ? b.handL : b.handR).matrixWorld)
  const chest = bone.torso.worldToLocal(center.clone())
  return {
    cover,
    on: off(palm(s.tuck as Side, bone), center, turn),
    free: off(palm(-s.tuck as Side, bone), center, turn),
    side: chest.x * s.tuck * bone.torso.scale.x,
    // The pads are 0.19 m deep on the plain chest.
    gap: (-chest.z - 0.19) * bone.torso.scale.z,
  }
}
/** A runner at full speed, with every tackler far behind. */
function run(i: number, side: number) {
  const s = empty()
  Object.assign(s, { carrier: i, phase: 'live', passed: true, picked: i >= 11, left: LIMIT - 2, tuck: side })
  for (const [j, p] of s.players.entries()) p.y = Math.floor(j / 11) === Math.floor(i / 11) ? 5 : 95
  Object.assign(s.players[i], { x: 0, y: 40, vy: i >= 11 ? -8 : 8 })
  return s
}
const RUNNERS = [0, 1, 2, 3, 5, 8, 13, 18, 21]
test('in the open the ball is tucked against the chest under one arm, whoever carries it and at any point of the stride', () => {
  for (const i of RUNNERS)
    for (const side of [-1, 1]) {
      const s = run(i, side),
        motion = new Motion(i)
      motion.update(s, undefined, 1 / 60, true)
      for (let n = 0; n < 12; n++) {
        const h = held(s, motion, 0.05),
          at = [i, side, n, JSON.stringify(h)].join(' ')
        assert.equal(h.cover, 0, at)
        assert.ok(Math.abs(h.on) < 0.004, at)
        assert.ok(h.free > 0.1, at)
        // Its middle is no farther ahead of the pads than its own thickness, and well inside the elbow.
        assert.ok(h.gap > 0 && h.gap < THICK + 0.03, at)
        assert.ok(h.side > 0.05 && h.side < 0.2, at)
      }
    }
})
test('both hands are on the ball before a tackler arrives and through the wrap, and one again when they miss', () => {
  for (const i of RUNNERS)
    for (const side of [-1, 1]) {
      const s = run(i, side),
        motion = new Motion(i),
        j = i >= 11 ? 5 : 16,
        d = s.players[j],
        sign = i >= 11 ? -1 : 1
      motion.update(s, undefined, 1 / 60, true)
      // They run at each other from 9 yards.
      Object.assign(d, { x: 0.2, y: 40 + 9 * sign, vy: -7 * sign })
      const both = (h: ReturnType<typeof held>, when: string) => {
        const at = [i, side, when, JSON.stringify(h)].join(' ')
        assert.equal(h.cover, 1, at)
        assert.ok(Math.abs(h.on) < 0.005 && Math.abs(h.free) < 0.005, at)
        assert.ok(h.gap > 0 && h.gap < THICK + 0.03, at)
      }
      const touch = width(s, i, j)
      let last = held(s, motion, 0.001)
      assert.equal(last.cover, 0)
      while (Math.abs(d.y - s.players[i].y) > touch + 0.2) {
        d.y -= (15 / 60) * sign
        last = held(s, motion, 1 / 61)
      }
      both(last, 'before the hit')
      s.hold = {
        kind: 'pads',
        lead: j,
        second: -1,
        third: -1,
        age: 0,
        span: 0.6,
        mark: 40,
        drive: false,
        finish: false,
      }
      Object.assign(d, { move: 'wrap', link: i })
      s.players[i].move = 'churn'
      for (; s.hold.age < 0.6; s.hold.age += 0.1) both(held(s, motion, 0.1), 'in the wrap')
      s.hold = null
      Object.assign(d, { move: 'down', link: -1 })
      s.players[i].move = 'idle'
      last = held(s, motion, 1 / 61)
      assert.ok(last.cover > 0.9, 'the hand does not jump off')
      assert.equal(held(s, motion, 0.6).cover, 0)
    }
})
test('a stiff arm and a juke leave one hand on the ball, and the other comes back when they are over', () => {
  for (const move of ['power', 'juke'] as const)
    for (const side of [-1, 1]) {
      const { s, j } = duel(5, side, 0),
        p = s.players[5],
        motion = new Motion(5)
      protect(s, j)
      motion.update(s, undefined, 1 / 60, true)
      assert.equal(held(s, motion, 0.3).cover, 1)
      Object.assign(p, { move, action: 0.2 })
      const h = held(s, motion, 0.15)
      assert.equal(h.cover, 0)
      assert.ok(Math.abs(h.on) < 0.004 && h.free > 0.15, move + JSON.stringify(h))
      p.move = 'idle'
      assert.equal(held(s, motion, 0.3).cover, 1)
    }
})
test('only a tackler who can get there counts as a danger', () => {
  const s = run(5, 1),
    d = s.players[16]
  const near = (over: object) => {
    Object.assign(d, { x: 0, y: 45, vx: 0, vy: -7, move: 'idle' }, over)
    return untilHit(s)
  }
  assert.ok(near({}) < 0.3)
  assert.equal(near({ move: 'down' }), Infinity)
  assert.equal(near({ move: 'engaged' }), Infinity)
  assert.equal(near({ vy: 12 }), Infinity, 'running away from the runner')
  assert.equal(near({ x: 5, y: 42, vy: -7 }), Infinity, 'passes well clear')
  assert.equal(near({ y: 80 }), Infinity)
  assert.equal(near({ y: 42 }), 0)
})
test('the film shows the second hand going on when it did in the play', () => {
  const s = run(5, 1),
    film = new Film(),
    live = new Motion(5),
    seen: { left: number; cover: number }[] = [],
    dt = 1 / 60
  s.snap = 3
  Object.assign(s.players[16], { x: 0.3, y: 62, vy: -7 })
  live.update(s, undefined, dt, true)
  for (let n = 0; n < 80; n++) {
    s.left -= dt
    s.players[5].y += 8 * dt
    s.players[16].y -= 7 * dt
    if (Math.abs(s.players[16].y - s.players[5].y) < width(s, 5, 16)) break
    live.update(s, undefined, dt, false)
    film.record(s)
    seen.push({ left: s.left, cover: live.tuck.cover })
  }
  assert.ok(seen[0].cover === 0 && seen.at(-1)!.cover === 1)
  s.gain = 6
  s.result = 'Tackle'
  s.phase = 'dead'
  s.left = 2.45
  film.record(s)
  film.watch(s)
  const shown = new Motion(5)
  let compared = 0
  for (let n = 0; n < 900; n++) {
    film.update(s, dt)
    const shot = film.current
    if (!shot) continue
    shown.update(shot.field, undefined, dt * shot.speed, shot.start)
    const then = seen.find(v => Math.abs(v.left - shot.field.left) < dt / 2)
    if (shot.field.phase !== 'live' || !then) continue
    assert.ok(Math.abs(then.cover - shown.tuck.cover) < 0.25, [then.left, then.cover, shown.tuck.cover].join(' '))
    compared++
  }
  assert.ok(compared > 20)
})
test('a guest sees the same tackler and protected side, which clear before the next down', () => {
  const host = new Football({ drives: 2, huddle: 20 }, () => 0.41),
    guest = new Football({ drives: 2, huddle: 20 }, () => 0.41)
  host.ask(0, { do: 'kickoff' })
  const s = host.field
  host.ask(0, { do: 'lock', snap: s.snap })
  host.step(1.82)
  s.passed = true
  Object.assign(s.players[s.carrier], { vx: 0, vy: 6 })
  Object.assign(s.players[19], { x: s.players[s.carrier].x + 2, y: s.players[s.carrier].y + 1 })
  protect(s, 19)
  assert.equal(accept(guest, 0, board(host, 0)), true)
  assert.equal(guest.field.fend, 19)
  assert.equal(guest.field.tuck, -1)
  for (let n = 0; n < 2400 && s.phase === 'live'; n++) host.step(1 / 120)
  host.ask(0, { do: 'huddle', snap: s.snap })
  assert.equal(s.phase, 'huddle')
  assert.equal(s.fend, -1)
  assert.equal(s.tuck, 1)
})

test('the replay tracks a deflection and a second pair of hands on the catch', () => {
  const a = empty(),
    b = empty(),
    c = empty()
  a.flight = { from: { x: 0, y: 30 }, to: { x: 5, y: 48 }, target: 1, duration: 0.9, age: 0.81, loft: 1.6, high: false }
  b.flight = {
    ...a.flight,
    from: { x: 4, y: 47 },
    to: { x: 1, y: 49 },
    age: 0.31,
    duration: 0.59,
    tip: { by: 18, height: 1.83 },
  }
  c.catch = { who: 3, opponent: 18, time: 2.44, hands: 1, sideline: false, yard: 48 }
  const plays = contacts(
    [
      { t: 2, field: a },
      { t: 2.07, field: b },
      { t: 2.44, field: c },
    ],
    3,
  )
  assert.equal(reaching(plays, 2.06)?.player, 18)
  assert.equal(reaching(plays, 2.07)?.kind, 'touch')
  assert.equal(reaching(plays, 2.44)?.player, 3)
  assert.ok(reaching(plays, 2.44)!.facing < 0)
  assert.equal(reaching(plays, 2.72), undefined)
})
test('gloves meet the ball clear of the face mask at the catch point, even when diving or taking a high pass', () => {
  for (const [move, kind, life] of [
    ['toes', 'hands', 0.33],
    ['pin', 'hands', 0.29],
    ['high', 'overhead', 0.28],
    ['snag', 'one', 0.31],
    ['layout', 'dive', 0.23],
    ['swat', 'touch', 0.17],
  ] as const)
    for (const i of [1, 2, 3, 21])
      for (const side of [-1, 1]) {
        const s = empty(),
          { bone, root } = skeleton(),
          entry = new Grip(),
          motion = new Motion(i)
        const r: Reach = { age: 0, at: 3, kind, height: kind === 'overhead' ? 2.8 : 1.64, facing: 1.73, player: i }
        s.carrier = i
        s.left = LIMIT - 3
        s.phase = 'live'
        s.passed = true
        s.tuck = side
        Object.assign(s.players[i], { x: -22, y: 38, vy: 6, move, action: life })
        motion.update(s, undefined, 1 / 60, true, r)
        motion.pose(s, bone, root, false, true)
        entry.fit(r, bone, root, side)
        root.updateMatrixWorld(true)
        const head = new Vector3(0, 0.23, 0).applyMatrix4(bone.head.matrixWorld)
        assert.ok(entry.center.distanceTo(head) >= 0.462, 'no helmet clipping')
        const count = kind === 'hands' || kind === 'overhead' ? 2 : 1
        for (const hand of count === 2 ? [-1, 1] : [side]) {
          const palm = palmAt(hand as Side).applyMatrix4((hand > 0 ? bone.handR : bone.handL).matrixWorld)
          const dist = palm.distanceTo(entry.center)
          assert.ok(Math.abs(dist - THICK) < 0.04, [move, i, side, hand, dist].join(' '))
          // The palm, and not the back of the hand, is on the ball.
          const over = palmAt(hand as Side, THICK).applyMatrix4((hand > 0 ? bone.handR : bone.handL).matrixWorld)
          assert.ok(
            over.distanceTo(entry.center) < 0.035,
            [move, i, side, hand, over.distanceTo(entry.center)].join(' '),
          )
        }
      }
})

test('the holder sets the kick on its point and pulls the other hand clear of the boot', () => {
  for (const t of [-0.21, -0.07, -0.01])
    for (const off of [0, 1]) {
      const s = empty(),
        i = off * 11 + 5,
        { bone, root } = skeleton()
      s.offense = off
      s.unit = 'field goal'
      s.phase = 'live'
      s.left = 21
      s.kick = { ...kickState(), from: 65, stage: 'approach', elapsed: t }
      Object.assign(s.players[i], { move: 'holder', x: 1.1, y: 65.17 })
      const motion = new Motion(i),
        fig = new Group()
      motion.update(s, undefined, 1 / 120, true)
      fig.add(root)
      fig.position.set(1.1 * YARD, 0, -0.17 * YARD)
      fig.scale.setScalar(HEIGHT)
      fig.rotation.y = motion.yaw
      motion.pose(s, bone, root, false, false)
      fig.updateMatrixWorld(true)
      const ball = new Vector3(0, 0.22, 0)
      const gloved = palmAt(-1).applyMatrix4(bone.handL.matrixWorld)
      const away = palmAt(1).applyMatrix4(bone.handR.matrixWorld)
      assert.ok(gloved.distanceTo(new Vector3(0, 0.51, 0)) < 0.15)
      assert.ok(away.distanceTo(ball) > 0.54)
    }
})
test('the returner fields the kick with two gloves, but a downed punt has no catch', () => {
  const air = empty()
  air.offense = 1
  air.phase = 'live'
  air.unit = 'punt'
  air.kick = { ...kickState(), stage: 'air' }
  for (const caught of [true, false]) {
    const last = structuredClone(air)
    last.kick!.stage = caught ? 'return' : 'down'
    const reach = reaching(
      contacts(
        [
          { t: 4.78, field: air },
          { t: 4.8, field: last },
        ],
        2,
      ),
      4.8,
    )
    assert.equal(reach?.player, caught ? 10 : undefined)
    if (caught) assert.equal(reach?.kind, 'hands')
  }
})
test('numbers and badges lie on the pads and the helmet, and nothing of the kit covers them', async () => {
  const bytes = readFileSync(new URL('../public/assets/stadium.glb', import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  const model = (name: string) => {
    const o = scene.children.find(o => ((o.userData.name as string | undefined) ?? o.name) === name)!
    // It hangs from its own joint.
    o.position.set(0, 0, 0)
    o.updateMatrixWorld(true)
    return o
  }
  for (const [name, wide, tall, places] of [
    ['pads', NUMBER.w * 0.8, NUMBER.h * 0.6, [onPads(-1), onPads(1)]],
    ['shell', BADGE.w * 0.8, BADGE.h * 0.8, [onShell(-1), onShell(1)]],
  ] as const) {
    const shape = model(name)
    for (const place of places)
      for (const x of [-0.5, 0, 0.5])
        for (const y of [-0.5, 0, 0.5]) {
          const eye = new Vector3(x * wide, y * tall, 0.1).applyMatrix4(place),
            ray = new Raycaster(eye, new Vector3(0, 0, -1).transformDirection(place)),
            under = ray.intersectObject(shape, true)[0]?.distance - 0.1
          assert.ok(under > 0.0005 && under < 0.02, `${name} ${x} ${y}: ${under}`)
        }
  }
})
