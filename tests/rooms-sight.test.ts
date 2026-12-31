// Who can see into a room, which is who a tag over somebody in it is shown to.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Terrain } from '../src/core/terrain.ts'
import { roomsOf, seesInto } from '../src/core/terrain/rooms.ts'
import { lower } from '../src/ui/clear.ts'

const land = new Terrain('island'),
  volcano = land.offshore.find(o => o.spec.id === 'volcano-island')!,
  at = (x: number, y: number, z: number) => ({ x: volcano.x + x, y, z: volcano.z + z }),
  open = () => false,
  shut = () => true,
  odell = at(80, 1.6, -12)

test('somebody in the hall is pointed out to those who could see in, and to nobody through the rock', () => {
  const sees = (x: number, y: number, z: number, doors = open) => seesInto(land.rooms, at(x, y, z), odell, doors)
  assert.ok(sees(70, 1.6, -10), 'in the hall')
  assert.ok(sees(50, 1.6, -6) && !sees(50, 1.6, -6, shut), 'in the dock, while the way there is open')
  assert.ok(sees(105, 2, -4), 'off the arch')
  assert.ok(!sees(83, 2, -30), 'beside the land door')
  assert.ok(!sees(74, 25, -5), 'over the roof')
  assert.ok(!sees(30, 5, -5) && !sees(74, 2, 25) && !sees(89, 2, -30), 'behind it, and to either side')
  assert.ok(seesInto(land.rooms, at(74, 2, 25), at(105, 2, -4), open), 'whoever is outdoors is seen from anywhere')
})

test('from outside, somebody in the dock is seen only through both entrances', () => {
  const sees = (x: number, z: number, doors = open) => seesInto(land.rooms, at(x, 2, z), at(50, 1.6, 0), doors)
  assert.ok(sees(110, 0) && !sees(110, 0, shut), 'straight in')
  assert.ok(!sees(90, -28), 'from aside')
})

test('it holds for a room on any side of any island', () => {
  for (const [entrance, x, z] of [
    ['north', 0, -1],
    ['south', 0, 1],
    ['east', 1, 0],
    ['west', -1, 0],
  ] as const) {
    const rooms = roomsOf([
      {
        x: 500,
        z: -300,
        spec: { id: 'any', rooms: [{ id: 'one', at: [0, 0, 0], size: [10, 5, 10], entrance, sound: 'stone-hall' }] },
      },
    ] as unknown as Parameters<typeof roomsOf>[0])
    const eye = (n: number) => ({ x: 500 + x * n, y: 1, z: -300 + z * n }),
      who = { x: 500, y: 1, z: -300 }
    assert.ok(seesInto(rooms, eye(15), who, open) && !seesInto(rooms, eye(-15), who, open), entrance)
    assert.ok(!seesInto(rooms, { x: 500 + z * 15, y: 1, z: -300 + x * 15 }, who, open), entrance)
  }
})

test('a message goes below whatever it would cover, one after another, and stays where nothing is in its way', () => {
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom }),
    note = box(40, 50, 280, 100)
  assert.equal(lower(note, [], 200), 0)
  assert.equal(lower(note, [box(0, 200, 300, 240), box(290, 50, 320, 90)], 200), 0)
  assert.equal(lower(note, [box(100, 54, 220, 84)], 200), 42)
  assert.equal(lower(note, [box(60, 95, 90, 130), box(100, 54, 220, 84)], 200), 88)
})
