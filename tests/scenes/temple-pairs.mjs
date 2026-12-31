// The wall of pairs in the temple in the sand.
import { frames, goOn, wait } from './help.mjs'
import { begin, cost, from, landing, stand, tell } from './temple-help.mjs'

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
/** Lays the tiles of some pairs of the wall, by their letters, as a player's clicks do: plain ones, or `fine` ones with a channel for the light. Says when the last went in, and what was refused. */
const layPaths = (page, letters, fine = false) =>
  page.evaluate(
    ([letters, fine]) => {
      const { sim } = game,
        [wall] = sim.puzzles.list,
        { spec, pairs } = wall,
        { group } = game.world.pairs.walls[0],
        [w] = spec.field.cells,
        side = 0.35 * spec.field.cell,
        cells = spec.solution.join(''),
        stones = spec.stones.join(''),
        todo = [],
        why = [],
        lie = group.quaternion.clone().set(Math.SQRT1_2, 0, 0, Math.SQRT1_2),
        quarter = group.quaternion.clone().set(0, Math.SQRT1_2, 0, Math.SQRT1_2)
      for (const letter of letters) {
        const color = pairs[Object.keys(spec.key).indexOf(letter)].color,
          done = new Set()
        for (let n = 0; n < cells.length; n++) {
          if (cells[n] !== letter || stones[n] !== '.' || done.has(n)) continue
          // Which neighbors are of its path: above, on the left, below and on the right.
          const ways = m =>
              [m - w, m % w ? m - 1 : -1, m + w, m % w < w - 1 ? m + 1 : -1].map(k => cells[k] === letter),
            bends = m => ways(m)[0] !== ways(m)[2],
            free = m => cells[m] === letter && stones[m] === '.' && !done.has(m) && !(fine && (bends(m) || bends(n))),
            across = n % w < w - 1 && free(n + 1),
            down = !across && free(n + w),
            [up, left] = ways(n),
            // How many quarters its piece has turned. The corner joins what is above to what is on the right.
            turn = !fine ? +down : bends(n) ? (up ? +left : left ? 2 : 3) : +!(up || down)
          for (const m of [n, ...(across ? [n + 1] : down ? [n + w] : [])]) done.add(m)
          todo.push({ n, color, across, down, turn: [turn, fine && bends(n)] })
        }
      }
      for (const { n, color, across, down, turn } of todo) {
        const x = spec.field.at[0] * 0.35 + ((n % w) + (across ? 1 : 0.5)) * side,
          y = spec.field.at[1] * 0.35 + (spec.field.cells[1] - Math.floor(n / w) - (down ? 1 : 0.5)) * side,
          pos = group.localToWorld(group.position.clone().set(x, y, 0.14)),
          quat = group.quaternion.clone().multiply(lie)
        for (let i = 0; i < turn[0]; i++) quat.multiply(quarter)
        game.together.do(
          {
            do: 'place',
            def: (fine ? 'sun-' : '') + (turn[1] ? 'tile-corner' : across || down ? 'tile-2x4' : 'tile-2x2'),
            color,
            pos: pos.toArray(),
            quat: quat.toArray(),
            group: 0,
            clip: null,
          },
          no => no && why.push(no),
        )
      }
      return { at: sim.time, why, tiles: todo.length }
    },
    [letters, fine],
  )

export const SCENES = {
  /** The wall of pairs: as it is found, one pair as it catches and after, the same broken, and all of it to the end. */
  async templePairs({ page, shot, log }) {
    const say = tell(log)
    await begin(page)
    const { y } = await landing(page)
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    await stand(page, 121, 601, Math.PI, 0, y + 0.3)
    const front = () => from(page, [121.8, y + 2.95, 604.4], [121.8, y + 2.85, 611]),
      wide = () => from(page, [118.2, y + 2.3, 600.2], [119.6, y + 2.7, 611]),
      linked = () => page.evaluate(() => game.sim.puzzles.list[0].pairs.filter(p => p.way).length)
    await page.evaluate(() => {
      window.told = []
      game.sim.puzzles.listeners.push(e => window.told.push(e.type + (e.pair ? e.pair.n : '')))
    })
    await wide()
    await wait(1200)
    await shot('found')
    log('note as found', JSON.stringify(await cost(page)))
    await front()
    await shot('found-front')
    const one = await layPaths(page, 't', true)
    say(!one.why.length, 'the tiles of one pair', one)
    for (const t of [0.25, 0.7, 1.2, 1.9]) {
      await until(page, one.at, t)
      await shot(`run-${t}`)
    }
    await until(page, one.at, 5)
    say((await linked()) === 1, 'one pair is linked')
    await shot('settled')
    await from(page, [124.6, y + 2.6, 608.6], [121.9, y + 2.6, 611])
    await shot('settled-close')
    await front()
    const broken = await page.evaluate(() => {
      const { sim } = game,
        [wall] = sim.puzzles.list,
        tiles = [...sim.build.parts.values()].filter(
          p => !p.kept && p.color === wall.pairs[4].color && p.links[0].pos.distanceTo(wall.at) < 9,
        )
      game.together.do({ do: 'remove', id: tiles[2].id })
      return sim.time
    })
    await until(page, broken, 0.45)
    await shot('broken')
    await until(page, broken, 2)
    say(!(await linked()), 'broken again')
    await page.evaluate(() => {
      for (const p of [...game.sim.build.parts.values()]) if (!p.kept) game.together.do({ do: 'remove', id: p.id })
    })
    const most = await layPaths(page, 'owsytr', true)
    await until(page, most.at, 5)
    say((await linked()) === 6 && !most.why.length, 'six pairs are linked', most)
    await shot('six')
    log('note with six lit', JSON.stringify(await cost(page)))
    const last = await layPaths(page, 'b', true)
    for (const t of [1, 2.4, 3.1, 3.6, 4.2, 5]) {
      await until(page, last.at, t)
      await shot(`finale-${t}`)
    }
    await until(page, last.at, 9)
    await shot('solved')
    await wide()
    await shot('solved-wide')
    say(
      await page.evaluate(() => game.sim.puzzles.list[0].solved && game.sim.terrain.doors[0].open === 1),
      'solved, and the door is open',
      await page.evaluate(() => window.told),
    )
    await goOn(page)
    // By turns, because whatever else this machine is doing changes by the second.
    const lit = [],
      dark = []
    await page.evaluate(() => {
      const { pairs } = game.world,
        update = pairs.update.bind(pairs)
      pairs.dark = false
      pairs.update = (...a) => {
        update(...a)
        if (pairs.dark) for (const { group } of pairs.walls) group.visible = false
      }
    })
    for (let i = 0; i < 4; i++)
      for (const [list, dim] of [
        [lit, false],
        [dark, true],
      ]) {
        await page.evaluate(d => (game.world.pairs.dark = d), dim)
        list.push((await cost(page)).ms)
      }
    log('note ms a frame, lit and without the light', JSON.stringify({ lit, dark }))
    await page.evaluate(() => (game.world.pairs.dark = false))
    // Once the camera is behind the wall or far away, none of it is drawn.
    await from(page, [121.8, y + 3, 640], [121.8, y + 3, 700])
    say(await page.evaluate(() => !game.world.pairs.walls[0].group.visible), 'nothing is drawn from behind')
    log(
      'note ms to follow it, from there',
      await page.evaluate(() => {
        const { pairs } = game.world,
          { position } = game.stage.camera,
          t = performance.now()
        for (let i = 0; i < 10_000; i++) pairs.update(game.sim.time, position)
        return (performance.now() - t) / 10_000
      }),
    )
  },
}

SCENES.templePairs.startsItself = true
