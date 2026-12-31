import assert from 'node:assert/strict'
import { test } from 'node:test'
import { width } from '../src/core/football/builds.ts'
import { tackle } from '../src/core/football/contact.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { actionFor, empty, LENGTH, LIMIT, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { clock } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { latch } from '../src/core/football/wrap.ts'

const dt = 1 / 120,
  spec = { drives: 2, huddle: 30 }

function live(over: Partial<Field>) {
  const s = empty()
  s.phase = 'live'
  s.left = LIMIT - 2
  align(s)
  Object.assign(s, { passed: true, carrier: 5, spot: 30, line: 40 }, over)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: i < 11 ? 5 : 95 })
  return { s, snap: new Snap(s, () => 0.5) }
}
/** Wrapped up with his middle at `y`, and played to the whistle. How far his middle got, and the whistle. */
function stopped(over: Partial<Field>, y: number) {
  const { s, snap } = live(over),
    p = s.players[s.carrier],
    way = s.picked ? -1 : 1,
    tackler = s.picked ? 5 : 15
  Object.assign(p, { x: 0, y, vy: 0 })
  Object.assign(s.players[tackler], { x: 0, y: y + 1.2 * way, move: 'idle' })
  latch(s, tackler, false)
  let why: Finish | null = null
  while (!why) {
    s.left -= dt
    why = snap.step(dt)
  }
  const { mark } = s.hold!
  whistle(s, spec, why)
  return { s, why, mark }
}
test('7-3-3: the ball is spotted by its forward point, and that is what makes a first down', () => {
  const { s, mark } = stopped({ down: 3 }, 39.5)
  assert.ok(mark < 40, `his middle got to ${mark}`)
  assert.equal(s.result, 'First down')
  assert.equal(s.next, 40)
  const short = stopped({ down: 3 }, 38.4)
  assert.equal(short.s.result, 'Tackle')
  assert.equal(short.s.next, 39)
  // An interceptor carries the ball the other way.
  const back = stopped({ picked: true, carrier: 18, clock: { ...clock(180), period: 1 } }, 60.5)
  assert.ok(back.mark > 60)
  assert.equal(back.s.next, 40)
})
test('7-3-3: the same for a runner who steps out', () => {
  const { s, snap } = live({})
  Object.assign(s.players[5], { x: SIDE - 0.18, y: 34.5, vx: 0, vy: 6 })
  const why = snap.step(dt)!
  assert.equal(why, 'Out of bounds')
  whistle(s, spec, why)
  assert.equal(s.next, 35)
  nextDown(s, spec)
  assert.equal(s.spot, 35)
})
test('a tackler gets his arms around a runner a little before their pads touch, and has to touch a passer', () => {
  for (const [carrier, passed, gap, held] of [
    [5, true, 0.25, true],
    [5, true, 0.4, false],
    [0, false, 0.02, true],
    [0, false, 0.25, false],
  ] as const) {
    const { s } = live({ carrier, passed })
    Object.assign(s.players[carrier], { x: 0, y: 25 })
    Object.assign(s.players[15], { x: 0, y: 25 + width(s, 15, carrier) + gap })
    tackle(s)
    assert.equal(!!s.hold, held, `${carrier} from ${gap}`)
  }
})
test('11-5-1 note 1: a runner who is down is out of his end zone only with all of the ball', () => {
  assert.equal(stopped({ spot: 4, line: 14 }, -0.1).why, 'Tackle')
  assert.equal(stopped({ spot: 4, line: 14 }, -0.6).why, 'Safety')
  assert.equal(stopped({ picked: true, carrier: 18 }, LENGTH + 0.6).why, 'Safety')
})

/** A human on defense has just taken the ball away in their own end zone, or the offense has got it back in its own. */
function takeaway(how: 'picked' | 'recovered' | 'recovered back', over: Partial<Field> = {}) {
  const back = how === 'recovered back',
    who = back ? 4 : 18,
    y = back ? -4 : 104,
    timed = { clock: { ...clock(180), period: 1 } },
    { s } = live({ picked: !back, carrier: who, ...timed, ...over })
  s.seats[back ? 0 : 2].owner = 1
  if (back) s.seats[0].attack = 4
  s.catch = { who: 18, opponent: 1, yard: how === 'picked' ? y : 60, time: 2, hands: 0, sideline: false }
  if (how !== 'picked') {
    const by = back ? 18 : 5
    s.catch = back ? s.catch : null
    s.fumble = { by, hit: 15, stripSack: false, spot: 50, won: -1, age: 0.7, x: 4, y, h: 0.21, vx: 0, vy: 0, vz: 0 }
    s.picked = back
    s.carrier = by
    s.players[by].move = 'pancake'
    s.players[by].action = 3
  } else {
    s.picked = false
    s.carrier = 0
    s.catch = null
    s.flight = { target: 1, from: { x: 0, y: 60 }, to: { x: 4, y }, duration: 1, age: 0.97, loft: 1, high: false }
  }
  Object.assign(s.players[who], {
    x: 4,
    y,
    move: how === 'picked' ? 'jump' : 'idle',
    action: how === 'picked' ? 0.26 : 0,
  })
  s.seats[2].focus = 7
  const snap = new Snap(s, () => 0.5),
    step = () => {
      s.left -= dt
      return snap.step(dt)
    }
  for (let n = 0; n < 40 && (s.carrier !== who || s.flight || s.players[who].cool > 0); n++) assert.equal(step(), null)
  assert.equal(s.carrier, who)
  return { s, snap, step, seat: back ? 0 : 2, p: s.players[who] }
}
test('11-6-2: whoever takes the ball away in their own end zone can take a knee there for the 20', () => {
  for (const how of ['picked', 'recovered', 'recovered back'] as const) {
    const { s, snap, step, seat } = takeaway(how)
    assert.equal(actionFor(s, s.carrier), 'Take a knee', how)
    snap.press(seat, 'main')
    const why = step()
    assert.equal(why, 'Touchback', how)
    whistle(s, spec, why)
    assert.deepEqual([s.next, s.points, s.ended], [20, [0, 0], true])
  }
  const { s, snap, step } = takeaway('picked', { unit: 'two', spot: 98, line: 100 })
  snap.press(2, 'main')
  whistle(s, spec, step()!)
  assert.deepEqual([s.result, s.points], ['Try failed', [0, 0]])
})
test('the knee is gone once the ball has been out of the end zone, and was never there for one caught in the field', () => {
  const { s, snap, step, p } = takeaway('picked')
  while (p.y > LENGTH - 1) assert.equal(step(), null)
  assert.equal(actionFor(s, 18), 'Juke')
  while (p.y < LENGTH + 0.5) {
    snap.steer(2, 0, 1)
    assert.equal(step(), null)
  }
  for (let n = 0; n < 60 && p.cool > 0; n++) step()
  snap.press(2, 'main')
  assert.notEqual(step(), 'Touchback')
  assert.notEqual(p.move, 'kneel')
  const field = takeaway('picked')
  field.s.catch!.yard = 97
  assert.equal(actionFor(field.s, 18), 'Juke')
})
