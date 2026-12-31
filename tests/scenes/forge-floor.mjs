// The casting floor of the Cinder Forge: laid, poured and solved.
import { begin, frames, goOn, rush, wait } from './help.mjs'
import { from, QUAY, stand } from './forge.mjs'

/** Plays on until so many seconds after `from`, and stands still there, so that a picture shows that very moment. */
async function until(page, from, secs) {
  await page.evaluate(end => {
    const { sim } = game,
      step = Object.getPrototypeOf(sim).step
    sim.step = () => {
      if (sim.time < end) step.call(sim)
    }
  }, from + secs)
  await page.waitForFunction(end => game.sim.time >= end - 0.01, from + secs, { timeout: 15_000 })
  await frames(page, 3)
}
/** Lays the plates of those molds as the finished floor has them. Or, with `cells`, plates of the one mold's color on those cells. */
const pour = (page, letters, cells = null) =>
  page.evaluate(
    ([letters, only]) => {
      const { sim } = game,
        floor = sim.puzzles.list.find(p => p.spec.kind === 'molds'),
        { spec, pairs } = floor,
        { group } = game.world.molds.floors[0],
        [w, h] = spec.field.cells,
        side = 0.35 * spec.field.cell,
        cells = spec.solution.join(''),
        stones = spec.stones.join(''),
        keys = Object.keys(spec.key),
        why = [],
        // The group has its z out of the board. A piece has its y there.
        quat = group.quaternion.clone().multiply(group.quaternion.clone().set(Math.SQRT1_2, 0, 0, Math.SQRT1_2))
      let tiles = 0
      for (let n = 0; n < cells.length; n++) {
        if (only ? !only.includes(n) : !letters.includes(cells[n]) || stones[n] !== '.') continue
        const x = spec.field.at[0] * 0.35 + ((n % w) + 0.5) * side,
          y = spec.field.at[1] * 0.35 + (h - Math.floor(n / w) - 0.5) * side,
          pos = group.localToWorld(group.position.clone().set(x, y, 0.14))
        game.together.do(
          {
            do: 'place',
            def: spec.tile,
            color: pairs[keys.indexOf(only ? letters : cells[n])].color,
            pos: pos.toArray(),
            quat: quat.toArray(),
            group: 0,
            clip: null,
          },
          no => no && why.push(no),
        )
        tiles++
      }
      return { at: sim.time, why, tiles }
    },
    [letters, cells],
  )
/** Takes up the plates that a player laid on those cells. */
const lift = (page, cells) =>
  page.evaluate(cells => {
    const floor = game.sim.puzzles.list.find(p => p.spec.kind === 'molds')
    for (const n of cells)
      if (floor.over[n] && !floor.over[n].kept) game.together.do({ do: 'remove', id: floor.over[n].id })
  }, cells)

export const SCENES = {
  /** The casting floor: as it is found, with a few molds poured, and with all of them, as the sluice gate goes down. */
  async forgeFloor({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const state = () =>
      page.evaluate(() => {
        const floor = game.sim.puzzles.list.find(p => p.spec.kind === 'molds'),
          keys = Object.keys(floor.spec.key)
        return {
          poured: floor.pairs.flatMap(p => (p.way ? [keys[p.n]] : [])).join(''),
          right: floor.right,
          all: floor.all,
          solved: floor.solved,
          gate: +game.sim.terrain.doors.find(d => d.model === 'forgeGate').open.toFixed(2),
        }
      })
    // On the quay south of the floor, as somebody who has just walked up to it, and beside the forgemaster.
    const walker = async name => {
      await stand(page, [10.4, QUAY, -7.6], [12.6, 0, -14.7])
      await page.evaluate(() => (game.pitch = -0.12))
      await rush(page, 600)
      await wait(300)
      await shot(name)
    }
    const above = () => from(page, [12.6, 13.5, -10.2], [12.6, QUAY, -14.4]),
      corner = () => from(page, [6.4, QUAY + 2.2, -8.4], [12.6, QUAY, -14.7]),
      white_ = () => from(page, [11.6, QUAY + 2.4, -10.2], [13.4, QUAY, -14.6]),
      // From behind somebody who stands at the edge of the floor and looks down over it, as a player who lays plates does.
      player = async name => {
        await stand(page, [13.4, QUAY, -9.6], [12.6, 0, -15.5])
        await page.evaluate(() => (game.pitch = -0.62))
        await rush(page, 600)
        await wait(300)
        await shot(name)
      },
      low = () => from(page, [9.2, QUAY + 1.5, -8.8], [14, QUAY + 0.3, -15.5])
    await stand(page, [10.4, QUAY, -7.6], [12.6, 0, -14.7])
    await rush(page, 1500)
    say((await state()).all === 640, 'the floor is there, with 640 bare studs', await state())
    await walker('found-eye')
    // Pointing at a crucible and copying gives the floor's own tile in the color of its mold.
    const copied = await page.evaluate(() => {
      const { sim, builder, toolbox } = game,
        stone = [...sim.build.parts.values()].find(p => p.def.id === 'crucible-4x4' && sim.puzzles.stoneOf(p))
      game.setBuilding(true)
      builder.aim = { link: stone.links[0] }
      builder.copy()
      const held = { ...toolbox.held }
      game.setBuilding(false)
      return { held, mold: sim.puzzles.stoneOf(stone).pair.color }
    })
    say(
      copied.held.color === copied.mold && copied.held.id === 'cast-plate-4x4',
      `copying a crucible gives ${copied.held.id} in its mold's color`,
      copied,
    )
    await low()
    await shot('found-low')
    await corner()
    await shot('found-corner')
    await above()
    await shot('found-above')

    // Three of them: the smallest, one along the edge, and the one beside two crucibles.
    const some = await pour(page, 'hec')
    for (const [t, name] of [
      [0.15, 'pour-0.15'],
      [0.3, 'pouring-above'],
      [0.5, 'pour-0.5'],
      [0.8, 'pour-0.8'],
      [1.4, 'pour-1.4'],
    ]) {
      await until(page, some.at, t)
      await shot(name)
    }
    await until(page, some.at, 4)
    say((await state()).poured === 'ceh' && !some.why.length, 'three molds are poured', [some, await state()])
    // Four around the crucible of four, and six around that of six: rectangles of the right number, in the wrong
    // places. They stay plates as they were laid, beside the three that are metal.
    const SQUARE = [39, 40, 47],
      BAR = [25, 26, 27, 33, 34]
    const wrong = [await pour(page, 'i', SQUARE), await pour(page, 'g', BAR)]
    await until(page, wrong[1].at, 1.5)
    say(
      (await state()).poured === 'ceh' && wrong.every(l => !l.why.length),
      'a rectangle of the right number in the wrong place is not poured',
      [wrong, await state()],
    )
    await shot('some-above')
    await corner()
    await shot('some-corner')
    await low()
    await shot('some-low')
    await from(page, [10.2, QUAY + 1.7, -9.4], [7.9, QUAY, -12.4])
    await shot('some-close')
    // Somebody on a mold that is full.
    await stand(page, [15.4, QUAY + 0.4, -17.6], [16.2, 0, -14])
    await from(page, [15.7, QUAY + 1.1, -15.5], [15.4, QUAY + 0.4, -17.6])
    await shot('some-feet')
    await goOn(page)
    await walker('some-eye')
    await player('some-player')
    await lift(page, [...SQUARE, ...BAR])

    // White metal beside white plates, seen by whoever stands next to them; and a plate taken out of it again.
    const white = await pour(page, 'g')
    const plates = await pour(page, 'f', [22, 23, 29, 30])
    await until(page, white.at, 3)
    await white_()
    await shot('white-close')
    await from(page, [15.7, QUAY + 2, -9.4], [14.1, QUAY, -14.3])
    await shot('white-low')
    await above()
    await shot('white-above')
    const out = await page.evaluate(() => game.sim.time)
    await lift(page, [26])
    for (const t of [0.1, 0.2, 0.3, 0.6]) {
      await until(page, out, t)
      await shot(`drain-${t}`)
    }
    say(!plates.why.length && (await state()).poured === 'ceh', 'a mold that lost a plate is not poured', await state())
    await goOn(page)
    await lift(page, [22, 23, 29, 30, 25, 32, 33, 39, 40])
    await wait(300)

    // The rest, and the floor is whole: the molds flare in their turn, and then the gate goes.
    await above()
    const rest = await pour(page, 'abdfgi')
    for (const t of [1.2, 2.4]) {
      await until(page, rest.at, t)
      await shot(`flare-${t}`)
    }
    const hall = () => from(page, [15.6, QUAY + 2.3, -15.4], [-1, 6.2, -3.4])
    await goOn(page)
    await hall()
    await until(page, rest.at, 6.4)
    say((await state()).solved && !rest.why.length, 'solved', [rest, await state()])
    await shot('gate-sinking')
    await until(page, rest.at, 8.4)
    await shot('gate-lower')
    await until(page, rest.at, 11)
    say((await state()).gate === 1, 'the gate is down', await state())
    await shot('gate-down')
    await above()
    await shot('solved-above')
    await goOn(page)
    await low()
    await shot('solved-low')
    await walker('solved-eye')
  },
}
