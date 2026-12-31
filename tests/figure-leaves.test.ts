// Every way out of the walk. On rough land the hips go low and the legs bend. The moment somebody leaves the ground, or sits down, or is
// taken up by anything else, nothing of that is left: they look as they do coming from level ground.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Character } from '../src/core/character.ts'
import { Sim } from '../src/core/sim.ts'
import { buildBuggy } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { SAT } from '../src/render/figure/riding.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()
type Figure = ReturnType<typeof walker>['f']
interface Way {
  leave(c: Character, sim: Sim, f: Figure): void
  /** What moves the figure from then on, in place of the game: a creature, a line, or a fall. */
  carry?: (c: Character) => void
  /** The ground is so much lower from then on. */
  edge?: number
  /** The seat is so much higher than the ground they left. */
  up?: number
}
const V = THREE.Vector3,
  FRAMES = 14,
  hold = () => {},
  flag = (name: 'swimming' | 'gliding' | 'flying'): Way => ({
    leave: c => {
      c[name] = true
      c.grounded = false
    },
    carry: hold,
  }),
  mount = (name: 'perch' | 'roost', riding: boolean): Way => ({
    leave: c => {
      const eagle = { bank: 0, nose: 0, quat: new THREE.Quaternion(), pos: new V() }
      Object.assign(c, { [name]: { riding, worm: { pull: 0 }, eagle }, grounded: false })
    },
    carry: hold,
  }),
  seat = (up: number): Way => ({ leave: (c, sim) => c.sit(seats.get(sim)!), up }),
  WAYS: Record<string, Way> = {
    'a jump': { leave: (_, sim) => void (sim.input.jump = true) },
    'a fall off an edge': {
      leave: c => {
        c.grounded = false
        c.vel.y = 0
      },
      carry: c => {
        c.vel.y -= 28 / 60
        c.pos.addScaledVector(c.vel, 1 / 60)
      },
      edge: 3,
    },
    'a knock into the air': { leave: c => c.launch(4, 7, 2, 0.5) },
    'a throw': { leave: c => c.fling(1, 0.3) },
    'a harpoon line': {
      leave: c => {
        c.grounded = false
        c.vel.set(3, 9, 0)
      },
      carry: c => c.pos.addScaledVector(c.vel, 1 / 60),
    },
    'a seat': seat(0),
    'a higher seat': seat(0.4),
    'a seat high up': seat(0.8),
    'the water': flag('swimming'),
    'a glider': flag('gliding'),
    'a flight': flag('flying'),
    'a worm to ride': mount('perch', true),
    'the back of a worm': mount('perch', false),
    'an eagle': mount('roost', true),
    'being put somewhere else': {
      leave: (c, { terrain }) => c.teleport(new V(-10, terrain.heightAt(-10, 0) + 0.02, 0)),
    },
    'an emote': {
      leave: (c, sim) => sim.emotes.start(0, 'cheer', c.yaw, sim.time),
    },
    'a pose of its cast': { leave: (_, __, f) => void (f.over = hold) },
  },
  LANDS = {
    'level ground': ['island', -10, 0],
    'rolling grass': ['island', 23.5, 21],
    'a bank': ['island', -148, 10.85],
    'a dune': ['desert', 200, 40],
  } as const,
  sims = { island: new Sim(RAPIER, new Terrain('island', [])), desert: new Sim(RAPIER, new Terrain('desert', [])) },
  seats = new Map(
    Object.values(sims).map(sim => {
      sim.terrain.ensure(4, 4, 20)
      return [sim, buildBuggy(sim, 4, 4).seat]
    }),
  )

/** How high the hips are over the feet in every frame from the moment that somebody leaves the ground, and whether that ground was rough. */
function leaves({ leave, carry, edge = 0, up = 0 }: Way, land: keyof typeof LANDS, start: 'standing' | 'running') {
  const [world, x, z] = LANDS[land],
    sim = sims[world],
    { character: c, input, physics } = sim,
    { f } = walker(),
    from = new V(),
    high: number[] = [],
    run = start === 'running',
    { castRay } = physics,
    { bodyPose } = sim,
    frame = (still = false) => {
      for (let n = 0; n < 2 && !still; n++) sim.step()
      f.update(c, sim, 1 / 60, 0, false, 0, 'play', 0)
      f.root.updateMatrixWorld(true)
    }
  Object.assign(input, { x: 0, z: 0, run: false, jump: false })
  sim.terrain.ensure(x, z, 40)
  c.pace = 1
  c.teleport(new V(x, sim.terrain.heightAt(x, z) + 0.05, z))
  c.yaw = Math.PI / 2
  for (let i = 0; i < (run ? 50 : 80); i++) {
    Object.assign(input, { x: i > 5 && i < 50 ? -1 : 0, run })
    frame()
  }
  const { blend } = f['walk']['hills']
  from.copy(c.pos)
  try {
    if (up !== undefined)
      sim.bodyPose = (_, pos, quat) => {
        pos.set(from.x - 1, from.y + up - SAT.y, from.z + 1).sub(seats.get(sim)!.links[0].pos)
        quat.identity()
      }
    if (edge)
      physics.castRay = (ray, far, ...more) => {
        const hit = castRay.call(physics, ray, 99, ...more)
        if (hit) hit.timeOfImpact += edge
        return hit && hit.timeOfImpact <= far ? hit : null
      }
    leave(c, sim, f)
    for (let i = 0; i < FRAMES; i++) {
      if (carry) c.prev.copy(c.pos)
      carry?.(c)
      frame(!!carry)
      high.push(f.root.worldToLocal(f.bone.hips.getWorldPosition(new V())).y)
    }
  } finally {
    Object.assign(physics, { castRay })
    Object.assign(sim, { bodyPose })
    sim.emotes.playing.clear()
    if (c.seat) c.stand()
    Object.assign(c, { swimming: false, gliding: false, flying: false, perch: null, roost: null })
  }
  return { high, blend }
}
/** How much lower than from level ground the hips are at most, and the most that they go up or down from one frame to the next. */
function told(way: Way, land: keyof typeof LANDS, start: 'standing' | 'running') {
  const { high, blend } = leaves(way, land, start),
    level = leaves(way, 'level ground', start).high
  return {
    blend,
    first: level[0] - high[0],
    low: Math.max(...high.map((y, i) => level[i] - y)),
    hop: Math.max(...high.slice(1).map((y, i) => Math.abs(y - high[i]))),
  }
}

test('a jump from rough land has its hips up from the first frame, and never snaps', () => {
  for (const start of ['standing', 'running'] as const) {
    const { blend, low, hop } = told(WAYS['a jump'], 'a bank', start)
    assert.ok(blend > 0.5, `the bank is not rough land, ${start}`)
    assert.ok(low < 0.04, `the hips are ${low} m too low in the air, ${start}`)
    assert.ok(hop < 0.03, `the hips snap by ${hop} m in a frame, ${start}`)
  }
})

test('somebody who sits down from rough land is at the height of the seat from the first frame', () => {
  for (const name of ['a seat', 'a higher seat', 'a seat high up'])
    for (const start of ['standing', 'running'] as const) {
      const { blend, low } = told(WAYS[name], 'a bank', start)
      assert.ok(blend > 0.5, `the bank is not rough land, ${start}`)
      assert.ok(low < 0.04, `${low} m too low in ${name}, ${start}`)
    }
})

for (const land of ['rolling grass', 'a bank', 'a dune'] as const)
  test(`whatever ends a walk on ${land}, nothing of its stance is left in the first frame or after it`, () => {
    let rough = 0
    for (const start of ['standing', 'running'] as const)
      for (const [name, way] of Object.entries(WAYS)) {
        const { blend, first, low } = told(way, land, start)
        rough += +(blend > 0.5)
        assert.ok(first < 0.04, `the first frame of ${name} is ${first} m too low, ${start}`)
        // Whoever is put elsewhere walks on there, and so does somebody whose emote ends at once because they run.
        if (name !== 'being put somewhere else' && !(name === 'an emote' && start === 'running'))
          assert.ok(low < 0.04, `${low} m too low in ${name}, ${start}`)
      }
    assert.ok(rough > Object.keys(WAYS).length / 2, 'hardly any of this was rough land')
  })
