// The rush at a kick: where it lines up, how it treats the punter, and how often it gets there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { build, width } from '../src/core/football/builds.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { distance, pos, qb, team } from '../src/core/football/field.ts'
import { kickStart, launch, tee } from '../src/core/football/kicking.ts'
import type { Package } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'

const dt = 1 / 60
/** Repeatable, and different for each kick. */
function dice(seed: number) {
  let state = seed
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
}
/** One kick by a computer side. A person jumps at the given moment, or the computer rushes. */
function kick(unit: Package, spot: number, random: () => number, press?: number, lane = 2) {
  const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, random)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, spot)
  Object.assign(s, { unit, lane, down: 4, wind: 0 })
  align(s)
  for (const p of s.seats) p.owner = -1
  if (press !== undefined) s.seats[0].owner = 0
  tee(s)
  const play = new Snap(s, random)
  launch(s, random)
  s.phase = 'live'
  s.left = 22
  const k = s.kick!
  let blocked = false,
    contact = false
  for (let n = 0; n < 500 && k.stage !== 'return'; n++) {
    if (press !== undefined && k.jump < 0 && k.elapsed >= press) play.press(0, 'main')
    s.left -= dt
    const result = play.step(dt)
    // Either form of a blocked kick: over at once, or loose on the turf.
    blocked ||= result === 'Blocked kick' || !!s.fumble
    if (k.elapsed > -0.3 && !blocked)
      for (let i = 0; i < 11; i++) contact ||= distance(s.players[i], s.players[qb(s)]) < width(s, i, qb(s)) + 0.03
    if (result || blocked) break
  }
  return { blocked, contact }
}
function rate(n: number, unit: Package, spot: number, press?: number, lane = 2) {
  const random = dice(77)
  let blocked = 0
  for (let i = 0; i < n; i++) blocked += Number(kick(unit, spot, random, press, lane).blocked)
  return blocked / n
}

test('nobody on the defense lines up over the snapper on a scrimmage kick', () => {
  for (const unit of ['field goal', 'point', 'punt'] as const) {
    const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, () => 0.5)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    newSeries(s, 1, 70)
    s.unit = unit
    const snapper = qb(s) + 8
    const sides = [0, 0]
    for (let i = 0; i < 11; i++) {
      const p = kickStart(s, pos(i), false)
      if (p.y > s.spot + 2) continue
      assert.equal(team(i), 0)
      const gap = Math.abs(p.x - kickStart(s, 8, true).x)
      assert.ok(gap >= build(s, i).radius + build(s, snapper).radius, `${unit} ${pos(i)} is ${gap} from the snapper`)
      sides[+(p.x > 0)]++
    }
    // No more than six on either side of him.
    assert.ok(Math.max(...sides) <= 6, sides.join())
  }
})

test('a rusher who misses the punt never touches the punter', () => {
  const random = dice(5)
  let clean = 0
  for (let n = 0; n < 400; n++) {
    const { blocked, contact } = kick('punt', 30, random, n % 2 ? undefined : -0.5 + (n % 7) * 0.1)
    assert.equal(contact, false)
    clean += Number(!blocked)
  }
  assert.ok(clean > 350)
})

test('any place kick can be blocked, and seldom is, however good the jump', () => {
  for (const [unit, spot, most] of [
    ['field goal', 85, 0.09],
    ['field goal', 72, 0.09],
    ['field goal', 62, 0.1],
    ['point', 85, 0.05],
  ] as const) {
    const best = Math.max(...[-0.2, -0.1, 0].map(p => rate(400, unit, spot, p)))
    assert.ok(best > 0.008 && best < most, `${unit} from ${spot}: ${best}`)
    // A jump long before the kick is no use.
    assert.equal(rate(120, unit, spot, -0.9), 0)
    const cpu = rate(700, unit, spot)
    assert.ok(cpu > 0.002 && cpu < 0.04, `${unit} from ${spot}: ${cpu}`)
  }
})

test('the protection usually picks up a punt rush', () => {
  const best = Math.max(...[-0.2, -0.1, 0].map(p => rate(400, 'punt', 30, p)))
  assert.ok(best > 0.02 && best < 0.09, String(best))
  assert.ok(rate(700, 'punt', 30) < 0.04)
  assert.equal(rate(120, 'punt', 30, -0.1, 0), 0)
})
