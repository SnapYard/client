import RAPIER from '@dimforge/rapier3d-compat'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Other } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { BODY } from '../src/render/body.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()

// Whoever crosses rough land steps and stands. A boot that carries stays where it is in the world, flat on the land, until it is lifted.
const SIDES = ['L', 'R'] as const,
  V = THREE.Vector3,
  /** From heel to toe, close enough together to find a stud's edge. */
  SOLE = Array.from({ length: 24 }, (_, i) => -BODY.heelEdge + (i * (BODY.heelEdge + BODY.toe)) / 23),
  GAITS = { walk: [0.33, false], jog: [1, false], run: [1, true] } as const,
  FRAME = 1 / 60

interface Keys {
  x?: number
  z?: number
  yaw?: number
  face?: number
}
const go = (x: number, z: number): Keys => ({ x, z, yaw: Math.atan2(-x, -z) })
interface Route {
  at: [x: number, z: number]
  /** What is pressed from when, in seconds. */
  keys: [from: number, keys: Keys][]
  /** It ends after so many meters, or so many seconds. */
  long?: number
  secs?: number
}
const ROUTES: Record<string, Route> = {
  'up the slope': { at: [-158.55, 10.85], keys: [[0, go(0, -1)]], long: 2.2 },
  'down the slope': { at: [-158.55, 4], keys: [[0, go(0, 1)]], long: 1.6 },
  'up the steep bank': { at: [-146, 10.85], keys: [[0, go(-1, 0)]], long: 9 },
  'down the steep bank': { at: [-155, 10.85], keys: [[0, go(1, 0)]], long: 9 },
  'over the bush': { at: [-79.55, -65.45], keys: [[0, go(1, 0)]], long: 9 },
  'over the small rock': { at: [-71.65, -62.65], keys: [[0, go(1, 0)]], long: 5 },
  'up the tall rocks': { at: [-168.5, 10.85], keys: [[0, go(-1, 0)]], long: 9 },
  'down the tall rocks': { at: [-177.5, 10.85], keys: [[0, go(1, 0)]], long: 9 },
  'over rolling land': { at: [23.5, 21], keys: [[0, go(1, 0)]], long: 9 },
  'sideways along the bank': {
    at: [-152, 10.85],
    keys: [[0, { x: 0, z: 1, yaw: Math.PI / 2, face: Math.PI / 2 }]],
    secs: 2.5,
  },
  'stopping and turning on the bank': {
    at: [-152, 10.85],
    keys: [
      [0, go(-1, 0)],
      [1, { x: 0, z: 0 }],
      [1.8, go(1, 0)],
      [2.6, go(0, 1)],
      [3.2, go(-1, 0)],
      [3.9, { x: 0, z: 0 }],
      [4.4, { yaw: 0 }],
      [4.9, { yaw: 2.4 }],
      [5.4, { yaw: -1 }],
    ],
    secs: 6.5,
  },
}

/** Along x, facing backward or to a side all the way. */
const looking = (x: number, yaw: number): Keys => ({ x, z: 0, yaw, face: yaw }),
  AWAY: Record<string, Route> = {
    'backward over rolling land': { at: [23.5, 21], keys: [[0, looking(1, Math.PI / 2)]], long: 8 },
    'backward up the steep bank': { at: [-146, 10.85], keys: [[0, looking(-1, -Math.PI / 2)]], long: 8 },
    'backward down the steep bank': { at: [-155, 10.85], keys: [[0, looking(1, Math.PI / 2)]], long: 8 },
    'backward over the bush': { at: [-79.55, -65.45], keys: [[0, looking(1, Math.PI / 2)]], long: 8 },
    'sideways over rolling land': { at: [23.5, 21], keys: [[0, looking(1, 0)]], long: 8 },
    'sideways up the steep bank': { at: [-146, 10.85], keys: [[0, looking(-1, 0)]], long: 8 },
    'sideways down the steep bank': { at: [-155, 10.85], keys: [[0, looking(1, 0)]], long: 8 },
  }

type Walker = ReturnType<typeof walker>['f']
const state = (f: Walker) => f['walk'],
  bend = (f: Walker, side: 'L' | 'R') => {
    const { x, w } = f.bone[`shin${side}`].quaternion
    return THREE.MathUtils.radToDeg(-2 * Math.atan(x / w))
  }

/** Watches a figure from frame to frame, against the land that the physics has. */
class Watch {
  /** The farthest that a planted boot has slid in a frame, been off the land, and gone into it, and the deepest of one in the air. */
  slip = 0
  gap = 0
  deep = 0
  dip = 0
  /** All the way that planted boots have slid. */
  slid = 0
  /** The greatest step of the hips in a frame. */
  hips = 0
  /** The knees at their straightest, and under a boot that carries the hips right above it. */
  least = Infinity
  carry: number[] = []
  lands = 0
  steps = 0
  sounds = 0
  frames = 0
  worst = ''
  private were: ({ at: THREE.Vector3[]; down: boolean } | null)[] = [null, null]
  private high = NaN
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  private readonly sim: Sim
  private readonly f: Walker
  constructor(sim: Sim, f: Walker) {
    this.sim = sim
    this.f = f
  }
  private under({ x, z }: THREE.Vector3) {
    const y = this.f.root.position.y + 0.85
    Object.assign(this.ray.origin, { x, y, z })
    const { physics, build } = this.sim,
      hit = physics.castRay(this.ray, 4, true, 8, undefined, undefined, undefined, o => !build.figures.has(o.handle))
    return y - (hit?.timeOfImpact ?? 4)
  }
  look(told: string) {
    const { f } = this,
      { stride } = state(f)
    f.root.updateMatrixWorld(true)
    this.frames++
    const y = f.bone.hips.getWorldPosition(new V()).y
    if (Number.isFinite(this.high)) this.hips = Math.max(this.hips, Math.abs(y - this.high))
    this.high = y
    if (f.gait.plant) this.sounds++
    const rough = state(f)['hills'].blend > 0.5
    for (const [i, side] of SIDES.entries()) {
      const b = stride.boots[i],
        // The edges that it rolls over count too.
        along = [...SOLE, b.toe, -b.heel].map(ahead => (Number.isFinite(ahead) ? ahead : 0)),
        at = along.map(ahead => f.bone[`boot${side}`].localToWorld(new V(0, -BODY.ankle, -ahead))),
        over = Math.min(...at.map(p => p.y - this.under(p))),
        was = this.were[i],
        knee = bend(f, side)
      if (rough) {
        this.least = Math.min(this.least, knee)
        if (b.down) {
          this.gap = Math.max(this.gap, over)
          this.deep = Math.max(this.deep, -over)
          if (Math.abs(state(f)['feet'][i].back) < 0.08) this.carry.push(knee)
        } else this.dip = Math.max(this.dip, -over)
        if (b.down && was?.down) {
          // A sole that rolls over its toe turns about a place that stays.
          const off = Math.min(...at.map((p, n) => Math.hypot(p.x - was.at[n].x, p.z - was.at[n].z)))
          this.slid += off
          if (off > this.slip) {
            this.slip = off
            this.worst = `${told}, ${side}, frame ${this.frames}`
          }
        }
      }
      if (b.down && was && !was.down) {
        this.lands++
        // After a fall both are only set down.
        if (b.full) this.steps++
      }
      this.were[i] = { at, down: b.down }
    }
  }
}

/** Somebody who has come to rest there. */
function placed(sim: Sim, [x, z]: [number, number], yaw: number) {
  const { character: c, terrain, input } = sim,
    { f } = walker()
  terrain.ensure(x, z, 32)
  Object.assign(input, { x: 0, z: 0, run: false })
  c.pace = 1
  c.face = null
  c.teleport(new V(x, terrain.heightAt(x, z) + 0.05, z))
  c.vel.set(0, 0, 0)
  c.yaw = yaw
  for (let i = 0; i < 40; i++) {
    sim.step()
    sim.step()
    f.update(c, sim, FRAME, 0, false, 0)
  }
  return f
}
/** Takes somebody along a route, and calls `each` after every frame. */
function play(sim: Sim, f: Walker, { at, keys, long, secs }: Route, gait: keyof typeof GAITS, each: () => void) {
  const { character: c, input } = sim,
    [pace, run] = GAITS[gait]
  c.pace = pace
  let went = 0
  for (let i = 0, k = 0; i < 60 * (secs ?? 12); i++) {
    for (; k < keys.length && i >= keys[k][0] * 60; k++) {
      const { yaw, face, ...move } = keys[k][1]
      Object.assign(input, move, { run })
      if (yaw !== undefined) c.yaw = yaw
      if (face !== undefined) c.face = face
    }
    const { x, z } = c.pos
    sim.step()
    sim.step()
    f.update(c, sim, FRAME, 0, false, 0)
    went += Math.hypot(c.pos.x - x, c.pos.z - z)
    if (long && Math.hypot(c.pos.x - at[0], c.pos.z - at[1]) > long) return went
    each()
  }
  assert.ok(!long, 'stuck on the way')
  return went
}

test('on rough land a planted boot stays where it is, flat on the land, at every speed and on every route', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  for (const gait of ['walk', 'jog', 'run'] as const)
    for (const [name, route] of Object.entries({ ...ROUTES, ...AWAY })) {
      const told = `${name}, at a ${gait}`,
        f = placed(sim, route.at, route.keys[0][1].yaw!),
        w = new Watch(sim, f),
        went = play(sim, f, route, gait, () => w.look(told))
      assert.ok(w.slip < (gait === 'run' ? 0.003 : 0.001), `a planted boot slid ${w.slip} m in a frame: ${w.worst}`)
      assert.ok(w.slid < 0.05 * went, `planted boots slid ${w.slid} m of ${went}, ${told}`)
      assert.ok(w.gap < 0.005, `a planted sole was ${w.gap} m off the land, ${told}`)
      assert.ok(w.deep < 0.01, `a planted sole was ${w.deep} m in the land, ${told}`)
      assert.ok(w.dip < 0.025, `a boot in the air went ${w.dip} m into the land, ${told}`)
      assert.ok(w.hips < 0.09, `the hips jumped by ${w.hips} m, ${told}`)
      // Every footfall that is heard is a boot that lands. At rest one is set down without a sound.
      assert.ok(w.sounds <= w.lands + 1, `${w.sounds} footfalls for ${w.lands} landings, ${told}`)
      if (route.long && gait !== 'run')
        assert.ok(w.sounds >= w.steps - 2, `${w.sounds} of ${w.steps} steps heard, ${told}`)
      assert.ok(w.least > 0, `a knee bent backward by ${-w.least} degrees, ${told}`)
      // Up blocks as high as a knee, sideways or backward, one leg stands folded on the upper one until the other has come up.
      if (route.long! > 4 && gait === 'walk' && !(name in AWAY && name.includes('bank'))) {
        const { carry } = w,
          usual = carry.sort((a, b) => a - b)[carry.length >> 1]
        assert.ok(usual > 14 && usual < 45, `the knee that carries bends by ${usual} degrees, ${told}`)
      }
    }
  sim.physics.free()
})

test('at rest on a bank both boots stand on the land and do not creep', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  let rested = 0
  for (const [x, z] of [
    [-152, 10.85],
    [-158.55, 8],
    [-172, 10.85],
  ] as [number, number][])
    for (const yaw of [0, 1.1, Math.PI / 2, -2.4]) {
      const f = placed(sim, [x, z], yaw),
        w = new Watch(sim, f)
      // It takes a step to stand on rough land.
      play(sim, f, { at: [x, z], keys: [[0, go(-Math.sin(yaw), -Math.cos(yaw))]], secs: 0.7 }, 'walk', () => {})
      play(sim, f, { at: [x, z], keys: [[0, { x: 0, z: 0 }]], secs: 2 }, 'walk', () => {})
      const { boots } = state(f).stride,
        { x: x0, z: z0 } = sim.character.pos,
        were = boots.map(b => ({ ...b }))
      play(sim, f, { at: [x, z], keys: [], secs: 1 }, 'walk', () => w.look('at rest'))
      // On top of a rock the body itself may still be sliding off.
      const slides = Math.hypot(sim.character.pos.x - x0, sim.character.pos.z - z0) > 0.002
      if (slides) continue
      rested++
      for (const [i, b] of boots.entries()) {
        assert.ok(b.down, 'a boot is still in the air')
        assert.equal(Math.hypot(b.x - were[i].x, b.z - were[i].z), 0, 'a boot crept')
      }
      assert.ok(w.slip < 0.001 && w.gap < 0.005 && w.deep < 0.01, `off by ${w.gap} and ${w.deep} m, yaw ${yaw} at ${x}`)
    }
  assert.ok(rested >= 9, `came to rest only ${rested} times`)
  sim.physics.free()
})

test('a body that is pushed along a bank steps after itself, and somebody seen over a bad line neither slides nor sinks', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain } = sim
  for (const speed of [0.6, 1.5, 3]) {
    const f = placed(sim, [-152, 10.85], 0),
      w = new Watch(sim, f),
      pos = c.pos.clone(),
      pushed = Object.create(c, { pos: { value: pos }, prev: { value: pos }, vel: { value: new V() } }) as typeof c
    let far = 0
    for (let i = 0; i < 120; i++) {
      pos.x -= speed * FRAME
      pos.y += THREE.MathUtils.clamp(terrain.heightAt(pos.x, pos.z) + 0.02 - pos.y, -6 * FRAME, 6 * FRAME)
      f.update(pushed, sim, FRAME, 0, false, 0)
      w.look(`pushed at ${speed}`)
      for (const b of state(f).stride.boots) if (b.down) far = Math.max(far, Math.hypot(b.x - pos.x, b.z - pos.z))
    }
    assert.ok(w.lands > 2, `only ${w.lands} steps, pushed at ${speed}`)
    assert.ok(far < 0.7, `a boot stayed ${far} m behind, pushed at ${speed}`)
    assert.ok(w.slip < 0.003, `a planted boot slid ${w.slip} m in a frame: ${w.worst}`)
  }
  for (const gait of ['walk', 'run'] as const) {
    const lead = placed(sim, ROUTES['up the steep bank'].at, Math.PI / 2),
      // In a world of their own, or the two would push each other.
      away = new Sim(RAPIER, new Terrain('island', [])),
      other = new Other(away.build, 3),
      { f, pos, person } = walker(),
      w = new Watch(away, f)
    away.terrain.ensure(c.pos.x, c.pos.z, 32)
    let i = 0
    play(sim, lead, ROUTES['up the steep bank'], gait, () => {
      const t = i++ * FRAME,
        { x, y, z } = c.pos
      // Twenty times a second, and one in five is lost.
      if (i % 3 === 0 && i % 15 !== 0)
        other.hear(t, { p: [x, y, z], v: c.vel.toArray(), yaw: c.yaw, grounded: c.grounded } as never)
      other.step(FRAME, away.worms, away.eagles)
      pos.copy(other.pos)
      person.vel.copy(other.vel)
      person.yaw = c.yaw
      f.update(person as never, away, FRAME, 0, false, 0)
      if (i > 40) w.look(`seen from elsewhere at a ${gait}`)
    })
    assert.ok(w.lands > 4, `only ${w.lands} steps, seen from elsewhere at a ${gait}`)
    assert.ok(w.slip < 0.003, `a planted boot slid ${w.slip} m in a frame: ${w.worst}`)
    assert.ok(w.gap < 0.005 && w.deep < 0.01, `off by ${w.gap} and ${w.deep} m, seen at a ${gait}`)
    assert.ok(w.hips < 0.09, `the hips jumped by ${w.hips} m, seen at a ${gait}`)
    away.physics.free()
  }
  sim.physics.free()
})

test('from rough land onto built steps and off them again nothing jumps', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { build, terrain } = sim,
    [x, z] = [24.5, 21],
    quat = new THREE.Quaternion()
  terrain.ensure(x, z, 32)
  const ground = terrain.heightAt(x + 2.5, z)
  // Three plates up, one after the other, and a landing.
  for (let n = 0; n < 3; n++)
    for (let i = n; i < 6; i++)
      build.place('plate-2x4', 0, { pos: new V(x + 2.5 + 2 * i * STUD, ground + n * PLATE, z), quat }, null)
  for (const gait of ['walk', 'jog'] as const)
    for (const way of [1, -1]) {
      const from: [number, number] = [way > 0 ? x : x + 9, z],
        f = placed(sim, from, way > 0 ? -Math.PI / 2 : Math.PI / 2),
        w = new Watch(sim, f),
        told = `${way > 0 ? 'onto' : 'back over'} the steps at a ${gait}`
      play(sim, f, { at: from, keys: [[0, go(way, 0)]], long: 8.5 }, gait, () => w.look(told))
      assert.ok(w.hips < 0.09, `the hips jumped by ${w.hips} m, ${told}`)
      assert.ok(w.slip < 0.001, `a planted boot slid ${w.slip} m in a frame: ${w.worst}`)
      assert.ok(w.gap < 0.005 && w.deep < 0.01, `off by ${w.gap} and ${w.deep} m, ${told}`)
      assert.ok(w.least > 0, `a knee bent backward, ${told}`)
    }
  sim.physics.free()
})

test('a boot in the air goes on evenly over rough land, and never jumps to another place', () => {
  const sim = new Sim(RAPIER, new Terrain('island', []))
  let frames = 0,
    far = 0
  for (const gait of ['walk', 'jog'] as const)
    for (const [name, route] of Object.entries({
      ...ROUTES,
      'in a circle on the bank': {
        at: [-152, 10.85] as [number, number],
        keys: Array.from({ length: 75 }, (_, i): [number, object] => [
          i / 15,
          { x: Math.cos(i * 0.147), z: Math.sin(i * 0.147) },
        ]),
        secs: 5,
      },
    } as Record<string, Route>)) {
      const f = placed(sim, route.at, route.keys[0][1].yaw ?? 0),
        were: (THREE.Vector3 | null)[] = [null, null]
      play(sim, f, route, gait, () => {
        f.root.updateMatrixWorld(true)
        for (const [i, side] of SIDES.entries()) {
          const at = f.bone[`boot${side}`].getWorldPosition(new V()).sub(f.root.position),
            was = were[i],
            flies = state(f)['hills'].blend > 0.5 && !state(f).stride.boots[i].down
          if (flies && was) {
            const way = at.distanceTo(was)
            frames++
            if (way > 0.2) far++
            if (gait === 'walk') assert.ok(way < 0.27, `a boot jumped ${way} m in a frame, ${name}, at a ${gait}`)
          }
          were[i] = flies ? at : null
        }
      })
    }
  assert.ok(far < 0.006 * frames, `in ${far} of ${frames} frames a boot jumped by more than 20 cm`)
})

test('open dunes are rough land for the legs, and the hips ride over them evenly', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    sand = sim.terrain!.sand!,
    sides: [x: number, z: number][] = []
  for (let x = -900; x < 900; x += 13)
    for (let z = -900; z < 900; z += 13) {
      const steep = Math.abs(sand.height(x + 1, z) - sand.height(x - 1, z)) / 2
      if (sand.open(x, z) && steep > 0.15 && steep < 0.34) sides.push([x, z])
    }
  for (const at of [sides[Math.floor(sides.length / 3)], sides[Math.floor(sides.length / 2)]])
    for (const way of [1, -1])
      for (const gait of ['walk', 'jog', 'run'] as const) {
        const f = placed(sim, at, (-way * Math.PI) / 2),
          told = `${way > 0 ? 'east' : 'west'} from ${at}, at a ${gait}`
        let frames = 0,
          rough = 0,
          was = NaN
        play(sim, f, { at, keys: [[0, go(way, 0)]], secs: 2 }, gait, () => {
          f.root.updateMatrixWorld(true)
          const hips = f.bone.hips.getWorldPosition(new V()).y
          frames++
          if (state(f)['hills'].blend > 0.5) rough++
          if (frames > 20) assert.ok(Math.abs(hips - was) < 0.06, `the hips jumped by ${hips - was} m, ${told}`)
          was = hips
        })
        assert.ok(rough > 0.8 * frames, `rough in only ${rough} of ${frames} frames, ${told}`)
      }
  sim.physics.free()
})

test('who turns on the spot on rough land steps around, and no boot slides', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    keys = Array.from({ length: 24 }, (_, i): [number, Keys] => [i * 0.12, { x: 0, z: 0, yaw: i * 0.5 }])
  for (const at of [
    [27, 21],
    [-152, 10.85],
  ] as [number, number][]) {
    const f = placed(sim, at, 0),
      w = new Watch(sim, f)
    play(sim, f, { at, keys, secs: 3.4 }, 'walk', () => w.look(`at ${at}`))
    assert.ok(w.slip < 0.001, `a planted boot slid ${w.slip} m in a frame: ${w.worst}`)
    assert.ok(
      w.gap < 0.005 && w.deep < 0.01 && w.dip < 0.025,
      `off the land by ${w.gap}, ${w.deep}, ${w.dip} m, at ${at}`,
    )
    assert.ok(w.lands > 8, `only ${w.lands} steps, at ${at}`)
    assert.ok(w.least > 0, `a knee bent backward, at ${at}`)
  }
  sim.physics.free()
})

test('by the edge of a rock somebody stands still with both boots on it, and does not go on stepping', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    still: Route = { at: [0, 0], keys: [[0, { x: 0, z: 0 }]], secs: 1.5 }
  // The edge is right under the middle of the body, on the left or the right, and there is a drop of up to 42 cm beside it.
  for (const [x, z, yaw] of [
    [-178, 11.2, Math.PI / 2],
    [-165.9, 8.8, Math.PI / 2],
    [-172.5, 14.4, Math.PI / 2],
    [-173.6, 10.4, 0],
  ]) {
    const told = `at ${x}, ${z}`,
      f = placed(sim, [x, z], yaw)
    play(sim, f, still, 'walk', () => {})
    const w = new Watch(sim, f)
    play(sim, f, still, 'walk', () => {
      w.look(told)
      assert.ok(
        state(f).stride.boots.every(b => b.down),
        `it steps, ${told}`,
      )
    })
    assert.ok(w.gap < 0.005, `a sole hangs ${w.gap} m over the land, ${told}`)
    const [l, r] = state(f).stride.boots,
      apart = Math.hypot(l.x - r.x, l.z - r.z)
    assert.ok(apart > 0.155 && apart < 0.4, `the boots stand ${apart} m apart, ${told}`)
  }
  sim.physics.free()
})

test('a jump on level land and a built stair do not make it rough', () => {
  for (const [gait, [pace, run]] of Object.entries(GAITS)) {
    const sim = new Sim(RAPIER, new Terrain('island', [])),
      f = placed(sim, [0, 0], 0),
      { character: c, input } = sim,
      { hills } = state(f) as unknown as { hills: { blend: number } },
      y = sim.terrain!.heightAt(0, 0)
    for (let n = 0; n < 12; n++)
      for (let z = 2 * Math.floor(n / 2) + 1; z < 20; z += 2) {
        const pos = new V(0, y + n * PLATE, -(z + 12) * STUD)
        assert.ok(sim.build.place('plate-2x4', 0, { pos, quat: new THREE.Quaternion() }, null))
      }
    c.pace = pace
    let rough = 0
    for (let t = 0; t < 9 && c.pos.z > -7; t += FRAME) {
      // It jumps on the spot first, and then goes to the stair and up.
      Object.assign(input, { x: 0, z: t > 1.5 ? -1 : 0, run, jump: t > 0.3 && t < 0.4 })
      sim.step()
      sim.step()
      f.update(c, sim, FRAME, 0, false, 0)
      if (hills.blend > 0.3) rough++
    }
    assert.ok(c.pos.y > y + 0.8, `it only got ${c.pos.y - y} m up, at a ${gait}`)
    assert.ok(rough < 4, `it was rough for ${rough} frames, at a ${gait}`)
    sim.physics.free()
  }
})
