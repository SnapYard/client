// Measures how somebody on foot is drawn over all kinds of land. No test runs this: it takes a few minutes.
//   node tests/walk-course.ts --save=before.json      before a change
//   node tests/walk-course.ts --against=before.json   after it
// Add --only=rocks for one kind of land, --only="level, jump" for one row, and --starts=4 for four runs from places side by side.
// docs/improving-the-walk.md says how to read the table.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import * as THREE from 'three'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BRICK, PLATE, STUD } from '../src/core/units.ts'
import { BODY } from '../src/render/body.ts'
import { walker } from './on-foot.ts'
import RAPIER from './physics.ts'

const V = THREE.Vector3,
  { values: asked } = parseArgs({
    options: {
      save: { type: 'string' },
      against: { type: 'string' },
      only: { type: 'string' },
      starts: { type: 'string' },
    },
  }),
  RATES = [30, 60, 120],
  GAITS = { walk: [0.33, false], jog: [1, false], run: [1, true] } as const,
  STARTS = Number(asked.starts ?? 1),
  WAYS = ['straight', 'corners', 'stops', 'jump', 'aslant'] as const,
  /** The bones that are compared. */
  BONES = ['hips', 'torso', 'head', 'shinL', 'shinR', 'bootL', 'bootR'],
  /** Places along a sole, from the heel to the toe. */
  SOLE = [-BODY.heelEdge, -0.06, 0, 0.06, 0.12, BODY.toe],
  /** A boot on the ground is off it if its whole sole is so far up. */
  OFF = 0.03,
  /** A sole stands out over an edge where so much of it has nothing under it. */
  OUT = 0.4,
  /** Starts are so far apart. */
  ASIDE = 0.11,
  /** Where somebody starts, and which way they look. */
  LANDS: Record<string, { x: number; z: number; yaw: number; desert?: true; built?: 'stairs' | 'wall' }> = {
    level: { x: -10, z: 0, yaw: 0 },
    'stairs up': { x: 0, z: 0, yaw: 0, built: 'stairs' },
    'stairs down': { x: 0, z: -8.2, yaw: Math.PI, built: 'stairs' },
    'along a wall': { x: 0.45, z: 2, yaw: 0.5, built: 'wall' },
    grass: { x: 23.5, z: 21, yaw: -Math.PI / 2 },
    'wall on grass': { x: 24.15, z: 22.75, yaw: 0.5, built: 'wall' },
    'bank up': { x: -146, z: 10.85, yaw: Math.PI / 2 },
    'bank down': { x: -155, z: 10.85, yaw: -Math.PI / 2 },
    bush: { x: -79.55, z: -65.45, yaw: -Math.PI / 2 },
    'hillside down': { x: -206, z: -74, yaw: 0 },
    'rocks up': { x: -168.5, z: 10.85, yaw: Math.PI / 2 },
    'rocks down': { x: -177.5, z: 10.85, yaw: -Math.PI / 2 },
    dune: { x: 200, z: 40, yaw: Math.PI / 2, desert: true },
    'sand down': { x: 39.2, z: -894, yaw: -1.417, desert: true },
    'steep sand down': { x: 337.2, z: 280.2, yaw: -2.634, desert: true },
    // Not down it: the sand falls off to the left, and is almost level ahead.
    'along a dune face': { x: 619.2, z: -943.2, yaw: -3.271, desert: true },
    'steepest sand': { x: -848, z: -718, yaw: Math.PI / 2, desert: true },
  }
type Way = (typeof WAYS)[number]

/** A part that finds nothing to hold on to, off the grid of the studs, is not placed at all. */
function lay(sim: Sim, id: string, pos: THREE.Vector3, quat: THREE.Quaternion) {
  assert.ok(sim.build.place(id, 0, { pos, quat }, null), `${id} is not placed at ${pos.toArray()}`)
}
/** The steps of the flight are so high and so deep, and it goes up toward -z from here. */
const RISE = 2 * PLATE,
  TREAD = 2 * STUD,
  FOOT = -4 * STUD,
  STEPS = 7,
  upright = new THREE.Quaternion()
/** Seven steps, and a landing on top that is as deep as four of them. */
function stairs(sim: Sim, ground: number) {
  for (let step = 0; step < STEPS + 4; step++)
    for (let under = 0; under < 2 * Math.min(step + 1, STEPS); under++)
      for (const x of [-2, 2]) {
        const pos = new V(x * STUD, ground + under * PLATE, FOOT - (step + 0.5) * TREAD)
        lay(sim, 'plate-2x4', pos, upright)
      }
}
/** A long wall on the left of a place, as high as five bricks. */
function wall(sim: Sim, at: THREE.Vector3) {
  const quat = new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI / 2)
  for (let i = 0; i < 75; i++) {
    const pos = new V(-2 * STUD, (i % 5) * BRICK, (8 - 4 * Math.floor(i / 5)) * STUD).add(at)
    lay(sim, 'brick-2x4', pos, quat)
  }
}

/** One run in a world of its own: what a run leaves behind in a world changes the next one. */
function measure(land: string, way: Way, gait: keyof typeof GAITS, rate: number, start: number) {
  const { yaw, desert, built, ...at } = LANDS[land],
    x = at.x + start * ASIDE * Math.cos(yaw),
    z = at.z - start * ASIDE * Math.sin(yaw),
    sim = new Sim(RAPIER, new Terrain(desert ? 'desert' : 'island')),
    { character: c, input, physics, build } = sim,
    { f } = walker(),
    ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }),
    [pace, run] = GAITS[gait],
    seen = {
      steps: 0,
      quick: 0,
      late: 0,
      stood: 0,
      off: 0,
      out: 0,
      up: 0,
      into: 0,
      fast: 0,
      hips: 0,
      frames: 0,
      rough: 0,
    },
    path: number[] = [],
    frame = () => {
      for (let i = 0; i < 120 / rate; i++) sim.step()
      f.update(c, sim, 1 / rate, 0, false, 0)
    },
    /** How far each place of a sole is over the ground, or in it. */
    over = (side: string) =>
      SOLE.map(far => {
        const p = f.bone[`boot${side}`].localToWorld(new V(0, -BODY.ankle, -far))
        Object.assign(ray.origin, { x: p.x, y: c.pos.y + 0.85, z: p.z })
        const hit = physics.castRay(ray, 4, true, 8, undefined, undefined, undefined, o => !build.figures.has(o.handle))
        return p.y - ray.origin.y + (hit?.timeOfImpact ?? 4)
      })
  sim.terrain!.ensure(x, z, 40)
  const ground = sim.terrain!.heightAt(x, z)
  if (built === 'stairs') stairs(sim, ground)
  // The bricks of the first wall lie on the studs, and one anywhere else does too.
  if (built === 'wall')
    wall(sim, new V(Math.round((at.x - 0.45) / STUD) * STUD, ground, Math.round((at.z - 2) / STUD) * STUD))
  Object.assign(c, { pace: 1, face: null, yaw })
  c.teleport(new V(x, ground + (built === 'stairs' && z < FOOT ? STEPS * RISE : 0) + 0.05, z))
  c.vel.set(0, 0, 0)
  for (let i = 0; i < 0.6 * rate; i++) frame()
  c.pace = pace
  const { stride } = f['walk'],
    hills = f['walk']['hills'],
    down = [true, true],
    age = [9, 9],
    held = [0, 0],
    was: (THREE.Vector3 | null)[] = [null, null]
  let high = NaN
  for (let i = 0; i < 3 * rate; i++) {
    const t = i / rate,
      a = yaw + (way === 'corners' ? Math.floor(t / 0.8) * (Math.PI / 2) : way === 'aslant' ? Math.PI / 4 : 0),
      on = way !== 'stops' || t < 0.8 || (t > 1.7 && t < 2.2)
    Object.assign(input, { x: on ? -Math.sin(a) : 0, z: on ? -Math.cos(a) : 0, run })
    // The chest is held ahead, as in a battle.
    if (way === 'aslant') c.face = yaw
    input.jump = way === 'jump' && t > 0.7 && t < 0.8
    frame()
    f.root.updateMatrixWorld(true)
    const hips = f.bone.hips.getWorldPosition(new V()).y - f.root.position.y
    if (high) seen.hips = Math.max(seen.hips, Math.abs(hips - high))
    high = hips
    seen.frames++
    if (hills.blend) seen.rough++
    for (const [n, b] of stride.boots.entries()) {
      const ankle = f.bone[n ? 'bootR' : 'bootL'].getWorldPosition(new V()),
        here = ankle.clone().sub(f.root.position)
      if (was[n]) seen.fast = Math.max(seen.fast, here.distanceTo(was[n]) * rate)
      was[n] = here
      // A boot over a place that its leg does not get down to goes to another one.
      if (held[n] > 0.06 && !b.held && !b.down) seen.late++
      held[n] = b.held
      const lands = b.down && !down[n]
      if (lands) {
        seen.steps++
        age[n] = 0
      }
      // Quick: a boot that leaves the ground again long before its time.
      if (!b.down && down[n] && age[n] < (0.5 * stride.duty) / stride.rate) seen.quick++
      down[n] = b.down
      age[n] += 1 / rate
      if (!b.down || !c.grounded) continue
      const gaps = over(n ? 'R' : 'L'),
        gap = Math.min(...gaps)
      if (lands && gaps.filter(far => far > 0.05).length >= OUT * gaps.length) seen.out++
      seen.stood++
      if (gap > OFF) seen.off++
      seen.up = Math.max(seen.up, gap)
      seen.into = Math.max(seen.into, -gap)
    }
    for (const bone of BONES) path.push(...f.bone[bone].getWorldPosition(new V()).toArray())
  }
  physics.free()
  return { seen, path: path.map(v => Math.round(v * 1e6) / 1e6) }
}

const before: Record<string, number[]> | null = asked.against ? JSON.parse(readFileSync(asked.against, 'utf8')) : null,
  paths: Record<string, number[]> = {},
  row = (cells: string[]) => console.log(cells.map((c, i) => (i ? c.padStart(19) : c.padEnd(30))).join(''))
/** How far a bone is at most from where it was before the change, in millimeters. */
function moved(key: string) {
  const old = before?.[key],
    now = paths[key]
  if (old?.length !== now.length) return NaN
  let most = 0
  for (let i = 0; i < now.length; i += 3)
    most = Math.max(most, Math.hypot(now[i] - old[i], now[i + 1] - old[i + 1], now[i + 2] - old[i + 2]))
  return most * 1000
}

console.log('Each cell is for 30 / 60 / 120 frames a second, over a walk, a jog and a run.')
row([
  '',
  'quick, %',
  'given up, of 100',
  'over edge, %',
  'boot off, %',
  'off by, cm',
  'in ground, cm',
  'boot, m/s',
  'hips, cm',
  'as rough, %',
  before ? 'moved, mm' : '',
])
for (const land of Object.keys(LANDS))
  for (const way of WAYS) {
    if (!`${land}, ${way}`.includes(asked.only ?? '')) continue
    // Nobody turns a corner on a flight of stairs, or in a wall.
    if (LANDS[land].built && (way === 'corners' || way === 'aslant')) continue
    // A jump beside the wall ends on top of it, one way or another.
    if (LANDS[land].built === 'wall' && way === 'jump') continue
    const cells = RATES.map(rate => {
      const all = Object.keys(GAITS).flatMap(gait =>
          Array.from({ length: STARTS }, (_, start) => {
            const key = `${land}, ${way}, ${gait}, ${rate}, ${start}`,
              { seen, path } = measure(land, way, gait as keyof typeof GAITS, rate, start)
            paths[key] = path
            return { ...seen, moved: before ? moved(key) : 0 }
          }),
        ),
        sum = (what: 'quick' | 'late' | 'out' | 'off' | 'rough' | 'steps' | 'stood' | 'frames') =>
          all.reduce((n, seen) => n + seen[what], 0),
        share = (what: 'quick' | 'late' | 'out' | 'off' | 'rough', of: 'steps' | 'stood' | 'frames') =>
          ((100 * sum(what)) / Math.max(1, sum(of))).toFixed(1),
        most = (what: 'up' | 'into' | 'fast' | 'hips' | 'moved') => Math.max(...all.map(seen => seen[what]))
      return [
        share('quick', 'steps'),
        share('late', 'steps'),
        share('out', 'steps'),
        share('off', 'stood'),
        (100 * most('up')).toFixed(0),
        (100 * most('into')).toFixed(0),
        most('fast').toFixed(0),
        (100 * most('hips')).toFixed(0),
        share('rough', 'frames'),
        before ? most('moved').toFixed(most('moved') < 10 ? 3 : 0) : '',
      ]
    })
    row([`${land}, ${way}`, ...cells[0].map((_, i) => cells.map(c => c[i]).join('/'))].map(s => s.replace(/^\/+$/, '')))
  }
if (asked.save) writeFileSync(asked.save, JSON.stringify(paths))
