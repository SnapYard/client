import { Vector3 } from 'three'
import { PLATE, STUD } from '../units.ts'
import type { Category, Connector, ConnectorType, PartDef, Shape } from './types.ts'

type Options = Partial<Omit<PartDef, 'connectors' | 'shapes'>> & {
  density?: number
  /** Which stud cells exist on top. */
  studs?: (x: number, z: number) => boolean
  tubes?: (x: number, z: number) => boolean
  shapes?: Shape[]
  extra?: Connector[]
}

const UP = new Vector3(0, 1, 0)
const DOWN = new Vector3(0, -1, 0)

/** Makes the `part` function of one file of pieces, which adds to that file's list. */
export const addTo = (list: PartDef[]) =>
  function part(
    id: string,
    name: string,
    category: Category,
    mesh: string,
    w: number,
    d: number,
    h: number,
    tags = '',
    o: Options = {},
  ) {
    const { density = h <= 1 ? 210 : 150, studs, tubes, shapes, extra = [], ...rest } = o
    const connectors: Connector[] = []
    const links = o.links ?? 1
    for (let ix = 0; ix < w; ix++)
      for (let iz = 0; iz < d; iz++) {
        const x = (ix - (w - 1) / 2) * STUD
        const z = (iz - (d - 1) / 2) * STUD
        if (!tubes || tubes(ix, iz)) connectors.push({ type: 'tube', pos: new Vector3(x, 0, z), dir: DOWN, link: 0 })
        if (!studs || studs(ix, iz))
          connectors.push({ type: 'stud', pos: new Vector3(x, h * PLATE, z), dir: UP, link: links - 1 })
      }
    connectors.push(...extra)
    const volume = o.volume ?? w * d * h * STUD * STUD * PLATE
    list.push({
      id,
      name,
      category,
      mesh,
      w,
      d,
      h,
      tags,
      links,
      connectors,
      volume,
      mass: Math.max(1.5, volume * density),
      shapes: shapes ?? [box(w, d, 0, h)],
      ...rest,
    })
  }

export const box = (w: number, d: number, y0: number, y1: number, x = 0, z = 0, link = 0): Shape => ({
  kind: 'box',
  link,
  half: [(w * STUD) / 2, ((y1 - y0) * PLATE) / 2, (d * STUD) / 2],
  pos: [x * STUD, ((y0 + y1) * PLATE) / 2, z * STUD],
})
export const cyl = (r: number, y0: number, y1: number, link = 0): Shape => ({
  kind: 'cylinder',
  axis: 'y',
  link,
  radius: r * STUD,
  halfHeight: ((y1 - y0) * PLATE) / 2,
  pos: [0, ((y0 + y1) * PLATE) / 2, 0],
})
/** Extrudes a (z, y) outline, given in studs and plates, across the width of the part. */
export const prism = (w: number, outline: [number, number][]): Shape => ({
  kind: 'hull',
  link: 0,
  points: outline.flatMap(([z, y]) => [-w / 2, w / 2].flatMap(x => [x * STUD, y * PLATE, z * STUD])),
})
export const side = (
  x: number,
  y: number,
  z: number,
  dir: [number, number, number],
  type: ConnectorType = 'stud',
): Connector => ({
  type,
  pos: new Vector3(x, y, z),
  dir: new Vector3(...dir),
  link: 0,
})
export const none = () => false

/** Half a stud. */
export const h2 = STUD / 2
