// How a scene visits the Cinder Forge by the keys, clicks and prompts that a player has. Everything that is read and heard on the
// way is written down with the second that it came at.
import { frames, wait } from './help.mjs'

/** The forge's own origin in the world: x east, y up from the sea, z south. */
const AT = [515.2 + 60.9, 0, 336 + 3.5]
export const there = ([x, z]) => [AT[0] + x, AT[2] + z]

/** Starts the notes. The clock is the game's own, for a scene plays faster than it. */
export const listen = page =>
  page.evaluate(() => {
    const { sim } = game,
      step = Object.getPrototypeOf(sim).step,
      from = sim.time,
      last = {},
      files = new Map(),
      names = new Map()
    window.notes = []
    const now = () => +(game.sim.time - from).toFixed(1),
      note = (kind, text) => {
        if (last[kind] === text) return
        last[kind] = text
        if (text) window.notes.push([now(), kind, text])
      },
      text = q => {
        const e = document.querySelector(q)
        return e && !e.hidden && e.offsetParent !== null ? e.textContent.trim() : ''
      }
    window.reads = () => ({
      prompts: [...document.querySelectorAll('.prompts > *')]
        .map(e => e.textContent.trim())
        .filter(Boolean)
        .join(' | '),
      compass: document.querySelector('.sailing:not([hidden])')
        ? [...document.querySelectorAll('.sailing strong, .sailing span')].map(e => e.textContent).join(' ')
        : '',
      toast: text('.toast'),
      tag: [...document.querySelectorAll('.finn-tag:not([hidden])')].map(e => e.textContent).join(),
      window: text('dialog[open] .harbor-lines'),
    })
    let n = 0
    sim.step = () => {
      step.call(sim)
      if (n++ % 6) return
      if (window.quiet) return
      const r = window.reads()
      note('prompts', r.prompts)
      note('compass', r.compass.replace(/ ?\d+ m$/, ''))
      note('toast', r.toast)
      note('tag', r.tag)
      note('window', r.window)
    }
    // Which file each sound is from, where in it, and how loud it is set to begin.
    const get = window.fetch
    window.fetch = async (...a) => {
      const r = await get(...a)
      if (/sounds\//.test(String(a[0]))) {
        const read = r.arrayBuffer.bind(r)
        r.arrayBuffer = async () => {
          const data = await read()
          files.set(data.byteLength, String(a[0]).split('/').at(-1))
          return data
        }
      }
      return r
    }
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = async function (data, ...a) {
      const name = files.get(data.byteLength),
        clip = await decode.call(this, data, ...a)
      if (name) names.set(clip, name)
      return clip
    }
    const { connect } = AudioNode.prototype
    AudioNode.prototype.connect = function (to, ...a) {
      if (this instanceof AudioBufferSourceNode && to instanceof GainNode) this.to = to
      return connect.call(this, to, ...a)
    }
    const { start } = AudioBufferSourceNode.prototype
    AudioBufferSourceNode.prototype.start = function (when = 0, at = 0, long) {
      const name = names.get(this.buffer)
      if (name && !this.loop)
        window.notes.push([
          now() + Math.max(0, when && when - this.context.currentTime),
          'sound',
          `${name} from ${at.toFixed(1)} for ${(long ?? this.buffer.duration).toFixed(1)} s at ${(this.to?.gain.value ?? 1).toFixed(2)}`,
        ])
      return start.call(this, when, at, long)
    }
  })

/**
 * Goes to one place after another, on foot or at a wheel, by the keys for it and by looking where to go. Gives how long that took,
 * and where it ended. It gives up when it gets no nearer for some seconds, as somebody would who is stuck.
 */
export const go = (page, points, { near = 0.7, run = true, pace = 99, until = '', patience = 5 } = {}) =>
  page.evaluate(
    ([points, near, run, pace, until, patience]) => {
      const { stage, input, sim } = game,
        own = Object.getOwnPropertyDescriptor(stage, 'render'),
        hold = (key, on) => (on ? input.keys.add(key) : input.keys.delete(key)),
        done = until ? new Function('return ' + until) : null,
        turn = a => Math.atan2(Math.sin(a), Math.cos(a))
      if (window.ahead === undefined) {
        const now = performance.now.bind(performance)
        window.ahead = 0
        performance.now = () => now() + window.ahead
      }
      stage.render = () => stage.camera.updateMatrixWorld()
      let n = 0,
        i = 0,
        best = Infinity,
        since = 0,
        why = ''
      for (; n < 60 * 150 && i < points.length; n++) {
        const m = game.driver.machine,
          c = sim.character,
          p = m ? sim.build.worldPose(m.seat.links[0]) : { pos: c.pos },
          x = points[i][0] - p.pos.x,
          z = points[i][1] - p.pos.z,
          d = Math.hypot(x, z)
        if (done?.()) {
          why = 'there'
          break
        }
        if (d < (m ? Math.max(near, 4) : near)) {
          i++
          best = Infinity
          since = 0
          continue
        }
        if (d < best - 0.2) {
          best = d
          since = 0
        } else if (++since > 60 * patience) {
          why = 'stuck'
          break
        }
        if (m) {
          const f = p.pos.clone().set(0, 0, -1).applyQuaternion(p.quat),
            off = turn(Math.atan2(z, x) - Math.atan2(f.z, f.x)) + 0.8 * m.seat.links[0].group.body.angvel().y,
            want = Math.min(pace, Math.abs(off) > 0.7 ? 5 : 99)
          hold('KeyW', m.speed < want)
          hold('Space', m.speed > want + 1.5)
          hold('KeyD', off > 0.04)
          hold('KeyA', off < -0.04)
        } else {
          game.yaw = Math.atan2(-x, -z)
          hold('KeyW', true)
          hold('ShiftLeft', run && d > 1.5)
        }
        window.ahead += 1000 / 60
        game.frame(1 / 60)
      }
      for (const k of ['KeyW', 'KeyA', 'KeyD', 'Space', 'ShiftLeft']) input.keys.delete(k)
      if (own) Object.defineProperty(stage, 'render', own)
      else delete stage.render
      const { x, y, z } = sim.character.pos
      return {
        secs: +(n / 60).toFixed(1),
        left: points.length - i,
        why,
        at: [x - 576.1, y, z - 339.5].map(v => +v.toFixed(1)),
      }
    },
    [points, near, run, pace, until, patience],
  )
/** Turns to look at a place in the forge, as a mouse would. */
export const face = (page, [x, y, z]) =>
  page.evaluate(
    ([x, y, z]) => {
      const c = game.sim.character.pos
      game.yaw = Math.atan2(c.x - x, c.z - z)
      game.pitch = Math.atan2(y - c.y - 1.5, Math.hypot(c.x - x, c.z - z))
      game.view.looked = game.clock
    },
    [AT[0] + x, y, AT[2] + z],
  )
/** Comes to a stop at a wheel. */
export const halt = async page => {
  await page.keyboard.down('Space')
  await page.waitForFunction(() => Math.abs(game.driver.machine?.speed ?? 0) < 0.4, null, { timeout: 6000 })
  await page.keyboard.up('Space')
}
export const press = async (page, key, ms = 400) => {
  await page.keyboard.press(key)
  await wait(ms)
}
/** Everything a player reads just now, and the picture that goes with it. */
export const teller =
  ({ page, shot, log }) =>
  async (name, what) => {
    await frames(page, 2)
    await shot(name)
    log('note', `${name}:`, what ?? '', JSON.stringify(await page.evaluate(() => window.reads())))
  }
export const timeline = async (page, log) => {
  for (const [t, kind, text] of await page.evaluate(() => window.notes))
    log(`${t.toFixed(1).padStart(6)} s  ${kind.padEnd(8)}`, text)
}
