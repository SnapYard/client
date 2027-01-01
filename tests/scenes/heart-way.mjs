// Where The Lost Heart tells a player what to do next: which body to take into the vault, how to leave once the island is awake, and,
// back on Green Isle, where to change the companion. With keys, and with fingers.
import assert from 'node:assert/strict'
import { frames, isReady, picture } from './help.mjs'
import { dock, inside } from './lost-heart.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'

const TOLD = 'snapyard-found-pip-heart'
const text = (room, name) => room.evaluate(name => document.querySelector(name).textContent, name)

/** In the vault with the body that flew over the canyon, as everybody arrives there. */
async function vault(page) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const scout = creature({ legs: 4 }),
    flyer = creature({ legs: 4, scale: 2, wing: 5.8, seat: 1 })
  const save = {
    progress: 4,
    identity: { name: 'Pip', seed: 713 },
    active: flyer,
    forms: { 0: scout, 3: flyer },
    bodies: [
      { id: 'scout', name: 'Tiny Scout', design: scout },
      { id: 'flyer', name: 'Winged Flyer', design: flyer },
    ],
  }
  await page.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
  // Players of other scenes know of the Heart: see `settled` in play.mjs. This one does not until it has been said here.
  await page.addInitScript(told => {
    if (location.protocol.startsWith('http') && !sessionStorage.getItem('said')) localStorage.removeItem(told)
  }, TOLD)
}
/** From the vault to Green Isle and back into it, pressing only what the words say. */
async function way(page, press, { key, esc, heart }, shot, log) {
  await page.waitForFunction(() => game.playing)
  await dock(page)
  await page.keyboard.press('KeyF')
  const room = await inside(page, 0)
  await room.waitForFunction(() => /choose Tiny Scout\.$/.test(document.querySelector('#missionGoal').textContent))
  await shot('vault')
  await press(room, '#jack')
  await press(room, '#shelf')
  const row = '.archiveEntry:has(b:text-is("Tiny Scout"))'
  await press(room, row)
  await press(room, '#fit')
  await room.waitForFunction(() => /^Find the spark/.test(document.querySelector('#missionGoal').textContent))
  log('ok', 'the vault says which saved body to take, until it is the one that is awake')

  // The last hall is played in the scene lostHeart. Here only its end matters.
  await room.evaluate(() => {
    const { sim } = window.lab.link
    window.early = false
    new MutationObserver(() => {
      if (document.body.classList.contains('hush') && !document.querySelector('#toast').hidden) window.early = true
    }).observe(document.querySelector('#toast'), { attributes: true })
    sim.awaken(sim.members.get(0))
    // How far the lawn has been over the platform that the two ride up on, where it would be a dark bar across them.
    window.over = 0
    const { view } = window.lab,
      draw = view.draw
    view.draw = function (...all) {
      draw.apply(this, all)
      const { upperDeck, shaft } = this.world
      if (shaft && upperDeck.visible) window.over = Math.max(window.over, upperDeck.position.y)
    }
  })
  const words = new RegExp(`^${esc}, then Back to the pier to leave\\.$`)
  await room.waitForFunction(
    () => window.lab.link.info.stage === 5 && !document.body.classList.contains('hush') && window.lab.state.t > 10.28,
    null,
    { timeout: 60_000 },
  )
  await room.waitForFunction(() => !document.querySelector('#toast').hidden)
  assert.match(await text(room, '#missionGoal'), words)
  assert.match(await text(room, '#toast'), /^You woke the island! .*Back to the pier to leave\.$/)
  assert.equal(await room.evaluate(() => window.early), false)
  assert.ok((await room.evaluate(() => window.over)) < 0.01, 'the lawn is over the platform')
  await shot('ending')
  if (key) await page.keyboard.press(key)
  else await press(room, '#chart')
  await press(room, '#toQuay')
  log('ok', 'the ending says how to leave, and that is how it goes')

  await page.waitForFunction(() => game.playing && !game.sanctuary.glass)
  await page.waitForFunction(heart => document.querySelector('.toast')?.textContent === heart, heart)
  await shot('home')
  assert.equal(await page.evaluate(told => localStorage.getItem(told), TOLD), 'yes')
  await page.evaluate(() => sessionStorage.setItem('said', 'yes'))
  await press(page, '.pip-home')
  await page.waitForSelector('.pip-sheet[open]')
  await page.getByRole('button', { name: 'Rebuild', exact: true }).waitFor()
  log('ok', 'back on Green Isle it says where the companion is changed')

  await page.reload()
  await isReady(page)
  await page.evaluate(() => {
    window.again = false
    new MutationObserver(() => {
      if (/Heart/.test(document.querySelector('.toast')?.textContent ?? '')) window.again = true
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  await press(page, '.go')
  await page.waitForFunction(() => game.playing && game.sanctuary.traveler.home)
  const from = await page.evaluate(() => game.sim.time)
  await page.waitForFunction(from => game.sim.time > from + 4, from)
  assert.equal(await page.evaluate(() => window.again), false)
  log('ok', 'it is said only once')
}

async function heartWay({ page, log, shot }) {
  await page.setViewportSize({ width: 1280, height: 720 })
  await vault(page)
  await page.reload()
  await isReady(page)
  await page.click('.go')
  const say = {
    key: 'Escape',
    esc: 'Press Esc for the map',
    heart: 'Press I to open Pip’s Heart. Change or rebuild Pip there.',
  }
  await way(page, (where, what) => where.locator(what).click(), say, shot, log)
}
heartWay.long = 3
async function heartWayPhone({ page, log }) {
  const { p, done } = await phone(page, log, 'island', TALL)
  await vault(p)
  await p.reload()
  await isReady(p)
  await p.tap('.go')
  const say = { esc: 'Tap the map at the top left', heart: 'Tap the button with Pip’s Heart to change or rebuild Pip.' }
  const shot = async name => {
    for (const [side, size] of [
      ['wide', WIDE],
      ['tall', TALL],
    ]) {
      await p.setViewportSize(size)
      await frames(p, 6)
      await picture(p, `heartWayPhone-${name}-${side}`)
    }
  }
  await way(p, (where, what) => where.locator(what).tap(), say, shot, log)
  await done()
}
heartWayPhone.long = 3
heartWayPhone.startsItself = true
export const SCENES = { heartWay, heartWayPhone }
