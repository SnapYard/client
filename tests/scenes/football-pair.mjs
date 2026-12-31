// A host and guests in one football game over a relay, and what each of their screens shows, side by side.
import { button, phase, seated } from './football-help.mjs'
import { begin, frames, open, picture, playIn } from './help.mjs'
import { ready, slowRelay } from './together-help.mjs'

/** What a page has been told and what it draws. It runs in the page. */
function look() {
  const { field: s, stats } = game.sim.football,
    { view } = game.stadium,
    { shirts, chalk, film } = view,
    c = s.clock
  const text = css => {
    const e = [...document.querySelectorAll('.gridiron ' + css)].find(e => e.offsetWidth)
    return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''
  }
  const huddle = s.phase === 'huddle',
    dead = s.phase === 'dead',
    at = v => [v.x, v.y, v.z].map(n => +n.toFixed(2))
  const drawn = !film.current && !huddle && s.phase !== 'over' && s.phase !== 'lobby'
  return {
    /** The very same on every screen. */
    same: {
      ...Object.fromEntries(
        'phase snap offense first drive points down spot line unit result gain next ended picked passed carrier'
          .split(' ')
          .map(k => [k, s[k]]),
      ),
      clock: [c.size, c.period, c.running, ...c.breaks, c.notice, c.caller, c.extra, c.warned],
      kick: s.kick && [s.kick.stage, s.kick.fair, s.kick.jump],
      pass: s.flight && [s.flight.target, !!s.flight.away, s.flight.tip?.by],
      loose: s.fumble && [s.fumble.by, s.fumble.hit, s.fumble.won],
      hold: s.hold && [s.hold.kind, s.hold.lead, s.hold.second],
      moment: s.moment && [s.moment.kind, s.moment.star, s.moment.other],
      moves: huddle ? '' : s.players.map(p => p.move).join(),
      stats: dead || s.phase === 'over' ? JSON.stringify(stats) : '',
      owners: s.seats.map(p => p.owner).join(),
      board: [text('.bay-score-team.side0 b'), text('.bay-score-team.side1 b'), text('.bay-down'), text('.bay-period')],
      notice: text('.bay-notice'),
      card: film.current ? '' : text('.bay-result'),
      lines: drawn && [chalk.root.visible, chalk.here.visible, chalk.gain.visible],
    },
    /** As near as a screen that hears of it thirty times a second can be: the number, and how far off it may be. */
    near: {
      hash: [s.hash, 0.011],
      time: [c.time, huddle ? 1 : 0.02],
      left: [s.left, huddle ? 1 : 0.12],
      ...(s.kick && { side: [s.kick.side, 0.011], kicked: [s.kick.elapsed, 0.02], caught: [s.kick.caught, 0.02] }),
      ...(s.flight && { toX: [s.flight.to.x, 0.02], toY: [s.flight.to.y, 0.02], age: [s.flight.age, 0.02] }),
      ...(s.fumble && { ballX: [s.fumble.x, 0.02], ballY: [s.fumble.y, 0.02] }),
      ...(!huddle &&
        Object.fromEntries(
          s.players.flatMap((p, i) => [
            ['x' + i, [p.x, 0.06]],
            ['y' + i, [p.y, 0.06]],
          ]),
        )),
      ...(drawn && {
        // Both lines are left where they were while a kick hides them.
        ...(chalk.root.visible && { here: [chalk.here.position.z, 0.01], gain: [chalk.gain.position.z, 0.01] }),
        ...Object.fromEntries(
          shirts.players.flatMap(({ fig }, i) => [
            ['drawnX' + i, [fig.root.position.x, 0.25]],
            ['drawnZ' + i, [fig.root.position.z, 0.25]],
          ]),
        ),
        ...Object.fromEntries(at(shirts.ball.position).map((n, i) => ['ball' + 'XYZ'[i], [n, 0.45]])),
      }),
    },
    camera: at(game.stage.camera.position),
    ball: at(shirts.ball.position),
    film: film.current?.moment.kind ?? '',
    /** This player's own. */
    buttons: [...document.querySelectorAll('.gridiron button')]
      .filter(b => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden' && !b.classList.contains('bay-target'))
      .map(b => [b.dataset.code, b.ariaLabel || b.innerText.replace(/\s+/g, ' '), !b.disabled]),
    coach: text('.bay-coach'),
    job: text('.bay-job'),
    title: `${s.phase} ${s.unit} ${text('.bay-down')} | side ${s.offense} at ${s.spot}, hash ${s.hash} | Q${c.period} ${c.time.toFixed(2)} ${c.running ? 'runs' : 'stands'} | ${s.points.join('-')} | ${s.result ?? ''} next ${s.next}`,
  }
}
/** Every way in which two screens differ. */
function differences(a, b) {
  const out = []
  for (const k of Object.keys(a.same)) {
    const [x, y] = [a, b].map(v => JSON.stringify(v.same[k]))
    if (x !== y) out.push(`${k}: ${x?.slice(0, 160)} against ${y?.slice(0, 160)}`)
  }
  for (const k of new Set([...Object.keys(a.near), ...Object.keys(b.near)])) {
    const x = a.near[k],
      y = b.near[k]
    if (!x || !y || !(Math.abs(x[0] - y[0]) <= x[1])) out.push(`${k}: ${x?.[0]} against ${y?.[0]}`)
  }
  return out
}

/** Side 0 is the host's, and the first guest plays for side 1. A second one is the host's teammate, who is not the captain. */
export class Pair {
  constructor(page, log, name) {
    this.host = page
    this.log = log
    this.name = name
    this.guests = []
  }
  get away() {
    return this.guests[0]
  }
  get mate() {
    return this.guests[1]
  }
  get all() {
    return [this.host, ...this.guests]
  }
  check(ok, what, more) {
    this.log(ok ? 'ok' : 'WRONG', what, ...(more === undefined ? [] : [JSON.stringify(more)]))
  }
  async open(friends = 1) {
    this.net = await slowRelay()
    const { host } = this
    playIn(host.context().browser(), 'http://localhost:5191/')
    await open(host, 'blitz-bay')
    await begin(host)
    await phase(host, 'lobby')
    await host.click(button('KeyC'))
    await host.waitForFunction(() => !!game.together.code, null, { timeout: 9000 })
    for (let n = 0; n < friends; n++) await this.join()
    if (friends > 1) await seated(host, 1, 2)
    await this.hold()
  }
  async join() {
    const p = await this.host.context().newPage()
    await p.goto(await this.host.evaluate(() => game.together.link))
    await ready(p)
    // Whatever a guest cannot read is dropped without a word. Count it.
    await p.evaluate(() => {
      const { wire } = game.together.guest,
        g = game.sim.football,
        { hear } = wire
      window.boards = { heard: 0, refused: [] }
      wire.hear = text => {
        const before = g.field
        hear(text)
        if (!text.includes('"k":"football"')) return
        window.boards.heard++
        if (g.field === before) window.boards.refused.push(text.slice(0, 500))
      }
    })
    await begin(p)
    this.guests.push(p)
    await p.waitForFunction(() => game.playing && game.together.guest.id > 0)
    return p
  }
  /** From now on the host's game only moves inside `play`, at its own pace, while the room and every screen go on. */
  async hold() {
    await this.host.evaluate(() => {
      const g = game.sim.football,
        { step } = Object.getPrototypeOf(g)
      window.run = null
      g.step = dt => {
        for (let n = 0; window.run && n < window.run.speed; n++) {
          step.call(g, dt)
          window.run.steps++
          if (window.run.until(g.field)) {
            window.ran = window.run.steps
            window.run = null
          }
        }
      }
    })
  }
  /** Plays on until the field says so, and stops in that very step. */
  async play(until, { speed = 1, timeout = 14_000 } = {}) {
    await this.host.evaluate(`window.ran = 0; window.run = { until: ${until}, speed: ${speed}, steps: 0 }`)
    await this.host
      .waitForFunction(() => !window.run, null, { timeout })
      .catch(async () => {
        const at = await this.host.evaluate(look)
        throw new Error('It never came to ' + until + ' but to ' + at.title)
      })
  }
  seconds(t, speed) {
    return this.play(`(n => () => ++n >= ${Math.round(t * 120)})(0)`, { speed })
  }
  /** Puts the teams in a huddle at some point of a game. */
  async stage({ clock = {}, seats = {}, ...rest }) {
    await this.host.evaluate(
      ([field, clock, seats]) => {
        const g = game.sim.football,
          s = g.field
        g.random = Math.random
        Object.assign(s, { flight: null, moment: null, fumble: null, hold: null, catch: null, mark: null, aside: null })
        Object.assign(s, { result: null, tipper: -1, fend: -1, ended: false, passed: false, picked: false, lob: false })
        Object.assign(s, { gain: 0, unit: 'regular', calls: [0, 0], lane: 0, down: 1, wind: 0, hash: 0, ...field })
        s.line = field.line ?? Math.min(100, s.spot + 10)
        s.carrier = 11 * s.offense
        Object.assign(s.clock, { notice: '', caller: -1, running: false, warned: false, ...clock })
        delete s.clock.called
        delete s.clock.runoff
        for (const [n, seat] of Object.entries(seats)) Object.assign(s.seats[n], seat)
        for (const p of s.seats) p.change = 0
        // Everybody is on their feet again.
        const fresh = { vx: 0, vy: 0, boost: 0, rest: 0, move: 'idle', action: 0, cool: 0, link: -1, ask: 0 }
        for (const p of s.players) Object.assign(p, fresh)
        g.regroup()
      },
      [rest, clock, seats],
    )
    await this.level()
  }
  /** Waits until every guest has heard of the play that the host is at. */
  async level() {
    const { snap, now } = await this.host.evaluate(() => {
      const { snap, phase } = game.sim.football.field
      return { snap, now: phase }
    })
    for (const p of this.guests)
      await p.waitForFunction(
        ([snap, now]) => game.sim.football.field.snap === snap && game.sim.football.field.phase === now,
        [snap, now],
        { timeout: 5000 },
      )
  }
  /** Everybody presses Ready, and the teams line up. */
  async lineUp() {
    await this.level()
    for (const [id, p] of this.all.entries()) {
      if (await this.host.evaluate(id => game.sim.football.field.seats.find(p => p.owner === id).ready, id)) continue
      await p.keyboard.press('Enter')
    }
    await phase(this.host, 'set')
    await this.level()
  }
  /** Lines up and snaps the ball, and stops this many seconds later. */
  async snap(after = 0.3) {
    await this.lineUp()
    await this.play(`s => s.phase === 'live' && s.left <= ${15 - after}`)
  }
  /** A key on one screen, and the wait until the host has done what it asks. */
  async press(p, key, done) {
    await p.keyboard.press(key)
    if (done) await this.told(done)
  }
  async told(done) {
    await this.host.waitForFunction(`(${done})(game.sim.football.field)`, null, { timeout: 4000 }).catch(async () => {
      this.check(false, 'the host never heard ' + done)
    })
  }
  see(p) {
    return p.evaluate(look)
  }
  /** Compares every guest's screen with the host's, once the last word has reached them. Gives what each of them sees. */
  async compare(what, shots = false) {
    await this.level().catch(() => {})
    let views = [],
      wrong = []
    for (const end = performance.now() + 4000; ; await frames(this.host, 6)) {
      views = await Promise.all(this.all.map(p => this.see(p)))
      wrong = views.slice(1).flatMap((v, i) => differences(views[0], v).map(d => `guest ${i + 1} ${d}`))
      if (!wrong.length || performance.now() > end) break
    }
    this.check(!wrong.length, `${what}: ${views[0].title}`, wrong.length ? wrong.slice(0, 14) : undefined)
    if (shots) await this.shoot(what)
    return views
  }
  async shoot(what) {
    const file = what.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)
    for (const [n, p] of this.all.entries()) await picture(p, `${this.name}-${file}-${n ? 'guest' + n : 'host'}`)
  }
  /** Moves some of the players, given as their number and where they are. */
  put(players, more = {}) {
    return this.host.evaluate(
      ([players, more]) => {
        const s = game.sim.football.field
        for (const [n, p] of Object.entries(players)) Object.assign(s.players[n], p)
        Object.assign(s, more)
      },
      [players, more],
    )
  }
  /** Sends the whole of one side far away from the play, out of anybody's reach. */
  clear(side, y) {
    return this.put(
      Object.fromEntries(
        Array.from({ length: 11 }, (_, i) => [
          side * 11 + i,
          { x: -24 + 2.2 * i, y, vx: 0, vy: 0, move: 'down', action: 9, cool: 9, link: -1 },
        ]),
      ),
    )
  }
  /** Whatever chance decides from now on comes out as this, or by chance again. */
  luck(n) {
    return this.host.evaluate(n => {
      game.sim.football.random = n === undefined ? Math.random : () => n
    }, n)
  }
  /** Starts a timed game, which begins with a kickoff. */
  async start() {
    await this.host.click(button('Enter'))
    await this.level()
  }
  /** The kicker's two taps, given as the seconds into each swing of the meter. */
  async swing(kicker, power, accuracy = 0.49) {
    for (const [stage, t, done] of [
      ['power', power, `s => s.kick.stage === 'accuracy'`],
      ['accuracy', accuracy, `s => s.phase === 'live'`],
    ]) {
      await this.play(`s => s.kick.elapsed >= ${t}`)
      await kicker.waitForFunction(
        ([stage, t]) => {
          const { kick } = game.sim.football.field
          return kick?.stage === stage && kick.elapsed > t - 0.02
        },
        [stage, t],
      )
      await this.press(kicker, 'Space', done)
    }
  }
  async done() {
    for (const [n, p] of this.guests.entries()) {
      const { heard, refused } = await p.evaluate(() => window.boards)
      this.check(heard > 5 && !refused.length, `guest ${n + 1} read all ${heard} boards`, refused.slice(0, 2))
    }
    await this.net.stop()
  }
}
/** A scene that a host and this many guests play. */
export function together(name, friends, scene) {
  const it = async ({ page, log }) => {
    const pair = new Pair(page, log, name)
    try {
      await pair.open(friends)
      await scene(pair)
      await pair.done()
    } finally {
      await pair.net?.stop().catch(() => {})
    }
  }
  it.online = true
  it.long = 4
  return it
}
export const labeled = (view, code) => view.buttons.find(b => b[0] === code)?.[1] ?? ''
