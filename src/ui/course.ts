import type { PerspectiveCamera, Vector3 } from 'three'
import { Vector3 as V } from 'three'
import { clock } from '../core/course.ts'
import { icon } from './icons.ts'
import { el, svg } from './dom.ts'

const _v = new V()
/** The clock for a timed run, and a pointer to the next gate wherever you are looking. */
export class CourseHud {
  readonly root = el('div', { className: 'run' })
  private readonly time = el('strong')
  private readonly task = el('span')
  private readonly best = el('span', { className: 'best' })
  private readonly top = el('div', { className: 'clock tray' }, icon('timer'), this.task, this.time, this.best)
  private readonly far = el('span')
  private readonly arrow = el('i')
  private readonly mark = el('div', { className: 'mark' }, this.arrow, this.far)
  constructor() {
    this.arrow.replaceChildren(svg('<path d="M12 3 20 19 12 15 4 19z" fill="currentColor"/>', 34))
    this.top.hidden = this.mark.hidden = true
    this.root.append(this.top, this.mark)
  }
  /** `at` is the gate to point to. */
  show(s: { time: number; task: string; best: number | null } | null, at: Vector3 | null, camera: PerspectiveCamera) {
    this.top.hidden = !s
    document.body.classList.toggle('timing', !!s)
    if (s) {
      this.time.textContent = clock(s.time)
      if (this.task.textContent !== s.task) this.task.textContent = s.task
      const b = s.best === null ? '' : `Best ${clock(s.best)}`
      if (this.best.textContent !== b) this.best.textContent = b
    }
    this.mark.hidden = !at
    if (!at) return
    const away = at.distanceTo(camera.position)
    _v.copy(at).applyMatrix4(camera.matrixWorldInverse)
    const behind = _v.z > 0
    _v.applyMatrix4(camera.projectionMatrix)
    let x = behind ? -_v.x : _v.x,
      y = behind ? -Math.abs(_v.y) - 1 : _v.y
    const low = y < 0 ? 0.5 : 0.62,
      out = behind || Math.abs(x) > 0.86 || Math.abs(y) > low
    if (out) {
      const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / low, 1e-6)
      x /= k
      y /= k
    }
    this.mark.style.transform = `translate(-50%, -50%) translate(${(((x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - y) / 2) * innerHeight).toFixed(1)}px)`
    // On screen it hangs over the gate and points down at it; off screen it sits at the edge and points the way.
    this.arrow.style.transform = `rotate(${(out ? Math.atan2(x * innerWidth, y * innerHeight) : Math.PI).toFixed(3)}rad)`
    this.far.textContent = `${Math.round(away)} m`
  }
}
