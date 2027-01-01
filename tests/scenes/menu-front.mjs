// The main menu: choosing an island, the windows that open from it, and how they fit every size of screen.
import { ISLANDS } from '../../src/core/island.ts'
import { KINDS, kindOf } from '../../src/ui/kinds.ts'
import about from '../../package.json' with { type: 'json' }
import { begin, wait } from './help.mjs'

export const SCENES = {
  async discover({ page, shot, log }) {
    const say = (ok, what) => log(ok ? 'ok' : 'WRONG', what)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const names = await page.locator('.place').evaluateAll(a => a.map(x => x.dataset.island))
    say(
      names.length === Math.min(6, ISLANDS.length) && new Set(names).size === names.length,
      'popular is capped at six unique islands',
    )
    const before = await page.evaluate(() => {
      window.original = game
      return localStorage.getItem('snapyard-3')
    })
    for (const name of names) {
      await page.click('.place[data-island="' + name + '"]')
      await page.waitForFunction(() => document.querySelector('.scenes .ready img')?.naturalWidth > 0)
      say(
        await page.evaluate(
          ([id, before]) =>
            window.original === game &&
            !game.playing &&
            game.sim.terrain.island.id === 'island' &&
            document.querySelector('.place[aria-pressed="true"]').dataset.island === id &&
            localStorage.getItem('snapyard-3') === before,
          [name, before],
        ),
        name + ' is only a preview',
      )
    }
    await page.click('.browse')
    const q = page.locator('.island-search input')
    await q.pressSequentially('lKn')
    say(
      (await q.inputValue()) === 'lKn' && !(await page.evaluate(() => document.fullscreenElement)),
      'search does not trigger the shortcut keys',
    )
    await page.click('.clear-all')
    const all = await page.locator('.result').evaluateAll(a => a.map(x => x.dataset.island))
    say(all.length === ISLANDS.length && ISLANDS.every(i => all.includes(i.id)), 'clear restores every island')
    const extra = ISLANDS.find(i => !names.includes(i.id))
    if (extra) {
      await q.fill(extra.name)
      await page.click('.result[data-island="' + extra.id + '"]')
      say(
        (await page.locator('.island-copy h1').innerText()) === extra.name &&
          (await page.evaluate(() => game === window.original && !game.playing)),
        'an island outside Popular can be previewed without travel',
      )
      await page.click('.browse')
    }
    await q.fill('  EAGLE  ')
    const eagles = await page.locator('.result strong').allInnerTexts()
    say(eagles.includes('Green Isle'), `a search for eagle finds Green Isle: ${eagles.join(', ')}`)
    await page.click('[data-kind="Hero battles"]')
    say(await page.isVisible('.no-results'), 'search and category work together')
    await page.click('.reset-search')
    say(
      (await page.locator('.result').count()) === ISLANDS.filter(i => kindOf(i) === 'Hero battles').length,
      'clearing text keeps the category',
    )
    await page.click('[data-kind=""]')
    await q.fill('capture flag')
    await shot('find')
    await q.press('Enter')
    await wait(160)
    say(
      (await page.locator('.island-copy h1').innerText()) === 'Four Forts' &&
        (await page.evaluate(
          () =>
            window.original === game &&
            !game.playing &&
            document.activeElement === document.querySelector('.go') &&
            document.querySelector('.sheet').scrollTop === 0,
        )),
      'Enter previews the first match and focuses Start',
    )
    await page.click('.control')
    say(await page.isVisible('text=Grapple, snare'), 'shows the selected island’s controls')
    await page.keyboard.press('Escape')
    await page.click('.go')
    await page.waitForFunction(() => window.game?.sim.terrain.island.id === 'four-forts' && game.playing)
    say(true, 'Start enters the selected lobby')
    await page.reload()
    await page.waitForFunction(
      () => window.game?.sim.terrain.island.id === 'four-forts' && !document.querySelector('.go').disabled,
    )
    say(
      (await page.isVisible('.opening')) && !(await page.evaluate(() => game.playing)),
      'refresh returns to the menu, without another start',
    )
  },
  async menu({ page, shot, log }) {
    await wait(500)
    await shot('1')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const invites = await page
      .locator('.actions .discord, .legal a:text-is("Discord")')
      .evaluateAll(all => all.map(a => [a.textContent, a.href, a.target, a.rel].join()))
    log(
      invites.length === 2 && invites.every(i => i === `Discord,${about.discord},_blank,noopener`) ? 'ok' : 'WRONG',
      'Discord is beside Start and at the foot of the page, and opens in a tab of its own',
      invites.join(' | '),
    )
    // Phones and tablets, upright and on their side.
    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [568, 320],
      [667, 375],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1440, 810],
      [1000, 700],
      [1180, 820],
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(200)
      const bad = await page.evaluate(() => {
        const issues = []
        for (const q of [
          '.opening .title',
          '.opens',
          '.pals',
          '.opening .contribute',
          '.opening .garage-link',
          '.dress',
          '.adjust',
          '.go',
          '.control',
          '.actions .discord',
          '.browse',
        ]) {
          const item = document.querySelector(q),
            b = item.getBoundingClientRect()
          if (b.left < 0 || b.right > innerWidth || b.top < 0 || (q !== '.browse' && b.bottom > innerHeight))
            issues.push(q + ' out of bounds')
          if (
            q !== '.opening .title' &&
            b.bottom < innerHeight &&
            !item.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
          )
            issues.push(q + ' obscured')
        }
        const gap =
          document.querySelector('.rail-head').getBoundingClientRect().top -
          document.querySelector('.go').getBoundingClientRect().bottom
        const go = document.querySelector('.go')
        const face = getComputedStyle(go)
        const studs = Number(face.backgroundImage.match(/brick-red-(\d+)\.webp/)?.[1])
        const size = go.getBoundingClientRect()
        if (!studs || face.borderImageSource !== 'none' || Math.abs(size.width - (size.height * studs) / 2) > 1)
          issues.push('the Start brick must use one whole image at its original aspect ratio')
        const list = document.querySelector('.rail-list')
        if (list.scrollWidth > list.clientWidth) issues.push('popular needs horizontal scrolling')
        if (
          (innerWidth <= 500 || (innerHeight <= 550 && innerWidth <= 1024)) &&
          getComputedStyle(list).gridTemplateColumns.split(' ').length !== 2
        )
          issues.push('expected two columns')
        if (gap < 3) issues.push('only ' + gap + 'px below Start')
        if (document.querySelector('.actions .discord').getBoundingClientRect().height < 44)
          issues.push('the link to Discord is too low to tap')
        // Neither beside Start nor at the foot of the page does anything lie on its neighbor or break over two lines.
        for (const q of ['.island-copy p, .actions > *, .world-place > *, .rail-head, .social > *', '.legal div > *']) {
          const all = [...document.querySelectorAll(q)].filter(e => e.getClientRects().length && e.offsetWidth)
          for (const [i, e] of all.entries()) {
            const a = e.getBoundingClientRect()
            if (a.left < 0 || a.right > innerWidth) issues.push(e.textContent + ' is cut off')
            const words = document.createRange()
            words.selectNodeContents(e.lastChild)
            if (e.matches('.control, .legal a') && words.getClientRects().length !== 1)
              issues.push(e.textContent + ' is broken')
            for (const o of all.slice(i + 1)) {
              const b = o.getBoundingClientRect()
              if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
                issues.push(`${e.textContent} is on ${o.textContent}`)
            }
          }
        }
        return issues
      })
      log(bad.length ? 'WRONG' : 'ok', `menu fits at ${width} by ${height}`, bad.join())
      if ([390, 844].includes(width)) await shot(String(width))
    }
    await page.setViewportSize({ width: 1440, height: 810 })
    await wait(150)
    await page.click('.browse')
    await wait(300)
    const kinds = await page.evaluate(() =>
      [...document.querySelectorAll('.island-groups section')].map(
        s =>
          `${s.querySelector('h3').textContent}: ${[...s.querySelectorAll('strong')].map(b => b.textContent).join(', ')}`,
      ),
    )
    log(
      kinds.length === KINDS.filter(k => ISLANDS.some(k.of)).length ? 'ok' : 'WRONG',
      'islands by kind',
      kinds.join(' | '),
    )
    await shot('islands')
    await page.evaluate(() => {
      document.querySelector('.island-groups section:last-child').scrollIntoView({ block: 'end' })
    })
    await wait(200)
    await shot('islands-end')
    await page.click('.back-top')
    await page.click('.adjust')
    const seats = () => page.evaluate(() => [...game.sim.build.parts.values()].filter(p => p.def.seat).length),
      had = await seats()
    await wait(300)
    await page.click('.options .quiet[aria-label="Add vehicles"]')
    await wait(400)
    const now = await seats()
    const own = await page.evaluate(() =>
      [...game.sim.build.parts.values()]
        .filter(p => p.def.seat)
        .every(p => game.sim.build.jacksOf(p.links[0]).length === 1),
    )
    log(now === had + 2 && own ? 'ok' : 'WRONG', 'two more vehicles, each on its own jack', had, now, own)
    await shot('vehicles')
    await page.evaluate(() => {
      const b = game.sim.build,
        s = [...b.parts.values()].find(p => p.def.seat)
      b.release(s.links[0])
      b.break([...b.parts.values()].find(p => p.def.engine))
    })
    const all = await page.evaluate(() => game.sim.build.parts.size)
    await page.click('.options .quiet[aria-label="Clear loose pieces"]')
    await wait(200)
    const left = await page.evaluate(() => [game.sim.build.parts.size, document.querySelector('.toast').textContent])
    log(left[0] < all && /^Cleared/.test(left[1]) ? 'ok' : 'WRONG', 'clears loose pieces', all, ...left)
    // Words about what you just did lie over nothing, not even in a small window.
    for (const [width, height] of [
      [1440, 810],
      [1024, 640],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(100)
      const under = await page.evaluate(() => {
        const t = document.querySelector('.menu-pages .toast').getBoundingClientRect(),
          p = document.querySelector('.menu-pages .pages').getBoundingClientRect()
        return [t.top - p.bottom, innerHeight - t.bottom, t.height]
      })
      log(
        under[0] >= 0 && under[1] >= 0 && under[2] > 20 ? 'ok' : 'WRONG',
        `the message covers nothing at ${width}`,
        under,
      )
    }
    await page.waitForFunction(() => document.querySelector('.toast').hidden)
    for (const h of [810, 740, 680]) {
      await page.setViewportSize({ width: 1440, height: h })
      await wait(150)
      const over = await page.evaluate(() => {
        const b = document.querySelector('.pages')
        return b.scrollHeight - b.clientHeight
      })
      log(over > 0 ? 'WRONG' : 'ok', `settings fit at ${h}`, over)
    }
    await page.setViewportSize({ width: 1440, height: 810 })
    // A double click lands where Clear it appears, and must not clear anything.
    const pieces = () => page.evaluate(() => game.sim.build.parts.size),
      before = await pieces()
    await page.dblclick('.options .quiet:text-is("Clear the island")')
    await wait(200)
    log(
      (await page.isVisible('.sure')) && (await pieces()) === before ? 'ok' : 'WRONG',
      'a double click only asks whether to clear the island',
      await pieces(),
    )
    await wait(300)
    await shot('settings')
    await page.click('.sure .quiet:text-is("Keep it")')
    log(
      (await page.isVisible('.options .quiet:text-is("Clear the island")')) ? 'ok' : 'WRONG',
      'Keep it puts the question away',
    )
    await page.click('.switch >> nth=1')
    await page.click('.choice button >> nth=1')
    log(
      'settings applied',
      await page.evaluate(() =>
        JSON.stringify([game.sim.build.rules.breakage, JSON.parse(localStorage['snapyard-3']).settings]),
      ),
    )
    for (const [w, h] of [
      [1024, 640],
      [420, 800],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await wait(250)
      await shot(`${w}`)
    }
    await page.setViewportSize({ width: 1440, height: 810 })
    await page.click('.menu-pages .shut')
    await page.click('.go')
    await wait(700)
    await page.keyboard.press('Escape')
    await wait(500)
    await shot('paused')
    log('paused', await page.evaluate(() => !game.playing))
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    await page.setViewportSize({ width: 1280, height: 680 })
    await wait(400)
    await shot('return')
  },
  // The windows at the size of a large desktop browser.
  async tall({ page, shot }) {
    await page.setViewportSize({ width: 1728, height: 1050 })
    await wait(500)
    await shot('menu')
    await begin(page)
    await page.evaluate(() => {
      game.toolbox.togglePanel(true)
    })
    await wait(1200)
    await shot('all')
    await page.click('.tabs button:nth-child(9)')
    await wait(500)
    await shot('wheels')
  },
}
