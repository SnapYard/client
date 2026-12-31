// What somebody meets in their first minutes on an island: only keys and words that are true there, and nothing half made or covered.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Fighter } from '../src/core/battle.ts'
import { HEROES } from '../src/core/heroes.ts'
import { FOES, hintOf } from '../src/core/horde.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PITCH, RIDE, SEGMENTS } from '../src/core/worm-body.ts'
import './page.ts'

const { controlsPage } = await import('../src/ui/controls.ts'),
  { CourseHud } = await import('../src/ui/course.ts'),
  { battleResult } = await import('../src/ui/cards.ts'),
  { beaten, fallen } = await import('../src/ui/battle.ts'),
  { device } = await import('../src/ui/device.ts'),
  { Marks } = await import('../src/ui/map-marks.ts'),
  { chartOf } = await import('../src/ui/survey.ts')
await RAPIER.init()
const island = (id: string) => ISLANDS.find(i => i.id === id)!

test('the keys for buying defenses are told only where there are some to buy', () => {
  for (const [id, some] of [
    ['training-ground', false],
    ['beacon-keep', true],
  ] as const) {
    const page = controlsPage(island(id)).textContent
    assert.equal(/Buy/.test(page), some, id)
    assert.match(page, /Help a friend up/, id)
    assert.match(page, /Start the next wave early/, id)
  }
})

test('bomb carriers are said to go for the gate only where there is one', () => {
  assert.match(hintOf(FOES.sapper, true)!, /gate/)
  for (const f of Object.values(FOES)) assert.doesNotMatch(hintOf(f, false) ?? '', /gate|wall|castle/, f.name)
  assert.equal(hintOf(FOES.troll, false), FOES.troll.hint)
})

test('a message in a battle names a key only to somebody with keys, and otherwise the button that does it', t => {
  const was = device.touch
  t.after(() => (device.touch = was))
  device.touch = false
  assert.equal(beaten(true, true), 'Wave beaten. Enter to start the next one early')
  assert.equal(fallen('Wren'), 'Wren is down. Hold F beside them to help')
  device.touch = true
  assert.equal(beaten(true, true), 'Wave beaten. Tap Start wave to go on early')
  assert.equal(beaten(true, false), 'Wave beaten. Tap Start now to go on early')
  assert.equal(fallen('Wren'), 'Wren is down. Hold the yellow button beside them to help')
  // A guest cannot start it, with keys or with fingers.
  for (const touch of [false, true]) {
    device.touch = touch
    assert.equal(beaten(false, true), 'Wave beaten')
  }
})

test('the clock and the arrow of a timed run are hidden until there is a run', () => {
  const { root } = new CourseHud()
  const shown = Array.from(root.querySelectorAll<HTMLElement>('.clock, .mark'))
  assert.deepEqual(
    shown.map(e => e.hidden),
    [true, true],
  )
})

test('a hero has one name, after the battle as before it', () => {
  const heroes = HEROES.map((hero, side) => ({ hero, side, beaten: 0, saved: 0 }) as unknown as Fighter)
  for (const me of heroes) {
    const said = battleResult(
      { phase: 'won', round: 5, spec: { waves: 5 }, heroes, names: ['A', 'B', 'C', 'D'] } as never,
      me,
    )
      .map(e => e.textContent)
      .join()
    assert.ok(said.includes(`You, the ${me.hero!.name.toLowerCase()}`), said)
  }
})

/** Stands in for the canvas of the map, and keeps where each name was written. */
function pen() {
  const names: { text: string; box: number[] }[] = []
  let box: number[] = [],
    font = 0
  const g = {
    set font(f: string) {
      font = Number(/([\d.]+)px/.exec(f)![1])
    },
    measureText: (t: string) => ({ width: t.length * font * 0.47 }),
    roundRect: (x: number, y: number, w: number, h: number) => (box = [x, y, x + w, y + h]),
    fillText: (text: string) => names.push({ text, box }),
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    fill() {},
    stroke() {},
  }
  return { g: g as never, names }
}
test('no name on the map lies over the flag where a run starts, however large the map is', () => {
  for (const id of ['desert', 'island']) {
    const sim = new Sim(RAPIER, new Terrain(id)),
      frame = chartOf(sim.terrain.island)
    for (const size of [864, 700, 588, 372, 344, 300]) {
      const { g, names } = pen()
      const scale = Math.max(0.96, Math.min(1.76, 588 / size)),
        u = frame.x(sim.character.pos.x),
        v = frame.z(sim.character.pos.z),
        // You are there too, and no name may cover you.
        you = [u - 27 * scale, v - 27 * scale, u + 27 * scale, v + 27 * scale],
        marks = new Marks(g, frame, scale, size, [you])
      marks.starts(sim)
      marks.sites(sim)
      marks.runs(sim)
      for (const c of sim.courses.list) {
        const a = frame.x(c.gates[0].at.x),
          b = frame.z(c.gates[0].at.z)
        assert.ok(
          names.some(n => n.text === c.spec.name),
          `${c.spec.name} is named at ${size}`,
        )
        for (const { text, box } of names)
          assert.ok(
            box[2] <= a - 2 || box[0] >= a + 30 || box[3] <= b - 26 || box[1] >= b + 4,
            `${text} lies over the flag of ${c.spec.name} at ${size}`,
          )
      }
      assert.ok(
        names.some(n => /^(Garage|Build site)$/.test(n.text)),
        `the yard is named at ${size}`,
      )
    }
  }
})

test('no name on the map lies over a worm that has come up, wherever it lies', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    { terrain } = sim,
    { labels } = terrain.island,
    frame = chartOf(terrain.island),
    [worm] = sim.worms.list,
    p = new Vector3(),
    long = PITCH * SEGMENTS
  worm.out = long
  for (const size of [864, 588, 372, 300])
    for (const { text: under, x, z } of labels)
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ]) {
        // Right across the place that a name is written at.
        const lie = [long]
        for (let d = -long / 2; d <= long / 2; d += PITCH) {
          const [a, b] = [x + dx * d, z + dz * d]
          lie.push(a, terrain.heightAt(a, b) + RIDE, b)
        }
        worm.lay(lie)
        const { g, names } = pen(),
          marks = new Marks(g, frame, Math.max(0.96, Math.min(1.76, 588 / size)), size, [])
        marks.starts(sim)
        marks.worms(sim)
        marks.sites(sim)
        marks.runs(sim)
        for (const l of labels) marks.name(l.text, l.x, l.z)
        assert.ok(names.length, `there are names at ${size}`)
        for (let i = 0; i < SEGMENTS; i++) {
          worm.at(worm.s - i * PITCH, p)
          const u = frame.x(p.x),
            v = frame.z(p.z)
          for (const { text, box } of names)
            assert.ok(
              u + 11 <= box[0] || u - 11 >= box[2] || v + 11 <= box[1] || v - 11 >= box[3],
              `${text} lies over the worm at ${under}, at ${size}`,
            )
        }
      }
})
