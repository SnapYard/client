import { PLATE } from '../units.ts'
import { FLOOR, GRID, HALF, TILE } from './grid.ts'

function levelAt(levels: Int16Array, i: number, j: number, stride: number) {
  return i < 0 || j < 0 || i >= stride || j >= stride ? FLOOR : levels[j * stride + i]
}

let _capV = 16384,
  _capI = 24576,
  _pos = new Float32Array(_capV * 3),
  _nrm = new Int8Array(_capV * 3),
  _idx = new Uint32Array(_capI),
  _done = new Uint8Array(1024),
  _vc = 0,
  _ic = 0

function emitQuad(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  nx: number,
  ny: number,
  nz: number,
  withNormals: boolean,
) {
  if (_vc + 4 > _capV) {
    _capV *= 2
    const np = new Float32Array(_capV * 3)
    np.set(_pos)
    _pos = np
    const nn = new Int8Array(_capV * 3)
    nn.set(_nrm)
    _nrm = nn
  }
  if (_ic + 6 > _capI) {
    _capI *= 2
    const ni = new Uint32Array(_capI)
    ni.set(_idx)
    _idx = ni
  }
  const base = _vc,
    p = base * 3
  _pos[p] = ax
  _pos[p + 1] = ay
  _pos[p + 2] = az
  _pos[p + 3] = bx
  _pos[p + 4] = by
  _pos[p + 5] = bz
  _pos[p + 6] = cx
  _pos[p + 7] = cy
  _pos[p + 8] = cz
  _pos[p + 9] = dx
  _pos[p + 10] = dy
  _pos[p + 11] = dz
  if (withNormals) {
    const inx = nx * 127,
      iny = ny * 127,
      inz = nz * 127
    _nrm[p] = _nrm[p + 3] = _nrm[p + 6] = _nrm[p + 9] = inx
    _nrm[p + 1] = _nrm[p + 4] = _nrm[p + 7] = _nrm[p + 10] = iny
    _nrm[p + 2] = _nrm[p + 5] = _nrm[p + 8] = _nrm[p + 11] = inz
  }
  _idx[_ic] = base
  _idx[_ic + 1] = base + 1
  _idx[_ic + 2] = base + 2
  _idx[_ic + 3] = base
  _idx[_ic + 4] = base + 2
  _idx[_ic + 5] = base + 3
  _vc += 4
  _ic += 6
}

const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

/** Merged quads for a square region of `size x size` tiles starting at (i0, j0).
 *  Optional `minLevel` flattens deep underwater seabed for rendering without affecting physics.
 *  When `withNormals` is false, returns reusable scratch views (for immediate Rapier trimesh upload). */
export function regionGeometry(
  levels: Int16Array,
  i0: number,
  j0: number,
  size: number,
  minLevel = -32768,
  withNormals = true,
  stride = GRID,
) {
  const half = (stride * TILE) / 2
  _vc = 0
  _ic = 0
  let top = -Infinity,
    hasShadowRiser = false
  const area = size * size
  if (_done.length < area) _done = new Uint8Array(area)
  else _done.fill(0, 0, area)
  const done = _done
  for (let j = 0; j < size; j++) {
    const row = j * size,
      gRow = (j0 + j) * stride + i0
    for (let i = 0; i < size; i++) {
      if (done[row + i]) continue
      let l = levels[gRow + i]
      if (l < minLevel) l = minLevel
      let w = 1,
        h = 1
      while (i + w < size && !done[row + i + w]) {
        let v = levels[gRow + i + w]
        if (v < minLevel) v = minLevel
        if (v !== l) break
        w++
      }
      grow: while (j + h < size) {
        const r2 = (j + h) * size,
          g2 = (j0 + j + h) * stride + i0
        for (let a = 0; a < w; a++) {
          if (done[r2 + i + a]) break grow
          let v = levels[g2 + i + a]
          if (v < minLevel) v = minLevel
          if (v !== l) break grow
        }
        h++
      }
      for (let b = 0; b < h; b++) done.fill(1, (j + b) * size + i, (j + b) * size + i + w)
      const x0 = (i0 + i) * TILE - half,
        x1 = (i0 + i + w) * TILE - half
      const z0 = (j0 + j) * TILE - half,
        z1 = (j0 + j + h) * TILE - half,
        y = l * PLATE
      if (y > top) top = y
      emitQuad(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0, 0, 1, 0, withNormals)
    }
  }
  // Risers, merged along straight runs.
  for (let d = 0; d < 4; d++) {
    const dx = DIRS[d][0],
      dz = DIRS[d][1]
    for (let a = 0; a < size; a++) {
      let start = -1,
        lo = 0,
        hi = 0
      for (let b = 0; b <= size; b++) {
        const i = i0 + (dx ? a : b),
          j = j0 + (dx ? b : a)
        let l = b < size ? levelAt(levels, i, j, stride) : 0
        if (l < minLevel) l = minLevel
        let m = b < size ? levelAt(levels, i + dx, j + dz, stride) : 0
        if (m < minLevel) m = minLevel
        const open = b < size && m < l
        if (start >= 0 && (!open || lo !== m || hi !== l)) {
          const s0 = ((dx ? j0 : i0) + start) * TILE - half,
            s1 = ((dx ? j0 : i0) + b) * TILE - half
          const y0 = lo * PLATE,
            y1 = hi * PLATE
          const e = ((dx ? i0 : j0) + a + (dx + dz > 0 ? 1 : 0)) * TILE - half
          if (y1 > 0.5) hasShadowRiser = true
          if (dx === 1) emitQuad(e, y0, s1, e, y0, s0, e, y1, s0, e, y1, s1, 1, 0, 0, withNormals)
          else if (dx === -1) emitQuad(e, y0, s0, e, y0, s1, e, y1, s1, e, y1, s0, -1, 0, 0, withNormals)
          else if (dz === 1) emitQuad(s0, y0, e, s1, y0, e, s1, y1, e, s0, y1, e, 0, 0, 1, withNormals)
          else emitQuad(s1, y0, e, s0, y0, e, s0, y1, e, s1, y1, e, 0, 0, -1, withNormals)
          start = -1
        }
        if (open && start < 0) {
          start = b
          lo = m
          hi = l
        }
      }
    }
  }
  return {
    positions: withNormals ? _pos.slice(0, _vc * 3) : _pos.subarray(0, _vc * 3),
    normals: withNormals ? _nrm.slice(0, _vc * 3) : _emptyNormals,
    indices: withNormals ? _idx.slice(0, _ic) : _idx.subarray(0, _ic),
    vertexCount: _vc,
    top,
    hasShadowRiser,
  }
}
const _emptyNormals = new Int8Array(0)

/** The lowest level in each square of `step` by `step` tiles, `n` squares to a side. */
function lowest(levels: Int16Array, step: number, n: number) {
  const coarse = new Int16Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let lo = 32767
      const j0 = j * step,
        i0 = i * step
      for (let b = 0; b < step; b++) {
        const row = (j0 + b) * GRID + i0
        for (let a = 0; a < step; a++) {
          const l = levels[row + a]
          if (l < lo) lo = l
        }
      }
      coarse[j * n + i] = lo
    }
  return coarse
}

/** Collects quads without normals, in arrays that grow as they fill. `finish` gives what there is. */
function quadList() {
  let capV = 16384,
    capI = 24576
  let positions = new Float32Array(capV * 3),
    indices = new Uint32Array(capI)
  let vc = 0,
    ic = 0
  const ensure = () => {
    if (vc + 4 > capV) {
      capV *= 2
      const np = new Float32Array(capV * 3)
      np.set(positions)
      positions = np
    }
    if (ic + 6 > capI) {
      capI *= 2
      const ni = new Uint32Array(capI)
      ni.set(indices)
      indices = ni
    }
  }
  const quad = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
  ) => {
    ensure()
    const base = vc,
      p = base * 3
    positions[p] = ax
    positions[p + 1] = ay
    positions[p + 2] = az
    positions[p + 3] = bx
    positions[p + 4] = by
    positions[p + 5] = bz
    positions[p + 6] = cx
    positions[p + 7] = cy
    positions[p + 8] = cz
    positions[p + 9] = dx
    positions[p + 10] = dy
    positions[p + 11] = dz
    indices[ic] = base
    indices[ic + 1] = base + 1
    indices[ic + 2] = base + 2
    indices[ic + 3] = base
    indices[ic + 4] = base + 2
    indices[ic + 5] = base + 3
    vc += 4
    ic += 6
  }
  const finish = () => ({
    positions: positions.slice(0, vc * 3),
    indices: vc <= 65535 ? new Uint16Array(indices.subarray(0, ic)) : indices.slice(0, ic),
  })
  return { quad, finish }
}

/** Low-poly island heightfield proxy for distant shadow cascades (1 draw call). */
export function coarseShadowGeometry(levels: Int16Array, step = 4) {
  const n = GRID / step,
    cell = TILE * step
  const coarse = lowest(levels, step, n)
  const { quad, finish } = quadList()
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= n || j >= n ? FLOOR : coarse[j * n + i])
  const done = new Uint8Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (done[j * n + i]) continue
      const l = coarse[j * n + i]
      if (l < 1) {
        done[j * n + i] = 1
        continue
      }
      let w = 1,
        h = 1
      while (i + w < n && !done[j * n + i + w] && coarse[j * n + i + w] === l) w++
      grow: while (j + h < n) {
        const r2 = (j + h) * n
        for (let a = 0; a < w; a++) if (done[r2 + i + a] || coarse[r2 + i + a] !== l) break grow
        h++
      }
      for (let b = 0; b < h; b++) done.fill(1, (j + b) * n + i, (j + b) * n + i + w)
      const x0 = i * cell - HALF,
        x1 = (i + w) * cell - HALF,
        z0 = j * cell - HALF,
        z1 = (j + h) * cell - HALF,
        y = l * PLATE
      quad(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0)
    }
  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  for (let d = 0; d < 4; d++) {
    const dx = dirs[d][0],
      dz = dirs[d][1]
    for (let a = 0; a < n; a++) {
      let start = -1,
        lo = 0,
        hi = 0
      for (let b = 0; b <= n; b++) {
        const i = dx ? a : b,
          j = dx ? b : a
        const l = b < n ? at(i, j) : 0,
          m = b < n ? at(i + dx, j + dz) : 0
        const open = b < n && l >= 1 && m < l
        if (start >= 0 && (!open || lo !== m || hi !== l)) {
          const s0 = start * cell - HALF,
            s1 = b * cell - HALF,
            y0 = Math.max(lo, -2) * PLATE,
            y1 = hi * PLATE
          const e = (a + (dx + dz > 0 ? 1 : 0)) * cell - HALF
          if (dx === 1) quad(e, y0, s1, e, y0, s0, e, y1, s0, e, y1, s1)
          else if (dx === -1) quad(e, y0, s0, e, y0, s1, e, y1, s1, e, y1, s0)
          else if (dz === 1) quad(s0, y0, e, s1, y0, e, s1, y1, e, s0, y1, e)
          else quad(s1, y0, e, s0, y0, e, s0, y1, e, s1, y1, e)
          start = -1
        }
        if (open && start < 0) {
          start = b
          lo = m
          hi = l
        }
      }
    }
  }
  return finish()
}
