// What each hero's skills look like, and whether shots go after whoever is picked.
import { isReady, travel, wait } from './help.mjs'

/** Into the arena as this hero, with everybody else out of the way and these foes standing about. */
async function alone(page, key, foes) {
  await travel(page, 'training-ground')
  await page.click('.go')
  await wait(500)
  await page.mouse.move(720, 400)
  await page.keyboard.press(key)
  await wait(300)
  await page.keyboard.press('Enter')
  await wait(300)
  await page.evaluate(foes => {
    const b = game.sim.battle,
      me = b.of(0)
    b.phase = 'wave'
    b.round = 1
    b.coming = ['goblin']
    b.spawnIn = 1e9
    b.foes.length = 0
    for (const h of b.heroes)
      if (h !== me) {
        h.until.stun = 1e9
        h.body.teleport(me.pos.clone().add({ x: 14 + h.id, y: 0.1, z: 6 }))
      }
    game.yaw = 0
    game.pitch = -0.1
    window.foes = foes.map(([id, x, z]) => {
      const f = b.spawn(id, me.pos.clone().add({ x, y: 0, z }))
      f.until.stun = 1e9
      f.health = f.max = 4000
      return f
    })
  }, foes)
  await wait(300)
}

export const SCENES = {
  // Arrows and bolts meet somebody who runs, and the view goes with them.
  async follow({ page, shot, log }) {
    const at = (f, a) => page.evaluate(f, a),
      check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    for (const [key, id] of [
      ['3', 'ranger'],
      ['4', 'wizard'],
    ]) {
      if (key === '4') {
        await page.reload()
        await isReady(page)
      }
      await alone(page, key, [['goblin', -3, -13]])
      await page.keyboard.press('Tab')
      await wait(200)
      check(await at(() => game.target.who === foes[0]), id, 'has a target')
      await at(() => {
        // Round the hero in a circle, faster than any goblin.
        const f = foes[0],
          { x, z } = game.fighting.me.pos
        window.struck = 0
        let a = Math.atan2(f.pos.x - x, f.pos.z - z),
          was = f.health
        const step = game.sim.step.bind(game.sim)
        game.sim.step = () => {
          a += 5 / 13 / 120
          const to = [x + Math.sin(a) * 13, z + Math.cos(a) * 13]
          f.vel.set((to[0] - f.pos.x) * 120, 0, (to[1] - f.pos.z) * 120)
          step()
          f.pos.x = to[0]
          f.pos.z = to[1]
          if (f.health < was) window.struck++
          was = f.health
        }
      })
      const from = await at(() => game.yaw)
      if (id === 'wizard') await page.mouse.down()
      for (let i = 0; i < 4; i++) {
        if (id === 'ranger') await page.mouse.down()
        await wait(1000)
        if (i === 2) await shot(id)
        if (id === 'ranger') await page.mouse.up()
        await wait(150)
      }
      await page.mouse.up()
      await wait(700)
      const [hits, yaw, x] = await at(() => {
        const v = foes[0].pos.clone().project(game.stage.camera)
        return [window.struck, game.yaw, v.z < 1 ? v.x : 9]
      })
      check(hits >= (id === 'ranger' ? 4 : 8), id, 'hits them as they run', hits)
      check(Math.abs(yaw - from) > 0.5 && Math.abs(x) < 0.8, id, 'the view goes with them', yaw - from, x)
    }
  },
  async volley({ page, shot, log }) {
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    await alone(page, '3', [
      ['goblin', 0, -13],
      ['ogre', 2, -14],
      ['goblin', -2, -12],
      ['runt', 1, -11],
    ])
    await shot('advice')
    check(await page.locator('.advice').isVisible(), 'says what a skill does before it has been used')
    await page.keyboard.press('Tab')
    await wait(250)
    await page.keyboard.press('q')
    for (const [n, ms] of [
      ['bow', 230],
      ['up', 170],
      ['rain', 700],
      ['thick', 600],
      ['stands', 700],
    ]) {
      await wait(ms)
      await shot(n)
    }
    const hurt = await page.evaluate(() => foes.map(f => Math.round(f.max - f.health)))
    check(
      hurt.every(h => h > 40),
      'and hurts everybody under it',
      hurt.join(' '),
    )
    await page.evaluate(() => (game.pitch = -0.3))
    await page.keyboard.press('e')
    await wait(400)
    await shot('snare')
  },
  async rogue({ page, shot, log }) {
    const at = (f, a) => page.evaluate(f, a),
      check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      names = () => at(() => [...document.querySelectorAll('.skills .skill:not([hidden]) small')].map(e => e.innerText))
    await alone(page, '1', [
      ['brute', 0, -15],
      ['goblin', 3, -16],
    ])
    await page.keyboard.press('q')
    await wait(400)
    check((await names()).includes('Triple hit'), 'the button says what vanishing is for', (await names()).join())
    await shot('unseen')
    await page.keyboard.press('Tab')
    await wait(150)
    await page.keyboard.press('e')
    await wait(300)
    await shot('flying')
    await wait(900)
    const [far, harm] = await at(() => [
      game.fighting.me.pos.distanceTo(game.target.who.pos),
      4000 - game.target.who.health,
    ])
    check(far < 4 && harm > 60, 'the grapple flies at the target and stabs, three times as hard from hiding', far, harm)
    check(!(await names()).includes('Triple hit'), 'and then it is used up')
    await at(() => (game.fighting.me.charge = 1))
    await wait(100)
    await page.keyboard.press('r')
    await wait(900)
    await shot('smoke')
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
