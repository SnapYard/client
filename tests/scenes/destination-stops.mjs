// What the scene `destination` looks at once it is there: people, finds, doors, rooms, landmarks and puzzles.
import { colorIndex, PART_BY_ID } from '../../src/core/catalog.ts'
import { drawnAt } from '../../src/core/models.ts'
import { cellsOf, wallOf } from '../../src/core/puzzles.ts'
import { boardTop, middleOf } from '../../src/core/puzzles/board.ts'
import { railOf, solve } from '../../src/core/puzzles/hoist.ts'
import { fittedOf } from '../../src/core/puzzles/pairs.ts'
import { makeRig, poseOn } from '../../src/core/puzzles/rig.ts'
import { quarters } from '../../src/core/puzzles/wall.ts'
import { PLATE, STUD } from '../../src/core/units.ts'
import { list, many, Visitor } from './destination-way.mjs'
import { wait } from './help.mjs'

/** Plants, lights and buoys: a place can have hundreds, and there is nothing to go there for. */
const SMALL = ['coconut', 'ginger', 'columns', 'taxi', 'buoyRed', 'buoyGreen']

export class Stops extends Visitor {
  /** One landmark of each kind: the nearest. Models that stand in one place are parts of one landmark. */
  landmarks() {
    const { spec, ashore } = this,
      sites = (spec.sites ?? []).filter(s => !SMALL.includes(s.kind)),
      count = Object.groupBy(sites, s => s.kind),
      off = s => Math.hypot(this.at([s.x, s.z]).x - ashore.x, this.at([s.x, s.z]).z - ashore.z),
      nearest = Object.values(count).map(all => all.reduce((a, b) => (off(b) < off(a) ? b : a))),
      small = (spec.sites ?? []).length - sites.length
    if (small) this.log('note', `${small} of the sites are plants, lights and buoys, and are not visited`)
    return Object.values(Object.groupBy(nearest, s => `${s.x},${s.z},${s.y}`)).map(group => ({
      name: `landmark ${group[0].kind}`,
      group,
      more: count[group[0].kind].length - 1,
    }))
  }
  async landmark({ group, more }) {
    const [s] = group,
      { ashore } = this,
      kinds = list(group.map(g => g.kind)),
      what = `landmark ${kinds} at ${s.x}, ${s.z}`,
      p = this.at([s.x, s.z]),
      size = Math.max(...group.map(g => drawnAt(g.kind)[2] * (g.scale ?? 1))),
      shape = (await this.guide('extent', { ...p, kind: s.kind })) ?? { ...p, y: (s.y ?? ashore.y) + size / 2, size },
      behind = await this.shutOff(shape)
    if (behind) return this.later(what, `behind the door ${behind}`)
    this.stops++
    const there = await this.go(what, 'beside', { ...p, near: Math.min(30, size + 2.5), y: shape.y, sameRoom: true })
    await this.look(`landmark-${s.kind}`, shape, shape.size)
    const lost = []
    for (const { kind } of group) if (!(await this.drawn('site', { kind, ...p }))) lost.push(kind)
    await this.guide('back')
    if (lost.length) this.wrong(what, `${list(lost)} is in the file and is never drawn`)
    else if (there) this.ok(what, this.how + (more ? `. ${more} more of its kind not visited` : ''))
    return true
  }
  async builds() {
    for (const b of this.spec.builds ?? []) {
      const want = (b.pieces ?? []).map(([id, , x, , z]) => ({ id, ...this.at([b.x + x * STUD, b.z + z * STUD]) })),
        lost = await this.page.evaluate(
          ([want, { x, z }]) => {
            const all = [...game.sim.build.parts.values()]
              .filter(q => !q.kept)
              .map(q => ({ id: q.def.id, pos: game.sim.build.worldPose(q.links[0]).pos }))
            // A ready-made build stands a little way off its corner.
            if (!want.length) return all.some(q => Math.hypot(q.pos.x - x, q.pos.z - z) < 20) ? 0 : 1
            return want.filter(w => !all.some(q => q.id === w.id && Math.hypot(q.pos.x - w.x, q.pos.z - w.z) < 0.4))
              .length
          },
          [want, this.at([b.x, b.z])],
        ),
        what = `build${b.prefab ? ` ${b.prefab}` : ''} at ${b.x}, ${b.z}`
      if (!lost) this.ok(what, 'its pieces stand there')
      else
        this.wrong(
          what,
          `it is in the file, and ${want.length ? `${lost} of its ${want.length} pieces are` : 'it is'} not there`,
        )
    }
  }
  folk(id) {
    return this.page.evaluate(id => {
      const { land } = window.guide,
        e = game.voyage.folk.find(q => q.land === land && q.who.spec.id === id),
        { x, y, z } = e.who.body.pos
      return { x, y, z, state: e.quest ? e.state : '', left: e.quest?.left ?? 0 }
    }, id)
  }
  /** Where people stand near a place, but for one of them, and how far to keep from each so that they are not who is spoken to. */
  others({ x, z }, but = '') {
    return this.page.evaluate(
      ([x, z, but]) =>
        game.voyage.folk
          .filter(e => e.who.spec.id !== but)
          .map(e => e.who.body.pos)
          .filter(q => Math.hypot(q.x - x, q.z - z) < 7)
          .map(q => ({ x: q.x, z: q.z, near: 4.1 })),
      [x, z, but],
    )
  }
  /** Goes to somebody and hears what they say. True when they were spoken to. */
  async talk(p, stop) {
    const what = `person ${p.name}`
    let seen = '',
      asked = false
    const label = (await this.folk(p.id)).state === 'ready' ? 'Claim reward' : `Talk to ${p.short ?? p.name}`
    // They walk their round, and may have gone on by the time that the figure is there.
    for (let n = 0; n < 4; n++) {
      // Somebody else who stands near would be spoken to first.
      const who = { ...(await this.folk(p.id)), near: 3.2, tall: 1.4 },
        clear = await this.others(who, p.id)
      if (!(clear.length && (await this.go(what, 'beside', { ...who, clear }, true))))
        if (!(await this.go(what, 'beside', { ...who, near: 2.6 }))) return false
      const close = await this.page.evaluate(id => {
        const { land } = window.guide,
          e = game.voyage.folk.find(q => q.land === land && q.who.spec.id === id)
        window.guide.play(180, () => e.close)
        return e.close
      }, p.id)
      const now = await this.folk(p.id)
      await this.guide('face', { ...now, y: now.y + 1.4 }, 0.5)
      const prompt = await this.guide('await', label, 4)
      ;({ seen } = prompt)
      if (!close || !prompt.ok) continue
      await wait(300)
      await this.shot(`person-${p.id}${stop}`)
      asked = true
      await this.press('KeyF', 700)
      this.said = await this.page.evaluate(() =>
        [...document.querySelectorAll('.harbor-talk[open] .harbor-lines > :not([hidden])')]
          .map(e => e.textContent)
          .join(' / '),
      )
      if (!this.said) continue
      await this.shot(`person-${p.id}${stop}-says`)
      await this.press('KeyF', 600)
      return true
    }
    this.wrong(
      what,
      asked
        ? 'F was pressed beside them and they said nothing'
        : `the figure stands beside them and "${label}" never appears. It says: ${seen || 'nothing'}`,
    )
    return false
  }
  async meet(p) {
    const what = `person ${p.name}`,
      who = await this.folk(p.id),
      behind = await this.shutOff(who)
    if (behind) return this.later(what, `behind the door ${behind}`)
    this.stops++
    if (!(await this.talk(p, ''))) return true
    if (!(await this.drawn('person', p.id))) this.wrong(what, 'they are in the file and are never drawn')
    if (p.quest && (await this.folk(p.id)).state === 'offer')
      this.wrong(what, `the quest ${p.quest.title} could not be taken`)
    else this.ok(what, `${this.how}. They say: ${this.said}`)
    return true
  }
  later(what, why) {
    this.log('later', `${what}: ${why}`)
    return false
  }
  /** Goes to something to find and takes it. False when that has to wait. */
  async find(f) {
    const what = `find ${f.id}`,
      p = this.at([f.at[0], f.at[2]], f.at[1]),
      behind = await this.shutOff(p),
      after = f.berth?.after,
      locked = after && !(await this.solved(after))
    if (behind || locked) {
      const why = [behind && `behind the door ${behind}`, locked && `it waits for the puzzle ${after}`].filter(Boolean)
      return this.later(what, `cannot be taken yet, for ${why.join(' and ')}`)
    }
    this.stops++
    const clear = await this.others(p)
    const near = { ...p, near: f.berth ? 2.5 : 1.3, tall: 1.5 }
    if (
      !(await this.go(what, 'beside', { ...near, clear }, true)) &&
      !(await this.go(what, 'beside', { ...near, near: 3.2 }))
    )
      return true
    await this.guide('face', f.berth ? this.at(f.berth.at, 3) : { ...p, y: p.y + 1 }, 0.4)
    const prompt = await this.guide('await', f.take)
    await wait(400)
    await this.shot(`find-${f.id}`)
    if (!(await this.drawn('find', f.id))) this.wrong(what, 'it is in the file and is never drawn')
    if (!prompt.ok) {
      this.wrong(
        what,
        `the figure stands beside it and "${f.take}" never appears. It says: ${prompt.seen || 'nothing'}`,
      )
      return true
    }
    await this.press('KeyF', 900)
    const taken = await this.page.evaluate(key => game.voyage.taken.has(key), this.key(f.id))
    if (!taken) {
      this.wrong(what, 'F was pressed beside it and it was not taken')
      return true
    }
    if (f.berth) await this.helm(f, what)
    else this.ok(what, `${this.how}. Taken: ${(f.outfit ?? f.build).name}`)
    await this.shot(`find-${f.id}-taken`)
    if (f.berth) await this.press('KeyF', 700)
    return true
  }
  /** At the wheel of a ship, or of what stands on a floor, that was just taken out of its berth. */
  async helm(f, what) {
    const dry = f.berth.floor !== undefined
    const at = await this.page
      .waitForFunction(
        dry => {
          const m = game.driver.machine
          return m?.seat && game.sim.character.seat === m.seat && (dry || m.marine.length)
        },
        dry,
        { timeout: 15_000 },
      )
      .then(
        () => true,
        () => false,
      )
    if (at)
      this.ok(
        what,
        `${this.how}. Taken, and at the wheel of ${f.build.name}. Whether she can get ${dry ? 'away' : 'out to sea'} is for you to try`,
      )
    else this.wrong(what, `${f.build.name} was taken, and the figure is not at its wheel`)
  }
  async door(d) {
    const what = `door ${d.id}`,
      turn = d.turn ?? 0,
      front = [d.at[0] + Math.sin(turn) * 3, d.at[2] + Math.cos(turn) * 3],
      size = await this.page.evaluate(key => game.sim.terrain.doors.find(q => q.key === key).size, this.key(d.id)),
      middle = this.at([d.at[0], d.at[2]], d.at[1] + size[1] / 2)
    this.stops++
    // A gate may stand in the water, in front of a quay: from there it can be seen as well.
    const there = await this.go(what, 'beside', { ...this.at(front), near: 2 + size[0] / 2 })
    this.doorView ??= new Map()
    const view = [middle, Math.max(size[0], size[1]) / 2 + 0.6, Math.PI / 2 - turn]
    this.doorView.set(d.id, view)
    await this.look(`door-${d.id}-shut`, ...view)
    const drawn = await this.drawn('door', d.id),
      open = await this.page.evaluate(key => game.sim.terrain.doors.find(q => q.key === key).open, this.key(d.id))
    await this.guide('back')
    if (!drawn) this.wrong(what, 'it is in the file and is never drawn')
    if (open) this.wrong(what, `it is open before the puzzle ${d.opens} is solved`)
    else if (there && drawn) this.ok(what, `${this.how}. Shut, until the puzzle ${d.opens} is solved`)
  }
  async room(r) {
    const what = `room ${r.id}`,
      key = this.key(r.id),
      p = this.at([r.at[0], r.at[2]], r.at[1] + 0.5),
      behind = await this.shutOff(p)
    if (behind) return this.later(what, `behind the door ${behind}`)
    this.stops++
    // On its floor if it has any, and as near to its middle as may be.
    const tries = [
      { key, part: 0.35, dry: true },
      { key, part: 0.9, dry: true },
      { key, part: 0.9 },
    ]
    let there = false
    for (const [n, t] of tries.entries()) there ||= await this.go(what, 'room', t, n < tries.length - 1)
    if (!there) return true
    const far = await this.page.evaluate(key => {
      const q = game.sim.terrain.rooms.find(o => o.key === key)
      return { x: q.x - q.out[0] * q.reach, y: q.y + Math.min(3, q.high / 2), z: q.z - q.out[1] * q.reach }
    }, key)
    await this.guide('face', far)
    // Eyes take a moment to get used to the dark.
    await wait(1900)
    await this.shot(`room-${r.id}`)
    const light = await this.guide('light')
    if (light < 0.015) this.wrong(what, 'it is as good as black inside: give it light')
    else this.ok(what, `${this.how}. Its light is ${Math.round(light * 100)} in 100`)
    return true
  }

  /** Where somebody comes ashore who sails into a room. */
  async haven(h) {
    const what = `haven ${h.name}`
    this.stops++
    const y = await this.page.evaluate(name => {
      const h = game.sim.terrain.havens.find(q => q.land === window.guide.land && q.name === name)
      game.driver.leave()
      window.guide.load()
      game.voyage.havens.land(h)
      return h.ashore.y
    }, h.name)
    if (await this.stands(what, y))
      this.ok(what, 'the figure stands where a skipper is put ashore. Whether a boat can get in is for you to try')
    await this.shot(`haven-${h.room}`)
  }

  solved(id) {
    return this.page.evaluate(key => !!game.sim.puzzles.of(key)?.solved, this.key(id))
  }
  /** A hoist: its rail from the side that a builder stands on, and where its lever is. */
  rail(p) {
    const { x, z } = this.land,
      rail = railOf(p, x, z),
      floor = rail.spot(p.rail / 2, 5.5, -7)
    return {
      middle: rail.spot(p.rail / 2, 0.5, 5),
      size: (p.rail * STUD) / 2 + 1.1,
      side: Math.atan2(rail.out.z, rail.out.x),
      stand: { ...floor, near: 1.5, tall: 2.5 },
      lever: { x: x + p.at[0] + p.lever[0], y: floor.y, z: z + p.at[1] + p.lever[1] },
    }
  }
  view(p) {
    if (p.kind === 'hoist') return this.rail(p)
    const wall = wallOf(p, this.land.x, this.land.z),
      [w, h] = p.size,
      size = (Math.max(w, h * 1.4) * STUD) / 2,
      lies = p.faces === 'up'
    return {
      wall,
      middle: wall.spot(w / 2, h / 2),
      size,
      side: lies ? undefined : Math.atan2(wall.out.z, wall.out.x),
      stand: lies
        ? { ...wall.spot(w / 2, h / 2), near: size + 2, tall: 2.5 }
        : { ...wall.spot(w / 2, 0, 2.4), near: 2, tall: 5 },
    }
  }
  async puzzle(p) {
    const what = `puzzle ${p.id}`,
      { middle, size, side, stand } = this.view(p),
      behind = await this.shutOff(middle)
    if (behind) return this.later(what, `behind the door ${behind}`)
    this.stops++
    if (!(await this.drawn('puzzle', p.id))) {
      this.wrong(what, 'it is in the file and its pieces were never put up')
      return true
    }
    const there = await this.go(what, 'beside', stand)
    await this.look(`puzzle-${p.id}`, middle, size, side)
    await this.guide('back')
    if (there) this.ok(what, `${this.how}. Not solved yet`)
    return true
  }
  /**
   * The flat pieces that finish it, by the answer that is in its file: one to a cell where there is one of that size. Where
   * stones are joined by a groove it is the piece whose groove follows the path, straight or with a bend, and turned to it.
   */
  answer(p) {
    const { x, z } = this.land,
      wall = wallOf(p, x, z),
      quat = wall.quat.toArray(),
      cell = p.field?.cell,
      tile = [p.tile, `tile-${cell}x${cell}`]
        .map(id => PART_BY_ID.get(id))
        .find(d => d && d.w === cell && d.d === cell),
      fitted = p.kind === 'pairs' ? fittedOf(p) : null
    if (tile)
      return [...p.solution.join('')].flatMap((letter, n) =>
        p.stones.join('')[n] === '.'
          ? {
              def: fitted?.get(n)?.id ?? tile.id,
              color: colorIndex(p.key[letter]),
              pos: wall.spot(...middleOf(p, n), boardTop(p) * PLATE).toArray(),
              quat: fitted?.get(n)
                ? wall.quat
                    .clone()
                    .multiply(quarters(fitted.get(n).turn))
                    .toArray()
                : quat,
            }
          : [],
      )
    return cellsOf(p, x, z).map(c => ({ def: 'tile-1x1', color: c.color, pos: c.pos.toArray(), quat }))
  }
  /**
   * A hoist is raised as a player raises it: one of the answers that its own tray has goes on its rail, piece by piece,
   * and F at its lever tries them.
   */
  async raise(p) {
    const what = `puzzle ${p.id}`,
      { middle, size, side, stand, lever } = this.view(p),
      rig = makeRig('', p, this.land.x, this.land.z, [], () => 0),
      pieces = (solve(p).first ?? []).map(({ id, at }) => {
        const { pos, quat } = poseOn(rig, PART_BY_ID.get(id), at)
        return { def: id, color: colorIndex('Red'), pos: pos.toArray(), quat: quat.toArray() }
      })
    await this.go(what, 'beside', stand, true)
    const no = await this.page.evaluate(pieces => {
      const why = []
      for (const piece of pieces)
        game.together.do({ do: 'place', group: 0, clip: null, ...piece }, w => w && why.push(w))
      window.guide.play(240)
      return why
    }, pieces)
    if (no.length) {
      this.wrong(what, `${no.length} of the ${pieces.length} pieces of its answer would not go on its rail: ${no[0]}`)
      return false
    }
    await this.look(`puzzle-${p.id}-rigged`, middle, size, side)
    await this.guide('back')
    if (await this.solved(p.id)) {
      this.wrong(what, 'it rose when the last piece went on its rail, before its lever was pulled')
      return false
    }
    if (!(await this.go(what, 'beside', { ...lever, near: 1.3, tall: 1.5 }))) return false
    await this.guide('face', { ...lever, y: lever.y + 0.9 }, 0.4)
    // Beside another hoist its name comes first: "Long plank: pull the lever".
    const prompt = await this.guide('await', 'ull the lever', 4)
    if (!prompt.ok) {
      this.wrong(
        what,
        `the figure stands at its lever and "Pull the lever" never appears. It says: ${prompt.seen || 'nothing'}`,
      )
      return false
    }
    await this.press('KeyF', 500)
    const did = await this.page.evaluate(key => {
      window.guide.play(30)
      return game.sim.puzzles.hoists.of(key).rig.play?.outcome ?? 'nothing'
    }, this.key(p.id))
    if (!(await this.solved(p.id))) {
      this.wrong(what, `F at its lever, with an answer from its own tray on its rail, did not raise it: ${did}`)
      return false
    }
    this.ok(
      what,
      `raised by ${many(pieces.length, 'lifting piece')} from its tray and F at its lever. Whether that can be worked out, and built by hand, is for you to try`,
    )
    for (const d of (this.spec.doors ?? []).filter(d => d.opens === p.id)) await this.opens(d)
    await this.look(`puzzle-${p.id}-raised`, { ...middle, y: middle.y + 1 }, size + 1, side)
    await this.guide('back')
    return true
  }
  async solve(p) {
    if (p.kind === 'hoist') return this.raise(p)
    const what = `puzzle ${p.id}`,
      { middle, size, side, stand } = this.view(p),
      pieces = this.answer(p),
      doors = (this.spec.doors ?? []).filter(d => d.opens === p.id)
    await this.go(what, 'beside', stand, true)
    const no = await this.page.evaluate(pieces => {
      const why = []
      for (const piece of pieces)
        game.together.do({ do: 'place', group: 0, clip: null, ...piece }, w => w && why.push(w))
      window.guide.play(120)
      return why
    }, pieces)
    if (!(await this.solved(p.id))) {
      this.wrong(
        what,
        `it is not solved by the answer in its file. ${no.length} of ${pieces.length} pieces would not go on: ${[...new Set(no)].join(', ')}`,
      )
      return false
    }
    await this.look(`puzzle-${p.id}-solved`, middle, size, side)
    await this.guide('back')
    this.ok(
      what,
      `solved by laying ${many(pieces.length, 'piece')} by the answer in its file. Whether that can be worked out, and clicked, is for you to try`,
    )
    for (const d of doors) await this.opens(d)
    return true
  }
  async opens(d) {
    const key = this.key(d.id),
      until = open =>
        this.page.evaluate(
          ([key, open]) => {
            const o = game.sim.terrain.doors.find(q => q.key === key)
            window.guide.play(60 * 40, () => o.open >= open)
            return o.open
          },
          [key, open],
        )
    await this.guide('frame', ...this.doorView.get(d.id))
    if ((await until(0.35)) < 1) await this.shot(`door-${d.id}-opening`)
    const open = await until(1)
    await wait(400)
    await this.shot(`door-${d.id}-open`)
    await this.guide('back')
    if (open < 1) this.wrong(`door ${d.id}`, `it did not open when the puzzle ${d.opens} was solved`)
    else this.ok(`door ${d.id}`, 'open')
  }
}
