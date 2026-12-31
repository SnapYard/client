import type { Project } from '../../core/engineering.ts'
import { capacity, remaining, stride } from '../../core/engineering/delivery.ts'
import { div, click, tool, text, icon, type WorkshopUIEvents } from './labels.ts'

/** Leave the middle of the screen to the ordinary building tools. */
export function loading(p: Project, on: WorkshopUIEvents) {
  const count = p.design.length / stride
  const motor = remaining(p.design, 0),
    parcels = remaining(p.design, 1)
  const full = count + motor + parcels > capacity
  const step = text('')
  const line = text('')
  const guide = div('rw-loading-step', step, line)
  const tell = (badge: string, tip: string) => {
    if (badge !== step.textContent) step.textContent = badge
    if (tip !== line.textContent) line.textContent = tip
  }
  function choose(slot: number, remove: boolean) {
    if (remove) return tell('Remove', 'Tap a part you added.')
    if (full) return tell('Full', 'Remove an extra part.')
    if (slot === 0) return tell(3 - parcels + ' / 3', 'Tap the teal deck to fit the engine.')
    if (slot === 1)
      return tell(
        motor ? 'Cargo' : parcels === 2 ? '2 / 3' : '3 / 3',
        parcels === 2 ? 'Load a parcel over the back wheels.' : 'Load the second parcel.',
      )
    if (!motor && !parcels && count > 3) return tell('Ready', 'Beat 5.7 s with the spare for ★★★.')
    if (slot >= 2) return tell('Extra', count === capacity ? 'Remove a part first.' : 'Tap a free stud to attach it.')
    if (motor || parcels) return tell('Build', motor ? 'Select the engine.' : 'Select a red parcel.')
    tell('Ready', 'Test now or add a spare for ★.')
  }
  guide.setAttribute('aria-live', 'polite')
  const jobs = click('rw-jobs', on.map, icon('back', 19), 'Jobs')
  jobs.setAttribute('aria-label', 'Jobs')
  const total = div('rw-stock-total', icon('kit', 20), text(count + ' / ' + capacity))
  total.title = count + ' of ' + capacity + ' pieces used'
  const root = div(
    'rw-loading',
    jobs,
    guide,
    total,
    ...(p.record ? [tool('Restore best cart', 'replay', on.recall)] : []),
    tool('Clear the cart', 'reset', on.clear),
  )
  return { root, choose }
}
