import * as THREE from 'three'
import { type Course, enter, mountOf } from '../core/course.ts'
import { ISLANDS } from '../core/island.ts'
import type { Game } from './game.ts'
import { ashore } from './trek.ts'
import { lap, page, sound, ui, visit, WORLD } from './page.ts'
import { readTimes, writeTimes } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'clock' | 'effects' | 'gates' | 'playing' | 'sim' | 'stage'>>

const _v4 = new THREE.Vector3()
const courseKey = (c: Course) => `${WORLD}/${c.spec.name}`
/**
 * Whether this is the island as this game has it. A host's island can have the name and the courses of a real one and be no trouble
 * to ride, so times ridden on anything else stay on the board for this visit, and are never written beside the player's own.
 */
const OURS = !visit || JSON.stringify(ISLANDS.find(i => i.id === WORLD)) === JSON.stringify(visit.island)
const passing: ReturnType<typeof readTimes> = {}
const times = () => (OURS ? readTimes() : passing)
const keep = (all: ReturnType<typeof readTimes>) => (OURS ? writeTimes(all) : true)

/** Timed runs: the gates, the clock and the board of best times. */
export class Runs {
  readonly game: Needs
  /** The last finish, shown for a while. */
  private finished: { time: number; text: string; left: number } | null = null
  private mounted: ReturnType<typeof mountOf> = null
  /** When we last said how to start a run. */
  private said = -Infinity
  private fastest: { key: string; time: number | null; run: object } | null = null

  constructor(game: Needs) {
    this.game = game
  }

  boards() {
    const all = times()
    if (this.game.gates)
      void document.fonts
        .load('60px "Lilita One"')
        .catch(() => {})
        .then(() => {
          for (const c of this.game.sim.courses.list) this.game.gates!.write(c, all[courseKey(c)] ?? [])
        })
  }
  /** Puts a time on the board and says how good it was. */
  private record(course: Course, time: number) {
    const all = times(),
      key = courseKey(course),
      was = all[key] ?? [],
      { board, place } = enter(was, { name: visit?.name || page.name || 'You', time, at: Date.now() })
    all[key] = board
    const kept = keep(all)
    this.game.gates!.write(course, board, place)
    if (place >= 0 && !kept) return 'This browser could not keep this time'
    return !place
      ? was.length
        ? `New best time, by ${(was[0].time - time).toFixed(2)} s`
        : 'First time on the board'
      : place > 0
        ? `Number ${place + 1} on the board`
        : 'Not quite on the board'
  }
  update(dt: number) {
    const { courses, character: c } = this.game.sim
    if (!this.game.gates || !lap) return
    for (const n of courses.news.splice(0)) {
      const { gates } = n.course
      if (n.type === 'start') {
        this.finished = null
        sound.bell(0)
        sound.bell(4, 130)
        ui.toast('Go! Follow the glowing gate')
      } else if (n.type === 'gate') {
        sound.bell(n.n)
        this.game.effects.sparks(c.pos, 14)
      } else if (n.type === 'finish') {
        for (const i of [0, 2, 3, 5]) sound.bell(i, i * 110)
        this.game.effects.sparks(c.pos, 40)
        const text = this.record(n.course, n.time)
        this.finished = { time: n.time, text, left: 9 }
      } else if (n.type === 'lost') ui.toast(`Run over at gate ${n.n + 1} of ${gates.length}`)
    }
    const { run } = courses,
      // Out on the open sand a rider is on the way somewhere else.
      ride = run || !this.game.sim.terrain.dry || ashore(c.pos) ? mountOf(c) : null,
      open = run?.course ?? courses.list.find(l => l.spec.ride === ride) ?? null
    if (ride && ride !== this.mounted && open && !run) {
      ui.toast(`Go through the checkered ${ride === 'eagle' ? 'ring' : 'arch'} to start ${open.spec.name}`)
      this.said = this.game.clock
    } else if (!ride && this.mounted && mountOf(c) && this.game.clock - this.said < 2.6) ui.hush()
    this.mounted = ride
    if (this.finished && (this.finished.left -= dt) < 0) this.finished = null
    const to = this.game.playing && ride && open && !this.finished ? open.gates[run?.next ?? 0] : null,
      f = this.finished
    lap.show(
      run
        ? {
            time: run.time,
            task: `Gate ${run.next + 1} of ${run.course.gates.length}`,
            best: this.quickest(run.course),
          }
        : f
          ? { time: f.time, task: f.text, best: null }
          : null,
      to && _v4.copy(to.at).setY(to.at.y + (ride === 'eagle' ? 0 : 9)),
      this.game.stage.camera,
    )
    this.game.gates.update(this.game.clock, c, run)
  }
  /** The time to beat, read once a run. */
  private quickest(course: Course) {
    const run = this.game.sim.courses.run!,
      key = courseKey(course)
    if (this.fastest?.run !== run) this.fastest = { key, run, time: times()[key]?.[0]?.time ?? null }
    return this.fastest.time
  }
}
