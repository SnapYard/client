import assert from 'node:assert/strict'
import { test } from 'node:test'
import { animation } from '../src/core/football/contact.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { at, empty, LENGTH, LIMIT, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { Front } from '../src/core/football/front.ts'
import { carryGoal, inOwnEndZone } from '../src/core/football/goal.ts'
import { clock } from '../src/core/football/match.ts'
import { attack } from '../src/core/football/book.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { boxScore, scoring, tally } from '../src/core/football/stats.ts'
import { latch } from '../src/core/football/wrap.ts'
import { readSheet, statSheet } from '../src/net/football-stats.ts'

// The numbers in the names are rule, section and article of the professional rulebook.
const dt = 1 / 120,
  spec = { drives: 2, huddle: 30 }

/** A live down in a timed game with a human on each side and everybody out of the way. */
function live(over: Partial<Field> = {}, roll = 0.5) {
  const s = empty()
  s.clock = clock(180)
  s.clock.period = 1
  s.phase = 'live'
  s.left = LIMIT - 2
  s.seats[2].owner = 1
  s.calls = [8, 4]
  align(s)
  Object.assign(s, over)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: i < 11 ? 45 : 58 })
  const snap = new Snap(s, () => roll)
  /** Plays on until the whistle, `until` or two seconds. */
  const run = (until: () => boolean = () => false, each: () => void = () => undefined): Finish | null => {
    for (let n = 0; n < 240 && !until(); n++) {
      s.left -= dt
      each()
      const why = snap.step(dt)
      if (why) return why
    }
    return null
  }
  return { s, snap, run }
}
/** The free safety picks off a pass at this yard, running this fast toward his own goal line. */
function pick(yard: number, vy: number, over: Partial<Field> = {}) {
  const play = live({ passed: true, ...over }),
    { s, run } = play
  s.flight = { target: 1, from: at(0, 60), to: at(4, yard), duration: 1, age: 0.97, loft: 1, high: false }
  const d = s.players[18]
  Object.assign(d, { x: 4, y: yard, vy })
  animation(d, 'jump', 0.26)
  assert.equal(
    run(() => s.picked),
    null,
  )
  assert.equal(s.carrier, 18)
  return { ...play, d }
}
/** Puts a tackler on the man with the ball and plays the tackle out. */
function bring({ s, run }: ReturnType<typeof live>, tackler: number) {
  const c = s.players[s.carrier]
  Object.assign(s.players[tackler], { x: c.x + 0.9, y: c.y, vx: 0, vy: 0, move: 'idle', cool: 0, action: 0 })
  const why = run()
  assert.ok(why)
  whistle(s, spec, why)
  return why
}

test('11-5-1 exception 2: a defender carried into his own end zone by his momentum has the ball where he caught it', () => {
  const play = pick(97.2, 8.5),
    { s, snap, d, run } = play
  run(
    () => d.y > LENGTH + 1.2,
    () => snap.steer(2, 0, 1),
  )
  assert.ok(d.y > LENGTH)
  bring(play, 1)
  assert.deepEqual(s.points, [0, 0])
  assert.equal(s.result, 'Interception')
  assert.equal(s.next, 2)
  nextDown(s, spec)
  assert.deepEqual([s.offense, s.spot, s.down], [1, 2, 1])
})
test('11-5-1: a defender who turns upfield and then retreats, or who runs back from too far out, gives up the safety', () => {
  for (const [yard, turn] of [
    [97.5, true],
    [90, false],
  ] as const) {
    const play = pick(yard, 8.5),
      { s, snap, d, run } = play
    if (turn)
      run(
        () => d.vy < -3,
        () => snap.steer(2, 0, -1),
      )
    run(
      () => d.y > LENGTH + 0.5,
      () => snap.steer(2, 0, 1),
    )
    bring(play, 1)
    assert.equal(s.result, 'Safety')
    assert.deepEqual(s.points, [2, 0])
  }
})
test('11-5-1 exception 2: the same for a fumble recovered on the run near his own goal line', () => {
  const play = live({ passed: true, carrier: 5 }),
    { s, snap, run } = play,
    d = s.players[18]
  s.players[5].move = 'pancake'
  s.players[5].action = 3
  s.fumble = {
    by: 5,
    hit: 15,
    stripSack: false,
    spot: 95,
    won: -1,
    age: 0.7,
    x: 4,
    y: 98,
    h: 0.21,
    vx: 0,
    vy: 0,
    vz: 0,
  }
  s.moment = { kind: 'Fumble', star: 15, other: 5, at: 1 }
  Object.assign(d, { x: 4, y: 97, vy: 8.5 })
  s.seats[2].focus = 7
  run(
    () => d.y > LENGTH + 1.2,
    () => snap.steer(2, 0, 1),
  )
  assert.equal(s.fumble.won, 18)
  bring(play, 1)
  assert.equal(s.result, 'Fumble lost')
  assert.deepEqual(s.points, [0, 0])
  assert.ok(s.next === 2 || s.next === 3, String(s.next))
})

test('8-1-3, 11-6-2: a pass picked off in the end zone may be run out, and is a touchback at the 20 if he goes down there', () => {
  for (const out of [true, false]) {
    const play = pick(104, 0),
      { s, d, run } = play
    if (out)
      run(
        () => d.y < 88,
        () => undefined,
      )
    bring(play, 1)
    assert.equal(s.result, 'Interception')
    assert.deepEqual(s.points, [0, 0])
    if (out) assert.ok(s.next >= 11 && s.next <= 14, String(s.next))
    else assert.equal(s.next, 20)
    nextDown(s, spec)
    assert.deepEqual([s.offense, s.spot], [1, s.next])
  }
})
test('11-5-1, 11-6-2: whoever brought the ball out of the end zone and goes back into it gives up the safety', () => {
  const play = pick(102, 0),
    { s, snap, d, run } = play
  run(() => d.y < LENGTH - 1)
  run(
    () => d.y > LENGTH + 1,
    () => snap.steer(2, 0, 1),
  )
  bring(play, 1)
  assert.equal(s.result, 'Safety')
  assert.deepEqual(s.points, [2, 0])
})
test('7-2-1: the computer runs a pass out of its end zone only with room in front of it, and otherwise goes down', () => {
  for (const [yard, near, runs] of [
    [102, false, true],
    [106, false, false],
    [102, true, false],
  ] as const) {
    const { s, run } = live({ passed: true })
    s.seats[2].owner = -1
    s.flight = { target: 1, from: at(0, 60), to: at(4, yard), duration: 1, age: 0.97, loft: 1, high: false }
    Object.assign(s.players[18], { x: 4, y: yard })
    animation(s.players[18], 'jump', 0.26)
    if (near) Object.assign(s.players[2], { x: 8, y: yard - 2 })
    const why = run(() => s.players[18].y < 95)
    assert.equal(why, runs ? null : 'Interception')
    if (!why) continue
    whistle(s, spec, why)
    assert.equal(s.next, 20)
  }
})
/** A ball on the ground, and one man about to fall on it. */
function spill(over: Partial<Field>, by: number, spot: number, y: number, who: number) {
  const play = live({ passed: true, carrier: by, picked: by > 10, ...over }),
    { s } = play
  Object.assign(s.players[by], { move: 'pancake', action: 1 })
  s.fumble = {
    by,
    hit: by > 10 ? 4 : 15,
    stripSack: false,
    spot,
    won: -1,
    age: 0.7,
    x: 4,
    y,
    h: 0.21,
    vx: 0,
    vy: 0,
    vz: 0,
  }
  s.moment = { kind: 'Fumble', star: s.fumble.hit, other: by, at: 1 }
  Object.assign(s.players[who], { x: 4, y, move: 'idle', cool: 0, action: 0 })
  return play
}
test('8-7-3, 11-6-2: a fumble recovered in his own end zone may be run out, and is a touchback if he goes down there', () => {
  for (const back of [false, true])
    for (const out of [true, false]) {
      // The defense falls on the ball behind its goal line, or the offense gets it back there from an interceptor.
      const who = back ? 4 : 18,
        play = spill({}, back ? 18 : 5, back ? 3 : 97, back ? -4 : 104, who),
        { s, run } = play,
        p = s.players[who]
      s.seats[2].focus = 7
      assert.equal(
        run(() => s.fumble!.won === who),
        null,
      )
      if (out) run(() => (back ? p.y > 12 : p.y < 88))
      bring(play, back ? 15 : 1)
      assert.deepEqual(s.points, [0, 0])
      assert.equal(s.result, out ? 'Fumble lost' : 'Touchback')
      if (out) assert.ok(s.next >= 11 && s.next <= 14, String(s.next))
      else assert.equal(s.next, 20)
      nextDown(s, spec)
      assert.deepEqual([s.offense, s.spot, s.down], [back ? 0 : 1, s.next, 1])
    }
})

test('16-1-3-a: in overtime a momentum ruling or a touchback is only the end of a turn, and a safety is the end of the game', () => {
  const extra = () => ({ clock: { ...clock(300), period: 5, time: 180 } })
  const carried = (depth: number) => {
    const play = pick(97.2, 8.5, extra())
    play.run(
      () => play.d.y > LENGTH + depth,
      () => play.snap.steer(2, 0, 1),
    )
    bring(play, 1)
    return play.s
  }
  // Dead in the end zone, the ball goes back to where he caught it.
  const deep = carried(1.2)
  assert.ok(inOwnEndZone(deep, deep.hold!.mark))
  // With only his feet in there, and all of the ball in front of the line, it stays where he was stopped.
  const short = carried(0.2)
  assert.ok(short.hold!.mark > LENGTH && !inOwnEndZone(short, short.hold!.mark))
  const downed = spill(extra(), 5, 97, 104, 18)
  downed.s.seats[2].focus = 7
  downed.run(() => downed.s.fumble!.won === 18)
  bring(downed, 1)
  for (const [s, spot] of [
    [deep, 2],
    [short, 1],
    [downed.s, 20],
  ] as const) {
    assert.ok(nextDown(s, spec))
    assert.deepEqual([s.offense, s.spot, s.clock.extra, ...s.points], [1, spot, 1, 0, 0])
  }
  // Too far out for that to have been his momentum.
  const kept = pick(90, 8.5, extra())
  kept.run(
    () => kept.d.y > LENGTH + 0.5,
    () => kept.snap.steer(2, 0, 1),
  )
  bring(kept, 1)
  assert.equal(nextDown(kept.s, spec), false)
  assert.deepEqual([kept.s.phase, ...kept.s.points], ['over', 2, 0])
})

/** After the two-minute warning of the second quarter. */
function late() {
  const c = clock(180)
  return { clock: { ...c, period: 2, time: 60, warned: true } }
}
test('8-7-5, 8-7-6: on fourth down, late in a half and on a try, a teammate who falls on a fumble cannot carry it on', () => {
  const cases: [string, Partial<Field>, boolean][] = [
    ['fourth down', { down: 4 }, true],
    ['after the two-minute warning', late(), true],
    ['late in overtime', { clock: { ...late().clock, period: 5 } }, true],
    ['a try', { unit: 'two', spot: 98, line: 100 }, true],
    ['third down', { down: 3 }, false],
    ['before the warning', { clock: { ...late().clock, warned: false, time: 130 } }, false],
  ]
  for (const [name, over, dead] of cases)
    for (const y of [34, 22]) {
      const { s, run } = spill(over, 5, 30, y, 3),
        why = run(() => s.fumble!.won >= 0)
      assert.equal(s.fumble!.won, 3)
      assert.equal(why, dead ? 'Tackle' : null, name)
      if (!why || s.unit === 'two') continue
      whistle(s, spec, why)
      // Where it was lost, or where he fell on it if that is farther back.
      assert.equal(s.gain, Math.min(30, y) - 25)
      assert.equal(s.result, s.down === 4 ? 'Turnover on downs' : 'Tackle')
    }
})
test('8-7-5, 8-7-6: the man who fumbled may still carry it on, and so may the other side', () => {
  for (const over of [{ down: 4 }, late()])
    for (const who of [5, 18]) {
      const { s, run } = spill(over, 5, 30, 34, who)
      assert.equal(
        run(() => s.fumble!.won >= 0),
        null,
      )
      assert.equal(s.carrier, who)
    }
})
test('8-7-5, 8-7-6: a teammate who falls on it in the end zone does not score, and behind his own goal line it is a safety', () => {
  const goal = spill({ down: 4, spot: 95, line: 100 }, 5, 98, 102, 3)
  const why = goal.run()!
  whistle(goal.s, spec, why)
  assert.equal(goal.s.result, 'Turnover on downs')
  assert.deepEqual([goal.s.points, goal.s.next], [[0, 0], 2])
  const own = spill({ down: 4, spot: 5, line: 15 }, 0, 2, -3, 3)
  assert.equal(own.run(), 'Safety')
})
test('8-7-5, 8-7-6: after an interception the fourth-down rule is over, and the two-minute rule is not', () => {
  for (const [over, dead] of [
    [{ down: 4 }, false],
    [late(), true],
  ] as const) {
    const { s, run } = spill(over, 18, 60, 55, 17),
      why = run(() => s.fumble!.won >= 0)
    assert.equal(why, dead ? 'Tackle' : null)
    if (!why) continue
    whistle(s, spec, why)
    // Nearer his own goal line is behind, for him.
    assert.equal(s.next, 40)
  }
})

/** A pass to the split end is in the air, and a friend at tight end has a defender in front of them. */
function escort(y: number, to = at(2, 45), over: Partial<Field> = {}) {
  const play = live({ passed: true, ...over }),
    { s, snap } = play
  s.seats[1].owner = 2
  s.seats[1].attack = 3
  s.flight = { target: 1, from: at(0, 18), to, duration: 1.2, age: 0.3, loft: 1, high: false }
  Object.assign(s.players[1], to)
  Object.assign(s.players[3], { x: 3, y })
  Object.assign(s.players[18], { x: 3, y: y + 1.5 })
  const block = () => {
    snap.press(1, 'main')
    for (let n = 0; n < 12 && s.flight; n++) {
      s.left -= dt
      snap.step(dt)
    }
    return s.players[18].move === 'engaged'
  }
  return { ...play, block }
}
test('8-5-4: a receiver cannot lock up a defender who could still get to a pass in the air', () => {
  const { s, block } = escort(38)
  assert.equal(block(), false)
  assert.equal(s.players[3].cool, 0, 'the button does nothing, and costs nothing')
})
test('8-5-1, 8-5-4: a block behind the line, far from the pass or after the ball has been touched is legal', () => {
  assert.ok(escort(25.6).block(), 'within a yard of the line')
  assert.ok(escort(38, at(-24, 78)).block(), 'too far away for that defender to matter')
  const tipped = escort(38)
  tipped.s.flight!.tip = { by: 17, height: 2 }
  tipped.s.tipper = 17
  assert.ok(tipped.block(), 'touched')
  const caught = escort(38)
  caught.s.flight = null
  caught.s.carrier = 1
  caught.snap.press(1, 'main')
  caught.run(() => caught.s.players[18].move === 'engaged')
  assert.equal(caught.s.players[18].move, 'engaged', 'caught')
})

test('8-1-2: a pass is legal while any of the passer is still over the line, and refused once all of him is past it', () => {
  for (const [ahead, legal] of [
    [0.3, true],
    [0.5, false],
  ] as const) {
    const { s, snap } = live()
    Object.assign(s.players[0], { x: 0, y: s.spot + ahead })
    s.left -= dt
    assert.equal(snap.step(dt), null)
    snap.pass(0, 1)
    assert.equal(!!s.flight, legal)
  }
})

test('3-20-1: a runner is out when his foot is on the sideline, wrapped up or not, and late in a half that stops the clock', () => {
  for (const side of [-1, 1])
    for (const [inside, out] of [
      [0.25, false],
      [0.15, true],
    ] as const) {
      const { s, snap } = live({ passed: true, carrier: 5 })
      Object.assign(s.players[5], { x: side * (SIDE - inside), y: 40, vy: 8 })
      assert.equal(snap.step(dt), out ? 'Out of bounds' : null)
      const held = live({ passed: true, carrier: 5, ...(side > 0 ? late() : {}) })
      Object.assign(held.s.players[5], { x: side * (SIDE - inside), y: 40, vy: 1 })
      Object.assign(held.s.players[15], { x: side * (SIDE - inside - 1.35), y: 40 })
      latch(held.s, 15, false)
      const why = held.snap.step(dt)
      assert.equal(why, out ? 'Tackle' : null)
      if (!why) continue
      whistle(held.s, spec, why)
      assert.equal(held.s.clock.running, side < 0)
    }
})
test('11-2-1: the ball over the goal line inside the pylon scores if the runner was still in when it got there', () => {
  for (const side of [-1, 1])
    for (const [y, vy, why] of [
      // He steps on the line in the same step of the play, with the ball already over the plane or not yet there.
      [99.6, 6, 'Touchdown'],
      [98.4, 6, 'Out of bounds'],
      [99.2, 90, 'Out of bounds'],
    ] as const) {
      const { s } = live({ passed: true, carrier: 5 })
      Object.assign(s.players[5], { x: side * (SIDE - 0.17), y, vx: side * 6, vy })
      assert.equal(carryGoal(s, dt) ?? 'Out of bounds', why, String(y))
    }
  // Out before this step began: too late.
  const { s } = live({ passed: true, carrier: 5 })
  Object.assign(s.players[5], { x: SIDE - 0.1, y: 99.6, vx: 6, vy: 6 })
  assert.equal(carryGoal(s, dt), null)
})

/** A halfback deep in his own end of the field meets a tackler a little ahead of him or behind him. */
function backedUp(y: number, vy: number, from: number, push: number) {
  const play = live({ passed: true, carrier: 5, spot: 4, line: 14 }),
    { s, run } = play
  Object.assign(s.players[5], { x: 0, y, vy })
  Object.assign(s.players[15], { x: 0.3, y: y + from, vy: push })
  const start = run(() => !!s.hold)
  assert.equal(start, null, 'nobody is down the moment he is touched')
  const why = run()!
  whistle(s, spec, why)
  return s
}
test('7-2-1, 11-5-1: a runner wrapped up in his own end zone is a safety when he is down there, and not if he gets out', () => {
  const down = backedUp(-1.5, 0, 1.3, -8)
  assert.deepEqual([down.result, down.points], ['Safety', [0, 2]])
  const out = backedUp(-0.4, 8, -1.3, 8)
  assert.deepEqual([out.result, out.points], ['Tackle', [0, 0]])
  assert.ok(out.next === 1 || out.next === 2, String(out.next))
})
test('7-2-1: a runner driven back into his own end zone is down where his advance was stopped', () => {
  const s = backedUp(0.4, 0, 1.3, -9)
  assert.ok(s.players[5].y < 0, String(s.players[5].y))
  assert.deepEqual([s.result, s.points, s.next], ['Tackle', [0, 0], 1])
})

test('8-7-1: no throw goes backward, so one that falls is always an incomplete pass', () => {
  for (const back of [0.5, -0.3, -1.5, -4])
    for (const lob of [false, true])
      for (const x of [-9, 6]) {
        const { s, snap } = live({ lob })
        Object.assign(s.players[0], { x: 0, y: 18 })
        Object.assign(s.players[5], { x, y: 18 + back })
        s.left -= dt
        snap.step(dt)
        const from = s.players[0].y
        snap.pass(0, 5)
        assert.ok(s.flight)
        assert.ok(s.flight.to.y > from, `${s.flight.to.y - from} from ${back}`)
      }
})

/** Plays the whistle through the scorer's table: the offense's and the defense's sheet. */
function sheet(s: Field, why: Finish, target = 0) {
  const book = boxScore()
  whistle(s, spec, why)
  tally(book, s, why, target, [])
  assert.deepEqual(readSheet(statSheet(book)), book)
  return book
}
test('a quarterback stopped behind the line on a called run is a runner tackled for a loss, not a sack', () => {
  const inside = attack.findIndex(play => play.run)
  for (const [call, sack] of [
    [8, true],
    [inside, false],
  ] as const) {
    const { s, run } = live({ calls: [call, 4], spot: 25 })
    Object.assign(s.players[0], { x: 0, y: 20 })
    Object.assign(s.players[15], { x: 0.9, y: 20.6, vx: -4 })
    s.exchange = false
    const why = run()!
    assert.equal(why, sack ? 'Sack' : 'Tackle')
    const [a, d] = sheet(s, why)
    assert.equal(d.players[15].tackles, 1)
    assert.equal(d.players[15].sacks, +sack)
    assert.deepEqual([a.team.pass < 0, a.team.rush < 0, a.players[0].carries], [sack, !sack, +!sack])
  }
})
test('a quarterback forced out of bounds behind the line on a pass play is a sack', () => {
  for (const [near, passed, sack] of [
    [true, false, true],
    [false, false, false],
    [true, true, false],
  ] as const) {
    const { s, snap } = live({ spot: 25 })
    Object.assign(s.players[0], { x: SIDE - 0.15, y: 20.3, vx: 6 })
    if (near) Object.assign(s.players[17], { x: SIDE - 2.6, y: 20.5 })
    // Once he has been past the line he is a runner.
    s.passed = passed
    assert.equal(snap.step(dt), 'Out of bounds')
    const [a, d] = sheet(s, 'Out of bounds')
    assert.equal(s.result, 'Out of bounds')
    assert.equal(d.players[17].sacks, +sack)
    assert.deepEqual([a.team.pass, a.team.rush, a.players[0].carries], passed ? [0, -5, 1] : [-5, 0, 0])
  }
})
test('an interception downed in the end zone has no return yards, and one run out of it has', () => {
  for (const out of [false, true]) {
    const play = pick(104, 0),
      { s, d, run } = play
    if (out) run(() => d.y < 88)
    Object.assign(s.players[1], { x: d.x + 0.9, y: d.y, vx: 0, vy: 0 })
    const why = run()!,
      [, b] = sheet(s, why, 1)
    assert.equal(b.players[18].interceptions, 1)
    if (out) assert.ok(b.players[18].returning >= 14)
    else assert.equal(b.players[18].returning, 0)
  }
})

test('11-3-2-c: a safety on a try is worth one point, to either side, and a kickoff follows', () => {
  for (const picked of [false, true]) {
    const { s } = live({ unit: 'two', spot: 98, line: 100, passed: true, picked, carrier: picked ? 18 : 5 })
    Object.assign(s.players[s.carrier], { y: picked ? 102 : -2 })
    s.points = [6, 0]
    const [a, d] = sheet(s, 'Safety')
    assert.equal(s.result, 'Safety')
    assert.deepEqual(s.points, picked ? [7, 0] : [6, 1])
    assert.deepEqual(scoring(s), { side: picked ? 0 : 1, points: 1, kind: 'Safety', yards: 0 })
    assert.equal((picked ? a : d).scoring[0].kind, 'Safety')
    nextDown(s, spec)
    assert.deepEqual([s.unit, s.offense], ['kickoff', 0], 'the side that tried kicks off')
  }
  const { s } = live()
  sheet(s, 'Safety')
  assert.deepEqual([s.points, scoring(s)?.points], [[0, 2], 2])
})
test('8-3-1: a lineman told to climb or pull stays within a yard of the line until the pass is thrown', () => {
  const inside = attack.findIndex(play => play.run)
  for (const change of [4, 5, 6])
    for (const call of [8, inside]) {
      const { s } = live({ calls: [call, 4], spot: 25 })
      s.seats[1].owner = 2
      s.seats[1].change = change
      const front = new Front(s, () => 0.5)
      for (const passed of [false, true])
        for (let i = 6; i < 11; i++) {
          s.passed = passed
          s.flight =
            passed && call === 8
              ? { target: 1, from: at(0, 18), to: at(4, 50), duration: 1, age: 0.1, loft: 1, high: false }
              : null
          s.seats[1].attack = i
          Object.assign(s.players[i], { x: change === 5 ? -2.4 : 2.4, y: 24 })
          const free = call !== 8 || passed
          for (const t of [0.5, 1]) {
            const { y } = front.target(i, t)
            assert.ok(free || y <= 26, `${change} goes to ${y - 25}`)
            if (free && change === 4) assert.equal(y, 32)
          }
        }
    }
})
