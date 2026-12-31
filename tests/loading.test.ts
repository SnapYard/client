import assert from 'node:assert/strict'
import { test } from 'node:test'
import { again, Loading, type Some } from '../src/render/loading.ts'

const some = (loaded: number, total: number): Some => ({ lengthComputable: total > 0, loaded, total })

test('loading is counted by bytes, so a big file is most of it', async () => {
  const said: number[] = [],
    loading = new Loading(v => said.push(Math.round(v * 1000) / 1000)),
    hold: Record<string, (v: string) => void> = {},
    tells: Record<string, (e: Some) => void> = {},
    file = (name: string, guess: number) =>
      loading.get(guess, tell => {
        tells[name] = tell
        return new Promise<string>(r => (hold[name] = r))
      }),
    small = Array.from({ length: 9 }, (_, i) => file(`s${i}`, 100)),
    big = file('big', 100)
  for (let i = 0; i < 9; i++) hold[`s${i}`]('here')
  await Promise.all(small)
  assert.equal(said.at(-1), 0.9, 'by the guesses, nine of ten are here')
  // The server says how big the last one really is: most of everything. The bar does not go back.
  tells.big(some(0, 9100))
  assert.equal(said.at(-1), 0.9)
  tells.big(some(4550, 9100))
  assert.equal(said.at(-1), 0.9, 'half of it is 0.545 of everything: still less than was shown')
  tells.big(some(8645, 9100))
  assert.equal(said.at(-1), 0.955)
  tells.big(some(0, 0))
  tells.big(some(20000, 9100))
  assert.equal(said.at(-1), 1, 'a file that was packed for the way brings more than was announced')
  hold.big('here')
  assert.equal(await big, 'here')
  assert.equal(said.at(-1), 1)
  assert.deepEqual(
    said,
    [...said].sort((a, b) => a - b),
  )
})
test('with the sizes known from the start the bar moves all the way through a big file', async () => {
  const said: number[] = [],
    loading = new Loading(v => said.push(Math.round(v * 100))),
    tells: ((e: Some) => void)[] = [],
    done: (() => void)[] = [],
    files = [1000, 1000, 8000].map(bytes =>
      loading.get(bytes, tell => {
        tells.push(tell)
        return new Promise<void>(r => done.push(r))
      }),
    )
  tells[0](some(1000, 1000))
  tells[1](some(1000, 1000))
  for (const loaded of [2000, 4000, 6000, 8000]) tells[2](some(loaded, 8000))
  done.forEach(d => d())
  await Promise.all(files)
  assert.deepEqual(said, [10, 20, 40, 60, 80, 100])
})
test('a file that did not come is asked for again, and counts as done when it never comes', async () => {
  const waits: number[] = [],
    wait = async (ms: number) => void waits.push(ms)
  let tries = 0
  assert.equal(
    await again(async () => (++tries < 3 ? Promise.reject(new Error('refused')) : 'here'), [1, 2, 3], wait),
    'here',
  )
  assert.deepEqual([tries, waits], [3, [1, 2]])
  tries = 0
  await assert.rejects(
    again(async () => Promise.reject(new Error(`refused ${++tries}`)), [1, 2, 3], wait),
    /refused 4/,
  )
  const said: number[] = [],
    loading = new Loading(v => said.push(v), [5, 5], wait)
  let asked = 0
  const never = loading.get(300, async () => Promise.reject(new Error(`gone ${++asked}`))),
    there = loading.get(100, async () => 'here')
  await assert.rejects(never, /gone 3/)
  assert.equal(await there, 'here')
  assert.equal(said.at(-1), 1, 'what goes on without it is not held up')
})
