import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATEGORIES, COLORS, PARTS, SETS } from '../src/core/catalog.ts'
import { search } from '../src/core/search.ts'

const shown = PARTS.filter(d => !d.game)
const ids = (q: string) => search(q).parts.map(d => d.id)
const top = (q: string) => ids(q)[0]

test('every piece is the first answer to its own name, however it is typed', () => {
  const names = new Set(shown.map(d => d.name))
  assert.equal(names.size, shown.length, 'two pieces share a name')
  for (const d of shown) {
    const lower = d.name.toLowerCase().replace(/×/g, 'x')
    for (const typed of [
      d.name,
      lower,
      d.name.toUpperCase(),
      // No punctuation at all: "ships boat on davits", "offroad wheel", "slope 45 2x2".
      lower.replace(/[^a-z0-9 ]/g, ''),
      // A space where the punctuation was: "ship s boat on davits", "off road wheel".
      lower.replace(/[^a-z0-9 ]/g, ' '),
      // The usual way: no apostrophe, and a hyphen typed as a space.
      lower.replace(/['’°]/g, '').replace(/-/g, ' '),
    ])
      assert.equal(search(typed).parts[0], d, `"${typed}" should find ${d.id} first`)
  }
})

// What an experienced builder types, and the piece that should lead the answer.
const FIRST: [string, string][] = [
  // Names.
  ['wheel', 'wheel-small'],
  ['big wheel', 'wheel-monster'],
  ['small wheel', 'wheel-small'],
  ['seat', 'seat'],
  ['chair', 'seat'],
  ['engine', 'engine-small'],
  ['v8', 'engine-v8'],
  ['motor', 'outboard'],
  ['axle', 'axle'],
  ['steering axle', 'axle-steer'],
  ['propeller', 'propeller'],
  ['prop', 'propeller'],
  ['balloon', 'balloon-small'],
  ['thruster', 'thruster'],
  ['rocket', 'thruster'],
  ['jet', 'thruster'],
  ['hinge', 'hinge'],
  ['jack', 'jack'],
  ['turntable', 'turntable'],
  ['pontoon', 'pontoon-2x8'],
  ['outboard', 'outboard'],
  ['windscreen', 'windscreen-2x4'],
  ['spoiler', 'rally-wing'],
  ['headlight', 'lamp-head'],
  ['tail light', 'lamp-tail'],
  ['taillight', 'lamp-tail'],
  ['brake light', 'lamp-tail'],
  ['antigravity', 'antigravity-small'],
  ['anti gravity', 'antigravity-small'],
  ['core', 'antigravity-small'],
  ['hover', 'hover-pad-small'],
  ['hover pad', 'hover-pad-small'],
  // One thing, two spellings or two countries' words.
  ['tyre', 'wheel-small'],
  ['tire', 'wheel-small'],
  ['tires', 'wheel-small'],
  ['windshield', 'windscreen-2x4'],
  ['aeroplane', 'thruster'],
  ['airplane', 'thruster'],
  ['bonnet', 'rally-hood'],
  ['hood', 'rally-hood'],
  ['checkered flag', 'pit-flag'],
  ['mudguard', 'rally-fender'],
  // Sizes.
  ['2x4', 'brick-2x4'],
  ['4x2 plate', 'plate-2x4'],
  ['1x1', 'brick-1x1'],
  ['2x2 tile', 'tile-2x2'],
  ['16x16', 'plate-16x16'],
  ['1x2x5', 'brick-1x2x5'],
  ['plate 4x12', 'plate-4x12'],
  ['4 by 12 plate', 'plate-4x12'],
  ['6x6', 'plate-6x6'],
  ['slope 2x2', 'slope45-2x2'],
  ['2x2 round', 'round-2x2'],
  ['slope 45', 'slope45-2x1'],
  ['slope 33 3x4', 'slope33-3x4'],
  // A color and a name.
  ['red 2x4', 'brick-2x4'],
  ['blue wing', 'wing-left'],
  ['brick 1x1 green', 'brick-1x1'],
  ['white tile', 'tile-1x1'],
  ['dark grey slope', 'slope45-2x1'],
  ['grey plate', 'plate-1x1'],
  ['gray plate', 'plate-1x1'],
  ['dark blue brick', 'brick-1x1'],
  // What a piece is for.
  ['float', 'pontoon-2x8'],
  ['lift', 'balloon-small'],
  ['tow', 'rally-bumper'],
  ['roof', 'dune-roof'],
  ['light', 'lamp-head'],
  ['door', 'door-small'],
  ['glass', 'windscreen-2x4'],
  ['slope', 'slope45-2x1'],
  ['round', 'round-1x1'],
  ['arch', 'arch-1x4'],
  ['hull', 'pontoon-2x8'],
  ['keel', 'rudder'],
  ['anchor', 'ironclad-crane'],
  ['stairs', 'stairs-4x2'],
  ['steps', 'stairs-4x2'],
  ['spiral', 'stairs-spiral'],
  ['handrail', 'stairs-rail-4x4'],
  ['landing', 'landing-4x4'],
  ['fence', 'fence-1x4'],
  ['barrier', 'pit-rail'],
  ['window', 'window-1x2'],
  ['plate', 'plate-1x1'],
  ['tile', 'tile-1x1'],
  ['smooth', 'tile-1x1'],
  ['beam', 'pit-beam'],
  ['steering', 'axle-steer'],
  ['rudder', 'rudder'],
  ['wing', 'wing-left'],
  ['left wing', 'wing-left'],
  ['spring', 'axle-sprung'],
  ['offroad', 'wheel-offroad'],
  ['off-road', 'wheel-offroad'],
  ['drive', 'axle'],
  ['floor', 'plate-4x8'],
  ['baseplate', 'plate-4x8'],
  ['deck', 'boat-deck'],
  ['wall', 'curved-wall-4'],
  ['column', 'pit-post'],
  ['cone', 'cone-1x1'],
  ['dome', 'dome-2x2'],
  ['cylinder', 'round-1x1'],
  ['curve', 'curve-3x1'],
  ['ramp', 'ramp-6x2'],
  ['bumper', 'rally-bumper'],
  ['cage', 'roll-cage'],
  ['fuel', 'jerrycan'],
  ['skid', 'skid'],
  ['crane', 'turntable-motor'],
  ['weight', 'weight'],
  ['ballast', 'weight'],
  ['cockpit', 'seat'],
  ['helm', 'ironclad-helm'],
  ['flag', 'pit-flag'],
  ['snot', 'side-stud-1x1'],
  ['ufo', 'antigravity-small'],
  ['helicopter', 'propeller'],
  ['boat', 'pontoon-2x8'],
  ['screw', 'ironclad-screw'],
  ['oar', 'barque-oar'],
  ['cannon', 'ironclad-turret'],
  ['funnel', 'ironclad-funnel'],
  ['hovercraft', 'hover-pad-small'],
  ['grille', 'grille-1x2'],
  // Slips of the fingers, and a word half typed.
  ['stearing', 'axle-steer'],
  ['axel', 'axle'],
  ['wheeel', 'wheel-small'],
  ['propellor', 'propeller'],
  ['baloon', 'balloon-small'],
  ['thuster', 'thruster'],
  ['ruder', 'rudder'],
  ['headl', 'lamp-head'],
]

test('what a builder types leads with the piece a builder means', () => {
  assert.ok(FIRST.length >= 60)
  const wrong = FIRST.filter(([q, id]) => top(q) !== id).map(([q, id]) => `${q}: ${top(q)}, not ${id}`)
  assert.deepEqual(wrong, [])
  for (const [q, name] of [
    ['grey plate', 'Light Gray'],
    ['gray plate', 'Light Gray'],
    ['dark gray slope', 'Dark Gray'],
    ['dark blue brick', 'Navy'],
    ['light blue plate', 'Sky'],
    ['clear blue window', 'Clear Blue'],
  ] as const)
    assert.equal(COLORS[search(q).color ?? -1]?.name, name, q)
  // A search word of a color that pieces know too stays with the pieces.
  assert.equal(search('glass').color, null)
  assert.equal(search('light').color, null)
})

test('the pieces for building anything come before those of one ship or aircraft', () => {
  const special = new Set(SETS.flat().map(d => d.id))
  const wheels = shown.filter(d => d.wheel).map(d => d.id)

  // Both spellings: every wheel, then the scenery.
  for (const q of ['tyre', 'tire']) {
    const found = ids(q)
    assert.deepEqual([...found.slice(0, wheels.length)].sort(), [...wheels].sort(), q)
    assert.equal(found[wheels.length], 'pit-tires', q)
  }
  assert.deepEqual(ids('tyre'), ids('tire'))

  // What steers a car, then what steers a boat, and last the oar that is only called Steering.
  const steering = ids('steering')
  assert.deepEqual(steering.slice(0, 4).sort(), [
    'axle-narrow-steer',
    'axle-single-steer',
    'axle-sprung-steer',
    'axle-steer',
  ])
  assert.equal(steering[4], 'rudder')
  assert.ok(steering.indexOf('rudder') < steering.indexOf('ironclad-rudder'))
  assert.ok(steering.indexOf('ironclad-rudder') < steering.indexOf('barque-oar'))

  // The rudder for any boat before the one cast for a ship of iron.
  assert.deepEqual(ids('rudder').slice(0, 2), ['rudder', 'ironclad-rudder'])

  // Plain wings, then the wings of one aircraft.
  const wing = ids('wing')
  assert.deepEqual(wing.slice(0, 3), ['wing-left', 'wing-right', 'wing-dragonfly'])
  const firstSpecial = wing.findIndex(id => special.has(id))
  assert.ok(firstSpecial > 0 && wing.slice(firstSpecial).every(id => special.has(id)), wing.join(' '))

  assert.deepEqual(ids('jet').slice(0, 2), ['thruster', 'thruster-small'])
  assert.deepEqual(ids('light').slice(0, 2), ['lamp-head', 'lamp-tail'])
})

test('with nothing typed a shelf has the pieces for building anything first, each kind in the order of the catalog', () => {
  const special = new Set(SETS.flat())
  for (const shelf of [null, ...CATEGORIES]) {
    const on = shown.filter(d => !shelf || d.category === shelf),
      wanted = [...on.filter(d => !special.has(d)), ...on.filter(d => special.has(d))]
    assert.deepEqual(
      search('', shelf).parts.map(d => d.id),
      wanted.map(d => d.id),
      shelf ?? 'All',
    )
    // A color alone asks nothing of the pieces.
    assert.deepEqual(search('dark blue', shelf).parts, wanted, shelf ?? 'All')
  }
  // What lifts and pushes any build is not left under the parts of the Windhover.
  const flying = search('', 'Flying').parts,
    first = flying.findIndex(d => special.has(d))
  assert.equal(first, flying.filter(d => !special.has(d)).length)
  for (const id of ['wing-left', 'thruster', 'propeller', 'balloon', 'antigravity-small', 'hover-pad'])
    assert.ok(flying.findIndex(d => d.id === id) < first, id)
  // On all of them the seats, engines and jack are no longer after two ships and an aircraft.
  const all = search('').parts
  assert.ok(all.findIndex(d => d.id === 'jack') < all.findIndex(d => special.has(d)))

  for (const [typed, asked] of [
    ['', false],
    ['  ', false],
    ['red', false],
    ['light grey', false],
    ['red 2x4', true],
    ['4 2', true],
    ['wheel', true],
    ['zzzzq', true],
  ] as const)
    assert.equal(search(typed).asked, asked, `"${typed}"`)
})

test('a word is matched whole or from its beginning, never in its middle', () => {
  // "core" is not the "cere" of ceremonial, and nothing but what is called a core answers it.
  const core = search('core').parts
  assert.deepEqual(
    core.slice(0, 2).map(d => d.id),
    ['antigravity-small', 'antigravity'],
  )
  for (const d of core) assert.match(`${d.name} ${d.tags}`.toLowerCase(), /\bcore\b/, d.id)
  // "rope" is not in a propeller, nor "seat" in the sea of a pontoon.
  assert.ok(!ids('rope').includes('propeller'))
  assert.ok(!ids('seat').some(id => id.startsWith('pontoon')))
  // A slip is forgiven only in a word that the catalog does not know.
  assert.equal(top('stering axle'), 'axle-steer')
  assert.deepEqual(ids('sail'), [])
  // The end of a compound in a name is that word too.
  assert.ok(ids('screen').includes('windscreen-2x4'))
  assert.ok(ids('table').includes('turntable'))
})
