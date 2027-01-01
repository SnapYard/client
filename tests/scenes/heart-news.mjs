// What a finished task brings: the news when the gate opens, and the bench at the task after it.
import assert from 'node:assert/strict'
import { frames, isReady, picture } from './help.mjs'
import { action, helpWithHabits } from './heart-studs.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'

const NEWS = ['New parts: Long leg and Weight', 'New size: Standard · Up to 40 pieces']
const news = room => room.locator('#crossing > span > span').allInnerTexts()
/** The gate is open: the owner is told what is new, and the friend is not. */
export async function told(owner, friend, shot) {
  await shot('success')
  assert.deepEqual(await news(owner), NEWS)
  assert.equal(await friend.isVisible('#crossing'), false)
}
/** What is marked as new on the bench, and the size that is chosen. */
const bench = room =>
  room.evaluate(() => ({
    fresh: [...document.querySelectorAll('#panel .new')].map(b => b.dataset.part ?? b.textContent),
    size: document.querySelector('#frameSizes [aria-pressed="true"]').textContent,
    unit: window.lab.link.info.bench.design.unit,
  }))
const atTwo = size => ({
  fresh: ['Standard', 'stride', 'ballast'],
  size,
  unit: size === 'Tiny' ? 0.135 : 0.28,
})
/** Build at the second task: on the new size until the player takes another, and then on that one. */
async function newSize(owner, shot) {
  const open = async () => {
    await action(owner, '#jack')
    await owner.waitForSelector('#frameSizes [aria-pressed="true"]')
  }
  await open()
  assert.deepEqual(await bench(owner), atTwo('Standard'))
  await owner.waitForTimeout(400)
  await shot('bench-two')
  await action(owner, '#cancel')
  await open()
  assert.deepEqual(await bench(owner), atTwo('Standard'), 'a look at the bench settles nothing')
  await action(owner, '#undo')
  await owner.waitForSelector('[data-frame="0"][aria-pressed="true"]')
  assert.deepEqual(await bench(owner), atTwo('Tiny'), 'Undo brings the old size back')
  await action(owner, '#cancel')
  await open()
  assert.deepEqual(await bench(owner), atTwo('Tiny'), 'and there it stays')
}
/** The bench at the second task on a computer, with a friend who gets the tools. */
export async function secondBench({ page, shot }, two, { owner, friend }, pass) {
  await page.setViewportSize({ width: 1440, height: 810 })
  await newSize(owner, shot)
  await pass(owner, friend)
  assert.deepEqual((await bench(friend)).fresh, atTwo().fresh, 'the marks belong to the tray, whoever builds')
  await picture(two, 'lostHeart-friend-two')
  await owner.click('#handover')
  await owner.waitForFunction(() => window.lab.link.info.bench.editor === 0)
  await owner.click('#cancel')
}
/** The map of a player alone: the way to begin again is on it, plainly a button, and all of it on the screen. */
async function beginAgain(room) {
  await room.tap('#chart')
  await room.waitForSelector('#modal[open] #runActions button')
  const seen = await room.evaluate(() => {
    const button = document.querySelector('#runActions button'),
      r = button.getBoundingClientRect(),
      m = document.getElementById('modal').getBoundingClientRect()
    return {
      words: button.textContent,
      plain: getComputedStyle(button).backgroundColor !== 'rgba(0, 0, 0, 0)',
      tall: r.height >= 41,
      inside: r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= Math.min(m.bottom, innerHeight),
    }
  })
  assert.deepEqual(seen, { words: 'Start over', plain: true, tall: true, inside: true })
  await room.tap('#close')
  await room.waitForSelector('#modal[open]', { state: 'detached' })
}
/** The same news and the same bench on a phone held upright. */
export async function onPhone(page, two, log, { dock, inside }) {
  await two.close()
  const { creature } = await import('../../heart/tests/builders.mjs')
  const { p, done } = await phone(page, log, 'island', TALL)
  const save = { progress: 0, identity: { name: 'Pip', seed: 713 }, active: creature() }
  await p.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
  await p.reload()
  await isReady(p)
  await p.tap('.go')
  await p.waitForFunction(() => game.playing)
  await dock(p)
  await p.keyboard.press('KeyF')
  const room = await inside(p, 0),
    shot = name => picture(p, 'lostHeart-phone-' + name)
  assert.ok(await room.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches))
  await beginAgain(room)
  await room.tap('#sendCompanion')
  await helpWithHabits(room)
  await room.waitForSelector('#crossing:not([hidden])')
  assert.deepEqual(await news(room), NEWS)
  await shot('news')
  await p.setViewportSize(WIDE)
  await frames(p, 6)
  await shot('news-wide')
  await p.setViewportSize(TALL)
  await frames(p, 6)
  await room.tap('#enter')
  await room.waitForFunction(
    () => window.lab.state.stage === 1 && !window.lab.state.passage && window.lab.state.t > 0.4,
  )
  await newSize(room, shot)
  log('ok', 'a phone shows what is new, and starts on it')
  await done()
}
