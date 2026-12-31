// What the camera shows of a kickoff: both lines and the returners while the ball is up, a knee, and the release in the replay.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Football } from '../src/core/football.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { COUNT, LENGTH, qb, returner } from '../src/core/football/field.ts'
import { powerFor, tune } from '../src/core/football/kicking.ts'
import { isReturner, released } from '../src/core/football/landing.ts'
import { align } from '../src/core/football/plays.ts'
import { OnField } from '../src/render/football/replay-camera.ts'
import { Film } from '../src/render/football/replay.ts'
import { grid, YARD } from '../src/render/football/scale.ts'

// The camera asks about reduced motion as it loads.
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) })
const { SidelineCamera } = await import('../src/render/football/camera.ts')
const dt = 1 / 60
function kickoff(land: number, x = 0) {
  const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, 35)
  s.unit = 'kickoff'
  s.wind = 0
  align(s)
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap: s.snap }), '')
  for (const phase of ['power', 'accuracy'] as const) {
    g.step(0.49)
    assert.equal(g.ask(1, { do: 'kick', snap: s.snap, phase, elapsed: 0.49 }), '')
  }
  tune(s, s.kick!, powerFor(s, land), 0)
  s.kick!.range = land - 35
  s.kick!.drift = x
  return g
}
/** Where on the screen somebody's chest is, each way from -1 to 1. */
const seen = (c: T.Camera, p: { x: number; y: number }) => new T.Vector3(p.x * YARD, 1.1, grid(p.y)).project(c)
const inside = (v: T.Vector3) => Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1

test('both lines and the returners stay in the picture for the whole flight of a kickoff', () => {
  for (const x of [-15, 0, 15]) {
    const g = kickoff(97, x),
      s = g.field,
      k = s.kick!
    const view = new SidelineCamera(),
      c = new T.PerspectiveCamera(47, 16 / 9, 0.1, 900)
    let frames = 0
    while (s.phase === 'live' && !released(k)) {
      g.step(dt)
      view.update(c, s, 0, 0, dt, 0, false)
      if (k.stage !== 'air' || released(k)) continue
      frames++
      const missing = s.players.filter((p, i) => i !== qb(s) && !inside(seen(c, p))).length
      assert.ok(
        missing <= (k.elapsed > k.hang * 0.6 ? 6 : 1),
        `${missing} out of the picture at ${k.elapsed.toFixed(2)}`,
      )
      for (let i = 0; i < COUNT; i++) if (isReturner(s, i)) assert.ok(inside(seen(c, s.players[i])))
      const lines = [0, 1].map(t =>
        s.players.filter((p, i) => i !== qb(s) && (i < 11 ? 0 : 1) === t && inside(seen(c, p))),
      )
      assert.ok(
        lines.every(l => l.length >= 7),
        lines.map(l => l.length).join() + ' at ' + k.elapsed.toFixed(2),
      )
    }
    assert.ok(frames > 150)
  }
})

test('the camera goes in to a returner who takes a knee', () => {
  const g = kickoff(103),
    s = g.field
  const view = new SidelineCamera(),
    c = new T.PerspectiveCamera(47, 16 / 9, 0.1, 900)
  while (s.phase === 'live') {
    if (s.kick!.elapsed > 1 && !s.kick!.fair) g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
    g.step(dt)
    view.update(c, s, 0, 0, dt, 0, false)
  }
  assert.equal(s.result, 'Touchback')
  for (let n = 0; n < 72; n++) {
    g.step(dt)
    view.update(c, s, 0, 0, dt, 0, false)
  }
  const p = s.players[returner(s)]
  assert.ok(p.y >= LENGTH)
  assert.ok(inside(seen(c, p)))
  assert.ok(c.position.distanceTo(new T.Vector3(p.x * YARD, 1, grid(p.y))) < 10)
})

test('the replay of a return opens with the two lines going, then cuts to the tackle', () => {
  const g = kickoff(96, 6),
    s = g.field,
    film = new Film()
  g.observe = f => film.record(f)
  while (s.phase === 'live') g.step(dt)
  assert.equal(s.result, 'Kick return')
  film.watch(s)
  const c = new T.PerspectiveCamera(47, 16 / 9, 0.1, 900),
    replay = new OnField()
  let before = 0,
    after = 0,
    cuts = 0,
    end = false
  for (let n = 0; n < 600 && film.manual; n++) {
    film.update(s, dt)
    const shot = film.current
    if (!shot) continue
    if (shot.start) cuts++
    replay.update(c, shot, 0, dt)
    if (!shot.opening) {
      end = shot.moment.star === s.carrier
      continue
    }
    if (released(shot.field.kick!)) after++
    else before++
    const men = shot.field.players.filter((p, i) => i !== qb(s) && inside(seen(c, p)))
    assert.ok(men.length >= 14, String(men.length))
  }
  assert.equal(cuts, 2)
  assert.ok(before > 40 && after > 40, `${before} ${after}`)
  assert.ok(end)
})
