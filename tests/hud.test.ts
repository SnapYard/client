import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Battle, Fighter } from '../src/core/battle.ts'
import type { PerspectiveCamera } from 'three'
import { fresh } from './page.ts'

const { HEROES } = await import('../src/core/heroes.ts'),
  { BattleHud } = await import('../src/ui/battle.ts')

/** A battle that somebody has just finished, with nothing to simulate. */
function finished() {
  const heroes = HEROES.map((hero, side) => ({
    hero,
    side,
    player: side < 2 ? side : null,
    flags: 0,
    beaten: 0,
    saved: 0,
    coins: 0,
    health: 100,
    max: 100,
    down: false,
    help: 0,
    wait: [0, 0],
    until: {},
    intent: {},
  }))
  const b = {
      phase: 'won',
      contest: null as object | null,
      heroes,
      foes: [],
      names: ['Ann', 'Bob', 'Cat', 'Dan'],
      sites: [],
      round: 12,
      level: 'normal',
      spec: { waves: 12 },
      me: 0,
      left: 0,
      enemies: 0,
      time: 0,
      on: () => false,
      fallen: () => null,
      bars: () => null,
    },
    hud = new BattleHud('forest')
  // The skills need a real battle, and are not what is tested here.
  Object.assign(hud, { mine: { root: {}, show() {} }, flag: { marks: [], show() {} } })
  fresh(hud.root)
  const show = (phase: string) => {
    b.phase = phase
    hud.show(
      b as unknown as Battle,
      heroes[0] as unknown as Fighter,
      null as unknown as PerspectiveCamera,
      {
        guest: false,
        opening: false,
        open: false,
      } as Parameters<typeof hud.show>[3],
    )
  }
  return { b, heroes, show, card: () => hud.root.querySelector('.matchcard')!.textContent }
}

test('fighting again and winning again shows the new results', () => {
  const { heroes, show, card } = finished()
  heroes[0].beaten = 17
  show('won')
  assert.match(card(), /17 beaten/)
  show('rest')
  show('wave')
  heroes[0].beaten = 99
  show('won')
  assert.match(card(), /99 beaten/)
  assert.doesNotMatch(card(), /17 beaten/)
})
test('losing capture the flag twice names whoever won the second time', () => {
  const { b, heroes, show, card } = finished(),
    contest = {
      winner: heroes[1],
      get order() {
        return [...heroes].sort((p, q) => q.flags - p.flags)
      },
    }
  b.contest = contest
  b.round = 0
  heroes[1].flags = 3
  show('lost')
  assert.match(card(), /Bob wins/)
  show('play')
  heroes[1].flags = 0
  heroes[2].flags = 5
  contest.winner = heroes[2]
  show('lost')
  assert.match(card(), /Cat wins/)
})
