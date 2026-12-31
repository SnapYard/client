import { Freight } from './engineering/freight.ts'
import { Ropeway } from './engineering/cable.ts'
import { blank, contracts, cost, partsStar, indexOf, missing, valid } from './engineering/contracts.ts'
import { checkLoad, stride, type Placement } from './engineering/delivery.ts'
import { jobs, kitJobs, benches, totalStars, type Job } from './engineering/sites.ts'
import { LiveRun, TestFilm } from './engineering/replay.ts'
import { RoadTest } from './engineering/road.ts'
import { Rescue, Flood } from './engineering/water.ts'
import { Egg, Lift } from './engineering/air.ts'
import { fresh, type Run, type Physics, type Trial } from './engineering/test-rig.ts'

/** The host supplies all parts, whether a socket choice or a pose on the training deck. */
export type WorkshopAct = { do: 'workshop'; job: Job } & (
  | { action: 'join' | 'leave' }
  | { action: 'place'; piece: Placement; version: number }
  | { action: 'remove'; index: number; version: number }
  | { action: 'fit'; socket: number; choice: number; version: number }
  | { action: 'clear' | 'undo' | 'redo' | 'recall' | 'test' | 'abort'; version: number }
)
export interface Draft {
  design: number[]
  stars: number
  best: number
  record?: number[]
}
export interface Project extends Draft {
  version: number
  driver: number
  run: Run | null
}
export type Book = Partial<Record<Job, Draft>> & { carried?: number }
export const makeTrial = (api: Physics, j: Job, d: number[]): Trial => {
  switch (j) {
    case 'egg':
      return new Egg(api, d)
    case 'lift':
      return new Lift(api, d)
    case 'flood':
      return new Flood(api, d)
    case 'rescue':
      return new Rescue(api, d)
    default:
      return new RoadTest(api, j, d)
  }
}
export const rating = (j: Job, d: number[], run: Run) =>
  run.pass ? 1 + Number(run.bonus) + Number(partsStar(j, cost(j, d))) : 0

const integer = (n: number, atMost: number) => Number.isSafeInteger(n) && n >= 0 && n <= atMost
function goodDraft(job: Job, p: Draft | undefined): p is Draft {
  return (
    !!p &&
    valid(job, p.design) &&
    integer(p.stars, 3) &&
    integer(p.best, contracts[job].max) &&
    (p.record === undefined || (p.stars > 0 && !missing(job, p.record)))
  )
}
function goodRun(r: Run) {
  if (!r || typeof r !== 'object') return false
  if (r.tires !== undefined) {
    const a = r.tires
    if (!Array.isArray(a) || a.length !== 16) return false
    for (let i = 0; i < 16; i++)
      if (!Number.isFinite(a[i]) || Math.abs(a[i]) > [0.5, Math.PI, 10000, 1000][i % 4]) return false
  }
  if (r.panels !== undefined) {
    const { panels, stage } = r
    if (
      !integer(stage, 6) ||
      !stage ||
      !Array.isArray(panels) ||
      panels.length !== (stage === 1 || stage === 6 ? 14 : 21) ||
      !panels.every(v => Number.isFinite(v) && Math.abs(v) < 200)
    )
      return false
    for (let i = 3; i < panels.length; i += 7)
      if (Math.abs(Math.hypot(...panels.slice(i, i + 4)) - 1) > 0.02) return false
  }
  if (r.walls !== undefined) {
    if (!Array.isArray(r.walls) || r.walls.length !== 3) return false
    for (const wall of r.walls) {
      if (
        !Array.isArray(wall) ||
        ![0, 1, 29].includes(wall.length) ||
        !wall.every(n => Number.isFinite(n) && Math.abs(n) < 200)
      )
        return false
      for (let i = 4; i < wall.length; i += 7)
        if (Math.abs(Math.hypot(...wall.slice(i, i + 4)) - 1) > 0.02) return false
    }
  }
  for (const list of [r.bays, r.peaks]) {
    if (list !== undefined && (!Array.isArray(list) || list.length !== 6 || !list.every(n => integer(n, 2000))))
      return false
  }
  for (const [k, v] of Object.entries(fresh())) {
    const n = r[k as keyof Run]
    if (
      typeof n !== typeof v ||
      (typeof n === 'number' && (!Number.isFinite(n) || Math.abs(n) > 10000)) ||
      (typeof n === 'string' && n.length > 180)
    )
      return false
  }
  return (
    integer(r.stage, 6) &&
    r.t >= 0 &&
    r.t < 60 &&
    r.progress >= 0 &&
    r.progress <= 1 &&
    Math.abs(Math.hypot(r.qx, r.qy, r.qz, r.qw) - 1) < 0.02
  )
}

/** Said to somebody who works at a bench that they have not come to: as far as the host knows. */
export const AWAY = 'Visit this workbench first'
export class Engineering {
  readonly freight = new Freight()
  readonly ropeway = new Ropeway()
  readonly benches = new Map<Job, Project>()
  private undo = new Map<Job, number[][]>()
  private redo = new Map<Job, number[][]>()
  private films = new Map<Job, TestFilm>()
  film(j: Job) {
    return this.films.get(j)!
  }
  private watching = new Map<Job, LiveRun>()
  private arrived = false
  onPrize?: () => void
  shown(j: Job) {
    return this.watching.get(j)?.shown ?? this.at(j).run
  }
  watch(dt: number) {
    if (!this.watching.size) return
    for (const [j, live] of this.watching) if (live.step(dt, this.film(j))) this.watching.delete(j)
    this.revision++
  }
  private active = new Map<Job, Trial>()
  private visiting = new Map<number, Job>()
  private api: Physics
  /** A visit can earn new prizes together. Just looking at another player's trophy cabinet doesn't copy it. */
  priorPrizes = 0
  /** Awards kept from the eight-job island. They decorate that hall but never count as stars. */
  carried = 0
  get trophy() {
    return this.complete || this.carried > 0
  }
  /** Visitors can earn the current milestones together, even in a hall with an older trophy. */
  get outfits() {
    return this.arrived ? this.prizes : Math.max(this.prizes, this.carried)
  }
  get complete() {
    return this.completed === jobs.length
  }
  get next() {
    return benches.find(j => !this.at(j).stars)
  }
  get prizes() {
    return this.score === totalStars ? 2 : this.complete ? 1 : 0
  }
  revision = 0
  constructor(api: Physics) {
    this.api = api
    for (const j of benches) {
      this.benches.set(j, { design: blank(j), stars: 0, best: 0, version: 0, driver: 0, run: null })
      this.undo.set(j, [])
      this.redo.set(j, [])
      this.films.set(j, new TestFilm(j))
    }
  }
  get completed() {
    return jobs.filter(j => this.at(j).stars > 0).length
  }
  get score() {
    return jobs.reduce((s, j) => s + this.at(j).stars, 0)
  }
  at(j: Job) {
    return this.benches.get(j)!
  }
  leave(who: number) {
    this.visiting.delete(who)
  }
  ask(who: number, a: WorkshopAct) {
    const j = a.job
    if (indexOf(j) < 0) return 'Choose a workshop'
    if (a.action === 'join') {
      this.visiting.set(who, j)
      return ''
    }
    if (a.action === 'leave') {
      if (this.visiting.get(who) === j) this.leave(who)
      return ''
    }
    if (this.visiting.get(who) !== j) return AWAY
    const p = this.at(j),
      history = this.undo.get(j)!
    if (!('version' in a) || a.version !== p.version) return 'Someone just changed this design. Try again.'
    if (this.active.has(j)) {
      if (a.action !== 'abort') return 'Test in progress'
      if (who !== 0 && p.driver !== who) return 'Only the test starter or host can stop it'
      this.close(j)
      p.run = null
    } else if (a.action === 'test') {
      const problem = missing(j, p.design)
      if (problem) return problem
      const trial = makeTrial(this.api, j, p.design.slice())
      this.active.set(j, trial)
      p.run = trial.run
      p.driver = who
    } else {
      let next: number[]
      const redo = this.redo.get(j)!
      if (a.action === 'undo' || a.action === 'redo') {
        const flip = a.action === 'undo'
        const last = (flip ? history : redo).pop()
        if (!last) return 'Nothing to ' + a.action + ' at this bench'
        ;(flip ? redo : history).push(p.design)
        next = last
      } else {
        if (a.action === 'clear') next = blank(j)
        else if (a.action === 'recall') {
          if (!p.record) return 'Finish this job first'
          next = p.record.slice()
        } else if (a.action === 'place' || a.action === 'remove') {
          if (j !== 'delivery') return 'This bench uses sockets'
          next = p.design.slice()
          if (a.action === 'place') {
            if (!Array.isArray(a.piece) || a.piece.length !== stride) return 'Pick a piece from the tray'
            next.push(...a.piece)
          } else {
            if (!integer(a.index, p.design.length / stride - 1)) return 'Choose a piece you added'
            next.splice(a.index * stride, stride)
          }
          const why = checkLoad(next)
          if (why) return why
        } else if (a.action === 'fit' && j !== 'delivery') {
          if (!integer(a.socket, p.design.length - 1) || !integer(a.choice, contracts[j].tray[a.socket].picks.length))
            return 'That part isn’t in this tray'
          next = p.design.slice()
          next[a.socket] = a.choice
        } else return 'That isn’t a workshop action'
        if (!valid(j, next)) return 'Remove a part first. This bench allows ' + contracts[j].max + ' pieces.'
        if (next.length === p.design.length && next.every((v, i) => v === p.design[i])) return ''
        redo.length = 0
        history.push(p.design)
        if (history.length > 64) history.shift()
      }
      p.design = next
      p.run = null
    }
    this.film(j).clear()
    p.version++
    this.revision++
    return ''
  }
  private close(j: Job) {
    this.active.get(j)?.dispose()
    this.active.delete(j)
  }
  step() {
    for (const [j, trial] of this.active) {
      trial.step()
      this.revision++
      const { run } = trial
      this.film(j).record(run)
      if (!run.done) continue
      const p = this.at(j)
      if (run.pass) {
        const before = this.prizes
        const stars = rating(j, p.design, run)
        const pieces = cost(j, p.design)
        if (stars > p.stars || (stars === p.stars && (!p.record || pieces < p.best))) {
          p.record = p.design.slice()
          p.stars = stars
          p.best = pieces
        }
        if (this.prizes > before) this.onPrize?.()
      }
      p.version++
      this.close(j)
    }
  }
  /** Save the blueprints only. Never save a moving vehicle, a broken bridge, or a visitor's kit. */
  book(): Book {
    const out: Book = { carried: this.carried }
    for (const [j, p] of this.benches)
      out[j] = { design: p.design.slice(), best: p.best, stars: p.stars, ...(p.record && { record: p.record.slice() }) }
    return out
  }
  restore(book?: Book, wardrobe = 0) {
    this.revision++
    for (const j of benches) {
      const p = book?.[j]
      // A retired part, a new budget or a damaged field does not revoke earned stars.
      // The piece count is derived from the *same* build as the record.
      if (!p) continue
      const stars = integer(p.stars, 3) ? p.stars : 0
      const record = stars && p.record && !missing(j, p.record) ? p.record.slice() : undefined
      const design = valid(j, p.design) ? p.design.slice() : blank(j)
      Object.assign(this.at(j), { design, stars, record, best: record ? cost(j, record) : 0 })
    }
    // Some old books already had a practice cart. Only its owner's wardrobe distinguishes
    // those books from a nine-job island with one job still to go. Save zero explicitly too.
    if (book) {
      const old = book.carried ?? (book.delivery ? wardrobe : 2)
      const tier = Math.min(...kitJobs.map(j => (book[j] ? this.at(j).stars : 0)))
      this.carried = integer(old, 2) && tier > 0 ? Math.min(old, tier === 3 ? 2 : 1) : 0
    }
  }
  /** Full state on arrival. Afterwards send changes and only live motion. */
  snapshot(known?: Map<Job, number>): [Job, Project][] {
    const list: [Job, Project][] = []
    for (const [j, p] of this.benches)
      if (!known || p.version !== known.get(j) || this.active.has(j)) {
        list.push([j, { ...p, design: p.design.slice(), record: p.record?.slice(), run: p.run && { ...p.run } }])
        known?.set(j, p.version)
      }
    return list
  }
  receive(list: [Job, Project][], arrival = false, carried = 0) {
    if (!Array.isArray(list) || list.length > benches.length) return false
    const seen = new Set<Job>()
    if (arrival && (list.length !== benches.length || !integer(carried, 2))) return false
    for (const entry of list) {
      if (!Array.isArray(entry) || entry.length !== 2) return false
      const [j, p] = entry
      if (seen.has(j)) return false
      seen.add(j)
      if (
        indexOf(j) < 0 ||
        !goodDraft(j, p) ||
        !integer(p.version, 1e9) ||
        !integer(p.driver, 1e9) ||
        (p.run !== null && !goodRun(p.run))
      )
        return false
    }
    const before = this.prizes
    for (const [j, p] of list) {
      const old = this.at(j)
      // An older frame must never resurrect a broken rig, even on a slow connection.
      if (
        !arrival &&
        (p.version < old.version || (p.version === old.version && old.run && (!p.run || p.run.t < old.run.t)))
      )
        continue
      const film = this.film(j)
      if (arrival || !p.run || (!p.run.done && p.version !== old.version) || p.version > old.version + 1) {
        film.clear()
        this.watching.delete(j)
      }
      if (p.run) {
        const frame = { ...p.run }
        film.record(frame)
        const live = this.watching.get(j)
        if (live) live.hear(frame)
        else if (!frame.done) this.watching.set(j, new LiveRun(frame))
      }
      this.benches.set(j, {
        design: p.design.slice(),
        record: p.record?.slice(),
        stars: p.stars,
        best: p.best,
        version: p.version,
        driver: p.driver,
        run: p.run && { ...p.run },
      })
    }
    if (arrival) this.carried = carried
    if (arrival && !this.arrived) {
      this.priorPrizes = this.prizes
      this.arrived = true
    } else if (this.prizes > before) this.onPrize?.()
    this.revision++
    return true
  }
}
