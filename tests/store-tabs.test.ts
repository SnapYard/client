// Several tabs of one browser, in any order that people open, play in, reload and close them: nothing that somebody built and
// saved may go, and nobody may be told that another tab is ahead when none is. Another seed: SEED=7 before the command.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { given, taken } from './browser.ts'

const SAVE = 'snapyard-3',
  kept = new Map<string, string>()
let full = false,
  session = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => given(kept.get(k)),
    setItem(k: string, v: string) {
      if (full) throw Error('full')
      kept.set(k, taken(v))
    },
    removeItem: (k: string) => kept.delete(k),
    key: (i: number) => [...kept.keys()][i] ?? null,
    get length() {
      return kept.size
    },
  },
  // What only one tab keeps. The tests that have several swap it, as they go from one to the other.
  sessionStorage: {
    getItem: (k: string) => session.get(k) ?? null,
    setItem: (k: string, v: string) => void session.set(k, v),
    removeItem: (k: string) => session.delete(k),
  },
})
type Store = typeof import('../src/game/store.ts')
type Isle = 'island' | 'desert'
/** What stands on an island is the list of everything that was ever built there, by the tab and the moment. */
const there = (isle: Isle): string[] => JSON.parse(kept.get(SAVE) ?? '{}').places?.[isle]?.build ?? []
let opened = 0
/** A page of the game, with its own copy of the store. It saves as `Game.save` does. */
async function open(isle: Isle) {
  const own = (await import(`../src/game/store.ts?tabs${opened++}`)) as Store,
    t = {
      own,
      isle,
      name: `tab ${opened}`,
      built: [...there(isle)],
      idle: true,
      play() {
        t.built.push(`${t.name}, ${t.built.length}`)
        t.idle = false
      },
      save() {
        const ok = own.writePlace(isle, { build: t.built } as never, { world: isle, slots: [] } as never, t.idle)
        t.idle ||= ok
        return ok
      },
    }
  return t
}
type Tab = Awaited<ReturnType<typeof open>>

/** Saves, and says what went wrong with it. */
function fault(t: Tab) {
  const other = t.isle === 'island' ? 'desert' : 'island',
    before = there(t.isle),
    beyond = there(other),
    { idle } = t,
    ok = t.save(),
    after = there(t.isle),
    newer = before.some(b => !t.built.includes(b))
  if (before.some(b => !after.includes(b) && !t.built.includes(b))) return 'what another tab built is gone'
  if (there(other).join() !== beyond.join()) return 'another island has changed'
  if (!ok || idle) return ''
  if (t.own.overtaken && !newer) return 'it is not saved, and no other tab is ahead'
  if (!t.own.overtaken && t.built.some(b => !after.includes(b))) return 'it is not saved, and nobody is told'
  return ''
}

test('three tabs on a first visit: whoever plays is saved, whatever the two that only look do', async () => {
  kept.clear()
  session.clear()
  const [a, b, c] = [await open('island'), await open('island'), await open('island')]
  assert.ok(a.save()) // closed at its menu
  b.play()
  assert.equal(fault(b), '')
  assert.ok(c.save()) // closed at its menu, last of all
  assert.deepEqual(there('island'), b.built)
  // Reloaded, and to another island and back in the same tab.
  const again = await open('island')
  again.play()
  assert.equal(fault(again), '')
  const away = await open('desert')
  away.play()
  assert.equal(fault(away), '')
  const back = await open('island')
  assert.deepEqual(back.built, again.built)
  back.play()
  assert.equal(fault(back), '')
  assert.deepEqual([there('island'), there('desert')], [back.built, away.built])
})

test('up to three tabs in any order lose nothing, and none is refused without cause', async () => {
  let seed = Number(process.env.SEED ?? 1)
  const from = seed,
    random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
  for (let round = 0; round < 300; round++) {
    kept.clear()
    session.clear()
    // Nothing yet, or what an older version saved, which has no stamp.
    if (random() < 0.3) kept.set(SAVE, JSON.stringify({ places: { island: { build: ['long ago'] } } }))
    const tabs = [await open('island')],
      log = [`${tabs[0].name} opens island`],
      saves = (t: Tab, how: string) => {
        log.push(`${t.name} ${how}`)
        assert.equal(fault(t), '', `SEED=${from}, round ${round}: ${log.join('; ')}`)
      },
      opens = async (isle: Isle) => {
        const t = await open(isle)
        tabs.push(t)
        log.push(`${t.name} opens ${isle}`)
      }
    for (let i = 0; i < 14; i++) {
      const t = tabs[Math.floor(random() * tabs.length)],
        what = random()
      if (!t || (what < 0.2 && tabs.length < 3)) await opens(random() < 0.8 ? 'island' : 'desert')
      else if (what < 0.5) {
        t.play()
        log.push(`${t.name} builds`)
        if (random() < 0.8) saves(t, 'saves')
      } else if (what < 0.6) saves(t, 'saves')
      else if (what < 0.68) {
        full = true
        saves(t, 'finds no room')
        full = false
      } else {
        saves(t, 'closes')
        tabs.splice(tabs.indexOf(t), 1)
        // A reload, or a journey in the same tab.
        if (what > 0.9) await opens(random() < 0.6 ? t.isle : 'desert')
      }
    }
  }
})

/** Every island of every world, as it is kept, and what belongs to the player in all of them. */
function everything() {
  const all: Record<string, string[]> = {}
  for (const [key, text] of kept) {
    const world = key === SAVE ? 'first' : /^snapyard-w-([a-z0-9]{10})$/.exec(key)?.[1]
    if (!world) continue
    const { places } = JSON.parse(text) as { places?: Record<string, { build: string[] }> }
    for (const [isle, place] of Object.entries(places ?? {})) all[`${world} ${isle}`] = place.build
  }
  return all
}
test('tabs in different worlds, that switch, make and delete them, with and without room: each save goes to its own', async () => {
  const realm = await import('../src/game/realm.ts')
  let seed = Number(process.env.SEED ?? 1)
  const from = seed,
    random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32,
    any = <T>(all: T[]) => all[Math.floor(random() * all.length)],
    seen: Record<string, number> = {}
  for (let round = 0; round < 300; round++) {
    kept.clear()
    if (random() < 0.3) kept.set(SAVE, JSON.stringify({ places: { island: { build: ['long ago'] } } }))
    while (random() < 0.6 && realm.make('One before'));
    const log: string[] = [],
      deleted = new Set<string>(),
      says = (what: string) => `SEED=${from}, round ${round}: ${log.join('; ')}: ${what}`,
      count = (what: string) => (seen[what] = (seen[what] ?? 0) + 1),
      start = async (isle: Isle, its: Map<string, string>, party = '') => {
        session = its
        const t = Object.assign(await open(isle), { its })
        if (party) t.own.openRealm(party, 'Party')
        const world = t.own.openHere()
        t.built = [...(everything()[`${world} ${isle}`] ?? [])]
        log.push(`${t.name} opens ${isle} in ${world}`)
        return { ...t, t, world }
      },
      tabs = [await start('island', new Map())],
      saves = (tab: (typeof tabs)[number], how: string) => {
        log.push(`${tab.t.name} ${how}`)
        session = tab.its
        const { t, world } = tab,
          at = `${world} ${t.isle}`,
          before = everything(),
          { idle } = t,
          first = kept.get(SAVE),
          ok = t.save(),
          after = everything(),
          others = (all: object) => Object.entries(all).filter(([k]) => k !== at)
        assert.deepEqual(others(after), others(before), says('another island or world has changed'))
        // The first save of all leaves the bar there, which is the player's in every world.
        if (world !== 'first' && first !== undefined) {
          const { places } = JSON.parse(first) as { places?: object }
          assert.equal(JSON.stringify(JSON.parse(kept.get(SAVE)!).places), JSON.stringify(places), says('the first'))
        }
        const was = before[at] ?? [],
          now = after[at] ?? []
        if (deleted.has(world)) {
          count('told of a deleted world')
          assert.ok(!now.length && !realm.exists(world), says('it is back'))
          assert.ok(world === 'first' || ![...kept.keys()].some(k => k.includes(world)), says('it is written again'))
          if (ok) assert.ok(t.own.overtaken && t.own.notSaved() === t.own.DELETED, says('nobody is told'))
          return
        }
        assert.ok(!was.some(b => !now.includes(b) && !t.built.includes(b)), says('what another tab built is gone'))
        if (!ok) count('no room')
        if (!ok || idle) return
        const newer = was.some(b => !t.built.includes(b))
        assert.ok(!t.own.overtaken || newer, says('it is not saved, and no other tab is ahead'))
        if (t.own.overtaken) count('overtaken')
        else assert.ok(!t.built.some(b => !now.includes(b)), says('it is not saved, and nobody is told'))
      }
    for (let i = 0; i < 24; i++) {
      const tab = any(tabs),
        what = random()
      if (!tab || (what < 0.12 && tabs.length < 3))
        tabs.push(await start(any(['island', 'island', 'desert']), new Map()))
      else if (what < 0.45) {
        tab.t.play()
        if (random() < 0.8) saves(tab, 'builds and saves')
      } else if (what < 0.52) saves(tab, 'saves')
      else if (what < 0.6) {
        full = true
        saves(tab, 'finds no room')
        full = false
      } else if (what < 0.68) {
        saves(tab, 'closes')
        tabs.splice(tabs.indexOf(tab), 1)
      } else if (what < 0.84) {
        // To another world, or a new one, or a party's new one when there may be no room for it.
        saves(tab, 'leaves')
        session = tab.its
        const party = random() < 0.25
        full = party && random() < 0.5
        const id = random() < 0.4 || party ? realm.make('New', party) : any(realm.realms()).id
        full = false
        if (!id) count('no more worlds')
        else if (!party) realm.choose(id)
        if (party) count('a party’s world')
        tabs.splice(tabs.indexOf(tab), 1, await start(any(['island', 'desert']), tab.its, party ? id : ''))
      } else if (what < 0.94) {
        const { id } = any(realm.realms()),
          before = everything(),
          all = realm.realms().length
        full = random() < 0.3
        const gone = realm.remove(id)
        full = false
        log.push(`${gone ? '' : 'not '}deleted ${id}`)
        assert.ok(gone || all === 1 || id === 'first', says('it could not be deleted'))
        if (gone) {
          count(id === 'first' ? 'the first deleted' : 'deleted')
          deleted.add(id)
          assert.ok(
            ![...kept.keys()].some(k => k.includes(id) && k !== 'snapyard-card-first'),
            says('something is left'),
          )
        }
        const stays = Object.entries(before).filter(([k]) => !gone || !k.startsWith(id))
        assert.deepEqual(Object.entries(everything()), stays, says('it took something else along'))
        assert.ok(realm.realms().length >= 1)
      } else realm.rename(any(realm.realms()).id, 'Another name')
    }
  }
  // It has been everywhere that it should.
  for (const what of [
    'told of a deleted world',
    'no room',
    'overtaken',
    'no more worlds',
    'a party’s world',
    'the first deleted',
    'deleted',
  ])
    assert.ok(seen[what] > 20, `${what}: ${seen[what]}`)
})
