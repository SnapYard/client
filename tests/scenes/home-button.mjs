// The Home button at the top right: one press only asks, the second goes back to the start, and it covers nothing on any screen.
import { frames, open, picture, travel, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

const SIZES = [
    [568, 320],
    [667, 375],
    [740, 360],
    [844, 390],
    [874, 402],
    [932, 430],
    [320, 568],
    [360, 640],
    [390, 844],
    [768, 1024],
    [1024, 768],
  ],
  DESKS = [
    [1440, 810],
    [1024, 768],
    [800, 600],
    [680, 410],
  ]
const leave = page =>
  page.evaluate(() => {
    const { sim } = game
    sim.terrain.ensure(-60, 40, 30)
    sim.character.teleport(sim.character.pos.clone().set(-60, sim.terrain.heightAt(-60, 40) + 0.05, 40))
  })
const at = page =>
  page.evaluate(() => {
    const { x, z } = game.sim.character.pos
    return { start: Math.hypot(x + 5, z + 3.8), left: Math.hypot(x + 60, z - 40) }
  })
/** The button as it is seen, and what else on the page it touches. */
const seen = page =>
  page.evaluate(() => {
    const shows = e =>
        e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width,
      button = document.querySelector('.go-home')
    if (!shows(button)) return null
    const a = button.getBoundingClientRect(),
      r = document.createRange()
    r.selectNodeContents(button)
    const inside = r.getBoundingClientRect()
    return {
      word: !!shows(button.querySelector('.word')),
      armed: button.classList.contains('armed'),
      toast: shows(document.querySelector('.toast')) ? document.querySelector('.toast').textContent : '',
      wide: a.width,
      bad: [
        ...(a.left < 0 || a.top < 0 || a.right > innerWidth ? ['the edge'] : []),
        ...(inside.left < a.left || inside.right > a.right ? ['its own words'] : []),
        ...[
          ...document.querySelectorAll(
            '.tools > *, .steps, .sailing, .dash, .toast, .bar, .prompts, .pads .pad, .tip, .stick',
          ),
        ]
          .filter(e => e !== button && shows(e))
          .filter(e => {
            const b = e.getBoundingClientRect()
            return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
          })
          .map(e => `${e.className} ${e.textContent}`),
      ],
    }
  })
/** The compass and the button for the next song, which only some have, in all four ways. */
async function company(p, does) {
  for (const song of [false, true])
    for (const compass of [false, true]) {
      await p.evaluate(
        ([song, compass]) => {
          const tune = document.querySelector('.tools [title^="Next song"]'),
            { voyage } = game
          window.tune ??= [tune.hidden, tune.className]
          tune.hidden = !song
          tune.classList.toggle('vignette', song)
          delete voyage.update
          const own = voyage.update
          voyage.update = dt => {
            own.call(voyage, dt)
            if (compass) voyage.compass.set('Sunstone Temple', 1640, 0)
            else voyage.compass.root.hidden = true
            for (const t of document.querySelectorAll('.tip')) t.style.display = 'none'
          }
        },
        [song, compass],
      )
      await frames(p, 3)
      await does(`${song ? ', a next song' : ''}${compass ? ', the compass' : ''}`)
    }
  await p.evaluate(() => {
    const tune = document.querySelector('.tools [title^="Next song"]')
    ;[tune.hidden, tune.className] = window.tune
    delete game.voyage.update
  })
}

export async function homeButton({ page, log }) {
  const { p, press, say, done } = await phone(page, log, 'island', { width: 568, height: 320 })
  say(!(await seen(p)), 'the main menu has no such button')
  await press('.go')
  await wait(1500)
  for (const [what, prepare] of [
    ['on foot', () => {}],
    [
      'in a car',
      () => {
        const m = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length)
        game.sim.build.release(m.seat.links[0])
        game.driver.enter(m.seat)
      },
    ],
    [
      'in a flyer',
      () => {
        game.driver.leave()
        const m = game.sim.vehicles.machines.find(m => m.seat && m.balloons.length)
        game.sim.build.release(m.seat.links[0])
        game.driver.enter(m.seat)
      },
    ],
  ]) {
    await p.evaluate(prepare)
    await wait(800)
    for (const [width, height] of SIZES) {
      await p.setViewportSize({ width, height })
      await frames(p, 4)
      await picture(p, `home-${what.replaceAll(' ', '-')}-${width}`)
      await company(p, async more => {
        const s = await seen(p),
          // There is no room for it beside the height on the narrowest, and nobody goes from the air.
          none = what === 'in a flyer' && width < 355
        say(none ? !s : s && !s.bad.length, `${what}, ${width} by ${height}${more}: it is there and covers nothing`, s)
        if (what === 'on foot') say(s?.word, 'and it has its word')
      })
    }
  }
  await p.evaluate(() => game.driver.leave())

  // One tap, and then two.
  for (const [width, height] of [
    [568, 320],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await leave(p)
    await wait(800)
    await press('.go-home')
    await wait(300)
    const s = await seen(p)
    say(s.armed && s.toast === 'Tap Home again to go back to the start' && !s.bad.length, 'one tap asks', s)
    await picture(p, `home-asks-${width}`)
    await wait(4200)
    const late = await seen(p),
      still = await at(p)
    say(!late.armed && still.left < 0.5, 'and leaves us where we are, and lapses', [late, still])
    await press('.go-home')
    await wait(300)
    await press('.go-home')
    await wait(2200)
    const now = await at(p)
    say(now.start < 0.3 && !(await seen(p)).armed, `two taps go back to the start, ${width} by ${height}`, now)
  }
  await p.evaluate(() => {
    game.sim.character.gliding = true
    document.querySelector('.go-home').click()
    game.sim.character.gliding = false
  })
  say((await p.textContent('.toast')) === 'Land first', 'refused at the first tap, and it says why')
  await p.evaluate(() => game.showMap(true))
  await frames(p)
  say(!(await seen(p)), 'the map covers it as it does the others')
  await p.evaluate(() => (game.showMap(false), game.setBuilding(true)))
  await wait(400)
  say(!(await seen(p)), 'the workbench has none')
  await p.evaluate(() => (game.setBuilding(false), game.pause()))
  await wait(300)
  say(!(await seen(p)), 'nor has the menu')
  await done()
}
homeButton.long = 4

/** With a mouse, and in a world for a game. */
export async function homeButtonDesk({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
  await open(page, 'island')
  await page.click('.go')
  await wait(800)
  for (const [width, height] of DESKS) {
    await page.setViewportSize({ width, height })
    await frames(page, 4)
    await picture(page, `home-desk-${width}`)
    await company(page, async more => {
      const s = await seen(page)
      say(s && !s.bad.length, `with a mouse, ${width} by ${height}${more}: it covers nothing`, s)
    })
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await leave(page)
  await wait(800)
  await page.click('.go-home')
  await wait(300)
  const s = await seen(page)
  say(s.armed && s.toast === 'Click Home again to go back to the start' && !s.bad.length, 'one click asks', s)
  await picture(page, 'home-desk-asks')
  say((await at(page)).left < 0.5, 'and leaves us where we are')
  await page.click('.go-home')
  await wait(2200)
  const now = await at(page)
  say(now.start < 0.3, 'the second goes back to the start', now)
  await travel(page, 'training-ground')
  await page.click('.go')
  await wait(800)
  say(!(await seen(page)), 'a world for battles has none')
}
homeButtonDesk.long = 2

export const SCENES = { homeButton, homeButtonDesk }
for (const s of Object.values(SCENES)) s.startsItself = true
