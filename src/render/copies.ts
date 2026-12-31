import * as THREE from 'three'

/**
 * Whether faces of this material take their light from their points, and not from a picture. Both names mean the same to
 * blender/lightmap.py. `rock` has the surface of weathered stone as well (rock.ts), and nothing gets that by any other name.
 */
export const atPoints = (material: string) => material === 'ornament' || material === 'rock'

/** How many points there are in a row of the picture that keeps their light: WIDE in blender/lightmap.py. */
const WIDE = 512

/**
 * Puts back what a model's file holds only once. Ornament repeats: a column's flowers, the studs of a frieze. blender/lightmap.py
 * keeps one of each, and a list of where the others stand, how they are turned, and which points of the light are theirs. The
 * list comes as points: how far to move, `_whence` (the first light point of the thing to repeat, in two halves with the quarter
 * turns in between, how many light points it has, and the rows in their picture) and `_whither` (the copy's own first light point).
 * In such a model the UVs of the ornament are the numbers of its light points, in two halves.
 */
export function spread(ornament: THREE.BufferGeometry, list: THREE.BufferGeometry) {
  // A browser may hold on to a file from before the numbers were kept this way. Then one of each is better than a heap of pieces.
  if (ornament.attributes.uv.normalized) {
    console.error('A model with repeats comes from another version of the game: clear the cache')
    return ornament
  }
  const { position, normal, color, uv } = ornament.attributes,
    { position: away, _whence: whence, _whither: whither } = list.attributes,
    old = ornament.index!,
    rows = whence.getW(0),
    n = position.count,
    lit = Int32Array.from({ length: n }, (_, i) => uv.getX(i) + uv.getY(i) * 65536)
  // Where in the file each thing that is repeated lies: its points and its triangles.
  const things = new Map<number, { count: number; points: number[]; faces: number[] }>()
  for (let c = 0; c < away.count; c++)
    things.set(whence.getX(c) + (whence.getY(c) >> 2) * 65536, { count: whence.getZ(c), points: [], faces: [] })
  const starts = [...things.keys()].sort((a, b) => a - b),
    owner = (light: number) => {
      let low = 0,
        high = starts.length
      while (low < high) {
        const mid = (low + high) >> 1
        if (starts[mid] <= light) low = mid + 1
        else high = mid
      }
      const start = starts[low - 1],
        thing = start === undefined ? undefined : things.get(start)
      return thing && light < start + thing.count ? thing : undefined
    }
  const place = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const t = owner(lit[i])
    if (t) place[i] = t.points.push(i) - 1
  }
  for (let i = 0; i < old.count; i += 3) {
    const t = owner(lit[old.getX(i)])
    if (t) for (const k of [0, 1, 2]) t.faces.push(place[old.getX(i + k)])
  }
  const all = Array.from({ length: away.count }, (_, c) => things.get(whence.getX(c) + (whence.getY(c) >> 2) * 65536)!),
    total = all.reduce((sum, t) => sum + t.points.length, n),
    corners = all.reduce((sum, t) => sum + t.faces.length, old.count),
    at = new Float32Array(total * 3),
    way = new Int8Array(total * 4),
    paint = new Uint8Array(total * 4),
    light = new Uint16Array(total * 2),
    index = new Uint32Array(corners)
  const byte = (v: number) => Math.round(v * 127),
    point = (to: number, from: number, x: number, y: number, z: number, nx: number, nz: number, own: number) => {
      at[to * 3] = x
      at[to * 3 + 1] = y
      at[to * 3 + 2] = z
      way[to * 4] = byte(nx)
      way[to * 4 + 1] = byte(normal.getY(from))
      way[to * 4 + 2] = byte(nz)
      for (let k = 0; k < 4; k++) paint[to * 4 + k] = Math.round(color.getComponent(from, k) * 255)
      light[to * 2] = (((own % WIDE) + 0.5) / WIDE) * 65535
      light[to * 2 + 1] = ((Math.floor(own / WIDE) + 0.5) / rows) * 65535
    }
  for (let i = 0; i < n; i++)
    point(i, i, position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getZ(i), lit[i])
  for (let i = 0; i < old.count; i++) index[i] = old.getX(i)
  let next = n,
    face = old.count
  all.forEach(({ points, faces }, c) => {
    const start = whence.getX(c) + (whence.getY(c) >> 2) * 65536,
      own = whither.getX(c) + whither.getY(c) * 65536 - start,
      turns = whence.getY(c) & 3,
      first = next
    for (const i of points) {
      let [x, z, nx, nz] = [position.getX(i), position.getZ(i), normal.getX(i), normal.getZ(i)]
      for (let k = 0; k < turns; k++) [x, z, nx, nz] = [z, -x, nz, -nx]
      point(next++, i, x + away.getX(c), position.getY(i) + away.getY(c), z + away.getZ(c), nx, nz, lit[i] + own)
    }
    for (const i of faces) index[face++] = first + i
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(way, 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(paint, 4, true))
  g.setAttribute('uv', new THREE.BufferAttribute(light, 2, true))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
