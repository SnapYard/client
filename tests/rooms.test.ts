import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publicGames } from '../src/game/rooms.ts'
import { VERSION } from '../src/net/messages.ts'

const island = JSON.stringify({ i: 'island', n: 'Anywhere', h: 'Neil', s: 'Building', v: VERSION })
test('the home page counts public players separately from joinable seats', () => {
  const { counts, rooms } = publicGames(
    [
      { code: 'home', text: island, free: 3 },
      { code: 'full', text: island, free: 0 },
      { code: 'next', text: island, free: 1 },
      { code: 'next', text: island, free: 1 },
      { code: 'away', text: island, free: 1, players: 2 },
      { code: 'word', text: JSON.stringify({ i: 'elsewhere', n: 'New place', v: VERSION }), free: 3 },
    ],
    new Map([
      ['island', 4],
      ['desert', 8],
    ]),
    'home',
    code => code === 'next',
  )
  assert.deepEqual(
    rooms.map(w => [w.code, w.friend]),
    [
      ['next', true],
      ['away', false],
      ['word', false],
    ],
  )
  assert.equal(rooms[0].island, 'Green Isle')
  assert.equal(rooms[2].id, null)
  assert.equal(counts.get('island'), 14)
  assert.equal(counts.get('desert'), 8)
  assert.equal(counts.get('four-forts'), 0)
  assert.equal(counts.has('elsewhere'), false)
})
test('malformed listings do not inflate a count', () => {
  const { counts, rooms } = publicGames(
    [
      { code: 'over', text: island, free: 5 },
      { code: 'halo', text: '{', free: 1 },
      { code: 'part', text: 'null', free: 1 },
      { code: 'miss', text: island, free: 1.5 },
      { code: 'x', text: island, free: 2 },
      { code: 'only', text: island, free: 3, players: 800 },
    ],
    new Map(),
    undefined,
    () => false,
  )
  assert.equal(rooms.length, 1)
  assert.equal(counts.get('island'), 1)
})
test('a stranger cannot put words of their own on the list, but for their name', () => {
  const said = (about: object) =>
    publicGames(
      [{ code: 'open', text: JSON.stringify({ h: 'Neil', v: VERSION, ...about }), free: 1 }],
      new Map(),
      undefined,
      () => false,
    ).rooms[0]
  for (const s of [
    'Visit my site',
    'Playing now at my site',
    'Wave 1 of 2 of mine',
    'Round 12345',
    'Playing\n',
    7,
    null,
  ])
    assert.equal(said({ i: 'island', s }).state, 'Open', String(s))
  assert.equal(said({ i: 'island', s: 'Wave 3 of 12' }).state, 'Wave 3 of 12')
  const strange = said({ i: 'elsewhere', n: 'Visit my site', s: 'Playing' })
  assert.deepEqual([strange.island, strange.host, strange.state], ['An island', 'Neil', 'Playing'])
})
test('a game of another version is not on the list, nor one that says none, but its players count', () => {
  const said = (v: unknown) => JSON.stringify({ i: 'island', h: 'Neil', s: 'Building', v }),
    { rooms, counts } = publicGames(
      [
        { code: 'same', text: said(VERSION), free: 3 },
        { code: 'none', text: said(undefined), free: 3 },
        { code: 'older', text: said(VERSION - 1), free: 3 },
        { code: 'newer', text: said(VERSION + 1), free: 3 },
        { code: 'words', text: said(String(VERSION)), free: 3 },
        { code: 'null', text: said(null), free: 3 },
      ],
      new Map(),
      undefined,
      () => false,
    )
  assert.deepEqual(
    rooms.map(w => w.code),
    ['same'],
  )
  assert.equal(counts.get('island'), 6)
})
