// The window with the kept forts: what it asks before anything is lost, and its keys.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { click, find, fresh, press } from './page.ts'
import type { KeptFort } from '../src/core/kept-fort.ts'
import { FROG } from '../src/core/siege.ts'

const { FortsWindow } = await import('../src/ui/forts.ts')
const part = (def: string) => ({ def, color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] }),
  fort = { parts: [part(FROG), part('brick-2x4'), part('brick-2x4')], edges: [], at: 1 } as unknown as KeptFort

function open(built: boolean, places: (KeptFort | 'unknown' | null)[] = [fort, null, 'unknown']) {
  const did: string[] = [],
    w = new FortsWindow({
      keep: n => did.push(`keep ${n}`),
      bring: n => did.push(`bring ${n}`),
      close: () => did.push('close'),
      picture: () => null,
    })
  fresh(w.root)
  w.open(places, built)
  const row = (n: number) => w.root.querySelectorAll('li')[n]
  return { w, did, row, digit: (n: number, shiftKey = false) => press(`${n}`, { code: `Digit${n}`, shiftKey }) }
}
/** The touch that opened a window presses nothing in it, so clicks wait for that to be over. */
const later = (t: { mock: typeof test.mock }) => {
  let now = 1000
  t.mock.method(performance, 'now', () => (now += 1000))
}

test('each place says what is in it and what can be done with it', () => {
  const { row } = open(false),
    names = (n: number) => [...row(n).querySelectorAll('button')].map(b => b.querySelector('span')!.textContent)
  assert.match(row(0).textContent, /Fort 1.*2 pieces, 16 coins/)
  assert.deepEqual([names(0), names(1), names(2)], [['Bring back', 'Replace'], ['Keep here'], ['Replace']])
  assert.match(row(1).textContent, /Empty/)
})
test('nothing is asked where nothing is lost', t => {
  later(t)
  const { did, row, digit } = open(false)
  click(find(row(0), 'button', 'Bring back'))
  click(find(row(1), 'button', 'Keep here'))
  digit(1)
  digit(2, true)
  digit(2)
  digit(3)
  assert.deepEqual(
    did,
    ['bring 0', 'keep 1', 'bring 0', 'keep 1'],
    'and an empty or strange place has nothing to bring',
  )
})
test('replacing a fort, and taking down what stands, are asked first', t => {
  later(t)
  const { did, row, digit, w } = open(true)
  digit(1)
  assert.match(row(0).textContent, /Take down what stands there\?/)
  press('Escape')
  assert.deepEqual([did, w.root.querySelector('.yes')], [[], null], 'Escape is no')
  click(find(row(0), 'button', 'Replace'))
  assert.match(row(0).textContent, /Replace Fort 1\?/)
  click(find(row(0), 'button', 'Cancel'))
  digit(3, true)
  digit(1)
  assert.deepEqual(did, [], 'one question at a time')
  press('Enter')
  assert.deepEqual(did, ['keep 2'])
  w.open([fort, null, null], true)
  digit(1)
  press('Enter')
  assert.deepEqual(did, ['keep 2', 'bring 0'])
})
test('Escape and P close it, and no key gets through to the game', () => {
  const { did } = open(false),
    heard: string[] = []
  addEventListener('keydown', e => heard.push(e.key))
  press('Escape')
  press('p', { code: 'KeyP' })
  press('u', { code: 'KeyU' })
  assert.deepEqual([did, heard], [['close', 'close'], []])
})
