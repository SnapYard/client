// Where indoors is, and how loud everything is there. Not the sound itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answer } from '../src/audio/echo.ts'
import {
  ambience,
  Arrivals,
  AWAY,
  clear,
  aside,
  crackle,
  DOORWAY,
  follows,
  HALL_PACE,
  GONE,
  off,
  OUTDOORS,
  REST,
  Seldom,
  VAULT_PACE,
  shelter,
} from '../src/audio/room-levels.ts'
import { roomSound } from '../src/audio/rooms.ts'
import { HALL, VAULT } from '../src/audio/temple-cuts.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { wallOf, type WallSpec } from '../src/core/puzzles.ts'
import { Terrain } from '../src/core/terrain.ts'
import { DEEP, entranceOf, metersIn, roomAt } from '../src/core/terrain/rooms.ts'

const terrain = new Terrain('desert'),
  temple = terrain.offshore.find(o => o.spec.id === 'sunstone-temple')!,
  { rooms } = terrain,
  [hall, vault] = rooms,
  FLOOR = 16.24,
  /** A place in the temple's own meters. */
  at = (x: number, z: number, y = FLOOR) => ({ x: temple.x + x, y, z: temple.z + z }),
  /** So many meters in through the front door, or out in front of it. */
  walk = (meters: number) => at(4.2, meters - 1.6),
  shut = () => 0,
  open = () => 1,
  steps = (from: number, to: number, by = 0.25) =>
    Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by)
const near = (a: number, b: number, by: number, what?: string) =>
  assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, ${b}`)

test('the hall and the vault are where the temple has them', () => {
  const { spec } = temple,
    where = (p: { x: number; y: number; z: number }) => roomAt(rooms, p)?.room.key.split('/')[1] ?? null
  for (const [x, z] of spec.people![0].walk) assert.equal(where(at(x, z)), 'hall', 'Sahra')
  const first = spec.puzzles![0] as WallSpec,
    wall = wallOf(first),
    [w, h] = first.size
  for (const [i, j] of [
    [0, 0],
    [w, 0],
    [w / 2, h / 2],
  ]) {
    const s = wall.spot(i, j, 0.1)
    assert.equal(where(at(s.x, s.z, s.y)), 'hall', 'the mosaic')
  }
  const tablet = spec.finds![0].at
  assert.equal(where(at(tablet[0], tablet[2], tablet[1])), 'vault')
  assert.equal(where(at(...(spec.landing!.at as [number, number]))), null, 'the landing')
  for (const s of spec.sites!)
    if (['obelisk', 'guardian'].includes(s.kind)) assert.equal(where(at(s.x, s.z)), null, s.kind)
  for (const z of [-2, -5, -8]) assert.equal(where(at(4.2, z)), null, 'the porch')
  for (const y of [25.2, 27.2]) assert.equal(where(at(12, 10, y)), null, 'on the roof')
  // The door stands between them, and nobody is outdoors on the way through.
  const door = spec.doors![0].at
  for (const z of steps(-1.5, 34)) assert.ok(where(at(door[0], z)), `${z}`)
  assert.equal(where(at(door[0], door[2] - 0.1)), 'hall')
  assert.equal(where(at(door[0], door[2] + 0.1)), 'vault')
  assert.deepEqual([hall.inner, vault.inner, vault.door], [false, true, 'sunstone-temple/vault'])
})

test('it grows from nothing at the threshold to everything a few meters in, without a jump', () => {
  assert.equal(roomAt(rooms, walk(-0.01)), null)
  near(roomAt(rooms, walk(0.01))!.depth, 0, 0.001, 'at the threshold')
  assert.equal(roomAt(rooms, walk(DEEP))!.depth, 1)
  near(metersIn(hall, walk(3))!, 3, 1e-6, 'meters')
  const way = steps(-30, 24, 0.1).map(m => walk(m)),
    smoothly = (what: string, f: (p: (typeof way)[0]) => number, most: number) =>
      way.slice(1).forEach((p, i) => near(f(p), f(way[i]), most, `${what} at ${i}`))
  smoothly('the hall', p => ambience(rooms, hall, p, open), 0.03)
  smoothly('the coming in', p => follows(ambience(rooms, hall, p, open)), 0.03)
  smoothly('the wind', p => shelter(rooms, p).wind, 0.04)
  smoothly('the music', p => shelter(rooms, p).music, 0.04)
})

test('the hall is faint from outside, and the vault silent until its door opens', () => {
  const hear = (m: number, r = hall, door = open) => ambience(rooms, r, walk(m), door)
  assert.equal(hear(-30), 0)
  assert.ok(hear(-15) > 0 && hear(-15) < hear(-5) && hear(-5) < DOORWAY)
  near(hear(0), DOORWAY, 0.01, 'in the doorway')
  assert.equal(hear(8), 1)
  assert.ok(clear(0) < 600 && clear(1) > 15000)
  assert.ok(off(hall, at(4.2, 14, 28)) > 30, 'not from the roof')
  const before = at(-2.1, 21),
    inside = at(-2.1, 30)
  assert.equal(ambience(rooms, vault, before, shut), 0)
  assert.ok(ambience(rooms, vault, before, open) > 0.1)
  assert.equal(ambience(rooms, vault, inside, open), 1)
  assert.equal(ambience(rooms, hall, inside, open), 1, 'the hall goes on underneath')
})

test('nothing changes outside, and deep inside the wind and the music are gone', () => {
  for (const m of [-0.01, -3, -40]) assert.equal(shelter(rooms, walk(m)), OUTDOORS)
  const door = shelter(rooms, walk(3.5)),
    deep = shelter(rooms, walk(18))
  assert.ok(door.wind > 0.1 && door.wind < 0.6 && door.muffle < 1500, 'a muffled breath')
  assert.deepEqual([deep.wind, deep.music], [0, 0])
  assert.equal(shelter(rooms, at(-2.1, 30)).wind, 0)
})

test('a fire is louder from close by, and one in the vault is not heard through its door', () => {
  const fires = terrain.coast.filter(s => s.key === 'brazier'),
    inside = fires.filter(f => metersIn(vault, { ...f, y: FLOOR }) !== null),
    all = (some: typeof fires, p: ReturnType<typeof at>, door: typeof open | typeof shut) =>
      some.reduce((sum, f) => sum + crackle(rooms, f, p, door), 0),
    hear = (z: number, door = open) => all(inside, at(-2.1, z), door)
  assert.equal(inside.length, 2)
  assert.ok(hear(29.5) > hear(25) && hear(25) > hear(15) && hear(15) > 0)
  assert.equal(hear(22, shut), 0)
  assert.ok(all(inside, at(1.4, 28.6), shut) > 0.6, 'beside it')
  assert.equal(all(fires, at(4.2, 200), open), 0)
  // Looking north, east is on the right. Turned round, it is on the left.
  const east = at(10, 0)
  assert.ok(aside(east, at(0, 0), 0) > 0.6 && aside(east, at(0, 0), Math.PI) < -0.6)
  near(aside(east, at(0, 0), -Math.PI / 2), 0, 1e-6, 'ahead')
  assert.ok(Math.abs(aside(at(0.1, 0), at(0, 0), 0)) < 0.05, 'at your feet')
})

test('single things are heard unevenly, never in a rhythm, and all come before any comes again', () => {
  for (const [pace, many] of [
    [HALL_PACE, 8],
    [VAULT_PACE, 4],
  ] as const) {
    let seed = 11
    const seldom = new Seldom(pace, () => (seed = (seed * 48271) % 2147483647) / 2147483647),
      heard: { n: number; t: number }[] = [],
      { first, gaps, rest, back } = pace
    let t = 1000
    const go = (seconds: number, busy = false) => {
      for (const end = t + seconds; t < end; t += 0.1) {
        const n = seldom.next(many, t, busy)
        if (n !== null) heard.push({ n, t })
      }
    }
    go(100 * gaps[0])
    assert.ok(heard[0].t - 1000 >= first[0] && heard[0].t - 1000 <= first[0] + first[1] + 1)
    const apart = heard.slice(1).map((h, i) => h.t - heard[i].t)
    assert.ok(Math.min(...apart) >= gaps[0] && Math.max(...apart) <= gaps[0] + gaps[1] + 1)
    assert.ok(Math.max(...apart) - Math.min(...apart) > gaps[1] / 2, 'uneven')
    heard.slice(1).forEach((h, i) => assert.notEqual(h.n, heard[i].n))
    assert.equal(new Set(heard.slice(0, many).map(h => h.n)).size, many)
    // Never while something else is heard, nor just after it or after having been away.
    const before = heard.length
    go(600, true)
    assert.equal(heard.length, before)
    const free = t
    go(300)
    assert.ok(heard[before].t >= free + rest - 0.2)
    t += 5000
    const again = t,
      then = heard.length
    go(300)
    assert.ok(heard[then].t >= again + back)
  }
  assert.ok(HALL_PACE.gaps[0] >= 60, 'a minute and more in the hall')
})

test('coming in is grand once a visit, not at every step across the doorway', () => {
  const a = new Arrivals()
  let now = 0
  const go = (...way: number[]) => {
      const heard: string[] = []
      for (const m of way) heard.push(a.entered(rooms, walk(m), (now += 0.05))?.key.split('/')[1] ?? '')
      return heard.filter(Boolean)
    },
    wait = (m: number, s: number) => {
      for (let t = 0; t < s; t += 0.5) a.entered(rooms, walk(m), (now += 0.5))
    }
  assert.deepEqual(go(-3, -1, 1, 3, 6), ['hall'])
  assert.deepEqual(go(3, 1, -1, 1, -1, 1), [], 'back and forth')
  wait(-AWAY + 5, REST * 3)
  assert.deepEqual(go(...steps(-35, 5, 1)), [], 'the porch is not away')
  wait(-AWAY - 5, REST - 10)
  assert.deepEqual(go(...steps(-45, 5, 1)), [], 'nor is a short walk')
  wait(-AWAY - 5, REST + 1)
  assert.deepEqual(go(...steps(-45, 5, 1)), ['hall'], 'after a while it is new again')
  go(...steps(5, -5, 1))
  a.entered(rooms, walk(-GONE - 5), (now += 0.05))
  assert.deepEqual(go(1), [], 'put there from far away')
  assert.deepEqual(go(-1, 1), ['hall'], 'left altogether')
})

test('loading, waking up and coming back from a pause indoors are not coming in', () => {
  const a = new Arrivals()
  assert.equal(a.entered(rooms, walk(4), 1), null)
  assert.equal(a.entered(rooms, walk(4), 1.1), null)
  assert.equal(a.entered(rooms, walk(-1), 1.2), null)
  a.pause()
  assert.equal(a.entered(rooms, walk(1), 1.3), null)
  a.entered(rooms, walk(-1), 1.4)
  const met = a.entered(rooms, walk(1), 1.5)
  assert.equal(met, hall)
  // With no recording ready it is not used up.
  a.missed(met!)
  a.entered(rooms, walk(-1), 1.6)
  assert.equal(a.entered(rooms, walk(1), 1.7), hall)
})

test('the vault has a moment of its own, and coming out of it is not coming in', () => {
  const a = new Arrivals()
  let now = 0
  const step = (z: number) => a.entered(rooms, at(-2.1, z), (now += 0.05))
  step(20)
  assert.equal(step(22), null)
  assert.equal(step(24), vault)
  assert.equal(step(22), null, 'out into the hall')
  assert.equal(step(24), null, 'and in again')
})

test('a name that is not known has no recordings, and the cuts lie one after another', () => {
  for (const nobody of ['cave', 'constructor']) assert.equal(roomSound(nobody), undefined)
  for (const cuts of [HALL, VAULT]) {
    let end = 0
    for (const [start, length] of Object.values(cuts)) {
      assert.ok(start >= end + 0.1 && length > 2)
      end = start + length
    }
  }
  assert.ok(HALL.swell[1] >= 8 && HALL.swell[1] <= 13)
  assert.ok(VAULT.jewel[1] < HALL.swell[1])
  // The hall has air and fires, and no bed of notes: one that is held for as long as you are there is a hum.
  assert.ok(!('pad' in HALL))
  assert.ok(!('glass' in VAULT), 'nor has the vault')
})

test('the echo is long, dark, even, and no louder than what is sent to it', () => {
  const rate = 44100,
    [left, right] = answer(rate)
  const power = (a: Float32Array, from: number, to: number) => {
    let sum = 0
    for (let i = Math.round(from * rate); i < to * rate; i++) sum += a[i] ** 2
    return sum
  }
  for (const side of [left, right]) {
    near(power(side, 0, side.length / rate), 5300 / rate, 0.001, 'energy')
    let before = Infinity
    for (let t = 0.1; t < 3.9; t += 0.4) {
      const now = power(side, t, t + 0.4)
      assert.ok(now < before, `dying away at ${t}`)
      before = now
    }
    near(10 * Math.log10(power(side, 0.5, 0.7) / power(side, 2.5, 2.7)), 30, 5, 'dB lost in two seconds')
    assert.ok(Math.abs(side.at(-1)!) < 1e-6)
    // The step from one sample to the next says how bright it is.
    let rough = 0
    for (let i = rate; i < 2 * rate; i++) rough += (side[i] - side[i - 1]) ** 2
    assert.ok(rough / power(side, 1, 2) < 0.1, 'dark')
  }
  let same = 0
  for (let i = 0; i < left.length; i++) same += left[i] * right[i]
  assert.ok(Math.abs(same) < 0.1, 'each ear has its own')
})

test('the checker says what is wrong with a room', () => {
  const wrong = (f: (rooms: NonNullable<Destination['rooms']>) => void) => {
    const d = structuredClone(temple.spec)
    f(d.rooms!)
    return checkDestination(d).join('\n')
  }
  assert.equal(
    wrong(() => {}),
    '',
  )
  assert.match(
    wrong(r => (r[1].behind = 'gate')),
    /the room vault is behind gate, and there is no door called that/,
  )
  assert.match(
    wrong(r => (r[1].at[2] -= 1)),
    /the rooms hall and vault run into each other/,
  )
  assert.match(
    wrong(r => (r[1].id = 'hall')),
    /two rooms are called hall/,
  )
  assert.match(
    wrong(r => ((r[0] as { entrance: string }).entrance = 'up')),
    /rooms\[0\]\.entrance should be one of: north/,
  )
  assert.match(
    wrong(r => (r[0].size[1] = 0)),
    /rooms\[0\]\.size\[1\]/,
  )
})

test('an entrance is in the middle of its side', () => {
  const e = entranceOf(hall)
  near(e.x, temple.x + 4.2, 1e-6, 'x')
  near(e.z, temple.z - 1.6, 1e-6, 'z')
})
