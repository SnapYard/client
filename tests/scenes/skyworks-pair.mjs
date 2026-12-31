// Two players at one hoist of Kestrel Rock. The one who came by the link hangs lift on the crate's rail and pulls its lever: from
// too far off, then with too little on it, then with enough. Both see the same rail, the same try and the same crate go up.
import { colorIndex, PART_BY_ID } from '../../src/core/catalog.ts'
import { DESTINATIONS } from '../../src/core/destination.ts'
import { solve } from '../../src/core/puzzles/hoist.ts'
import { makeRig, poseOn } from '../../src/core/puzzles/rig.ts'
import { closePages, share, wait } from './help.mjs'

const ROCK = DESTINATIONS.find(d => d.id === 'kestrel-rock'),
  SPEC = ROCK.puzzles.find(p => p.id === 'test-crate'),
  KEY = `${ROCK.id}/${SPEC.id}`,
  FLOOR = 5.74

/** The rail as one of the two has it, and what their screen says of it. */
const rail = page =>
  page.evaluate(key => {
    const h = game.sim.puzzles.hoists.of(key),
      r = h.rig
    return {
      on: r.on
        .map(o => `${o.id}@${o.at}`)
        .sort()
        .join(' '),
      did: r.play?.outcome ?? '',
      solved: h.solved,
      door: +r.door.open.toFixed(2),
      lever: r.lever.toArray(),
      held: game.toolbox.held?.id ?? '',
      card: [...document.querySelectorAll('.hoist:not([hidden]) > *')]
        .filter(e => !e.hidden)
        .map(e => e.textContent.replace(/\s+/g, ' ').trim())
        .join(' | '),
    }
  }, KEY)
/** Stands a figure somewhere in the world, on the floor of the hall, facing a point. */
const stand = (page, [x, z], [tx, tz]) =>
  page.evaluate(
    ([x, y, z, tx, tz]) => {
      const c = game.sim.character
      game.fly = null
      game.sim.terrain.ensure(x, z, 60)
      c.teleport(c.pos.clone().set(x, y + 0.1, z))
      c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = -0.1
    },
    [x, FLOOR, z, tx, tz],
  )
/** Asks for something as the game's own keys do. Whoever's world it is says why not, or nothing. */
const ask = (page, act) =>
  page.evaluate(
    act =>
      new Promise(done => {
        game.together.do(act, why => done(why))
        setTimeout(() => done('no answer in six seconds'), 6000)
      }),
    act,
  )
/** Waits until both have the same thing to say of the rail, and says what each has. */
async function agree(both, what, seconds = 8) {
  let seen = []
  for (let n = 0; n < seconds * 4; n++) {
    seen = await Promise.all(both.map(rail))
    if (seen.every(what)) break
    await wait(250)
  }
  return seen
}

export const SCENES = {
  async skyworksPair({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, typeof s === 'string' ? s : JSON.stringify(s))
    await share(page)
    await page.click('text=Open my island')
    const link = await page.inputValue('.invite input'),
      guest = await page.context().newPage()
    await guest.goto(link)
    await guest.waitForFunction(() => window.game?.sim.others.size && !document.querySelector('.go').disabled, null, {
      timeout: 20_000,
    })
    await closePages(page)
    await page.click('.go')
    await guest.click('.go')
    const both = [page, guest],
      rig = makeRig('', SPEC, ...ROCK.at, [], () => 0),
      pieces = (solve(SPEC).first ?? []).map(({ id, at }) => {
        const { pos, quat } = poseOn(rig, PART_BY_ID.get(id), at)
        return {
          do: 'place',
          group: 0,
          clip: null,
          def: id,
          color: colorIndex('Red'),
          pos: pos.toArray(),
          quat: quat.toArray(),
        }
      }),
      // Out from the rail is where a builder stands: a stride from the lever, five from it, and before the middle of the rail.
      off = (v, by) => [v.x + rig.out.x * by, v.z + rig.out.z * by],
      lever = off(rig.lever, 0),
      middle = off(rig.studs[Math.floor(rig.studs.length / 2)], 0),
      near = off(rig.lever, 1),
      far = off(rig.lever, 5.5)
    say(pieces.length > 1, `the crate's own tray has an answer of ${pieces.length} pieces`)
    await stand(page, off(rig.studs[0], 2.4), middle)
    await stand(guest, far, lever)
    await wait(1500)

    let why = await ask(guest, { do: 'pull', rig: KEY })
    say(why === 'That can’t be done from here', 'from five meters off the lever is not the guest’s to pull:', why)

    await stand(guest, near, lever)
    await wait(900)
    why = await ask(guest, pieces[0])
    let seen = await agree(both, s => s.on.split(' ').filter(Boolean).length === 1)
    say(!why && seen[0].on && seen[0].on === seen[1].on, 'the guest hangs one piece, and both have it on the rail', [
      why,
      ...seen.map(s => s.on),
    ])
    say(
      seen.every(s => /short/.test(s.card)) && seen[0].card === seen[1].card,
      'both read-outs say the same of it',
      seen.map(s => s.card),
    )

    why = await ask(guest, { do: 'pull', rig: KEY })
    seen = await agree(both, s => s.did === 'short')
    say(!why && seen.every(s => s.did === 'short' && !s.solved), 'the guest pulls the lever: too little, for both', [
      why,
      ...seen.map(s => s.did),
    ])
    await shot('short')
    // The try is played out before anything more may go on the rail.
    await wait(3500)

    for (const piece of pieces.slice(1)) {
      // The host hangs the rest, so that the rail is the work of both.
      why = await ask(page, piece)
      if (why) break
    }
    seen = await agree(both, s => s.on.split(' ').filter(Boolean).length === pieces.length)
    say(
      !why && seen[0].on === seen[1].on && seen[1].on.split(' ').length === pieces.length,
      'the host hangs the rest, and the guest has all of it',
      [why, ...seen.map(s => s.on)],
    )

    why = await ask(guest, { do: 'pull', rig: KEY })
    seen = await agree(both, s => s.solved && s.door > 0.99, 20)
    say(!why && seen.every(s => s.solved && s.door > 0.99), 'the guest pulls again: the crate is up for both', [
      why,
      ...seen.map(s => [s.did, s.solved, s.door]),
    ])
    await guest.bringToFront()
    await wait(600)
    await shot('up')
    // Its lifters let go, and nothing of them is left to either.
    seen = await agree(both, s => !s.on, 12)
    say(
      seen.every(s => !s.on),
      'its lifters have let go for both',
      seen.map(s => s.on),
    )
    why = await ask(guest, { do: 'pull', rig: KEY })
    say(why === 'It is up already', 'and the lever says so to the guest:', why)
    await guest.close()
  },
}
