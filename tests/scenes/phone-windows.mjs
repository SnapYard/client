// Every window and button on every size of phone, clear of the notch.
import { ISLANDS } from '../../src/core/island.ts'
import { kindOf } from '../../src/ui/kinds.ts'
import { wait } from './help.mjs'
import { WIDE, TALL, phone, notched } from './phone-help.mjs'

export const SCENES = {
  // Small phones and tablets.
  async 'phone-sizes'({ page, log }) {
    const { p, press, sizes, done } = await phone(page, log, 'island')
    await p.tap('.go')
    await wait(400)
    await sizes('s-walk', 'on foot')
    await press('.pad.KeyB')
    await wait(300)
    await sizes('s-build', 'building')
    await p.tap('.board .ready.yellow')
    await p.evaluate(() => {
      const v = game.sim.vehicles.machines.find(m => m.seat && m.thrusters.length)
      game.together.do({ do: 'release', at: [v.seat.id, 0] })
      game.driver.enter(v.seat)
    })
    await wait(500)
    await sizes('s-fly', 'flying')
    await done()
  },
  // Windows you meet on the way: the menu's pages, saving a build, and how it ended.
  async 'phone-windows'({ page, log }) {
    const { p, finger, press, say, shot, done } = await phone(page, log, 'four-forts')
    const fits = async name => {
      for (const [n, v] of [
        ['wide', WIDE],
        ['tall', TALL],
      ]) {
        await p.setViewportSize(v)
        await wait(250)
        await shot(`${name}-${n}`)
        const off = await p.evaluate(() =>
          [...document.querySelectorAll('#ui button, #ui input, #ui [data-press]')]
            .filter(e => e.offsetParent && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
            .filter(e => {
              const r = e.getBoundingClientRect()
              return r.width && !e.closest('.rail-list, .island-filters') && (r.left < -2 || r.right > innerWidth + 2)
            })
            .map(e => e.className || e.textContent),
        )
        say(!off.length, `nothing runs off the side: ${name}, ${n}`, off)
      }
      await p.setViewportSize(WIDE)
      await wait(150)
    }
    await p.tap('.pals')
    await fits('menu-together')
    await p.tap('.turn button:text-is("Settings")')
    await fits('menu-settings')
    await p.locator('.choice button', { hasText: 'Fast' }).tap()
    say(
      (await p.evaluate(() => JSON.parse(localStorage.getItem('snapyard-3')).settings?.look)) !== 'slow',
      'how fast it looks around can be set',
    )
    await p.tap('.menu-pages .shut')
    await p.tap('.go')
    await wait(400)
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
    const yaw = await p.evaluate(() => game.yaw)
    await finger.down(1, 420, 200)
    await finger.to(1, 520, 200)
    await finger.up(1)
    const turned = Math.abs((await p.evaluate(() => game.yaw)) - yaw)
    say(!turned, 'and in a fight nothing turns the view', turned)
    await p.evaluate(() => game.sim.battle.contest.finish(null))
    await p
      .waitForFunction(() => ['won', 'lost', 'drawn'].includes(game.sim.battle.phase), null, { timeout: 5000 })
      .catch(() => {})
    await wait(600)
    await fits('result')
    await press('.matchcard [data-press=Enter]')
    await wait(400)
    say(
      await p.evaluate(() => ['lobby', 'ready', 'rest', 'play'].includes(game.sim.battle.phase)),
      'Play again can be tapped',
      await p.evaluate(() => game.sim.battle.phase),
    )
    await done()
  },
  // Keep the figure, the selected outfit and the color controls within reach together.
  async 'phone-wardrobe'({ page, log }) {
    const { p, shot, say, done } = await phone(page, log, 'island', TALL)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.tap('.dress')
    await p.waitForSelector('.wardrobe .tile canvas')
    const pick = t => p.tap('.wardrobe .tabs button:text-is("' + t + '")')
    const check = async name => {
      await wait(420)
      await shot('closet-' + name)
      const faults = await p.evaluate(() => {
        const area = document.querySelector('.wardrobe').getBoundingClientRect()
        const bad = []
        for (const b of document.querySelectorAll(
          '.wardrobe .top button,.turn-figure button,.dyes button,.wardrobe .tabs [aria-pressed=true]',
        )) {
          const r = b.getBoundingClientRect()
          if (!r.width) continue
          if (
            r.left < 0 ||
            r.right > innerWidth + 1 ||
            r.top < 0 ||
            r.bottom > innerHeight ||
            !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
            bad.push(b.ariaLabel || b.textContent)
          if (b.closest('.turn-figure') && r.top < area.bottom && r.bottom > area.top && r.left < area.right)
            bad.push('turn button over shelf')
        }
        for (const b of document.querySelectorAll('.wardrobe .top,.racks,.which,.wardrobe .tabs'))
          if (b.scrollWidth > b.clientWidth + 1) bad.push(b.className + ' too wide')
        const racks = document.querySelector('.racks')
        if (racks.clientHeight < 90) bad.push('no room to pick')
        if (
          racks.closest('[data-tab="Glider"]') &&
          racks.querySelector('.tile').getBoundingClientRect().bottom > racks.getBoundingClientRect().bottom + 1
        )
          bad.push('first glider hidden by the color tray')
        return bad
      })
      say(!faults.length, 'the wardrobe fits at ' + name, faults)
    }
    await check('outfits')
    const before = await p.evaluate(() => game.dressing.mirror.turn)
    await p.tap('.turn-figure button:first-child')
    const after = await p.evaluate(() => game.dressing.mirror.turn)
    say(Math.abs(after - before - Math.PI / 2) < 0.001, 'one tap turns the figure a quarter turn')
    await p.tap('.turn-figure button:last-child')
    say(
      Math.abs((await p.evaluate(() => game.dressing.mirror.turn)) - before) < 0.001,
      'the other arrow brings the figure back',
    )
    await p.tap('.racks .tile:has(span:text-is("Knight"))')
    await pick('Head')
    await p.tap('.dyes button[title=Purple]')
    say(await p.evaluate(() => game.figure.look.head[1] === 'purple'), 'tapping a swatch changes the helmet')
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [568, 320],
      [667, 375],
      [844, 390],
      [768, 1024],
      [1024, 768],
    ]) {
      await p.setViewportSize({ width, height })
      await check('helmet-' + width)
    }
    await pick('Glider')
    await p.setViewportSize({ width: 568, height: 320 })
    await check('glider-small')
    await p.setViewportSize(TALL)
    await check('glider-tall')
    await pick('Face')
    await check('face')
    await p.tap('.wardrobe .close')
    say(
      await p.evaluate(() => !game.stage.camera.view?.enabled && !document.querySelector('.sheet').hidden),
      'the normal view returns after trying on an outfit',
    )
    await done()
  },
  // Picking from the grid and from search, on a phone.
  async 'phone-islands'({ page, log }) {
    const { p, finger, say, shot, done } = await phone(page, log, 'island', TALL)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    const fits = () =>
      p.evaluate(() => {
        const list = document.querySelector('.rail-list')
        const boxes = [...list.children].map(b => b.getBoundingClientRect())
        return (
          list.scrollWidth <= list.clientWidth &&
          boxes.every(
            (r, i) =>
              r.left >= 0 &&
              r.right <= innerWidth &&
              (i < 2 || r.top > boxes[i - 2].bottom) &&
              (i % 2 === 0 || r.top === boxes[i - 1].top),
          )
        )
      })
    for (const viewport of [{ width: 320, height: 568 }, WIDE, { width: 932, height: 430 }, TALL]) {
      await p.setViewportSize(viewport)
      await wait(120)
      say(await fits(), 'two islands per row, with no sideways scrolling at ' + viewport.width)
    }
    const [, y] = await finger.at('.place')
    await finger.down(1, 120, y)
    await finger.to(1, 120, 202, 14)
    await finger.up(1)
    await wait(500)
    say(await p.evaluate(() => document.querySelector('.sheet').scrollTop > 100), 'swiping up reveals the other rows')
    await p.locator('.island-rail').scrollIntoViewIfNeeded()
    await shot('popular')
    const last = p.locator('.place').last()
    const id = await last.getAttribute('data-island')
    const chosen = ISLANDS.find(w => w.id === id)
    await last.tap()
    await wait(240)
    say(
      await p.evaluate(
        name =>
          document.querySelector('.island-copy h1').textContent === name &&
          game.sim.terrain.island.id === 'island' &&
          !game.playing,
        chosen.name,
      ),
      'tap previews the last popular island without starting',
    )
    await shot('last-preview')
    await p.tap('.browse')
    await p.tap('[data-kind="Sports"]')
    await p.tap('.result[data-island="blitz-bay"]')
    say((await p.locator('.island-copy h1').innerText()) === 'Blitz Bay', 'football can be found through Sports')
    await shot('blitz-preview')
    await p.tap('.browse')
    await p.tap('[data-kind="Hero battles"]')
    say(
      (await p.locator('.result').count()) === ISLANDS.filter(i => kindOf(i) === 'Hero battles').length,
      'the last filter works on a phone',
    )
    await shot('browse-heroes')
    await p.tap('.result[data-island="beacon-keep"]')
    say(
      await p.evaluate(
        () =>
          document.querySelector('.sheet').scrollTop < 1 &&
          document.querySelector('.island-copy h1').textContent === 'Beacon Keep',
      ),
      'a result brings the preview into view',
    )
    await p.tap('.go')
    await p.waitForFunction(() => window.game?.sim.terrain.island.id === 'beacon-keep' && game.playing)
    await shot('beacon-lobby')
    await done()
  },
  async 'phone-build-windows'({ page, log }) {
    const { p, finger, press, look, say, shot, done } = await phone(page, log, 'island')
    await p.tap('.adjust')
    await p.locator('.choice button', { hasText: 'Fast' }).tap()
    await p.tap('.menu-pages .shut')
    await p.tap('.opens')
    say(!(await p.locator('.games .hosts').isVisible()), 'a phone does not offer to host')
    await p.tap('.games .shut')
    await look('w-islands')
    await p.tap('.go')
    await wait(300)
    const yaw = await p.evaluate(() => game.yaw)
    await finger.down(1, 420, 200)
    await finger.to(1, 520, 200)
    await finger.up(1)
    const turned = Math.abs((await p.evaluate(() => game.yaw)) - yaw)
    say(turned > 0.75, 'set to look around fast, it does', turned)
    await press('.pad.KeyB')
    await wait(200)
    await press('.more')
    await wait(400)
    await look('w-pieces')
    await press('.panel .close')
    await p.tap('.board .ready.yellow')
    await p.evaluate(() => {
      const v = game.sim.vehicles.machines.find(m => m.seat && !m.thrusters.length),
        l = v.seat.links[0],
        at = game.sim.build.worldPose(l).pos
      game.sim.character.teleport(at.clone().add({ x: 0, y: 0, z: 4 }))
      game.yaw = 0
      game.pitch = -0.25
    })
    await wait(300)
    await press('.pad.KeyB')
    await wait(200)
    await p.locator('.board .do', { hasText: 'Save' }).tap()
    await wait(300)
    await look('w-save')
    const whole = () =>
      p.evaluate(() => {
        const r = document.querySelector('.saver').getBoundingClientRect()
        return r.top >= 0 && r.bottom <= visualViewport.height
      })
    say(await whole(), 'the save window fits on a phone on its side')
    // As a phone does when its keyboard comes up.
    await p.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { value: 175, configurable: true })
      visualViewport.dispatchEvent(new Event('resize'))
    })
    await wait(100)
    await shot('w-typing')
    say(await whole(), 'and stays above the keyboard')
    for (const to of ['beacon-keep', 'four-forts', 'siege-isles', 'island']) {
      await p.evaluate(to => game.travel(to), to).catch(() => {})
      await p.waitForFunction(
        to => window.game?.sim.terrain.island.id === to && !document.querySelector('.go').disabled,
        to,
        { timeout: 20000 },
      )
      await p.tap('.opening button:text-is("Controls")')
      say(
        (await p.textContent('.turn [aria-pressed=true]')) === 'Controls',
        `with one picked it shows how to play it: ${to}`,
      )
      await shot(`w-how-${to}`)
    }
    await done()
  },
  // A phone with a notch and a bar along the bottom: nothing to press or read lies under them.
  async 'phone-notch'({ page, log }) {
    const { p, press, say, shot, done } = await phone(page, log, 'beacon-keep')
    const both = notched(p, say, shot)
    await both('n-menu')
    await p.tap('.go')
    await wait(400)
    await both('n-heroes')
    await press('.acts .main')
    await p.waitForFunction(() => game.fighting.on, null, { timeout: 9000 })
    await wait(300)
    await both('n-castle')
    await done()
  },
  async 'phone-notch-build'({ page, log }) {
    const { p, press, say, shot, done } = await phone(page, log, 'island')
    const both = notched(p, say, shot)
    await p.tap('.go')
    await wait(300)
    await both('n-new')
    await press('.pad.KeyB')
    await wait(200)
    await both('n-build')
    await press('.more')
    await wait(300)
    await both('n-pieces')
    await done()
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
