// Every kind of island pauses in place, even before the match starts.
import { ISLANDS } from '../../src/core/island.ts'
import { travel, wait } from './help.mjs'

export async function pause({ page, shot, log }) {
  const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
  for (const island of ISLANDS) {
    if (await page.evaluate(id => game.sim.terrain.island.id !== id, island.id)) {
      await travel(page, island.id)
    }
    await page.click('.go')
    await wait(400)
    // A works greets with a card, and the first Escape closes that.
    if (island.engineering) {
      await page.waitForSelector('.rw-pitch')
      await page.keyboard.press('Escape')
      await page.waitForSelector('.rw-pitch', { state: 'detached' })
    }
    await page.evaluate(() => (window.first = game))
    await page.keyboard.press('Escape')
    await page.waitForSelector('.pausing .menu-pages[open]')
    const at = await page.evaluate(() => game.sim.time)
    check(
      await page.evaluate(
        () =>
          !game.playing &&
          !document.querySelector('.opening').offsetWidth &&
          document.querySelector('.turn [aria-pressed=true]').textContent === 'Controls',
      ),
      island.name,
      'opens Controls without the island chooser',
    )
    await shot(island.id)
    await page.click('.turn button:text-is("Friends")')
    await page.click('.turn button:text-is("Settings")')
    check(
      await page.evaluate(t => game.sim.time === t && document.querySelector('.options').offsetWidth > 0, at),
      'switching tabs leaves the solo game paused',
    )
    await page.keyboard.press('Escape')
    await wait(400)
    check(
      await page.evaluate(
        () =>
          game.playing &&
          window.first === game &&
          !document.querySelector('.menu-pages').open &&
          !document.querySelector('.still canvas'),
      ),
      'Escape returns to the same game',
    )
    await page.keyboard.press('Escape')
    await page.click('.main-menu')
    check(
      (await page.isVisible('.opening')) && (await page.innerText('.go')).includes('Resume'),
      'Main menu keeps Resume available',
    )
  }
}

/** An island's song is heard on the island and while it is paused, and not at the main menu. */
export async function menuMusic({ page, log }) {
  const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
  // The song's player is nowhere on the page. Whatever is asked to play or stop is noted here.
  await page.evaluate(() => {
    for (const how of ['play', 'pause']) {
      const was = HTMLMediaElement.prototype[how]
      HTMLMediaElement.prototype[how] = function () {
        if (/\.m4a$/.test(this.src)) window.song = this
        return was.call(this)
      }
    }
  })
  const song = () =>
    page.evaluate(() => (window.song ? { on: !window.song.paused, at: window.song.currentTime } : null))
  // A key gives the page leave to make a sound. At the main menu it makes none.
  await page.keyboard.press('Shift')
  await wait(300)
  check(!(await song())?.on, 'no song at the main menu before the island is entered')
  await page.click('.go')
  await page.waitForFunction(() => window.song && !window.song.paused && window.song.currentTime > 0.3)
  check(true, 'the song starts on the island')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.pausing .menu-pages[open]')
  await wait(900)
  check((await song()).on, 'it plays on while the island is paused')
  await page.click('.main-menu')
  await wait(1000)
  const left = await song()
  check(!left.on, 'it stops at the main menu')
  await wait(500)
  check((await song()).at === left.at, 'and stays where it stopped')
  await page.click('.go')
  await page.waitForFunction(at => window.song && !window.song.paused && window.song.currentTime > at + 0.2, left.at)
  check(true, 'back on the island it goes on from there')
}

export const SCENES = { menuMusic, pause }
