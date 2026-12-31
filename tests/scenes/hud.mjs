import { ISLANDS } from '../../src/core/island.ts'
import { travel, frames } from './help.mjs'

/** The top and bottom controls must stay out of one another's way on a smaller computer too. */
export async function hud({ page, shot, log }) {
  const report = async (island, step) => {
    for (const [width, height] of [
      [1440, 810],
      [1024, 768],
      [800, 600],
      [768, 1024],
      [680, 410],
      [610, 420],
    ]) {
      await page.setViewportSize({ width, height })
      await frames(page, 4)
      const bad = await page.evaluate(() => {
        const problems = []
        const parts = [
          ...document.querySelectorAll(
            '.rivals,.team,.hold,.clock,.tools,.prompts,.bar,.purse,.me,.pull,.boss,.matchcard.tray,.dash',
          ),
        ]
          .filter(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.offsetWidth)
          .map(e => [e.className, e.getBoundingClientRect()])
        parts.forEach(([label, a], i) => {
          if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
            problems.push(label + ' off screen')
          for (const [name, b] of parts.slice(i + 1)) {
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              problems.push(label + ' overlaps ' + name)
          }
        })
        for (const el of document.querySelectorAll(
          '.clock>span:not(.glyph),.clock strong,.matchcard.tray,.team b,.rivals b',
        )) {
          if (el.offsetWidth && el.scrollWidth > el.clientWidth + 1)
            problems.push(el.className + ' cuts off ' + el.textContent.slice(0, 20))
        }
        return problems
      })
      log(bad.length ? 'WRONG' : 'ok', island.id, step, width, JSON.stringify(bad))
      if (width === 800 || bad.length) await shot(island.id + '-' + step + '-' + width)
    }
  }
  for (const island of ISLANDS.filter(i => i.match || i.battle)) {
    await page.setViewportSize({ width: 1440, height: 810 })
    await travel(page, island.id)
    await page.click('.go')
    await page.click('.setup .main')
    await frames(page, 8)
    await report(island, 'start')
    if (island.match) {
      await page.evaluate(() => {
        game.sim.match.left = 0.01
        game.sim.step()
        game.sim.step()
      })
      await frames(page, 8)
      await report(island, 'aim')
      await page.evaluate(() => {
        game.sim.match.left = 0.01
        game.sim.step()
        game.sim.step()
      })
    } else await page.evaluate(() => game.sim.battle.go('won'))
    await page.waitForSelector('.matchcard.tray:visible', { timeout: 2000 })
    await report(island, 'score')
  }
}

export const SCENES = { hud }
