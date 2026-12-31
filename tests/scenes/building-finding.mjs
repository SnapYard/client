// Finding pieces: the window with all of them, and its search box.
import { travel, begin, look, wait } from './help.mjs'

export const SCENES = {
  async panel({ page, shot, log }) {
    await begin(page)
    await page.evaluate(() => {
      game.toolbox.togglePanel(true)
    })
    await wait(700)
    await shot('all')
    log(
      'frame ms',
      await page.evaluate(async () => {
        const a = []
        let l = performance.now()
        for (let i = 0; i < 120; i++) {
          await new Promise(requestAnimationFrame)
          const n = performance.now()
          a.push(n - l)
          l = n
        }
        a.sort((x, y) => x - y)
        return `median ${a[60].toFixed(1)}, p95 ${a[114].toFixed(1)}`
      }),
    )
    for (const h of [740, 660]) {
      await page.setViewportSize({ width: 1440, height: h })
      await wait(200)
      await shot(`h${h}`)
      const fit = await page.evaluate(() => {
        const t = document.querySelector('.tabs')
        return t.scrollHeight <= t.clientHeight
      })
      log(fit ? 'ok' : 'WRONG', `at ${h} high the categories ${fit ? 'fit' : 'are cut off'}`)
    }
    await page.setViewportSize({ width: 1440, height: 810 })
    await page.fill('.find input', 'yellow wheel')
    await wait(400)
    await shot('search')
    await page.fill('.find input', 'zzzq')
    await wait(150)
    await shot('none')
    await page.fill('.find input', 'yellow wheel')
    await wait(150)
    await page.keyboard.press('Enter')
    await wait(300)
    await look(page, null, 0.5, -0.3)
    await wait(500)
    await shot('held')
  },
  async pieces({ page, shot, log }) {
    const say = (ok, what) => log(ok ? 'ok' : 'WRONG', what),
      panel = page.locator('.pieces'),
      search = panel.getByLabel('Search pieces'),
      tab = title => panel.locator('.tabs button', { hasText: title }).click(),
      held = () => page.evaluate(() => game.toolbox.held)
    await page.click('.go')
    for (const world of ['island', 'desert']) {
      if (world === 'desert') await travel(page, 'desert')
      if (!(await page.evaluate(() => game.playing))) await page.click('.go')
      await wait(350)
      await page.keyboard.press('Tab')
      await search.waitFor()
      say(await search.evaluate(e => document.activeElement === e), world + ' opens Pieces ready to type')
      await tab('Bricks')
      await search.fill('red 2x4')
      await panel.getByRole('button', { name: 'Clear Blue', exact: true }).click()
      say(
        (await search.inputValue()) === 'clear blue 2x4' &&
          (await panel.locator('.hue').textContent()) === 'Clear Blue',
        'a swatch can replace a typed color',
      )
      await panel.getByRole('button', { name: 'Green', exact: true }).click()
      say((await search.inputValue()) === 'green 2x4', 'changing a two-word color keeps the size')
      await page.keyboard.press('Enter')
      say(
        !(await panel.isVisible()) &&
          (await held())?.id === 'brick-2x4' &&
          (await page.locator('.slot[aria-pressed="true"]').getAttribute('title')) === 'Brick 2×4',
        'Enter takes the brick into the active slot',
      )
      await page.keyboard.press('Tab')
      await tab('Wheels')
      await wait(500)
      await shot(world)
      await page.keyboard.press('ArrowDown')
      const moved = await panel
        .locator('.parts')
        .evaluate(
          g =>
            g.children[getComputedStyle(g).gridTemplateColumns.split(' ').length]?.getAttribute('aria-current') ===
            'true',
        )
      say(moved, 'the down arrow moves a row')
      await search.fill('zzzq')
      say(
        (await panel.locator('.none').isVisible()) && !(await panel.locator('.take').isVisible()),
        'no match hides Take it',
      )
      await panel.getByRole('button', { name: 'Clear search' }).click()
      say(
        (await search.inputValue()) === '' && (await panel.locator('.part').count()) > 0,
        'clearing the search restores the shelf',
      )
      await tab('My builds')
      say(!(await panel.locator('.paint').isVisible()), 'saved builds keep their own colors')
      await tab('Machines')
      await panel.locator('.part', { hasText: 'Compact Engine' }).click()
      say(!(await panel.isVisible()) && (await held())?.id === 'engine-small', 'a click takes one machine')
    }
  },
  async finder({ page, shot, log }) {
    await page.click('.go')
    await wait(300)
    // A click on an empty part of the window takes the keyboard away from the search box. The keys must go on working.
    const open = () => page.evaluate(() => !!document.querySelector('.panel:not([hidden])')?.offsetWidth)
    for (const key of ['Escape', 'Tab']) {
      await page.keyboard.press('Tab')
      await wait(200)
      await page.click('.panel h2')
      await page.keyboard.press(key)
      await wait(250)
      log((await open()) ? 'WRONG' : 'ok', `${key} closes the pieces after a click beside the search box`)
    }
    await page.keyboard.press('Tab')
    await wait(200)
    await page.click('.panel h2')
    await page.keyboard.type('wheel')
    await wait(200)
    const typed = await page.inputValue('.find input')
    log(typed === 'wheel' ? 'ok' : 'WRONG', 'typing after such a click goes into the search box', typed)
    await page.fill('.find input', 'balloon')
    await wait(900)
    await shot('balloon')
    await page.fill('.find input', 'driver seat')
    await wait(900)
    await shot('seat')
    await page.keyboard.press('Enter')
    await wait(500)
    await page.evaluate(() => {
      game.sim.character.teleport(game.sim.character.pos.clone().set(6, game.sim.character.pos.y + 0.05, 6))
      game.yaw = 2.6
      game.pitch = -0.5
      game.view.looked = 1e9
    })
    await wait(700)
    await shot('ghost')
  },
}
