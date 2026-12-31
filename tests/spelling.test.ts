// Old names that stay: what saves are written with, and what a data file may still say.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DYES } from '../src/core/look.ts'
import { fromStored, toStored } from '../src/game/stored.ts'
import { american, british } from '../src/places/spelling.ts'
import { inOrder } from '../src/places/order.ts'

const launch = (name: string) => readFileSync(new URL(`fixtures/saves/launch/${name}.json`, import.meta.url), 'utf8')

test('what the launch build stored goes through this version and comes out the same, letter for letter', () => {
  for (const name of ['snapyard-3', 'snapyard-builds', 'snapyard-times']) {
    const text = launch(name),
      here = fromStored(text)
    assert.ok(!/"colour":|"(light|dark)-grey"/.test(here), `${name}: read with our names`)
    assert.equal(toStored(JSON.stringify(JSON.parse(here))), text, `${name}: written with the old ones`)
  }
  assert.ok(/"colour":/.test(launch('snapyard-3')) && /"dark-grey"|"light-grey"/.test(launch('snapyard-3')))
})

test('whoever calls a build "color": gets it back as it was', () => {
  for (const name of [
    '"colour":',
    '{"color":1}',
    'colour',
    'light-grey',
    'dark-gray',
    'light-grey stone',
    '\\"color":',
    'a "dark-gray"',
  ]) {
    const kit = [{ name, color: 3, look: ['robot', 'light-gray', 'orange'] }]
    assert.deepEqual(JSON.parse(fromStored(toStored(JSON.stringify(kit)))), kit)
    assert.equal(JSON.parse(fromStored(JSON.stringify(kit)))[0].name, name)
    const old = JSON.parse(toStored(JSON.stringify(kit)))[0]
    assert.deepEqual([old.name, old.colour, old.look[1]], [name, 3, 'light-grey'], 'and an older page reads it')
  }
})

test('a bare text, such as a name, stays as it is', () => {
  for (const name of ['"colour": Bo', '"color": Bo', '"light-grey"', 'light-gray']) {
    assert.equal(fromStored(name), name)
    assert.equal(toStored(name), name)
  }
})

test('only the two gray dyes have a stored name of their own', () => {
  assert.deepEqual(
    DYES.filter(d => /gr[ae]y/.test(d.id)).map(d => d.id),
    ['light-gray', 'dark-gray'],
  )
})

test('a data file with British spelling works, and is told what to write', () => {
  const file = {
    order: 1,
    colours: { sea: '#112233' },
    people: [{ look: { trousers: 'plain black dark-grey' }, text: 'What a colour!' }],
    puzzles: [
      { kind: 'moulds', field: { centre: [1, 2] }, key: { a: 'Dark Grey' }, pieces: [['mould-bed-4x4', 'Teal']] },
    ],
  }
  const ours = {
    order: 1,
    colors: { sea: '#112233' },
    people: [{ look: { trousers: 'plain black dark-gray' }, text: 'What a colour!' }],
    puzzles: [
      { kind: 'molds', field: { center: [1, 2] }, key: { a: 'Dark Gray' }, pieces: [['mould-bed-4x4', 'Teal']] },
    ],
  }
  assert.deepEqual(american(file), ours)
  assert.deepEqual(inOrder({ 'a.json': file }), [ours])
  assert.deepEqual(british(file), [
    'colours: colours is spelled colors here',
    'people[0].look.trousers: plain black dark-grey is spelled plain black dark-gray here',
    'puzzles[0].kind: moulds is spelled molds here',
    'puzzles[0].field.centre: centre is spelled center here',
    'puzzles[0].key.a: Dark Grey is spelled Dark Gray here',
  ])
  assert.deepEqual(british(ours), [])
})
