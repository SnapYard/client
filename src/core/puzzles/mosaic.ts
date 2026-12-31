/** A mosaic: a picture in flat pieces with some cells left bare. It is solved when each of them holds a piece of the color that the picture needs there, whatever the shape of the piece. */
import { colorIndex, PARTS, type PartDef } from '../catalog.ts'
import { each, list, one, row, shape, text } from '../check.ts'
import { PLATE } from '../units.ts'
import { color, LETTER, quarters, WALL, wallOf, whole, type Cell, type Laid, type Wall } from './wall.ts'

export interface MosaicSpec extends Wall {
  /** A wall that says nothing is a mosaic. */
  kind?: 'mosaic'
  /** The color of the bare wall. */
  back: string
  /** The color that each letter of the picture stands for. */
  key: Record<string, string>
  /** A line for each row of studs, the top one first, with a letter for each stud from left to right. */
  picture: string[]
  /** Cells left bare: studs across and up to the lower left one, from the lower left of the wall, then width and height. */
  gaps: [across: number, up: number, width: number, height: number][]
}

/** The color the picture has at a stud, counted from the lower left. */
const colorAt = (p: MosaicSpec, i: number, j: number) => colorIndex(p.key[p.picture[p.size[1] - 1 - j][i]])

/** The bare cells: the stud in the middle of each, and the color it needs. */
export function mosaicCells(p: MosaicSpec, x = 0, z = 0) {
  const wall = wallOf(p, x, z),
    cells = new Map<string, Cell>()
  for (const [i0, j0, w, h] of p.gaps)
    for (let j = j0; j < j0 + h; j++)
      for (let i = i0; i < i0 + w; i++)
        cells.set(`${i},${j}`, { pos: wall.spot(i + 0.5, j + 0.5, PLATE), color: colorAt(p, i, j) })
  return [...cells.values()]
}

/** Plain rectangles of a kind, the largest first. */
const flats = (kind: 'Plates' | 'Tiles') =>
  PARTS.filter(d => d.category === kind && d.mesh === 'box').sort((a, b) => b.w * b.d - a.w * a.d)
const PLATES = flats('Plates'),
  TILES = flats('Tiles')

/** Covers every stud that has a color, each with one piece, using the largest that fit. */
function cover(p: MosaicSpec, x: number, z: number, off: number, kinds: PartDef[], colors: (number | null)[]) {
  const [w, h] = p.size,
    wall = wallOf(p, x, z),
    left = [...colors],
    out: Laid[] = []
  /** The color of all the studs under a piece here, or null. */
  const under = (i0: number, j0: number, a: number, b: number) => {
    const color = left[j0 * w + i0]
    for (let j = j0; j < j0 + b; j++) for (let i = i0; i < i0 + a; i++) if (left[j * w + i] !== color) return null
    return color
  }
  for (const def of kinds)
    for (const turned of def.w === def.d ? [false] : [false, true]) {
      const [a, b] = turned ? [def.d, def.w] : [def.w, def.d]
      for (let j = 0; j + b <= h; j++)
        for (let i = 0; i + a <= w; i++) {
          const color = under(i, j, a, b)
          if (color === null) continue
          for (let v = j; v < j + b; v++) left.fill(null, v * w + i, v * w + i + a)
          const quat = turned ? wall.quat.clone().multiply(quarters(1)) : wall.quat.clone()
          out.push({ def, color, pose: { pos: wall.spot(i + a / 2, j + b / 2, off), quat } })
        }
    }
  return out
}
/** The pieces of a sound mosaic: the plates of its back, then the picture that is laid over them. */
export function mosaicPieces(p: MosaicSpec, x = 0, z = 0) {
  const [w, h] = p.size,
    back = colorIndex(p.back),
    picture: (number | null)[] = []
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) picture.push(colorAt(p, i, j))
  for (const [i, j, a, b] of p.gaps) for (let v = j; v < j + b; v++) picture.fill(null, v * w + i, v * w + i + a)
  return {
    back: cover(p, x, z, 0, PLATES, Array<number>(w * h).fill(back)),
    picture: cover(p, x, z, PLATE, TILES, picture),
  }
}

const MOSAIC = shape({
  ...WALL,
  'kind?': one(['mosaic']),
  back: color,
  key: each(
    (v, at, say) => {
      if (typeof v !== 'string' || !LETTER.test(v)) say(`${at} should be one plain letter or sign`)
    },
    color,
    1,
    20,
  ),
  picture: list(text(48), 4, 24),
  gaps: list(row(whole(0, 47), whole(0, 23), whole(1, 48), whole(1, 24)), 1, 60),
})
/** Everything wrong with a puzzle, in plain words. Safe to give anything, from anyone. */
export function checkMosaic(v: unknown, at: string): string[] {
  const out: string[] = []
  MOSAIC(v, at, p => out.push(p))
  if (out.length) return out
  const p = v as MosaicSpec,
    [w, h] = p.size
  if (p.picture.length !== h) out.push(`${at}.picture has ${p.picture.length} rows, and size says ${h}`)
  p.picture.forEach((line, n) => {
    if (line.length !== w) out.push(`${at}.picture[${n}] is ${line.length} letters long, and size says ${w}`)
    for (const c of new Set(line)) if (!Object.hasOwn(p.key, c)) out.push(`${at}.picture[${n}]: ${c} is not in key`)
  })
  const bare = new Set<string>()
  p.gaps.forEach(([i, j, a, b], n) => {
    if (i + a > w || j + b > h) out.push(`${at}.gaps[${n}] goes past the edge of the wall`)
    let twice = false
    for (let y = j; y < j + b; y++)
      for (let x = i; x < i + a; x++) {
        twice ||= bare.has(`${x},${y}`)
        bare.add(`${x},${y}`)
      }
    if (twice) out.push(`${at}.gaps[${n}] lies over another gap`)
  })
  return out
}
