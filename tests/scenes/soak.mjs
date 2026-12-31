// A long session, played short: the same round again and again, counting after each what the page holds on to. A player who stays for
// hours must not have a browser that keeps growing. ROUNDS=30 before it plays that many, to see where a slow climb ends.
import { begin, frames, open, rush, share, travel, wait } from './help.mjs'
import { ready } from './together-help.mjs'

const ROUNDS = Number(process.env.ROUNDS) || 8,
  /** The first rounds fetch and make what is kept on purpose: models of destinations, pictures of pieces, shaders. */
  SETTLED = 3,
  /** Of the memory in use, how much more each round may leave behind. */
  MOST = 0.01,
  /**
   * How far each count may wander without being called a climb. What the graphics card holds and what is solid are exact. The ground is
   * made solid in tiles as somebody or something comes near, and the game itself clears away all but about 90 of those, so they are
   * counted apart and not judged. A toast that is still up is a few nodes of the page, and a sound that has only just ended has a few
   * of its own until the browser lets go of it. What is typed into a search leaves one node a round, in the browser's own undo for
   * text, which has an end.
   */
  SLACK = {
    geometries: 0,
    textures: 0,
    programs: 0,
    bodies: 0,
    colliders: 0,
    nodes: 12,
    listeners: 2,
    audio: 12,
  }

/** Reads what the page holds, after everything that nobody holds has been thrown away. */
async function gauge(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('HeapProfiler.enable')
  return async () => {
    for (let i = 0; i < 3; i++) {
      await cdp.send('HeapProfiler.collectGarbage')
      await page.waitForTimeout(120)
    }
    const { usedSize, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage'),
      { metrics } = await cdp.send('Performance.getMetrics'),
      of = name => metrics.find(m => m.name === name)?.value ?? -1,
      own = await page.evaluate(() => {
        const { info } = game.stage.renderer,
          { physics, terrain } = game.sim,
          tiles = [...terrain.solids.colliders.values()]
        return {
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          programs: info.programs.length,
          bodies: physics.bodies.len(),
          colliders: physics.colliders.len() - tiles.reduce((n, t) => n + t.group.length, 0),
          tiles: tiles.length,
        }
      })
    return {
      heap: +(usedSize / 1048576).toFixed(2),
      buffers: +(backingStorageSize / 1048576).toFixed(2),
      ...own,
      nodes: of('Nodes'),
      listeners: of('JSEventListeners'),
      audio: of('AudioHandlers'),
    }
  }
}
/** How long every list is that can be reached from the game, by the way to it: which of them grow says where to look. */
const lists = page =>
  page.evaluate(() => {
    const out = {},
      seen = new Set(),
      queue = [[game, 'game', 0]]
    for (let at = 0; at < queue.length && at < 200_000; at++) {
      const [o, way, deep] = queue[at],
        many = o instanceof Map || o instanceof Set || Array.isArray(o)
      if (many) out[way] = (out[way] ?? 0) + (o.size ?? o.length)
      if (deep > 9) continue
      const next = (v, name) => {
        if (!v || typeof v !== 'object' || seen.has(v) || ArrayBuffer.isView(v) || v instanceof Node) return
        seen.add(v)
        queue.push([v, way + name, deep + 1])
      }
      if (o instanceof Map) for (const v of [...o.values()].slice(0, 400)) next(v, '[]')
      else if (many) for (const v of [...o].slice(0, 400)) next(v, '[]')
      else
        for (const k of Object.keys(o)) {
          const d = Object.getOwnPropertyDescriptor(o, k)
          if (d && 'value' in d) next(d.value, `.${k}`)
        }
    }
    return out
  })
/**
 * Whether every one of the last rounds held more than every one of the first ones, once settled, and got there in more than one step:
 * something that is made once, however late, is no climb.
 */
function climbs(all, slack) {
  const some = all.slice(SETTLED - 1),
    half = some.length >> 1,
    steps = some.filter((v, i) => i && v > Math.max(...some.slice(0, i))).length
  return steps > 1 && Math.min(...some.slice(half)) > Math.max(...some.slice(0, half)) + slack
}

/** Plays the rounds, prints what was held after each, and says what climbs. */
async function rounds({ page, log }, round) {
  const read = await gauge(page),
    rows = [],
    sizes = []
  for (let n = 1; n <= ROUNDS; n++) {
    await round(n)
    rows.push(await read())
    sizes.push(await lists(page))
    const row = rows.at(-1)
    if (n === 1) log(['round', ...Object.keys(row)].map(k => k.padStart(10)).join(''))
    log([n, ...Object.values(row)].map(v => String(v).padStart(10)).join(''))
  }
  const longer = Object.keys(sizes.at(-1)).filter(k =>
    climbs(
      sizes.map(s => s[k] ?? 0),
      0,
    ),
  )
  for (const k of longer.slice(0, 40)) log('note', `longer each time: ${k}`, sizes.map(s => s[k] ?? 0).join(' '))
  for (const [k, slack] of Object.entries(SLACK)) {
    const all = rows.map(r => r[k])
    log(climbs(all, slack) ? 'WRONG' : 'ok', `${k} from round ${SETTLED} on:`, all.slice(SETTLED - 1).join(' '))
  }
  const from = rows[SETTLED - 1],
    last = rows.at(-1),
    each = (last.heap - from.heap) / (ROUNDS - SETTLED)
  log(
    each > from.heap * MOST ? 'WRONG' : 'ok',
    `the memory in use grows by ${(each * 1024).toFixed(0)} KB a round, ${((each / from.heap) * 100).toFixed(2)}% of it`,
  )
}

/** Puts the camera somewhere, so many meters over the ground, and lets the game live there for a while. */
async function over(page, [x, z], up, ms = 1500) {
  await page.evaluate(
    ([x, z, up]) => {
      game.sim.terrain.ensure(x, z, 50)
      game.fly = game.eye.clone().set(x, Math.max(0, game.sim.terrain.heightAt(x, z)) + up, z)
      game.pitch = -0.15
      game.view.looked = 1e9
    },
    [x, z, up],
  )
  await rush(page, ms)
  await wait(400)
}
const home = async page => {
  await page.evaluate(() => {
    game.fly = null
    game.pause('home')
  })
  await wait(300)
}
/** Two hundred pieces up and down again, as whoever builds asks for them. */
async function build({ page, log }) {
  const { why, ids } = await page.evaluate(() => {
    const { sim } = game,
      floor = sim.terrain.heightAt(-8, 5),
      why = new Set(),
      ids = [],
      kinds = ['brick-2x2', 'plate-2x2', 'round-2x2', 'brick-2x2']
    for (let n = 0; n < 200; n++) {
      const before = new Set(sim.build.parts.keys()),
        pos = [(-34 + (n % 20) * 2) * 0.35, floor, (24 + Math.floor(n / 20) * 2) * 0.35]
      game.together.do(
        { do: 'place', def: kinds[n % 4], color: n % 12, pos, quat: [0, 0, 0, 1], group: 0, clip: 'ground' },
        no => no && why.add(no),
      )
      for (const id of sim.build.parts.keys()) if (!before.has(id)) ids.push(id)
    }
    return { why: [...why], ids }
  })
  if (ids.length < 200) log('WRONG', `only ${ids.length} of 200 pieces could be placed`, JSON.stringify(why))
  await wait(700)
  await page.evaluate(ids => {
    for (const id of ids) game.together.do({ do: 'remove', id })
  }, ids)
  await wait(300)
}
/** The pieces, the map and the wardrobe, opened, used and closed. */
async function windows({ page }, n) {
  await page.keyboard.press('Tab')
  await page.fill('.find input', n % 2 ? 'wheel' : 'brick')
  await wait(400)
  await page.keyboard.press('Escape')
  await wait(200)
  await page.keyboard.press('m')
  await wait(400)
  await page.keyboard.press('m')
  await wait(200)
  await page.keyboard.press('o')
  // Not waitForSelector: what it gives back would hold on to the picture, and with it to the whole shelf, for as long as the page is there.
  await page.waitForFunction(() => !!document.querySelector('.wardrobe:not([hidden]) .racks canvas'))
  await page.click('.wardrobe .tabs button:text-is("Outfits")')
  for (const outfit of ['Knight', 'Wizard']) {
    await page.locator(`.racks .tile:has(span:text-is("${outfit}"))`).first().click()
    await wait(300)
  }
  await page.click('.wardrobe .tabs button:text-is("Head")')
  await wait(400)
  await page.click('.wardrobe .close')
  await wait(200)
}

export const SCENES = {
  /** Green Isle, without ever leaving the page. */
  async soak(t) {
    const { page, log } = t
    await page.addInitScript(() => (window.late = true))
    await open(page, 'island')
    await rounds(t, async n => {
      await begin(page)
      await wait(400)
      await build(t)
      await page.evaluate(() => game.driver.enter([...game.sim.build.parts.values()].find(p => p.def.seat)))
      await wait(700)
      await page.evaluate(() => game.driver.leave())
      await wait(300)
      await windows(t, n)
      for (const at of [
        [576, 339],
        [469, -357],
      ]) {
        await over(page, [at[0] - 60, at[1]], 30)
        await page.waitForFunction(() => !game.world.lacking, null, { timeout: 40_000 })
      }
      if (n === 1) log('note', 'still to come:', await page.evaluate(() => [...game.arrivals.assets.later].join(' ')))
      await over(page, [0, 0], 12)
      await home(page)
    })
  },
  /** The desert, with its temple and its worms. */
  async soakSand(t) {
    const { page } = t
    await page.addInitScript(() => (window.late = true))
    await open(page, 'desert')
    await rounds(t, async n => {
      await begin(page)
      await wait(400)
      await windows(t, n)
      await over(page, [116, 540], 10)
      await page.waitForFunction(() => !game.world.lacking, null, { timeout: 40_000 })
      await over(page, [300, 200], 14, 4000)
      await over(page, [0, 0], 12)
      await home(page)
    })
  },
  /** One match after another in the arena. */
  async soakBattle(t) {
    const { page, log } = t
    await open(page, 'training-ground')
    await rounds(t, async () => {
      await begin(page)
      await wait(400)
      await page.keyboard.press('Enter')
      await wait(500)
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => game.sim.battle.phase === 'wave')
      const foes = await page.evaluate(() => {
        const b = game.sim.battle
        for (const id of ['runt', 'goblin', 'archer', 'brute', 'shaman', 'bat', 'ogre', 'troll'])
          for (let i = 0; i < 3; i++)
            b.spawn(id, game.eye.clone().set(-9 + i * 7, game.sim.terrain.heightAt(0, -14), -14))
        return b.foes.length
      })
      await wait(12_000)
      const left = await page.evaluate(() => game.sim.battle.foes.length)
      log('note', `${foes} foes, and ${left} after the fight`)
      await page.evaluate(() => game.endMatch())
      await wait(500)
      await home(page)
    })
  },
  /** One siege after another. */
  async soakSiege(t) {
    const { page, log } = t
    await open(page, 'siege-isles')
    await rounds(t, async () => {
      await begin(page)
      await wait(400)
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => game.sim.match.phase === 'build')
      await wait(6000)
      // The rest of the building time, and well into the firing.
      await page.evaluate(() => {
        for (let i = 0; i < 200 * 120 && game.sim.match.phase === 'build'; i++) game.sim.step()
      })
      await wait(15_000)
      log('note', await page.evaluate(() => `${game.sim.match.phase}, ${game.sim.build.parts.size} pieces`))
      await page.evaluate(() => game.endMatch())
      await wait(500)
      await home(page)
    })
  },
  /** A friend who comes, builds, dresses and goes, and then comes again. Read at the host's, once nobody else is there. */
  async soakGuests(t) {
    const { page, log } = t
    await open(page, 'island')
    await share(page)
    await page.click('text=Open my island')
    await page.waitForFunction(() => !!document.querySelector('.invite input')?.value)
    const link = await page.inputValue('.invite input')
    await page.evaluate(() => game.start())
    await rounds(t, async () => {
      const two = await page.context().newPage()
      await two.goto(link)
      await ready(two)
      await begin(two)
      await page.waitForFunction(() => game.sim.others.size === 1)
      await wait(600)
      const no = await two.evaluate(async () => {
        const { sim } = game,
          at = sim.character.pos,
          floor = sim.terrain.heightAt(-8, 5),
          why = [],
          ask = act => new Promise(done => game.together.do(act, no => done(no && why.push(no))))
        sim.character.teleport(at.clone().set(-8, floor + 0.1, 5))
        await new Promise(done => setTimeout(done, 400))
        const old = new Set(sim.build.parts.keys())
        for (let n = 0; n < 40; n++) {
          const pos = [(-34 + (n % 10) * 2) * 0.35, floor, (24 + Math.floor(n / 10) * 2) * 0.35]
          await ask({ do: 'place', def: 'brick-2x2', color: n % 12, pos, quat: [0, 0, 0, 1], group: 0, clip: null })
        }
        await new Promise(done => setTimeout(done, 400))
        const made = [...sim.build.parts.keys()].filter(id => !old.has(id))
        for (const id of made) await ask({ do: 'remove', id })
        return [made.length, ...new Set(why)]
      })
      // Rocks and bushes are in the way of some.
      if (no[0] < 20) log('WRONG', 'the friend built and was told', JSON.stringify(no))
      await wait(500)
      await two.close()
      await page.waitForFunction(() => !game.sim.others.size, null, { timeout: 20_000 })
      await wait(1500)
    })
  },
  /** Round three islands and back. Each is a page of its own, and the one before must leave nothing behind. */
  async soakTour(t) {
    const { page } = t
    await open(page, 'island')
    await rounds(t, async () => {
      for (const world of ['desert', 'training-ground', 'island']) {
        await begin(page)
        await wait(700)
        await home(page)
        await travel(page, world)
      }
      await frames(page, 30)
    })
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
SCENES.soak.long = 10
SCENES.soakSand.long = 8
SCENES.soakBattle.long = 8
SCENES.soakSiege.long = 10
SCENES.soakGuests.long = 10
SCENES.soakTour.long = 8
