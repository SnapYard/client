// What a host tells of a battle or a siege, when that host is no honest one: words that nobody knows, and things that cannot be. A guest's
// page hears it without a fault, because one in the middle of a frame leaves the picture standing still.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import './page.ts'
import { Arena, type ArenaCue } from '../src/audio/arena.ts'
import type { Battle, Fighter } from '../src/core/battle.ts'
import { HOWS } from '../src/core/battle/fighter.ts'
import { FLAG_EVENTS } from '../src/core/contest.ts'
import { HEROES, RAIDERS } from '../src/core/heroes.ts'
import { FOES } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BattleGuest } from '../src/net/battle-guest.ts'
import { hearTale, sayFight, type Fight, type Tale } from '../src/net/battle.ts'
import { hearMatch, MatchHost } from '../src/net/match.ts'

// A fighter leads to the whole world, so none is given to assert.equal: that would write all of it out.
await RAPIER.init()
Object.assign(document, { hidden: false })
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const sound = Object.fromEntries(['bell', 'swing', 'bolt', 'twang', 'crack', 'tick', 'thud', 'boom', 'clang', 'scatter', 'chord', 'flap', 'roar', 'harpoons', 'horn'].map(k => [k, no]))
  export const ui = { toast: no, hush: no, matchOn: no }, music = null, tags = { health: no }
  export const fray = { landed: no, sting: no, show: no, advise: no }
`)}`
registerHooks({
  resolve: (s, c, next) =>
    s === './page.ts' && c.parentURL?.includes('/src/game/')
      ? { url: stub, shortCircuit: true, format: 'module' }
      : next(s, c),
})
const { News } = await import('../src/game/news.ts'),
  { sound } = (await import(stub)) as { sound: { own(cue: ArenaCue, gain?: number): boolean } }

/** The arena's sounds, as if their recording had come. */
function arena() {
  const node = () => ({ gain: {}, playbackRate: {}, connect: (to: unknown) => to, start() {} }),
    ctx = { state: 'running', createBufferSource: node, createGain: node }
  return Object.assign(new Arena(), { ctx, out: {}, sheet: {} }) as Arena
}
/** A battle on a host's computer, and the copy of it that a guest follows, which hears what the host is made to say. */
function visit(island: string) {
  const own = new Sim(RAPIER, new Terrain(island)).battle!,
    sim = new Sim(RAPIER, new Terrain(island)),
    guest = new BattleGuest(sim, 1),
    b = sim.battle!
  own.join(1, 'Bo')
  const says = (change: (s: Fight) => void = () => {}) => {
    const s = sayFight(own, true)
    change(s)
    guest.start(s, null)
  }
  says()
  const foe = b.fighter(1, b.of(1)!.pos.clone())
  foe.foe = FOES.goblin
  b.foes.push(foe)
  const find = (id: number) => [...b.heroes, ...b.foes, b.gate, b.beacon, b.maker].find(f => f?.id === id) ?? undefined,
    tell = (n: object) => hearTale(b, n as Tale, find)
  return { b, foe, says, tell, hero: b.heroes.find(h => h.player === null)!, me: b.of(1)! }
}
/** Shows what has happened, as a frame of the game does. */
function shows(b: Battle, me: Fighter) {
  const no = () => {},
    news = new News({
      sim: { battle: b, character: { teleport: no }, terrain: { heightAt: () => 0 } },
      fighting: { me, on: false },
      war: { slash: no, update: no, castle: { built: no, smash: no }, foes: { burst: no } },
      effects: { sparks: no, puff: no, mote: no },
      stage: {},
      together: { guest: {} },
      target: {},
      clock: 100,
    } as never)
  sound.own = (cue, gain) => arena().play(cue, gain)
  return () => news.update(1 / 60)
}

test('a sound that is not there is not played, and stops nothing', () => {
  const a = arena()
  assert.equal(a.play('hit'), true)
  for (const cue of ['nothing', 'toString', '__proto__', '', undefined])
    assert.equal(a.play(cue as ArenaCue), false, String(cue))
})
test('of what has happened only words that the game itself has are heard', () => {
  const { tell, hero, foe } = visit('beacon-keep'),
    at = [0, 0, 0],
    hit = (how: unknown) => tell({ type: 'hit', who: foe.id, by: hero.id, at, amount: 5, how }),
    skill = (s: unknown) => tell({ type: 'skill', who: hero.id, skill: s, at }),
    flag = (what: unknown) => tell({ type: 'flag', who: null, what, at })
  for (const strange of ['made-up', 'toString', '__proto__', '', 7, null])
    for (const hears of [hit, skill, flag]) assert.ok(!hears(strange), String(strange))
  for (const how of HOWS) assert.equal((hit(how) as { how: string } | null)?.how, how)
  for (const what of FLAG_EVENTS) assert.equal((flag(what) as { what: string }).what, what)
  for (const h of [...HEROES, ...RAIDERS])
    for (const s of [...h.skills.map(s => s.id), ...(h.shield ? ['shield'] : [])])
      assert.equal((skill(s) as { skill: string }).skill, s)
})
test('only a foe cracks or is new, and only a hero or a foe swings', () => {
  const { b, tell, hero, foe } = visit('beacon-keep')
  for (const type of ['crack', 'fresh']) {
    assert.ok(tell({ type, who: foe.id }), type)
    for (const f of [hero, b.gate!, b.maker]) assert.ok(!tell({ type, who: f.id }), type)
  }
  for (const f of [hero, foe]) assert.ok(tell({ type: 'swing', who: f.id }))
  for (const f of [b.gate!, b.beacon!, b.maker]) assert.ok(!tell({ type: 'swing', who: f.id }))
})
for (const island of ['beacon-keep', 'four-forts'])
  test(`${island}: whatever a host tells of, about whomever, the frame goes on`, () => {
    const { b, me, hero, foe, tell } = visit(island),
      show = shows(b, me),
      at = [0, 100, 0],
      wrong = new Set<string>()
    for (const type of 'swing shoot dodge draw hit built ladder flag back crack fresh fall rise skill boom'.split(' '))
      for (const who of [me, hero, foe, b.gate, b.beacon, b.maker, null])
        for (const by of [me, null])
          for (const word of ['made-up', ...HOWS, ...FLAG_EVENTS, 'grapple', 'shield', 'smoke']) {
            const said = { how: word, skill: word, what: word, site: 0, amount: 40, r: 9 },
              n = tell({ type, who: who?.id, by: by?.id, at, ...said })
            if (n) b.news.push(n)
            try {
              show()
            } catch (e) {
              wrong.add(`${type}: ${(e as Error).message}`)
              b.news.length = 0
            }
          }
    assert.deepEqual([...wrong], [])
  })
test('a battle against the horde is never in the part that only players against each other have', () => {
  const { b, me, says } = visit('beacon-keep'),
    show = shows(b, me)
  says(s => (s.g[0] = 1))
  assert.equal(b.phase, 'rest')
  says(s => (s.g[0] = 3))
  assert.equal(b.phase, 'rest')
  show()
  const forts = visit('four-forts')
  forts.says(s => (s.g[0] = 3))
  assert.equal(forts.b.phase, 'play')
  shows(forts.b, forts.me)()
})
test('a hero flies on a line only to somewhere, and has a shield up only if they have one', () => {
  const { b, says } = visit('beacon-keep'),
    [LASTS, DEED] = [23, 36],
    flier = b.heroes.findIndex(h => h.hero!.id === 'berserker'),
    wizard = b.heroes.findIndex(h => h.hero!.id === 'wizard'),
    doing = (more: number[]) =>
      says(s => {
        s.g[0] = 2
        s.h[flier] = [...s.h[flier].slice(0, DEED), 4, 0, 0, ...more]
        for (const n of [flier, wizard]) s.h[n][LASTS + 12] = 200
      })
  assert.ok(b.of(1) !== b.heroes[flier])
  assert.ok(b.of(1) !== b.heroes[wizard])
  doing([100, 200, 300])
  assert.equal(b.heroes[flier].deed?.do, 'grapple')
  assert.deepEqual(b.heroes[flier].deed?.to?.toArray(), [1, 2, 3])
  b.heroes[flier].deed = null
  doing([])
  assert.equal(b.heroes[flier].deed, null)
  assert.ok(!b.on(b.heroes[flier], 'shield'))
  assert.ok(b.on(b.heroes[wizard], 'shield'))
})
test('a host that gives everybody’s hero to nobody does not leave a guest without one', () => {
  const { b, me, says } = visit('beacon-keep')
  says(s => s.h.forEach(row => (row[17] = -1)))
  assert.ok(b.of(1) === me)
  says(s => (s.h = []))
  assert.ok(b.of(1) === me)
  // The owner does say which is ours.
  const other = b.heroes.findIndex(h => h !== me && h.player === null)
  says(s => s.h.forEach((row, i) => (row[17] = i === other ? 1 : -1)))
  assert.ok(b.of(1) === b.heroes[other])
  assert.equal(me.player, null)
})
test('nobody has won a number of rounds that cannot be written down', () => {
  const own = new Sim(RAPIER, new Terrain('siege-isles')),
    sim = new Sim(RAPIER, new Terrain('siege-isles')),
    host = new MatchHost(own),
    hears = (wins: number) => {
      const s = host.say('Ann')
      s.p[1][3] = wins
      hearMatch(sim, s)
      return sim.match!.places[1].wins
    }
  for (const wins of [0, 1, 2]) assert.equal(hears(wins), wins)
  for (const wins of [-1, 1e9, 0.5]) {
    const n = hears(wins)
    assert.ok(Number.isInteger(n) && n >= 0 && n < 100, `${wins} is ${n}`)
  }
})
