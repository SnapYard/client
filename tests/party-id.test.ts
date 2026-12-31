// The ids of parties that the game makes up for an invitation to a friend.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isPartyId, PARTY_ID, partyId } from '../src/net/party-id.ts'

test('a party’s id is one that the relay takes, that an invitation can carry, and that is no world’s code', () => {
  const ids = Array.from({ length: 200 }, () => partyId())
  assert.equal(new Set(ids).size, 200)
  // What the relay takes for a party's link, as `relay/parties.ts` has it.
  const link = /const LINK = (\/.+?\/),/.exec(readFileSync('relay/parties.ts', 'utf8'))![1]
  const relay = new RegExp(link.slice(1, -1))
  // What an invitation may carry, as the rules of the accounts have it.
  const rule = JSON.parse(readFileSync('accounts/database.rules.json', 'utf8')).rules.invites.$to.$from.c['.validate']
  const carried = new RegExp(/matches\(\/(.+)\/\)/.exec(rule)![1])
  for (const id of ids) {
    assert.equal(id.length, PARTY_ID)
    assert.ok(relay.test(id) && carried.test(id) && isPartyId(id), id)
  }
  // A world's code is ten letters, from the relay.
  assert.match(readFileSync('relay/rooms.ts', 'utf8'), /do code = Array\.from\(\{ length: 10 \}/)
  assert.ok(!isPartyId('abcdefghij') && !isPartyId('ABCDEFGHIJKLMNOPQRSTUVWX') && !isPartyId('a'.repeat(41)))
})

test('every letter is as likely as another, whatever the dice give', () => {
  // Bytes that would favor the first letters are thrown again.
  let n = 0
  const id = partyId(k => Uint8Array.from({ length: k }, () => [255, 252, 0, 35, 36, 251][n++ % 6]))
  assert.equal(id, 'a9a9a9a9a9a9a9a9a9a9'.replaceAll('a9a9', 'a9a9'))
  assert.match(id, /^(a9a9)+$/)
})
