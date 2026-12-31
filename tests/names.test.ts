import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { nameTrouble } from '../src/net/names.ts'

test('usernames are letters, numbers, - and _, and pose as nobody', () => {
  for (const n of ['Ann', 'brick_lord-9', 'A234567890123456']) assert.equal(nameTrouble(n), '', n)
  for (const n of [
    'ab',
    '9lives',
    '_ann',
    'a b c',
    'Zoë',
    'a.b.c',
    'A2345678901234567',
    'ADMIN',
    'Snapyard_help',
    'Bot',
    'Snap-yard',
    'Real_Snap_Yard',
    'The_Adm1n',
    'Adrnin_Adm1n',
    'Moderators',
    'Mods',
    'Official_Ann',
    'Yard_Staff',
  ])
    assert.notEqual(nameTrouble(n), '', n)
})
test('the rules that guard names refuse the same ones as the page', () => {
  const rule: string = JSON.parse(readFileSync('accounts/database.rules.json', 'utf8')).rules.people.$uid.name[
    '.validate'
  ]
  const all = [...rule.matchAll(/matches\(\/(.+?)\/(i?)\)/g)].map(m => new RegExp(m[1], m[2]))
  assert.equal(all.length, 3, 'what a name is made of, and the two lists of what it may not be')
  const [made, ...barred] = all
  for (const n of [
    'Ann',
    'brick_lord-9',
    'ADMIN',
    'Snap-yard',
    'The_Adm1n',
    'Mods',
    'Modest',
    'Yard_Staff',
    'Botany',
    'Systematic',
  ])
    assert.equal(made.test(n) && !barred.some(b => b.test(n)), nameTrouble(n) === '', n)
})
