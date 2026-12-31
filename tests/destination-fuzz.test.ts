// Destination files come from strangers. Each real one is spoiled here in thousands of ways: whatever is wrong with a file,
// the check has to say so in words that help, and what it lets through has to make a world that goes on.
// SEED=7 node --test tests/destination-fuzz.test.ts spoils them in other ways. A failure names its seed and its file.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { boatKit, foundBoat } from '../src/core/boatyard.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, DESTINATIONS, findKey, type Destination } from '../src/core/destination.ts'
import { Resident } from '../src/core/people.ts'
import { stock } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { chance, SEED, type Chance } from './chance.ts'
import { run } from './help.ts'

await RAPIER.init()
const fixture = (name: string) =>
    JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8')) as Destination,
  FILES = [...DESTINATIONS, fixture('gull-rock'), fixture('sun-shelf')],
  /** How many ways each file is spoiled in, and how many worlds are made of all that the check lets through. */
  EACH = Number(process.env.EACH) || 700,
  WORLDS = Number(process.env.WORLDS) || 60

// ---------------------------------------------------------------- spoiling
type Key = string | number
type Holder = Record<Key, unknown>
interface Place {
  holder: Holder
  key: Key
  path: Key[]
}
/** Everywhere in a file that something is. */
function placesIn(v: unknown, path: Key[] = []): Place[] {
  if (typeof v !== 'object' || v === null || path.length > 12) return []
  const keys: Key[] = Array.isArray(v) ? v.map((_, i) => i) : Object.keys(v)
  return keys.flatMap(key => {
    const here = [...path, key]
    return [{ holder: v as Holder, key, path: here }, ...placesIn((v as Holder)[key], here)]
  })
}
const MEGABYTE = 'x'.repeat(2 ** 20)
/** What does not belong anywhere. All but the first can be in a file: 1e999 there is Infinity. */
const JUNK: (() => unknown)[] = [
  () => NaN,
  () => null,
  () => Infinity,
  () => -Infinity,
  () => 'NaN',
  () => '',
  () => true,
  () => [],
  () => ({}),
  () => [[[[]]]],
  () => -1,
  () => 0,
  () => 1e-320,
  () => 1e308,
  () => 0.123456789,
  () => JSON.parse('{"__proto__": {"id": "x"}, "constructor": 1}') as unknown,
  // Anything that is put into a sentence is asked for these.
  () => ({ toString: 1, valueOf: 1 }),
  () => ['a', { toString: null }],
  () => JSON.parse('['.repeat(5000) + ']'.repeat(5000)) as unknown,
  () => MEGABYTE,
  () => '__proto__',
  () => 'constructor',
  () => 'toString',
  () => 'nobody-has-this',
]

/** Spoils a file in one way, and says how. */
function spoil(d: Destination, by: Chance): { how: string; path: Key[] } {
  const places = placesIn(d),
    // A field near the top would hardly ever be chosen among the hundreds of numbers in the lists.
    depth = by.odds(0.4) ? 1 + by.below(3) : 99,
    { holder, key, path } = by.pick(places.filter(p => p.path.length <= depth)),
    was = holder[key],
    say = (how: string) => ({ how: `${path.join('.')} ${how}`, path }),
    lists = Array.isArray(holder),
    kind = by.below(12)
  switch (kind === 6 && !lists ? 7 : kind) {
    case 0:
      if (Array.isArray(holder)) holder.splice(key as number, 1)
      else delete holder[key]
      return say('taken out')
    case 1: {
      const n = by.below(JUNK.length)
      holder[key] = JUNK[n]()
      return say(`is junk ${n}`)
    }
    case 2:
      if (lists) (holder as unknown as unknown[]).push(structuredClone(was))
      else holder[`${key}2`] = structuredClone(was)
      return say('there twice')
    case 3:
      if (Array.isArray(was)) was.length = 0
      else if (was && typeof was === 'object') holder[key] = {}
      else holder[key] = null
      return say('emptied')
    case 4:
      if (Array.isArray(was) && was.length) {
        const n = by.pick([was.length + 1, 40, 400, 20_000])
        holder[key] = Array.from({ length: n }, (_, i) => was[i % was.length] as unknown)
        return say(`made ${n} long`)
      }
      if (was && typeof was === 'object') {
        for (let i = 0; i < 20_000; i++) (was as Holder)[`more${i}`] = i
        return say('given 20000 fields')
      }
      holder[key] = MEGABYTE
      return say('a megabyte')
    case 5: {
      const thing = by.pick(places.filter(p => typeof p.holder[p.key] === 'object' && p.holder[p.key] !== null))
      ;(thing.holder[thing.key] as Holder).unheard = JUNK[by.below(JUNK.length)]()
      return { how: `${thing.path.join('.')} has a field nobody knows`, path: thing.path }
    }
    case 6: {
      const a = holder as unknown as unknown[],
        n = by.below(a.length)
      ;[a[key as number], a[n]] = [a[n], a[key as number]]
      return say(`changes places with ${n}`)
    }
    default: {
      // Something that could as well have been meant: another of the file's own words, or a number not far off.
      if (typeof was === 'number') {
        const now = by.pick([-was, was + 1, was - 1, was + 0.5, was * 2, was / 2, was * 10, Math.round(was), 0.35, 90])
        holder[key] = now
        return say(`${was} is now ${now}`)
      }
      if (typeof was === 'boolean') {
        holder[key] = !was
        return say(`is now ${!was}`)
      }
      const alike = places.map(p => p.holder[p.key]).filter(v => typeof v === typeof was),
        now = by.pick(alike)
      holder[key] = structuredClone(now)
      return say(`is now ${JSON.stringify(now).slice(0, 80)}`)
    }
  }
}

/** The files that are spoiled at this seed, one after another: most in one way, and some in two or three. */
function* spoiled(file: Destination, seed: string, n: number) {
  for (let i = 0; i < n; i++) {
    const by = chance(SEED * 100_003 + i),
      d = structuredClone(file),
      done = [spoil(d, by)]
    while (by.odds(0.2) && done.length < 3) done.push(spoil(d, by))
    yield { d, first: done.length === 1 ? done[0] : null, name: `${seed} ${i}: ${done.map(x => x.how).join('; ')}` }
  }
}

// ---------------------------------------------------------------- what has to hold
/** Lives in a world with this destination as a player would who does all there is to do there. */
function live(d: Destination) {
  const s = new Sim(RAPIER, new Terrain(d.world, [d])),
    [o] = s.terrain.offshore
  const before = s.build.parts.size,
    whole = !surveyDestination(d).length
  stock(s)
  if (whole && !d.builds?.some(b => b.prefab))
    assert.equal(
      [...s.build.parts.values()].filter(p => !p.kept).length - before,
      (d.builds ?? []).reduce((n, b) => n + b.pieces!.length, 0),
      'the survey finds nothing wrong, and pieces are missing from the builds',
    )
  s.character.teleport(new Vector3(o.x, s.terrain.heightAt(o.x, o.z) + 1, o.z))
  const people = (d.people ?? []).map(p => new Resident(o, p))
  for (const f of d.finds ?? []) {
    if (f.build) assert.ok(boatKit(s, foundBoat(d.id, f.id)), `the build of ${f.id} is on its jack`)
    if (f.berth) s.berths.want(0, findKey(d, f), true)
  }
  run(s, 0.3)
  s.terrain.solve((d.puzzles ?? []).map(p => `${d.id}/${p.id}`))
  run(s, 0.3, () => people.forEach(p => p.update(s.character, 1 / 120, false)))
  for (const p of s.build.parts.values()) {
    const { pos } = s.build.worldPose(p.links[0])
    assert.ok(Number.isFinite(pos.x + pos.y + pos.z), `${p.def.id} is nowhere`)
  }
}

/** Those that the check lets through, to make worlds of. */
const passed: { d: Destination; name: string; field: string }[] = []

for (const file of FILES)
  test(`${file.id}, spoiled in ${EACH} ways: the check never throws, and says what to mend`, () => {
    const seen = new Set<string>()
    for (const { d, first, name } of spoiled(file, `SEED=${SEED} ${file.id}`, EACH)) {
      let wrong: string[]
      try {
        wrong = checkDestination(d)
      } catch (e) {
        throw new Error(`the check throws at ${name}`, { cause: e })
      }
      if (!wrong.length) {
        const text = JSON.stringify(d)
        if (seen.has(text) || text === JSON.stringify(file)) continue
        seen.add(text)
        passed.push({ d, name, field: (first?.path ?? []).filter(k => typeof k === 'string').join('.') })
        continue
      }
      assert.ok(wrong.length <= 200, `${wrong.length} faults are more than anybody reads: ${name}`)
      // It names the field, or one above it, wherever only one is wrong.
      const all = wrong.join('\n').toLowerCase()
      assert.ok(
        !first ||
          first.path.some(k => typeof k === 'string' && all.includes(k.toLowerCase().replace(/s$/, ''))) ||
          /there is no island called|is in the way: keep/.test(all),
        `${wrong[0]} does not say where: ${name}`,
      )
      for (const w of wrong) {
        assert.ok(w.trim().length > 10 && w.length < 1500, `${w.length} letters: ${w.slice(0, 300)} at ${name}`)
        assert.doesNotMatch(w, /undefined|\[object|^\s*\./, name)
      }
    }
  })

test('whatever the check lets through makes a world that goes on', () => {
  assert.ok(passed.length > FILES.length * 20, `only ${passed.length} came through`)
  // Each field of a file has its turn before any has two.
  const by = chance(SEED),
    queues = new Map<string, typeof passed>()
  for (const p of passed) queues.set(p.field, [...(queues.get(p.field) ?? []), p])
  const order = [...queues.values()].sort(() => by.next() - 0.5),
    chosen: typeof passed = []
  for (let n = 0; chosen.length < Math.min(WORLDS, passed.length); n++)
    for (const q of order) if (q[n] && chosen.length < WORLDS) chosen.push(q[n])
  const bad: string[] = []
  chosen.forEach(({ d, name }, n) => {
    // A build is remembered by the name of its place, so each of these places needs a name of its own.
    const own = { ...d, id: `${d.id.slice(0, 30)}-${n}` }
    for (const [what, f] of [
      ['survey', () => surveyDestination(own)],
      ['world', () => live(own)],
    ] as const)
      try {
        f()
      } catch (e) {
        bad.push(`${name}\n    ${what}: ${(e as Error).stack?.split('\n').slice(0, 5).join('\n    ')}`)
      }
  })
  assert.equal(bad.length, 0, `${bad.length} of ${chosen.length}:\n${bad.join('\n')}`)
})

// oxlint-disable-next-line typescript/no-explicit-any -- these files are broken in ways their type forbids
const gull = (f: (d: any) => void) => {
  const d = structuredClone(FILES.find(x => x.id === 'gull-rock')!)
  f(d)
  return d
}
test('pieces that hold on to nothing are refused, by the list and the place of each', () => {
  const says = (f: Parameters<typeof gull>[0], what: RegExp) => assert.match(checkDestination(gull(f)).join('\n'), what)
  says(
    d => (d.builds[0].pieces.at(-1)[3] = 50),
    /^builds\[0\]: the .* at .*, 50, .* has no stud to hold on to within this build/,
  )
  says(d => d.builds[0].pieces.push(['brick-2x4', 'Red', 20, 3, 0], ['brick-2x4', 'Red', 20, 0, 0]), /listed before it/)
  says(d => (d.builds[0].pieces = [['brick-2x4', 'Red', 0, 0, 0, 1]]), /has no stud to hold on to/)
  says(d => (d.finds[1].build.pieces.at(-1)[3] += 9), /^the build Gull Skiff: the .* has no stud to hold on to/)
  says(
    d => d.finds[1].build.pieces.push(['brick-2x4', 'Red', 20, 0, 0]),
    /^the build Gull Skiff: the brick-2x4 at 20, 0, 0 is not joined to what stands on the jack/,
  )
  says(
    d => (d.finds[1].build.pieces = [d.finds[1].build.pieces[0], ['jack', 'Red', 8, 0, 0]]),
    /not joined|something on its/,
  )
})

test('names that are no names are quoted in a few letters, whatever they are', () => {
  for (const junk of [{ toString: 1, valueOf: 1 }, ['a', { toString: null }], MEGABYTE, null, {}])
    for (const f of [
      (d: Destination) => ((d.builds![0].pieces![0] as unknown[])[0] = junk),
      (d: Destination) => ((d.builds![0].pieces![0] as unknown[])[1] = junk),
      (d: Destination) => ((d.builds![0].pieces![0] as unknown[])[2] = junk),
      (d: Destination) =>
        ((d as unknown as Holder).doors = [{ id: 'a', size: [1, 1, 1], at: [0, 0, 0], opens: 'b', color: junk }]),
      (d: Destination) => ((d as unknown as Holder).world = junk),
      (d: Destination) => ((d.people![0].look as Holder).hat = junk),
      (d: Destination) => ((d as unknown as Holder)[String(MEGABYTE)] = junk),
    ]) {
      const wrong = checkDestination(gull(f))
      assert.ok(wrong.length && wrong.every(w => w.length < 1500), wrong[0]?.slice(0, 200))
    }
  const d = structuredClone(DESTINATIONS.find(x => x.puzzles?.some(p => p.kind === 'hoist'))!),
    hoist = d.puzzles!.find(p => p.kind === 'hoist') as unknown as Holder
  hoist.frame = [[{ toString: 1, valueOf: 1 }, 'Red', 0, 0, 0]]
  assert.match(checkDestination(d).join('\n'), /^puzzles\[\d\]: something in it is not of the right kind/)
})

test('a build that the land does not reach is left out, and the survey says so', () => {
  for (const f of [
    (d: Destination) => (d.builds![0].plates += 7),
    (d: Destination) => (d.builds = [{ x: 90, z: 90, plates: 12, prefab: 'hangar' }]),
  ]) {
    const d = { ...gull(f), id: 'gull-off' }
    assert.deepEqual(checkDestination(d), [])
    assert.match(surveyDestination(d).join('\n'), /a build is \d+ plates up, and the ground at/)
    live(d)
  }
})
