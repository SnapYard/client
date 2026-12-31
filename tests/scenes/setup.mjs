// Check the visible hit targets rather than calling the lobby actions directly.
import { ISLANDS } from '../../src/core/island.ts'
import { travel, frames, wait } from './help.mjs'

export async function setup({ page, shot, log }) {
  const say = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
  for (const island of ISLANDS.filter(i => i.battle || i.match)) {
    await travel(page, island.id)
    await page.click('.go')
    await page.waitForSelector('.setup:visible')
    await frames(page, 6)
    say(await page.evaluate(() => !document.pointerLockElement), 'cursor is free on', island.name)
    await shot(island.id)
    const phase = () => page.evaluate(() => (game.sim.battle ?? game.sim.match).phase)
    await page.click('.difficulty [data-press=KeyE]')
    say(await page.evaluate(() => (game.sim.battle ?? game.sim.match).level === 'hard'), 'mouse changes difficulty')
    await page.evaluate(() => (window.beforeBack = game))
    await page.getByRole('button', { name: 'Back to main menu' }).click()
    say(
      (await page.isVisible('.island-rail')) &&
        !(await page.isVisible('.menu-pages')) &&
        (await page.innerText('.go')).includes('Resume') &&
        (await page.evaluate(
          () =>
            !game.playing && !document.pointerLockElement && document.activeElement === document.querySelector('.go'),
        )),
      'the back arrow opens the island chooser directly with Resume focused',
    )
    await page.keyboard.press('Enter')
    await page.waitForSelector('.setup:visible')
    say(
      await page.evaluate(
        () =>
          game === window.beforeBack &&
          game.playing &&
          game.inLobby &&
          (game.sim.battle ?? game.sim.match).level === 'hard',
      ),
      'Resume keeps the same lobby and difficulty',
    )
    await page.keyboard.press('q')
    say(await page.evaluate(() => (game.sim.battle ?? game.sim.match).level === 'medium'), 'Q steps back')
    if (island.battle) {
      await page.click('.moves button:nth-child(3)')
      say(
        await page.evaluate(
          () => document.querySelector('.skill-hint').textContent === game.fighting.me.hero.skills[0].about,
        ),
        'move explains the selected kit',
      )
      if (!island.battle.contest) {
        for (const [i, width, height] of [
          [0, 1440, 810],
          [3, 390, 844],
          [1, 844, 390],
          [2, 568, 320],
        ]) {
          await page.setViewportSize({ width, height })
          await frames(page, 6)
          const [x, y] = await page.evaluate(i => {
            const p = game.sim.battle.heroes[i].pos.clone()
            p.y += 1.1
            p.project(game.stage.camera)
            return [((p.x + 1) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2]
          }, i)
          await page.mouse.click(x, y)
          await frames(page)
          say(
            await page.evaluate(i => game.fighting.me === game.sim.battle.heroes[i], i),
            'clicking the figure itself selects hero',
            i,
            width,
            height,
          )
        }
        await page.click('.show-moves')
        await page.click('.moves button:last-child')
        await shot(island.id + '-moves')
        await page.setViewportSize({ width: 1440, height: 810 })
      } else say(!(await page.isVisible('.heroc')), 'fort colors are assigned')
    }
    await page.click('.setup .main')
    await wait(350)
    say(
      (await phase()) !== 'lobby' &&
        !(await page.isVisible('.lobby-back')) &&
        (await page.evaluate(() => !!document.pointerLockElement)),
      'click starts the round and returns the mouse to play',
    )
    await page.keyboard.press('Escape')
    await page.waitForSelector('.pause-actions')
    say(await page.isVisible('.pause-actions .stop'), 'owner can end a running round from pause')
    await page.click('.pause-actions .stop')
    await page.waitForSelector('.setup .main:visible', { timeout: 3000 })
    say(
      (await phase()) === 'lobby' &&
        (await page.evaluate(() => game.playing && !document.pointerLockElement)) &&
        !(await page.isVisible('.menu-pages')) &&
        (await page.isVisible('.setup .roster')) &&
        (await page.isVisible('.lobby-back')) &&
        (await page.isVisible('.setup [data-press=KeyP]')) &&
        (await page.isVisible('.setup [data-press=KeyC]')),
      'End match returns directly to the lineup, invitations and free cursor',
    )
    await page.keyboard.press('Escape')
    await page.click('.main-menu')
  }
}

export const SCENES = { setup }
setup.startsItself = true
