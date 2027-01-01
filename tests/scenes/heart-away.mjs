// A host who switches tabs to send an invitation keeps the crew playing.
// Headless Chrome draws background pages, so stop both sets of animation
// frames explicitly. The game's own worker still drives the hidden window.
import assert from 'node:assert/strict'
import { dock, inside, join, launch, returnTogether } from './lost-heart.mjs'

function hide() {
  const original = window.requestAnimationFrame
  const queue = []
  window.requestAnimationFrame = run => queue.push(run)
  Object.defineProperty(document, 'hidden', { value: true, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
  window.resumeDrawing = () => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    window.requestAnimationFrame = original
    queue.forEach(f => original(f))
    delete window.resumeDrawing
  }
}

async function heartAway({ page, log }) {
  const link = await launch(page),
    guest = await page.context().newPage()
  await join(guest, link, log)
  await page.waitForFunction(() => game.sim.others.size === 1)
  await dock(page)
  await page.keyboard.press('f')
  const [owner, friend] = await Promise.all([inside(page, 0), inside(guest, 1)])
  await friend.waitForFunction(() => window.lab.me?.walker?.p && window.lab.state.t > 0.8)
  await owner.evaluate(hide)
  await page.evaluate(hide)
  const begin = await friend.evaluate(() => ({ t: window.lab.state.t, ...window.lab.me.walker.p }))
  try {
    await guest.keyboard.down('w')
    await friend.waitForFunction(
      p => {
        const { me, state } = window.lab
        return state.t > p.t + 1 && Math.hypot(me.walker.p.x - p.x, me.walker.p.z - p.z) > 1
      },
      begin,
      { timeout: 4800 },
    )
    const end = await friend.evaluate(() => window.lab.state.t)
    log('ok', 'guest could walk while the owner had no animation frames', end - begin.t)
  } finally {
    await guest.keyboard.up('w')
    await page.evaluate(() => window.resumeDrawing())
    await owner.evaluate(() => window.resumeDrawing())
  }
  await owner.waitForFunction(t => window.lab.state.t > t + 1, begin.t)
  assert.equal(await owner.evaluate(() => window.lab.link.info.visitors.length), 1)
  await returnTogether(owner, [page, guest])
  log('ok', 'the crew returned with the same owner')
}
heartAway.long = 2
export const SCENES = { heartAway }
