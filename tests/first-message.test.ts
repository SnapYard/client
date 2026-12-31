// What a fresh page says first. The game itself is not here: only what is on the page over the picture.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { ISLANDS } from '../src/core/island.ts'
import { fresh } from './page.ts'

const STUBS: [end: string, url: string][] = [
  ['.css', 'data:text/javascript,'],
  // Only Vite can gather its pictures.
  [
    '/menu.ts',
    `data:text/javascript,export class Menu { sheet = document.createElement('div'); utilities = this.sheet; showSound() {} playing() {} }`,
  ],
]
registerHooks({
  resolve(s, c, next) {
    const url = STUBS.find(([end]) => s.endsWith(end))?.[1]
    return url ? { url, shortCircuit: true, format: 'module' } : next(s, c)
  },
})
Object.assign(globalThis, { __RECORDED__: [], __BUILD__: 'test' })
const { Ui } = await import('../src/ui/ui.ts')

test('on a fresh page no message is up, so what only points something out can be said at once', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  fresh()
  const ui = new Ui(
    ...([{}, null, {}, false, ISLANDS[0], {}, { sound: true, music: true }] as never as ConstructorParameters<
      typeof Ui
    >),
  )
  assert.equal(ui.toasting, false)
  ui.toast('Sail to Volcano Island', 2)
  assert.equal(ui.toasting, true)
  // It fades, and then it is gone.
  t.mock.timers.tick(2000)
  t.mock.timers.tick(250)
  assert.equal(ui.toasting, false, 'and it makes room for the next')
})
