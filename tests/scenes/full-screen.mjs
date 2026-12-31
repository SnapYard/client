// Full screen through a trip to another island, which loads the page anew, and its key at every stage of a match in Blitz Bay.
import { begin, frames, wait } from './help.mjs'
import { button, phase } from './football-help.mjs'

const full = page => page.evaluate(() => !!document.fullscreenElement)
/** Whether the page fills the screen within a moment, or does not. */
const becomes = (page, on) =>
  page
    .waitForFunction(on => !!document.fullscreenElement === on, on, { timeout: 2000 })
    .then(() => true)
    .catch(() => false)
/** From the main menu to another island, as a player goes: its picture, then Start. */
async function go(page, island) {
  await page.click(`.place[data-island="${island}"]`)
  await begin(page)
  await page.waitForFunction(w => window.game?.sim.terrain.island.id === w && game.playing, island, { timeout: 30_000 })
  await frames(page, 5)
}
const toMenu = async page => {
  await page.keyboard.press('Escape')
  await page.click('.main-menu')
}

async function fullScreen({ page, log, shot }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    key = async stage => {
      const was = await full(page)
      await page.keyboard.press('l')
      const there = await becomes(page, !was)
      await page.keyboard.press('l')
      say(there && (await becomes(page, was)), `L turns full screen on and off: ${stage}`, there)
    },
    where = () => page.evaluate(() => ({ x: game.sim.character.pos.x, z: game.sim.character.pos.z }))

  await page.click('.round[title^="Full screen"]')
  say(await becomes(page, true), 'the button on the main menu')
  await go(page, 'desert')
  say(!(await full(page)), 'a page that loads anew begins in a window')
  await page.keyboard.press('Escape')
  await wait(300)
  say(!(await full(page)), 'Esc does not fill the screen')
  await page.click('.resume')
  say(await becomes(page, true), 'the first click does')
  await toMenu(page)

  await go(page, 'island')
  const from = await where()
  await page.keyboard.down('w')
  const back = await becomes(page, true)
  await wait(700)
  await page.keyboard.up('w')
  const to = await where(),
    far = Math.hypot(to.x - from.x, to.z - from.z)
  say(back, 'the first step fills the screen again')
  say(far > 0.5, 'and is still a step', far)
  say(await page.evaluate(() => !!document.pointerLockElement), 'and the mouse is the game’s')
  say(!!(await page.locator('.round[title^="Leave full screen"]').count()), 'and the button knows')

  await toMenu(page)
  await go(page, 'blitz-bay')
  await page.keyboard.press('q')
  say(await becomes(page, true), 'and in Blitz Bay with the first key')
  await blitz(page, say, key, shot)

  // Who leaves full screen before a trip is not put back into it.
  if (await full(page)) await page.keyboard.press('l')
  await becomes(page, false)
  await page.click(button('Home'))
  await go(page, 'island')
  await page.keyboard.press('w')
  await wait(500)
  say(!(await full(page)), 'who left full screen before the trip stays in a window')
}

async function blitz(page, say, key, shot) {
  /** The key while a window of the match is open, which has to stay in front and go on working. */
  const over = async (dialog, close, stage) => {
    await page.locator(dialog).waitFor()
    await key(stage)
    await page.keyboard.press('l')
    await wait(200)
    const front = await page.evaluate(d => {
      const e = document.querySelector(d),
        b = e?.getBoundingClientRect()
      return !!b && e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    }, dialog)
    await shot(stage.replaceAll(' ', '-'))
    await page.click(`${dialog} ${close}`, { timeout: 3000 })
    // Until the next picture the closed window still has the keyboard.
    await frames(page, 3)
    say(front && !(await page.locator(dialog).isVisible()), `its window stays in front and closes: ${stage}`, front)
  }
  await key('lobby')
  await page.click(button('Help'))
  await over('.bay-guide', 'button', 'how to play')
  await page.keyboard.press('r')
  await key('positions')
  await page.keyboard.press('r')
  if (await page.evaluate(() => game.sim.football.field.clock.size !== 0)) await page.click(button('KeyM'))
  await page.waitForFunction(() => game.sim.football.field.clock.size === 0)
  await page.click(button('Enter'))
  await phase(page, 'huddle')
  await key('play calling')
  await page.keyboard.press('g')
  await over('.bay-box', '.bay-close', 'stats while calling')
  await page.keyboard.press('Escape')
  await page.locator('.pause-actions').waitFor()
  await key('pause menu')
  await page.click('.resume')
  await page.click(button('Enter'))
  await phase(page, 'live')
  await key('live play')
  await page.evaluate(() => {
    const { sim } = game
    for (let i = 0; i < 130 * 40 && sim.football.field.phase === 'live'; i++) sim.step()
  })
  await phase(page, 'dead')
  await key('whistle and replay')
  await page.evaluate(() => {
    const { sim, stadium } = game,
      s = sim.football.field
    for (let i = 0; i < 130 * 1200 && s.phase !== 'over'; i++) {
      if (s.phase === 'huddle' || s.phase === 'dead') stadium.key('Enter')
      sim.step()
    }
  })
  await phase(page, 'over')
  await frames(page, 12)
  await key('recap')
  await page.keyboard.press('g')
  await over('.bay-box', '.bay-close', 'stats after the game')
  await page.keyboard.press('h')
  await phase(page, 'lobby')
}
fullScreen.long = 3

export const SCENES = { fullScreen }
