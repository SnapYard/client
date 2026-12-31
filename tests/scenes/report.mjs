import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { wait, picture } from './help.mjs'

export const SCENES = {
  /** Reporting a bug, and what the relay then has. */
  async report({ page, shot, log }) {
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      { serve } = await import('../../relay/server.ts'),
      dir = await mkdtemp(join(tmpdir(), 'reports-')),
      relay = await serve({ port: 5192, origins: ['http://localhost:5191'], reports: dir }),
      ready = p =>
        p.waitForFunction(() => window.game && !document.querySelector('.go').disabled, null, { timeout: 30_000 }),
      errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('http://localhost:5191/')
    await ready(page)
    await page.click('.go')
    await wait(700)
    check(/^Build \d+$/.test(await page.locator('.build').innerText()), 'the build shows while playing')
    await shot('playing')
    await page.evaluate(
      () => void dispatchEvent(new ErrorEvent('error', { message: 'A made up fault ?join=abcdefghjk' })),
    )
    await wait(100)
    const was = await page.evaluate(() => game.sim.character.pos.toArray())
    await page.evaluate(() => game.pause())
    await wait(500)
    check(!(await page.locator('.build').isVisible()), 'and moves into the menu')
    await shot('menu')
    await page.click('.main-menu')
    await page.click('text=Report a bug')
    check(await page.locator('.report .take').isDisabled(), 'nothing to send yet')
    await page.keyboard.type('Kick the wheel and mow on <b>me</b>')
    await wait(200)
    await shot('window')
    await page.click('.report .take')
    await page.waitForFunction(() => !document.querySelector('.report').open, null, { timeout: 8000 })
    const [file] = await readdir(dir),
      r = JSON.parse(await readFile(join(dir, file), 'utf8'))
    check(r.text === 'Kick the wheel and mow on <b>me</b>', 'the words arrive, and press no keys', r.text)
    check(/^\d+ \([0-9a-f]{7}\)$/.test(r.build) && r.island === 'island' && r.doing === 'building', 'with the build', [
      r.build,
      r.island,
      r.doing,
      r.quality,
      r.fps,
      r.screen,
    ])
    check(
      r.at.every((v, i) => Math.abs(v - was[i]) < 0.2),
      'where they were',
      r.at,
    )
    check(r.errors.length === 1 && r.errors[0].includes('?join=…'), 'and what went wrong', r.errors)
    check(
      r.picture.startsWith('data:image/jpeg;base64,') && r.picture.length > 15_000,
      'and a picture',
      r.picture.length,
    )
    const [light] = await page.evaluate(async src => {
      const i = new Image()
      i.src = src
      await i.decode()
      const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d')
      c.drawImage(i, 0, 0, 8, 8)
      return [c.getImageData(0, 0, 8, 8).data.filter((v, n) => n % 4 < 3 && v > 30).length]
    }, r.picture)
    check(light > 100, 'that is not black', light)
    // Without the picture, and with no relay.
    await page.click('text=Report a bug')
    await page.keyboard.type('Again')
    await page.click('.report .switch')
    await page.click('.report .take')
    await page.waitForFunction(() => !document.querySelector('.report').open, null, { timeout: 8000 })
    const last = (await Promise.all((await readdir(dir)).map(f => readFile(join(dir, f), 'utf8')))).map(s =>
      JSON.parse(s),
    )
    check(
      last.some(x => x.text === 'Again' && !x.picture),
      'the picture can be left out',
    )
    await relay.stop()
    await page.click('text=Report a bug')
    await page.keyboard.type('Third')
    const failed = page.waitForEvent('requestfailed', {
      predicate: req => req.url() === 'http://localhost:5192/report' && req.method() === 'POST',
      timeout: 8000,
    })
    await page.click('.report .take')
    check((await failed).failure()?.errorText === 'net::ERR_CONNECTION_REFUSED', 'the test relay is offline')
    await page.waitForFunction(() => /could not|fetch/i.test(document.querySelector('.report p').textContent))
    check(
      (await page.locator('.report textarea').inputValue()) === 'Third',
      'without a relay it says so and keeps the words',
      await page.locator('.report p').innerText(),
    )
    await page.keyboard.press('Escape')
    for (const [name, width, height] of [
      ['wide', 844, 390],
      ['tall', 390, 844],
    ]) {
      const c = await page
          .context()
          .browser()
          .newContext({ viewport: { width, height }, hasTouch: true, isMobile: true }),
        p = await c.newPage()
      await p.goto('http://localhost:5191/')
      await ready(p)
      await p.tap('.go')
      await wait(500)
      await picture(p, `report-${name}-playing`)
      await p.tap('.out')
      await p.tap('.main-menu')
      await wait(500)
      await picture(p, `report-${name}-menu`)
      await p.locator('.legal .quiet').scrollIntoViewIfNeeded()
      await p.tap('.legal .quiet')
      await wait(300)
      await picture(p, `report-${name}-window`)
      const b = await p.locator('.report .take').boundingBox()
      check(b && b.y + b.height <= height && b.x + b.width <= width, `Send is on the screen, ${name}`, b)
      await c.close()
    }
    await rm(dir, { recursive: true })
    check(!errors.length, 'no errors', errors)
  },
}

SCENES.report.online = true
