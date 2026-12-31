import { el, svg } from './dom.ts'

/** A heading, distance and a pointer in the camera's frame. No world-space tags over the scenery. */
export class Sailing {
  private readonly heading = el('strong')
  private readonly distance = el('span')
  private readonly needle = el(
    'i',
    {},
    svg('<path d="M12 2 21 21 12 17 3 21Z" fill="currentColor" stroke-width="1.4"/>'),
  )
  private readonly note = el('small', { hidden: true })
  readonly root = el('div', { className: 'sailing', hidden: true }, this.needle, this.heading, this.distance, this.note)
  set(name: string, meters: number, angle: number, note = '', badge?: string) {
    const text = badge ?? Math.max(0, Math.round(meters)) + ' m'
    if (this.note.textContent !== note) {
      this.note.textContent = note
      this.note.hidden = !note
      this.root.classList.toggle('lookout', !!note)
    }
    if (this.heading.textContent !== name) this.heading.textContent = name
    if (this.distance.textContent !== text) this.distance.textContent = text
    this.needle.style.transform = 'rotate(' + angle + 'rad)'
    this.root.hidden = false
  }
}
