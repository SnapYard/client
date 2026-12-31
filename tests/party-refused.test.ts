// A page that its party's leader does not let in, as one of another version: it goes, so that the others never have to wait for it to lead.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import './page.ts'
import { joinParty } from '../src/net/party.ts'
import { open } from '../src/net/relay.ts'
import { relay, until } from './relays.ts'

const LINK = 'k7m2p9q4r8s3t6v5w2x7y4z9'
Object.assign(globalThis, {
  location: {
    pathname: '/',
    search: `?party=${LINK}&island=island`,
    href: 'http://localhost/',
    origin: 'http://localhost',
  },
})
registerHooks({
  resolve: (s, c, next) =>
    s === './store.ts' && c.parentURL?.endsWith('/src/game/party.ts')
      ? {
          url: `data:text/javascript,${encodeURIComponent("export const browserName = () => 'browser-2'")}`,
          shortCircuit: true,
          format: 'module',
        }
      : next(s, c),
})
const { reach } = await import('../src/game/party.ts')

test('a member whom the leader does not let in is not waited for when the leader leaves', async t => {
  const { r, url } = await relay(t),
    leader = await joinParty(url, LINK, 'island', 'browser-1'),
    { door } = await open(url, 'island', { party: LINK, seat: leader.key }),
    refused = reach(url, async wire => {
      wire.close()
      throw new Error('Your game and theirs are different versions. Reload the page, both of you')
    })
  refused.catch(() => {})
  await until(() => [...r.parties['links'].values()][0]?.[0].members.length === 2, 'the second to come')
  const third = await joinParty(url, LINK, 'island', 'browser-3')
  t.after(() => {
    third.leave()
    door.close()
  })
  // The page waits a moment first, in case the party is only just going on.
  await assert.rejects(refused, /different versions/)
  leader.leave()
  await until(() => third.state.lead !== leader.state.me, 'another leader')
  await until(() => third.state.lead === third.state.me, 'the third to lead', 3000)
})
