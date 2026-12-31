// A whole visit to the Cinder Forge: from Green Isle's pier to the open sea in the Emberkeel.
import { frames, rush, wait } from './help.mjs'
import { face, go, halt, listen, press, teller, there, timeline } from './forge-visit-help.mjs'

/** Pours the floor by hand: at each crucible, C for its color, and then a click on every bare stud of its mold, from where one can stand. */
async function pour(page, log) {
  const jobs = await page.evaluate(() => {
    const { sim } = game,
      { spec } = sim.puzzles.list.find(p => p.spec.kind === 'molds'),
      { group } = game.world.molds.floors[0],
      [w, h] = spec.field.cells,
      side = 0.35 * spec.field.cell,
      cells = spec.solution.join(''),
      stones = spec.stones.join('')
    return Object.keys(spec.key).map(k => ({
      letter: k,
      cells: [...cells].flatMap((c, n) => {
        if (c !== k) return []
        const x = spec.field.at[0] * 0.35 + ((n % w) + 0.5) * side,
          y = spec.field.at[1] * 0.35 + (h - Math.floor(n / w) - 0.5) * side
        return [
          {
            pot: stones[n] !== '.',
            at: group.localToWorld(group.position.clone().set(x, y, stones[n] !== '.' ? 0.5 : 0.02)).toArray(),
          },
        ]
      }),
    }))
  })
  /** Walks to where a cell can be clicked, looks at it, and says what the crosshair is on. */
  const aim = ([x, y, z]) =>
    page.evaluate(
      ([x, y, z]) => {
        const c = game.sim.character.pos,
          e = game.stage.camera.position
        for (let k = 0; k < 30; k++) {
          game.yaw = Math.atan2(e.x - x, e.z - z)
          game.pitch = Math.atan2(y - e.y, Math.hypot(e.x - x, e.z - z))
          game.view.looked = game.clock
          game.frame(1 / 60)
        }
        return +Math.hypot(c.x - x, c.z - z).toFixed(1)
      },
      [x, y, z],
    )
  const refused = []
  for (const { letter, cells } of jobs) {
    const pot = cells.find(c => c.pot).at
    // From the south-east of it, a step back, for the view is over the right shoulder.
    await go(page, [[pot[0] + 0.4, pot[2] - 2.2]], { near: 0.5, run: false })
    await aim(pot)
    const before = await page.evaluate(() => window.reads().prompts)
    await page.keyboard.press('KeyC')
    await frames(page, 2)
    const held = await page.evaluate(() => game.toolbox.held && `${game.toolbox.held.id} ${game.toolbox.held.color}`)
    if (letter === 'a') log('note', 'at the first crucible', before, '| then held:', held)
    for (const { pot: isPot, at } of cells) {
      if (isPot) continue
      const parts = () => page.evaluate(() => game.sim.build.parts.size),
        was = await parts()
      let now = was
      // A crucible may stand in the way of the look or of the step, so it is tried from another side.
      for (const [x, z] of [
        [0.3, -1.7],
        [-1.7, -0.3],
        [1.7, 0.3],
        [-0.3, 1.7],
        [0.2, -2.6],
        [2.4, -1.2],
        [-2.4, 1.2],
        [0.9, 0.9],
        [2.6, 0.2],
      ]) {
        await go(page, [[at[0] + x, at[2] + z]], { near: 0.45, run: false, patience: 1 })
        await aim(at)
        const right = await page.evaluate(([x, , z]) => {
          const { snap } = game.builder
          return !!snap?.valid && Math.hypot(snap.world.pos.x - x, snap.world.pos.z - z) < 0.1
        }, at)
        if (!right) continue
        await page.mouse.down()
        await page.mouse.up()
        await frames(page, 2)
        now = await parts()
        if (now === was + 1) break
      }
      if (now !== was + 1) refused.push(`${letter} ${at.map(v => v.toFixed(1))}`)
    }
  }
  return refused
}

export const SCENES = {
  /** By sea. */
  async forgeVisit({ page, shot, log }) {
    const tell = teller({ page, shot, log })
    await page.click('.go')
    await frames(page, 8)
    await listen(page)
    await wait(2500)
    await tell('start')
    await press(page, 'KeyM')
    await tell('map')
    await press(page, 'KeyV')
    await tell('pier')
    await press(page, 'KeyF', 900)
    await tell('aboard')
    // Round the north of the island, to look at its far side from the sea.
    await go(page, [[250, 170]])
    await tell('crossing')
    await go(page, [[430, 190]])
    await tell('north')
    await go(page, [[600, 200]])
    await tell('north-east')
    await go(page, [there([95, -30])], { near: 10 })
    await tell('off-the-arch')
    await go(page, [there([70, 0])], { near: 6 })
    await tell('before-the-arch')
    log('note', 'in', JSON.stringify(await go(page, [there([42, 0]), there([21, -2.4])], { pace: 5 })))
    await tell('in-the-hall')
    await halt(page)
    await tell('at-the-stairs')
    await press(page, 'KeyF', 900)
    const dry = await page.evaluate(() => !game.sim.character.swimming && game.sim.character.pos.y > 1.4)
    log(dry ? 'ok' : 'WRONG', 'ashore by the stairs')
    await tell('ashore')
    await rest({ page, shot, log, tell })
    await bringHer({ page, log, tell })
    await timeline(page, log)
  },
  /** Another day: she comes to Green Isle's own pier by her key. */
  async forgeVisitCall({ page, shot, log }) {
    const tell = teller({ page, shot, log })
    await page.evaluate(() => localStorage.setItem('snapyard-found-volcano-island/emberkeel', 'yes'))
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled)
    await page.click('.go')
    await frames(page, 8)
    await listen(page)
    await wait(1200)
    await press(page, 'KeyM')
    await press(page, 'KeyV')
    await tell('home-pier')
    await press(page, 'KeyU', 2500)
    await tell('called')
    const hers = await page.evaluate(() => !!game.driver.machine?.marine.some(p => p.def.marine === 'hull'))
    log(hers ? 'ok' : 'WRONG', 'she comes to a pier on U, and one is at her wheel')
    const out = await page.evaluate(() => {
      const { pos } = game.sim.build.worldPose(game.driver.machine.seat.links[0])
      return [pos.x + 60, pos.z]
    })
    log('note', 'and off', JSON.stringify(await go(page, [out], { near: 12 })))
    await tell('off')
    // Round to the arch, which nobody has told this skipper of. Other messages have their time first.
    await go(page, [[430, 190], [600, 200], there([100, -30])], { near: 12 })
    await halt(page)
    const told = await page
      .waitForFunction(
        () => /Sail in through the arch/.test(document.querySelector('.toast')?.textContent ?? ''),
        null,
        { timeout: 9000 },
      )
      .then(
        () => true,
        () => false,
      )
    await tell('off-the-arch')
    log(told ? 'ok' : 'WRONG', 'she is told that one can sail in')
  },
}
/** Round to Cinder Pier in her, and ashore. */
async function bringHer({ page, tell }) {
  // To Cinder Pier, on the other side of the island, and alongside slowly.
  await go(page, [there([95, -110]), there([-60, -150]), there([-230, -110]), there([-262, -60])], { near: 12 })
  const back = await go(page, [there([-215, -47]), there([-180, -47])], {
    near: 4,
    pace: 5,
    patience: 15,
    until: "game.voyage.prompts(game.driver.machine)?.some(t => t[1] === 'Step ashore')",
  })
  await halt(page)
  await tell('alongside', JSON.stringify(back))
  await press(page, 'KeyF', 900)
  await tell('home-pier')
}

/** From the quay on: the same for whoever came by sea and by land. */
async function rest({ page, shot, log, tell }) {
  const met = await go(page, [there([14.6, -9.4]), there([12.9, -9.9])], { near: 0.5 })
  await face(page, [12.6, 2.4, -8.4])
  await wait(300)
  await tell('odell', JSON.stringify(met))
  await press(page, 'KeyF', 700)
  await tell('odell-asks')
  await press(page, 'KeyF', 700)
  await tell('quest-taken')
  await go(page, [there([9.6, -9.6])])
  await face(page, [7.35, 1.6, -9.45])
  await wait(500)
  await tell('the-floor')
  if (!(await page.evaluate(() => game.building))) await press(page, 'KeyB', 300)
  await tell('building')
  await page.evaluate(() => (window.quiet = true))
  const refused = await pour(page, log)
  await page.evaluate(() => (window.quiet = false))
  log(refused.length ? 'WRONG' : 'ok', 'cells that could not be poured', refused.join())
  const solved = await page.evaluate(() => {
    window.solvedAt = window.notes.length
    return [...game.sim.terrain.solved]
  })
  log(solved.length ? 'ok' : 'WRONG', 'solved', solved.join())
  await go(page, [there([11.5, -6.9])], { near: 0.6 })
  await face(page, [2, 2.4, -2])
  for (const s of [1, 4, 7, 10, 14]) {
    await tell(`after-${s}`)
    await rush(page, 2700)
    await wait(300)
  }
  await go(page, [there([12.9, -9.9])], { near: 0.5 })
  await face(page, [12.6, 2.4, -8.4])
  await wait(300)
  await tell('odell-again')
  await press(page, 'KeyF', 700)
  await tell('odell-thanks')
  await press(page, 'KeyF', 900)
  await tell('outfit')
  const way = await go(page, [there([9, -12]), there([1.5, -9.4]), there([-3, -9.6])], { near: 0.6 })
  log(way.left ? 'WRONG' : 'ok', 'through the wall', JSON.stringify(way))
  await tell('in-the-dock')
  const stage = await go(page, [there([-8.5, -11.2]), there([-11, -11.2]), there([-11, -9.7])], { near: 0.6 })
  log(stage.left ? 'WRONG' : 'ok', 'on the boarding stage', JSON.stringify(stage))
  await tell('the-gangway')
  await press(page, 'KeyF', 900)
  await tell('at-her-wheel')
  await page.evaluate(() => {
    const { sim } = game
    window.hits = []
    sim.build.listeners.push(e => {
      if (e.type === 'break') window.hits.push('broke ' + e.part.def.id)
      if (e.type === 'impact' && e.impulse > 1) window.hits.push('knock ' + Math.round(e.impulse))
    })
  })
  const others = () =>
    page.evaluate(
      ([x, z]) =>
        game.sim.vehicles.machines
          .filter(m => m !== game.driver.machine && m.seat)
          .map(m => {
            const { pos } = game.sim.build.worldPose(m.seat.links[0])
            return [pos.x - x, pos.y, pos.z - z, m.parts.size].map(v => +v.toFixed(1))
          }),
      there([0, 0]),
    )
  log('note', 'other boats before', JSON.stringify(await others()))
  const out = await go(page, [there([-2, 0.2]), there([5, 0.2])], { pace: 7 })
  await tell('her-in-the-hall')
  // The same place on a phone, held either way.
  for (const [name, width, height] of [
    ['her-upright', 390, 844],
    ['her-sideways', 844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(500)
    await shot(name)
  }
  await page.setViewportSize({ width: 1440, height: 810 })
  await wait(300)
  Object.assign(out, await go(page, [there([18, 0.2]), there([30, 0.2])], { pace: 7 }))
  await tell('her-in-the-arch')
  Object.assign(out, await go(page, [there([60, 0]), there([110, 0])], { pace: 7 }))
  log(out.left ? 'WRONG' : 'ok', 'out to sea', JSON.stringify(out))
  await tell('at-sea')
  await wait(4500)
  await tell('where-the-boat-is')
  const hits = await page.evaluate(() => window.hits)
  log(hits.length ? 'WRONG' : 'ok', 'what she ran into', hits.join(', '))
  const after = await others()
  log('note', 'other boats after', JSON.stringify(after))
  if (after.some(([x, , z]) => Math.hypot(x, z) < 45)) log('WRONG', 'the boat that we came in is still in the hall')
}

// It plays five minutes of the game, which takes most of the usual time even on a computer with nothing else to do.
SCENES.forgeVisit.long = 2
