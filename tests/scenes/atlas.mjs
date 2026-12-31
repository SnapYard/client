import { ISLANDS } from '../../src/core/island.ts'
import { frames, wait } from './help.mjs'

export async function atlas({ page, shot, log }) {
  const check = (ok, ...args) => log(ok ? 'ok' : 'WRONG', ...args)
  for (const w of ISLANDS) {
    // A stadium has no chart: M there sets how long the match is. A works opens its own board of jobs, which its own scenes cover.
    if (w.football || w.engineering) continue
    if (await page.evaluate(id => game.sim.terrain.island.id !== id, w.id)) {
      await page.evaluate(id => game.travel(id), w.id).catch(() => {})
      await page.waitForFunction(
        id => window.game?.sim.terrain.island.id === id && !document.querySelector('.go').disabled,
        w.id,
      )
    }
    await page.click('.go')
    await frames(page, 5)
    await page.keyboard.press('m')
    await page.waitForSelector('.map:visible')
    await wait(225)
    for (const [width, height] of [
      [1440, 810],
      [390, 844],
      [844, 390],
      [568, 320],
      [320, 568],
      [768, 1024],
      [667, 375],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await frames(page, 5)
      const clear = await page.evaluate(() => {
        const sheet = document.querySelector('.map-sheet')
        const bad = []
        const face = sheet.querySelector('canvas').getBoundingClientRect()
        const button = sheet.querySelector('button').getBoundingClientRect()
        for (const node of sheet.querySelectorAll('canvas,h2,.key span,button,.bearing')) {
          const r = node.getBoundingClientRect()
          if (
            r.left < -0.5 ||
            r.top < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.bottom > innerHeight + 0.5 ||
            node.scrollWidth > node.clientWidth + 1
          )
            bad.push(node.className || node.textContent)
          if (
            !node.matches('canvas') &&
            r.left < face.right - 1 &&
            r.top < face.bottom - 1 &&
            r.right > face.left + 1 &&
            r.bottom > face.top + 1
          )
            bad.push('chart overlaps ' + node.tagName)
          if (node.matches('h2') && r.right > button.left && r.top < button.bottom) bad.push('title')
        }
        return bad
      })
      check(clear.length === 0, w.name, width, height, clear)
      if ([1440, 390, 568].includes(width)) await shot(w.id + '-' + width)
    }
    if (w.battle || w.match) await page.getByRole('button', { name: 'Close map' }).click()
    else {
      await page.mouse.click(32, 80)
      check(!(await page.isVisible('.map')), 'a captured click closes the map')
      await page.keyboard.press('m')
      await page.keyboard.press('Tab')
      check(!(await page.isVisible('.map')) && (await page.isVisible('.panel')), 'opening Pieces closes the map')
      await page.keyboard.press('Escape')
    }
    check(
      await page.evaluate(() => game.playing && !document.body.classList.contains('mapping')),
      w.name,
      'closing the chart stays in the game',
    )
    await page.setViewportSize({ width: 1440, height: 810 })
  }
}

export const SCENES = { atlas }
