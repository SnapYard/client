import assert from 'node:assert/strict'
import { test } from 'node:test'
import { empty, LIMIT, type Finish } from '../src/core/football/field.ts'
import { whistle } from '../src/core/football/drives.ts'
import { align } from '../src/core/football/plays.ts'
import { remember } from '../src/core/football/moments.ts'
import { Snap } from '../src/core/football/snap.ts'
import { latch } from '../src/core/football/wrap.ts'
import { Film } from '../src/render/football/replay.ts'

const dt = 1 / 120

/** A runner in the open field with half a second left on the countdown, and everybody else on the ground. */
function open(y = 30) {
  const s = empty()
  s.phase = 'live'
  s.left = 0.5
  s.seats[1].owner = 2
  s.seats[1].attack = 5
  align(s)
  Object.assign(s, { passed: true, carrier: 5 })
  for (const [i, p] of s.players.entries())
    Object.assign(p, { x: (i % 11) * 2 - 24, y: 4, move: 'down', action: 99, cool: 99 })
  Object.assign(s.players[5], { x: 0, y, move: 'idle', action: 0, cool: 0 })
  const snap = new Snap(s, () => 0.5)
  let time = 0
  const run = (steer: () => [number, number], until: () => boolean = () => false): Finish | null => {
    for (; time < 30 && !until(); time += dt) {
      s.left = Math.max(0, s.left - dt)
      const [x, y] = steer()
      snap.steer(1, x, y)
      const why = snap.step(dt)
      if (why) return why
    }
    return null
  }
  return { s, snap, run, time: () => time }
}
test('no countdown ends a play while the runner is still gaining ground', () => {
  const { s, run, time } = open()
  assert.equal(
    run(() => [0, 1]),
    'Touchdown',
  )
  assert.ok(time() > 4)
  assert.equal(s.left, 0)
})
test('a runner who stops, circles or runs the wrong way is whistled dead a moment after the countdown', () => {
  for (const steer of [
    (): [number, number] => [0, 0],
    (): [number, number] => [0, -1],
    (t: number): [number, number] => [Math.cos(t * 3), Math.sin(t * 3)],
  ]) {
    const { s, run, time } = open(50)
    // Nobody steers a runner who carries on by themselves, so a stop is held against a wall of friends.
    const why = run(() => {
      if (!steer(0)[0] && !steer(0)[1]) Object.assign(s.players[5], { y: 50, vy: 0 })
      return steer(time())
    })
    assert.equal(why, 'Time up')
    assert.ok(time() < 3.5, String(time()))
  }
})
test('a tackle under way when the countdown ends is played out', () => {
  const { s, run } = open()
  run(
    () => [0, 1],
    () => !s.left,
  )
  const p = s.players[5]
  Object.assign(s.players[15], { x: 0.4, y: p.y + 1.2, move: 'idle', action: 0, cool: 0 })
  latch(s, 15, false)
  assert.equal(
    run(
      () => [0, 1],
      () => !!s.hold && s.hold.age > 0.05,
    ),
    null,
  )
  assert.equal(
    run(() => [0, 1]),
    'Tackle',
  )
})
test('the replay shows the whole of a play that outlasts the countdown', () => {
  const { s, run } = open(20),
    film = new Film()
  s.snap = 7
  film.record(s)
  let ys: number[] = []
  const why = run(() => {
    film.record(s)
    ys.push(s.players[5].y)
    return [0, 1]
  })
  remember(s, 'Touchdown', 5, -1)
  whistle(s, { drives: 2, huddle: 30 }, why!)
  film.record(s)
  const { frames, count, last } = film as unknown as {
    frames: { t: number; field: typeof s }[]
    count: number
    last: { at: number }
  }
  ys = frames.slice(0, count).map(f => f.field.players[5].y)
  for (let n = 1; n < count - 1; n++) {
    assert.ok(frames[n].t > frames[n - 1].t)
    assert.ok(Math.abs(ys[n] - ys[n - 1]) < 0.4, `a jump of ${ys[n] - ys[n - 1]} yards`)
  }
  assert.ok(frames[count - 1].t > LIMIT + 3)
  assert.ok(last.at > LIMIT + 3, 'the score is where the film ends')
})
