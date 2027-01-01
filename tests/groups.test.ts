// The groups of tests by island: every test file and every scene is in one of them, and only one. What nobody lists is the engine's.
import assert from 'node:assert/strict'
import { globSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ISLANDS } from '../src/core/island.ts'

type Kind = 'unit' | 'scenes'
// The lists are for the scripts that run the tests, which are not TypeScript.
const { fileOf, GROUPS, groupsFor, groupsOf, namesIn, parts, troubles, unitTests } = (await import(
    new URL('./groups.mjs', import.meta.url).href
  )) as {
    GROUPS: Record<string, { about: string; paths: string[]; unit?: string[]; scenes?: string[] }>
    fileOf(name: string): string
    groupsFor(path: string, more?: { scenes?: string[]; world?: (path: string) => string | undefined }): string[]
    groupsOf(kind: Kind, name: string): string[]
    namesIn(group: string, kind: Kind, all: string[]): string[]
    parts(units?: string[], most?: number): string[]
    troubles(units: string[], scenes: string[]): string[]
    unitTests(): string[]
  },
  { SCENES, STARTS_ITSELF, ONLINE, gather } = (await import(new URL('./scenes.mjs', import.meta.url).href)) as {
    SCENES: Record<string, unknown>
    STARTS_ITSELF: Set<string>
    ONLINE: Set<string>
    gather(files: [string, { SCENES?: Record<string, unknown> }][]): Record<string, unknown>
  }

const folder = new URL('./scenes/', import.meta.url),
  files = readdirSync(folder).filter(f => f.endsWith('.mjs')),
  texts = files.map(f => readFileSync(new URL(f, folder), 'utf8')),
  exported = (await Promise.all(files.map(f => import(new URL(f, folder).href)))) as Record<string, unknown>[]

test('every test file and every scene is in exactly one group, and every line names something', () => {
  assert.deepEqual(troubles(unitTests(), Object.keys(SCENES)), [])
})

test('every test file of The Lost Heart is in its group, wherever it lies', () => {
  const found = globSync('heart/**/*.test.*', { cwd: new URL('../', import.meta.url) }).map(f =>
      f.replaceAll('\\', '/'),
    ),
    group = namesIn('lost-heart', 'unit', unitTests())
  assert.ok(found.length)
  assert.deepEqual(found.sort(), group.map(fileOf).sort(), 'They go in heart/tests, and end in .test.mjs')
  for (const name of group) assert.deepEqual(groupsOf('unit', name), ['lost-heart'])
})

test('a group is an island, one of the three that islands share, or the adventure', () => {
  const islands = new Set(ISLANDS.map(i => i.id))
  for (const g of Object.keys(GROUPS))
    assert.ok(islands.has(g) || ['engine', 'online', 'battle', 'lost-heart'].includes(g), `${g} is no island`)
  // Each of the islands that are here has tests of its own.
  for (const id of ['island', 'desert', 'blitz-bay', 'rivet-works', 'siege-isles', 'four-forts', 'beacon-keep'])
    assert.ok(namesIn(id, 'unit', unitTests()).length && namesIn(id, 'scenes', Object.keys(SCENES)).length, id)
})

test('a group has only what is read of it, and the engine lists nothing', () => {
  // A list under a misspelled name would be read by nobody, and its tests would count as the engine's.
  for (const [g, group] of Object.entries(GROUPS)) {
    const known = g === 'engine' ? ['about', 'paths'] : ['about', 'paths', 'unit', 'scenes']
    assert.deepEqual(
      Object.keys(group).filter(k => !known.includes(k)),
      [],
      g,
    )
  }
})

test('GitHub runs every group that has tests, and a big one in parts', () => {
  const all = parts()
  for (const g of Object.keys(GROUPS)) {
    const files = namesIn(g, 'unit', unitTests()).length,
      mine = all.filter(p => p.split(' ')[0] === g)
    // A group without tests is left out: asked for none, Node would run them all.
    assert.equal(mine.length, Math.ceil(files / 40), g)
    if (mine.length > 1)
      assert.deepEqual(
        mine,
        mine.map((_, i) => `${g} ${i + 1}/${mine.length}`),
      )
  }
  assert.deepEqual(parts(['siege-match', 'flag', 'forts'], 1), ['siege-isles', 'four-forts 1/2', 'four-forts 2/2'])
})

test("a test that nobody lists is the engine's, and one listed twice is found", () => {
  const units = [...unitTests(), 'brand-new'],
    scenes = [...Object.keys(SCENES), 'made-up']
  assert.deepEqual(troubles(units, scenes), [])
  assert.deepEqual(groupsOf('unit', 'brand-new'), ['engine'])
  assert.deepEqual(groupsOf('scenes', 'made-up'), ['engine'])
  assert.ok(namesIn('engine', 'unit', units).includes('brand-new'))
  assert.ok(namesIn('engine', 'scenes', scenes).includes('made-up'))
  assert.deepEqual(parts(['brand-new']), ['engine'])
  // One line more, in a group that has none of these yet.
  const more = GROUPS['training-ground']
  const was = more.unit
  more.unit = ['siege-match', 'long-gone']
  try {
    const found = troubles(units, scenes).join('\n')
    assert.match(found, /The test file siege-match is in siege-isles and training-ground/)
    assert.match(found, /training-ground lists the test file long-gone, and there is none/)
  } finally {
    more.unit = was
  }
  assert.deepEqual(groupsOf('unit', 'football-net'), ['blitz-bay'])
  assert.deepEqual(groupsOf('scenes', 'worksClock'), ['rivet-works'])
})

test('a changed file leads to the groups that check it', () => {
  assert.deepEqual(groupsFor('src/core/football/field.ts'), ['blitz-bay'])
  assert.deepEqual(groupsFor('relay/parties.ts'), ['online'])
  assert.deepEqual(groupsFor('tests/siege-match.test.ts'), ['siege-isles'])
  assert.deepEqual(groupsFor('src/core/build/snapping.ts'), ['engine'])
  assert.deepEqual(groupsFor('README.md'), [])
  // `keeper` has a word of Beacon Keep in it.
  for (const f of ['heart/client/keeper.mjs', 'heart/tests/brain.test.mjs', 'heart/lab.css', 'heart.html'])
    assert.deepEqual(groupsFor(f), ['lost-heart'], f)
  // The files of islands and of what is reached from them are read by the engine's tests, and by the island's own.
  assert.deepEqual(groupsFor('islands/desert.json'), ['engine', 'desert'])
  assert.deepEqual(groupsFor('islands/island.json'), ['engine', 'island'])
  assert.deepEqual(groupsFor('islands/blitz-bay.json'), ['engine', 'blitz-bay'])
  assert.deepEqual(groupsFor('islands/destinations/sunstone-temple.json'), ['engine', 'desert'])
  assert.deepEqual(groupsFor('islands/models/forge.json'), ['engine', 'island'])
  assert.deepEqual(groupsFor('islands/sounds/wanted.json'), ['engine'])
  // A new place is known by the world its file names, whatever it is called, and one that is gone is still the engine's.
  assert.deepEqual(groupsFor('islands/destinations/gull-rock.json', { world: () => 'island' }), ['engine', 'island'])
  assert.deepEqual(groupsFor('islands/destinations/gone.json'), ['engine'])
})

test('a file of a test goes by the lists, and a helper of the scenes by its path', () => {
  const scenes = Object.keys(SCENES)
  const ask = (path: string) => groupsFor(path, { scenes })
  // The words of its path would send it to `online`, where nobody lists it.
  assert.deepEqual(ask('tests/worlds-party.test.ts'), ['engine'])
  // A test file and a scene may have one name and belong to two groups. A change to either names both.
  assert.deepEqual(ask('tests/hud.test.ts'), ['battle', 'engine'])
  assert.deepEqual(ask('tests/scenes/hud.mjs'), ['battle', 'engine'])
  assert.deepEqual(ask('tests/course.test.ts'), ['engine', 'island'])
  // These are no scenes, so nothing is known of them but their paths.
  for (const [file, group] of [
    ['temple-help', 'desert'],
    ['together-help', 'online'],
    ['ironclad-dock', 'island'],
    ['harbor-new-help', 'island'],
    ['blitz-help', 'blitz-bay'],
    ['phone-help', 'engine'],
  ]) {
    assert.ok(!scenes.includes(file), file)
    assert.deepEqual(ask(`tests/scenes/${file}.mjs`), [group], file)
  }
})

test('a scene says for itself what it needs, and what would go unnoticed is refused', () => {
  const scene = (notes = {}) => Object.assign(async () => {}, notes)
  assert.deepEqual(
    Object.keys(
      gather([
        ['a.mjs', { SCENES: { one: scene({ long: 2, online: true }), two: scene() } }],
        ['help.mjs', {}],
      ]),
    ),
    ['one', 'two'],
  )
  const refused = (files: [string, { SCENES?: Record<string, unknown> }][], why: RegExp) =>
    assert.throws(() => gather(files), why)
  refused(
    [
      ['a.mjs', { SCENES: { one: scene() } }],
      ['b.mjs', { SCENES: { one: scene() } }],
    ],
    /Two scenes are called one: in a\.mjs and in b\.mjs/,
  )
  refused([['a.mjs', { SCENES: { one: 1 } }]], /one in a\.mjs is not a function/)
  refused([['a.mjs', { SCENES: { one: scene({ startItself: true }) } }]], /one in a\.mjs has startItself = true/)
  refused([['a.mjs', { SCENES: { one: scene({ long: true }) } }]], /one in a\.mjs has long = true/)
  // One that needs a relay loads the build that talks to it, so it is never given the game at the menu first.
  assert.ok(ONLINE.size)
  for (const name of ONLINE) assert.ok(STARTS_ITSELF.has(name), name)
})

test('a file beside the scenes has scenes to play, or helps one that has', () => {
  // `scenes.mjs` reads only these.
  const others = readdirSync(folder).filter(f => f[0] !== '.' && !f.endsWith('.mjs'))
  assert.deepEqual(others, [], 'A file in tests/scenes/ must end in .mjs')
  // Without `SCENES` a scene is never played, and nothing else would say so.
  const lost = files.filter(
    (f, i) => !/^export const SCENES = /m.test(texts[i]) && !texts.some(t => t.includes(`from './${f}'`)),
  )
  assert.deepEqual(lost, [], 'These export no SCENES, and no scene uses them')
})

test('a scene that its file exports is in `SCENES`, or is part of another', () => {
  const lost = files.flatMap((f, i) =>
    Object.entries(exported[i])
      .filter(([name, what]) => {
        if (typeof what !== 'function' || Object.values(SCENES).includes(what)) return false
        // What is given `{ page, … }` is played like a scene.
        if (!/^(async\s+)?(function\b[^(]*)?\(\s*\{[^}]*\bpage\b/.test(String(what))) return false
        const taken = new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '\\./${f}'`)
        return !texts.some(t => taken.test(t))
      })
      .map(([name]) => `${name} in ${f}`),
  )
  assert.deepEqual(lost, [], 'Nobody plays these: add them to the SCENES of their file')
})

test("a test or a scene named after an island's things is in that island's group", () => {
  const shared = ['engine', 'online', 'battle'],
    // By its words alone, as for a file that is no test.
    islands = (path: string) => groupsFor(`${path}.ts`).filter(g => !shared.includes(g)),
    lost: string[] = [],
    look = (kind: Kind, name: string, paths: string[]) => {
      const g = new Set(paths.flatMap(islands))
      if (g.size && groupsOf(kind, name).includes('engine')) lost.push(`${name}: ${[...g].join(' or ')}`)
    }
  for (const name of unitTests()) look('unit', name, [`tests/${name}`])
  files.forEach((f, i) => {
    for (const name of Object.keys((exported[i].SCENES ?? {}) as object))
      look('scenes', name, [`tests/scenes/${name}`, `tests/scenes/${f.slice(0, -'.mjs'.length)}`])
  })
  assert.deepEqual(lost, [], 'List each in that group in tests/groups.mjs, or name it without the word of the island')
})
