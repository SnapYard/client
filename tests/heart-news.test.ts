// Where a companion is changed is said once, back on Green Isle, when nothing else is going on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { said } from './prompts.ts'

const { map, ui } = (await import('../src/game/page.ts')) as unknown as {
    map: { isOpen?: boolean }
    ui: { toasting?: boolean; panelOpen?: boolean }
  },
  { heartNews } = await import('../src/game/heart-news.ts')

test('how the Heart opens is told once, to somebody whose companion is home and who is not busy', () => {
  const g = {
      playing: true,
      building: false,
      driver: { machine: null as object | null },
      firstSteps: { teaching: false },
    },
    home = { home: 'Pip' as string | undefined },
    wait = () => {
      for (let i = 0; i < 300; i++) heartNews(g as never, home, 1 / 60)
      return said.length
    }
  said.length = 0
  home.home = undefined
  assert.equal(wait(), 0, 'no companion: not finished, or a guest')
  home.home = 'Pip'
  g.firstSteps.teaching = true
  assert.equal(wait(), 0, 'first steps')
  g.firstSteps.teaching = false
  g.driver.machine = {}
  assert.equal(wait(), 0, 'in a boat')
  g.driver.machine = null
  ui.toasting = true
  assert.equal(wait(), 0, 'something else is being said')
  ui.toasting = false
  map.isOpen = true
  assert.equal(wait(), 0, 'reading the map')
  map.isOpen = false
  assert.equal(wait(), 1)
  assert.match(said[0], /^Press I to open Pip’s Heart\./)
  assert.equal(wait(), 1, 'never again')
})
