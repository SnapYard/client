// What a bridge at Rivet Works sounds like when it gives way under the truck: the real test run, frame by frame, and which recordings it begins.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { BREAKS, FALL, GUARD, PLOPS, SPLASH } from '../src/audio/bridge.ts'
import type { Recordings } from '../src/audio/recordings.ts'
import { FILE, WorkshopAudio } from '../src/audio/works.ts'
import { WORKS } from '../src/audio/works-cuts.ts'
import { makeTrial } from '../src/core/engineering.ts'
import { sites } from '../src/core/engineering/sites.ts'
import type { Run } from '../src/core/engineering/test-rig.ts'
import { STEP } from '../src/core/units.ts'

const stub = `data:text/javascript,${encodeURIComponent('export const sound = {}')}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { sound } = await import(stub),
  { RunSounds } = await import('../src/game/workshop/run-sounds.ts')
await RAPIER.init()

const WEAK = '111111',
  STRONG = '123321',
  MINE = [...BREAKS, FALL, SPLASH, PLOPS]
interface Heard {
  what: string
  at: number
  run: Run
  gain: number
  stopped: number
}
/** Somebody at the bench. `there` says which recordings this copy of the game has. */
function bench(there = (_: string) => true) {
  const heard: Heard[] = [],
    ctx = { currentTime: 10 },
    now = { run: {} as Run },
    note = (what: string, gain = 1) => {
      const h: Heard = { what, at: ctx.currentTime, run: { ...now.run }, gain, stopped: 0 }
      heard.push(h)
      return h
    },
    asked = new Set<string>(),
    from = {
      ctx,
      load: (f: string) => asked.add(f),
      get: (f: string) => (asked.has(f) && there(f) ? { f, duration: 2 } : undefined),
      play({ f }: { f: string }, cue: readonly number[], gain: number) {
        const cut = Object.entries(WORKS).find(([, [start]]) => start === cue[0]),
          h = note(f === FILE ? cut![0] : f, gain)
        return { s: { stop: (t: number) => (h.stopped = t) }, g: { gain: { setTargetAtTime() {} } } }
      },
    } as unknown as Recordings,
    workshop = new WorkshopAudio(from),
    run = new RunSounds()
  Object.assign(sound, {
    tides: { workshop, effect: (name: string) => note(name) },
    boom: () => note('boom'),
    deny() {},
    chord() {},
  })
  /** One frame of the page. With the sound off, or away from the bench, no run gets to the recordings. */
  const frame = (r: Run, on = true) => {
    now.run = r
    run.follow('bridge', r)
    if (on) workshop.frame({ job: 'bridge', run: r, sail: false })
    else workshop.stop()
    ctx.currentTime += 2 * STEP
  }
  /** A whole test, at 30 frames a second. `on` says when it can be heard. */
  const drive = (design: string, on = (_: Run) => true) => {
    const t = makeTrial(RAPIER, 'bridge', Array.from(design, Number))
    run.begin()
    workshop.frame({ job: 'bridge', run: null, sail: false })
    while (!t.run.done) {
      t.step()
      t.step()
      frame(t.run, on(t.run))
    }
    for (let i = 0; i < 20; i++) frame(t.run, on(t.run))
    workshop.frame({ job: 'bridge', run: null, sail: false })
    t.dispose()
    return t.run
  }
  return {
    heard,
    drive,
    ctx,
    mine: () => heard.filter(h => MINE.includes(h.what)),
    names: () => heard.map(h => h.what),
  }
}
const heights = (r: Run) => (r.panels ?? []).filter((_, i) => i % 7 === 1)

test('a bridge that gives way breaks, falls and splashes once each, as it happens', () => {
  const b = bench(),
    r = b.drive(WEAK)
  assert.ok(!r.pass && r.stage && heights(r).length >= 2, 'more than one piece falls')
  assert.deepEqual(
    b.mine().map(h => h.what),
    [BREAKS[0], FALL, PLOPS, SPLASH],
  )
  const [broke, fell, plops, splashed] = b.mine()
  assert.ok(broke.run.t - r.detail < 0.05, 'in the frame the joint gives')
  assert.ok(Math.min(...heights(fell.run)) < -0.5 && fell.at > broke.at)
  assert.ok(Math.abs(splashed.run.y + sites.bridge.y - 0.48) < 0.6, 'as the truck meets the water')
  assert.ok(Math.abs(Math.min(...heights(plops.run)) + sites.bridge.y - 0.48) < 0.6, 'as the first piece does')
  assert.ok(fell.stopped > plops.at && fell.stopped < plops.at + 1, 'nothing knocks once the pieces are in the water')
  assert.ok(!splashed.stopped, 'the splash rings out')
  for (const plain of ['snap', 'plunge', 'boom']) assert.ok(!b.names().includes(plain), `no ${plain} over it`)
  assert.ok(b.mine().every(h => h.gain <= 1))
})
test('a bridge that holds makes none of it', () => {
  const b = bench()
  assert.ok(b.drive(STRONG).pass)
  assert.deepEqual(b.mine(), [])
  for (const plain of ['snap', 'plunge', 'boom']) assert.ok(!b.names().includes(plain))
})
test('the next failure has the other break, and two never come at once', () => {
  const b = bench()
  b.drive(WEAK)
  b.drive(WEAK)
  b.drive(WEAK)
  const breaks = b.mine().filter(h => BREAKS.includes(h.what))
  assert.deepEqual(
    breaks.map(h => h.what),
    [BREAKS[0], BREAKS[1], BREAKS[0]],
  )
  assert.equal(b.mine().length, 12)
  // Should bridges ever break one upon another, the clock stands still here.
  const c = bench()
  c.drive(WEAK, () => {
    c.ctx.currentTime = 10
    return true
  })
  c.drive(WEAK, () => {
    c.ctx.currentTime = 10 + GUARD / 2
    return true
  })
  assert.deepEqual(
    c.mine().map(h => h.what),
    [BREAKS[0], FALL, PLOPS, SPLASH],
  )
})
test('nothing plays with the sound off, and what was missed is not made up for', () => {
  const b = bench()
  b.drive(WEAK, () => false)
  assert.deepEqual(b.names(), [])
  const c = bench()
  c.drive(WEAK, r => !r.stage || r.done)
  assert.deepEqual(c.mine(), [], 'the sound came on when all was over')
})
test('leaving in the middle of the fall ends it', () => {
  const b = bench()
  b.drive(WEAK, r => !heights(r).some(y => y < -2))
  assert.deepEqual(
    b.mine().map(h => h.what),
    [BREAKS[0], FALL],
  )
  assert.ok(b.mine()[1].stopped)
})
test('without these recordings there is the plainer snap and splash, once each', () => {
  const b = bench(f => f === FILE)
  b.drive(WEAK)
  assert.deepEqual(
    b.names().filter(n => n !== 'creak'),
    ['snap', 'plunge'],
  )
  const c = bench(() => false)
  c.drive(WEAK)
  assert.deepEqual(c.names(), ['boom', 'plunge'])
})
