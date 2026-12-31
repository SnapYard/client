// A destination starts as it looks from afar. Its detailed models and its light come after the start, and here they are held
// back until somebody stands in front of it, to see what that is like and what happens when they come. And when they are asked
// for at all: not while the main menu shows, and not in the first moments in the world, unless somebody is there by then.
import { frames, open, plainPath, rush, travel, wait } from './help.mjs'

const tell =
  log =>
  (ok, what, s = '') =>
    log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
/** Whether a file is of a pack that comes later: its models or its light, and not what it looks like from afar. */
const ofPack = pack => file => file === `${pack}.glb` || (file.startsWith(`${pack}-`) && file.endsWith('.light'))
/** Every other scene has what comes later fetched as soon as the game is there (`eager` in play.mjs). These keep the game's own pace. */
const ownPace = page => page.addInitScript(() => (window.late = true))
/** Seconds of the calm start that are left, which the game keeps to itself. */
const calmLeft = page => page.evaluate(() => game.arrivals.calm)
/** How things stand. `keys` are the models that were waiting at the start. */
const state = (page, keys = []) =>
  page.evaluate(keys => {
    const { arrivals, world } = game,
      { assets } = arrivals,
      note = document.querySelector('.toast'),
      { batches } = world.coast
    return {
      later: [...assets.later],
      waiting: arrivals.waiting,
      lacking: world.lacking,
      waits: world.coast.waits.size,
      full: [...batches.values()].filter(b => b.full).length,
      drawnFull: keys.filter(k => batches.get(k).full?.meshes.some(m => m.visible && m.count > 0)).length,
      lit: [...assets.baked.keys()],
      stone: [...world.own.keys()].length,
      doors: world.doors.slabs.map(s => s.slab.children.length),
      air: +world.air.uniforms.uAirOn.value.toFixed(2),
      note: note && !note.hidden ? note.textContent : '',
    }
  }, keys)
/** Puts the camera somewhere, looking at a point. With `up`, so many meters over the ground there. */
async function from(page, [x, y, z], to, up) {
  await page.evaluate(
    ([x, y, z, [tx, ty, tz], up]) => {
      const high = up === null ? y : game.sim.terrain.heightAt(x, z) + up
      game.sim.terrain.ensure(x, z, 50)
      game.fly = game.eye.clone().set(x, high, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - high, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
    },
    [x, y, z, to, up ?? null],
  )
  await rush(page, 1500)
  await wait(350)
}
/** Stands the figure somewhere, facing a way. With no height, on the ground there. */
async function stand(page, [x, y, z], yaw, pitch = -0.08) {
  await page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const { sim } = game,
        c = sim.character
      game.fly = null
      sim.terrain.ensure(x, z, 50)
      c.teleport(c.pos.clone().set(x, y ?? sim.terrain.heightAt(x, z) + 0.2, z))
      c.yaw = game.yaw = yaw
      game.pitch = pitch
      game.view.looked = 1e9
    },
    [x, y, z, yaw, pitch],
  )
  await rush(page, 900)
  await wait(350)
}

/** One world, with the pack of its destination held back until somebody is there. */
async function late({ page, shot, log }, { island, pack, name, spot, yaw, far }) {
  const say = tell(log),
    asked = [],
    ofIt = () => asked.filter(ofPack(pack))
  await page.setViewportSize({ width: 1280, height: 720 })
  await ownPace(page)
  page.on('request', r => asked.push(plainPath(r.url())))
  let letGo
  const held = new Promise(done => (letGo = done))
  await page.route(
    url => plainPath(url.href) === `${pack}.glb`,
    async route => {
      await held
      await route.continue()
    },
  )
  await open(page, island)
  const keys = await page.evaluate(() => [...game.world.coast.waits]),
    start = await state(page)
  say(
    start.later.includes(pack) && start.waits > 0,
    `the island starts before the detailed models of ${name} have come`,
    start,
  )
  say(
    asked.includes(`${pack}-far.glb`),
    'what it looks like from afar came with the start',
    asked.filter(f => f.includes(pack)),
  )
  say(!start.lacking && !start.waiting && !start.note, 'nobody is told anything while nobody is there', start)
  // Nothing hurries while the menu shows: this is as long as it says.
  await wait(1500)
  say(!ofIt().length, 'nothing of it is asked for while the main menu shows', ofIt())
  await page.click('.go')
  await wait(400)
  await page.evaluate(() => game.setBuilding(false))
  say(!ofIt().length, 'nor in the first moments in the world, of somebody who is still far from it', ofIt())
  // From afar it looks as it always did.
  await from(page, far.eye, far.to, far.up)
  const left = await calmLeft(page)
  say(
    asked.includes(`${pack}.glb`) && ofIt().length > 1 && left > 0,
    'whoever is there before the calm start is over has it asked for at once, its light too',
    { left, asked: ofIt() },
  )
  const off = await state(page)
  say(!off.lacking && !off.note.startsWith('Loading'), 'nor from out there, where it looks as it always did', off)
  await shot('afar')
  await stand(page, spot, yaw)
  await page.waitForFunction(() => game.arrivals.waiting, null, { timeout: 10_000 }).catch(() => {})
  const there = await state(page, keys)
  say(
    there.lacking && there.waiting === name && there.note === `Loading ${name}…` && there.drawnFull === 0,
    'somebody who gets there first sees it as from afar, with a small note',
    there,
  )
  say(
    there.doors.every(n => n === 0) && !there.lit.length && there.air === 0,
    'its door and its light are still to come',
    there,
  )
  await shot('before')
  // The longest that one picture takes while the models come and are put in.
  await page.evaluate(() => {
    window.worst = 0
    let last = performance.now()
    const tick = now => {
      window.worst = Math.max(window.worst, now - last)
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.evaluate(() => {
    window.long = []
    new PerformanceObserver(l => window.long.push(...l.getEntries().map(e => Math.round(e.duration)))).observe({
      type: 'longtask',
    })
  })
  await page.waitForTimeout(600)
  const calm = await page.evaluate(() => Math.round(window.worst))
  await page.evaluate(() => (window.worst = 0))
  letGo()
  await page.waitForFunction(pack => !game.arrivals.assets.later.has(pack), pack, { timeout: 40_000 })
  await page.waitForTimeout(1200)
  const worst = await page.evaluate(() => Math.round(window.worst))
  await frames(page, 3)
  const here = await state(page, keys)
  say(
    !here.later.length && !here.lacking && !here.waiting && here.waits === 0 && here.drawnFull > 0,
    'when they come it is drawn in full, without anybody doing anything',
    here,
  )
  say(
    here.lit.includes(pack) && here.stone > 0 && here.air > 0 && here.doors.some(n => n > 0),
    'and its light and its door are there too',
    here,
  )
  // The next place may be fetched by now, far off as it is. Nobody is at it.
  say(
    !here.note.startsWith('Loading') || here.note === `Loading ${name}…`,
    'and no other place is said to be loading',
    here,
  )
  log('ok', 'the longest picture while they came, in milliseconds, and just before', JSON.stringify({ worst, calm }))
  log(
    'ok',
    'what held the page up for longer than 50 milliseconds meanwhile',
    JSON.stringify(await page.evaluate(() => window.long)),
  )
  await wait(2200)
  const after = await state(page)
  say(!after.note.startsWith('Loading') && !after.waiting, 'the note goes by itself', after)
  await shot('after')
  const again = asked.filter(f => f === `${pack}.glb`).length
  say(again === 1, 'the pack was fetched once', { again })
}

/**
 * Somebody who stays on Green Isle: when the models of its destinations are asked for, how often, and what becomes of that when
 * they choose another island at the main menu. The models are held back all the while, so that they are on their way throughout.
 */
async function unasked({ page, log }) {
  const say = tell(log),
    asked = [],
    dropped = [],
    /** The packs that come later, known once the game is there. Nothing of them is asked for before that. */
    packs = new Set(),
    ofAny = file => [...packs].some(pack => ofPack(pack)(file)),
    models = file => [...packs].some(pack => file === `${pack}.glb`)
  await ownPace(page)
  page.on('request', r => asked.push(plainPath(r.url())))
  page.on('requestfailed', r => dropped.push(plainPath(r.url())))
  await page.route(
    url => models(plainPath(url.href)),
    () => {},
  )
  await open(page, 'island')
  for (const pack of await page.evaluate(() => [...game.arrivals.assets.later])) packs.add(pack)
  // Nothing hurries while the menu shows: this is as long as it says.
  await wait(2500)
  say(
    packs.size > 0 && !asked.some(ofAny) && [...packs].every(pack => asked.includes(`${pack}-far.glb`)),
    'nothing of its destinations but how they look from afar is asked for while the main menu shows',
    { packs: [...packs], asked: asked.filter(ofAny) },
  )
  await page.click('.go')
  await wait(3000)
  const calm = await calmLeft(page)
  say(!asked.some(ofAny) && calm > 0, 'nor in the first moments in the world, of somebody who stands where they are', {
    calm,
    asked: asked.filter(ofAny),
  })
  const nearest = await page.evaluate(() => {
    const eye = game.stage.camera.position
    return game.arrivals.places
      .map(p => [p.pack, Math.hypot(p.x - eye.x, p.z - eye.z)])
      .sort((a, b) => a[1] - b[1])[0][0]
  })
  await wait(calm * 1000 + 1000)
  const first = asked.filter(models)
  say(
    first.length === 1 && first[0] === `${nearest}.glb` && asked.filter(ofPack(nearest)).length > 1,
    'then the nearest is, its models and its light, and no other, though nobody has gone anywhere',
    { nearest, asked: asked.filter(ofAny) },
  )
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => game.pause('home'))
    await wait(700)
    await page.click('.go')
    await wait(1200)
  }
  say(asked.filter(models).length === 1, 'out to the main menu and in again, twice: it is asked for once', {
    models: asked.filter(models),
  })
  await page.evaluate(() => game.pause('home'))
  await wait(300)
  const before = asked.length
  await travel(page, 'desert')
  await wait(2500)
  const next = asked.slice(before)
  say(
    dropped.includes(first[0]) && !next.some(ofAny),
    'another island from the main menu: what was on its way for this one is dropped, and not asked for from there',
    { dropped: dropped.filter(ofAny), next: next.filter(ofAny) },
  )
  say(
    next.includes('temple-far.glb') && !next.some(ofPack('temple')),
    'and nothing of the Sunstone Temple is asked for at that menu but how it looks from afar',
    next.filter(f => f.startsWith('temple')),
  )
}

export const SCENES = {
  /** The Cinder Forge on Volcano Island, from the quay beside the casting floor. */
  arrivals: o =>
    late(o, {
      island: 'island',
      pack: 'forge',
      name: 'Volcano Island',
      spot: [576.1 + 10.4, 1.54, 339.5 - 7.6],
      yaw: Math.atan2(10.4 - 12.6, -7.6 + 14.7),
      far: { eye: [576.1 - 170, 26, 339.5 + 150], to: [576.1, 10, 339.5] },
    }),
  /** The Sunstone Temple in the open sand, from its forecourt. */
  arrivalsSand: o =>
    late(o, {
      island: 'desert',
      pack: 'temple',
      name: 'Sunstone Temple',
      spot: [116.2, undefined, 580],
      yaw: Math.PI,
      far: { eye: [116.2, 0, 400], to: [116, 18, 590], up: 8 },
    }),
  /** The main menu of Green Isle, the first moments there, and the menu of another island after it. */
  arrivalsMenu: unasked,
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
