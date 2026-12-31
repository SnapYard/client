import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CLOTHES } from '../src/core/look/files.ts'
import { behind, made, models, record, scripts, stale, written } from '../blender/made.ts'
import { twice } from '../blender/reach.ts'

test('every model was built from the scripts as they are, and is the file that they gave', () => {
  const text = readFileSync(new URL('../blender/made.json', import.meta.url), 'utf8')
  assert.doesNotThrow(
    () => JSON.parse(text) as unknown,
    'a merge left blender/made.json in two halves. Build the models of both sides again, which writes it anew',
  )
  // First, for it says what to run, also for a model that has no line yet.
  assert.deepEqual(stale(record()), [])
  assert.deepEqual(Object.keys(record()), models(), 'blender/made.json has a line for each model')
})

test('a script that is edited without building its models again is named, with them and what to run', () => {
  const was = record(),
    all = scripts(),
    edited = (name: string, from: string | RegExp, to: string) => {
      const text = all[name].replace(from, to)
      assert.notEqual(text, all[name], `${name}.py has ${String(from)}`)
      return stale(was, { ...all, [name]: text })
    }
  assert.deepEqual(edited('parts_landmarks', 'm.torus(2.74', 'm.torus(2.75'), [
    'sky-dish: blender/parts_landmarks.py changed since the last build. Run: node blender/build.mjs parts:sky-dish',
  ])
  // One that every piece shares.
  assert.match(edited('pack', 'reach, 1e-3', 'reach, 1e-4').join('\n'), /build\.mjs parts .*castle/)
  // Words about a script change no model, and neither does the recipe of another piece.
  assert.deepEqual(edited('kit', /^/, '# Tools for all of them.\n\n'), [])
  assert.deepEqual(edited('parts', '    wing=wing,\n', '    wing=wing,\n    zeppelin=zeppelin,\n'), [])
  assert.match(
    edited('parts', '    dish=dish,\n', '    dish=dome,\n').join('\n'),
    /^sky-dish: blender\/parts\.py changed/,
  )
})

test('a change to one kind of clothes asks for its own file alone, and one to what they share for all that use it', () => {
  const was = record(),
    all = scripts(),
    /** What to run after a change to a script. */
    after = (name: string, from: string, to: string) => {
      const text = all[name].replace(from, to)
      assert.notEqual(text, all[name], `${name}.py has ${from}`)
      return stale(was, { ...all, [name]: text }).map(s => s.slice(s.indexOf('build.mjs') + 10))
    }
  for (const kind of CLOTHES)
    for (const script of kind === 'gliders' ? ['gliders', 'glider_canopy'] : [`wardrobe_${kind}`])
      assert.deepEqual(after(script, "@item('", "@item('new-"), [`wardrobe:${kind}`], script)
  assert.deepEqual(after('wardrobe_pumpkin', 'def pumpkin(', 'def pumpkin(size, '), ['wardrobe:hats'])
  assert.deepEqual(after('wardrobe_shared', 'def mount():', 'def mount(more):'), ['wardrobe:crests,held'])
  assert.deepEqual(after('wardrobe_shapes', 'def keep(f):', 'def keep(f, g):'), ['wardrobe'])
  assert.deepEqual(after('wardrobe', 'samples=20', 'samples=21'), ['wardrobe'])
})

test('a model that did not come from its scripts is named, and so is one that nothing is known of', () => {
  const was = record(),
    one = was['parts/brick-2x4'],
    { castle: _, ...rest } = was
  assert.match(
    stale({ ...was, 'parts/brick-2x4': { ...one, model: 'another' } }).join('\n'),
    /^brick-2x4: the file in public\/assets\/ is not the one.*parts:brick-2x4$/,
  )
  assert.match(stale(rest).join('\n'), /^castle: blender\/made\.json does not say.*build\.mjs castle$/)
  assert.match(
    stale({ ...was, 'parts/brick-2x4': { ...one, from: { ...one.from, entry: 'another' } } }).join('\n'),
    /^brick-2x4: its entry in src\/core\/catalog\/ changed/,
  )
})

test('what a model is built from is followed from script to script', () => {
  const all = {
    hut: 'from kit import *\nfrom parts import at\ndef build():\n    from beams import beam\n',
    beams: 'import math, planks as P\n',
    planks: '',
    kit: 'import os\n',
    parts: 'from parts_shared import *\nfrom parts_pit import *\n',
    parts_shared: 'from kit import *\n',
    parts_pit: '',
  }
  assert.deepEqual(behind(['hut'], all), ['beams', 'hut', 'kit', 'parts_shared', 'planks'])
  assert.deepEqual(Object.keys(made('castle', scripts()).from).includes('kit'), true)
})

/** The scripts after somebody has added a shape to parts_pit.py, with a constant and a helper of its own. */
const withShape = (all: Record<string, string>, name: string, after: string) => {
  const recipe = `${name.toUpperCase()} = .3\n\n\ndef ${name}_side(m):\n    m.box(0, ${name.toUpperCase()}, 0, 1, 0, 1)\n\n\ndef ${name}(m, d, D):\n    ${name}_side(m)\n\n\n`,
    out = {
      ...all,
      parts_pit: all.parts_pit.replace(`def ${after}(`, `${recipe}def ${after}(`),
      parts: all.parts.replace(`    ${after}=${after},\n`, `    ${after}=${after},\n    ${name}=${name},\n`),
    }
  assert.ok(out.parts_pit !== all.parts_pit && out.parts !== all.parts)
  return out
}

test('a new shape in a script that others share leaves their marks alone', () => {
  const all = scripts(),
    kit = `${all.kit}\n\ndef wedge(m):\n    m.box(0, 1, 0, 1, 0, 1)\n`
  assert.deepEqual(stale(record(), withShape(all, 'awl', 'toolbox')), [])
  assert.deepEqual(stale(record(), { ...all, kit }), [], 'nor does a new helper that nothing uses yet')
})

test('two people who each add a piece to one script change different lines of the record', () => {
  const was = record(),
    all = scripts(),
    lines = (r: typeof was) => written(r).split('\n'),
    // Somebody careful builds all the pieces of that script again, and their own.
    after = (id: string, now: Record<string, string>) => {
      const pit = Object.keys(was).filter(m => was[m].from.parts_pit),
        built = Object.fromEntries(pit.map(m => [m, made(m, now, Object.keys(was[m].from))]))
      assert.ok(pit.length > 10)
      return lines({ ...was, ...built, [id]: { ...was['parts/pit-tools'], model: id } })
    },
    before = lines(was)
  for (const [id, now] of [
    ['parts/pit-awl', withShape(all, 'awl', 'toolbox')],
    ['parts/pit-vise', withShape(all, 'vise', 'pylon')],
  ] as const) {
    const mine = after(id, now)
    assert.deepEqual(
      mine.filter(l => !before.includes(l)).map(l => l.split(':')[0]),
      [`"${id}"`],
    )
    assert.deepEqual(
      before.filter(l => !mine.includes(l)),
      [],
    )
  }
})

test('two people who each change a kind of clothes change lines of the record that do not touch', () => {
  const lines = written(record()).split('\n'),
    at = CLOTHES.map(k => lines.findIndex(l => l.startsWith(`"wardrobe/${k}":`)))
  assert.ok(at.every((n, i) => n > 0 && (!i || n - at[i - 1] > 1)))
  assert.deepEqual(JSON.parse(lines.join('\n')), record(), 'and it is still JSON')
})

test('what a script takes under another name, or from another place, still counts', () => {
  const was = record(),
    all = scripts(),
    named = (name: string, from: string, to: string) => {
      const text = all[name].replace(from, to)
      assert.notEqual(text, all[name], `${name}.py has ${from}`)
      return stale(was, { ...all, [name]: text }).join('\n')
    }
  // The ironclad's rounded plates call it `skin`, and forge_dock.py calls the other `YARD`.
  const shell = { ...all, mold: all.mold.replace('def shell(m, rings,', 'def shell(m, rings, thick=1,') }
  assert.notEqual(shell.mold, all.mold)
  assert.match(stale(was, shell, ['parts/barque-skirt']).join(), /^barque-skirt: blender\/mold\.py changed/)
  assert.match(named('forge_dock_plan', 'STANDS = ', 'STANDS = 0 or '), /^forge, skyworks: /)
  assert.match(named('parts_casting', 'import shell as skin', 'import loft as skin'), /cast-plate-4x4/)
  // Two constants on one line, of which the second is what changes.
  assert.match(named('siege', 'DARK = 0x3B2413', 'DARK = 0x3B2414'), /^siege: /)
  // Another piece's recipe under the name of the lamp's.
  assert.match(
    named('parts', 'from parts_casting', 'from parts_flying import engine as lamp\nfrom parts_casting'),
    /lamp/,
  )
})

test('no two scripts of recipes give one name, for the later would take the place of the other unseen', () => {
  const all = scripts(),
    from = [...all.parts.matchAll(/^from (\w+) import \*/gm)].map(m => m[1])
  assert.ok(from.length > 5)
  assert.deepEqual(twice(from, all), [], 'parts.py takes everything from them: give one of the two another name')
})
