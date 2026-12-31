import { existsSync } from 'node:fs'
import { BREAKS, FALL, PLOPS, SPLASH } from '../../src/audio/bridge.ts'
import { WORKS as TOOL } from '../../src/audio/works-cuts.ts'
import { CROWD } from '../../src/audio/stands.ts'
import { TIDES } from '../../src/audio/tide-cuts.ts'
import { travel, picture, wait, begin, frames } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'
import { ready } from './together-help.mjs'
import assert from 'node:assert/strict'

import { MACHINES } from './works-machines.mjs'
import { worksCrowd } from './supporters.mjs'
import { DELIVERY, loadGoldCart, openWorkshopPair } from './works-delivery.mjs'
import { arrive, solutions, fill, WORKS_VIEWS } from './works-views.mjs'

/** Inspect real simulation frames at known moments, even at low frame rates. */
async function review(page, log, times) {
  await arrive(page)
  await page.setViewportSize({ width: 1040, height: 645 })
  await fill(page)
  await page.evaluate(() => {
    const sim = game.sim
    window.nextTime = 0
    const step = sim.step.bind(sim)
    sim.step = () => {
      const r = sim.engineering.at(game.workshop.job).run
      if (!r || r.done || r.t < window.nextTime) step()
    }
  })
  for (const [job, moments] of Object.entries(times)) {
    await page.evaluate(j => game.workshop.visit(j), job)
    await wait(230)
    await page.locator('.rw-pitch .rw-primary').click()
    await wait(340)
    await picture(page, 'review-' + job)
    await page.locator('.rw-actions .rw-primary').click()
    for (const [n, t] of moments.entries()) {
      await page.evaluate(stop => {
        window.nextTime = stop
        const lab = game.sim.engineering
        const r = lab.at(game.workshop.job).run
        for (let i = 0; i < 4000 && r && r.t < stop && !r.done; i++) lab.step()
      }, t)
      await frames(page, 10)
      await picture(page, 'review-' + job + n)
    }
    await page.evaluate(() => {
      window.nextTime = 50
      const a = game.sim.engineering
      const run = a.at(game.workshop.job).run
      for (let i = 0; i < 4000 && !run.done; i++) a.step()
    })
    await wait(1060)
    const state = await page.evaluate(() => game.sim.engineering.at(game.workshop.job))
    log(job, state.stars, state.run.t.toFixed(2), state.run.note)
    assert.equal(state.stars, 3)
    await picture(page, 'review-' + job + '-result')
  }
}
export const SCENES = {
  worksCrowd,
  ...WORKS_VIEWS,
  ...MACHINES,
  ...DELIVERY,
  async worksLaunch({ page, log }) {
    await review(page, log, { climb: [0.05, 0.7, 1.6, 2.2, 3.4, 7, 10, 13] })
  },
  async worksAwards({ page, log }) {
    await page.setViewportSize({ width: 1280, height: 792 })
    await travel(page, 'rivet-works')
    await begin(page)
    await page.waitForSelector('.rw-pitch')
    await fill(page)
    // Start every test at the bench. Hurry just the physics during the run.
    for (const [i, j] of [...Object.keys(solutions), 'delivery'].entries()) {
      if (i) await page.locator('.rw-result .rw-primary').click()
      else await page.getByRole('button', { name: 'Meet Dash' }).click()
      assert.equal(await page.evaluate(() => game.workshop.job), j)
      await page.locator('.rw-pitch .rw-primary').click()
      if (j === 'delivery') {
        assert.equal(await page.evaluate(() => game.sim.engineering.prizes), 0)
        await loadGoldCart(page)
        await page.getByRole('button', { name: 'Test cart', exact: true }).click()
      } else await page.locator('.rw-actions .rw-primary').click()
      await page.waitForSelector('.rw-live')
      const score = await page.evaluate(j => {
        const lab = game.sim.engineering
        const r = lab.at(j).run
        for (let i = 0; i < 4800 && !r.done; i++) lab.step()
        return lab.score
      }, j)
      assert.equal(score, (i + 1) * 3)
      await page.waitForSelector('.rw-result')
      log(j, score)
    }
    await page.getByRole('button', { name: 'Back to Rivet' }).click()
    await wait(650)
    await picture(page, 'rivet-awards')
    await page.locator('.rw-pitch .rw-primary').click()
    await page.waitForSelector('.wardrobe:not([hidden])')
    for (const [prize, item] of [
      ['Master Engineer', 'wrench'],
      ['Clockwork Ace', 'helmet'],
    ]) {
      await page.locator('.wardrobe').getByTitle(prize, { exact: true }).first().click({ timeout: 2800 })
      await wait(670)
      await picture(page, 'rivet-' + item)
    }
    await page.keyboard.press('Escape')
    await page.reload()
    await ready(page)
    await begin(page)
    await page.waitForSelector('.rw-row')
    assert.deepEqual(await page.evaluate(() => [game.sim.engineering.completed, game.sim.engineering.score]), [9, 27])
    await wait(620)
    await picture(page, 'rivet-chart-done')
    await page.locator('.rw-hq').click()
    await wait(480)
    await picture(page, 'rivet-return')
  },
  async worksNotes({ page, log }) {
    await travel(page, 'rivet-works')
    await page.setViewportSize({ width: 1180, height: 732 })
    await begin(page)
    await fill(page)
    for (const j of Object.keys(solutions)) {
      await page.evaluate(j => game.workshop.visit(j), j)
      await page.locator('.rw-pitch .rw-primary').click()
      const icons = await page.evaluate(() => {
        const g = game.workshop
        const n = document.querySelectorAll('.rw-socket').length
        let figures = 0
        for (let i = n - 1; i >= 0; i--) {
          g.index = i
          g.redraw()
          figures += document.querySelectorAll('.rw-swatch canvas').length
        }
        return figures
      })
      log(j, icons)
      await wait(270)
      await picture(page, 'bench-' + j)
      await page.locator('.rw-goal button').click()
      await wait(230)
      await picture(page, 'notes-' + j)
      await page.keyboard.press('Escape')
      await page.waitForSelector('.rw-plan', { state: 'hidden', timeout: 2200 })
    }
  },
  async worksLink({ page, log }) {
    await page.goto(new URL('?island=rivet-works', process.argv[3] || 'http://localhost:5189').href)
    await ready(page)
    await wait(470)
    await picture(page, 'works-link')
    await page.setViewportSize({ width: 390, height: 844 })
    await wait(980)
    await picture(page, 'works-link-phone')
    await page.setViewportSize({ width: 1280, height: 800 })
    await begin(page)
    await page.waitForSelector('.rw-pitch', { timeout: 15000 })
    await wait(620)
    await picture(page, 'rivet-open')
    await page.getByRole('button', { name: 'All 9 jobs' }).click()
    await wait(320)
    await picture(page, 'rivet-chart')
    await page.locator('.rw-row[data-job="egg"]').click()
    await page.locator('.rw-pitch .rw-primary').click()
    await page.locator('.rw-choice[data-pick="2"]').click()
    await wait(140)
    await page.reload()
    await ready(page)
    await begin(page)
    await page.waitForSelector('.rw-row')
    assert.equal(await page.evaluate(() => game.sim.engineering.at('egg').design[0]), 2)
    await page.locator('.rw-paper .rw-tool').click()
    await wait(480)
    await page.keyboard.press('Tab')
    await page.keyboard.press('p')
    await page.keyboard.press('b')
    await wait(250)
    assert.equal(await page.evaluate(() => game.building || game.showroom.active), false)
    await page.keyboard.press('Escape')
    await page.waitForSelector('.pause-actions')
    await picture(page, 'rivet-pause')
    log('Saved fitting survives reload. Normal builder unavailable.')
  },
  async worksSound({ page, log }) {
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start
      window.fx = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer)
          window.fx.push({ duration: this.buffer.duration, offset: args[1], length: args[2], loop: this.loop })
        return start.apply(this, args)
      }
    })
    await arrive(page)
    await fill(page)
    await page.evaluate(() => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(0, 2.83, -8.52))
    })
    await wait(490)
    const test = async (job, time) => {
      await page.evaluate(j => game.workshop.visit(j), job)
      await wait(450)
      await page.locator('.rw-pitch .rw-primary').click()
      await wait(240)
      await page.locator('.rw-actions .rw-primary').click()
      await page.waitForSelector('.rw-live')
      await page.evaluate(t => {
        const l = game.sim.engineering,
          r = l.at(game.workshop.job).run
        while (!r.done && r.t < t) l.step()
      }, time)
      await frames(page, 8)
    }
    const inland = await page.evaluate(() => window.fx)
    assert.ok(!inland.some(x => x.loop && Math.abs(x.offset - TIDES.surf[0]) < 0.001), 'no surf at the hall')
    await test('rescue', 1.7)
    await test('flood', 2.5)
    await test('derby', 3.2)
    await test('lift', 0.62)
    await page.evaluate(() => {
      const l = game.sim.engineering,
        r = l.at('lift').run
      while (!r.done && r.y < 12.1) l.step()
    })
    await frames(page, 8)
    const played = await page.evaluate(() => window.fx)
    const had = file => existsSync(new URL('../../public/assets/sounds/' + file, import.meta.url))
    const cut = (start, loop = false) => played.some(x => x.loop === loop && Math.abs(x.offset - start) < 0.001)
    if (had('tides.mp3')) {
      for (const name of ['surf', 'power', 'wake', 'falls']) assert.ok(cut(TIDES[name][0], true), name)
      assert.ok(cut(TIDES.ignition[0]), 'ignition')
    }
    if (had('rivet-works.mp3')) {
      for (const name of ['escapement', 'hearth']) assert.ok(cut(TOOL[name][0], true), name)
      for (const name of ['windup', 'bricks']) assert.ok(cut(TOOL[name][0]), name)
      const [start, length] = TOOL.hoist
      const motor = played.filter(
        x =>
          x.offset >= start &&
          x.offset < start + length &&
          Math.abs(x.duration - played.find(q => q.offset === TOOL.windup[0])?.duration) < 0.1,
      )
      assert.equal(motor.length, 2, 'Heavy Lift spins up and brakes once')
      assert.ok(
        motor.every(cue => !cue.loop && cue.length <= 0.7),
        'no continuous motor',
      )
    }
    if (had('football-stadium.mp3'))
      assert.ok(cut(CROWD.claps.start) || cut(CROWD.gain.start), 'crowd reacts to the wall')
    if ([...BREAKS, FALL, PLOPS, SPLASH].every(had)) {
      // Too weak for the truck. It is left to fall at its own pace, for the sounds follow the frames that are seen.
      await fill(page, { bridge: '111111' })
      await page.evaluate(() => {
        window.fx = []
      })
      await test('bridge', 1)
      await page.waitForSelector('.rw-result', { timeout: 60000 })
      const crash = (await page.evaluate(() => window.fx)).filter(x => !x.loop)
      const whole = crash.filter(x => x.offset === 0 && x.length === x.duration).map(x => x.length.toFixed(1))
      log('A bridge gives way', whole.join(', '))
      assert.deepEqual(whole, ['1.0', '2.6', '1.5', '2.5'], 'the break, the fall, the pieces and the truck')
      for (const cue of [TOOL.snap, TIDES.plunge])
        assert.ok(!crash.some(x => Math.abs(x.offset - cue[0]) < 0.001), 'nothing plainer over them')
    }
    log('Hearths, outboard, wake, water and crowd cuts checked in muted Chromium.')
  },
  async worksHands({ page, log }) {
    await arrive(page)
    await page.setViewportSize({ width: 1280, height: 768 })
    await page.evaluate(() => game.workshop.visit('jump'))
    await page.locator('.rw-pitch .rw-primary').click()
    await frames(page, 6)
    const shape = () =>
      page.evaluate(() => [game.sim.engineering.at('jump').design.join(''), game.works.preview?.join('') ?? ''])
    const where = async selector => {
      const r = await page.locator(selector).first().boundingBox()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const part = await where('.rw-choice[data-pick="2"]')
    const build = await where('.rw-orbit')
    const { mouse } = page
    await mouse.move(...part)
    await frames(page, 3)
    assert.deepEqual(await shape(), ['00000000', '20000000'])
    await mouse.down()
    await mouse.move(...build, { steps: 12 })
    await picture(page, 'works-carry')
    await mouse.move(1200, 80, { steps: 10 })
    await mouse.up()
    assert.deepEqual(await shape(), ['00000000', ''])
    await mouse.move(...part)
    await mouse.down()
    await mouse.move(...build, { steps: 12 })
    await mouse.up()
    await frames(page, 4)
    assert.deepEqual(await shape(), ['20000000', ''])
    const next = page.locator('.rw-stud:visible').first()
    const i = await next.getAttribute('data-mount')
    await next.click()
    await page.waitForSelector('.rw-socket.current[data-socket="' + i + '"]')
    await page.locator('.rw-choice[data-pick="1"]').click()
    await frames(page, 4)
    assert.equal((await shape())[0][Number(i)], '1')
    await page.keyboard.press('z')
    await frames(page, 4)
    assert.equal((await shape())[0], '20000000')
    await picture(page, 'works-preview')
    log('Hover, canceled drag, committed drop, on-model stud and undo all verified')
  },
  async worksRoad({ page, log }) {
    await review(page, log, { jump: [5, 6.4, 7.05], bridge: [1, 4.94, 6], climb: [3, 10], derby: [2.5, 4, 5.36] })
  },
  async worksPort({ page, log }) {
    await review(page, log, {
      rescue: [2.55, 5.05, 5.9, 6.42, 9.3, 11.75, 12.43, 12.98, 13.42, 14.03],
      flood: [2.9, 6.75],
      lift: [1.9, 4.2],
      egg: [1, 2.5, 2.88, 3.63],
    })
  },
  async worksPhone({ page, log }) {
    const { p, shot, press, done, finger } = await phone(page, log, 'rivet-works', TALL)
    await press('.go')
    const show = async (name, v) => {
      await p.setViewportSize(v)
      await frames(p, 8)
      await shot('rivet-' + name)
      log(
        name,
        await p.evaluate(() =>
          [...document.querySelectorAll('.rw-card, .rw-list, .rw-primary, .rw-head')].map(el => [
            el.className,
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
          ]),
        ),
      )
    }
    await show('welcome', TALL)
    await p.getByRole('button', { name: 'All 9 jobs' }).tap()
    await show('chart', TALL)
    await show('chart-wide', WIDE)
    await p.locator('[data-job="jump"]').tap()
    await show('pitch', WIDE)
    await press('.rw-pitch .rw-primary')
    await show('edit', WIDE)
    const [x, y] = await finger.at('.rw-orbit')
    const eye = async () => p.evaluate(() => game.eye.toArray())
    const before = await eye()
    await finger.down(1, x, y)
    await finger.to(1, x - 120, y + 20)
    await finger.up(1)
    assert.notDeepEqual(before, await eye())
    const [a, b] = await finger.at('.rw-choice[data-pick="2"]')
    await finger.down(3, a, b)
    await finger.to(3, x, y)
    await frames(p, 3)
    assert.deepEqual(
      await p.evaluate(() => [game.works.preview?.[0], game.sim.engineering.at('jump').design[0]]),
      [2, 0],
    )
    await finger.up(3)
    await p.waitForSelector('[data-socket="1"].current')
    await press('.rw-choice[data-pick="2"]')
    await show('edit-tall', TALL)
    await show('edit-small', { width: 568, height: 320 })
    await show('edit-tablet', { width: 768, height: 1024 })
    await show('edit-small-portrait', { width: 320, height: 568 })
    await p.setViewportSize(TALL)
    for (const n of '222') await press('.rw-choice[data-pick="' + n + '"]')
    await press('.rw-actions .rw-primary')
    await p.waitForSelector('.rw-live', { timeout: 4000 })
    await show('live', TALL)
    await press('.rw-stop')
    await p.waitForSelector('.rw-actions')
    await press('.rw-nav .rw-tool')
    await show('roam', TALL)
    await done()
  },
  async worksPair({ page, log }) {
    const guest = await openWorkshopPair(page)
    const both = [page, guest]
    for (const p of both) {
      await p.getByRole('button', { name: 'Meet Dash' }).click()
      await p.locator('.rw-pitch .rw-primary').click()
    }
    const same = async (j, expected) => {
      await Promise.all(
        both.map(p =>
          p.waitForFunction(([j, d]) => game.sim.engineering.at(j).design.join('') === d, [j, expected], {
            timeout: 3800,
          }),
        ),
      )
    }
    let now = ''
    for (const [i, kind] of Array.from(solutions.jump).slice(0, 5).entries()) {
      const p = both[i % 2]
      await p.locator('[data-socket="' + i + '"]').click()
      await p.locator('[data-pick="' + kind + '"]').click()
      now += kind
      await same('jump', now.padEnd(8, '0'))
    }
    log('Both players see the shared build')
    await guest.locator('.rw-actions .rw-primary').click()
    await Promise.all(both.map(p => p.waitForSelector('.rw-live', { timeout: 4500 })))
    const read = async p => p.evaluate(() => game.sim.engineering.at('jump').run.t)
    await wait(650)
    log('Live test clock', await Promise.all(both.map(read)))
    await page.locator('.rw > .rw-tool').click()
    await page.keyboard.press('m')
    await page.locator('[data-job="lift"]').click()
    await page.locator('.rw-pitch .rw-primary').click()
    await page.locator('[data-pick="2"]').click()
    await same('lift', '20000')
    await guest.waitForSelector('.rw-result', { timeout: 18000 })
    for (const p of both)
      await p.waitForFunction(() => game.sim.engineering.at('jump').stars === 3, null, { timeout: 2800 })
    await same('jump', solutions.jump)
    const denied = await guest.evaluate(
      () => new Promise(r => game.together.do({ do: 'workshop', job: 'lift', action: 'clear', version: 1 }, r)),
    )
    assert.ok(denied)
    await same('lift', '20000')
    await guest.locator('.rw-watch').click()
    await guest.waitForSelector('.rw-film')
    await guest.keyboard.press('Space')
    await page.evaluate(() => game.workshop.visit('jump'))
    await page.locator('.rw-pitch .rw-primary').click()
    await page.locator('[data-socket="0"]').click()
    await page.locator('[data-pick="1"]').click()
    await same('jump', '12222000')
    await guest.waitForSelector('.rw-actions')
    assert.equal(await guest.locator('.rw-film').count(), 0)
    await same('lift', '20000')
    // Both tabs share storage in this browser. Record just the guest's writes so a
    // successful host unlock cannot hide a paused guest missing the last prize.
    await guest.evaluate(() => {
      const save = Storage.prototype.setItem
      window.credit = []
      Storage.prototype.setItem = function (k, v) {
        const result = save.call(this, k, v)
        if (k.startsWith('snapyard-found-works/') && v === 'yes') window.credit.push(k)
        return result
      }
      game.pause()
    })
    await page.evaluate(() => {
      const lab = game.sim.engineering
      for (const bench of lab.benches.values()) {
        bench.stars = 3
        bench.version++
      }
      lab.revision++
    })
    await guest.waitForFunction(() => game.sim.engineering.score === 27, null, { timeout: 5500 })
    assert.deepEqual(await guest.evaluate(() => [game.playing, ...window.credit]), [
      false,
      'snapyard-found-works/master',
      'snapyard-found-works/clock',
    ])
    await guest.close()
    log('Shared stars, separate parts. Changing the truck closed the guest’s replay safely.')
  },
  async worksStart({ page, log }) {
    await page.setViewportSize({ width: 1360, height: 809 })
    await travel(page, 'rivet-works')
    await page.evaluate(() => {
      game.stage.setQuality('high')
      game.start()
    })
    await wait(750)
    await picture(page, 'rivet-welcome')
    await page.getByRole('button', { name: 'Meet Dash' }).click()
    await wait(630)
    await picture(page, 'rivet-dash')
    await page.locator('.rw-pitch .rw-primary').click()
    await wait(530)
    await picture(page, 'rivet-bench')
    for (const n of '22222') {
      await page.locator('[data-pick="' + n + '"]').click()
      await wait(115)
    }
    assert.equal(await page.evaluate(() => game.sim.engineering.at('jump').design.join('')), solutions.jump)
    await picture(page, 'rivet-loaded')
    await page.locator('.rw-actions .rw-primary').click()
    await wait(1520)
    await picture(page, 'rivet-go')
    await page.waitForSelector('.rw-result')
    await wait(640)
    assert.equal(await page.evaluate(() => game.sim.engineering.at('jump').stars), 3)
    log('First visit, five fittings and a three-star landing.')
    await picture(page, 'rivet-result')
    await page.locator('.rw-nav .rw-jobs').click()
    await wait(320)
    await picture(page, 'rivet-map')
    await page.locator('.rw-paper > .rw-tool').click()
    await wait(460)
    await picture(page, 'rivet-play')
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
