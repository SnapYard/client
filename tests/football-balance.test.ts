import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { attack, defense } from '../src/core/football/book.ts'
import { base, qb, control, COUNT, distance, empty, LIMIT, type Field } from '../src/core/football/field.ts'
import { width } from '../src/core/football/builds.ts'
import { align } from '../src/core/football/plays.ts'
import { ability, assignment, coaching, threat } from '../src/core/football/pursuit.ts'
import { accept, board } from '../src/net/football.ts'
import { Bracket, Scouting } from '../src/core/football/scouting.ts'

const dt = 1 / 120
function kickoff(seed: number, level: Field['level'] = 'medium') {
  let state = seed
  const g = new Football(
    { drives: 2, huddle: 30 },
    () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296,
  )
  g.ask(0, { do: 'difficulty', level })
  g.ask(0, { do: 'kickoff' })
  return g
}
function lock(g: Football, o: number, d?: number) {
  const s = g.field,
    { snap } = s
  if (d !== undefined) s.calls[1] = d
  assert.equal(g.ask(0, { do: 'call', play: o, snap }), '')
  assert.equal(g.ask(0, { do: 'lock', snap }), '')
  g.step(1.81)
  assert.equal(g.field.phase, 'live')
}
function gaps(s: Field) {
  for (let i = 0; i < COUNT; i++) {
    const p = s.players[i]
    assert.ok(Number.isFinite(p.x + p.y))
    for (let j = i + 1; j < COUNT; j++) {
      const q = s.players[j]
      if (Math.abs(p.x - q.x) > 2 || Math.abs(p.y - q.y) > 2) continue
      if (distance(p, q) < width(s, i, j) - 0.0001)
        assert.fail('overlap at ' + s.calls.join('/') + ' between ' + i + ' and ' + j)
    }
  }
}
function untilWhistle(g: Football, control: (s: Field, t: number, frame: number) => void, inspect = false) {
  const s = g.field
  for (let frame = 0; s.phase === 'live' && frame < 2400; frame++) {
    control(s, LIMIT - s.left, frame)
    g.step(dt)
    if (inspect && frame % 9 === 0) gaps(s)
  }
  assert.equal(s.phase, 'dead')
  assert.ok(s.result)
  assert.ok(Number.isFinite(s.gain))
}
test('all 480 matchups can finish, hold their spacing and get the ball to the right player', () => {
  for (const [o, play] of attack.entries()) {
    let handled = 0
    for (let d = 0; d < defense.length; d++) {
      const g = kickoff(7919 + o * 97 + d * 37),
        s = g.field
      s.wing = [d % 2 ? 1 : -1, d % 4 < 2 ? -1 : 1]
      lock(g, o, d)
      let threw = false
      untilWhistle(
        g,
        (f, t) => {
          if (play.run || threw || t < 0.69) return
          g.ask(0, { do: 'pass', snap: s.snap, target: play.primary })
          assert.equal(f.flight?.target, play.primary)
          assert.equal(control(f, 0), play.primary)
          threw = true
        },
        true,
      )
      if (play.run) {
        if (s.carrier === 5) handled++
        else assert.equal(s.result, 'Tackle', 'only a free defender should stop the exchange')
      } else if (!s.flight && !s.picked && threw) handled++
    }
    assert.ok(handled > 0, play.name)
  }
})
test('a safety can rotate to a repeated target without knowing or changing the new offensive call', () => {
  const staff = new Scouting(),
    s = empty()
  s.calls = [8, 3]
  staff.record(s, 1, 22, -18)
  staff.adjust(s, () => 0)
  assert.equal(staff.mark, 0)
  staff.record(s, 1, 17, -18)
  s.calls = [21, 3]
  staff.adjust(s, () => 0)
  assert.equal(staff.mark, 1)
  assert.equal(s.calls[0], 21)
  const answer = s.calls[1]
  s.calls = [12, 9]
  staff.adjust(s, () => 0)
  assert.equal(s.calls[1], answer)
  align(s)
  const b = new Bracket(s, staff.mark)
  const helpers = s.players.map((_, n) => n).filter(n => b.watches(n))
  assert.equal(helpers.length, 2)
  assert.ok(helpers.every(n => n >= 11 && Math.abs(s.players[n].x - s.players[1].x) < 4))
  gaps(s)
  s.seats[2].owner = 1
  s.calls = [15, 10]
  staff.adjust(s, () => 0)
  assert.deepEqual(s.calls, [15, 10])
  assert.equal(staff.mark, 0)
  s.seats[2].owner = -1
  s.offense = 1
  staff.adjust(s, () => 0)
  assert.equal(staff.mark, 0)
})
test('repeated short crossers draw inside help on both sides, leaving the sideline as a counter', () => {
  for (const side of [-1, 1]) {
    const staff = new Scouting(),
      s = empty()
    s.wing[0] = side
    s.calls = [4, 2]
    staff.record(s, 3, 4.8, side * 3.6)
    staff.record(s, 3, 5.2, side * 3.6)
    staff.adjust(s, () => 0)
    align(s)
    const bracket = staff.bracket(s)!
    assert.equal(staff.mark, 3)
    const helpers = s.players.filter((_, i) => bracket.watches(i)).sort((a, b) => a.y - b.y)
    assert.equal(helpers.length, 2)
    assert.ok((s.players[3].x - helpers[0].x) * side > 1.85)
    assert.ok((helpers[1].x - s.players[3].x) * side > 0)
    gaps(s)
  }
})
test('repeating a deep seam draws the safety over the route on either wing, even after a cut across the field', () => {
  for (const wing of [-1, 1]) {
    const staff = new Scouting(),
      s = empty()
    s.wing[0] = wing
    s.calls = [7, 3]
    align(s)
    const slot = s.players[2]
    // The throw arrived over the slot. His run after the catch ended outside.
    const x = slot.x
    slot.x = x - wing * 7
    staff.record(s, 2, 19, x)
    staff.adjust(s, () => 0)
    assert.equal(staff.bracket(s), undefined)
    staff.record(s, 2, 15, x + wing * 0.5)
    staff.adjust(s, () => 0)
    align(s)
    const bracket = staff.bracket(s)!
    assert.equal(staff.mark, 2)
    const pair = s.players.map((_, n) => n).filter(n => bracket.watches(n))
    assert.equal(pair.length, 2)
    const safety = pair.find(i => s.players[i].y > s.spot + 9)!
    assert.ok(Math.abs(s.players[safety].x - x) < 1)
    gaps(s)
    Object.assign(s.players[2], { y: s.spot + 13, vy: 8 })
    const help = bracket.cover(s, safety)!
    assert.ok(Math.abs(help.x - x) < 1)
    assert.ok(help.y > s.players[2].y + 2)
  }
})
test('the bot calls a counter only after the same defense has shown twice and keeps it when the defense changes', () => {
  for (const [scheme, answer] of [
    [1, 19],
    [6, 19],
    [16, 13],
  ]) {
    const staff = new Scouting(),
      s = empty()
    s.offense = 1
    s.calls = [scheme, 23]
    staff.record(s, 1, 11, -18)
    staff.adjust(s, () => 0)
    assert.equal(s.calls[1], 23)
    staff.record(s, 1, 11, -18)
    s.calls[0] = 8
    let draws = 0
    staff.adjust(s, () => (draws++ === 0 ? 0 : 0.8))
    assert.deepEqual(s.calls, [8, answer])
  }
})
test('zone help follows visible pass tendencies before the next call and leaves humans in charge', () => {
  const s = empty(),
    staff = new Scouting()
  s.calls = [9, 2]
  staff.record(s, 1, 14, -18)
  staff.adjust(s, () => 0.25)
  assert.equal(s.calls[1], 2)
  staff.record(s, 3, 12, 8)
  s.calls = [19, 3]
  staff.adjust(s, () => 0.25)
  assert.deepEqual(s.calls, [19, 4])
  assert.equal(staff.mark, 0)
  s.seats[2].owner = 1
  s.calls = [8, 10]
  staff.adjust(s, () => 0.25)
  assert.deepEqual(s.calls, [8, 10])
  s.seats[2].owner = -1
  // A run breaks the tendency, even from the exact same alignment.
  s.calls = [19, 3]
  staff.record(s, 0, 0, 0)
  staff.adjust(s, () => 0.25)
  assert.deepEqual(s.calls, [19, 3])
  const varied = new Scouting()
  s.calls = [9, 2]
  varied.record(s, 1, 16, -18)
  s.calls = [15, 2]
  varied.record(s, 3, 13, 8)
  varied.adjust(s, () => 0.25)
  assert.equal(s.calls[1], 2)
})
test('difficulty strengthens the opposing team and stays symmetric in a human matchup', () => {
  const s = empty()
  const support = { skill: 1, interval: 0.143, reaction: 0.245 }
  const opponents = [
    { skill: 0, interval: 0.171, reaction: 0.306 },
    { skill: 0.92, interval: 0.146, reaction: 0.251 },
    { skill: 1.68, interval: 0.11, reaction: 0.195 },
  ]
  for (const [index, level] of (['easy', 'medium', 'hard'] as const).entries()) {
    s.level = level
    for (const offense of [0, 1]) {
      s.offense = offense
      for (const [mate, foe] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 2],
      ]) {
        s.seats[1].owner = mate
        s.seats[2].owner = foe
        assert.deepEqual(coaching(s, 7), foe < 0 ? support : opponents[index])
        assert.deepEqual(coaching(s, 16), opponents[index])
        assert.equal(ability(s, 16), opponents[index].skill)
      }
    }
  }
})
test('the pass rush can reach a bot QB at every difficulty without shutting down the passing game', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    let sacks = 0,
      attempts = 0,
      completed = 0,
      plays = 0
    for (const [o, play] of attack.entries()) {
      if (play.run) continue
      for (let d = 0; d < defense.length; d++) {
        const g = kickoff(7919 + o * 97 + d * 37, level)
        const s = g.field
        // A player calling the defense leaves the quarterback under bot control.
        s.offense = 1
        s.carrier = qb(s)
        s.wing = [o % 2 ? -1 : 1, d % 2 ? 1 : -1]
        lock(g, d, o)
        untilWhistle(g, () => undefined)
        plays++
        sacks += g.stats[0].players.reduce((n, p) => n + p.sacks, 0)
        attempts += g.stats[1].players[0].attempts
        completed += g.stats[1].players[0].complete
      }
    }
    // Wide bounds guard against instant releases and automatic sacks.
    assert.ok(sacks > plays * 0.01 && sacks < plays * 0.22, level + ' sacks ' + sacks + '/' + plays)
    assert.ok(
      attempts > plays * 0.75 && completed > attempts * 0.5,
      level + ' completions ' + completed + '/' + attempts,
    )
  }
})

test('a burst straight up the middle does not beat every front', () => {
  let converted = 0
  for (let d = 0; d < defense.length; d++) {
    const g = kickoff(531 + d)
    lock(g, 8, d)
    untilWhistle(g, (s, _, n) => {
      if (!n) g.ask(0, { do: 'action', snap: s.snap, button: 'burst' })
      if (n % 10 === 0) g.ask(0, { do: 'steer', snap: s.snap, x: 0, y: 1 })
    })
    if (g.field.gain >= 10) converted++
  }
  assert.ok(converted <= 5)
})
test('repeating the same well-timed cut or pass over a whole drive still gives defenses a stop', () => {
  for (const [o, receiver, release] of [
    [16, 0, 0],
    [20, 0, 0],
    [21, 0, 0],
    [7, 2, 1.24],
    [10, 2, 1.05],
    [9, 1, 1.46],
    [14, 1, 0.68],
    [11, 2, 1.84],
  ]) {
    let td = 0
    for (let n = 0; n < 18; n++) {
      const g = kickoff(53239 * n + 101, o === 7 ? 'hard' : o === 21 || o === 10 ? 'easy' : 'medium')
      for (let j = 0; j < 40; j++) {
        lock(g, o)
        const snap = g.field.snap
        let jumped = false
        untilWhistle(g, (s, t, i) => {
          if (receiver && !s.passed && t >= release) g.ask(0, { do: 'pass', snap, target: receiver })
          if (s.flight && !jumped && s.flight.duration - s.flight.age <= 0.28) {
            g.ask(0, { do: 'action', snap, button: 'main' })
            jumped = true
          }
          if (s.flight || !s.passed || s.picked) return
          if (!s.players[s.carrier].rest) g.ask(0, { do: 'action', snap, button: 'burst' })
          if (!receiver && i % 5 === 0 && threat(s, s.carrier).near < 2.8)
            g.ask(0, { do: 'action', snap, button: o === 16 ? 'main' : 'skill' })
        })
        if (g.field.ended) break
        g.ask(0, { do: 'huddle', snap })
      }
      assert.ok(g.field.ended)
      if (g.field.result === 'Touchdown') td++
    }
    assert.ok(td < 16, attack[o].name + ' scored on ' + td + ' of 18 drives')
  }
})

test('the safety closes the cutback while the linebacker contains, and the staff tracks the lane at the line', () => {
  const s = empty(),
    staff = new Scouting()
  s.level = 'medium'
  s.calls = [20, 0]
  s.players[s.carrier].x = 1.2
  for (const x of [-6.6, 6.7, 5.9]) staff.record(s, 0, 0, 0, x)
  staff.adjust(s, () => 0.55)
  assert.equal(defense[s.calls[1]].name, 'Force wide')
  const g = kickoff(227)
  lock(g, 20, 13)
  untilWhistle(g, (s, _, i) => {
    if (s.carrier !== 5) return
    if (!s.players[5].rest) g.ask(0, { do: 'action', snap: s.snap, button: 'burst' })
    if (i % 5 === 0 && threat(s, 5).near < 2.8) g.ask(0, { do: 'action', snap: s.snap, button: 'skill' })
  })
  assert.ok(g.field.gain < 8, 'a linebacker and safety should be able to contain Stretch')
})

test('the defensive cue follows the jersey, formation flip, assigned safety and active defender', () => {
  for (const side of [0, 1])
    for (const wing of [-1, 1])
      for (const flip of [-1, 1]) {
        const s = empty()
        s.offense = side
        s.carrier = qb(s)
        s.wing[side] = wing
        s.wing[1 - side] = flip
        const first = base(1 - side)
        const role = (n: number) => assignment(s, first + n)
        assert.equal(role(7), null)
        s.phase = 'huddle'
        assert.equal(role(7), null)
        s.phase = 'set'
        align(s)
        assert.equal(assignment(s, qb(s)), null)
        assert.equal(role(7)?.shirt, qb(s) + (wing === flip ? 1 : 4))
        assert.equal(role(10)?.shirt, qb(s) + (wing === flip ? 4 : 1))
        assert.equal(role(5)?.shirt, qb(s) + 5)
        assert.equal(role(1)?.kind, 'rush')
        s.calls[1 - side] = defense.findIndex(d => d.name === 'Bracket')
        assert.deepEqual(role(8), { kind: 'cover', shirt: qb(s) + 1, landmark: null })
        assert.deepEqual(role(5), { kind: 'spy', shirt: qb(s), landmark: null })
        s.unit = 'punt'
        assert.equal(role(8), null)
        s.unit = 'two'
        assert.equal(role(8)?.kind, 'cover')
        s.phase = 'live'
        s.left = LIMIT - 0.3
        s.exchange = true
        assert.equal(role(8)?.kind, 'cover')
        s.passed = true
        s.carrier = qb(s) + 5
        assert.equal(role(8), null)
      }
})
test('a zone marks the area first, then the receiver entering it and clears when he leaves', () => {
  const s = empty()
  s.phase = 'set'
  s.calls[1] = defense.findIndex(d => d.name === 'Cover 2')
  align(s)
  const safety = base(1) + 8
  const read = () => assignment(s, safety)!
  const zone = read()
  assert.equal(zone.kind, 'zone')
  assert.equal(zone.shirt, -1)
  assert.ok(zone.landmark)
  s.phase = 'live'
  s.left = LIMIT - 1
  assert.equal(read().shirt, -1)
  Object.assign(s.players[4], zone.landmark)
  assert.equal(read().shirt, 4)
  s.players[4].x = 25
  Object.assign(s.players[2], zone.landmark)
  assert.equal(read().shirt, 2)
  s.players[2].y = s.spot
  assert.deepEqual(read(), zone)
})
test("a guest can track his adjustment and switch without receiving the offense's play", () => {
  const g = kickoff(192)
  g.join(1)
  const s = g.field,
    snap = s.snap
  const other = new Football(g.spec)
  const read = () => {
    assert.ok(accept(other, 1, board(g, 1)))
    const guest = other.field
    assert.equal(guest.calls[0], -1)
    const focus = assignment(guest, control(guest, 2))
    assert.deepEqual(focus, assignment(s, control(s, 2)))
    return focus
  }
  assert.equal(g.ask(1, { do: 'role', snap, unit: 'defend', role: 7 }), '')
  assert.equal(g.ask(1, { do: 'call', play: 0, snap }), '')
  assert.equal(g.ask(1, { do: 'adjust', snap, choice: 3 }), '')
  assert.equal(g.ask(0, { do: 'call', play: 9, flip: true, snap }), '')
  assert.equal(read(), null)
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap }), '')
  assert.equal(read()?.kind, 'spy')
  g.ask(1, { do: 'switch', snap })
  assert.equal(read()?.kind, 'zone')
  g.step(1.81)
  assert.equal(read()?.kind, 'zone')
  g.ask(0, { do: 'pass', snap, target: 2 })
  assert.ok(s.flight)
  assert.equal(read(), null)
})

test("Scissors hands off the deep cross in man coverage and updates the guest's assignment", () => {
  for (const wing of [-1, 1])
    for (const flip of [-1, 1]) {
      const g = kickoff(271)
      g.join(1)
      const s = g.field,
        snap = s.snap,
        guest = new Football(g.spec)
      const corner = wing === flip ? 10 : 7
      const inside = wing === flip ? 4 : 6
      const call = attack.findIndex(p => p.name === 'Scissors')
      assert.equal(g.ask(1, { do: 'role', snap, unit: 'defend', role: corner }), '')
      assert.equal(g.ask(1, { do: 'call', snap, play: 0, flip: s.wing[1] !== flip }), '')
      assert.equal(g.ask(0, { do: 'call', snap, play: call, flip: s.wing[0] !== wing }), '')
      for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap }), '')
      const check = (outside: number, underneath: number) => {
        assert.ok(accept(guest, 1, board(g, 1)))
        assert.equal(guest.field.calls[0], -1)
        for (const field of [s, guest.field]) {
          assert.equal(assignment(field, control(field, 2))?.shirt, outside)
          assert.equal(assignment(field, base(1) + inside)?.shirt, underneath)
        }
      }
      check(4, 2)
      g.step(1.81)
      while (s.phase === 'live' && LIMIT - s.left < 1.2) g.step(dt)
      check(4, 2)
      while (s.phase === 'live' && LIMIT - s.left < 2) g.step(dt)
      check(2, 4)
      const db = s.players[base(1) + corner]
      assert.ok(distance(db, s.players[2]) < distance(db, s.players[4]))
      assert.equal(g.ask(0, { do: 'action', snap, button: 'main' }), '')
      assert.equal(s.flight?.target, 2)
      assert.equal(assignment(s, control(s, 2)), null)
    }
})

test('man defenders need both an inside break and a partner to trade assignments', () => {
  const s = empty()
  s.phase = 'live'
  s.left = LIMIT - 2
  s.wing = [1, 1]
  s.calls = [attack.findIndex(p => p.name === 'Scissors'), 0]
  align(s)
  const mark = (n: number) => assignment(s, base(1) + n)?.shirt
  Object.assign(s.players[2], { x: 13, y: s.spot + 10, vx: 7 })
  Object.assign(s.players[4], { x: 11, y: s.spot + 14, vx: 0 })
  assert.equal(mark(10), 4)
  s.players[4].vx = -5
  assert.equal(mark(10), 2)
  s.seats[2].owner = 1
  s.seats[2].defend = 4
  s.seats[2].change = 2
  assert.equal(mark(10), 4)
  s.calls[1] = defense.findIndex(d => d.name === 'Edge heat')
  assert.equal(mark(10), 2)
  assert.equal(mark(8), 4)
})
