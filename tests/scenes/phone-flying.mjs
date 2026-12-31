// Flying what an island starts with by touch: Down in the air, and setting down to stay.
import { wait } from './help.mjs'
import { phone } from './phone-help.mjs'

/** Sits down in the flyer of an island, takes off, and holds Down in every way that a player does. */
const flies =
  island =>
  async ({ page, log }) => {
    const { p, finger, press, shot, say, done } = await phone(page, log, island)
    await p.tap('.go')
    await wait(400)
    await p.evaluate(() => {
      window.seat = game.sim.vehicles.machines.find(m => m.seat && m.thrusters.length).seat
      game.sim.build.release(seat.links[0])
      game.driver.enter(seat)
    })
    await wait(1200)
    const height = () => p.evaluate(() => seat.links[0].group.body.translation().y),
      low = await height(),
      above = async () => +((await height()) - low).toFixed(1),
      up = async h => {
        await press('.pad.main.up')
        await p.waitForFunction(y => seat.links[0].group.body.translation().y > y, low + h, { timeout: 15000 })
      },
      down = await finger.at('.pad.side.down')
    /** How far it sinks in three seconds, from once it no longer climbs. */
    const sinks = async () => {
      await wait(700)
      const from = await height()
      await wait(3000)
      return +(from - (await height())).toFixed(1)
    }
    await up(16)
    await p.keyboard.down('Space')
    const key = await sinks()
    await p.keyboard.up('Space')
    await up(16)
    await finger.down(1, ...down)
    const thumb = await sinks()
    await finger.up(1)
    say(key > 5 && Math.abs(thumb - key) < 1.5, 'Down sinks as fast as Space does', [thumb, key])
    await up(16)
    await finger.down(2, 90, 300)
    await finger.to(2, 90, 240)
    await finger.down(1, ...down)
    const both = await sinks()
    say(both > 5, 'and with the other thumb on the stick', both)
    await finger.up(1)
    await finger.up(2)
    // Down to the ground, wherever it has got to, and off the button as soon as it stands there.
    await finger.down(1, ...down)
    await p.waitForFunction(() => seat.links[0].group.body.linvel().y < -2, null, { timeout: 9000 })
    await p.waitForFunction(() => Math.abs(seat.links[0].group.body.linvel().y) < 0.3, null, { timeout: 20000 })
    await wait(300)
    const stood = await height()
    await finger.up(1)
    await wait(3000)
    const rose = +((await height()) - stood).toFixed(1)
    await shot(`landed-${island}`)
    say(rose < 0.3, 'let go on the ground, it stays there', rose)
    await press('.pad.main.up')
    await wait(3000)
    const again = +((await height()) - stood).toFixed(1)
    say(again > 3, 'until Up takes off again', again)
    // Tapped, with no finger on it.
    const tap = () => finger.tap(...down),
      lit = () => p.evaluate(() => document.querySelector('.pad.side.down').classList.contains('on')),
      rise = () => p.evaluate(() => +seat.links[0].group.body.linvel().y.toFixed(1))
    await up(16)
    const from = await above()
    await tap()
    const tapped = await sinks()
    await shot(`sinks-${island}`)
    say(tapped > 5 && (await lit()), 'a tap on Down has it sink by itself, and lights the button', tapped)
    await press('.pad.main.up')
    await wait(1500)
    say((await rise()) > 2 && !(await lit()), 'Up ends that', await rise())
    await tap()
    await wait(1500)
    const sinking = await rise()
    await tap()
    await wait(1500)
    say(sinking < -2 && (await rise()) > 2 && !(await lit()), 'and so does a second tap', [sinking, await rise()])
    await tap()
    await wait(600)
    await press('.chart')
    await wait(1000)
    const mapped = await p.evaluate(() => document.body.classList.contains('mapping'))
    say(mapped && (await rise()) < -2, 'the map does not', await rise())
    await finger.tap(20, 200)
    const heights = []
    for (let i = 0; i < 40 && (await lit()); i++) {
      heights.push(await above())
      await wait(1000)
    }
    const landed = await above()
    await wait(4000)
    say(
      !(await lit()) && Math.abs((await above()) - landed) < 3 && Math.abs(await rise()) < 0.5,
      'it lands, goes out by itself and stays there',
      { from, heights, landed, later: await above() },
    )
    await shot(`tapped-${island}`)
    await done()
  }

export const SCENES = { 'phone-plane': flies('island'), 'phone-skiff': flies('desert') }
for (const scene of Object.values(SCENES)) {
  scene.startsItself = true
  scene.long = 3
}
