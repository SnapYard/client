// Signing in, signing out and deleting the account, pressed on the page that has the buttons: the game says that what you have built stays
// on this computer, and it does, to the letter. The only thing about it that is kept is whether somebody is signed in here.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, beforeEach, test } from 'node:test'
import { find, fresh } from './page.ts'
import { clear, kept } from './browser-store.ts'
import { server } from './firebase.ts'
import { allBut, FULL } from './saves-full.ts'

// Vite fills this in when the game is built.
registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!/\/src\/(ui\/friends|game\/connect)\.ts$/.test(url)) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env', "({ BASE_URL: '/' })") }
  },
})
const every = globalThis.setInterval
Object.assign(globalThis, {
  __RECORDED__: [],
  location: { pathname: '/', search: '', href: 'http://localhost/', origin: 'http://localhost', hostname: 'localhost' },
  // Once a second it says where we are. That must not keep the test from ending.
  setInterval: (...a: Parameters<typeof setInterval>) => every(...a).unref(),
})
const { Friends } = await import('../src/game/friends.ts')
const SIGNED = 'snapyard-signed',
  open: { accounts: { stop(): Promise<void> } | null }[] = []
after(async () => {
  for (const f of open) await f.accounts?.stop()
})
beforeEach(() => {
  clear()
  for (const [key, text] of Object.entries(FULL)) kept.set(key, text)
  server.begin()
})
/** Lets a few turns go by, for what waits only for its turn. */
const settle = () => new Promise(done => setTimeout(done, 20))
/** Waits until what changed without a button is shown: the page gathers that for 200 ms. */
const shown = () => new Promise(done => setTimeout(done, 250))
/** The Friends page of the menu, with somebody who has just signed in with Google. */
async function signsIn(name: string) {
  const around = {
      CODE: '',
      ISLAND: { id: 'island', name: 'Green Isle' },
      RELAY: '',
      page: { name: '', game: null },
      sound: { snap() {} },
      together: { named() {} },
      ui: { toast() {}, showFriends() {} },
    },
    friends = new Friends('{}', () => around as never),
    { root } = friends.page,
    press = async (text: string) => {
      const b = find(root, 'button', text)
      assert.ok(b, `there is a button ${text}`)
      b.click()
      await settle()
    }
  open.push(friends as never)
  root.hidden = false
  fresh(root)
  if (name) server.put({ 'people/ann/name': name, [`names/${name.toLowerCase()}`]: { uid: 'ann' } })
  server.put({ '.info/connected': true })
  await press('Sign in with Google')
  for (let i = 0; i < 100 && !server.log.includes('signed in'); i++) await settle()
  server.become('ann')
  await shown()
  return { root, press }
}
const same = () => assert.deepEqual(allBut(kept, SIGNED), allBut(new Map(Object.entries(FULL)), SIGNED))

test('signing in, out, and in as somebody else changes nothing that is kept but the note that somebody is', async () => {
  const { press } = await signsIn('Ann')
  same()
  assert.equal(kept.get(SIGNED), 'yes')
  await press('Account')
  await press('Sign out')
  same()
  assert.equal(kept.get(SIGNED), 'no')
  server.become('bob')
  await shown()
  same()
  assert.equal(kept.get(SIGNED), 'yes')
})
test('Delete my sign-in does as it says: the sign-in is gone, and the islands are still here', async () => {
  const { root, press } = await signsIn('')
  await press('Delete my sign-in')
  assert.ok(!server.log.includes('deleted'), 'it asks first')
  await press('Yes, delete it')
  assert.ok(server.log.includes('deleted'))
  assert.match(root.textContent, /Your sign-in is deleted\. Your islands are still here/)
  same()
  assert.equal(kept.get(SIGNED), 'no')
})
test('Delete my account does too, and says beforehand what stays', async () => {
  const { root, press } = await signsIn('Ann')
  await press('Account')
  await press('Delete my account')
  assert.match(root.textContent, /What you have built stays on this computer/)
  await press('Yes, delete it')
  assert.ok(server.log.includes('deleted'))
  assert.match(root.textContent, /Your account is deleted\. Your islands are still here/)
  same()
  assert.equal(kept.get(SIGNED), 'no')
})
