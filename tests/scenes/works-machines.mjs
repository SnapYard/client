import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { WORKS } from '../../src/audio/works-cuts.ts'
import { frames, picture } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'
import { arrive } from './works-views.mjs'

// Let all of the real simulation run. Hold the two dispatch schedules steady
// while choosing, even on a very slow software-rendered browser.
async function hold(p) {
  await p.evaluate(() => {
    const sim = game.sim
    const step = sim.step.bind(sim)
    window.quayTime = 1
    sim.step = () => {
      sim.time = window.quayTime
      step()
    }
  })
}
async function at(p, t) {
  await p.evaluate(v => {
    window.quayTime = v
  }, t)
  await frames(p, 4)
}
async function read(p, id) {
  return p.evaluate(i => {
    const a = game.sim.engineering.freight.arms[i]
    return [a.version, a.from, a.to, a.target]
  }, id)
}

export const MACHINES = {
  async worksCranes({ page }) {
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start
      window.craneSounds = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer && !this.loop) window.craneSounds.push({ start: args[1], len: args[2] })
        return start.apply(this, args)
      }
    })
    await arrive(page)
    await page.setViewportSize({ width: 1224, height: 706 })
    await hold(page)
    await page.evaluate(() => game.workshop.visit('lift'))
    await page.locator('.rw-open-cranes').click()
    await frames(page, 5)
    assert.deepEqual(await read(page, 0), [0, 0, 1, 1])
    await page.keyboard.press('3')
    assert.deepEqual(await read(page, 0), [1, 0, 2, 2])
    await page.evaluate(() => {
      window.craneSounds = []
    })
    for (const t of [1.73, 2, 2.35, 2.5, 4.6, 7.8]) await at(page, t)
    await page.locator('.rw-order[data-bay="2"]').click()
    assert.deepEqual(await read(page, 0), [2, 0, 2, 1])
    await picture(page, 'rivet-crane-west')
    await page.keyboard.press('ArrowRight')
    await page.locator('.rw-berth[title^="Bay 1"]').click()
    assert.deepEqual(await read(page, 1), [1, 0, 1, 0])
    await picture(page, 'rivet-crane-east')
    await page.keyboard.press('ArrowLeft')
    for (const t of [10.3, 10.71, 13.48, 13.775, 14.24, 16.1]) await at(page, t)
    assert.deepEqual(await read(page, 0), [2, 2, 1, 1])
    if (existsSync(new URL('../../public/assets/sounds/rivet-works.mp3', import.meta.url))) {
      const take = await page.evaluate(() => window.craneSounds)
      const heard = k => take.filter(q => Math.abs(q.start - WORKS[k][0]) < 0.001)
      assert.equal(heard('latch').length, 2)
      assert.equal(heard('hoist').filter(q => q.len > 2).length, 2)
      assert.equal(heard('bumper').length, 1)
    }
    await page.keyboard.press('Escape')
    await page.waitForSelector('.rw-pitch')
    await page.evaluate(() => {
      game.workshop.explore()
      const c = game.sim.character
      c.teleport(c.pos.clone().set(146.44, 3.65, -0.6))
    })
    await page.waitForSelector('.rw-invite')
    assert.match(await page.locator('.rw-invite').innerText(), /Run cranes/i)
    await page.keyboard.press('e')
    await page.waitForSelector('.rw-dispatch')
    await page.locator('.rw > .rw-tool').click()
    assert.equal(await page.evaluate(() => game.workshop.scene), 'roam')
    assert.equal(await page.evaluate(() => game.sim.engineering.score), 0)
  },
  async worksDockTouch({ page, log }) {
    const { p, press, wrong, done } = await phone(page, log, 'rivet-works', TALL)
    await press('.go')
    await p.waitForSelector('.rw-pitch')
    await hold(p)
    await p.evaluate(() => game.workshop.visit('lift'))
    await press('.rw-open-cranes')
    await press('.rw-order[data-bay="3"]')
    assert.deepEqual(await read(p, 0), [1, 0, 2, 2])
    for (const size of [TALL, WIDE, { width: 320, height: 568 }, { width: 568, height: 320 }]) {
      await p.setViewportSize(size)
      for (const i of [0, 1]) {
        await press('.rw-tower:nth-child(' + (i + 1) + ')')
        await frames(p, 6)
        const fits = await p.evaluate(() => {
          const buttons = [...document.querySelectorAll('.rw button')]
          const boxes = buttons.map(b => b.getBoundingClientRect())
          return (
            boxes.length === 9 &&
            boxes.every(
              (r, j) =>
                r.width >= 35 &&
                r.height >= 35 &&
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.top >= 0 &&
                r.bottom <= innerHeight &&
                !boxes.some(
                  (s, k) =>
                    j !== k &&
                    Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 &&
                    Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1,
                ),
            )
          )
        })
        assert.ok(fits, 'crane ' + i + ' buttons at ' + size.width + ' by ' + size.height)
      }
      if (size === TALL || size === WIDE) await picture(p, 'rivet-dock-' + size.width)
    }
    await press('.rw-berth[title^="Bay 1"]')
    assert.deepEqual(await read(p, 1), [1, 0, 1, 0])
    await press('.rw > .rw-tool')
    await p.waitForSelector('.rw-pitch')
    assert.deepEqual(wrong, [])
    await done()
  },
}
