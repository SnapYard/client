// A build that knocks is heard from beside it and not from across the island. The world is given the same knock and the same
// break that its physics gives it, far from the player and near, and every sound that begins is counted.
import { begin, wait } from './help.mjs'

export const SCENES = {
  async earshot({ page, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    // A burst of noise, a tone or a recording: whatever is not a loop that was running already.
    await page.evaluate(() => {
      window.begun = 0
      for (const kind of [AudioBufferSourceNode, OscillatorNode]) {
        const start = kind.prototype.start
        kind.prototype.start = function (...a) {
          if (!this.loop) window.begun++
          return start.apply(this, a)
        }
      }
    })
    await begin(page)
    await page.waitForFunction(() => game.playing)
    await wait(4000)
    /** How many sounds begin in a third of a second, five times over, with this given to the world so many meters off. */
    const begun = (type, meters) =>
      page.evaluate(
        async ([type, meters]) => {
          let n = 0
          for (let i = 0; i < 5; i++) {
            const was = window.begun,
              pos = game.eye.clone()
            pos.x += meters
            if (type === 'impact') game.sim.build.emit({ type, pos, impulse: 900 })
            else if (type === 'break')
              game.sim.build.emit({ type, pos, part: game.sim.build.parts.values().next().value })
            await new Promise(r => setTimeout(r, 350))
            n += window.begun - was
          }
          return n
        },
        [type, meters],
      )
    const idle = await begun('nothing', 0)
    say(idle === 0, 'nothing begins while somebody only stands there', idle)
    for (const meters of [300, 60, 46]) {
      const n = await begun('impact', meters)
      say(n === idle, `five knocks ${meters} m off begin no sound`, n)
    }
    const near = await begun('impact', 5)
    say(near >= 5, 'five knocks 5 m off are each heard', near)
    const far = await begun('break', 300),
      close = await begun('break', 5)
    say(far === idle && close >= 5, 'a piece that breaks off is heard from 5 m and not from 300 m', [far, close])
  },
}
