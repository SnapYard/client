// Switching between building, walking and paused, and what lies over the game in play: the full screen, the map and messages.
import { frames, wait } from './help.mjs'

export const SCENES = {
  async modes({ page, shot, log }) {
    await page.click('.go')
    await frames(page, 10)
    const state = () =>
      page.evaluate(() => ({
        playing: game.playing,
        building: game.building,
        held: game.toolbox.held?.id ?? null,
        parts: game.sim.build.parts.size,
        bar: !document.querySelector('.bar').hidden,
        locked: !!document.pointerLockElement,
      }))
    const check = async (what, want) => {
      await frames(page, 4)
      const s = await state(),
        bad = Object.entries(want).filter(([k, v]) => s[k] !== v)
      log(bad.length ? 'WRONG' : 'ok', what, bad.length ? JSON.stringify(s) : '')
    }
    const calm = () => wait(400)
    const n = (await state()).parts
    await page.keyboard.press('1')
    await check('1 takes a piece', { held: 'brick-2x4', building: true })
    await page.keyboard.press('Escape')
    await check('Esc key puts it away', { held: null, playing: true })
    await calm()
    await page.keyboard.press('1')
    await frames(page, 20)
    log('locked before', (await state()).locked)
    await page.evaluate(() => document.exitPointerLock())
    await check('browser unlock puts it away', { held: null, playing: true })
    await calm()
    await page.keyboard.press('1')
    await frames(page, 20)
    await page.evaluate(async () => {
      game.input.releasing = true
      const again = () => {
        document.removeEventListener('pointerlockchange', again)
        if (!document.pointerLockElement) document.dispatchEvent(new Event('pointerlockchange'))
      }
      document.addEventListener('pointerlockchange', again)
      await document.exitPointerLock()
    })
    await frames(page, 6)
    log((await state()).held ? 'ok' : 'WRONG', 'a repeated release does not put the piece away')
    await page.keyboard.press('Escape')
    await calm()
    const face = () =>
      page.evaluate(() => {
        const p = [...game.sim.build.parts.values()].find(p => p.def.id === 'plate-2x4'),
          at = game.sim.build.worldPose(p.links[0]).pos,
          eye = at.clone()
        eye.x += 2
        eye.y += 1.5
        eye.z += 3
        const d = at.clone().sub(eye).normalize()
        game.fly = eye
        game.pitch = Math.asin(d.y)
        game.yaw = Math.atan2(-d.x, -d.z)
      })
    await page.mouse.move(720, 300)
    await face()
    await frames(page, 6)
    await shot('hover')
    await page.keyboard.press('b')
    await check('B leaves building', { building: false, bar: false })
    await shot('off')
    await page.keyboard.press('x')
    await page.mouse.click(720, 300, { button: 'right' })
    await check('X and right click do nothing outside building', { parts: n })
    await page.keyboard.press('b')
    await check('B returns to building', { building: true, bar: true })
    await page.keyboard.press('2')
    await face()
    await frames(page, 6)
    await shot('held')
    await page.keyboard.press('x')
    await check('X removes the highlighted piece while holding one', { parts: n - 1, held: 'plate-2x4' })
    await page.keyboard.press('z')
    await check('undo brings it back', { parts: n })
    await page.keyboard.press('Escape')
    await check('Esc puts away', { held: null, playing: true })
    await calm()
    await page.keyboard.press('Escape')
    await check('Esc again opens the menu', { playing: false })
  },
  async screen({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      state = () =>
        page.evaluate(() => ({
          full: !!document.fullscreenElement,
          playing: game.playing,
          held: game.toolbox.held?.id ?? null,
          locked: !!document.pointerLockElement,
          label: document.querySelector('.round:nth-child(3)').title,
        }))
    await page.click('.round:nth-child(3)')
    await wait(500)
    let s = await state()
    say(s.full && s.label.startsWith('Leave'), 'button fills the screen', s)
    await shot('menu')
    await page.click('.round:nth-child(3)')
    await wait(500)
    s = await state()
    say(!s.full && s.label.startsWith('Full'), 'and back', s)
    await page.click('.go')
    await wait(400)
    await page.keyboard.press('l')
    await wait(500)
    s = await state()
    say(s.full && s.playing && s.locked, 'L in play carries on playing', s)
    await shot('play')
    await page.keyboard.press('1')
    await wait(100)
    say((await state()).held, 'takes a piece')
    await page.keyboard.press('Escape')
    await wait(400)
    s = await state()
    say(s.full && s.playing && !s.held, 'Esc puts it away without leaving', s)
    await wait(300)
    await page.keyboard.press('Escape')
    await wait(400)
    s = await state()
    say(s.full && !s.playing && !s.locked, 'Esc opens the menu and frees the mouse', s)
    await page.keyboard.press('Escape')
    await wait(500)
    s = await state()
    say(s.full && s.playing, 'Esc in the pause menu resumes in full screen', s)
    await page.keyboard.press('Escape')
    await page.click('.main-menu')
    await page.keyboard.press('Escape')
    await wait(500)
    s = await state()
    say(!s.full && !s.playing, 'Esc on the island chooser leaves full screen', s)
    await page.click('.go')
    await wait(400)
    await page.keyboard.press('l')
    await wait(500)
    await page.evaluate(() => document.exitPointerLock())
    await wait(200)
    s = await state()
    say(s.playing && s.locked, 'losing the mouse on the way in is not Esc', s)
    await page.keyboard.press('l')
    await wait(500)
    s = await state()
    say(!s.full && s.playing, 'L leaves', s)
  },
  async map({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      open = () => page.evaluate(() => !document.querySelector('.map').hidden)
    await page.keyboard.press('m')
    await wait(150)
    say(!(await open()), 'stays shut in the menu')
    await page.click('.go')
    await wait(500)
    await page.keyboard.press('m')
    await wait(400)
    say(await open(), 'M opens it')
    await shot('island')
    const x = await page.evaluate(() => game.sim.character.pos.z)
    await page.keyboard.down('w')
    await wait(500)
    await page.keyboard.up('w')
    say(Math.abs((await page.evaluate(() => game.sim.character.pos.z)) - x) > 0.5, 'you can walk with it open')
    await page.keyboard.press('Escape')
    await wait(400)
    say(!(await open()) && (await page.evaluate(() => game.playing)), 'Esc shuts only the map')
    await page.keyboard.press('m')
    await wait(400)
    await page.keyboard.press('m')
    await wait(150)
    say(!(await open()), 'M shuts it')
    await page
      .evaluate(() => {
        game.travel('desert')
      })
      .catch(() => {})
    await page.waitForFunction(
      () => window.game?.sim.terrain.island.id === 'desert' && !document.querySelector('.go').disabled,
    )
    await page.click('.adjust')
    await wait(200)
    say(
      await page.evaluate(() => {
        const b = document.querySelector('.pages')
        return b.scrollHeight <= b.clientHeight
      }),
      'settings fit here too',
    )
    await shot('settings')
    await page.click('.menu-pages .shut')
    await page.click('.go')
    await wait(300)
    await page.evaluate(() => {
      const w = game.sim.worms
      for (let i = 0; i < 9000 && w.list.filter(w => w.out > 90).length < 1; i++)
        for (const o of w.list) o.step(1 / 120, null, w.list)
    })
    await page.keyboard.press('m')
    await wait(400)
    await shot('desert')
  },
  async toast({ page, shot, log }) {
    // The message stays centered, even when its text changes.
    await page.click('.go')
    await wait(300)
    for (const [i, text] of ['Not building', 'Point at a booster, balloon or motor to set its channel'].entries()) {
      const off = await page.evaluate(t => {
        const e = document.querySelector('.toast')
        e.hidden = false
        e.style.transition = 'none'
        e.textContent = t
        e.style.opacity = 1
        const r = document.createRange()
        r.selectNodeContents(e)
        const w = r.getBoundingClientRect(),
          b = e.getBoundingClientRect()
        return [(w.left + w.right - b.left - b.right) / 2, (w.top + w.bottom - b.top - b.bottom) / 2]
      }, text)
      log(off.every(v => Math.abs(v) < 1) ? 'ok' : 'WRONG', text, JSON.stringify(off.map(v => +v.toFixed(2))))
      await shot(i)
    }
  },
}
