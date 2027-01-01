// The standalone teaching demo must work without entering the game or signing in.
import assert from 'node:assert/strict'

async function figLearns({ page, shot, log }) {
  const click = id => page.locator('#' + id).click()
  const read = id => page.locator('#' + id).innerText()
  const weights = async () => {
    await click('inspect')
    const rows = page.locator('#rows tr')
    assert.equal(await rows.count(), 21)
    const values = await rows.locator('td:last-child').allInnerTexts()
    await click('dismiss')
    return values
  }
  const idle = async () => {
    assert.ok(await page.isVisible('#guide ol'))
    assert.ok(!(await page.isVisible('#replay')))
    assert.ok(!(await page.isVisible('#result')))
    assert.equal(await read('verdict'), 'Pick Fig’s first lesson')
  }
  await page.goto(new URL('fig.html', process.argv[3] || 'http://localhost:5189/').href)
  await idle()
  const start = await weights()
  await shot('guide')
  for (const cue of ['roll', 'wave', 'rain', 'roll', 'wave', 'rain']) {
    const old = await page.locator('#' + cue).getAttribute('aria-pressed')
    await click(cue)
    assert.notEqual(await page.locator('#' + cue).getAttribute('aria-pressed'), old)
    await idle()
  }
  assert.deepEqual(await weights(), start)
  await click('friend')
  await page.getByText('Fig greeted the robot!', { exact: true }).waitFor()
  assert.equal(await read('prob'), '86%')
  const first = await weights()
  assert.notDeepEqual(first, start)
  await shot('hello')
  await click('rain')
  assert.deepEqual(await weights(), first)
  await click('ball')
  await page.getByText('Fig chose the ball!', { exact: true }).waitFor()
  const rain = await weights()
  assert.notDeepEqual(first, rain)
  await click('rain')
  await click('replay')
  await page.getByText('Fig greeted the robot!', { exact: true }).waitFor()
  assert.deepEqual(await weights(), rain)
  await click('reset')
  await idle()
  assert.deepEqual(await weights(), start)
  await page.setViewportSize({ width: 360, height: 667 })
  await page.evaluate(() => window.scrollTo(0, 0))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await shot('phone')
  await click('ball')
  await page.getByText('Fig chose the ball!', { exact: true }).waitFor()
  await click('reset')
  await idle()
  await page.locator('#how summary').click()
  assert.match(await page.inputValue('#starter'), /backpropagation/)
  log('Both first lessons, scene switches, two memories, replay, reset and all 21 values passed.')
}
figLearns.startsItself = true
export const SCENES = { figLearns }
