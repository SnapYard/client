// A phone or a tablet: walking, building, driving and the garage.
import { wait } from './help.mjs'
import { WIDE, TALL, phone, where } from './phone-help.mjs'

export const SCENES = {
  // Walking, looking, building and driving.
  async phone({ page, log }) {
    const { p, finger, press, shot, say, both, done } = await phone(page, log, 'island')
    await shot('menu')
    await p.tap('.go')
    await wait(500)
    say(await p.evaluate(() => game.playing), 'a tap starts it, on a phone that cannot catch a mouse')
    await both('walk', 'on foot')
    // Both thumbs at once.
    const from = await where(p),
      yaw = await p.evaluate(() => game.yaw)
    await finger.down(1, 90, 300)
    await finger.to(1, 90, 240)
    await finger.down(2, 520, 150)
    await finger.to(2, 640, 150)
    await wait(500)
    const run = await p.evaluate(() => game.sim.input.run)
    await finger.up(1)
    await finger.up(2)
    const to = await where(p)
    say(Math.hypot(to[0] - from[0], to[2] - from[2]) > 1 && run, 'the stick walks, and runs at the end of its reach')
    say(Math.abs((await p.evaluate(() => game.yaw)) - yaw) > 0.3, 'while the other thumb looks around')
    await wait(200)
    const still = await p.evaluate(() => [game.sim.input.x, game.sim.input.z])
    say(still.join() === '0,0', 'letting go stops', still)
    await press('.pad.main')
    say((await p.evaluate(() => game.sim.character.vel.y)) !== 0, 'Jump jumps')
    await wait(900)
    // Building takes the screen: a workbench seen from set sides.
    const parts = () => p.evaluate(() => game.sim.build.parts.size)
    await p.evaluate(() => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(6, c.pos.y + 0.05, 6))
      game.yaw = Math.PI
    })
    await wait(400)
    say(!(await p.locator('.slot').first().isVisible()), 'on foot no pieces are in the way')
    await press('.pad.KeyB')
    await wait(400)
    say(await p.evaluate(() => game.board.on), 'Build opens the workbench')
    await both('build', 'the workbench')
    const had = await parts(),
      middle = () =>
        p.evaluate(() => {
          const r = document.querySelector('.board .plot').getBoundingClientRect()
          return [r.x + r.width / 2, r.y + r.height / 2]
        })
    const [mx, my] = await middle()
    await finger.tap(mx, my)
    await wait(150)
    say((await parts()) === had + 1, 'a tap places a piece', await parts())
    await finger.down(1, mx - 60, my + 40)
    await finger.to(1, mx + 70, my + 50)
    await wait(80)
    await finger.up(1)
    await wait(150)
    say((await parts()) === had + 2, 'and so does sliding one and letting go', await parts())
    const yaw2 = await p.evaluate(() => game.builder.orientation.heading)
    await p.locator('.board .tool', { hasText: 'Turn' }).tap()
    say((await p.evaluate(() => game.builder.orientation.heading)) !== yaw2, 'Turn turns it')
    for (const side of ['Front', 'Left']) {
      await p.locator('.board .sides button', { hasText: side }).tap()
      await wait(200)
      await shot(`bench-${side.toLowerCase()}`)
    }
    // Two fingers move the bench and never place anything.
    const half = await p.evaluate(() => game.board.bench.half)
    await finger.down(1, mx - 40, my)
    await finger.down(2, mx + 40, my)
    await finger.to(2, mx + 110, my)
    await finger.up(2)
    await finger.up(1)
    await wait(100)
    say(
      (await p.evaluate(() => game.board.bench.half)) < half && (await parts()) === had + 2,
      'two fingers come closer, and place nothing',
    )
    await p.locator('.board .sides button', { hasText: 'Top' }).tap()
    await p.locator('.board .tool', { hasText: 'Remove' }).tap()
    await wait(100)
    const spot = await p.evaluate(() => {
      const l = [...game.sim.build.parts.values()].at(-1).links[0],
        v = game.sim.build.worldPose(l).pos.project(game.stage.camera)
      return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
    })
    await finger.tap(...spot)
    await wait(150)
    say((await parts()) === had + 1, 'Remove and a tap take one away', [await parts(), spot])
    await p.locator('.board .tool', { hasText: 'Undo' }).tap()
    await wait(150)
    say((await parts()) === had + 2, 'and Undo brings it back')
    // The window of pieces.
    await press('.more')
    await wait(500)
    say(
      await p.evaluate(() => document.activeElement?.tagName !== 'INPUT'),
      'the pieces open without the phone’s keyboard',
    )
    await shot('pieces-wide')
    await p.setViewportSize(TALL)
    await wait(400)
    await shot('pieces-tall')
    await p.setViewportSize(WIDE)
    await p.locator('.part').nth(3).tap()
    await wait(300)
    say(
      await p.evaluate(() => !document.querySelector('.panel:not([hidden])') && !!game.toolbox.held),
      'and a tap takes one',
    )
    await p.locator('.board .ready', { hasText: 'Done' }).tap()
    await wait(200)
    say(await p.evaluate(() => !game.board.on && !game.building), 'Done goes back to walking')
    say(await p.evaluate(() => game.stage.camera.near < 0.1), 'and what is close is drawn again')
    await shot('bench-done')
    await done()
  },
  // The car on its jack: wheels from the side, copying, and driving away.
  async 'phone-bench'({ page, log }) {
    const { p, finger, press, shot, say, both, sizes, done } = await phone(page, log, 'island')
    await p.tap('.go')
    await p.evaluate(() => {
      const v = game.sim.vehicles.machines.find(m => m.seat && !m.thrusters.length),
        at = game.sim.build.worldPose(v.seat.links[0]).pos
      window.car = v.seat.id
      game.sim.character.teleport(at.clone().add({ x: 0, y: 0, z: 4 }))
      game.yaw = 0
    })
    await wait(400)
    await press('.pad.KeyB')
    await wait(400)
    await both('bench', 'the car on the workbench')
    await sizes('bench', 'the car on the workbench')
    const count = () => p.evaluate(() => game.sim.build.parts.size),
      wheel = () =>
        p.evaluate(() => {
          // The wheel nearest to the camera.
          const l = [...game.sim.build.parts.values()]
              .filter(p => p.def.wheel)
              .map(p => game.sim.build.worldPose(p.links[0]).pos)
              .sort((a, b) => a.distanceTo(game.eye) - b.distanceTo(game.eye))[0],
            v = l.clone().project(game.stage.camera)
          return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
        })
    await p.locator('.board .sides button', { hasText: 'Left' }).tap()
    await wait(250)
    await shot('bench-side')
    const had = await count(),
      at = await wheel()
    // Its own wheel, copied, taken off and put back on.
    await p.locator('.board .tool', { hasText: 'Copy' }).tap()
    await finger.tap(...at)
    await wait(150)
    say(await p.evaluate(() => !!game.sim.build && !!game.toolbox.held), 'Copy takes a piece in hand', at)
    const held = await p.evaluate(() => game.toolbox.held?.id)
    await p.locator('.board .tool', { hasText: 'Remove' }).tap()
    await finger.tap(...at)
    await wait(200)
    say((await count()) === had - 1, 'a wheel comes off from the side', [await count(), held])
    await shot('bench-off')
    await p.locator('.board .tool', { hasText: 'Remove' }).tap()
    await finger.tap(...at)
    await wait(200)
    say((await count()) === had, 'and goes back on its axle', await count())
    await p.locator('.board .do', { hasText: 'Drop' }).tap()
    await wait(900)
    say(await p.evaluate(() => !game.sim.build.jacksOf(game.sim.build.parts.get(car).links[0]).length), 'off the jack')
    await p.locator('.board .ready', { hasText: 'Done' }).tap()
    await wait(300)
    await press('.pad.chip.KeyF')
    await wait(300)
    say(await p.evaluate(() => !!game.driver.machine && game.stage.camera.near < 0.1), 'and into the seat')
    await shot('bench-drive')
    await done()
  },
  // The car, the flying machine and its keys, the map and the wardrobe.
  async 'phone-drive'({ page, log }) {
    const { p, finger, press, shot, say, both, done } = await phone(page, log, 'island')
    await p.tap('.go')
    const sit = flies =>
      p.evaluate(f => {
        const v = game.sim.vehicles.machines.find(m => m.seat && !!m.thrusters.length === f)
        game.together.do({ do: 'release', at: [v.seat.id, 0] })
        game.driver.enter(v.seat)
      }, flies)
    await sit(false)
    await wait(900)
    await both('drive', 'driving')
    const [gx, gy] = await finger.at('.pad.main.gas')
    await finger.down(1, gx, gy)
    await wait(1500)
    const speed = await p.evaluate(() => game.driver.machine.speed)
    say(speed > 2, 'Gas drives', speed)
    const [lx, ly] = await finger.at('.pad.steer-left'),
      steer = () => p.evaluate(() => game.driver.machine.controls.steer)
    await finger.down(2, lx, ly)
    await wait(80)
    const left = await steer()
    await finger.to(2, lx + 100, ly)
    await wait(80)
    say(left === -1 && (await steer()) === 1, 'the arrows steer, and a thumb slides from one to the other', left)
    await finger.up(2)
    await finger.up(1)
    const [bx, by] = await finger.at('.pad.brake')
    await finger.down(2, bx, by)
    await wait(60)
    say(await p.evaluate(() => game.driver.machine.controls.brake), 'Brake brakes while it is held')
    await wait(2200)
    const back = await p.evaluate(() => game.driver.machine.speed)
    say(back < -0.5, 'and then backs up', back)
    await finger.up(2)
    await wait(80)
    say(!(await p.evaluate(() => game.driver.machine.controls.throttle)), 'until you let go')
    await press('.pad.chip.KeyF')
    await wait(200)
    say(await p.evaluate(() => !game.driver.machine), 'and you can get out')
    await sit(true)
    await wait(600)
    await both('fly', 'at the controls of the flyer')
    say(await p.locator('.pad.Digit3').isVisible(), 'its rocket has a button', await p.locator('.pads').innerText())
    await press('.pad.main.up')
    await p.waitForFunction(() => game.driver.machine.aloft && game.sim.character.pos.y > 8, null, { timeout: 9000 })
    say(true, 'Up takes off')
    await both('aloft', 'in the air')
    const h = await p.evaluate(() => game.sim.character.pos.y),
      [dx, dy] = await finger.at('.pad.side.down')
    const downKey = p.locator('.pad.side.down')
    say(!(await downKey.evaluate(e => e.matches('.pressed'))), 'Down starts released')
    await finger.down(1, dx, dy)
    say(await downKey.evaluate(e => e.matches('.pressed')), 'Down lights up under a finger')
    await wait(1500)
    const low = await p.evaluate(() => game.sim.character.pos.y)
    say(low < h + 3, 'Down comes down', [h, low])
    await p.waitForFunction(() => !game.driver.machine.aloft, null, { timeout: 15000 })
    await wait(300)
    await finger.up(1)
    await wait(2500)
    const rests = await p.evaluate(() => [game.driver.machine.aloft, game.sim.character.pos.y])
    say(!rests[0] && rests[1] < 4, 'and it stays on the ground', rests)
    await press('.pad.chip.KeyJ')
    await wait(200)
    await press('.flykeys .line')
    await wait(200)
    await shot('flykeys')
    await press('.digits button:nth-child(4)')
    await wait(200)
    say(
      (await p.evaluate(() => game.driver.machine.seat.keys?.w?.join())) === '1,4',
      'a number joins what its flying key works',
    )
    await press('.flykeys .close')
    await wait(200)
    await press('.chart')
    await wait(400)
    await shot('map')
    await finger.tap(20, 200)
    await wait(200)
    say(!(await p.evaluate(() => document.body.classList.contains('mapping'))), 'a tap beside the map shuts it')
    await press('.out')
    await wait(300)
    say(!(await p.evaluate(() => game.playing)), 'and there is a way back to the menu')
    await p.setViewportSize(TALL)
    await wait(300)
    await shot('controls')
    await p.evaluate(() => {
      game.driver.leave()
      game.dressing.dress(true)
    })
    await wait(1200)
    await shot('wardrobe-tall')
    await p.setViewportSize(WIDE)
    await wait(500)
    await shot('wardrobe-wide')
    const spin = await p.evaluate(() => game.dressing.mirror.turn)
    await finger.down(3, 640, 200)
    await finger.to(3, 740, 200)
    await finger.up(3)
    say((await p.evaluate(() => game.dressing.mirror.turn)) !== spin, 'a finger turns the figure round')
    await done()
  },
  // A garage by touch: build a car in it, lift it, paint it and drive out.
  async 'phone-garage'({ page, log }) {
    const { p, finger, press, say, both, done } = await phone(page, log, 'island')
    await p.tap('.go')
    await wait(400)
    const texts = () => p.evaluate(() => document.querySelector('.pads').innerText)
    await finger.down(1, 90, 300)
    await finger.to(1, 90, 240)
    await p.waitForFunction(() => game.driver.walkIn(), null, { timeout: 9000 }).catch(() => {})
    await finger.up(1)
    await wait(200)
    say(
      /Build roadster/.test(await texts()) && /dune buggy/.test(await texts()),
      'walking in offers cars to build',
      await texts(),
    )
    await both('garage', 'in a garage')
    await press('.pad.chip.KeyF')
    await wait(900)
    say(/Get in/.test(await texts()), 'it is built, and you can get in', await texts())
    await press('.pad.chip.KeyF')
    await wait(700)
    say(await p.evaluate(() => !!game.driver.machine), 'in the seat')
    if (/Repair and lift/.test(await texts())) await press('.pad.chip.KeyG')
    await wait(900)
    await both('lift', 'on the lift')
    const paint = () => p.evaluate(() => game.sim.garage.visit(game.driver.machine).color)
    const was = await paint()
    await press('.pad.chip.KeyC')
    await wait(300)
    say((await paint()) !== was, 'a tap repaints it', [was, await paint()])
    await press('.pad.chip.KeyG')
    await wait(900)
    const [gx, gy] = await finger.at('.pad.main.gas')
    await finger.down(1, gx, gy)
    await wait(1800)
    await finger.up(1)
    say((await p.evaluate(() => Math.abs(game.driver.machine.speed))) > 1, 'and drives out')
    await done()
  },
  async 'phone-tablet'({ page, log }) {
    const { p, look, done } = await phone(page, log, 'four-forts', { width: 1024, height: 768 })
    await look('t-menu')
    await p.tap('.go')
    await wait(400)
    await look('t-lobby')
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
    await look('t-fight')
    await done()
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
