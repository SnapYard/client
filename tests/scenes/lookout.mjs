// From the outpost to the drum on foot, then one real jump, glide, landing and harpoon shot.
import { begin, frames, open, wait, watchFor, goOn } from './help.mjs'
import { phone } from './phone-help.mjs'
import { stand } from './temple-help.mjs'

/** Look and hold forward as far as the next turn. Keep the same controller and camera as a player. */
async function walk(page, points) {
  const got = await page.evaluate(points => {
    const { stage, input, sim } = game,
      c = sim.character,
      p = c.pos,
      draw = stage.render
    stage.render = () => stage.camera.updateMatrixWorld()
    try {
      for (const [x, z, up = -0.145] of points) {
        game.pitch = up
        input.down('KeyW')
        let n = 0
        while (Math.hypot(p.x - x, p.z - z) > 0.31 && n++ < 620) {
          game.yaw = Math.atan2(p.x - x, p.z - z)
          game.frame(1 / 60)
        }
        input.up('KeyW')
        for (let j = 0; j < 16; j++) game.frame(1 / 60)
        if (Math.hypot(p.x - x, p.z - z) > 0.53) return { stuck: p.toArray(), to: [x, z] }
      }
      return { y: p.y }
    } finally {
      input.up('KeyW')
      stage.render = draw
    }
  }, points)
  await frames(page)
  if (got.stuck) throw new Error('Stopped short ' + JSON.stringify(got))
  return got.y
}

const breakingThrough = page =>
  page.waitForFunction(() => (game.sim.worms.lookout.called?.out ?? -1) > 30, null, { timeout: 25000 })
const green = page =>
  page.waitForFunction(() => game.sim.worms.lookout.signal(game.input.wing) === 'go', null, { timeout: 25000 })

async function lookout({ page, log, shot }) {
  const yes = (ok, line) => log(ok ? 'ok' : 'WRONG', line)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1152, height: 720 })
  await open(page, 'desert')
  await begin(page)
  await wait(750)
  const collected = () => page.evaluate(() => document.querySelector('.sailing:not([hidden])')?.textContent ?? '')
  const clues = () => page.evaluate(() => game.hints.prompts(null, null))
  await shot('arrival')
  await walk(page, [
    [0, 15],
    [10, 21],
    [14, 34, 0.09],
  ])
  await shot('approach')
  yes((await collected()).includes('Hoopworm Lookout'), 'find the flags')
  await walk(page, [
    [14, 45.5],
    [14, 51],
  ])
  await shot('arch')
  let y
  for (let i = 0; i < 2; i++) {
    y = await walk(page, [
      [14, 61.25],
      [3.5, 61.25],
      [3.5, 50.75],
      [14, 50.75],
    ])
    yes(Math.abs(y - (12.74 + i * 10.08)) < 0.12, 'climb one turn on foot')
    await shot(i ? 'top' : 'climb')
  }
  await walk(page, [
    [14, 56.2],
    [7.1, 56.2, -0.21],
  ])
  await shot('drum')
  yes(
    (await clues()).some(([key, name]) => key === 'F' && name.includes('drum')),
    'the drum is in reach',
  )
  await page.keyboard.press('f')
  await wait(360)
  yes(await page.evaluate(() => !!game.sim.worms.lookout.called), 'a real worm answers')
  await walk(page, [
    [8.75, 58],
    [8.75, 65.85, -0.21],
  ])
  await shot('call')
  await breakingThrough(page)
  yes(await page.evaluate(() => game.view.lookout.watching), 'the view follows the breach from the line')
  await shot('breach')
  await green(page)
  await frames(page)
  await shot('ready')
  yes(await page.evaluate(() => !game.view.lookout.watching), 'back at the line before jumping')
  yes((await collected()).includes('Jump now'), 'a jump cue only when ready')
  await page.evaluate(() => {
    game.yaw = Math.PI
  })
  const lip = await watchFor(page, () => game.sim.character.pos.z >= 69.23, null, true)
  await page.keyboard.down('w')
  await lip()
  await page.keyboard.down('Space')
  await goOn(page)
  await wait(190)
  await page.keyboard.up('Space')
  await page.keyboard.press('Space')
  await page.keyboard.up('w')
  yes(await page.evaluate(() => game.sim.character.gliding), 'open the glider')
  await wait(1100)
  await shot('glide')
  await page.waitForFunction(() => game.sim.character.perch, null, { timeout: 8500 })
  await frames(page)
  await shot('aboard')
  // Read the prompt, head forward and take a moment to find F. The drum is already free by now.
  await wait(2700)
  await page.keyboard.down('w')
  await wait(1350)
  await page.keyboard.up('w')
  await wait(850)
  yes(
    await page.evaluate(() => !game.sim.worms.lookout.called && !game.sim.courses.run),
    'time to walk to the front at full speed',
  )
  yes(
    (await clues()).some(([key, name]) => key === 'F' && name.includes('harpoons')),
    'the harpoon hint stays until the shot',
  )
  await page.keyboard.press('f')
  await wait(750)
  await shot('ride')
  yes(
    await page.evaluate(() => {
      const w = game.sim.character.perch
      return w?.riding && !w.worm.call && w.worm.speed > 1
    }),
    'the harpoons take over from the drum',
  )
  await page.waitForFunction(() => game.sim.courses.run?.next === 1, null, { timeout: 11000 })
  await shot('start')
  yes(
    await page.evaluate(() => game.sim.courses.run?.course.spec.name === 'Hoopworm Run'),
    'the start arch is straight ahead',
  )
  await page.keyboard.down('d')
  await wait(950)
  await page.keyboard.up('d')
  yes(await page.evaluate(() => game.sim.character.perch?.worm.pull > 0.25), 'steer away')
}
lookout.startsItself = true
/** A touchscreen jump needs two presses of the same button with a thumb still on the stick. */
async function lookoutTouch({ page, log }) {
  const { p, finger, press, say, both, done } = await phone(page, log, 'desert')
  await p.tap('.go')
  await wait(400)
  await stand(p, 7.1, 56.2, 1.63, -0.17, 23.12)
  await both('lookout-drum', 'at the drum')
  const tip = () => p.evaluate(() => document.querySelector('.sailing:not([hidden])')?.textContent ?? '')
  say((await tip()).includes('Tap Beat the drum'), 'drum hint names a button')
  await press('.pad.chip.KeyF')
  await stand(p, 8.75, 65.61, Math.PI, -0.17, 23.12)
  await p.evaluate(() => {
    game.view.looked = -9
  })
  await breakingThrough(p)
  await both('lookout-breach', 'when the worm breaks through')
  await green(p)
  await frames(p)
  await both('lookout-ready', 'at the line')
  say((await tip()).includes('Tap Jump'), 'jump hint names a button')
  const lip = await watchFor(p, () => game.sim.character.pos.z >= 69.22, null, true)
  // Only lift the finger on the jump button. Both taps happen with the left thumb down.
  const touch = await p.context().newCDPSession(p)
  const move = (type, id, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id, x, y }] })
  const left = [1, 90, 215],
    right = [2, ...(await finger.at('.pad.main'))]
  await move('touchStart', 1, 90, 290)
  await move('touchMove', ...left)
  await lip()
  await move('touchStart', ...right)
  await goOn(p)
  await wait(100)
  await move('touchEnd', ...right)
  await p.waitForFunction(() => game.sim.character.canGlide)
  await frames(p)
  await move('touchStart', ...right)
  await wait(80)
  await move('touchEnd', ...right)
  await move('touchEnd', ...left)
  say(await p.evaluate(() => game.sim.character.gliding), 'jump, then glide')
  await p.waitForFunction(() => game.sim.character.perch, null, { timeout: 9500 })
  await both('lookout-harpoons', 'ready to ride')
  await press('.pad.chip.KeyF')
  await wait(650)
  say(await p.evaluate(() => game.sim.character.perch?.riding && !game.sim.worms.lookout.called), 'fire both harpoons')
  await done()
}
lookoutTouch.startsItself = true
/** Miss the worm on purpose, take the return lift and jump again, pressing Glide a little early this time. */
async function lookoutRetry({ page, log, shot }) {
  const yes = (ok, line) => log(ok ? 'ok' : 'WRONG', line)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'desert')
  await begin(page)
  await wait(600)
  await stand(page, 7.1, 56.2, 1.63, -0.17, 23.12)
  await page.keyboard.press('f')
  await stand(page, 8.75, 68.9, Math.PI, -0.08, 23.12)
  await page.evaluate(() => {
    game.view.looked = -9
  })
  await breakingThrough(page)
  yes(
    await page.evaluate(() => !game.view.lookout.watching && game.stage.camera.fov > 55),
    'reduced motion stays at the line',
  )
  await green(page)
  // Dropping from the end of the runway, without opening the glider.
  await walk(page, [[8.75, 78.5]])
  const clue = () => page.evaluate(() => document.querySelector('.sailing:not([hidden])')?.textContent ?? '')
  yes((await clue()).includes('elevator'), 'the sand points to the elevator')
  await walk(page, [[3.75, 74]])
  await shot('at-lift')
  await page.evaluate(() => {
    game.yaw = 0
  })
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.sim.character.pos.z <= 65.22, null, { timeout: 21000 })
  await page.keyboard.up('w')
  await page.waitForFunction(() => game.sim.character.pos.y >= 22.82, null, { timeout: 12000 })
  await frames(page)
  yes((await clue()).includes('Step off'), 'walk off at the top')
  await walk(page, [
    [3.75, 60],
    [7.2, 56.3],
  ])
  yes(await page.evaluate(() => !game.sim.worms.lookout.called), 'the first worm kept moving')
  await page.keyboard.press('f')
  await walk(page, [
    [8.75, 58],
    [8.75, 65.85],
  ])
  await green(page)
  const result = await page.evaluate(() => {
    const { input, sim, stage } = game,
      c = sim.character,
      draw = stage.render
    game.yaw = Math.PI
    stage.render = () => stage.camera.updateMatrixWorld()
    try {
      input.down('KeyW')
      for (let n = 0; n < 120 && c.pos.z < 68.95; n++) game.frame(1 / 60)
      input.down('Space')
      for (let j = 0; j < 4; j++) game.frame(1 / 60)
      input.up('Space')
      const tooSoon = !c.canGlide && !c.grounded
      input.down('Space')
      game.frame(1 / 60)
      input.up('Space')
      for (let j = 0; j < 16; j++) game.frame(1 / 60)
      return { tooSoon, open: c.gliding }
    } finally {
      input.up('KeyW')
      stage.render = draw
    }
  })
  yes(result.tooSoon && result.open, 'an early second tap opens the wing once clear')
  await page.waitForFunction(() => game.sim.character.perch, null, { timeout: 8500 })
  yes(await page.evaluate(() => !!game.sim.character.perch), 'made it back on board')
}
lookoutRetry.startsItself = true
lookoutRetry.long = 2
export const SCENES = { lookout, lookoutTouch, lookoutRetry }
