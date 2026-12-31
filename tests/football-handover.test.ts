import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { Football } from '../src/core/football.ts'
import { empty, LIMIT, SIDE, type Field } from '../src/core/football/field.ts'
import { rest } from '../src/core/football/moments.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { palmAt, type Side } from '../src/render/figure/hands.ts'
import { LONG, THICK } from '../src/render/football/hands.ts'
import type { Shot } from '../src/render/football/replay.ts'
import { HEIGHT } from '../src/render/football/scale.ts'
import { figures, seen, sim, STEP, turned, where as placed, type Where } from './football-figures.ts'

// Whenever one way to hold the ball gives way to another, it stays on a palm. These step through the whole of every change with the
// figures and the ball as they are drawn, and measure from the palms to the leather.

const teams = figures()

/** Meters from the middle of a palm to the leather. */
function gap(i: number, side: Side) {
  const { root, bone } = teams.players[i].fig
  root.updateMatrixWorld(true)
  const v = palmAt(side)
    .applyMatrix4((side < 0 ? bone.handL : bone.handR).matrixWorld)
    .sub(teams.ball.position)
    .applyQuaternion(teams.ball.quaternion.clone().invert())
    .divideScalar(HEIGHT)
  const k = Math.hypot(v.x / THICK, v.y / THICK, v.z / LONG)
  return Math.abs((HEIGHT * (k * (k - 1))) / Math.hypot(v.x / THICK ** 2, v.y / THICK ** 2, v.z / LONG ** 2))
}
const ON = 0.012
let snap = 100
/** A runner in the open, with every tackler far behind. */
function run(i: number, side: number, more: Partial<Field> = {}) {
  const s = empty()
  Object.assign(s, { carrier: i, phase: 'live', passed: true, picked: i >= 11, left: LIMIT - 2, tuck: side })
  // Room for whatever the snap decides, like which celebration it is.
  Object.assign(s, { snap: (snap += 4) }, more)
  for (const [j, p] of s.players.entries()) p.y = Math.floor(j / 11) === Math.floor(i / 11) ? 5 : 95
  Object.assign(s.players[i], { x: 0, y: 40, vy: i >= 11 ? -8 : 8 })
  return s
}
/** Plays so many seconds, with a change before every step, and has the ball on a palm of whoever has it throughout. */
function through(s: Field, seconds: number, name: string, change?: (t: number) => void, shot: Shot | null = null) {
  let far = 0
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    change?.(n * STEP)
    for (const p of s.players) p.action = Math.max(0, p.action - STEP)
    s.left -= STEP
    teams.update(sim, s, STEP, 1, null, shot)
    const off = Math.min(gap(s.carrier, 1), gap(s.carrier, -1))
    far = Math.max(far, off)
    assert.ok(off < ON, `${name}: ${(off * 100).toFixed(1)} cm at ${(n * STEP).toFixed(2)} s`)
  }
  return far
}
const RUNNERS = [1, 3, 5, 8, 13, 21],
  SIDES = [-1, 1]
const each = (fn: (i: number, side: number, name: string) => void) => {
  for (const i of RUNNERS) for (const side of SIDES) fn(i, side, `player ${i}, side ${side}`)
}

test('the ball stays on the palm from the run into every celebration, also in the film', () => {
  each((i, side, name) => {
    for (const kind of [0, 1, 2, 3])
      for (const film of [false, true]) {
        const s = run(i, side),
          shot = film ? ({ field: s, start: false, speed: 1 } as unknown as Shot) : null
        while ((s.snap + 3 * i + s.drive) % 4 !== kind) s.snap++
        through(s, 0.4, name, undefined, shot)
        Object.assign(s, { phase: 'dead', result: 'Touchdown', left: 3.9 })
        // A spike leaves the hand 0.98 s after the whistle.
        through(s, kind === 0 ? 0.95 : 1.6, `${name}, celebration ${kind}`, undefined, shot)
      }
  })
})
test('the ball stays on the palm down from a dive, through a tackle, and while they get up', () => {
  each((i, side, name) => {
    const s = run(i, side)
    through(s, 0.4, name)
    s.hold = {
      ...{ kind: 'pads', lead: i >= 11 ? 2 : 13, second: -1, third: -1 },
      ...{ age: 0, span: 0.5, mark: 40, drive: false, finish: false },
    }
    s.players[i].move = 'churn'
    through(s, 0.3, `${name}, held`, () => (s.hold!.age += STEP))
    Object.assign(s, { phase: 'dead', result: 'Tackle', left: 2.45 })
    s.players[i].move = 'down'
    through(s, 2.3, `${name}, tackled`)
    const d = run(i, side, { catch: { who: i, time: 2, opponent: -1 } as unknown as Field['catch'] })
    Object.assign(d.players[i], { move: 'layout', action: 0.02 })
    Object.assign(d, { phase: 'dead', result: 'Touchdown', left: 3.9 })
    through(d, 1.5, `${name}, dive`)
  })
})
test('a catch settles into the tuck without leaving the hand', () => {
  for (const [move, action] of [
    ['pin', 0.29],
    ['snag', 0.31],
    ['high', 0.28],
    ['reach', 0.21],
    ['toes', 0.33],
  ] as const)
    each((i, side, name) => {
      const s = run(i, side, { catch: { who: i, time: 2, opponent: -1 } as unknown as Field['catch'] })
      Object.assign(s.players[i], { move, action })
      through(s, 0.7, `${name}, ${move}`)
    })
})
test('the ball goes from one side to the other in the hands, also before it has settled', () => {
  each((i, side, name) => {
    for (const settled of [0.05, 0.12, 0.5]) {
      const s = run(i, side, { exchange: true, passed: false })
      through(s, 0.1, name)
      Object.assign(s, { exchange: false, passed: true })
      through(s, settled, name)
      s.tuck = -side
      through(s, 0.3, `${name}, across after ${settled}`)
      s.tuck = side
      through(s, 0.3, `${name}, and back`)
    }
  })
})
test('the ball stays on the palm into a knee, a spike of the clock or a throw, and back', () => {
  for (const move of ['kneel', 'spike', 'throw'] as const)
    for (const i of [0, 11])
      for (const side of SIDES) {
        const s = run(i, side, { offense: i ? 1 : 0, picked: false }),
          name = `${move} ${i} ${side}`
        through(s, 0.4, name)
        Object.assign(s.players[i], { move, action: 9 })
        through(s, 0.4, `${name}, in`)
        s.players[i].move = 'idle'
        through(s, 0.4, `${name}, out`)
      }
})
test('at a handoff both have a palm on the ball when it changes hands', () => {
  for (const offense of [0, 1])
    for (const from of [-0.95, 0, 0.95]) {
      const q = offense * 11,
        b = q + 5,
        name = `${offense}, from ${from}`,
        s = run(q, 1, { offense, picked: false, passed: false, exchange: true, left: LIMIT - 0.2 })
      Object.assign(s.players[q], { x: 0, y: 40, vy: 0 })
      const behind = 40 - Math.sqrt(1.36 ** 2 - from ** 2)
      through(s, 0.6, `${name}, before`, t =>
        Object.assign(s.players[b], { x: from, y: behind - 6 * Math.max(0, 0.4 - t), vy: 6 }),
      )
      assert.ok(gap(q, 1) < ON && gap(b, 1) < ON, `${name}: ${gap(q, 1)} ${gap(b, 1)}`)
      Object.assign(s, { exchange: false, passed: true, carrier: b })
      Object.assign(s.players[q], { move: 'give', action: 0.43 })
      const was = teams.ball.position.clone()
      through(s, STEP, `${name}, given`)
      assert.ok(teams.ball.position.distanceTo(was) < 0.2, `${name}: it leaps ${teams.ball.position.distanceTo(was)}`)
      through(s, 0.6, `${name}, after`, () => {
        s.players[b].x += from * STEP
        s.players[b].y += 5 * STEP
      })
    }
})

// The whistle changes nothing by itself: whoever is in the middle of something goes on from where they were.

const where = (i: number) => placed(teams, i)

/** Sixty downs, as they are drawn. The play picker stays where the player left it, so without a new choice the same play comes
 * again and again. Otherwise there is a bit of everything. */
function downs(repeated: boolean, seed: number, look: (s: Field, now: Where[], before: Where[], was: string) => void) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    g = new Football({ drives: 400, huddle: 1 }, random)
  g.ask(0, { do: 'kickoff' })
  let before: Where[] = [],
    was = '',
    count = 0
  for (let n = 0; n < 60_000 && count < 60; n++) {
    if (g.field.phase === 'huddle') g.ask(0, { do: 'lock', snap: g.field.snap })
    if (!repeated) Object.assign(g, { called: [[], []] })
    g.step(STEP)
    const s = seen(g.field)
    if (s.phase === 'live' || s.phase === 'dead') {
      teams.update(sim, s, STEP, 1, null)
      const now = teams.players.map((_, i) => where(i))
      count += +(s.phase === 'dead' && was === 'live')
      look(s, now, before, was)
      before = now
    }
    was = s.phase
  }
  assert.equal(count, 60)
}
for (const repeated of [false, true]) {
  const plays = repeated ? 'the same play again and again' : 'all kinds of plays'
  test(`the whistle moves no arm and no ball, whatever everybody is in the middle of: ${plays}`, () => {
    const whistles = new Map<string, number>()
    let caught = 99
    downs(repeated, 11, (s, now, before, was) => {
      caught = s.flight ? -1 : caught + 1
      if (s.phase !== 'dead' || was !== 'live') return
      for (const [i, p] of s.players.entries()) {
        const name = `${p.move} of player ${i} in play ${s.snap}, ${s.result}`,
          carries = i === s.carrier && !s.flight && !s.fumble
        // Whoever pushes somebody keeps an open hand on them, wherever they go.
        assert.ok(turned(before[i], now[i]) < (carries ? 8 : 40), `${name}: ${turned(before[i], now[i])} degrees`)
        assert.ok(
          before[i].at.distanceTo(now[i].at) < 0.2,
          `${name}: all of them ${before[i].at.distanceTo(now[i].at)}`,
        )
        // A pass that was caught within the last few frames is still on its way into the hands.
        const most = caught < 5 ? 0.6 : 0.04
        if (carries) assert.ok(before[i].ball.distanceTo(now[i].ball) < most, `${name}: the ball`)
        if (carries) whistles.set(p.move, (whistles.get(p.move) ?? 0) + 1)
      }
    })
    assert.ok(whistles.get('churn') && (repeated || whistles.get('idle')), 'tackles and runners in their stride')
  })
  test(`arms and ball come together at a catch or an interception, and neither leaps: ${plays}`, () => {
    let catches = 0,
      picks = 0,
      dives = 0,
      still = 0
    for (const seed of [1, 2, 3]) {
      let since = 99,
        flew = false
      const last = new Vector3()
      downs(repeated, seed, (s, now, before) => {
        const i = s.carrier
        if (s.catch?.who === i && !s.flight && flew) {
          dives += +(s.players[i].move === 'layout')
          since = 0
          catches++
          picks += +s.picked
        }
        if (since < 14 && s.catch?.who === i && !s.fumble) {
          const name = `seed ${seed}, play ${s.snap}, ${s.players[i].move} of player ${i}, ${since} frames after the catch`,
            arms = turned(before[i], now[i]),
            far = last.distanceTo(teams.ball.position)
          assert.ok(arms < (since ? 40 : 8), `${name}: ${arms} degrees`)
          // Farthest goes a tipped ball that hangs two meters from the hands when it is awarded.
          assert.ok(far < 0.65, `${name}: the ball goes ${far} m`)
          // But for a diver, who holds it out in both hands until they land.
          still = since && s.phase === 'live' && s.players[i].move !== 'layout' && arms < 0.001 ? still + 1 : 0
          assert.ok(still < 4, `${name}: the arms are frozen`)
          if (since > 9) assert.ok(Math.min(gap(i, 1), gap(i, -1)) < ON, `${name}: the ball is in no hand`)
        }
        since++
        flew = !!s.flight
        last.copy(teams.ball.position)
      })
    }
    assert.ok(
      catches > 40 && picks && dives,
      `${catches} catches, ${picks} of them interceptions and ${dives} in a dive`,
    )
  })
}
/** Meters from the ball to the middle between both palms, and from its leather to the middle of the head. */
function between(i: number) {
  const { root, bone } = teams.players[i].fig
  root.updateMatrixWorld(true)
  const [l, r] = ([-1, 1] as const).map(side =>
      palmAt(side).applyMatrix4((side < 0 ? bone.handL : bone.handR).matrixWorld),
    ),
    { position, scale } = teams.ball
  return {
    hands: position.distanceTo(l.add(r).multiplyScalar(0.5)),
    head: position.distanceTo(bone.head.localToWorld(new Vector3(0, 0.23, 0))) - 0.129 * scale.x,
  }
}
/** The helmet and its face mask, from the middle of the head. */
const HELMET = 0.37
/** The palms are on the ball from both sides and a little from below, so their middle is this far from its own. */
const HELD = 0.1
for (const i of [1, 12])
  test(`a diver closes both hands on the ball and keeps it between them until they land: ${i < 11 ? 'a receiver' : 'an interception'}`, () => {
    const caught: string[] = []
    for (const [way, dx, dy] of [
      ['left', -5.2, 0],
      ['right', 5.2, 0],
      ['over the shoulder', 0, 5.2],
      ['back to the ball', 0, -5.2],
      ['ahead to the left', -3.7, 3.7],
      ['ahead to the right', 3.7, 3.7],
    ] as const)
      for (const tuck of SIDES)
        for (const low of [false, true])
          for (const x of [0, SIDE - 0.85]) {
            const name = `${way}, ball last on side ${tuck}, ${low ? 'low' : 'lofted'}, at ${x}`,
              s = empty(),
              p = s.players[i],
              to = { x, y: 60 }
            Object.assign(s, { phase: 'live', left: LIMIT - 3, spot: 40, line: 50, calls: [8, 4], passed: true, tuck })
            s.snap = snap += 4
            s.seats[2].owner = i < 11 ? 1 : 0
            align(s)
            const down = new Snap(s, () => 0)
            for (const [j, q] of s.players.entries()) Object.assign(q, { x: (j % 11) * 2 - 24, y: j < 11 ? 4 : 90 })
            s.flight = {
              ...{ target: 1, from: { x: 0, y: 34 }, to, age: 0.4, duration: 1.2 },
              ...{ loft: low ? 0.2 : 1.6, high: false },
            }
            Object.assign(p, { x: x - dx, y: 60 - dy, vx: dx * 1.15, vy: dy * 1.15 })
            let dove = false,
              near = Infinity,
              frames = 0,
              why: string | null = null
            for (let n = 0; n < 120 && !why && p.move !== 'grounded'; n++) {
              if (!dove && s.flight && s.flight.duration - s.flight.age < 0.33) {
                Object.assign(p, { move: 'layout', action: 0.49, cool: 1.5 })
                const left = s.flight.duration - s.flight.age
                Object.assign(p, { vx: (to.x - p.x) / (left + 0.1), vy: (to.y - p.y) / (left + 0.1) })
                dove = true
              }
              for (let k = 0; k < 2 && !why; k++) {
                s.left -= STEP / 2
                why = down.step(STEP / 2)
              }
              teams.update(sim, s, STEP, 1, null)
              if (s.flight || s.carrier !== i || p.move !== 'layout') continue
              const { hands, head } = between(i)
              frames++
              assert.ok(
                hands < Math.max(near, HELD) + 0.004,
                `${name}: ${hands} m from between the hands, after ${near}`,
              )
              near = Math.min(near, hands)
              assert.ok(head > HELMET, `${name}, frame ${frames}: the ball is ${head} m from the middle of the head`)
              if (frames > 8)
                assert.ok(gap(i, 1) < ON && gap(i, -1) < ON, `${name}: in both hands, not ${gap(i, 1)} ${gap(i, -1)}`)
            }
            if (frames > 5) caught.push(way)
          }
    assert.equal(new Set(caught).size, 6, `${caught}`)
  })
test('a diver holds the ball out ahead over the goal line, and brings it in only after landing', () => {
  const seeded = (seed: number) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
    start = 411798620
  // With the whistle as the play has it, and held back until the diver is on the ground.
  for (const late of [false, true]) {
    const g = new Football({ drives: 2, huddle: 30, quarter: 0 }, seeded(start))
    const inner = g as unknown as {
      random: () => number
      play: { step: (dt: number) => string | null; held?: boolean } | null
    }
    g.join(0)
    inner.random = seeded(start)
    g.ask(0, { do: 'format', seconds: 0 })
    g.ask(0, { do: 'kickoff' })
    inner.random = seeded(start)
    const s = g.field
    Object.assign(s, { spot: 80, line: 90, down: 1, points: [21, 24] })
    g.ask(0, { do: 'call', play: 11, snap: s.snap })
    g.ask(0, { do: 'lock', snap: s.snap })
    let live = 0,
      dove = false,
      scored = false,
      ahead = 0,
      whistle = 0,
      before: Where | null = null
    for (let n = 0; n < 700 && whistle < 90; n++) {
      if (s.phase === 'live') {
        if (live === 128) g.ask(0, { do: 'pass', snap: s.snap, target: 4 })
        if (live > 128) g.ask(0, { do: 'steer', snap: s.snap, x: 0, y: s.flight ? 0 : 1 })
        const f = s.flight
        if (live > 128 && f && !dove && f.duration - f.age < 0.29) {
          g.ask(0, { do: 'action', snap: s.snap, button: 'skill' })
          dove = true
        }
        live++
      }
      const { play } = inner
      if (late && play && !play.held) {
        const step = play.step.bind(play)
        play.held = true
        play.step = dt => {
          const why = step(dt)
          scored ||= why === 'Touchdown'
          const p = s.players[s.carrier]
          return !scored ? why : p.move !== 'layout' || p.action < 0.025 ? 'Touchdown' : null
        }
      }
      g.step(STEP / 2)
      g.step(STEP / 2)
      if (s.phase !== 'live' && s.phase !== 'dead') continue
      const now = seen(s)
      teams.update(sim, now, STEP, 1, null)
      if (!s.catch) continue
      const at = where(4),
        stop = s.phase === 'dead' ? rest(now) - now.left : 0,
        p = s.players[4],
        name = `${late ? 'late' : 'early'} whistle, ${s.phase} ${stop.toFixed(2)}`
      if (p.move === 'layout' && p.action > stop) {
        ahead++
        const past = teams.players[4].fig.bone.torso.worldToLocal(teams.ball.position.clone()).y
        // On the first frame it is still on its way into the hands.
        assert.ok(past > (ahead > 1 ? 0.68 : 0.6), `${name}: the ball is out past the shoulders, at ${past}`)
      }
      if (before) {
        assert.ok(turned(before, at) < (stop ? 20 : 8), `${name}: ${turned(before, at)} degrees in one frame`)
        // Two more frames bring it there, at the speed of a pass.
        const most = ahead > 1 && ahead < 4 ? 0.3 : 0.17
        assert.ok(before.ball.distanceTo(at.ball) < most, `${name}: ${before.ball.distanceTo(at.ball)} m in one frame`)
      }
      if (s.phase === 'dead') {
        whistle++
        if (stop > 0.5 && stop < 0.9) assert.ok(at.ball.z > -1.15 && gap(4, 1) < ON, `${name}: tucked`)
      }
      before = at
    }
    assert.equal(s.result, 'Touchdown')
    assert.ok(ahead > 5 && whistle === 90, `${ahead} frames of the dive`)
  }
})
