// How the scene `destination` gets about, and how it comes to a destination: by boat, by worm or by swimming.
import { slip } from '../../src/core/terrain/offshore.ts'
import { picture, wait } from './help.mjs'

export const list = all => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? ''))
export const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`

/** Somebody who has come to look at a destination, and what they found wrong with it. */
export class Visitor {
  /** What is wrong, and how many places were looked at. */
  faults = []
  stops = 0
  constructor(page, log, spec) {
    Object.assign(this, { page, log, spec })
    this.stop = spec.pier?.name ?? spec.landing?.name ?? 'the shore'
  }
  /** Runs a part of `window.guide` in the page. */
  guide(name, ...a) {
    return this.page.evaluate(([name, a]) => name.split('.').reduce((o, k) => o[k], window.guide)(...a), [name, a])
  }
  shot(stop) {
    return picture(this.page, `${this.spec.id}-${stop}`)
  }
  ok(what, how = '') {
    this.log('ok', `${what}${how && `: ${how}`}`)
  }
  wrong(what, how) {
    this.faults.push(`${what}: ${how}`)
    this.log('wrong', `${what}: ${how}`)
  }
  /** A place in the file as it is in the world. */
  at([x, z], y = 0) {
    return { x: this.land.x + x, y, z: this.land.z + z }
  }
  key(id) {
    return `${this.spec.id}/${id}`
  }
  async press(key, ms = 400) {
    await this.page.keyboard.press(key)
    await wait(ms)
  }
  /** Why something cannot be reached yet, if a door that is still shut is all there is to it. */
  shutOff({ x, y, z }) {
    return this.page.evaluate(
      ([x, y, z]) => {
        const { rooms, doors } = game.sim.terrain,
          r = rooms.find(
            q => Math.abs(x - q.x) < q.half[0] && Math.abs(z - q.z) < q.half[1] && y > q.y - 1 && y < q.y + q.high,
          ),
          d = r?.door && doors.find(q => q.key === r.door)
        return d && d.open < 1 ? d.key.split('/')[1] : ''
      },
      [x, y, z],
    )
  }
  /** Goes there on foot. True when it got there. If not, it says where it got to, unless `quiet`. */
  async go(what, kind, spec, quiet = false) {
    let r = await this.guide('go', kind, spec, quiet)
    if (!r.ok && !quiet && r.why !== 'fell' && this.ashore) {
      // Somewhere it can only jump down from is no way back. From where one lands there may still be a way.
      await this.put(this.ashore)
      r = await this.guide('go', kind, spec)
    }
    if (r.ok) {
      this.how = `${Math.round(r.walked)} m on foot${r.swum > 3 ? ` and ${Math.round(r.swum)} m swimming` : ''}`
      return true
    }
    const short = [
        r.left && `${r.left} m short of it`,
        r.off && `${Math.abs(r.off)} m too ${r.off > 0 ? 'low' : 'high'}`,
      ]
        .filter(Boolean)
        .join(' and '),
      spot = `${r.at[0]}, ${r.at[2]}, ${r.at[1]} m up`
    if (r.why === 'fell') {
      this.wrong(what, `the figure fell through the ground on the way, near ${spot}`)
      await this.put(this.ashore)
    } else if (!quiet) {
      await this.shot('stuck')
      this.wrong(
        what,
        r.no
          ? `nobody can get there on foot from ${this.stop}. The nearest that the figure could stand is ${spot}${short && `: ${short}`}`
          : `the figure got caught on the way there from ${this.stop}, at ${spot}${short && `, ${short}`}`,
      )
    }
    return false
  }
  async put(p) {
    await this.page.evaluate(
      ([x, y, z]) => {
        const c = game.sim.character
        game.driver.leave()
        window.guide.load()
        c.teleport(c.pos.clone().set(x, y + 0.05, z))
        window.guide.play(30)
      },
      [p.x, p.y, p.z],
    )
  }
  /** Whether the figure, which has just been put somewhere by the game, stands there. */
  async stands(what, y) {
    const s = await this.page.evaluate(() => {
      const { guide } = window,
        c = game.sim.character
      guide.play(30)
      return { in: guide.inside(c.pos), under: guide.under(), swims: c.swimming, y: c.pos.y, at: guide.own(c.pos) }
    })
    const where = `${s.at[0]}, ${s.at[2]}, ${s.at[1]} m up`
    if (s.in) this.wrong(what, `the figure starts inside something solid, at ${where}`)
    else if (s.under || y - s.y > 1.5) this.wrong(what, `the figure falls through what it should stand on, to ${where}`)
    else if (s.swims) this.wrong(what, `the figure ends up in the water, at ${where}`)
    else return true
    return false
  }
  /** Lets the camera go somewhere else for a picture. Without a clear view it is taken from behind the figure. */
  async look(stop, middle, size, side) {
    if (!(await this.guide('frame', middle, size, side))) await this.guide('face', middle)
    await wait(700)
    await this.shot(stop)
  }
  drawn(kind, what) {
    return this.guide(`drawn.${kind}`, what)
  }

  async chart() {
    const { page, spec } = this
    await page.evaluate(() => {
      const { fillText } = CanvasRenderingContext2D.prototype
      window.written = new Set()
      CanvasRenderingContext2D.prototype.fillText = function (text, ...a) {
        window.written.add(text)
        return fillText.call(this, text, ...a)
      }
    })
    await this.press('KeyM', 600)
    await this.shot('chart')
    const { names, marked } = await page.evaluate(() => {
      const { terrain } = game.sim,
        { land } = window.guide
      return {
        names: [...window.written],
        marked: terrain.routes.some(r => r[1] === land.pier) || terrain.trails.some(t => t.landing === land.landing),
      }
    })
    if (!names.includes(spec.name)) this.wrong('chart', `the name ${spec.name} is not on it`)
    else
      this.ok(
        'chart',
        `${spec.name} is on it${marked ? ', with the way there marked' : '. No straight way there is marked, for land is between: players sail round, or fly'}`,
      )
    const lost = (spec.labels ?? []).map(l => l.text).filter(t => !names.includes(t) && t !== spec.name)
    if (lost.length) this.log('note', `chart: it leaves out ${list(lost)}, for want of room beside the other names`)
  }
  async arrive() {
    const { page, spec } = this
    this.stops++
    let there = true
    if (spec.landing) there = await this.ride()
    else if (spec.pier) {
      await this.press('KeyV')
      there = await this.sail()
    } else await this.swim()
    if (!there) {
      this.log('note', `${this.stop}: the figure is put ashore by the scene, to look at the rest`)
      await page.evaluate(() => {
        const { land } = window.guide,
          stop = land.pier ?? land.landing,
          c = game.sim.character
        game.driver.leave()
        window.guide.load()
        c.teleport(c.pos.clone().set(stop.x - stop.out * 2, stop.y + 0.1, stop.z))
      })
    }
    const stop = await page.evaluate(() => (window.guide.land.pier ?? window.guide.land.landing)?.y ?? 0),
      stands = await this.stands(this.stop, stop)
    if (there && stands)
      this.ok(
        this.stop,
        `ashore ${spec.landing ? 'off the back of a worm' : spec.pier ? 'from a boat' : 'by swimming'}`,
      )
    this.ashore = await page.evaluate(() => ({ ...game.sim.character.pos }))
    await this.guide('face', this.at([0, 0], stop + 2))
    await wait(500)
    await this.shot('ashore')
  }
  /** By the boat that waits at the island's pier. The crossing is cut short. */
  async sail() {
    const { page } = this,
      begun = await this.guide('await', 'Sail now', 5)
    if (begun.ok) await this.press('KeyF', 600)
    const aboard = await page
      .waitForFunction(() => game.driver.machine?.marine.length, null, { timeout: 15_000 })
      .then(
        () => true,
        () => false,
      )
    if (!aboard) {
      this.wrong(this.stop, `no boat could be had at the island's pier. It said: ${begun.seen || 'nothing'}`)
      return false
    }
    const pier = await page.evaluate(() => {
        const { x, z, out } = window.guide.land.pier
        return { x, z, out }
      }),
      berth = slip(pier),
      off = { x: berth.x + 24 * pier.out, z: berth.z },
      from = await this.guide('offing', off, { x: 0, z: 0 }),
      way = from && (await this.guide('course', from, off))
    if (!way) {
      this.wrong(this.stop, 'no boat can come to it from the open sea: land, a rock or a landmark is in the way')
      return false
    }
    await this.guide('shift', from.x, from.z, way[0])
    await wait(700)
    await this.shot('crossing')
    const r = await this.guide('steer', [...way, berth], { gentle: 22, done: 'Step ashore' })
    await this.guide('halt')
    const beside = await this.guide('await', 'Step ashore', 3)
    if (!beside.ok) {
      this.wrong(this.stop, `a boat did not get alongside. It was ${r.why || 'stopped'} at ${r.at[0]}, ${r.at[2]}`)
      return false
    }
    await this.press('KeyF', 700)
    return true
  }
  /** On the back of a worm, over the sand. */
  async ride() {
    const { page } = this
    await this.press('KeyM')
    await page.evaluate(() => {
      const { worms, terrain, character: c } = game.sim,
        find = () => worms.list.find(w => w.out > 40 && terrain.isSoft(w.head.x, w.head.z))
      for (let n = 0; !find() && n < 90_000; n++) worms.step(1 / 120, [], c)
      const w = find(),
        p = w.at(w.s - 8, w.head.clone())
      p.y += 9
      terrain.ensure(p.x, p.z, 26)
      c.teleport(p)
      c.vel.set(-Math.sin(w.yaw) * 13, 0, -Math.cos(w.yaw) * 13)
      c.yaw = game.yaw = w.yaw
      window.guide.play(240, () => c.perch)
    })
    await this.press('KeyF')
    const way = await page.evaluate(() => {
      const { guide } = window,
        { landing } = guide.land,
        { from } = game.sim.terrain.trails.find(t => t.landing === landing),
        { mark } = landing,
        // Along the lane from whichever end is nearer to the island.
        side = from.z > mark.z ? 1 : -1,
        start = { x: mark.x, z: mark.z + side * 80 }
      return { from, course: guide.course(from, start), end: { x: mark.x, z: mark.z - side * 60 } }
    })
    if (!way.course) {
      this.wrong(this.stop, 'no worm can come to it over the sand from the island: hard ground is in the way')
      return false
    }
    const out = await this.guide('steer', [way.from, ...way.course.slice(0, -1)], { near: 14 })
    await wait(500)
    await this.shot('crossing')
    const lane = out.ok
      ? await this.guide('steer', [way.course.at(-1), way.end], { near: 9, done: 'Jump to the landing' })
      : out
    const { seen } = await this.guide('await', 'Jump to the landing', 0.1),
      side = seen.match(/([AD]) Space ?Jump to the landing/)?.[1]
    if (!lane.ok || !side) {
      this.wrong(
        this.stop,
        `the worm did not get alongside. It was ${lane.why || 'too far off to jump'} at ${lane.at[0]}, ${lane.at[2]}`,
      )
      return false
    }
    await this.shot('alongside')
    await page.keyboard.down(`Key${side}`)
    await this.press('Space', 1500)
    await page.keyboard.up(`Key${side}`)
    const up = await page.evaluate(() => Math.abs(game.sim.character.pos.y - window.guide.land.landing.y) < 0.6)
    if (!up) this.wrong(this.stop, 'the figure jumped from the worm and did not come down on the landing')
    return up
  }
  /** Without a pier the only way ashore is through the water, or the air. */
  async swim() {
    const { page } = this
    await this.press('KeyM')
    await page.evaluate(() => {
      const { land, load, play } = window.guide,
        { terrain, character: c } = game.sim,
        l = Math.hypot(land.x, land.z)
      let r = 20
      while (
        r < 112 &&
        [0, 4, 8].some(d => terrain.heightAt(land.x - (land.x / l) * (r + d), land.z - (land.z / l) * (r + d)) > -1.6)
      )
        r++
      load()
      c.teleport(c.pos.clone().set(land.x - (land.x / l) * (r + 4), -0.9, land.z - (land.z / l) * (r + 4)))
      play(30)
    })
    await this.shot('crossing')
    await this.go(this.stop, 'dry', {})
  }
  /** Out to the gold rings in the boat that waits at the pier, and back. */
  async rings(p) {
    const what = `quest ${p.quest.title}`,
      all = p.quest.rings.map(([x, z]) => this.at([x, z]))
    if (!this.spec.pier)
      return this.later(what, 'its rings are for a boat, and there is no pier here. Swim to them yourself')
    const pier = await this.page.evaluate(() => {
        const { x, y, z, out } = window.guide.land.pier
        return { x, y, z, out }
      }),
      foot = { x: pier.x - 1.2 * pier.out, y: pier.y, z: pier.z, near: 1.2, tall: 1 }
    if (!(await this.go(what, 'beside', foot))) return false
    const seen = await this.guide('await', ' boat', 3)
    await this.press('KeyF', 700)
    const aboard = await this.page
      .waitForFunction(() => game.driver.machine?.marine.length, null, { timeout: 15_000 })
      .then(
        () => true,
        () => false,
      )
    if (!aboard) {
      this.wrong(what, `no boat could be had at ${this.stop}. It said: ${seen.seen || 'nothing'}`)
      return false
    }
    const here = () =>
      this.page.evaluate(() => {
        const { x, z } = game.sim.build.worldPose(game.driver.machine.seat.links[0]).pos
        return { x, z }
      })
    let at = await here()
    for (const left = all.map((r, n) => ({ ...r, n: n + 1 })); left.length;) {
      left.sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))
      const ring = left.shift(),
        way = await this.guide('course', at, ring)
      if (!way) this.wrong(what, `no boat can get from ${this.stop} to ring ${ring.n}`)
      else {
        const r = await this.guide('steer', way, { near: 5 })
        if (!r.ok)
          this.wrong(
            what,
            `the boat was ${r.why} at ${r.at[0]}, ${r.at[2]} on the way to ring ${ring.n}. Move the ring, or what is between: a jetty, a shore`,
          )
      }
      if (left.length === all.length - 1) {
        await wait(300)
        await this.shot(`quest-${p.id}`)
      }
      at = await here()
    }
    const berth = slip(pier),
      off = { x: berth.x + 24 * pier.out, z: berth.z },
      home = await this.guide('course', at, off)
    if (home) await this.guide('steer', [...home, berth], { gentle: 22, done: 'Step ashore' })
    await this.guide('halt')
    if ((await this.guide('await', 'Step ashore', 3)).ok) await this.press('KeyF', 700)
    else await this.put(this.ashore)
    return true
  }
}
