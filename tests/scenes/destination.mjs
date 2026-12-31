// Visits any destination from its file alone, as a player would, and says in plain words what is wrong with it.
// DESTINATION=its-id npm run scenes -- destination
// With no name it visits every destination of the game, one after another.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { surveyDestination } from '../../src/core/destination-land.ts'
import { checkDestination } from '../../src/core/destination.ts'
import { looker } from './destination-look.mjs'
import { Stops } from './destination-stops.mjs'
import { walker } from './destination-walk.mjs'
import { many } from './destination-way.mjs'
import { frames, open, wait } from './help.mjs'

const HOME = new URL('../../islands/destinations/', import.meta.url)
/** The file that DESTINATION names: by the id of one that is in the game, or by the path of any other. */
export function fileOf(name = '') {
  const own = new URL(`${name}.json`, HOME)
  if (/^[a-z0-9-]+$/.test(name) && existsSync(own)) return own
  return name.endsWith('.json') && existsSync(name) ? pathToFileURL(resolve(name)) : null
}

class Visit extends Stops {
  /** Goes back to whoever asked, for their thanks. */
  async thanks(p) {
    const what = `quest ${p.quest.title}`,
      who = await this.folk(p.id)
    // Why it was not taken has been said already.
    if (who.state === 'offer') return
    if (who.state !== 'ready') {
      this.wrong(what, `it cannot be finished: ${who.left} still to do`)
      return
    }
    if (!(await this.talk(p, '-thanks'))) return
    const { state } = await this.folk(p.id)
    if (state !== 'done') this.wrong(what, `it is done, and ${p.name} did not give the reward`)
    else this.ok(what, `finished. The reward is ${p.quest.reward.name}`)
  }
  async whole() {
    const { spec } = this,
      { people = [], finds = [], rooms = [], doors = [], puzzles = [] } = spec,
      ship = f => !!f.berth
    await this.chart()
    await this.arrive()
    await this.builds()
    let wait = []
    /** Does what can be done now, and keeps the rest. */
    const each = async (all, how) => {
      for (const it of all) if (!(await how.call(this, it))) wait.push([it, how])
    }
    await each(people, this.meet)
    for (const d of doors) await this.door(d)
    await each(finds, this.find)
    await each(rooms, this.room)
    await each(puzzles, this.puzzle)
    await each(this.landmarks(), this.landmark)
    for (const h of spec.havens ?? []) await this.haven(h)
    // One puzzle may open the way to the next.
    const left = new Set(puzzles)
    for (let more = true; more;) {
      more = false
      for (const p of left) {
        if (await this.shutOff(this.view(p).middle)) continue
        left.delete(p)
        const late = wait.findIndex(([it]) => it === p)
        if (late >= 0) {
          wait.splice(late, 1)
          await this.puzzle(p)
        }
        more = (await this.solve(p)) || more
      }
      const again = wait.sort(([a], [b]) => ship(a) - ship(b))
      wait = []
      for (const [it, how] of again) await each([it], how)
    }
    for (const [it] of wait) this.wrong(`${it.name ?? it.id}`, 'nothing that the scene could do opens the way to it')
    for (const p of people) {
      if (!p.quest) continue
      if (p.quest.rings && (await this.folk(p.id)).state === 'helping' && !(await this.rings(p))) continue
      await this.thanks(p)
    }
  }
}

export async function destination(o) {
  const name = process.env.DESTINATION,
    all = readdirSync(HOME)
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''))
  if (name) {
    const file = fileOf(name)
    if (file) return visit(o, file)
    o.log(
      'WRONG',
      `there is no destination called ${name}: DESTINATION=${all[0]} npm run scenes -- destination. There is: ${all.join(', ')}`,
    )
    return
  }
  // Each for a player of its own, who has never been anywhere: what one visit leaves behind is not there for the next.
  for (const id of all) {
    const fresh = await o.page.context().browser().newContext({ viewport: o.page.viewportSize() })
    try {
      await visit({ ...o, page: await fresh.newPage() }, fileOf(id))
    } finally {
      await fresh.close()
    }
  }
}

/** One visit, from the file of a destination. */
async function visit({ page, log }, file) {
  const from = performance.now(),
    spec = JSON.parse(readFileSync(file, 'utf8')),
    bad = checkDestination(spec),
    errors = new Set()
  if (bad.length) {
    log('WRONG', `the file has mistakes, and the game cannot use it: ${bad.join('; ')}`)
    return
  }
  page.on('pageerror', e => errors.add(e.message))
  page.on('console', m => m.type() === 'error' && errors.add(m.text()))
  try {
    await open(page, spec.world)
  } catch (e) {
    const why = [...errors].join('; ') || e.message.split('\n')[0]
    log('WRONG', `the game does not start with ${spec.name} in it: ${why.slice(0, 400)}`)
    return
  }
  const v = new Visit(page, log, spec)
  for (const s of surveyDestination(spec)) v.wrong('file', s)
  v.land = await page.evaluate(id => {
    const o = game.sim.terrain.offshore.find(q => q.spec.id === id)
    return o && { x: o.x, z: o.z }
  }, spec.id)
  if (!v.land) {
    log(
      'WRONG',
      `${spec.name} is not in the game: its file has to be added as docs/adding-a-destination.md says under "Make one"`,
    )
    return
  }
  await page.click('.go')
  await frames(page, 8)
  await page.evaluate(walker, spec.id)
  await page.evaluate(looker)
  await page.evaluate(() => game.setBuilding(false))
  await wait(600)
  try {
    await v.whole()
  } catch (e) {
    v.wrong('the visit', `it broke off: ${e.message.split('\n')[0].slice(0, 300)}`)
  }
  for (const e of errors) v.wrong('the page', `it reported an error: ${e.slice(0, 300)}`)
  log('', '')
  log(
    '',
    `${spec.name}: ${many(v.stops, 'place')} looked at in ${Math.round((performance.now() - from) / 1000)} s. Pictures: shots/${spec.id}-*.jpg`,
  )
  for (const f of v.faults) log('WRONG', f)
  log(
    v.faults.length ? 'WRONG' : 'ok',
    v.faults.length ? `${many(v.faults.length, 'thing')} wrong` : 'nothing is wrong',
  )
}

export const SCENES = { destination }
destination.startsItself = true
destination.long = 8
