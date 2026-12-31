// Kicks from a hash mark: the rush, the protection, the spots and the replay go with the ball.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Football } from '../src/core/football.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { LENGTH, pos, qb, returner, team, type Finish } from '../src/core/football/field.ts'
import { INBOUNDS, inbounds } from '../src/core/football/hash.ts'
import { kickPath, kickStart, launch, tee, trajectory, tune } from '../src/core/football/kicking.ts'
import type { Package } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { rushPath } from '../src/core/football/rush.ts'
import { Snap } from '../src/core/football/snap.ts'

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) })
const { OnField } = await import('../src/render/football/replay-camera.ts')

const dt = 1 / 60,
  LINE = 3.08,
  spec = { quarter: 180, drives: 2, huddle: 30 } as const
function dice(seed: number) {
  let state = seed
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
}
/** Side 1 is about to kick from here, and nobody is at the controls. */
function ready(unit: Package, spot: number, hash: number, random: () => number, lane = 2) {
  const g = new Football(spec, random)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, spot)
  Object.assign(s, { unit, lane, hash, down: 4, wind: 0 })
  align(s)
  for (const p of s.seats) p.owner = -1
  tee(s)
  const play = new Snap(s, random)
  launch(s, random)
  s.phase = 'live'
  s.left = 22
  return { s, play, k: s.kick! }
}

test('the rush at a kick takes the same path to the ball from a hash mark as from the middle', () => {
  for (const [unit, spot] of [
    ['punt', 30],
    ['field goal', 72],
    ['point', 85],
  ] as const)
    for (const hash of [-LINE, 1.5, LINE]) {
      const { s } = ready(unit, spot, hash, () => 0.5),
        { s: middle } = ready(unit, spot, 0, () => 0.5)
      for (const elapsed of [-1, -0.5, -0.1, 0.1, 0.3]) {
        s.kick!.elapsed = middle.kick!.elapsed = elapsed
        const a = rushPath(s, 0),
          b = rushPath(middle, 0)
        assert.equal(!a, !b)
        if (a && b) assert.ok(Math.abs(a.x - b.x - hash) < 1e-9 && a.y === b.y, `${unit} ${hash} ${elapsed}`)
      }
    }
})
test('both lines, the holder and the kicker do from a hash mark what they do from the middle, and as many kicks are blocked', () => {
  for (const [unit, spot] of [
    ['punt', 30],
    ['field goal', 72],
    ['field goal', 62],
    ['point', 85],
  ] as const)
    for (const hash of [-LINE, LINE]) {
      const blocks = [0, 0]
      for (let seed = 1; seed <= 300; seed++) {
        const [a, b] = [hash, 0].map(h => ready(unit, spot, h, dice(seed * 7919)))
        for (let n = 0; n < 200 && b.k.elapsed < 0.36 && !a.s.fumble && !b.s.fumble; n++) {
          a.play.step(dt)
          b.play.step(dt)
          if (a.s.fumble || b.s.fumble) break
          // The gunners and the men across from them share the room to the sideline, and the returner reads the landing.
          for (const [i, p] of b.s.players.entries())
            if (Math.abs(p.x) < 9 && p.y < spot + 5 && p.y > spot - 15) {
              const q = a.s.players[i]
              assert.ok(Math.hypot(q.x - hash - p.x, q.y - p.y) < 0.02, `${unit} ${hash} ${seed}: ${i} ${q.x} ${p.x}`)
            }
        }
        blocks[0] += Number(!!a.s.fumble)
        blocks[1] += Number(!!b.s.fumble)
        // Nothing about a punt is at an angle, so it is the very same rush.
        if (unit === 'punt') assert.equal(blocks[0], blocks[1])
      }
      assert.ok(blocks[1] > 0 && Math.abs(blocks[0] - blocks[1]) <= 3, `${unit} ${spot} ${hash}: ${blocks.join()}`)
    }
})
test('nobody on the defense lines up over the snapper from a hash mark either', () => {
  for (const unit of ['field goal', 'point', 'punt'] as const)
    for (const hash of [-LINE, LINE]) {
      const { s } = ready(unit, 70, hash, () => 0.5)
      for (let i = 0; i < 11; i++) {
        const p = kickStart(s, pos(i), false)
        if (p.y < s.spot + 2) assert.ok(Math.abs(p.x - kickStart(s, 8, true).x) > 1.2, `${unit} ${pos(i)}`)
      }
    }
})

test('3-18-4: a returner carried into his end zone by momentum has the ball where the kick was caught, across the field too', () => {
  const g = new Football(spec, () => 0.5)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, 58)
  Object.assign(s, { unit: 'punt', lane: 0, hash: 2, down: 4, wind: 0 })
  align(s)
  for (const p of s.seats) p.owner = -1
  s.seats[0].owner = 0
  tee(s)
  const play = new Snap(s, () => 0.5),
    k = s.kick!
  launch(s, () => 0.5)
  tune(s, k, 0.5, 0)
  Object.assign(k, { range: 97.8 - k.from, drift: 0 })
  s.phase = 'live'
  s.left = 22
  const p = s.players[returner(s)]
  while (k.stage !== 'return') {
    const b = trajectory(k)
    // He takes it at arm's length, two yards to the side of it.
    if (k.stage === 'air' && k.elapsed > k.hang * 0.7) Object.assign(p, { x: b.x + 2, y: b.y, vx: 0, vy: 9 })
    assert.ok(k.elapsed < k.hang + 1)
    play.step(dt)
  }
  const caught = kickPath(s).x
  assert.ok(Math.abs(p.x - caught) > 1.5)
  let why: Finish | null = null
  for (let n = 0; n < 300 && !why; n++) {
    for (const [i, q] of s.players.entries())
      if (i !== s.carrier) Object.assign(q, { x: -20 + (i % 11), y: 30 + team(i) * 3, vx: 0, vy: 0, link: -1 })
    const down = p.y > LENGTH + 1
    Object.assign(p, { vx: 0, vy: down ? 0 : 8 })
    if (down) Object.assign(s.players[qb(s) + 1], { x: p.x, y: p.y - 1.3, vy: 3, move: 'dive', action: 0.2 })
    why = play.step(dt)
  }
  assert.equal(why, 'Interception')
  assert.ok(Math.abs(s.aside! - caught) < 0.2, `${s.aside} ${caught} ${p.x}`)
})

/** A kick from the right hash mark that was blocked and is dead here. */
function blocked(unit: Package, who: 'nobody' | 'kickers' | 'defense', x: number, y: number, raw: Finish) {
  const { s, k } = ready(unit, unit === 'punt' ? 30 : 72, 2, () => 0.5)
  const man = who === 'defense' ? 3 : qb(s) + (who === 'kickers' ? 4 : 0)
  Object.assign(k, { stage: 'return', jump: 5, caught: 25 })
  Object.assign(s, { carrier: man, picked: who === 'defense' })
  Object.assign(s.players[man], { x, y, vx: 0, vy: 0 })
  s.fumble = {
    by: qb(s),
    hit: 5,
    stripSack: false,
    spot: 25,
    won: who === 'nobody' ? -2 : man,
    age: 1,
    x,
    y,
    h: 0.2,
    vx: 0,
    vy: 0,
    vz: 0,
  }
  whistle(s, spec, raw)
  nextDown(s, spec)
  return s
}
test('7-6-2, 11-4-2: a blocked kick is spotted across from where it was dead, or where it was kicked if it comes back there', () => {
  const rows: [Package, 'nobody' | 'kickers' | 'defense', number, number, Finish, number][] = [
    // Out of bounds, and in a side zone: the nearer inbounds line, seen from the other side.
    ['punt', 'nobody', 26.7, 18, 'Out of bounds', -INBOUNDS],
    ['punt', 'nobody', -26.7, 18, 'Out of bounds', INBOUNDS],
    ['punt', 'defense', -14, 18, 'Tackle', INBOUNDS],
    ['punt', 'kickers', 14, 41, 'Downed punt', -INBOUNDS],
    ['punt', 'defense', 1, 18, 'Tackle', -1],
    ['field goal', 'nobody', -26.7, 65, 'Out of bounds', INBOUNDS],
    // A place kick that crossed the line, where the receivers never had it, is the same as a miss.
    ['field goal', 'nobody', -26.7, 80, 'Out of bounds', -2],
    ['field goal', 'kickers', -14, 80, 'Downed punt', -2],
    ['field goal', 'nobody', -14, 104, 'Touchback', -2],
  ]
  for (const [unit, who, x, y, raw, hash] of rows) {
    const s = blocked(unit, who, x, y, raw)
    assert.equal(s.offense, 0)
    // A ball in a man's arm is a little to the side of him.
    const near = who === 'defense' ? 0.4 : 0
    assert.ok(Math.abs(s.hash - inbounds(hash)) <= near, [unit, who, x, y, s.hash].join(' '))
  }
})

test('the replay of a field goal looks past the ball at the far post, wherever it was kicked from', () => {
  for (const hash of [-LINE, 0, LINE])
    for (const wide of [-2.4, 2.4]) {
      const { s, k } = ready('field goal', 76, hash, () => 0.5)
      k.jump = -1
      tune(s, k, 0.8, 0)
      // Just inside an upright, which is 3.08 yards from the middle.
      k.drift += (wide * k.range) / (LENGTH + 10 - k.from)
      const over = trajectory(k, (k.hang * (LENGTH + 10 - k.from)) / k.range).x
      assert.ok(Math.abs(over - wide) < 1e-6)
      Object.assign(k, { stage: 'down', elapsed: (k.hang * (LENGTH + 10 - k.from)) / k.range })
      const c = new T.PerspectiveCamera(47, 16 / 9, 0.1, 900)
      const shot = { moment: { kind: 'Field goal', star: qb(s), other: -1, at: 0 }, field: s, progress: 0.5, offset: 0 }
      new OnField().update(c, shot as never, 0, dt)
      assert.equal(Math.sign(c.position.x - over), -Math.sign(wide), `${hash} ${wide}`)
    }
})
test('7-2-1, 7-6-2: a returner, and whoever picks up a blocked kick, who gives himself up has the ball where he went down', () => {
  for (const unit of ['punt', 'kickoff', 'blocked punt', 'blocked field goal', 'kickers'] as const)
    for (const hash of [-LINE, LINE])
      for (const [x, run] of [
        [1, 0],
        [2, -7],
        [-16, 0],
        [16, -7],
      ]) {
        const kind = unit === 'kickoff' ? 'kickoff' : unit === 'blocked field goal' ? 'field goal' : 'punt',
          blocks = unit !== 'punt' && unit !== 'kickoff',
          mine = unit === 'kickers'
        const spot = kind === 'kickoff' ? 35 : kind === 'field goal' ? 72 : 40
        const { s, play, k } = ready(kind, spot, kind === 'kickoff' ? 0 : hash, () => 0.5)
        const man = mine ? qb(s) + 4 : blocks ? 5 : returner(s),
          y = blocks ? spot - 6 : 60
        for (const [i, p] of s.players.entries())
          Object.assign(p, { x: -24 + (i % 11), y: 8 + 3 * team(i), vx: 0, vy: 0, move: 'idle', action: 0, cool: 0 })
        Object.assign(s.players[man], { x, y, vx: 0, vy: mine ? -run : run })
        Object.assign(k, { stage: 'return', jump: blocks ? 5 : -1, caught: y })
        Object.assign(s, { carrier: man, picked: !mine, passed: true })
        if (blocks) {
          const ball = { x, y, h: 0.2, vx: 0, vy: 0, vz: 0 }
          s.fumble = { by: qb(s), hit: 5, stripSack: false, spot: y, won: man, age: 1, ...ball }
        }
        // The first two seats are of side 0.
        const seat = 2 * team(man)
        s.seats[seat].owner = seat
        play.step(dt)
        play.press(seat, 'yield')
        let why: Finish | null = null
        for (let n = 0; n < 120 && !why; n++) why = play.step(dt)
        const name = [unit, hash, x, run, why].join(' ')
        assert.equal(why, run ? 'Slide' : 'Down', name)
        const p = s.players[man]
        whistle(s, spec, why!)
        // Side 1 snapped it. A kicker who had it short of the line to gain on fourth down gives it up too.
        nextDown(s, spec)
        assert.equal(s.offense, 0, name)
        const place = inbounds(-p.x)
        assert.ok(Math.abs(s.hash - place) <= (Math.abs(p.x) > 10 ? 0 : 0.7), `${name}: ${s.hash} ${place}`)
        assert.ok(Math.abs(s.spot - (LENGTH - p.y)) < 1.6, `${name}: ${s.spot} ${p.y}`)
      }
})
test('3-18-4: the momentum of whoever picks up a blocked kick near his own goal line is spotted across from there too', () => {
  const { s, k } = ready('field goal', 95, LINE, () => 0.5)
  Object.assign(k, { stage: 'return', jump: 5, caught: 97 })
  Object.assign(s, { carrier: 5, picked: true, mark: 98, aside: -1 })
  Object.assign(s.players[5], { x: 14, y: 102, vx: 0, vy: 0 })
  const ball = { x: 14, y: 102, h: 0.2, vx: 0, vy: 0, vz: 0 }
  s.fumble = { by: qb(s), hit: 5, stripSack: false, spot: 97, won: 5, age: 1, ...ball }
  whistle(s, spec, 'Tackle')
  nextDown(s, spec)
  assert.deepEqual([s.offense, s.hash], [0, 1])
})
