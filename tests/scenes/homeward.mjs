// Back to the start, in the real game: the row in Settings and the key, that we end up where a new player begins with everything built
// left alone, and what both ends look like, moment by moment.
import { begin, picture, wait } from './help.mjs'
import { phone, TALL } from './phone-help.mjs'

const ASK = 'Press Home again to go back to the start'
/** Seconds after leaving, and after coming down, at which a picture is taken. */
const UP = [0.05, 0.12, 0.2, 0.27, 0.34, 0.44],
  DOWN = [0.06, 0.16, 0.24, 0.32, 0.4, 0.5, 0.62]

/** Far from the start, on foot, looking at our own back. */
const leave = (page, x, z) =>
  page.evaluate(
    ([x, z]) => {
      const { sim } = game,
        p = sim.character.pos.clone()
      sim.terrain.ensure(x, z, 30)
      sim.character.teleport(p.set(x, sim.terrain.heightAt(x, z) + 0.05, z))
      game.yaw = sim.character.yaw = 0.6
      game.pitch = -0.16
      game.zoom = 0.75
    },
    [x, z],
  )
const where = page =>
  page.evaluate(() => {
    const { sim } = game,
      { x, y, z } = sim.character.pos
    return { x, y, z, parts: sim.build.parts.size, building: game.building, trips: sim.homeward.trips.size }
  })
/** The game stands still but for the frames asked for here, so that each picture is of the moment it is named for. */
const still = page =>
  page.evaluate(() => {
    const frame = Object.getPrototypeOf(game).frame.bind(game)
    game.frame = () => {}
    window.play = until => {
      for (let i = 0; i < 240 && !until(game.sim.homeward); i++) frame(1 / 60)
    }
  })
const goOn = page => page.evaluate(() => void delete game.frame)
async function moments(page, name) {
  for (const t of UP) {
    await page.evaluate(t => void window.play(h => [...h.trips.values()].some(x => h.now - x.left >= t)), t)
    await picture(page, `homeward-${name}-go-${t.toFixed(2).slice(2)}`)
  }
  for (const t of DOWN) {
    await page.evaluate(
      t => void window.play(h => [...h.trips.values()].some(x => x.came !== null && h.now - x.came >= t)),
      t,
    )
    await picture(page, `homeward-${name}-come-${t.toFixed(2).slice(2)}`)
  }
}

/**
 * On a page of 1280 by 720 all of Settings shows without scrolling, down to Start over. That goes for the fullest page there is: with
 * the four switches, whatever recordings are here, a copy that is kept, and Start over asking.
 */
async function fits(page, say) {
  const was = page.viewportSize(),
    room = () =>
      page.evaluate(() => {
        const pages = document.querySelector('.pages'),
          a = pages.getBoundingClientRect(),
          b = document.querySelector('.reset-world').getBoundingClientRect()
        return { top: b.top - a.top, bottom: a.bottom - b.bottom, over: pages.scrollHeight - pages.clientHeight }
      }),
    check = async what => {
      const r = await room()
      say(r.top >= 0 && r.bottom >= 0 && r.over <= 0, `${what}: Start over shows without scrolling`, r)
    }
  await page.setViewportSize({ width: 1280, height: 720 })
  await wait(200)
  await check('at 1280 by 720')
  await page.click('.reset-world > .quiet')
  await page.evaluate(() => {
    const box = document.querySelector('.options .pair:not(.things)')
    while (box.children.length < 4)
      box.append(Object.assign(box.children[0].cloneNode(true), { className: 'setting more' }))
    document.querySelector('.options .things ~ .setting').hidden = false
  })
  for (const [width, height] of [
    [1280, 720],
    [1280, 771],
    [1512, 860],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(200)
    await check(`the fullest page at ${width} by ${height}`)
  }
  await picture(page, 'settings-fullest')
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('.options .more')) e.remove()
    document.querySelector('.options .things ~ .setting').hidden = true
  })
  await page.click('.sure .quiet')
  await page.setViewportSize(was)
}
export async function homeward({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    home = async (what, x, z, was) => {
      const now = await where(page),
        far = Math.hypot(now.x - x, now.z - z)
      say(far < 0.2 && !now.trips, `${what}: we stand at the start`, now)
      say(
        now.parts === was.parts && !now.building,
        `${what}: all that is built stands, and we have stopped building`,
        now,
      )
    }
  await begin(page)
  await wait(500)
  await leave(page, -60, 40)
  await wait(1200)
  const was = await where(page)
  await page.keyboard.press('Escape')
  await page.click('.turn button:text-is("Settings")')
  await fits(page, say)
  await wait(300)
  await picture(page, 'homeward-row')
  await still(page)
  await page.click('.back-to-start .quiet')
  say(!(await page.isVisible('.menu-pages')), 'the menu closes and the game goes on')
  await moments(page, 'island')
  await goOn(page)
  await wait(1200)
  await home('the button', -5, -3.8, was)
  await page.evaluate(() => {
    game.sim.character.gliding = true
    game.homeward.go()
    game.sim.character.gliding = false
  })
  say((await page.textContent('.toast')) === 'Land first', 'refused in the air, and it says so')

  // The key, and the same on a phone, on the sand.
  await leave(page, -60, 40)
  await wait(600)
  const before = await where(page)
  await page.keyboard.press('Home')
  await wait(400)
  await picture(page, 'homeward-ask')
  await wait(1200)
  const asked = await where(page)
  say(
    Math.hypot(asked.x - before.x, asked.z - before.z) < 0.2 && !asked.trips,
    'one press of the key leaves us where we are',
    asked,
  )
  say((await page.textContent('.toast')) === ASK && (await page.isVisible('.toast')), 'and it asks')
  await page.keyboard.press('Home')
  say(!(await page.isVisible('.toast')), 'the second takes the question away')
  await wait(1800)
  await home('the key', -5, -3.8, was)
  const { p, press, done } = await phone(page, log, 'desert', TALL)
  await press('.go')
  await wait(500)
  await leave(p, 60, -50)
  await wait(1200)
  await p.evaluate(() => game.pause())
  // By its name: where there are accounts the menu has another page before it.
  await p.tap('.turn button:text-is("Settings")')
  await p.locator('.back-to-start').scrollIntoViewIfNeeded()
  await wait(300)
  await picture(p, 'homeward-phone-row')
  await still(p)
  await press('.back-to-start .quiet')
  await moments(p, 'phone')
  await goOn(p)
  await wait(1200)
  const at = await where(p)
  say(Math.hypot(at.x + 5, at.z + 3.8) < 0.2, 'on a phone in the desert: we stand at the start', at)
  await done()
}
homeward.long = 2

export const SCENES = { homeward }
