// Two players in one world, between tabs and over the relay.
import { share, travel } from './help.mjs'

export const ready = p =>
  p.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled, null, { timeout: 25_000 })
/** A relay, and a line to it that is as slow as a real one and can be cut. */
export async function slowRelay() {
  const { serve } = await import('../../relay/server.ts'),
    { createServer, connect } = await import('node:net'),
    relay = await serve({ port: 0, origins: ['http://localhost:5191'] }),
    lines = new Set()
  let broken = false
  const line = createServer(a => {
    if (broken) {
      a.destroy()
      return
    }
    const b = connect(relay.port, '127.0.0.1'),
      end = () => {
        a.destroy()
        b.destroy()
        lines.delete(end)
      }
    lines.add(end)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      x.setNoDelay(true)
      x.on('data', d =>
        setTimeout(() => {
          if (!y.destroyed) y.write(d)
        }, 60),
      )
      x.on('error', end)
      x.on('close', () => setTimeout(end, 70))
    }
  })
  await new Promise(done => line.listen(5192, done))
  return {
    cut(on) {
      broken = on
      if (on) for (const end of [...lines]) end()
    },
    async stop() {
      line.close()
      await relay.stop()
    },
  }
}
/** Goes to an island for a game, as somebody of this name, and opens it to others. */
export async function openGame(page, island, name) {
  if (page.url() === 'about:blank') await travel(page, island)
  else {
    await page.evaluate(w => {
      game.save()
      const s = JSON.parse(localStorage.getItem('snapyard-3') ?? '{}')
      localStorage.setItem('snapyard-3', JSON.stringify({ ...s, world: w }))
      game.save = () => true
    }, island)
    await page.reload()
    await ready(page)
  }
  await share(page)
  await page.fill('.together input', name)
  await page.keyboard.press('Enter')
  await page.click('text=Open my game')
  await page.waitForSelector('.invite input')
}
export { picture as photo } from './help.mjs'
