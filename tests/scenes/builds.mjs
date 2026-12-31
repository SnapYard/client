// Saved builds, and the ready-made vehicles on each island.
import { travel, wait } from './help.mjs'

export const SCENES = {
  async builds({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      toast = () => page.evaluate(() => document.querySelector('.toast').textContent),
      count = () => page.evaluate(() => game.sim.build.parts.size)
    const kits = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem('snapyard-builds') ?? '[]').map(k => k.name)),
      text = q => page.evaluate(q => document.querySelector(q)?.textContent, q)
    const at = part =>
      page.evaluate(id => {
        const b = game.sim.build,
          l = [...b.parts.values()].filter(p => p.def.id === id).at(-1).links[0],
          p = b.worldPose(l).pos,
          c = game.sim.character
        game.fly = null
        c.teleport(p.clone().set(p.x + 4.2, c.pos.y + 0.05, p.z + 1))
        const e = p.clone().sub(c.pos)
        e.y -= 1.5
        game.yaw = Math.atan2(-e.x, -e.z)
        game.pitch = Math.atan2(e.y, Math.hypot(e.x, e.z))
        game.view.looked = 1e9
      }, part)
    await page.click('.go')
    await wait(300)
    await page.keyboard.press('Tab')
    await page.click('.tabs button:text-is("My builds")')
    await wait(300)
    say(/No saved builds yet/.test(await text('.parts')), 'an empty shelf says how to fill it')
    await shot('empty')
    await page.keyboard.press('Escape')
    await at('propeller')
    await wait(500)
    say(/PSave this build/.test(await text('.prompts')), 'offers P', await text('.prompts'))
    await page.keyboard.press('p')
    await wait(700)
    say((await page.evaluate(() => document.activeElement.value)) === 'Flyer', 'suggests a name')
    await shot('save')
    await page.keyboard.type('Dune Kestrel')
    await wait(100)
    await page.keyboard.press('Enter')
    await wait(300)
    say((await kits()).join() === 'Dune Kestrel', 'saved', [await kits(), await toast()])
    const n = await count()
    await page.keyboard.press('p')
    await wait(300)
    say(
      await page.evaluate(
        () =>
          document.activeElement.value === 'Dune Kestrel' &&
          /Replace/.test(document.querySelector('.saver .take').textContent),
      ),
      'offers to replace it next time',
    )
    await page.keyboard.press('Escape')
    await wait(150)
    await at('windscreen-2x4')
    await wait(400)
    const second = await page.evaluate(() => {
      const b = game.sim.build,
        car = [...b.parts.values()].find(p => p.def.id === 'engine-small'),
        k = b.pack(car.links[0])
      return !!k
    })
    say(second, 'the car can be packed too')
    // Out on clear ground, from the search box.
    await page.evaluate(() => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(-6, game.sim.terrain.heightAt(-6, 12) + 0.05, 12))
      game.yaw = 0.25
      game.pitch = -0.25
      game.view.looked = 1e9
    })
    await wait(300)
    await page.keyboard.press('Tab')
    await page.fill('.find input', 'kestrl')
    await wait(500)
    say(/Dune Kestrel/.test((await text('.part.on')) ?? ''), 'search finds it, typo and all', await text('.part.on'))
    await page.keyboard.press('Enter')
    await wait(600)
    await shot('ghost')
    say(
      await page.evaluate(() => game.kits.whole.group.visible && !game.kits.spot.why),
      'shows the whole ghost',
      await page.evaluate(() => [game.kits.spot?.why, game.kits.whole.group.children.length]),
    )
    const cost = await page.evaluate(() => {
      const s = game.kits.spot,
        t = performance.now()
      for (let i = 0; i < 20; i++) game.sim.build.blocked(game.kits.plan, s.at)
      return +((performance.now() - t) / 20).toFixed(2)
    })
    say(cost < 4, 'milliseconds to try a spot', cost)
    const turns = () => page.evaluate(() => game.kits.kitTurns),
      t0 = await turns()
    await page.keyboard.press('e')
    await wait(300)
    say((await turns()) !== t0, 'E turns it')
    await shot('turned')
    await page.keyboard.press('q')
    const x0 = await page.evaluate(() => game.kits.spot.x + game.kits.spot.z)
    await page.keyboard.press('ArrowRight')
    await wait(150)
    say(
      Math.abs(Math.abs((await page.evaluate(() => game.kits.spot.x + game.kits.spot.z)) - x0) - 0.35) < 0.01,
      'an arrow nudges it one stud',
    )
    await page.evaluate(() => {
      game.yaw += 0.4
    })
    await wait(150)
    await page.evaluate(() => {
      game.yaw -= 0.4
    })
    await wait(300)
    await page.mouse.click(720, 300)
    await wait(500)
    say((await count()) === n + (await page.evaluate(() => game.kits.plan.parts.length)), 'a click puts it all down', [
      n,
      await count(),
      await toast(),
    ])
    await shot('placed')
    const after = await count()
    await page.keyboard.press('z')
    await wait(200)
    say((await count()) === n, 'one Z takes it away')
    await page.keyboard.press('y')
    await wait(200)
    say((await count()) === after, 'Y brings it back')
    await at('propeller')
    await wait(400)
    await page.keyboard.press('f')
    await wait(1200)
    say(/off the jack/.test(await toast()) && (await count()) === after - 1, 'and it drops off its jack', [
      await toast(),
      await count(),
    ])
    // A number key holds it, and red shows where it will not go.
    await page.keyboard.press('1')
    await wait(200)
    say(await page.evaluate(() => game.toolbox.kit?.name === 'Dune Kestrel'), '1 picks it up again')
    await page.evaluate(() => {
      const b = game.sim.build,
        p = b.worldPose([...b.parts.values()].filter(p => p.def.id === 'propeller').at(-1).links[0]).pos
      game.fly = p.clone().set(p.x, p.y + 7, p.z)
      game.pitch = -1.45
      game.view.looked = 1e9
    })
    await wait(400)
    say(
      await page.evaluate(() => !!game.kits.spot.why),
      'not on top of the first',
      await page.evaluate(() => [
        game.kits.spot.why,
        game.kits.spot.at.toArray().map(v => +v.toFixed(1)),
        game.sim.character.pos.toArray().map(v => +v.toFixed(1)),
      ]),
    )
    await shot('blocked')
    const n1 = await count()
    await page.mouse.click(720, 300)
    await wait(150)
    say((await count()) === n1, 'and a click there does nothing')
    await page.evaluate(() => {
      game.fly = null
      game.pitch = -0.2
    })
    await page.keyboard.press('Escape')
    await page.keyboard.press('Tab')
    await page.click('.tabs button:text-is("My builds")')
    await wait(700)
    await shot('shelf')
    await page.click('.part.mine .tool[title=Rename]')
    await wait(150)
    await shot('rename')
    await page.keyboard.type('Red Baron')
    await page.keyboard.press('Enter')
    await wait(200)
    say((await kits()).join() === 'Red Baron' && /Red Baron/.test(await text('.part.mine')), 'renamed', await kits())
    await page.click('.part.mine .tool[title=Delete]')
    await wait(150)
    await shot('delete')
    await page.click('.ask button:text-is("Keep it")')
    say((await kits()).length === 1, 'kept')
    await page.evaluate(() => game.save())
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    say((await page.evaluate(() => game.sim.build.parts.size)) === after - 1, 'island comes back')
    await page.click('.go')
    await wait(300)
    await page.keyboard.press('1')
    await wait(200)
    say(await page.evaluate(() => game.toolbox.kit?.name === 'Red Baron'), 'still in slot 1 after a reload')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Tab')
    await page.click('.tabs button:text-is("My builds")')
    await wait(300)
    await page.click('.part.mine .tool[title=Delete]')
    await page.click('.ask button:text-is("Delete it")')
    await wait(300)
    say(
      !(await kits()).length && /No saved builds yet/.test(await text('.parts')) && (await count()) === after - 1,
      'deleted, and what was built stays',
      [await kits(), await toast()],
    )
    await page.keyboard.press('Escape')
    await page.keyboard.press('1')
    await wait(200)
    say(await page.evaluate(() => game.toolbox.held?.id === 'brick-2x4'), 'slot 1 is a brick again')
  },
  async carry({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await page.evaluate(() => {
      const b = game.sim.build,
        k = b.pack([...b.parts.values()].find(p => p.def.id === 'propeller').links[0])
      localStorage.setItem('snapyard-builds', JSON.stringify([{ ...k, id: 'kit-a', name: 'Island plane', at: 1 }]))
    })
    await travel(page, 'desert')
    await page.click('.go')
    await wait(300)
    await page.keyboard.press('Tab')
    await page.fill('.find input', 'island plane')
    await wait(300)
    await page.keyboard.press('Enter')
    // Out on the dunes, past the platform.
    await page.evaluate(() => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(40, game.sim.terrain.heightAt(40, 95) + 0.05, 95))
      game.yaw = 2.6
      game.pitch = -0.3
      game.view.looked = 1e9
    })
    await wait(900)
    await shot('dune')
    const why = await page.evaluate(() => game.kits.spot?.why),
      n = await page.evaluate(() => game.sim.build.parts.size)
    await page.mouse.click(720, 300)
    await wait(400)
    say(
      why === '' && (await page.evaluate(n => game.sim.build.parts.size === n + game.kits.plan.parts.length, n)),
      'a build saved on Green Isle goes down on Amber Reach',
      why,
    )
    await shot('down')
  },
  async starters({ page, shot, log }) {
    // The car and the flyer that wait on each island.
    const fly = async (name, x, y, z, tx, ty, tz) => {
      await page.evaluate(
        ([x, y, z, tx, ty, tz]) => {
          game.fly = game.eye.clone().set(x, y, z)
          const dx = tx - x,
            dz = tz - z
          game.yaw = Math.atan2(-dx, -dz)
          game.pitch = Math.atan2(ty - y, Math.hypot(dx, dz))
        },
        [x, y, z, tx, ty, tz],
      )
      await wait(450)
      await shot(name)
    }
    for (const world of ['island', 'desert']) {
      if (world === 'desert') {
        await page.keyboard.press('Escape')
        await page.click('.main-menu')
        await page.click('.place:has-text("Amber Reach")')
        await Promise.all([page.waitForNavigation(), page.click('.go')])
        await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
      } else await page.click('.go')
      await wait(500)
      await shot(`${world}-start`)
      if (await page.evaluate(() => game.building)) await page.keyboard.press('b')
      await fly(`${world}-flyer`, 13.9, 6.6, -6.6, 9.8, 4.7, -1)
      await fly(`${world}-back`, 5.9, 7, 3.6, 9.8, 4.6, -1)
      await fly(`${world}-car`, -3.6, 5.6, -2, 0, 4.4, 2)
      // Take off, and read the hints.
      await page.evaluate(() => {
        game.fly = null
        const s = [...game.sim.build.parts.values()].filter(p => p.def.seat).at(-1)
        game.sim.build.release(s.links[0])
        game.driver.enter(s)
      })
      await wait(600)
      const hints = () => page.evaluate(() => document.querySelector('.prompts').innerText.replace(/\s+/g, ' '))
      log(world, await hints())
      await page.keyboard.press('2')
      await wait(2500)
      log(world, await hints())
      await page.keyboard.down('5')
      await page.keyboard.down('1')
      await wait(700)
      await shot(`${world}-air`)
      await page.keyboard.up('5')
      await page.keyboard.up('1')
      await page.keyboard.press('j')
      await wait(200)
      await page.keyboard.press('s')
      await wait(150)
      await shot(`${world}-keys`)
      await page.keyboard.press('1')
      await wait(150)
      log(
        (await page.evaluate(() => String(game.driver.machine.seat.keys.s))) === '1' ? 'ok' : 'WRONG',
        'S put on channel 1',
        await page.evaluate(() => document.querySelector('.flykeys').innerText.replace(/\s+/g, ' ')),
      )
      await page.keyboard.press('j')
      await page.evaluate(() => game.driver.leave())
      await wait(200)
    }
  },
}
