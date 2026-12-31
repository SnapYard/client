import { BayStrip } from './bays.ts'
import { boardingTime, feetOnPier, late } from '../../core/engineering/channel.ts'
import { jobs, type Job } from '../../core/engineering/sites.ts'
import { finishAt } from '../../core/engineering/road.ts'
import { contracts, cost, partsGoal, partsStar } from '../../core/engineering/contracts.ts'
import { staff } from '../../core/engineering/crew.ts'
import { tilt, type Run } from '../../core/engineering/test-rig.ts'
import { rating } from '../../core/engineering.ts'
import { div, click, face, icon, stars, text, heading, type Images, type WorkshopUIEvents } from './labels.ts'
const seconds = (t: number, j: Job) =>
  t.toFixed(j === 'delivery' || j === 'derby' || j === 'climb' || j === 'rescue' ? 2 : 1) + ' s'
const degrees = (x: number) => Math.round(x) + '°'
const meters = (x: number) => Math.max(0, x).toFixed(1) + ' m'
const speed = (v: number) => Math.round(Math.abs(v) * 3.6) + ' km/h'
const percentage = (x: number) => Math.round(x * 100) + '%'
const load = (x: number) => x.toFixed(1) + ' g'

function rescueStage(r: Run) {
  if (r.peak >= 12) return 'Too much tilt'
  if (!r.stage) return r.note ? 'Missed Pip' : 'Find Pip'
  if (r.t - r.detail < boardingTime) return 'Boarding'
  if (late(r.time || r.t)) return r.time ? 'Arrived late' : 'Over 16 s'
  if (r.time) return r.t - r.time >= feetOnPier ? 'Pip ashore' : 'Tied up'
  return r.measure < 7 ? 'Docking' : 'Back to shore'
}

function liftStage(r: Run) {
  if (r.pass) return 'Steady'
  if (r.note) return r.y > 0.12 && !r.done ? 'Power cut' : 'Grounded'
  if (tilt(r) > 14) return 'Off balance'
  if (r.y >= 14) return 'Hold steady'
  if (r.y > 0.1) return r.speed < -0.25 ? 'Dropping' : 'Lifting'
  return r.detail < 0.99 ? 'Powering up' : 'Grounded'
}

export function stats(j: Job, r: Run) {
  switch (j) {
    case 'delivery':
      return [
        r.note ? 'Stopped' : r.time ? 'Delivered' : r.speed < -0.25 ? 'Slipping' : '18 m in 10 s',
        'Distance',
        meters(Math.max(0, -r.z)),
        'Speed',
        speed(r.speed),
      ]
    case 'jump': {
      const tipped = r.stage === 1 && !!r.time
      const hit = r.stage === 2 || tipped
      return [
        r.note
          ? 'Rough landing'
          : r.time
            ? 'Across the line'
            : r.stage === 0
              ? 'Approach'
              : r.stage === 1
                ? 'Airborne'
                : 'Landing',
        hit ? 'Impact' : 'Speed',
        hit ? load(r.detail) : speed(r.speed),
        tipped ? 'Peak tilt' : 'Tilt',
        degrees(hit ? r.peak : tilt(r)),
      ]
    }
    case 'bridge':
      return [
        r.stage ? 'Bay ' + r.stage + ' failed' : r.time ? 'Across the line' : -r.z < 16 ? 'Approach' : 'Crossing',
        'Calc. stress',
        percentage(r.measure),
        'Peak',
        percentage(r.peak),
      ]
    case 'climb':
      return [
        r.note ? 'Stopped' : r.time ? 'At the lodge' : 'Climbing',
        'Height',
        meters(r.measure),
        r.pass ? 'At gate' : 'Speed',
        speed(r.pass ? r.detail : r.speed),
      ]
    case 'egg':
      return [r.note ? 'Cracked' : r.stage ? 'Touchdown' : 'Falling', 'Height', meters(r.measure), 'Peak', load(r.peak)]
    case 'derby':
      return [
        r.note ? 'Stopped' : r.time ? 'Across the line' : 'Walls broken',
        'Walls',
        r.stage + ' / 3',
        r.pass ? 'At gate' : 'Speed',
        speed(r.pass ? r.measure : r.speed),
      ]
    case 'lift':
      return r.done && !r.pass
        ? [liftStage(r), 'At cutoff', meters(r.measure), 'Peak tilt', degrees(r.peak)]
        : [liftStage(r), 'Height', meters(r.y), 'Tilt', degrees(tilt(r))]
    case 'rescue':
      return [rescueStage(r), !r.stage ? 'To Pip' : 'To dock', meters(r.measure), 'Peak tilt', degrees(r.peak)]
    case 'flood':
      return [
        r.done
          ? r.pass
            ? 'Radio dry'
            : 'Deck flooded'
          : r.measure < -0.017
            ? 'Taking water'
            : r.detail >= 8
              ? 'Lock full'
              : 'Lock filling',
        r.note ? 'Over rim' : 'Water rise',
        r.note ? Math.round(-r.measure * 100) + ' cm' : meters(r.detail),
        !r.done && r.t <= 1.2 ? 'Tilt' : 'Peak tilt',
        degrees(!r.done && r.t <= 1.2 ? tilt(r) : r.peak),
      ]
  }
}
export class Gauges {
  private bridge?: BayStrip
  private fill = div('rw-fill')
  private phase = text('')
  private fields = [text(''), text(''), text(''), text('')]
  private time = text('')
  readonly root = div('rw-live')
  constructor(j: Job, abort: boolean, on: WorkshopUIEvents) {
    if (j === 'bridge') this.bridge = new BayStrip()
    const bar = div(
      'rw-head',
      div('rw-line', heading(contracts[j].name), this.phase),
      this.bridge?.root ?? div('rw-meter', this.fill),
    )
    const info = div(
      'rw-readouts',
      div('', this.fields[0], this.fields[1]),
      div('', text('Time'), this.time),
      div('', this.fields[2], this.fields[3]),
    )
    this.root.append(bar, info)
    if (abort) this.root.append(click('rw-stop', on.abort, icon('stop', 16), 'Stop'))
  }
  update(j: Job, r: Run) {
    const [phase, ...fields] = stats(j, r)
    this.phase.textContent = phase
    this.time.textContent = seconds(r.time || r.t, j)
    if (this.bridge) this.bridge.update(r.bays)
    else this.fill.style.width = percentage(r.progress)
    fields.forEach((v, i) => {
      if (v !== this.fields[i].textContent) this.fields[i].textContent = v
    })
  }
}

export function result(a: Images, j: Job, r: Run, d: number[], last: boolean, on: WorkshopUIEvents) {
  const spec = contracts[j],
    base = spec.giver,
    used = cost(j, d)
  const n = rating(j, d, r)
  const row = (won: boolean, line: string) => div('rw-medal' + (won ? ' won' : ''), icon('star', 20), text(line))
  const page = div(
    'rw-card rw-result' + (!r.pass ? ' retry' : ''),
    div('rw-byline', face(a, base), text(staff[base].short + '  •  ' + spec.name)),
  )
  const title = div(
    'rw-outcome',
    heading(r.pass ? (last ? 'All jobs done!' : j === 'delivery' ? 'Delivered!' : 'Job done!') : 'Back to the bench'),
  )
  if (r.pass) title.append(stars(n, true))
  page.append(title)
  page.append(div('rw-quote', r.pass ? spec.win : r.note))
  const [, key1, v1, key2, v2] = stats(j, r)
  if (j === 'bridge' && r.peaks) {
    const strip = new BayStrip(true)
    strip.update(r.peaks)
    page.append(
      div('rw-peak-card', div('rw-line', text('Calculated peak stress'), text(seconds(r.time || r.t, j))), strip.root),
    )
  } else if (j === 'delivery' && r.pass) {
    page.append(
      div(
        'rw-summary',
        text(finishAt.delivery + ' m'),
        text('At gate ' + Math.round(r.measure * 3.6) + ' km/h'),
        text(seconds(r.time, j)),
      ),
    )
  } else page.append(div('rw-summary', text(key1 + ' ' + v1), text(key2 + ' ' + v2), text(seconds(r.time || r.t, j))))
  if (r.pass)
    page.append(
      div(
        'rw-goals',
        row(true, spec.goal),
        row(partsStar(j, used), partsGoal(j) + '  •  ' + used + ' used'),
        row(r.bonus, spec.target),
      ),
    )
  page.append(
    r.pass
      ? click('rw-primary', on.next, last ? 'Back to Rivet' : 'Next job', icon('arrow'))
      : click('rw-primary', on.again, icon('wrench'), 'Adjust build'),
    r.pass
      ? click('rw-link', on.again, icon('wrench', 18), 'Improve build')
      : click('rw-link', on.map, icon('map', 18), 'All ' + jobs.length + ' jobs'),
  )
  return page
}
