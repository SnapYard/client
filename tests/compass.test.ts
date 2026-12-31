// What the compass at the top left says over the sea, to a flier and to a boat, between the real piers: src/game/voyage/passage.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Pier } from '../src/core/terrain/offshore.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Machine } from '../src/core/vehicle.ts'
import type { Game } from '../src/game/game.ts'
import type { Havens } from '../src/game/havens.ts'
import type { Sailing } from '../src/ui/sailing.ts'

// The page that src/ui/device.ts asks about fingers.
const page = {
  matchMedia: () => ({ matches: false }),
  addEventListener: () => {},
  window: {},
  document: { addEventListener: () => {}, body: { classList: { toggle: () => {} } } },
}
for (const [name, value] of Object.entries(page)) Object.defineProperty(globalThis, name, { value, configurable: true })
const { Passage } = await import('../src/game/voyage/passage.ts')

type Point = { x: number; z: number }
const terrain = new Terrain(),
  named = (id: string) => terrain.piers.find(p => p.land?.spec.id === id)!,
  home = terrain.piers.find(p => !p.land)!,
  volcano = named('volcano-island'),
  kestrel = named('kestrel-rock'),
  HOME = terrain.island.name,
  VOLCANO = volcano.land!.spec.name,
  KESTREL = kestrel.land!.spec.name
const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** So many meters from one point toward another, and past it. */
const along = (a: Point, b: Point, meters: number) => ({
  x: a.x + ((b.x - a.x) * meters) / range(a, b),
  z: a.z + ((b.z - a.z) * meters) / range(a, b),
})
/** The yaw of somebody who looks from one point to another. */
const facing = (a: Point, b: Point) => Math.atan2(a.x - b.x, a.z - b.z)

type By = 'machine' | 'eagle' | 'boat'
/** Somebody on the way: `move` puts them somewhere, at a speed over the ground, and gives the name that the compass shows. */
function traveler(by: By) {
  const pos = { x: 0, y: by === 'boat' ? 0.5 : 94, z: 0 },
    vel = { x: 0, y: 0, z: 0 },
    said: string[] = []
  const character = { pos, roost: by === 'eagle' ? { riding: true, eagle: { vel } } : null },
    game = { sim: { terrain, character }, yaw: 0 },
    machine = {
      marine: by === 'boat' ? [{}] : [],
      aloft: by !== 'boat',
      speed: 0,
      frameLink: { group: { body: { linvel: () => vel } } },
    }
  let shown: string | null = null
  const compass = { set: (name: string) => (shown = name) } as unknown as Sailing,
    havens = { guide: () => false } as unknown as Havens,
    passage = new Passage(game as unknown as Game)
  const move = (at: Point, over: Point, look = Math.atan2(-over.x, -over.z)) => {
    Object.assign(pos, { x: at.x, z: at.z })
    Object.assign(vel, { x: over.x, z: over.z })
    game.yaw = look
    machine.speed = Math.hypot(over.x, over.z)
    const land = terrain.offshore.find(o => range(at, o) < 110 || (o.pier && range(at, o.pier) < 13))
    shown = null
    passage.pass(pos, land)
    passage.guide(compass, havens, land, by === 'eagle' ? null : (machine as unknown as Machine))
    if (shown !== null && said.at(-1) !== shown) said.push(shown)
    return shown as string | null
  }
  /** Straight from one point to another at the 14 km/h that a slow machine makes, swaying a little. */
  const fly = (from: Point, to: Point, speed = 3.9, sway = 0.12) => {
    const all = range(from, to),
      course = Math.atan2(to.z - from.z, to.x - from.x)
    for (let d = 0; d < all; d += 2) {
      const a = course + sway * Math.sin(d / 5)
      move(along(from, to, d), { x: speed * Math.cos(a), z: speed * Math.sin(a) })
    }
  }
  return { move, fly, said, passage }
}
const middle = { x: 0, z: 0 }
const FLIERS = ['machine', 'eagle'] as const

for (const by of FLIERS) {
  test(`${by}: whoever leaves home for a place is told of that place all the way`, () => {
    for (const [pier, name] of [
      [kestrel, KESTREL],
      [volcano, VOLCANO],
    ] as const)
      for (const start of [home, middle]) {
        const t = traveler(by)
        t.fly(start, pier.land!)
        assert.deepEqual(
          t.said.filter(n => n !== pier.name),
          [name],
          `from ${start.x}, ${start.z}`,
        )
      }
  })

  test(`${by}: a change of course in mid-flight changes the name once`, () => {
    for (const [first, then, names] of [
      [volcano, kestrel, [VOLCANO, KESTREL]],
      [kestrel, volcano, [KESTREL, VOLCANO]],
      [kestrel, home, [KESTREL, HOME]],
    ] as [Pier, Pier, string[]][]) {
      const t = traveler(by),
        turn = along(home, first, 220)
      t.fly(home, turn)
      t.fly(turn, along(turn, then, range(turn, then) - 150))
      assert.deepEqual(t.said, names)
    }
  })

  test(`${by}: from one place each way on is named, home or the other place`, () => {
    for (const [from, to] of [
      [kestrel, home],
      [kestrel, volcano],
      [volcano, home],
      [volcano, kestrel],
    ]) {
      const t = traveler(by)
      t.fly(from.land!, to.land ?? middle)
      const name = to.land?.spec.name ?? HOME
      assert.equal(t.said.filter(n => n !== to.name).at(-1), name)
      assert(t.said.length <= 3, t.said.join(', '))
    }
  })
}

test('the name holds still when two places lie equally near the line ahead', () => {
  for (const [first, name] of [
    [volcano, VOLCANO],
    [kestrel, KESTREL],
  ] as const) {
    const t = traveler('machine'),
      at = { x: 230, z: 0 },
      a = Math.atan2(volcano.z - at.z, volcano.x - at.x),
      b = Math.atan2(kestrel.z - at.z, kestrel.x - at.x),
      between = (a + b) / 2
    t.fly(home, along(home, first, 100))
    for (let i = 0; i < 200; i++) {
      const c = between + 0.07 * Math.sin(i)
      t.move(at, { x: 8 * Math.cos(c), z: 8 * Math.sin(c) })
    }
    assert.deepEqual(t.said, [name])
  }
})

test('whoever circles or hovers beside a place is sent nowhere else, and looking about changes nothing', () => {
  for (const pier of [kestrel, volcano])
    for (const radius of [112, 130, 170])
      for (const way of [1, -1]) {
        const land = pier.land!,
          t = traveler('machine'),
          start = { x: land.x - radius, z: land.z }
        // They have been over the place first, where the compass is hidden.
        assert.equal(t.move(land, { x: 0, z: 0 }), null)
        for (let a = 0; a < 13; a += 0.02) {
          const at = { x: land.x + radius * Math.cos(a * way), z: land.z + radius * Math.sin(a * way) },
            over = { x: -8 * way * Math.sin(a * way), z: 8 * way * Math.cos(a * way) }
          t.move(at, over, a * 3)
        }
        for (let yaw = 0; yaw < 7; yaw += 0.1) t.move(start, { x: 0.4, z: -0.3 }, yaw)
        for (const said of t.said) assert([land.spec.name, pier.name].includes(said), `${said} at ${radius} m`)
      }
})

test('a boat is bound where its skipper looks, and for the nearest place until then, as ever', () => {
  const out = along(home, volcano, 60),
    still = { x: 0, z: 0 },
    toVolcano = { x: volcano.x - out.x, z: volcano.z - out.z },
    unit = (p: Point, v: number) => ({ x: (p.x * v) / Math.hypot(p.x, p.z), z: (p.z * v) / Math.hypot(p.x, p.z) })
  const b = traveler('boat')
  b.passage.setOff(home)
  assert.equal(b.move(out, still, facing(out, kestrel)), VOLCANO, 'not under way')
  assert.equal(b.move(out, unit(toVolcano, 3.9), facing(out, kestrel)), VOLCANO, 'too slow')
  assert.equal(b.move(out, unit(toVolcano, 9), facing(out, kestrel)), KESTREL, 'by the look, not by the course')
  assert.equal(b.move(out, unit(toVolcano, 9), facing(out, volcano)), VOLCANO)
  assert.equal(b.move(out, unit(toVolcano, 9), facing(out, home)), VOLCANO, 'never the shore it comes from')
  // Beside a place it says the way home, as it was told when it set off there.
  const back = traveler('boat')
  back.passage.setOff(kestrel)
  assert.equal(back.move(along(kestrel, home, 70), still), HOME)
})
