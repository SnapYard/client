// The pieces window by keyboard, as a play-tester used it.
import { PARTS, SETS } from '../../src/core/catalog.ts'
import { wait } from './help.mjs'

/** The arrows with a name typed, a name typed on a shelf, and what a shelf begins with. */
export async function shelves({ page, shot, log }) {
  const say = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
    box = page.locator('.pieces .find input'),
    names = () => page.locator('.pieces .part span').allTextContents(),
    chosen = () => page.locator('.pieces .part[aria-current="true"] span').textContent(),
    lit = async () => (await page.locator('.pieces .tabs [aria-pressed="true"]').allTextContents()).join(),
    keys = async (...all) => {
      const went = []
      for (const key of all) {
        await page.keyboard.press(key)
        await wait(60)
        went.push(await chosen())
      }
      return went
    },
    empty = async () => {
      for (let i = 0; i < 20 && (await box.inputValue()); i++) await page.keyboard.press('Backspace')
      await wait(200)
    }
  await page.click('.go')
  await wait(300)
  await page.keyboard.press('Tab')
  await page.keyboard.type('rudder')
  await wait(300)
  const found = await names(),
    wide = await page.evaluate(
      () => getComputedStyle(document.querySelector('.pieces .parts')).gridTemplateColumns.split(' ').length,
    ),
    last = found.length - 1
  say(found.length > wide, `rudder finds ${found.length} pieces, ${wide} to a row`)
  let went = await keys('ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowRight')
  say(
    went.join() === [1, 2, 1, 2].map(i => found[i]).join(),
    'with a name typed, right and left go through what was found',
    went.join(', '),
  )
  await shot('arrows')
  const down = Math.min(last, 2 + wide),
    up = Math.max(0, down - wide)
  went = await keys('ArrowDown', 'ArrowUp')
  say(went.join() === [down, up].map(i => found[i]).join(), 'and down and up go by rows', went.join(', '))
  await keys(...found.map(() => 'ArrowLeft'))
  went = [await chosen(), ...(await keys(...found.slice(1).map(() => 'ArrowRight')))]
  say(went.join() === found.join(), 'every piece that was found can be reached with the keys')
  const caret = await box.evaluate(e => [e.value, e.selectionStart].join())
  await page.keyboard.press('Backspace')
  say(
    caret === 'rudder,6' && (await box.inputValue()) === 'rudde',
    'the caret stays at the end, and Backspace takes a letter off',
  )

  await empty()
  await page.click('.pieces .tabs button:text-is("Flying")')
  await wait(500)
  await shot('flying')
  const special = new Set(SETS.flat().map(d => d.name)),
    flying = await names(),
    set = flying.findIndex(n => special.has(n)),
    works = PARTS.filter(d => d.category === 'Flying' && !special.has(d.name) && (d.lift || d.thrust || d.hover)),
    late = works.filter(d => !flying.slice(0, set).includes(d.name)).map(d => d.name)
  say(
    (await lit()) === 'Flying' && flying.slice(0, wide).every(n => !special.has(n)),
    'the first row of Flying is for any build:',
    flying.slice(0, wide).join(', '),
  )
  say(
    set > 0 && flying.slice(set).every(n => special.has(n)) && works.length >= 8 && !late.length,
    `the ${works.length} pieces that lift or push any build come before the ${flying.length - set} of one aircraft`,
    late.join(', '),
  )
  const hidden = await page.evaluate(
    wanted => {
      const grid = document.querySelector('.pieces .parts').getBoundingClientRect()
      return [...document.querySelectorAll('.pieces .part')]
        .filter(t => wanted.includes(t.querySelector('span').textContent))
        .filter(t => (r => r.top < grid.top || r.bottom > grid.bottom)(t.getBoundingClientRect()))
        .map(t => t.textContent)
    },
    ['thruster', 'propeller', 'balloon-small', 'antigravity-small'].map(id => PARTS.find(d => d.id === id).name),
  )
  say(!hidden.length, 'a thruster, a propeller, a balloon and a core are in view without scrolling', hidden.join(', '))

  await page.keyboard.type('plate 4x12')
  await wait(300)
  await shot('typed')
  say(
    (await names())[0] === 'Plate 4×12' && (await lit()) === 'All',
    'a name typed on the Flying shelf is looked for among all the pieces, and All is lit',
  )
  await box.fill('seat')
  await wait(300)
  const seats = await names()
  say(seats[0] === 'Driver Seat' && seats.includes('Flyer’s Seat') && (await lit()) === 'All', 'seat finds every seat')
  await empty()
  say(
    (await lit()) === 'Flying' && (await names()).join() === flying.join(),
    'with the name gone the Flying shelf is back',
  )
  await page.keyboard.type('jack')
  await wait(300)
  await page.keyboard.press('Enter')
  await wait(300)
  const held = await page.evaluate(() => game.toolbox.held?.id)
  say(held === 'jack', 'and Enter gives a piece of another shelf', held)
}

export const SCENES = { shelves }
