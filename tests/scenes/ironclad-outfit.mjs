// The forgemaster's reward beside the other outfits there are to earn: in the wardrobe, in the hall, and at the Emberkeel's helm.
import { prizes } from '../../src/core/prizes.ts'
import { begin, goOn, wait } from './help.mjs'
import { cave, inside, pour } from './ironclad-dock.mjs'

const QUAY = 1.54,
  THREE = [
    ['admiral', 'volcano-island/odell/reward'],
    ['cinder', 'volcano-island/crown'],
    ['keeper', 'sunstone-temple/sahra/reward'],
  ],
  all = prizes()

export async function outfit({ page, shot, log }) {
  const mine = THREE.map(([id, key]) => ({ id, ...all.find(p => p.key === key) }))
  // As for somebody who has earned all three.
  await page.evaluate(
    keys => {
      for (const k of keys) localStorage.setItem('snapyard-found-' + k, 'yes')
      game.save()
    },
    THREE.map(([, key]) => key),
  )
  await page.reload()
  await page.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled, null, { timeout: 30_000 })
  await begin(page)
  await page.evaluate(() => {
    game.setBuilding(false)
    game.dressing.dress(true)
  })
  await wait(1500)
  await page.evaluate(() => {
    const heads = [...document.querySelectorAll('.racks h3')]
    heads.find(h => h.textContent.includes('Volcano'))?.scrollIntoView()
  })
  await wait(600)
  await shot('outfit-wardrobe')
  for (const { id, name } of mine) {
    await page.click(`.racks .tile:has(span:text-is("${name}"))`)
    for (const [view, turn] of [
      ['front', 0],
      ['three', 0.7],
      ['back', Math.PI],
    ]) {
      await page.evaluate(t => (game.dressing.mirror.turn = t), turn)
      await wait(900)
      await shot(`outfit-${id}-${view}`)
    }
  }
  for (const tab of ['Head', 'Armor']) {
    await page.click(`.wardrobe .tabs button:text-is("${tab}")`)
    await wait(1500)
    await page.evaluate(() => document.querySelector('.racks').scrollTo(0, 0))
    await shot(`outfit-tab-${tab.toLowerCase()}`)
  }
  await page.evaluate(() => game.dressing.dress(false))
  await wait(300)
  const wear = look => page.evaluate(l => game.figure.wear(l), look),
    stand = (spot, yaw, pitch = -0.16) =>
      page.evaluate(
        ([[x, y, z], yaw, pitch]) => {
          const c = game.sim.character
          game.fly = null
          window.fov = 0
          game.sim.terrain.ensure(x, z, 60)
          c.teleport(c.pos.clone().set(x, y + 0.1, z))
          c.yaw = game.yaw = yaw
          game.pitch = pitch
        },
        [cave(spot), yaw, pitch],
      )
  await stand([19, QUAY, -8.4], Math.PI / 2)
  await wait(1500)
  const why = await pour(page)
  if (why.length) log('WRONG', why.join())
  await wait(9000)
  // The camera of the game measures from a piece that stands there.
  await page.evaluate(() => (window.main = [...game.sim.build.parts.values()][0]))
  for (const { id, look } of mine) {
    await wear(look)
    // Behind it, as it is played.
    await stand([7.5, QUAY, -8.6], Math.PI / 2)
    await wait(700)
    await shot(`outfit-${id}-play`)
    await page.keyboard.down('KeyW')
    await wait(500)
    await shot(`outfit-${id}-run`)
    await page.keyboard.up('KeyW')
    // Side by side with Odell, who turns to whoever comes: first to where the camera will be.
    await stand([12.9, QUAY, -11.6], Math.PI)
    await wait(1800)
    await stand([13.75, QUAY, -8.75], 0)
    await inside(page, [13.15, QUAY + 1.3, -11.9], [13.15, QUAY + 0.95, -8.6], 62)
    await page.evaluate(async () => {
      const { sim, figure } = game
      sim.step = () => {}
      sim.character.yaw = 0
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
      figure.root.rotation.y = 0
    })
    await shot(`outfit-${id}-odell`)
    await goOn(page)
  }
  await stand([-11, QUAY, -9.7], Math.PI)
  await wait(1200)
  await page.evaluate(() => game.voyage.use('F'))
  await wait(2500)
  await page.evaluate(() => (window.main = game.driver.machine.seat))
  const [yaw, pitch] = await page.evaluate(() => [game.yaw, game.pitch])
  for (const { id, look } of mine) {
    await wear(look)
    // How the game itself has the camera: the ship's funnels are before the helm.
    const own = turn =>
      page.evaluate(
        ([yaw, pitch]) => {
          Object.assign(game, { fly: null, yaw, pitch })
          window.fov = 0
        },
        [yaw + turn, pitch],
      )
    await own(0)
    await wait(700)
    await shot(`outfit-${id}-helm`)
    // Looked round to the side, as a player does to see who is steering.
    await own(0.75)
    await wait(700)
    await shot(`outfit-${id}-helm-round`)
    const o = cave([0, 0, 0]),
      [x, y, z] = (await page.evaluate(() => game.figure.root.position.toArray())).map((v, i) => v - o[i])
    await inside(page, [x - 1.75, y + 2.35, z + 0.1], [x, y + 1.05, z], 62)
    await shot(`outfit-${id}-shoulder`)
    await inside(page, [x + 2.6, y + 1.5, z + 1.6], [x, y + 1.05, z], 50)
    await shot(`outfit-${id}-wheel`)
  }
}
