import { COLORS } from '../core/catalog.ts'
import { FINISHES, type Visit } from '../core/garage.ts'
import { el, svg } from './dom.ts'

/** Part of the driver hints. C steps through the same row of paints in the workshop. */
export function serviceStrip({ raised, color }: Visit) {
  const wrench = el(
    'i',
    {},
    svg('<path d="M14 3a6 6 0 0 0-4 8l-7 7a2.2 2.2 0 1 0 3 3l7-7a6 6 0 0 0 8-7l-4 4-4-4 4-4z"/>', 20),
  )
  const row = el('div', { className: 'bench' }, wrench, el('b', { textContent: raised ? 'On the lift' : 'Garage' }))
  if (!raised || color === null) return row
  const paints = el('div', { className: 'finishes' })
  for (const id of FINISHES) {
    const sample = el('i', { className: id === color ? 'current' : '' })
    sample.style.backgroundColor = '#' + COLORS[id].hex.toString(16).padStart(6, '0')
    paints.append(sample)
  }
  row.append(paints, el('strong', { textContent: COLORS[color].name }))
  return row
}
