// The hoist of the great shutter, played by its keys: C on the rail gives a lifting piece, a click sets it, X takes it
// off, and F at the lever tries what is there. Three wrong tries and the right one, and then the Windhover is taken out.
import { begin, frames, wait } from './help.mjs'
import { phone, TALL } from './phone-help.mjs'

/** Where Kestrel Rock stands, and the floor of its hall. */
const AT = [469, -357],
  FLOOR = 5.74
const KEY = 'kestrel-rock/great-shutter',
  BIG = 'balloon',
  STONE = 'windhover-core-small'
/** How many seconds after the lever each wrong try is at its most. */
const MOST = { short: 0.9, over: 0.6, tilt: 1.2 }
/** Where the pictures are taken from, and what they look at: close by the rail, and all of the shutter. */
const CLOSE = [
    [13.3, FLOOR + 2.3, -56.2],
    [10.6, FLOOR + 1.5, -60.6],
  ],
  WIDE = [
    [10.5, FLOOR + 3.2, -45.5],
    [10.5, FLOOR + 3.6, -61.6],
  ],
  // Up where the rail hangs once the shutter is raised.
  HIGH = [
    [14.2, FLOOR + 7.6, -54.6],
    [10.6, FLOOR + 10.2, -60.2],
  ]

/** The rail as the game has it: where its studs are, what is on it, and what the lever last did. */
const rig = page =>
  page.evaluate(key => {
    const h = game.sim.puzzles.hoists.of(key),
      r = h.rig
    return {
      studs: r.studs.map(v => v.toArray()),
      lever: r.lever.toArray(),
      on: r.on.map(o => `${o.id}@${o.at}`).join(' '),
      spots: r.on.map(o => [o.id, o.at, o.pos.toArray()]),
      lift: r.lift,
      left: r.left,
      did: r.play?.outcome ?? '',
      solved: h.solved,
      door: r.door.open,
      kept: [...game.sim.build.parts.values()].filter(p => p.kept).length,
      held: game.toolbox.held?.id ?? '',
    }
  }, KEY)
/** What the page says: the read-out of the hoist, the line by the crosshair, the row of keys and what is said at the top. */
const says = page =>
  page.evaluate(() => {
    const text = q => {
      const e = document.querySelector(q)
      return e && !e.hidden && e.offsetParent ? e.textContent.replace(/\s+/g, ' ').trim() : ''
    }
    return {
      card: [...document.querySelectorAll('.hoist:not([hidden]) > *')]
        .filter(e => !e.hidden)
        .map(e => [...e.children].map(c => c.textContent.trim()).join(' · '))
        .join(' | '),
      why: text('.why'),
      toast: text('.toast'),
      keys: [...document.querySelectorAll('.prompts > *')].map(e => e.textContent.trim()).join(' | '),
    }
  })
/** Stands the figure somewhere on the rock, facing a point. */
const stand = async (page, [x, z], [tx, tz]) => {
  await page.evaluate(
    ([x, y, z, tx, tz]) => {
      const c = game.sim.character
      game.fly = null
      game.sim.terrain.ensure(x, z, 60)
      c.teleport(c.pos.clone().set(x, y + 0.1, z))
      c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = -0.1
    },
    [AT[0] + x, FLOOR, AT[1] + z, AT[0] + tx, AT[1] + tz],
  )
  await wait(500)
}
/** Lets the game go on until so many seconds after the lever was last pulled. */
async function until(page, seconds) {
  const left = await page.evaluate(
    ([key, seconds]) => {
      const p = game.sim.puzzles.hoists.of(key).rig.play
      return p ? seconds - (game.sim.time - p.at) : 0
    },
    [KEY, seconds],
  )
  if (left > 0) await wait(left * 1000)
}
/**
 * A picture from somewhere else than behind the figure. A wrong try is over in a moment and a picture takes a while, so
 * `held` keeps what the lever did at so many seconds for it: only for the picture, and the try then ends that much later.
 */
async function view(page, shot, name, [eye, to], held) {
  const look = () =>
    page.evaluate(
      ([[x, y, z], [tx, ty, tz], [ax, az], key, held]) => {
        game.fly = game.eye.clone().set(ax + x, y, az + z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
        game.view.looked = 1e9
        const play = game.sim.puzzles.hoists.of(key).rig.play
        if (play && held) play.at = game.sim.time - held
      },
      [eye, to, AT, KEY, held],
    )
  await look()
  await frames(page, 4)
  await look()
  await frames(page, 1)
  await shot(name)
  await page.evaluate(() => (game.fly = null))
}
/** Turns the crosshair on to a point of the world. The camera goes around the figure, so it looks until that is still. */
async function aim(page, to) {
  for (let i = 0; i < 24; i++) {
    const turned = await page.evaluate(([x, y, z]) => {
      const e = game.eye,
        yaw = Math.atan2(e.x - x, e.z - z),
        pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)),
        turned = Math.hypot(Math.sin(yaw - game.yaw) * Math.cos(pitch), pitch - game.pitch)
      game.yaw = yaw
      game.pitch = pitch
      game.view.looked = 1e9
      return turned
    }, to)
    await frames(page, 3)
    if (i && turned < 0.002) break
  }
}

export async function skyworksHoist({ page, shot, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, typeof s === 'string' ? s : JSON.stringify(s))
  await page.setViewportSize({ width: 1280, height: 720 })
  await begin(page)
  await page.evaluate(() => game.setBuilding(false))
  await stand(page, [11, -57.4], [11, -60])
  await wait(2500)
  const { studs, lever } = await rig(page),
    // The top of the rail over a stud, or between two of them, and the side of it that a builder sees.
    top = n => [studs[0][0] + (n - 1) * 0.35, studs[0][1], studs[0][2]],
    front = n => [studs[0][0] + (n - 1) * 0.35, studs[0][1] - 0.07, studs[0][2] + 0.175]
  let s = await says(page)
  say(
    s.card.includes('Great shutter') && s.card.includes('weighs 1900 kg') && s.card.includes('1900 kg short'),
    'beside its rail the read-out says what it weighs and that nothing lifts it yet',
    s.card,
  )
  await page.keyboard.press('b')
  await wait(400)
  await aim(page, top(9))
  s = await says(page)
  say(s.keys.includes('Get a large balloon'), 'pointing at the rail, C is offered for its first lifting piece', s.keys)
  await shot('card')

  /** C on the rail, again and again, until this kind is in hand. */
  const take = async id => {
    for (let n = 0; n < 4 && (await rig(page)).held !== id; n++) {
      await page.keyboard.press('c')
      await frames(page, 4)
    }
    say((await rig(page)).held === id, `C on the rail gives ${id}`, (await rig(page)).held)
  }
  /** Points at a place on the rail and clicks. */
  const put = async (id, to, want) => {
    await aim(page, top(9))
    await take(id)
    await aim(page, to)
    const snap = await page.evaluate(() => game.builder.snap && [game.builder.snap.valid, game.builder.snap.reason])
    await page.mouse.click(640, 360)
    await wait(350)
    const now = await rig(page)
    say(now.on.includes(want), `a click sets ${want}`, { snap, on: now.on })
  }
  /** Points at a piece that is on the rail and presses X. */
  const off = async (id, at) => {
    const spot = (await rig(page)).spots.find(o => o[0] === id && o[1] === at)
    if (!spot) return say(false, `${id}@${at} is on the rail to take off`)
    const [x, y, z] = spot[2]
    await aim(page, [x, y + (id === STONE ? 0.14 : 0.25), z + 0.3])
    await page.keyboard.press('x')
    await wait(350)
    const now = await rig(page)
    say(!now.on.includes(`${id}@${at}`), `X takes ${id}@${at} off, back into the tray`, now.left)
  }
  /** Goes to the lever and presses F. */
  const pull = async (want, read) => {
    await stand(page, [lever[0] - AT[0] + 0.2, lever[2] - AT[1] + 1.1], [lever[0] - AT[0], lever[2] - AT[1]])
    await aim(page, [lever[0], lever[1] + 0.9, lever[2]])
    let s = await says(page)
    say(s.keys.includes('Pull the lever'), 'at the lever, F is offered', s.keys)
    say(
      read.every(t => s.card.includes(t)),
      `the read-out says ${read.join(', ')}`,
      s.card,
    )
    await page.keyboard.press('f')
    await frames(page, 4)
    const now = await rig(page)
    say(now.did === want, `F does: ${want}`, now.did)
    s = await says(page)
    return { now, toast: s.toast }
  }
  /** A wrong try: it plays, says what was wrong, and leaves everything as it was. */
  const wrong = async (want, read, told) => {
    const before = await rig(page),
      { toast } = await pull(want, read)
    say(toast === told, `and says "${told}"`, toast)
    await until(page, MOST[want])
    await view(page, shot, want, CLOSE, MOST[want])
    if (want === 'tilt') await view(page, shot, 'tilt-wide', WIDE, MOST[want])
    await until(page, 3.2)
    const after = await rig(page)
    say(
      !after.solved && after.door === 0 && after.on === before.on && after.kept === before.kept,
      `${want}: nothing has changed, and the shutter is shut`,
      after.on,
    )
    await stand(page, [11, -57.4], [11, -60])
  }

  // Too little: a balloon and a lift stone.
  await put(BIG, top(1.5), 'balloon@1.5')
  s = await says(page)
  say(s.keys.includes('Get a small balloon'), 'with one in hand, C on the rail gives the next kind', s.keys)
  await put(STONE, front(3.5), 'windhover-core-small@3.5')
  await wrong('short', ['1416 kg lift', '484 kg short'], 'Too little lift: 484 kg short')
  // Too much: the stone gives way to the second balloon, and goes on further along.
  await off(STONE, 3.5)
  await put(BIG, top(3.5), 'balloon@3.5')
  say(
    (await rig(page)).held !== BIG,
    'the last balloon of the tray leaves the hand for the next kind',
    (await rig(page)).held,
  )
  await put(STONE, front(7.5), 'windhover-core-small@7.5')
  await wrong('over', ['2333 kg lift', '283 kg too many'], 'Too much lift: 283 kg too many')
  // Enough, and too far left.
  await off(BIG, 3.5)
  await put(STONE, front(3.5), 'windhover-core-small@3.5')
  say(
    (await rig(page)).held === BIG,
    'the last lift stone leaves the hand for a kind that the tray still has',
    (await rig(page)).held,
  )
  await wrong(
    'tilt',
    ['1915 kg lift', 'Enough lift', '0.4 studs too far left'],
    'Out of balance: 0.4 studs too far left',
  )
  // The right one.
  await off(BIG, 1.5)
  await off(STONE, 3.5)
  await put(STONE, front(1.5), 'windhover-core-small@1.5')
  await put(BIG, top(3.5), 'balloon@3.5')
  await shot('level')
  const before = await rig(page),
    { now } = await pull('up', ['1915 kg lift', 'Enough lift', 'Level'])
  say(
    now.solved && now.kept === before.kept - 7,
    'it is solved, and its rail has left the world with what lifted it',
    now,
  )
  s = await says(page)
  say(!s.card, 'the read-out has gone', s.card)
  await until(page, 2.5)
  await view(page, shot, 'up-close', CLOSE)
  await until(page, 5)
  await view(page, shot, 'up', WIDE)
  await until(page, 11.9)
  await view(page, shot, 'let-go', HIGH)
  await until(page, 15.5)
  await view(page, shot, 'raised', WIDE)
  await view(page, shot, 'raised-rail', HIGH)
  say((await rig(page)).door === 1, 'the shutter is all the way up')
  say((await says(page)).keys.includes('Pull the lever') === false, 'and its lever is done with')

  // Under it to the Windhover, and out with her.
  await page.keyboard.press('b')
  await stand(page, [10.5, -63.9], [10.5, -72])
  await wait(1500)
  s = await says(page)
  say(s.keys.includes('Take the Windhover'), 'F Take the Windhover is offered', s.keys)
  await page.keyboard.press('f')
  const sits = await page
    .waitForFunction(() => game.driver.machine && game.sim.character.seat, null, { timeout: 15_000 })
    .then(
      () => true,
      () => false,
    )
  say(sits, 'F takes her, and the figure is in her seat')
  const ship = () =>
    page.evaluate(z => {
      const m = game.driver.machine
      return m && { parts: m.parts.size, z: +(game.sim.build.worldPose(m.seat.links[0]).pos.z - z).toFixed(1) }
    }, AT[1])
  const was = await ship()
  await page.keyboard.down('w')
  await wait(5000)
  await page.keyboard.up('w')
  const out = await ship()
  say(out && out.z > -56 && out.parts === was.parts, 'W slides her out under the shutter, whole', { was, out })
  await shot('out')

  // On a phone held upright: the read-out is clear of everything that a finger presses.
  const t = await phone(page, log, 'island', TALL),
    { p } = t
  await p.tap('.go')
  await wait(500)
  await stand(p, [11, -57.4], [11, -60])
  await wait(2500)
  const room = () =>
    p.evaluate(() => {
      const card = document.querySelector('.hoist:not([hidden])')?.getBoundingClientRect(),
        out = []
      if (!card) return ['the read-out is not shown']
      if (card.left < 0 || card.right > innerWidth || card.top < 0) out.push('the read-out is off the screen')
      for (const q of ['.tools .round', '.pads .pad', '.sailing', '.toast', '.board button', '.board .tell', '.slot'])
        for (const e of document.querySelectorAll(q)) {
          const b = e.getBoundingClientRect()
          if (!e.offsetParent || !b.width || getComputedStyle(e).opacity === '0') continue
          if (b.left < card.right && b.right > card.left && b.top < card.bottom && b.bottom > card.top)
            out.push(`it lies over ${q}: ${e.textContent.trim().slice(0, 24)}`)
        }
      return out
    })
  let bad = await room()
  t.say(!bad.length, 'on a phone the read-out is clear of the sound buttons, the way to the keeper and the pads', bad)
  await t.shot('hoist-card')
  await stand(p, [lever[0] - AT[0] + 0.2, lever[2] - AT[1] + 1.1], [lever[0] - AT[0], lever[2] - AT[1]])
  await wait(600)
  const chip = await p.evaluate(() =>
    [...document.querySelectorAll('.pads .pad')].filter(e => e.offsetParent).map(e => e.textContent.trim()),
  )
  t.say(
    chip.some(c => c.includes('Pull the lever')),
    'and its lever is a button',
    chip,
  )
  bad = await room()
  t.say(!bad.length, 'which the read-out leaves alone', bad)
  await t.shot('hoist-lever')
  // Building with fingers: under the row of sides.
  await stand(p, [11, -57.4], [11, -60])
  await t.press('.pad.KeyB')
  await wait(600)
  bad = await room()
  t.say(!bad.length, 'building with fingers, it is clear of the buttons of the workbench', bad)
  const tell = await p.evaluate(() => document.querySelector('.board .tell:not([hidden])')?.textContent ?? '')
  t.say(
    tell === 'Copy, then the rail, gives a lifting piece',
    'and the workbench says where the pieces come from',
    tell,
  )
  await t.shot('hoist-board')
}
