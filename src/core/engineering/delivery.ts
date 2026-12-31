import { STUD, PLATE } from '../units.ts'
import { def } from '../catalog.ts'

/** Only a tray index and a grid pose cross the wire. A half-stud center permits
 * odd widths. Directions are quarter turns on this four-stud-wide chassis. */
export const stock = [
  { id: 'engine-small', paint: 'Light Gray', name: 'Engine', count: 1 },
  { id: 'brick-2x4', paint: 'Red', name: 'Parcel', count: 2 },
  { id: 'plate-2x4', paint: 'Yellow', name: 'Plate', count: 2 },
  { id: 'lamp-head', paint: 'White', name: 'Light', count: 2 },
  { id: 'brick-1x2', paint: 'Teal', name: 'Brick', count: 2 },
] as const
export const capacity = 5
export const stride = 5
export type Placement = [slot: number, x2: number, y: number, z2: number, turn: number]
/** Quantize a normal placement only after checking the original pose. */
export function placement(
  id: string,
  p: { x: number; y: number; z: number },
  q: { x: number; y: number; z: number; w: number },
): Placement | null {
  const slot = stock.findIndex(item => item.id === id)
  if (slot < 0 || Math.abs(q.x) > 0.0001 || Math.abs(q.z) > 0.0001) return null
  const grid = [(p.x * 2) / STUD, p.y / PLATE, (p.z * 2) / STUD, (4 * Math.atan2(q.y, q.w)) / Math.PI]
  if (!grid.every(n => Number.isFinite(n) && Math.abs(Math.round(n) - n) < 0.0001)) return null
  const [x, y, z, turn] = grid.map(n => Math.round(n) || 0)
  return [slot, x, y, z, turn & 3]
}
export function remaining(d: number[], slot: number) {
  let n: number = stock[slot].count
  for (let i = 0; i < d.length; i += stride) if (d[i] === slot) n--
  return n
}
export function cargoNeeded(d: number[]) {
  if (remaining(d, 0)) return 'Snap an engine to the cart'
  const n = remaining(d, 1)
  if (n) return n === 2 ? 'Load two red parcels' : 'Load one more red parcel'
  return ''
}

/** All the supplied pieces have rectangular, fully tubed bases. Validate their
 * occupied cells and load paths on the host, including on removal or restore.
 * The starter's seat uses the middle two studs of rows 6 and 7. */
export function checkLoad(d: unknown): string {
  if (!Array.isArray(d) || d.length % stride || d.length > stride * capacity) return 'The cart holds five pieces'
  for (let i = 0; i < d.length; i++) if (!Number.isSafeInteger(d[i])) return 'Snap to whole studs'
  const cells = new Uint8Array(4 * 12 * 10)
  const left = stock.map(s => Number(s.count))
  // 1 is a studded top. 2 is occupied, without an exposed stud.
  cells.fill(1, 0, 48)
  for (let y = 1; y <= 5; y++) for (const z of [6, 7]) for (const x of [1, 2]) cells[y * 48 + z * 4 + x] = 2
  for (let i = 0; i < d.length; i += stride) {
    const [slot, x, y, z, turn] = d.slice(i, i + stride)
    if (slot < 0 || slot >= stock.length || turn < 0 || turn >= 4) return 'Use a piece from this tray'
    if (--left[slot] < 0) return 'No more of that piece in this tray'
    const p = def(stock[slot].id)
    const w = turn % 2 ? p.d : p.w,
      depth = turn % 2 ? p.w : p.d
    const a = (4 + x - w) / 2,
      b = (12 + z - depth) / 2
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < 0 ||
      a + w > 4 ||
      b < 0 ||
      b + depth > 12 ||
      y < 1 ||
      y + p.h > 10
    )
      return 'Keep the piece on the teal deck'
    let attached = false
    for (let j = b; j < b + depth; j++)
      for (let k = a; k < a + w; k++) {
        const cell = y * 48 + 4 * j + k
        if (cells[cell - 48] === 1) attached = true
        for (let h = 0; h < p.h; h++) {
          if (cells[cell + 48 * h]) return 'That spot is occupied'
          cells[cell + 48 * h] = h === p.h - 1 && !p.engine ? 1 : 2
        }
      }
    if (!attached) return 'Each piece needs studs underneath'
  }
  return ''
}
