import { wait } from './help.mjs'

export async function entrances({ page, shot, log }) {
  await page.click('.browse')
  await page.locator('.island-search input').fill('Training Ground')
  await page.click('.result[data-island="training-ground"]')
  await page.waitForFunction(() => document.querySelector('.scenes .ready img')?.complete)
  await wait(650)
  await shot('menu')
  await page.addInitScript(() => {
    // Detect even a single paint of the "down" banner before the player has chosen a hero.
    const first = () => {
      const down = document.querySelector('.battle .downed')
      if (down?.getClientRects().length) window.flashedDown = true
      else if (!window.game?.playing) requestAnimationFrame(first)
    }
    requestAnimationFrame(first)
  })
  await page.click('.go')
  await page.waitForFunction(
    () => window.game?.sim.terrain.island.id === 'training-ground' && !document.querySelector('.go').disabled,
  )
  const see = async n => {
    await wait(300)
    await shot(n)
  }
  const view = async (i = 0, range = 31, y = 4.1, tilt = 0.11) => {
    await page.evaluate(
      ([i, range, y, tilt]) => {
        const g = game.sim.battle.entrances.gates[i]
        game.above.on = false
        game.fly = g.world(0, y, range)
        game.yaw = g.angle
        game.pitch = tilt
      },
      [i, range, y, tilt],
    )
  }
  const check = (ok, m) => log(ok ? 'ok' : 'WRONG', m)
  const at = f => page.evaluate(f)
  await page.waitForFunction(() => game.playing)
  await see('lobby')
  check(await at(() => !window.flashedDown), 'no downed message on arrival')
  await page.keyboard.press('2')
  await page.keyboard.press('Enter')
  await see('start')
  await page.waitForFunction(() => game.sim.battle.entrances.gates[0].lit)
  await see('warning')
  await view()
  await see('opening')
  await page.waitForFunction(() => game.sim.battle.foes.length)
  check(await at(() => game.sim.battle.entrances.gates[0].open === 1), 'the gate clears before the first arrival')
  await see('rush')
  await at(() => {
    document.querySelector('#ui').style.visibility = 'hidden'
  })
  await view(0, 64, 1.98, 0.062)
  await see('party')
  await page.waitForFunction(() => game.sim.battle.entrances.gates[1].lit)
  await view(1)
  await see('swords')
  await view(2)
  await see('bolt')
  await view(3)
  await see('gem')
  await at(() => {
    const b = game.sim.battle
    // Reset the fight, including bots and outgoing attacks. Queue the giant before the next physics step.
    b.end()
    b.start()
    b.round = 4
    b.go('rest', 1.41)
    b.go('wave')
    b.coming = ['giant']
  })
  await view(0, 26, 3, 0.21)
  await page.waitForFunction(() => game.sim.battle.foes.some(f => f.foe.id === 'giant'))
  await see('giant')
  await page.waitForFunction(() => game.sim.battle.foes[0]?.pos.z > -41, null, { timeout: 12000 })
  check(await at(() => game.sim.battle.foes[0].pos.z > -41), 'a giant can walk out')
  await see('giant-out')
}

export const SCENES = { entrances }
