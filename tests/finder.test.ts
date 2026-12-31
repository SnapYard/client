import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATEGORIES, def, PARTS, SETS } from '../src/core/catalog.ts'
import type { Kit } from '../src/core/kit.ts'
import type { UiEvents } from '../src/ui/ui.ts'
import { click, find, fresh, press, type } from './page.ts'

// The pieces window by keyboard: its arrows, and what a typed name is looked for among. The page here has two pieces to a row.
const { Finder } = await import('../src/ui/finder.ts')

const car = { id: 'k1', name: 'Red Car', at: 1, parts: [], edges: [] } as unknown as Kit,
  special = new Set(SETS.flat().map(d => d.name)),
  on = (shelf: string) => PARTS.filter(d => !d.game && d.category === shelf).map(d => d.name)

/** The window, open on all the pieces with nothing typed. */
function pieces() {
  const did = { picked: '' },
    f = new Finder(
      {
        closePanel() {},
        pick: (d: { id: string }) => (did.picked = d.id),
        comes: (_: unknown, color: number) => color,
        color: (i: number) => f.setColor(i),
      } as unknown as UiEvents,
      () => null,
      () => {},
    )
  f.kits = [car]
  fresh(f.panel)
  f.open()
  const input = find(f.panel, 'input') as HTMLInputElement,
    tabs = f.panel.querySelector('.tabs')!
  return {
    f,
    did,
    input,
    /** What the window shows, in order. */
    names: () => [...f.panel.querySelectorAll('.part')].map(t => t.querySelector('span')!.textContent),
    /** The one with the gold border, which is the one Enter gives. */
    chosen: () => f.panel.querySelector('.part.on')?.querySelector('span')!.textContent,
    shelf: (name: string) => click(tabs.children[['All', 'My builds', ...CATEGORIES].indexOf(name)]),
    /** The shelves that are lit. */
    lit: () => [...tabs.querySelectorAll('[aria-pressed="true"]')].map(b => b.textContent).join(),
  }
}

test('left and right go through what a typed name found, as they do with nothing typed', () => {
  const { f, did, input, names, chosen } = pieces()
  type(input, 'rudder')
  const found = names()
  assert.ok(found.length >= 5, found.join())
  assert.equal(chosen(), found[0])
  for (const [key, at] of [
    ['ArrowRight', 1],
    ['ArrowRight', 2],
    ['ArrowLeft', 1],
    ['ArrowDown', 3],
    ['ArrowRight', 4],
    ['ArrowUp', 2],
    ['ArrowLeft', 1],
    ['ArrowLeft', 0],
    ['ArrowLeft', 0],
  ] as const) {
    press(key)
    assert.equal(chosen(), found[at], key)
  }
  // Every one of them can be reached, and Enter gives the one that is reached.
  for (let i = 1; i < found.length; i++) press('ArrowRight')
  assert.equal(chosen(), found.at(-1))
  press('ArrowRight')
  assert.equal(chosen(), found.at(-1), 'it stops at the last')
  assert.equal(input.value, 'rudder', 'and the name is as it was typed')
  press('ArrowLeft')
  press('Enter')
  assert.equal(def(did.picked).name, found.at(-2))

  // The caret stays at the end of the name: the box never gets these keys.
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    let kept = false
    f.panel.onkeydown!({ key, target: input, stopPropagation() {}, preventDefault: () => (kept = true) } as never)
    assert.ok(kept, key)
  }
  // Any other key is the box's own, so Backspace takes a letter off.
  f.panel.onkeydown!({
    key: 'Backspace',
    target: input,
    stopPropagation() {},
    preventDefault: () => assert.fail('Backspace must reach the box'),
  } as never)

  // With nothing typed, as before.
  type(input, '')
  const all = names()
  press('ArrowRight')
  press('ArrowRight')
  press('ArrowLeft')
  assert.equal(chosen(), all[1])
})

test('a name typed on a shelf is looked for among all the pieces, and the shelf is back when it is gone', () => {
  const { f, input, names, shelf, lit } = pieces()
  shelf('Flying')
  const flying = names()
  assert.equal(lit(), 'Flying')
  assert.deepEqual([...flying].sort(), on('Flying').sort())
  for (const [typed, first] of [
    ['plate 4x12', 'Plate 4×12'],
    ['jack', def('jack').name],
    ['seat', def('seat').name],
  ]) {
    type(input, typed)
    assert.equal(names()[0], first, typed)
    assert.equal(lit(), 'All', typed)
  }
  type(input, '')
  assert.equal(lit(), 'Flying')
  assert.deepEqual(names(), flying)
  // The cross in the box does the same.
  type(input, 'jack')
  click(f.panel.querySelector('.clear-search')!)
  assert.deepEqual([input.value, lit(), names()], ['', 'Flying', flying])
  // A color alone asks nothing of the pieces: the shelf stays, until a word comes with it.
  type(input, 'blue')
  assert.deepEqual([lit(), names()], ['Flying', flying])
  type(input, 'blue jack')
  assert.deepEqual([lit(), names()[0]], ['All', def('jack').name])
  // Shut with a name typed, it opens on the shelf again.
  f.close()
  f.open()
  assert.deepEqual([input.value, lit(), names()], ['', 'Flying', flying])
})

test('choosing a shelf of pieces while a name is typed shows that shelf', () => {
  const { input, names, shelf, lit } = pieces()
  shelf('Flying')
  type(input, 'seat')
  shelf('Wheels')
  assert.deepEqual([input.value, lit()], ['', 'Wheels'])
  assert.deepEqual([...names()].sort(), on('Wheels').sort())
  // All has room for the name, and is then the shelf that stays.
  type(input, 'seat')
  shelf('All')
  assert.deepEqual([input.value, lit(), names()[0]], ['seat', 'All', def('seat').name])
  type(input, '')
  assert.equal(lit(), 'All')
  // A color is not a name.
  shelf('Flying')
  type(input, 'blue')
  shelf('Bricks')
  assert.deepEqual([input.value, lit()], ['blue', 'Bricks'])
})

test('saved builds have a search of their own, and a name typed on any other shelf finds them too', () => {
  const { input, names, shelf, lit } = pieces()
  shelf('My builds')
  assert.deepEqual([lit(), names()], ['My builds', ['Red Car']])
  type(input, 'jack')
  assert.deepEqual([lit(), names()], ['My builds', []])
  type(input, 'car')
  assert.deepEqual([lit(), names()], ['My builds', ['Red Car']])
  // Chosen with a name typed, it looks for that name among the builds.
  shelf('Flying')
  type(input, 'car')
  assert.deepEqual([lit(), names()[0]], ['All', 'Red Car'])
  assert.ok(names().length > 1)
  shelf('My builds')
  assert.deepEqual([input.value, lit(), names()], ['car', 'My builds', ['Red Car']])
})

test('a shelf begins with the pieces for building anything, and those of one ship or aircraft come after', () => {
  const { names, shelf } = pieces()
  for (const name of ['Flying', 'Boats', 'Plates', 'All']) {
    shelf(name)
    const shown = names(),
      first = shown.findIndex(n => special.has(n))
    assert.ok(first > 0, name)
    assert.deepEqual(
      shown.slice(first).filter(n => !special.has(n)),
      [],
      name,
    )
  }
  // What lifts and pushes any build is in the first rows of Flying, not under the parts of the Windhover.
  shelf('Flying')
  assert.deepEqual(
    names().slice(0, 15),
    [
      'wing-left',
      'wing-right',
      'wing-dragonfly',
      'tail-fin',
      'skid',
      'skiff-outrigger',
      'thruster',
      'thruster-small',
      'propeller',
      'balloon-small',
      'balloon',
      'antigravity-small',
      'antigravity',
      'hover-pad-small',
      'hover-pad',
    ].map(id => def(id).name),
  )
})
