// A boat with nothing to float on is not launched, and its floats go under the deck from the pier. All by keys and the crosshair.
import { begin, frames, wait } from './help.mjs'

const press = async (page, key, ms = 0) => {
  await page.keyboard.press(key)
  await frames(page, 6)
  if (ms) await wait(ms)
}
/** Turns the view until the crosshair is on a place, as the mouse would. The camera goes around the figure, so it takes a few goes. */
async function aim(page, to) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate(([x, y, z]) => {
      const e = game.stage.camera.position,
        d = [x - e.x, y - e.y, z - e.z]
      game.yaw = Math.atan2(-d[0], -d[2])
      game.pitch = Math.asin(d[1] / Math.hypot(...d))
      game.view.looked = 1e9
    }, to)
    await frames(page, 4)
  }
}
/** Walks or swims to a place with W, looking where it goes. */
async function go(page, x, z, near = 0.45) {
  for (let i = 0; i < 90; i++) {
    const far = await page.evaluate(
      ([x, z]) => {
        const p = game.sim.character.pos
        game.yaw = Math.atan2(p.x - x, p.z - z)
        game.pitch = -0.3
        game.view.looked = 1e9
        return Math.hypot(x - p.x, z - p.z)
      },
      [x, z],
    )
    if (far < near) return true
    await frames(page, 2)
    await page.keyboard.down('w')
    await wait(Math.max(50, Math.min(500, far * 110)))
    await page.keyboard.up('w')
    await frames(page, 3)
  }
  return false
}
/** What the game shows and holds: only read. Our boat is what has been built at the pier since `first`. */
const state = page =>
  page.evaluate(() => {
    const b = game.sim.build,
      s = game.builder.snap,
      pier = game.sim.terrain.piers[0],
      shown = q =>
        [...document.querySelectorAll(q)]
          .filter(e => e.offsetWidth && +getComputedStyle(e).opacity > 0.05)
          .map(e => e.innerText.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join(' | ')
    return {
      boat: [...b.parts.values()]
        .filter(p => p.id >= window.first)
        .map(p => ({ id: p.def.id, mass: p.def.mass, at: b.worldPose(p.links[0]).pos.toArray() }))
        .filter(p => Math.hypot(p.at[0] - pier.x, p.at[2] - pier.z) < 14),
      lit: game.builder.aim?.link?.part.def.id ?? null,
      held: game.toolbox.held?.id ?? null,
      ghost: s && { ok: s.valid, why: s.reason, at: s.world.pos.toArray() },
      toast: shown('.toast'),
      prompts: shown('.prompts'),
      swimming: game.sim.character.swimming,
      me: game.sim.character.pos.toArray(),
    }
  })
const count = (s, id) => s.boat.filter(p => p.id === id).length
const at = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export async function harborFloats({ page, shot, log }) {
  const say = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
  await begin(page)
  await press(page, 'm')
  await press(page, 'v', 500)
  await page.evaluate(() => {
    window.first = game.sim.build.nextId
  })
  await press(page, 'h', 600)
  let s = await state(page)
  const deck = s.boat.find(p => p.id === 'boat-deck')?.at,
    pier = await page.evaluate(() => (({ x, y, z }) => ({ x, y, z }))(game.sim.terrain.piers[0]))
  say(deck && count(s, 'pontoon-2x14') === 2 && count(s, 'jack') === 1, 'H stands a raft on its jack in the berth')
  // Which side of the pier the berth is on, and the long edges of the deck: the near one and the far one.
  const side = Math.sign(deck[2] - pier.z),
    near = deck[2] - side * 1.4,
    far = deck[2] + side * 1.4,
    under = deck[1] - 0.35,
    beside = pier.z + side * 1.25
  /** Points at a pontoon and takes it off with X. */
  const strip = async (z, what) => {
    let lit = null
    for (const dx of [1.3, 1.9, 0.8, -1.3]) {
      await aim(page, [deck[0] + dx, under, z])
      lit = (await state(page)).lit
      if (lit === 'pontoon-2x14') break
    }
    await press(page, 'x', 200)
    s = await state(page)
    const left = count(s, 'pontoon-2x14')
    say(left === (what === 'near' ? 1 : 0), `X with the crosshair on the ${what} float (${lit}) leaves ${left}`)
  }
  const to = async (x, z, within) => {
    if (!(await go(page, x, z, within))) log('WRONG', `did not get to ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
  await to(deck[0] + 1, beside)
  await strip(near, 'near')
  // The far one cannot be seen from the pier: off the side of it into the water, and around the bow.
  const bow = deck[0] + 4.3,
    off = far + side * 2.4
  await to(bow, beside)
  await to(bow, near - side * 0.4, 0.6)
  await to(bow, off, 0.7)
  await to(deck[0] + 1.3, off, 0.7)
  await strip(far, 'far')
  await to(bow, off, 0.7)
  await to(bow, near - side * 0.4, 0.7)
  await to(deck[0] + 1.5, near - side * 0.9, 0.7)
  s = await state(page)
  say(s.swimming && /Climb onto pier/.test(s.prompts), 'swum back to the pier:', s.prompts)
  await press(page, 'f', 1200)
  await to(deck[0] + 1, beside)
  if ((await state(page)).held) await press(page, 'Escape')
  // A deck, a seat, a motor and rudders, and nothing under them.
  await aim(page, [deck[0] + 1.5, deck[1] + 0.14, deck[2]])
  s = await state(page)
  say(/Launch boat/.test(s.prompts), 'on the pier, hands empty, the row of keys:', s.prompts)
  await press(page, 'f', 400)
  s = await state(page)
  await shot('refused')
  const weight = Math.ceil(s.boat.reduce((kg, p) => kg + (p.id === 'jack' ? 0 : p.mass), 0))
  say(s.toast.includes(`Not enough floats: they carry 0 of ${weight} kg`), 'F with nothing to float on says:', s.toast)
  say(count(s, 'jack') === 1 && !(await page.evaluate(() => !!game.driver.machine)), 'and it stays on its jack')
  // Floats, from the pier: pointed at the side edge of the deck, then at its top over the far edge.
  await press(page, 'Tab', 200)
  await page.fill('.find input', 'pontoon 2x14')
  await wait(250)
  await press(page, 'Enter', 250)
  const hung = z => [deck[0], deck[1] - 0.7, z]
  const put = async (what, to, want) => {
    await aim(page, to)
    await wait(200)
    s = await state(page)
    const n = count(s, 'pontoon-2x14')
    say(
      s.ghost?.ok && at(s.ghost.at, want) < 0.02,
      `a pontoon pointed at ${what}: on ${s.lit},`,
      s.ghost
        ? `${s.ghost.ok ? 'green' : `red, ${s.ghost.why}`}, ${at(s.ghost.at, want).toFixed(2)} m from under it`
        : '',
    )
    await shot(what.replace(/\W+/g, '-'))
    await page.mouse.click(720, 300)
    await frames(page, 6)
    s = await state(page)
    say(count(s, 'pontoon-2x14') === n + 1, `a click puts it there: ${count(s, 'pontoon-2x14')} pontoons`)
  }
  await put('the side edge of the deck', [deck[0] + 1.5, deck[1] + 0.07, near], hung(deck[2] - side * 1.05))
  // Over the jack there is no room, and it says so under the deck.
  await aim(page, [deck[0] + 1.5, deck[1] + 0.14, deck[2] + side * 0.1])
  await wait(200)
  s = await state(page)
  say(
    s.ghost && !s.ghost.ok && s.ghost.why === 'Something is in the way' && s.ghost.at[1] < deck[1] - 0.6,
    'pointed at the top over the jack:',
    JSON.stringify(s.ghost),
  )
  await put(
    'the top of the deck by its far edge',
    [deck[0] + 1.5, deck[1] + 0.14, far - side * 0.3],
    hung(deck[2] + side * 1.05),
  )
  await press(page, 'Escape')
  await aim(page, [deck[0] + 1.5, deck[1] + 0.14, deck[2]])
  await press(page, 'f', 300)
  s = await state(page)
  say(/Boat launched/.test(s.toast), 'F with two floats under it says:', s.toast)
  await page.waitForFunction(() => game.driver.machine?.marine.length, undefined, { timeout: 4800 })
  await wait(2500)
  const ride = () =>
    page.evaluate(() => {
      const m = game.driver.machine,
        w = game.sim.build.worldPose(m.seat.links[0])
      return { y: w.pos.y, upright: game.eye.clone().set(0, 1, 0).applyQuaternion(w.quat).y, kmh: m.speed * 3.6 }
    })
  let r = await ride()
  await shot('afloat')
  say(
    r.upright > 0.97 && r.y > 0.4,
    `at the helm and afloat: seat ${r.y.toFixed(2)} m up, upright ${r.upright.toFixed(2)}`,
  )
  await page.keyboard.down('w')
  let least = 1
  for (let i = 0; i < 6; i++) {
    await wait(500)
    r = await ride()
    least = Math.min(least, r.upright)
  }
  await page.keyboard.up('w')
  await shot('away')
  say(
    least > 0.9 && r.kmh > 30,
    `W for three seconds: ${r.kmh.toFixed(0)} km/h, never less upright than ${least.toFixed(2)}`,
  )
}

export const SCENES = { harborFloats }
