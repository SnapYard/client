import assert from 'node:assert/strict'
import { landing } from '../../src/core/engineering/channel.ts'
import { point, sites } from '../../src/core/engineering/sites.ts'
import { travel, wait, picture, frames } from './help.mjs'
import { TALL, WIDE, phone } from './phone-help.mjs'

export async function arrive(p) {
  await travel(p, 'rivet-works')
  await p.evaluate(() => {
    game.stage.setQuality('high')
    game.start()
    game.workshop.explore()
  })
  await wait(400)
}
export const solutions = {
  jump: '22222000',
  bridge: '123321',
  climb: '2131300',
  egg: '12222',
  derby: '2211412',
  lift: '21121',
  rescue: '222200',
  flood: '220020',
}

export async function fill(p, designs = solutions) {
  await p.evaluate(table => {
    const lab = game.sim.engineering
    for (const [job, d] of Object.entries(table)) {
      lab.ask(0, { do: 'workshop', job, action: 'join' })
      for (const [socket, n] of Array.from(d, Number).entries()) {
        const error = lab.ask(0, {
          do: 'workshop',
          job,
          action: 'fit',
          socket,
          choice: n,
          version: lab.at(job).version,
        })
        if (error) throw Error(job + ' ' + error)
      }
      lab.ask(0, { do: 'workshop', job, action: 'leave' })
    }
  }, designs)
}
// The rendered triangles of every assembly should stay inside the free space next to the tray.
function inFrame(j) {
  const rig = game.works.builds.get(j)
  const desk = game.workshop.desk
  const c = game.stage.camera
  const target = j === 'bridge' ? rig.stand : rig.load
  const point = game.eye.clone()
  const { x, y, w, h } = desk.framing
  let left = 1,
    top = 1,
    right = 0,
    bottom = 0,
    n = 0
  target.traverseVisible(mesh => {
    if (!mesh.isMesh) return
    const positions = mesh.geometry.attributes.position
    const world = mesh.matrixWorld.clone()
    for (let instance = 0; instance < (mesh.isInstancedMesh ? mesh.count : 1); instance++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(instance, world)
        world.premultiply(mesh.matrixWorld)
      }
      for (let k = 0; k < positions.count; k++) {
        point.fromBufferAttribute(positions, k).applyMatrix4(world).project(c)
        const u = (0.5 * (point.x + 1) * innerWidth - x) / w
        const v = (0.5 * (1 - point.y) * innerHeight - y) / h
        left = Math.min(left, u)
        top = Math.min(top, v)
        right = Math.max(right, u)
        bottom = Math.max(bottom, v)
        n++
      }
    }
  })
  return { n, left, top, right, bottom }
}
async function framesOf(page, log, viewport, id) {
  await arrive(page)
  await fill(page)
  await page.setViewportSize(viewport)
  for (const job of Object.keys(solutions)) {
    await page.evaluate(j => game.workshop.visit(j), job)
    await page.locator('.rw-pitch .rw-primary').click()
    await frames(page, 7)
    const box = await page.evaluate(inFrame, job)
    const { n, left, top, right, bottom } = box
    const coverage = Math.max(right - left, bottom - top)
    log(
      id + ' ' + job,
      [left, top, right, bottom, coverage].map(x => +x.toFixed(3)),
    )
    await picture(page, 'fitting-' + id + '-' + job)
    assert.ok(n > 0, 'missing model ' + job)
    assert.ok(left >= 0 && right <= 1 && top >= 0 && bottom <= 1, job + ' outside the working area')
    assert.ok(coverage > 0.44, job + ' hard to see')
  }
}

export const WORKS_VIEWS = {
  async worksClock({ page }) {
    await arrive(page)
    await page.setViewportSize({ width: 1200, height: 760 })
    await page.evaluate(() => {
      game.fly = game.eye.clone().set(0, 11, 16)
      game.yaw = 0
      game.pitch = 0.08
    })
    const read = async () => {
      await frames(page, 5)
      return page.evaluate(() => {
        const angle = name => game.stage.scene.getObjectByName(name).rotation.z
        return [angle('Hand0'), angle('Hand1'), angle('Wheel')]
      })
    }
    const cdp = await page.context().newCDPSession(page)
    await page.clock.setFixedTime(new Date('2026-06-02T18:30:00Z'))
    for (const [timezoneId, hour, minute] of [
      ['Asia/Kolkata', 0, 0],
      ['America/New_York', 14, 30],
      ['Asia/Kathmandu', 0, 15],
    ]) {
      await cdp.send('Emulation.setTimezoneOverride', { timezoneId })
      const [long, short, drive] = await read()
      assert.ok(Math.abs(long + (minute * Math.PI) / 30) < 1e-6)
      assert.ok(Math.abs(short + (((hour % 12) + minute / 60) * Math.PI) / 6) < 1e-6)
      const later = await read()
      assert.deepEqual(later.slice(0, 2), [long, short])
      assert.notEqual(later[2], drive, 'the gears keep moving with the wall clock held still')
    }
    await page.clock.setFixedTime(new Date('2026-06-02T04:25:30Z'))
    const [long, short] = await read()
    assert.ok(Math.abs(long + (10.5 * Math.PI) / 30) < 1e-6)
    assert.ok(Math.abs(short + (610.5 * Math.PI) / 360) < 1e-6)
    await picture(page, 'rivet-local-clock')
  },
  async worksSigns({ page, log }) {
    const turn = async (p, x, z, tx, tz) => {
      await p.evaluate(
        ([x, z, tx, tz]) => {
          const c = game.sim.character
          c.teleport(c.pos.clone().set(x, game.sim.terrain.heightAt(x, z) + 0.19, z))
          c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
        },
        [x, z, tx, tz],
      )
      await frames(p, 18)
    }
    await arrive(page)
    await page.setViewportSize({ width: 1400, height: 880 })
    for (const [name, x, z, tx, tz] of [
      ['square', -5, 8, -22, 8],
      ['stairs', -56, 63, -56, 72],
      ['ridge', -63, -30, -72, -36],
      ['shipyard', 55, -15, 67, -15],
      ['bay', 0, 38, 0, 42],
      ['parcel', -22, 8, -27, 3],
    ]) {
      await turn(page, x, z, tx, tz)
      await picture(page, 'rivet-signs-' + name)
    }
    const { p, finger, press, done } = await phone(page, log, 'rivet-works', TALL)
    await press('.go')
    await p.waitForSelector('.rw-pitch')
    await p.evaluate(() => game.workshop.explore())
    await frames(p, 6)
    await finger.down(1, 271, 341)
    await finger.to(1, 152, 341)
    await finger.up(1)
    await turn(p, 0, 6.81, -22, 8)
    await picture(p, 'rivet-signs-phone')
    await p.setViewportSize(WIDE)
    await turn(p, 0, 38, 0, 42)
    await picture(p, 'rivet-signs-wide')
    await done()
  },
  async worksCamera({ page, log }) {
    const { p, finger, shot, press, wrong, done } = await phone(page, log, 'rivet-works', TALL)
    await press('.go')
    await p.waitForSelector('.rw-pitch')
    await fill(p, { climb: solutions.climb })
    await p.evaluate(() => game.workshop.visit('climb'))
    await press('.rw-pitch .rw-primary')
    await p.waitForSelector('.rw-orbit')
    await frames(p, 6)
    await shot('climb-bench')
    const [x, y] = await finger.at('.rw-orbit')
    // A redraw can happen during a pinch, including an edit made by the host.
    await finger.down(1, x - 58, y)
    await finger.down(2, x + 58, y)
    await finger.to(2, x + 90, y + 26, 3)
    await p.evaluate(() => game.workshop.redraw())
    await frames(p, 2)
    await finger.up(1)
    await finger.up(2)
    const was = await p.evaluate(() => game.workshop.shot.turn)
    await finger.down(3, x, y)
    await finger.to(3, x + 100, y - 23, 5)
    await finger.up(3)
    const turn = await p.evaluate(() => game.workshop.shot.turn)
    assert.ok(Math.abs(turn - was) > 0.4, 'one finger still turns after a canceled pinch')
    await press('.rw-actions .rw-primary')
    await p.waitForSelector('.rw-live')
    await frames(p, 4)
    await shot('climb-start')
    const orbit = async n => {
      await finger.down(7, 150, 380)
      await finger.to(7, 275, 462, 6)
      await finger.up(7)
      await frames(p, 4)
      const view = () => p.evaluate(() => [game.workshop.shot.manual, game.workshop.shot.range])
      const [manual, r] = await view()
      assert.ok(manual, 'take over ' + n)
      await p.getByRole('button', { name: 'Zoom out' }).tap()
      assert.ok((await view())[1] > r)
      await shot('climb-' + n)
      await p.getByRole('button', { name: 'Reset camera (R)' }).tap()
      assert.equal((await view())[0], false)
    }
    await orbit('orbit')
    await p.evaluate(() => {
      const lab = game.sim.engineering
      for (let i = 0; i < 3500 && !lab.at('climb').run.done; i++) lab.step()
    })
    await p.waitForSelector('.rw-result')
    await press('.rw-watch')
    await p.waitForSelector('.rw-film')
    await orbit('replay')
    assert.deepEqual(wrong, [])
    await done()
  },
  async worksPortrait({ page, log }) {
    await framesOf(page, log, TALL, 'portrait')
  },
  async worksLandscape({ page, log }) {
    await framesOf(page, log, WIDE, 'wide')
  },
  async worksReplay({ page, log }) {
    await arrive(page)
    await fill(page, { jump: solutions.jump, bridge: '111111', rescue: solutions.rescue })
    for (const [j, dims] of [
      ['jump', { width: 1260, height: 790 }],
      ['bridge', TALL],
      ['rescue', WIDE],
    ]) {
      await page.setViewportSize(dims)
      await page.evaluate(j => game.workshop.visit(j), j)
      await page.locator('.rw-pitch .rw-primary').click()
      await page.locator('.rw-actions .rw-primary').click()
      await page.waitForSelector('.rw-live')
      const original = await page.evaluate(j => {
        const e = game.sim.engineering
        for (let i = 0; i < 4800 && !e.at(j).run.done; i++) e.step()
        return e.at(j)
      }, j)
      await page.waitForSelector('.rw-result')
      await frames(page, 6)
      await picture(page, 'result-' + j)
      if (j === 'bridge') {
        const failed = page.locator('.rw-peak-card [data-load="failure"]')
        assert.equal(await failed.count(), 1)
        assert.equal(await failed.locator('span').first().textContent(), String(original.run.stage))
      }
      await page.locator('.rw-watch').click()
      await page.waitForSelector('.rw-film')
      await page.locator('.rw-pace').click()
      assert.equal(await page.locator('.rw-pace').textContent(), '¼×')
      const seek = async time => {
        await page.locator('.rw-seek').evaluate((input, t) => {
          input.focus()
          input.value = String(t)
          input.dispatchEvent(new Event('input'))
        }, time)
        await frames(page, 4)
        return page.evaluate(() => game.works.review.t)
      }
      const moment =
        j === 'rescue'
          ? original.run.detail + 0.86
          : j === 'bridge'
            ? original.run.detail + 0.38
            : original.run.time - 0.78
      assert.ok(Math.abs((await seek(moment)) - moment) < 0.01)
      await picture(page, 'replay-' + j)
      if (j === 'rescue') {
        // Verify the actual character at the end of the replay, after the timer has stopped.
        await seek(original.run.t)
        const pip = await page.evaluate(() => {
          const actor = game.works.crew.hands[5].f.root
          return { visible: actor.visible, ...actor.position }
        })
        const pier = point(sites.rescue, landing.x, landing.y, landing.z + landing.depth / 2)
        assert.ok(pip.visible && Math.abs(pip.y - pier.y) < 0.1)
        assert.ok(Math.abs(pip.x - pier.x) < landing.width / 2 && Math.abs(pip.z - pier.z) < landing.depth / 2)
        assert.match(await page.locator('.rw-film').innerText(), /Pip ashore/i)
        await picture(page, 'replay-ashore')
      }
      if (j === 'bridge') assert.equal(await page.locator('.rw-film .rw-girder[data-load="failure"]').count(), 1)
      assert.ok((await seek(0.1)) < 0.16)
      if (j === 'bridge') assert.equal(await page.locator('.rw-film .rw-girder[data-load="empty"]').count(), 6)
      await page.keyboard.press('Space')
      await wait(480)
      assert.ok(await page.evaluate(() => game.works.review.t > 0.1))
      await page.keyboard.press('Escape')
      await page.waitForSelector('.rw-result')
      assert.deepEqual(await page.evaluate(j => game.sim.engineering.at(j), j), original)
      assert.ok(await page.evaluate(() => game.works.review === null))
      log(j, original.run.pass ? 'replayed pass' : 'replayed fail')
    }
  },
  async worksDesk({ page }) {
    await arrive(page)
    await page.keyboard.down('w')
    try {
      await page.waitForFunction(() => game.sim.character.pos.z < -7.7, null, { timeout: 14000 })
    } finally {
      await page.keyboard.up('w')
    }
    await page.waitForSelector('.rw-invite')
    await frames(page, 7)
    await picture(page, 'works-desk')
    assert.ok((await page.locator('.rw-invite').textContent()).includes('See all jobs'))
    await page.keyboard.press('e')
    await page.waitForSelector('.rw-paper')
    assert.equal(await page.locator('.rw-book [data-job]').count(), 9)
    await page.locator('.rw-paper > .rw-tool').click()
    await page.locator('.rw-invite').click()
    await page.waitForSelector('.rw-paper')
    await page.locator('[data-job="flood"]').click()
    await page.waitForSelector('.rw-pitch')
    assert.equal(await page.evaluate(() => game.workshop.job), 'flood')
  },
  async benchModels({ page }) {
    await arrive(page)
    await fill(page)
    await page.addStyleTag({ content: '#ui{display:none!important}' })
    await page.setViewportSize({ width: 1024, height: 644 })
    for (const [key, ...v] of [
      ['jump', -76, 14.58, 73.89, -70, 12.51, 70],
      ['bridge', -127, 16.4, 38, -126.7, 11.1, 28],
      ['climb', -70.7, 6.18, -44, -67.2, 4.93, -49],
      ['egg', -126.7, 30.72, -65, -130.2, 29.52, -70],
      ['derby', 87.55, 6.55, -54, 84, 4.88, -49],
      ['lift', 139, 8.37, -9, 143.5, 4.39, -14],
      ['rescue', 81, 4.22, 147, 77, 1.2, 142],
      ['flood', 6, 7.52, 109, 0, 4.56, 106.4],
    ]) {
      await page.evaluate(([x, y, z, tx, ty, tz]) => {
        game.fly = game.eye.clone().set(x, y, z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      }, v)
      await wait(520)
      await picture(page, 'piece-' + key)
    }
  },
  async worksCost({ page, log }) {
    await arrive(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.evaluate(() => game.stage.setQuality('low'))
    for (const [label, outside, ...coords] of [
      ['front', true, 11, 10, 23, 0, 8.47, -2],
      ['inside', false, -0.55, 5.3, -0.54, 0.38, 6.81, -14],
      ['turn', true, 0, 4.66, -6.5, 4.72, 4.55, -2.84],
      ['out', true, 0, 4.66, -6.5, 0, 3.8, 2.26],
      ['desk', false, 0, 4.66, -6.5, 0, 5.5, -12],
      ['bench', true, -65.4, 14.36, 71, -68, 13.55, 77.4],
      ['lighthouse', true, 76, 15, 178, 100, 10, 199],
    ]) {
      await page.evaluate(([x, y, z, tx, ty, tz]) => {
        game.fly = game.eye.clone().set(x, y, z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      }, coords)
      await frames(page, 16)
      const stats = await page.evaluate(() => ({
        outside: game.world.groundsVisible,
        ...game.stage.renderer.info.render,
      }))
      log(label, stats.triangles, stats.calls)
      assert.equal(stats.outside, outside, label)
      if (!outside) assert.ok(stats.triangles < 1200000, 'The landscape should be out of view in the hall.')
      await picture(page, 'works-check-' + label)
    }
  },
  async workshopViews({ page, log }) {
    await arrive(page)
    await page.setViewportSize({ width: 1440, height: 856 })
    await page.addStyleTag({ content: '#ui { display:none!important }' })
    const view = async (name, ...v) => {
      await page.evaluate(([x, y, z, tx, ty, tz]) => {
        game.fly = game.eye.clone().set(x, y, z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      }, v)
      await wait(650)
      await picture(page, 'works-' + name)
      log(name, await page.evaluate(() => game.stage.renderer.info.render))
    }
    await view('front', 11, 10, 23, 0, 8.47, -2)
    await view('hall', -0.55, 5.3, -0.54, 0.38, 6.81, -14)
    await view('plaza', -12, 5.3, 19, -4, 6.66, 0)
    await view('summit', -63, 31, -103, -74, 25, -123)
    await view('bleachers', 80, 8, -82, 96, 6.22, -87)
    await view('cable', -32, 24, -72, -56, 22, -94)
    await view('aerial', 49, 119, 157, 0, 2, 0)
    await view('canyon', -97, 27, 54, -128, 13, 70)
    await view('ridge', -103, 27, -37, -93, 16, -72)
    await view('derby', 80, 10, -35, 84, 5, -80)
    await view('tower', -116, 24, -45, -130, 21, -70)
    await view('port', 80, 11, 123, 86, 5, 163)
    await view('beacon', 76, 15, 178, 100, 10, 199)
    await view('lock', -4, 22, 127, 0, 6, 105)
    await view('yard', 128, 16, 8, 143, 10, -21)
    await view('staging', -65.4, 14.36, 71, -68, 13.55, 77.4)
    await view('far', 48, 40, 134, 0, 9, 0)
    for (const quality of ['medium', 'low']) {
      await page.evaluate(q => game.stage.setQuality(q), quality)
      await view(quality + '-far', 48, 40, 134, 0, 9, 0)
      await view(quality + '-front', 11, 10, 23, 0, 8.47, -2)
      await view(quality + '-inside', -0.55, 5.3, -0.54, 0.38, 6.81, -14)
    }
  },
}
