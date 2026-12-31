import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { empty, LIMIT } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { whistle } from '../src/core/football/drives.ts'
import { automaticReplay, cueTime, remember, replaySeconds, pauseTime, rest } from '../src/core/football/moments.ts'
import { kickState } from '../src/core/football/match.ts'
import { Film } from '../src/render/football/replay.ts'
import { CROWD, TAKES, ambience, reaction, stakes, duration, sounds } from '../src/audio/stands.ts'

const dt = 1 / 60,
  spec = { drives: 2, huddle: 30 }
function record(gain = 12, join = 0, earlier = false, finish: 'Tackle' | 'Touchdown' = 'Tackle') {
  const s = empty(),
    film = new Film()
  align(s)
  s.phase = 'live'
  s.snap = 5
  for (let i = 0; i < 120; i++) {
    s.left = LIMIT - i * dt
    s.players[0].y = s.spot - 4 + ((4 + gain) * i) / 120
    if (i === 32 && earlier) remember(s, 'Breakaway', 0, 12)
    if (i >= join) film.record(s)
  }
  s.players[0].y = s.spot + gain
  whistle(s, spec, finish)
  film.record(s)
  return { s, film }
}
test('a big first down cues a full automatic replay, slowing around contact without a second snap', () => {
  const { s, film } = record(30)
  film.update(s, dt)
  assert.ok(film.upcoming)
  const start = s.left,
    scores = structuredClone(s)
  let last = -2,
    count = 0,
    slow = 0
  for (let i = 0; i <= Math.ceil((cueTime + replaySeconds + 0.07) / dt); i++) {
    s.left = start - i * dt
    film.update(s, dt)
    const shot = film.current
    if (!shot) continue
    assert.equal(shot.start, count === 0)
    assert.equal(shot.moment.kind, 'Big gain')
    assert.ok(shot.offset >= last)
    assert.notEqual(shot.field.players[0], s.players[0])
    assert.equal(shot.field.players.length, 22)
    last = shot.offset
    if (Math.abs(last) < 0.08 && shot.speed < 0.3) slow++
    count++
  }
  assert.ok(count > 250 && slow > 25 && last > 0.55)
  assert.equal(film.current, null)
  assert.deepEqual(s, { ...scores, left: s.left })
})
test('the final replay frame leads directly to play selection after a big gain or touchdown', () => {
  for (const finish of ['Tackle', 'Touchdown'] as const) {
    const { s, film } = record(finish === 'Tackle' ? 30 : 75, 0, false, finish)
    const game = new Football(spec)
    Object.assign(game.field, s)
    const live = game.field
    film.update(live, dt)
    assert.equal(film.upcoming, true)
    assert.equal(film.visible(live).left, rest(live))
    const score = [...live.points]
    game.step(live.left - dt)
    film.update(live, dt)
    assert.ok(film.current && film.current.progress > 0.98, finish)
    game.step(2 * dt)
    film.update(live, dt)
    assert.equal(film.current, null)
    assert.equal(live.phase, 'huddle')
    assert.equal(live.left, spec.huddle)
    assert.deepEqual(live.points, score)
  }
})
test('a routine first down stays on the field for the normal whistle and can be replayed manually', () => {
  const { s, film } = record(12)
  assert.equal(s.moment?.kind, 'First down')
  assert.equal(s.left, rest(s))
  film.update(s, dt)
  assert.equal(film.upcoming, false)
  s.left -= cueTime + 0.2
  film.update(s, dt)
  assert.equal(film.visible(s), s)
  film.watch(s)
  film.update(s, dt)
  assert.equal(film.current?.moment.kind, 'First down')
})
test('ordinary highlights do not trigger slow motion unless the play is consequential', () => {
  const { s } = record(12)
  for (const kind of ['High point', 'Big hit', 'Pancake', 'Gang tackle', 'Contested catch', 'Toe tap'] as const) {
    s.moment!.kind = kind
    assert.equal(pauseTime(s), rest(s), kind)
  }
  s.moment!.kind = 'Sack'
  s.result = 'Sack'
  s.gain = -4
  assert.equal(pauseTime(s), rest(s))
  s.result = 'Turnover on downs'
  s.down = 4
  s.line = s.spot + 10
  assert.equal(pauseTime(s), rest(s))
  s.line = s.spot + 1
  assert.ok(automaticReplay(s))
  s.moment!.kind = 'High point'
  s.result = 'Touchdown'
  assert.ok(automaticReplay(s))
})
test('late kicks and two-point tries earn slow motion if they decide the lead', () => {
  const { s } = record(3)
  Object.assign(s.clock, { period: 4, time: 27 })
  s.unit = 'field goal'
  s.spot = 82
  s.result = 'Field goal'
  s.points = [17, 16]
  assert.ok(automaticReplay(s))
  s.points = [31, 7]
  assert.equal(pauseTime(s), rest(s))
  s.unit = 'two'
  s.result = 'Two points'
  s.points = [16, 16]
  assert.ok(automaticReplay(s))
  s.points = [16, 21]
  assert.equal(pauseTime(s), rest(s))
})
test('short plays can be watched from the next huddle without changing the new call', () => {
  const { s, film } = record(3)
  film.update(s, dt)
  assert.equal(film.upcoming, false)
  s.phase = 'huddle'
  s.snap++
  s.calls[0] = 19
  s.seats[0].defend = 1
  s.points[0] = 7
  assert.ok(film.available(s))
  film.watch(s)
  film.update(s, dt)
  const shot = film.current
  assert.ok(shot)
  assert.equal(shot.moment.kind, 'Run')
  assert.deepEqual([shot.field.calls[0], shot.field.points[0], shot.field.seats[0].defend], [0, 0, 5])
  s.phase = 'set'
  film.update(s, dt)
  assert.ok(!film.manual && !film.current && !film.available(s))
  assert.equal(s.calls[0], 19)
})
test('reduced motion and skip suppress the automatic cut but leave manual review available', () => {
  const { s, film } = record(30)
  s.left -= cueTime + 0.2
  film.update(s, dt, true)
  assert.equal(film.current, null)
  film.watch(s)
  film.update(s, dt, true)
  assert.ok(film.current)
  film.dismiss()
  film.update(s, dt)
  assert.equal(film.current, null)
  assert.ok(film.available(s))
  s.phase = 'over'
  film.watch(s)
  for (let j = 0; j < 280; j++) film.update(s, dt)
  assert.ok(!film.manual && !film.current)
})
test('a late guest sees only the tackle on file and never gets stuck in an empty replay', () => {
  const { s, film } = record(30, 85, true)
  s.left -= cueTime + 0.05
  film.update(s, dt)
  assert.equal(film.current?.moment.kind, 'Run')
  const late = record(30, 117, true)
  late.film.watch(late.s)
  assert.ok(!late.film.manual && !late.film.available(late.s))
})
test('down, distance and game situation change both the crowd bed and reaction', () => {
  const s = empty()
  s.phase = 'live'
  assert.equal(ambience(s, 2), 'early')
  s.down = 3
  const third = stakes(s, 2).din
  s.spot = s.line - 1
  assert.ok(stakes(s, 2).din < third)
  s.result = 'Touchdown'
  s.points[0] = 7
  const early = reaction(s, 2)
  s.drive = 3
  s.down = 4
  assert.equal(ambience(s, 2), 'stand')
  const late = reaction(s, 2)
  assert.ok(late.volume > early.volume && !late.pool.some(v => early.pool.includes(v)))
  s.phase = 'huddle'
  assert.equal(ambience(s, 2), 'hush')
  const sources = new Set(
    sounds.flatMap(v => {
      const [first, , , , second] = TAKES[v]
      return second ? [first, second[0]] : [first]
    }),
  )
  assert.equal(sources.size, 34)
  let end = 0
  for (const id of sounds) {
    const cue = CROWD[id]
    assert.ok(cue.start > end && cue.length > TAKES[id][3])
    end = cue.start + cue.length
  }
  assert.ok(end < duration)
})

test('the local highlights reel keeps five plays, supports scrubbing and disappears on a rematch', () => {
  const film = new Film(),
    s = empty()
  align(s)
  for (let n = 0; n < 14; n++) {
    s.phase = 'live'
    s.snap++
    s.result = null
    s.moment = null
    for (let i = 0; i < 66; i++) {
      s.left = LIMIT - i * dt
      s.players[0].y = 25 + i * 0.125
      if (i === 27 && n === 1) remember(s, 'Diving catch', 1, 18)
      if (i === 33 && n === 3) remember(s, 'Sack', 18, 0)
      film.record(s)
    }
    whistle(s, spec, 'Tackle')
    film.record(s)
  }
  s.phase = 'over'
  assert.equal(film.highlights, 5)
  const untouched = structuredClone(s)
  film.showHighlights(s)
  const seen = new Set<number>(),
    kinds = new Set<string>()
  for (let i = 0; i < 5 * 280 && film.manual; i++) {
    film.update(s, dt, true)
    if (!film.current) continue
    seen.add(film.current.field.snap)
    kinds.add(film.current.moment.kind)
    assert.ok(Number.isFinite(film.current.offset))
    assert.equal(film.current.reel?.total, 5)
  }
  assert.deepEqual(
    [...seen],
    [...seen].sort((a, b) => a - b),
  )
  assert.equal(seen.size, 5)
  assert.ok(kinds.has('Diving catch') && kinds.has('Sack'))
  assert.ok(!film.playingReel && !film.manual)
  film.showHighlights(s)
  film.next(2)
  film.next(-1)
  film.update(s, dt)
  assert.equal(film.current?.reel?.order, 2)
  assert.deepEqual(s, untouched)
  s.snap++
  film.record({ ...s, phase: 'lobby' })
  assert.equal(film.highlights, 0)
  assert.ok(!film.manual)
})

test('the quarter clock sets tension, returns do not sound like interceptions and clutch kicks get a roar', () => {
  const s = empty()
  s.clock.size = 180
  s.clock.period = 2
  s.clock.time = 75
  s.drive = 11
  s.phase = 'live'
  s.unit = 'field goal'
  s.result = 'Field goal'
  s.points = [19, 17]
  const routine = reaction(s, 2)
  assert.equal(stakes(s, 2).late, false)
  s.clock.period = 4
  const winner = reaction(s, 2)
  assert.ok(winner.pool.includes('winner') && winner.volume > routine.volume)
  s.result = 'Blocked kick'
  assert.ok(reaction(s, 2).pool.includes('stop'))
  s.unit = 'kickoff'
  s.picked = true
  s.result = 'Kick return'
  s.gain = 16
  const start = reaction(s, 2)
  assert.ok(!start.pool.includes('pick') && start.volume < 0.25)
  s.gain = 44
  assert.ok(reaction(s, 2).volume > start.volume)
  s.result = 'Return TD'
  s.points = [19, 23]
  assert.ok(reaction(s, 2).pool.includes('winner'))
})

test('routine touchbacks stay on manual replay and the winning kick survives a full reel', () => {
  const film = new Film(),
    s = empty()
  align(s)
  s.clock.size = 180
  function play(n: number) {
    s.phase = 'live'
    s.snap++
    s.result = null
    s.moment = null
    s.unit = n === 0 ? 'kickoff' : n <= 6 ? 'regular' : 'field goal'
    s.kick = s.unit === 'regular' ? null : kickState()
    s.clock.period = n === 7 ? 4 : 1
    s.clock.time = n === 7 ? 0 : 180
    for (let i = 0; i < 66; i++) {
      s.left = (s.kick ? 22 : LIMIT) - i * dt
      if (i === 27 && n > 0 && n < 7) remember(s, 'Interception', 11 + n, 0)
      film.record(s)
    }
    if (n === 7) s.points = [13, 14]
    whistle(s, spec, n === 0 ? 'Touchback' : n < 7 ? 'Tackle' : 'Field goal')
    film.record(s)
  }
  play(0)
  assert.equal(film.highlights, 0)
  assert.ok(film.available(s))
  for (let i = 1; i <= 7; i++) play(i)
  assert.equal(film.highlights, 5)
  s.phase = 'over'
  film.showHighlights(s)
  film.next(4)
  film.update(s, dt)
  assert.equal(film.current?.reel?.result, 'Walk-off kick')
  assert.equal(film.current?.reel?.score, '16 – 14')
})

test('a stop at the goal line survives five flashy plays and can be selected from its snap number', () => {
  const film = new Film(),
    s = empty()
  align(s)
  s.clock.size = 180
  s.clock.period = 4
  s.clock.time = 100
  for (let j = 0; j < 6; j++) {
    s.snap++
    s.phase = 'live'
    s.result = null
    s.moment = null
    s.spot = 92
    s.line = 100
    s.down = j === 5 ? 4 : 1
    s.players[0].y = j === 5 ? 99.4 : 100
    s.clock.time = j === 5 ? 0 : 84 - 8 * j
    for (let i = 0; i < 60; i++) {
      s.left = LIMIT - i * dt
      if (i === 38 && j < 5) remember(s, 'One-handed catch', 1, 12)
      film.record(s)
    }
    if (j === 5) s.points = [23, 27]
    whistle(s, spec, j === 5 ? 'Tackle' : 'Touchdown')
    film.record(s)
  }
  assert.equal(film.highlights, 5)
  assert.ok(film.hasClip(s.snap))
  assert.ok(reaction(s, 2).pool.includes('winner'))
  s.phase = 'over'
  film.showHighlights(s, 300)
  assert.equal(film.playingReel, false)
  film.showHighlights(s, s.snap)
  film.update(s, dt)
  assert.equal(film.current?.reel?.result, 'Holds the lead')
  assert.equal(film.current?.reel?.order, 5)
  assert.equal(film.current?.reel?.score, '23 – 27')
  film.next(-3)
  film.update(s, dt)
  assert.equal(film.current?.reel?.order, 2)
})

test('a long pick six replays the interception and the finish as one scoring play', () => {
  const s = empty(),
    f = new Film()
  align(s)
  s.snap = 12
  s.clock.size = 180
  s.clock.period = 3
  s.clock.time = 91
  s.phase = 'live'
  for (let j = 0; j <= 500; j++) {
    const t = j * dt
    s.left = LIMIT - t
    if (j === 94) {
      s.picked = true
      s.carrier = 19
      s.catch = { who: 19, time: t, opponent: 1, hands: 0, yard: 52, sideline: false }
      remember(s, 'Interception', 19, 1)
    }
    if (s.picked) s.players[19].y = (52 * (500 - j)) / (500 - 94)
    f.record(s)
  }
  whistle(s, spec, 'Pick six')
  f.record(s)
  s.phase = 'over'
  f.showHighlights(s)
  const cuts: string[] = []
  let progress = 0
  for (let j = 0; j < 500 && f.manual; j++) {
    f.update(s, dt)
    const h = f.current
    if (!h) continue
    assert.equal(h.reel?.order, 1)
    assert.equal(h.reel?.total, 1)
    assert.ok(h.progress >= progress)
    progress = h.progress
    if (h.start) cuts.push(h.moment.kind)
    assert.ok(h.field.players[19].y < 12 || h.opening)
  }
  assert.deepEqual(cuts, ['Interception', 'Pick six'])
  assert.equal(f.highlights, 1)
  assert.ok(progress > 0.99)
  assert.equal(f.manual, false)
})
