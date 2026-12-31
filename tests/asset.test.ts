// The build writes down the name of every file it publishes. A page whose list is missing, spoiled or older than the files still
// starts, and says in the console what it goes without.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { whatCame } from '../src/render/came.ts'

registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!url.includes('/src/asset.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'./'") }
  },
})
let nth = 0
/** The page's own `asset`, with this as the list that the build wrote. */
async function withList(list: unknown) {
  Object.assign(globalThis, { __KEPT__: list })
  return (await import(`../src/asset.ts?${nth++}`)) as typeof import('../src/asset.ts')
}

test('whatever the list of files is, a page gets an address, and is told once of what the list lacks', async t => {
  const told = t.mock.method(console, 'warn', () => {})
  for (const list of [undefined, null, {}, '<!doctype html>', 7, ['parts/a.glb'], { 'parts/a.glb': 5 }]) {
    const { asset } = await withList(list)
    assert.equal(asset('parts/a.glb'), './assets/parts/a.glb', JSON.stringify(list))
  }
  const spoiled = told.mock.callCount()
  assert.equal(spoiled, 4, 'an empty list is what there is while somebody works on the game')
  const { asset } = await withList({ 'parts/a.glb': '0123456789' })
  assert.equal(asset('parts/a.glb'), './kept/parts/a.0123456789.glb')
  assert.equal(told.mock.callCount(), spoiled)
  for (let i = 0; i < 3; i++) assert.equal(asset('parts/new.glb'), './assets/parts/new.glb')
  assert.equal(told.mock.callCount(), spoiled + 1)
  assert.match(told.mock.calls.at(-1)!.arguments.join(' '), /parts\/new\.glb/)
})

test('a piece whose file never came is gone without, and said once; without any, or where all are needed, it is a failure', async t => {
  const told = t.mock.method(console, 'warn', () => {}),
    get = async (id: string) => {
      if (id.startsWith('no')) throw new Error(`${id} did not load`)
      return id.toUpperCase()
    }
  assert.deepEqual(
    [...(await whatCame(['a', 'no-b', 'c', 'no-d'], get))],
    [
      ['a', 'A'],
      ['c', 'C'],
    ],
  )
  assert.equal(told.mock.callCount(), 1)
  // With why the first of them did not come, which for a piece names the command that builds it.
  assert.match(told.mock.calls[0].arguments.join(' '), /no-b, no-d Error: no-b did not load/)
  await assert.rejects(whatCame(['no-b'], get), /no-b did not load/)
  await assert.rejects(whatCame(['a', 'no-b'], get, true), /no-b did not load/)
  assert.equal((await whatCame([], get)).size, 0)
})
