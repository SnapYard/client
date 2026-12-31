import { BayStrip } from './bays.ts'
import type { TestFilm } from '../../core/engineering/replay.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { el } from '../dom.ts'
import { click, div, icon, text, tool } from './labels.ts'
import { stats } from './telemetry.ts'

const speed = [0.5, 0.25, 1]
/** Controls affect the local view only. Even the time and gauges come from the recorded test. */
export class Viewer {
  private film: TestFilm
  private job: Job
  private cursor: number
  private previous = -1
  private playing = true
  private rate = 0
  private slider = el('input', { type: 'range', className: 'rw-seek', step: 'any' })
  private toggleButton = tool('Pause replay', 'pause', () => this.toggle())
  private pace = click('rw-pace', () => this.faster(), '½×')
  private clock = text('', 'rw-clock')
  private title = text('')
  private a = text('')
  private b = text('')
  private bridge?: BayStrip
  readonly root = div('rw-film')
  constructor(job: Job, film: TestFilm, close: () => void) {
    this.film = film
    this.job = job
    this.cursor = film.focus()
    const slider = this.slider
    // A 120 Hz impact rarely lies on a millisecond tick. Preserve the terminal frame.
    slider.min = String(film.start)
    slider.max = String(film.end)
    slider.setAttribute('aria-label', 'Replay position in seconds')
    slider.oninput = () => {
      this.cursor = slider.valueAsNumber >= film.end - 0.0005 ? film.end : slider.valueAsNumber
      this.playing = false
      this.label()
    }
    slider.onkeydown = e => {
      const delta = {
        ArrowLeft: -0.1,
        ArrowRight: 0.1,
        ArrowDown: -0.1,
        ArrowUp: 0.1,
        PageDown: -1,
        PageUp: 1,
        Home: -Infinity,
        End: Infinity,
      }
      if (!Object.hasOwn(delta, e.key)) return
      e.stopPropagation()
      e.preventDefault()
      this.cursor = Math.max(film.start, Math.min(film.end, this.cursor + delta[e.key as keyof typeof delta]))
      slider.value = String(this.cursor)
      this.playing = false
      this.label()
    }
    this.pace.title = 'Change replay speed'
    this.pace.setAttribute('aria-label', 'Change replay speed')
    const info = div('rw-measure', div('', icon('replay', 17), text('Replay'), this.title), div('', this.a, this.b))
    if (job === 'bridge') {
      this.bridge = new BayStrip()
      info.append(this.bridge.root)
    }
    this.root.append(
      info,
      div('rw-picker', this.toggleButton, slider, this.clock, this.pace),
      tool('Back to results', 'close', close),
    )
  }
  private label() {
    const atEnd = this.cursor >= this.film.end - 0.0005
    const label = this.playing ? 'Pause replay' : atEnd ? 'Play from start' : 'Play replay'
    this.toggleButton.replaceChildren(icon(this.playing ? 'pause' : atEnd ? 'replay' : 'play'))
    this.toggleButton.setAttribute('aria-label', label)
    this.toggleButton.title = label
  }
  toggle() {
    if (!this.playing && this.cursor >= this.film.end - 0.0005) this.cursor = this.film.start
    this.playing = !this.playing
    this.label()
  }
  private faster() {
    this.rate = (this.rate + 1) % speed.length
    this.pace.textContent = ['½×', '¼×', '1×'][this.rate]
  }
  step(now: number) {
    const dt = this.previous < 0 ? 0 : Math.max(0, Math.min(0.12, now - this.previous))
    this.previous = now
    if (this.playing) {
      this.cursor = Math.min(this.film.end, this.cursor + speed[this.rate] * dt)
      if (this.cursor >= this.film.end) {
        this.playing = false
        this.label()
      }
    }
    const r = this.film.read(this.cursor)
    this.bridge?.update(r.bays)
    const [title, k1, v1, k2, v2] = stats(this.job, r)
    this.slider.value = String(this.cursor)
    this.slider.style.setProperty(
      '--elapsed',
      (100 * (this.cursor - this.film.start)) / (this.film.end - this.film.start) + '%',
    )
    this.clock.textContent = this.cursor.toFixed(2) + ' s'
    this.title.textContent = title
    this.a.textContent = k1 + ' ' + v1
    this.b.textContent = k2 + ' ' + v2
    return r
  }
}
