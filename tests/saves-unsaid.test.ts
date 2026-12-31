// Where a save does not work, whoever it was for is told, and the page does not load again over what is only on it.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { game, kept, page, storage } from './saves-page.ts'

const went: string[] = []
registerHooks({
  resolve: (s, c, next) =>
    /(^\.{1,2}|\/game)\/party\.ts$/.test(s) && !c.parentURL?.includes('/src/net/')
      ? {
          url: `data:text/javascript,${encodeURIComponent(`
            export const PARTY = null, PATIENCE = 90, seeking = () => {}, reach = () => {}
            export let band = null
            export const bands = b => (band = b)`)}`,
          shortCircuit: true,
          format: 'module',
        }
      : next(s, c),
  load(url, context, next) {
    const got = next(url, context)
    if (!/\/src\/(ui\/friends|game\/connect)\.ts$/.test(url)) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env', "({ BASE_URL: '/' })") }
  },
})
await game()
const { Game } = await import('../src/game/game.ts'),
  { Runs } = await import('../src/game/runs.ts'),
  { Friends } = await import('../src/game/friends.ts'),
  party = (await import('../src/game/party.ts')) as unknown as { bands(b: unknown): void }
Object.assign(globalThis, {
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: {
    pathname: '/',
    search: '',
    origin: 'http://localhost',
    get href() {
      return 'http://localhost/'
    },
    set href(to: string) {
      went.push(to)
    },
    reload: () => void went.push('reload'),
  },
})
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  page.said.length = went.length = 0
  party.bands(null)
})

test('a best time that could not be kept is not called one that was', () => {
  const runs = new Runs({ gates: { write() {} } } as never) as unknown as { record(c: object, time: number): string },
    course = { spec: { name: 'Run' } }
  assert.equal(runs.record(course, 50), 'First time on the board')
  storage.room = 0
  for (const time of [45, 60]) assert.match(runs.record(course, time), /could not keep/, `${time} s`)
})
test('a party is not started over an island that could not be saved', async () => {
  const start = (save: boolean) =>
    (Friends.prototype as unknown as { party(uid: string): Promise<string> }).party.call(
      {
        accounts: {},
        around: () => ({ ISLAND: { id: 'island' }, page: { game: { save: () => save, together: {} } } }),
      } as never,
      'bo',
    )
  assert.equal(await start(true), '')
  assert.equal(went.length, 1)
  assert.match(await start(false), /could not save this island, so a party/)
  assert.equal(went.length, 1, 'the page does not load again')
})
test('a party’s leader is not taken to another island over one that could not be saved, as somebody alone is not', () => {
  for (const together of [false, true]) {
    const asked: string[] = []
    party.bands(together ? { take: async (to: string) => !!asked.push(to) } : null)
    page.said.length = 0
    Game.prototype.travel.call(
      { driver: { leave() {} }, save: () => false, kept: Game.prototype.kept } as never,
      'desert',
    )
    assert.deepEqual([asked, went], [[], []], together ? 'in a party' : 'alone')
    assert.match(page.said.join(), together ? /your party can’t change island/ : /you can’t leave it/)
  }
})
