// Friends in the game, as the page is told of them: a great many changes at once neither stop the game nor fill the page.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, mock, test } from 'node:test'
import { server } from './firebase.ts'
import { click, find, fresh } from './page.ts'

const js = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`,
  STUBS: Record<string, string> = {
    './party.ts': js(`export const band = {}, PARTY = 'p'`),
    './connect.ts': js(`export class Connect { changed() {} arrive() {} }`),
  }
registerHooks({
  resolve: (s, c, next) =>
    c.parentURL?.endsWith('/src/game/friends.ts') && STUBS[s]
      ? { url: STUBS[s], shortCircuit: true, format: 'module' }
      : next(s, c),
  load(url, context, next) {
    const got = next(url, context)
    if (!/\/src\/(ui\/friends|game\/connect)\.ts$/.test(url)) return got
    return {
      ...got,
      source: String(got.source)
        .replaceAll('import.meta.env.BASE_URL', "'/'")
        .replaceAll('import.meta.env.VITE_DISCORD', "'http://127.0.0.1:1'"),
    }
  },
})
const kept = new Map([['snapyard-signed', 'yes']]),
  store = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => kept.delete(k),
  }
Object.assign(globalThis, { localStorage: store, sessionStorage: store })
const { Friends } = await import('../src/game/friends.ts'),
  { Connect } = await import('../src/game/connect.ts')
await import('../src/net/accounts.ts')

const settle = () => new Promise(done => setImmediate(done))
async function pass(ms: number) {
  for (let gone = 0; gone < ms; gone += 50) {
    mock.timers.tick(50)
    await settle()
  }
}
beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000 })
  server.begin()
})
/** The game with its Friends page in a window, which is open or not. */
async function game(open: boolean) {
  const said: string[] = [],
    around = {
      CODE: '',
      ISLAND: { id: 'island', name: 'Green Isle' },
      RELAY: '',
      page: { name: '', game: null },
      sound: { snap: () => said.push('snap') },
      together: { named() {} },
      ui: { toast: (t: string) => said.push(t) },
    },
    f = new Friends('{}', () => around as never),
    box = document.createElement('dialog')
  box.append(f.page.root)
  fresh(box)
  f.page.root.hidden = false
  box.open = open
  let draws = 0
  const draw = f.page.draw.bind(f.page)
  f.page.draw = again => {
    draws++
    draw(again)
  }
  await settle()
  await settle()
  return { f, box, said, draws: () => draws }
}
const connect = () => {
  server.become('ann')
  server.put({ '.info/connected': true })
}
const crowd = (n: number) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, i) => [
      [`people/u${i}/name`, `Asker${i}`],
      [`requests/ann/u${i}`, i + 1],
    ]).flat(),
  )

test('a crowd that asks while the page is closed is not drawn, and is there when it is opened', async () => {
  const { f, box, said, draws } = await game(false)
  server.put({ 'people/ann/name': 'Ann' })
  connect()
  await pass(500)
  for (const [path, v] of Object.entries(crowd(300))) server.put({ [path]: v })
  await pass(1000)
  assert.equal(draws(), 0)
  assert.equal(f.page.badge.textContent, '30')
  assert.ok(said.length <= 4, `${said.length} messages and sounds`)
  box.open = true
  f.page.draw()
  assert.equal(f.page.root.querySelectorAll('li').length, 30)
})
test('with the page open many changes are drawn together', async () => {
  const { f, draws } = await game(true)
  server.put({ 'people/ann/name': 'Ann' })
  connect()
  await pass(500)
  const before = draws()
  for (const [path, v] of Object.entries(crowd(300))) server.put({ [path]: v })
  await pass(400)
  assert.ok(draws() - before <= 2, `drawn ${draws() - before} times`)
  assert.equal(f.page.root.querySelectorAll('li').length, 30)
})
test('what the player did is shown at once', async () => {
  const { f } = await game(true)
  server.put({ 'people/ann/name': 'Ann', ...crowd(1) })
  connect()
  await pass(500)
  click(find(f.page.root, 'button', 'Accept'))
  for (let i = 0; i < 5; i++) await settle()
  assert.match(f.page.root.textContent, /You and Asker0 are friends/)
  assert.doesNotMatch(f.page.root.textContent, /Wants to be friends/)
})
test('friends that cannot be reached are said to be so after ten seconds, until they can', async () => {
  const { f } = await game(true)
  server.put({ 'people/ann/name': 'Ann' })
  // Signed in, but the database never answers.
  const wait = { phase: 'wait', connected: false, name: '', hidden: false, friends: [], requests: [], sent: [] },
    social = { ...wait, blocked: [], invites: [] } as never as Parameters<typeof f.page.show>[0]
  f.page.show(social)
  await pass(9000)
  assert.equal(f.page.root.textContent, 'One moment')
  await pass(1500)
  assert.match(f.page.root.textContent, /can’t be reached right now.*play on your own, and links to a friend’s game/)
  assert.ok(find(f.page.root, 'button', 'Sign out'))
  f.page.show({ ...social, phase: 'in', name: 'Ann', connected: true })
  assert.doesNotMatch(f.page.root.textContent, /reached/)
  f.page.show(social)
  assert.equal(f.page.root.textContent, 'One moment', 'and it has its time again')
})
test('an invitation to a new party that fails is said to have failed', async () => {
  const said: string[] = [],
    ask = Object.getOwnPropertyDescriptor(Friends.prototype, 'askAhead')!.value as (this: unknown) => Promise<void>
  kept.set('snapyard-party-ask', JSON.stringify({ id: 'p', uid: 'bo' }))
  await ask.call({
    accounts: {},
    social: { phase: 'in', friends: [{ uid: 'bo', name: 'Bo' }] },
    around: () => ({ page: { game: {} }, ui: { toast: (t: string) => said.push(t) } }),
    invite: () => Promise.reject(Error('refused')),
  })
  assert.deepEqual(said, ['Your friend could not be invited. Try again from Friends'])
})
test('an account that never had Discord can be deleted while the bot is down, and one that has cannot', async () => {
  const leave = (standing: object | null, phase = 'in') =>
    Connect.prototype.leave.call({ ask: () => Promise.reject(Error('down')), cards: { standing }, phase } as never)
  assert.equal(await leave({ connected: false }), '')
  assert.equal(await leave(null, 'naming'), '')
  assert.match(await leave({ connected: true }), /nothing was deleted/)
  assert.match(await leave(null), /nothing was deleted/)
})
