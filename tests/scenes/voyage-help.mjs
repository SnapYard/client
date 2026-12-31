// How a scene gets to the pier and aboard, by player controls.
import { frames } from './help.mjs'

export async function pier(page) {
  await page.keyboard.press('m')
  await page.locator('.map-pier').click({ timeout: 2400 })
  await frames(page, 8)
}
export const press = async (p, key) => {
  await p.keyboard.press(key)
  await frames(p, 6)
}
export const aboard = page =>
  page.waitForFunction(() => game.driver.machine?.marine.length, undefined, { timeout: 4800 })
