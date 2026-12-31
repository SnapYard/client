import { travel, closePages, frames, share, wait } from './help.mjs'

/** Same focal lengths on both islands to compare the vehicle families and their shadows. */
const views = [
  ['front', [5.05, 5.31, -3.4], [0, 3.93, 2], 31],
  ['back', [5, 5.05, 7], [0, 3.9, 2.18], 31],
  ['close', [2.35, 4.53, -1.52], [0.52, 3.94, 0.67], 35],
  ['motor', [0.61, 4.84, 5.98], [0, 4.21, 3.85], 32],
  ['lift', [2.54, 2.99, 3.12], [0, 3.21, 2.04], 30],
  ['cabin', [1.77, 5.63, 1.68], [0.02, 4.33, 2.44], 35],
  ['flyer', [17.65, 7.6, -10.15], [9.8, 5.42, -1], 39],
  ['flight', [14.15, 6.1, -6.33], [9.8, 4.47, -1.59], 36],
  ['wings', [10.3, 16.7, 4.39], [9.8, 4.58, -1.16], 44],
  ['runway', [6.17, 4.95, 10.99], [1.48, 3.43, 3.47], 58],
  ['yard', [16.5, 11.8, -16], [-1.5, 3.2, 5.5], 45],
  ['island', [39, 23, -52], [0, 3, 0], 45],
]

const tour =
  desert =>
  async ({ page, shot, log }) => {
    if (desert) {
      await travel(page, 'desert')
    }
    await page.setViewportSize({ width: 1440, height: 814 })
    await frames(page, 6)
    const offset = await page.evaluate(() => {
      const g = window.game
      g.stage.renderer.setAnimationLoop(null)
      document.getElementById('ui').style.display = 'none'
      g.stage.setQuality('high')
      return g.sim.terrain.heightAt(0, 0)
    })
    for (const [key, cam, at, fov] of views) {
      const stats = await page.evaluate(
        ({ cam, at, fov, dy }) => {
          const g = window.game,
            c = g.stage.camera
          c.fov = fov
          c.position.set(cam[0], cam[1] + dy, cam[2])
          c.lookAt(at[0], at[1] + dy, at[2])
          c.updateProjectionMatrix()
          g.stage.csm.updateFrustums()
          g.parts.update(0, c.position)
          g.world.update(0, 0, c)
          g.stage.render(1 / 60)
          g.stage.render(1 / 60)
          return g.stage.renderer.info.render
        },
        { cam, at, fov: desert && ['front', 'back'].includes(key) ? 42 : fov, dy: offset - 2.52 },
      )
      log(key, stats)
      await shot(key)
    }
  }
/** Reverse from the jack into a garage, fix a missing part and drive out with a fresh coat of paint. */
const service =
  together =>
  async ({ page: owner, shot, log }) => {
    let page = owner
    if (together) {
      await share(owner)
      await owner.fill('.together input', 'Ann')
      await owner.keyboard.press('Enter')
      await owner.click('text=Open my island')
      const link = await owner.inputValue('.invite input')
      page = await owner.context().newPage()
      await page.goto(link)
      await page.waitForFunction(() => window.game?.sim.others.size && !document.querySelector('.go').disabled, null, {
        timeout: 20_000,
      })
      await closePages(owner)
      await owner.click('.go')
      await owner.evaluate(() => {
        game.sim.character.teleport(
          game.sim.character.pos.clone().set(1.6, game.sim.terrain.heightAt(1.6, 5.2) + 0.05, 5.2),
        )
        game.yaw = 2.51
        game.pitch = -0.12
      })
    } else await shot('title')
    await page.click('.go')
    await wait(650)
    await shot('start')
    await page.evaluate(() => {
      const seat = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length).seat
      game.together.do({ do: 'release', at: [seat.id, 0] })
    })
    await wait(600)
    const id = await owner.evaluate(() => {
      const b = game.sim.build,
        lamp = [...b.parts.values()].find(p => p.def.id === 'rally-fog')
      b.break(lamp)
      b.clearDebris()
      return lamp.id
    })
    await page.waitForFunction(id => !game.sim.build.parts.has(id), id)
    await page.evaluate(() => {
      const seat = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length).seat
      game.driver.enter(seat)
      game.yaw = Math.PI
      game.pitch = -0.22
      game.view.looked = 1e9
    })
    await wait(1000)
    const status = () =>
      page.evaluate(() => {
        const s = game.sim
        return {
          at: s.character.pos.toArray(),
          doors: [...s.build.parts.values()].filter(p => p.def.shutter).map(d => s.garage.opening(d)),
          keys: document.querySelector('.prompts').innerText,
        }
      })
    const reverseTo = async z => page.waitForFunction(at => game.sim.character.pos.z > at, z, { timeout: 6700 })
    await page.keyboard.down('a')
    await page.keyboard.down('s')
    await reverseTo(5.3)
    await page.keyboard.up('a')
    await shot('approach')
    await reverseTo(7.35)
    await page.keyboard.down('d')
    await reverseTo(9.75)
    await page.keyboard.up('s')
    await page.keyboard.up('d')
    await page.keyboard.down('Space')
    await wait(1200)
    await page.keyboard.up('Space')
    log('parked', await status())
    await shot('inside')
    await page.keyboard.press('g')
    await wait(1400)
    log('on lift', await status())
    await shot('lift')
    const healed = await page.evaluate(
      id => game.sim.build.parts.has(id) && game.sim.build.jacksOf(game.driver.machine.seat.links[0]).length === 1,
      id,
    )
    log(healed ? 'ok' : 'WRONG', 'restored on the service jack')
    await page.keyboard.press('c')
    await wait(390)
    await page.keyboard.press('c')
    await wait(500)
    log(
      (await page.evaluate(() => [...game.driver.machine.parts].filter(p => p.def.bodywork).every(p => p.color === 2)))
        ? 'ok'
        : 'WRONG',
      'repaint to yellow',
    )
    if (together) {
      const seen = await owner.evaluate(id => {
        const b = game.sim.build,
          lamp = b.parts.get(id)
        return (
          lamp &&
          b.jacksOf(lamp.links[0]).length === 1 &&
          [...b.mechanism(lamp.links[0])].filter(l => l.part.def.bodywork).every(l => l.part.color === 2)
        )
      }, id)
      log(seen ? 'ok' : 'WRONG', 'owner sees the repaired and painted car on its lift')
    }
    await shot('paint')
    await page.keyboard.press('g')
    await wait(1250)
    await shot('lower')
    await page.keyboard.down('w')
    await page.waitForFunction(() => game.sim.character.pos.z < 4, null, { timeout: 6500 })
    await page.keyboard.up('w')
    log('exit', await status())
    log((await page.evaluate(() => game.sim.character.pos.z < 5)) ? 'ok' : 'WRONG', 'drove out')
    await shot('exit')
    if (together) {
      await page.keyboard.down('Space')
      await wait(3100)
      await page.keyboard.up('Space')
      for (const p of [owner, page]) {
        const shut = await p.evaluate(() =>
          [...game.sim.build.parts.values()].filter(p => p.def.shutter).every(d => !game.sim.garage.opening(d)),
        )
        log(shut ? 'ok' : 'WRONG', 'shutter closed after driving away')
      }
      await shot('closed')
      await page.close()
    }
  }
/** Walk from spawn to the shutter, order a buggy, change it, then save and resume on the lift. */
async function garage({ page, shot, log }, desert = false) {
  if (desert) {
    await travel(page, 'desert')
  }
  await page.click('.go')
  await wait(350)
  const state = () =>
    page.evaluate(() => ({
      at: game.sim.character.pos.toArray(),
      bay: game.driver.walkIn()?.bench.id,
      keys: document.querySelector('.prompts').innerText,
      seated: !!game.driver.machine,
      name: game.driver.machine?.parts.size,
      door: [...game.sim.build.parts.values()].filter(p => p.def.shutter).map(p => game.sim.garage.opening(p)),
    }))
  await shot('start')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.sim.character.pos.z > 5.7, null, { timeout: 4800 })
  await page.keyboard.up('w')
  await wait(480)
  await shot('facade')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.sim.character.pos.z > 8.24, null, { timeout: 3800 })
  await page.keyboard.up('w')
  await wait(1200)
  await shot('entrance')
  log('entrance', await state())
  await page.keyboard.press(desert ? 'f' : 'h')
  await wait(850)
  await shot('buggy')
  log('built', await state())
  await page.keyboard.press('f')
  await wait(800)
  const driving = await state()
  log(driving.keys.includes(desert ? 'Red' : 'Teal') ? 'ok' : 'WRONG', 'main body color on lift', driving)
  await shot('lift')
  await page.keyboard.press('c')
  await wait(700)
  log((await state()).keys.includes(desert ? 'Orange' : 'Sky') ? 'ok' : 'WRONG', 'next swatch')
  await shot('repaint')
  const drive = await page.evaluate(() => {
    game.save()
    return game.driver.machine?.seat?.id
  })
  if (!drive) {
    log('WRONG', 'Could not get into the new buggy')
    return
  }
  await page.reload()
  await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
  await page.click('.go')
  await wait(800)
  log(
    (await page.evaluate(
      id =>
        game.driver.machine?.seat?.id === id && game.sim.build.jacksOf(game.driver.machine.seat.links[0]).length === 1,
      drive,
    ))
      ? 'ok'
      : 'WRONG',
    'resumed on lift',
  )
  await shot('saved')
  await page.keyboard.press('f')
  await wait(850)
  log('editing', await state())
  await shot('edit')
  // Take off just one light, then put the edited version on the shelf.
  const saved = await page.evaluate(() => {
    const seat = game.driver.walkIn()?.seat
    if (!seat) return null
    const b = game.sim.build,
      pieces = [...b.mechanism(seat.links[0])]
    const lamp = pieces.find(l => l.part.def.id === 'rally-fog')
    if (!lamp) return null
    game.together.do({ do: 'remove', id: lamp.part.id })
    return pieces.find(l => l.part.def.bodywork).part.color
  })
  if (saved === null) throw new Error("Can't find the garage build to edit")
  await wait(350)
  await page.keyboard.press('p')
  await page.waitForFunction(() => document.activeElement.value === 'Car')
  await page.keyboard.type('Trail racer')
  await page.keyboard.press('Enter')
  await wait(350)
  const good = await page.evaluate(color => {
    const parts = JSON.parse(localStorage.getItem('snapyard-builds'))[0].parts
    return (
      parts.filter(p => p.def === 'rally-fog').length === 1 &&
      parts.find(p => p.def === 'rally-fender')['colour'] === color
    )
  }, saved)
  log(good ? 'ok' : 'WRONG', 'one light and the new body color saved')
  await page.keyboard.press('f')
  await wait(450)
  await page.keyboard.press('g')
  await wait(1100)
  await shot('lowered')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.sim.character.pos.z < 4, null, { timeout: 5500 })
  await page.keyboard.up('w')
  await shot('leaving')
  log('ok', 'drove the new car away')
  if (desert) return
  await page.keyboard.down('Space')
  await wait(650)
  await page.keyboard.up('Space')
  await page.keyboard.press('f')
  await wait(350)
  await page.evaluate(() => {
    const c = game.sim.character
    c.teleport(c.pos.clone().set(-3.5, game.sim.terrain.heightAt(-3.5, 9.3) + 0.06, 9.3))
    game.yaw = Math.PI
    game.pitch = -0.13
  })
  await wait(1050)
  await page.keyboard.press('p')
  await page.waitForSelector('.showroom .bring-build')
  await wait(300)
  await shot('collection')
  await page.click('.showroom .bring-build:has-text("Put on lift")')
  await wait(550)
  await shot('preview')
  const aligned = await page.evaluate(() => {
    const visit = game.sim.garage.at(game.sim.character.pos)
    if (!visit) return false
    const at = game.sim.garage.spot(visit).pos
    const s = game.kits.spot
    return !!s && !s.why && s.at.distanceTo(at) < 0.01 && s.turns === 0
  })
  if (!aligned) throw new Error('Saved vehicle did not line up with the bay')
  await page.mouse.click(710, 410)
  await wait(600)
  const recalled = await page.evaluate(() => {
    const seat = game.driver.walkIn()?.seat
    if (!seat) return false
    return [...game.sim.build.mechanism(seat.links[0])].filter(l => l.part.def.id === 'rally-fog').length === 1
  })
  log(recalled ? 'ok' : 'WRONG', 'edited car returned in the right orientation')
  await shot('recalled')
}
/** Take off with the same number keys as a player. Capture both the chase view and the lift hardware at work. */
const hover =
  desert =>
  async ({ page, shot, log }) => {
    if (desert) {
      await travel(page, 'desert')
    }
    await page.click('.go')
    await wait(300)
    await page.evaluate(() => {
      const s = game.sim,
        seat = s.vehicles.machines.find(m => m.seat && m.balloons.length).seat
      const p = s.build.worldPose(seat.links[0]).pos
      p.x -= 0.393
      p.z += 2.83
      p.y = s.terrain.heightAt(p.x, p.z) + 0.03
      s.character.teleport(p)
      game.yaw = 0
      game.pitch = 0.055
    })
    await wait(670)
    await shot('board')
    log(
      (await page.locator('.prompts').textContent()).includes('FDrop it off the jack') ? 'ok' : 'WRONG',
      'behind the aircraft',
    )
    await page.keyboard.press('f')
    await wait(930)
    log(
      (await page.locator('.prompts').textContent()).includes('FPilot') ? 'ok' : 'WRONG',
      'off the jack, ready to board',
    )
    await page.keyboard.press('f')
    await wait(700)
    await page.evaluate(() => {
      game.pitch = -0.21
    })
    await page.waitForFunction(
      () => game.driver.machine?.seat && !game.sim.build.jacksOf(game.driver.machine.seat.links[0]).length,
      null,
      { timeout: 3000 },
    )
    const start = await page.evaluate(() => game.sim.character.pos.y)
    const keys = () => page.locator('.prompts').textContent()
    log(
      (await keys()).includes('2Take off') && (await keys()).includes('4Soft landing (on)') ? 'ok' : 'WRONG',
      'pilot can tell the two lift channels apart',
      await keys(),
    )
    await shot('ready')
    await page.keyboard.press('2')
    await page.waitForFunction(low => game.sim.character.pos.y > low + 4, start, { timeout: 6500 })
    await page.keyboard.press('2')
    await page.waitForFunction(low => game.sim.character.pos.y < low + 0.22, start, { timeout: 15000 })
    log('ok', 'touched down on landing cores')
    await page.keyboard.press('2')
    await page.waitForFunction(low => game.sim.character.pos.y > low + 4, start, { timeout: 6500 })
    await page.keyboard.down('w')
    await wait(1200)
    await shot('cockpit')
    const dash = await page.locator('.dash').innerText()
    log(
      (await keys()).includes('2Land') && /Height/.test(dash) && !/gear|no engine/.test(dash) ? 'ok' : 'WRONG',
      'height, speed and soft descent',
      dash,
    )
    const flight = await page.evaluate(() => {
      const s = game.sim,
        m = game.driver.machine
      const active = m.balloons.filter(p => {
        const cell = s.vehicles.balloons.get(p.id)
        return p.def.gravity && !cell.ball && cell.fill === 1
      })
      return { active: active.length, aloft: m.aloft, at: s.character.pos.toArray() }
    })
    log(
      flight.active === 6 && flight.aloft && flight.at[2] < -2.5 ? 'ok' : 'WRONG',
      'six lit cores, clear wings, flying forward',
      flight,
    )
    await page.evaluate(() => {
      game.stage.renderer.setAnimationLoop(null)
      game.stage.setQuality('high')
      document.getElementById('ui').style.display = 'none'
    })
    for (const [name, side, up, fwd, fov] of [
      ['flyby', 5.4, 2.3, -7.7, 39],
      ['cells', 3.0, 1.1, -4.15, 34],
      ['overhead', -5.8, 5.6, 6.1, 43],
    ]) {
      await page.evaluate(
        ({ side, up, fwd, fov }) => {
          const c = game.stage.camera,
            seat = game.driver.machine.seat,
            at = game.sim.build.worldPose(seat.links[0]).pos
          c.fov = fov
          c.position.set(at.x + side, at.y + up, at.z + fwd)
          c.lookAt(at.x, at.y + 0.32, at.z - 0.22)
          c.updateProjectionMatrix()
          game.stage.csm.updateFrustums()
          game.parts.update(game.clock, c.position)
          game.world.update(0, 0, c)
          game.stage.render(1 / 60)
          game.stage.render(1 / 60)
        },
        { side, up, fwd, fov },
      )
      await shot(name)
    }
    await page.keyboard.up('w')
  }
export const SCENES = {
  hover: hover(false),
  hoverDesert: hover(true),
  garage,
  garageDesert: ctx => garage(ctx, true),
  rally: tour(false),
  outpost: tour(true),
  service: service(false),
  serviceTogether: service(true),
}

SCENES.hoverDesert.startsItself = true
SCENES.garageDesert.startsItself = true
SCENES.outpost.startsItself = true
