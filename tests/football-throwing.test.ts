import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Quaternion, Vector3 } from 'three'
import { Football } from '../src/core/football.ts'
import { empty, LIMIT } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { skeleton } from '../src/render/dress.ts'
import { Motion } from '../src/render/football/motion.ts'
import { figures, sim, STEP } from './football-figures.ts'

const dt = 1 / 120

/** A throw with a rusher this close, step by step: how far in front of his shoulder the passer's hand is. */
function throwing(gap: number) {
  const s = empty()
  s.phase = 'live'
  s.left = LIMIT - 2
  s.calls = [8, 4]
  align(s)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: i < 11 ? 45 : 58 })
  Object.assign(s.players[0], { x: 0, y: 18 })
  Object.assign(s.players[15], { x: 0, y: 18 + gap, vy: -7 })
  const snap = new Snap(s, () => 0.5),
    { bone, root } = skeleton(),
    motion = new Motion(0),
    seen: { gone: boolean; reach: number }[] = []
  motion.update(s, undefined, dt, true)
  for (let n = 0; n < 60; n++) {
    if (n === 1) snap.pass(0, 1)
    s.left -= dt
    if (snap.step(dt)) break
    motion.update(s, undefined, dt, false)
    motion.pose(s, bone, root, false, !s.flight)
    root.updateMatrixWorld(true)
    if (s.players[0].move !== 'throw') continue
    // Along the arm, seen from the chest: a figure faces down its own negative z.
    const arm = new Vector3(0, -1, 0).transformDirection(bone.armR.matrix)
    seen.push({ gone: s.passed, reach: -arm.z })
  }
  return seen
}
test('8-1-1: the arm stays cocked while the ball can still be knocked loose, and comes forward as it leaves the hand', () => {
  const hurried = throwing(2.1),
    held = hurried.filter(f => !f.gone),
    gone = hurried.filter(f => f.gone)
  assert.ok(held.length > 3, 'a rusher this close leaves a moment to hit the arm')
  // It may still be on its way back, and nothing else.
  for (const [n, f] of held.entries())
    if (n) assert.ok(f.reach < held[n - 1].reach + 0.01, `${f.reach} after ${held[n - 1].reach}`)
  // The whole swing follows, as on a throw nobody is near.
  const free = throwing(20)
  assert.ok(free.every(f => f.gone))
  // It starts from the ball at the chest there, and is up with this one after a moment.
  for (let n = 18; n < 30; n++) assert.ok(Math.abs(gone[n].reach - free[n].reach) < 0.15, `step ${n}`)
  assert.ok(gone[30].reach > held.at(-1)!.reach + 0.5)
})

const teams = figures()
/** The most that an arm or a hand turns in one frame, in degrees. */
const MOST = 32
/** How the passer's arms and hands are turned: the arms on the chest that carries them, and the hands on the arms. */
function joints(i: number) {
  const { armL, armR, handL, handR } = teams.players[i].fig.bone
  return [armL, armR, handL, handR].map(b => b.quaternion.clone())
}
const NAMES = ['left arm', 'right arm', 'left hand', 'right hand']
function steady(before: Quaternion[] | null, now: Quaternion[], name: string) {
  for (const [n, a] of now.entries()) {
    const by = before ? (a.angleTo(before[n]) * 180) / Math.PI : 0
    assert.ok(by < MOST, `${name}: the ${NAMES[n]} turns ${by} degrees`)
  }
}
/** How far up the throwing arm points, from -1 to 1. */
const raised = (i: number) => new Vector3(0, -1, 0).applyQuaternion(teams.players[i].fig.bone.armR.quaternion).y

test('the arm comes up and through over several frames, standing, on the run to either side and to throw it away', () => {
  const kinds = new Map<string, number>()
  for (const play of [0, 4, 8, 12])
    for (const roll of [-1, 0, 1])
      for (const away of [false, true]) {
        let seed = 7919 + play * 97 + roll
        const g = new Football(
          { drives: 2, huddle: 30, quarter: 0 },
          () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
        )
        g.join(0)
        g.ask(0, { do: 'format', seconds: 0 })
        g.ask(0, { do: 'kickoff' })
        const s = g.field,
          { snap } = s
        Object.assign(s, { spot: 40, line: 50 })
        g.ask(0, { do: 'call', play, snap })
        g.ask(0, { do: 'lock', snap })
        g.step(1.81)
        let since = -1,
          top = -1,
          before: Quaternion[] | null = null
        const p = s.players[0]
        for (let n = 0; s.phase === 'live' && n < 200 && since < 50; n++) {
          if (!s.passed) g.ask(0, { do: 'steer', snap, x: roll * 0.9, y: 0 })
          if (n > 75 && since < 0)
            g.ask(0, away ? { do: 'action', snap, button: 'yield' } : { do: 'pass', snap, target: 1 + (play % 4) })
          g.step(STEP)
          if (p.move === 'throw' && since < 0) {
            since = 0
            const kind = `${away ? 'away' : 'pass'} ${p.vx > 3 ? 1 : p.vx < -3 ? -1 : 0}`
            kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
          }
          teams.update(sim, s, STEP, 1, null)
          const now = joints(0)
          // Until a while after it, unless the passer has something else to do.
          if (since >= 0 && (p.move === 'throw' || p.move === 'idle')) {
            steady(before, now, `play ${play}, rolls ${roll}, ${since} frames into the throw`)
            top = Math.max(top, raised(0))
            if (since === 12) assert.ok(top > 0.75, `play ${play}, rolls ${roll}: the arm only gets up to ${top}`)
          }
          if (since >= 0) since++
          before = now
        }
      }
  assert.ok(kinds.size === 6, `${[...kinds]}`)
})
test('an arm that is drawn back to throw comes down again when a hit or a second thought ends it', () => {
  // The same player beside this one, who never thinks of throwing.
  const others = figures()
  for (const after of ['idle', 'down', 'churn'] as const)
    for (const drawn of [2, 5, 20]) {
      const fields = [true, false].map(() => {
          const s = empty()
          Object.assign(s, { phase: 'live', left: LIMIT - 2, calls: [8, 4], tuck: 1 })
          s.snap = 900 + drawn * 3 + after.length
          align(s)
          s.carrier = 0
          for (const [j, q] of s.players.entries()) Object.assign(q, { x: (j % 11) * 2 - 24, y: j < 11 ? 45 : 68 })
          Object.assign(s.players[0], { x: 0, y: 18 })
          return s
        }),
        name = `${after} after ${drawn} frames`
      let before: Quaternion[] | null = null
      for (let n = 0; n < 90; n++) {
        if (n === 20) Object.assign(fields[0].players[0], { move: 'throw', action: 0.45 })
        for (const [j, s] of fields.entries()) {
          if (n === 20 + drawn) {
            Object.assign(s.players[0], { move: after, action: 0 })
            if (after === 'churn')
              s.hold = {
                ...{ kind: 'pads', lead: 13, second: -1, third: -1 },
                ...{ age: 0, span: 0.5, mark: 18, drive: false, finish: false },
              }
          }
          if (s.hold) s.hold.age += STEP
          s.left -= STEP
          ;(j ? others : teams).update(sim, s, STEP, 1, null)
        }
        const now = joints(0)
        // A while after that, the player is on the way to something else.
        if (n < 35 + drawn) steady(before, now, `${name}, frame ${n - 20}`)
        before = now
      }
      const { armR } = others.players[0].fig.bone,
        off = (before![1].angleTo(armR.quaternion) * 180) / Math.PI
      assert.ok(off < 5, `${name}: the arm is still ${off} degrees from where it would be`)
    }
})
