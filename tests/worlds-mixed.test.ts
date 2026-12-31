// Pages from before there were several worlds beside pages of today, in any order, and keys that are damaged at any character. No island
// is lost, and no world is touched by another.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import { clear, kept, own } from './browser-store.ts'
import { fromStored } from '../src/game/stored.ts'
const realm = await import('../src/game/realm.ts'),
  party = await import('../src/game/realm-party.ts'),
  store0 = await import('../src/game/store.ts')
type New = typeof store0
const LAUNCH = fromStored(readFileSync(new URL('fixtures/saves/launch/snapyard-3.json', import.meta.url), 'utf8'))
let n = 0
const fresh = async () => (await import(`../src/game/store.ts?rm${n++}`)) as New
const old = async () => (await import(`./worlds-old-store.ts?rm${n++}`)) as unknown as New
const build = (s: New, what: string, isle = 'island') => {
  const { places: _, ...ours } = s.read()
  return s.writePlace(isle, { build: what } as never, ours as never)
}
const islands = (key: string) => JSON.parse(kept.get(key) ?? '{}').places ?? {}
beforeEach(() => {
  clear()
  kept.set('snapyard-3', LAUNCH)
})

test('old and new pages in any order: no island is lost, no world is touched by another', async () => {
  let seed = 7
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
  let saves = 0,
    refused = 0
  for (let round = 0; round < 400; round++) {
    clear()
    if (random() < 0.5) kept.set('snapyard-3', LAUNCH)
    const w = realm.make('Second')
    const tabs = [] as { s: New; isle: string; world: string; built: string[]; old: boolean }[]
    const start = async () => {
      own.clear()
      const isOld = random() < 0.4,
        isle = random() < 0.6 ? 'island' : 'desert',
        world = isOld || random() < 0.5 ? 'first' : w
      if (!isOld) {
        if (!realm.exists(world)) return
        own.set('snapyard-world', world)
      }
      const s = await (isOld ? old() : fresh()),
        was = islands(realm.fileOf(world))[isle]?.build
      tabs.push({ s, isle, world, old: isOld, built: Array.isArray(was) ? [...was] : [] })
    }
    let gone = false
    for (let i = 0; i < 20; i++) {
      if (tabs.length < 3 && random() < 0.3) {
        await start()
        continue
      }
      if (random() < 0.05 && !gone && realm.realms().length > 1) {
        const b = kept.get(realm.fileOf(w))
        if (realm.remove('first')) gone = true
        assert.equal(kept.get(realm.fileOf(w)), b)
        continue
      }
      const t = tabs[Math.floor(random() * tabs.length)]
      if (!t) continue
      t.built.push(`${round}/${i}`)
      const b1 = islands('snapyard-3'),
        b2 = islands(realm.fileOf(w)),
        before = t.world === 'first' ? b1 : b2
      const { places: _, ...ours } = t.s.read()
      const ok = t.s.writePlace(t.isle, { build: [...t.built] } as never, ours as never)
      saves++
      assert.ok(ok)
      const a1 = islands('snapyard-3'),
        a2 = islands(realm.fileOf(w)),
        after = t.world === 'first' ? a1 : a2
      if (t.world === 'first') assert.deepEqual(a2, b2)
      else assert.deepEqual(a1, b1)
      for (const k of Object.keys(before)) if (k !== t.isle) assert.deepEqual(after[k], before[k])
      if (t.s.overtaken) {
        refused++
        assert.deepEqual(after, before)
      } else {
        assert.deepEqual(after[t.isle].build, t.built)
        const was = before[t.isle]?.build
        if (Array.isArray(was))
          assert.ok(
            was.every((x: string) => t.built.includes(x)),
            "another tab's pieces gone",
          )
      }
    }
  }
  assert.ok(saves > 4000 && refused > 200)
})
test('a card or a world file cut short at any character', async () => {
  const id = realm.make('Second')
  own.set('snapyard-world', id)
  const s = await fresh()
  build(s, 'a tower')
  build(s, 'dune', 'desert')
  const all = [...kept]
  for (const key of [`snapyard-card-${id}`, `snapyard-w-${id}`, 'snapyard-card-first']) {
    const text = kept.get(key) ?? '{"at":3}'
    for (let cut = 0; cut < text.length; cut++) {
      kept.clear()
      for (const [k, v] of all) kept.set(k, v)
      own.clear()
      own.set('snapyard-world', id)
      kept.set(key, text.slice(0, cut))
      assert.equal(realm.realms().length, 2, `${key} ${cut}`)
      const p = await fresh()
      assert.equal(p.openHere(), id)
      assert.ok(build(p, 'more'))
      assert.equal(kept.get('snapyard-3'), LAUNCH)
      if (key.startsWith('snapyard-w-') && cut)
        assert.ok(
          [...kept].some(([k, v]) => k.startsWith(`snapyard-w-${id}-unread`) && v === text.slice(0, cut)),
          `cut ${cut} not put aside`,
        )
    }
  }
})
test('a first save cut short, played on from the second world', async () => {
  const id = realm.make('Second')
  own.set('snapyard-world', id)
  for (let cut = 1; cut < LAUNCH.length; cut += 9973) {
    kept.set('snapyard-3', LAUNCH.slice(0, cut))
    for (const k of [...kept.keys()]) if (k.includes('unread')) kept.delete(k)
    const p = await fresh()
    assert.ok(build(p, 'x'))
    assert.ok([...kept].some(([k, v]) => k.startsWith('snapyard-3-unread') && v === LAUNCH.slice(0, cut)))
  }
})
test('odd names', () => {
  const id = realm.make('Second')
  for (const name of [
    '<img src=x onerror=alert(1)>',
    '"}{',
    '\u202Eevil',
    '😀'.repeat(40),
    'x'.repeat(1e6),
    '__proto__',
    'first',
    '\u200b',
    '\u0000',
  ]) {
    assert.ok(realm.rename(id, name))
    assert.equal(realm.realms().length, 2)
    assert.ok(realm.nameOf(id).length > 0 && realm.nameOf(id).length <= 28 * 2)
  }
})
test('a guest saves and reloads: own world, own islands untouched', async () => {
  const id = realm.make('Mine two')
  own.set('snapyard-world', id)
  build(await fresh(), 'my tower')
  const was = [kept.get('snapyard-3'), kept.get(`snapyard-w-${id}`)]
  own.set('snapyard-party-world', JSON.stringify({ id: 'k7m2p9q4r8s3t6v5w2x7', world: 'zzzzzzzzzz', name: 'gone' }))
  const g = await fresh()
  assert.ok(g.write({ ...g.read(), look: { tie: 1 } as never }))
  assert.equal(kept.get(`snapyard-w-${id}`), was[1])
  assert.deepEqual(islands('snapyard-3'), JSON.parse(LAUNCH).places)
  assert.equal((await fresh()).openHere(), id)
})
test('a leader whose party world was deleted between two pages', async () => {
  const id = realm.make('Ours'),
    P = 'k7m2p9q4r8s3t6v5w2x7'
  own.set('snapyard-party-world', JSON.stringify({ id: P, world: id, name: '' }))
  realm.remove(id)
  await party.settle(P, () => {
    throw Error('asked')
  })
  assert.ok(build(store0, 'x'))
  assert.ok(realm.exists(id))
  assert.match(realm.nameOf(id), /^Party, /)
  assert.equal(kept.get('snapyard-3'), LAUNCH)
})
