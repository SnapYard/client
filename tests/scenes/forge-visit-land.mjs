// The Cinder Forge by its land door, on foot.
import { frames, wait } from './help.mjs'
import { face, go, halt, listen, press, teller, there, timeline } from './forge-visit-help.mjs'

export const SCENES = {
  /** By the land door: from Cinder Pier on foot, wherever the compass says. The crown and the plans were found on another day. */
  async forgeVisitLand({ page, shot, log }) {
    const tell = teller({ page, shot, log })
    await page.evaluate(() => {
      for (const what of [
        'volcano-island/finn/reward',
        'volcano-island/finn/taken',
        'volcano-island/crown',
        'volcano-island/plans',
      ])
        localStorage.setItem('snapyard-found-' + what, 'yes')
    })
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled)
    await page.click('.go')
    await frames(page, 8)
    await listen(page)
    await wait(1500)
    await press(page, 'KeyM')
    await press(page, 'KeyV')
    await press(page, 'KeyF', 900)
    await go(page, [[330, 280], there([-178, -58])], { near: 8 })
    await halt(page)
    await tell('land-pier')
    await press(page, 'KeyF', 900)
    await tell('land-ashore')
    // From here on the compass is all that they have to go by. They walk where it points and swim where they must.
    let lost = ''
    for (let n = 0; n < 90; n++) {
      const at = await follow(page)
      if (n === 1) await tell('land-first')
      if (n && n % 8 === 0) await tell(`land-way-${n / 8}`)
      if (at.inside) break
      if (at.why === 'stuck') {
        lost = JSON.stringify(at)
        break
      }
    }
    log(lost ? 'WRONG' : 'ok', 'by the compass into the hall', lost)
    await tell('land-hall')
    // As far as Odell's question. The rest is the same as for whoever came by sea.
    const met = await go(page, [there([22, -15]), there([14.5, -12]), there([12.9, -9.9])], { near: 0.6 })
    await face(page, [12.6, 2.4, -8.4])
    await wait(300)
    await tell('land-odell', JSON.stringify(met))
    log(met.left ? 'WRONG' : 'ok', 'from the door to Odell')
    await press(page, 'KeyF', 700)
    await tell('land-asked')
    await timeline(page, log)
  },
}
/** A few seconds of walking the way that the compass points. */
const follow = page =>
  page.evaluate(() => {
    const { input, sim } = game,
      c = sim.character,
      from = c.pos.clone(),
      set = Object.getPrototypeOf(game.voyage.compass).set
    if (window.ahead === undefined) {
      const now = performance.now.bind(performance)
      window.ahead = 0
      performance.now = () => now() + window.ahead
    }
    window.points = null
    game.voyage.compass.set = function (name, meters, angle) {
      window.points = { name, meters, angle }
      return set.call(this, name, meters, angle)
    }
    const render = game.stage.render
    game.stage.render = () => game.stage.camera.updateMatrixWorld()
    input.keys.add('KeyW')
    input.keys.add('ShiftLeft')
    const inside = () =>
      sim.terrain.rooms.some(r => Math.abs(c.pos.x - r.x) < r.half[0] - 1 && Math.abs(c.pos.z - r.z) < r.half[1] - 1)
    for (let n = 0; n < 240 && !inside(); n++) {
      if (window.points) game.yaw -= Math.atan2(Math.sin(window.points.angle), Math.cos(window.points.angle)) * 0.2
      window.points = null
      window.ahead += 1000 / 60
      game.frame(1 / 60)
    }
    input.keys.delete('KeyW')
    input.keys.delete('ShiftLeft')
    game.stage.render = render
    delete game.voyage.compass.set
    return {
      inside: inside(),
      why: c.pos.distanceTo(from) < 3 ? 'stuck' : '',
      at: [c.pos.x - 515.2, c.pos.y, c.pos.z - 336].map(v => +v.toFixed(1)),
    }
  })
