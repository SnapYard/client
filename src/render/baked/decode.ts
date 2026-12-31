/** Makes what a graphics card reads out of the files of baked light. A worker does it, so nothing here may need Three. */
import { open, Reader, type AirHead, type Head, type MapHead, type PointsHead } from './light-file.ts'
import { pack, rim1, rim3, smooth, toHalfFloats } from './texels.ts'

export { isLight, open, type AirHead, type MapHead, type PointsHead } from './light-file.ts'
export { pack, unpack } from './texels.ts'

export interface Level {
  data: Uint32Array
  width: number
  height: number
}

/** What the numbers for brightness and color stand for, worked out once. */
function tables(head: Head) {
  const hue = Float32Array.from({ length: 1024 }, (_, i) => 2 ** ((i / 4 - 128) / head.hue)),
    level = Float32Array.from({ length: 1024 }, (_, i) => (2 ** (i / head.k) - 1) / head.a)
  return { hue, level }
}
/** In bytes, two to a texel: whether the sun can reach it, and how much of its light is the fires'. */
export type Extra = Uint8Array

/** The light at points, in rows as wide as the picture. */
export function points(head: PointsHead, raw: Uint8Array): { light: Uint32Array; extra: Extra } {
  const n = head.size[0] * head.size[1],
    read = new Reader(raw),
    bright = read.plane(n, 1),
    red = read.plane(n, 1),
    blue = read.plane(n, 1),
    fire = read.plane(n, 1),
    lit = read.mask(n),
    { hue, level } = tables(head),
    light = new Uint32Array(n),
    extra = new Uint8Array(n * 2),
    fireScale = 255 / head.parts
  for (let i = 0; i < n; i++) {
    const bi = bright[i]
    const l = level[bi < 0 ? 0 : bi > 1023 ? 1023 : bi],
      r = l * hue[(red[i] + 128) << 2],
      b = l * hue[(blue[i] + 128) << 2],
      g = (l - 0.2126 * r - 0.0722 * b) / 0.7152
    light[i] = pack(r, g > 0 ? g : 0, b)
    extra[i * 2] = lit[i] * 255
    extra[i * 2 + 1] = fire[i] * fireScale
  }
  return { light, extra }
}

/** The light on big faces, with smaller copies for farther off, and at half the size what else there is to know. */
export function levels(head: MapHead, raw: Uint8Array): { light: Level[]; extra: Extra } {
  const [w, h] = head.size,
    half = w >> 1,
    hh = h >> 1,
    size = half * hh,
    part = half >> 1,
    qh = h >> 2,
    read = new Reader(raw),
    used = read.mask(w * h),
    some = new Uint8Array(size),
    few = new Uint8Array(size >> 2)
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y >> 1) * half
    for (let x = 0; x < w; x++, i++) if (used[i]) some[row + (x >> 1)] = 1
  }
  for (let y = 0, i = 0; y < hh; y++) {
    const row = (y >> 1) * part
    for (let x = 0; x < half; x++, i++) if (some[i]) few[row + (x >> 1)] = 1
  }
  const rough = read.plane(half, hh, some),
    red = smooth(read.plane(part, qh, few), few, some, half, hh),
    blue = smooth(read.plane(part, qh, few), few, some, half, hh),
    lit = read.mask(size),
    fire = read.plane(part, qh, few),
    off = read.bytes(used),
    bright = smooth(rough, some, used, w, h, off, head.fine),
    extra = new Uint8Array(size * 2),
    { hue, level } = tables(head)
  // A texel more of sun all around, for the game draws the edge of a shadow better than this can.
  const sunOff = new Int32Array([-half - 1, -half, -half + 1, -1, 0, 1, half - 1, half, half + 1])
  for (let i = 0; i < size; i++) if (lit[i]) for (let k = 0; k < 9; k++) extra[(i + sunOff[k]) * 2] = 255
  rim1(fire, few, part, qh, 1)
  for (let y = 0, i = 0; y < hh; y++) {
    const row = (y >> 1) * part
    for (let x = 0; x < half; x++, i++) extra[i * 2 + 1] = (fire[row + (x >> 1)] * 255) / head.parts
  }
  rim1(bright, used, w, h, 2)
  rim1(red, some.slice(), half, hh, 1)
  rim1(blue, some, half, hh, 1)
  // Convert half-res chroma offsets to multipliers once (1M instead of 4M full-res lookups).
  // Include empty gutter texels too: ring-2 bright texels can sample a half-res texel outside ring-1 chroma (where hue(0) = 1).
  for (let j = 0; j < size; j++) {
    red[j] = hue[Math.round((red[j] + 128) * 4)]
    blue[j] = hue[Math.round((blue[j] + 128) * 4)]
  }
  const data = new Uint32Array(w * h)
  let from = new Float32Array(size * 3),
    count = new Uint8Array(size)
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y >> 1) * half
    for (let x = 0; x < w; x++, i++) {
      const u = used[i]
      if (!u) continue
      const j = row + (x >> 1),
        bi = Math.round(bright[i]),
        l = level[bi < 0 ? 0 : bi > 1023 ? 1023 : bi],
        r = l * red[j],
        b = l * blue[j],
        g0 = (l - 0.2126 * r - 0.0722 * b) / 0.7152,
        g = g0 > 0 ? g0 : 0
      data[i] = pack(r, g, b)
      if (u > 1) continue
      const p = j * 3
      from[p] += r
      from[p + 1] += g
      from[p + 2] += b
      count[j]++
    }
  }
  const out: Level[] = [{ data, width: w, height: h }]
  for (let lw = half, lh = hh; ; lw >>= 1, lh >>= 1) {
    const nw = lw >> 1,
      nh = lh >> 1,
      at = new Uint32Array(lw * lh),
      next = new Float32Array(nw * nh * 3),
      more = new Uint8Array(nw * nh)
    for (let y = 0, i = 0; y < lh; y++) {
      const row = (y >> 1) * nw
      for (let x = 0; x < lw; x++, i++) {
        const c = count[i]
        if (!c) continue
        const p = i * 3,
          q = (row + (x >> 1)) * 3
        next[q] += from[p] /= c
        next[q + 1] += from[p + 1] /= c
        next[q + 2] += from[p + 2] /= c
        count[i] = 1
        more[row + (x >> 1)]++
      }
    }
    rim3(from, count, lw, lh, 1)
    for (let i = 0; i < at.length; i++) if (count[i]) at[i] = pack(from[i * 3], from[i * 3 + 1], from[i * 3 + 2])
    out.push({ data: at, width: lw, height: lh })
    if (out.length === 3) return { light: out, extra }
    from = next
    count = more
  }
}

export interface Air {
  /** Red, green, blue and how much sky, for each cell: all the cells for +x, then all for -x, and so on. */
  data: Float32Array
  /** How much of the sky each cell sees, all ways together. */
  open: Float32Array
  /** How much of the light in each cell is the fires', 0 to 255. */
  fire: Uint8Array
}
/** The light in the air. */
export function air(head: AirHead, raw: Uint8Array): Air {
  const [w, h, deep] = head.size,
    layer = w * h,
    n = layer * deep,
    data = new Float32Array(n * 24),
    sky = new Float32Array(n),
    read = new Reader(raw),
    level = Float64Array.from({ length: 1024 }, (_, i) => (2 ** (i / head.k) - 1) / head.a),
    hue = Float64Array.from({ length: 512 }, (_, i) => 2 ** ((i - 256) / head.hue))
  for (let side = 0; side < 6; side++) {
    const bright = Array.from({ length: deep }, () => read.plane(w, h)),
      red = Array.from({ length: deep }, () => read.plane(w, h)),
      blue = Array.from({ length: deep }, () => read.plane(w, h)),
      open_ = Array.from({ length: deep }, () => read.plane(w, h)),
      base = side * n
    for (let z = 0, i = 0; z < deep; z++) {
      const bz = bright[z],
        rz = red[z],
        blz = blue[z],
        oz = open_[z]
      for (let k = 0; k < layer; k++, i++) {
        const at = (base + i) * 4,
          bv = bz[k],
          rv = rz[k],
          blv = blz[k],
          l = bv >= 0 && bv < 1024 ? level[bv] : (2 ** (bv / head.k) - 1) / head.a,
          r = l * (rv >= -256 && rv < 256 ? hue[rv + 256] : 2 ** (rv / head.hue)),
          b = l * (blv >= -256 && blv < 256 ? hue[blv + 256] : 2 ** (blv / head.hue)),
          g = (l - 0.2126 * r - 0.0722 * b) / 0.7152,
          ov = oz[k]
        data[at] = r
        data[at + 1] = g > 0 ? g : 0
        data[at + 2] = b
        data[at + 3] = ov / 127
        sky[i] += ov / 762
      }
    }
  }
  const fire = new Uint8Array(n)
  for (let z = 0; z < deep; z++) {
    const plane = read.plane(w, h),
      base = z * layer
    for (let k = 0; k < layer; k++) fire[base + k] = (plane[k] * 255) / head.parts
  }
  return { data, open: sky, fire }
}

export interface SurfaceDecoded {
  light: Level[]
  extra: Uint8Array
  pointsLight: Uint32Array
  pointsExtra: Uint8Array
  pointsSize: [number, number]
}
export interface AirDecoded {
  head: AirHead
  half: Uint16Array
  sky: Float32Array
  fire: Uint8Array
}
const mixed = () => new Error('The files of light are mixed up')
export async function decodeSurface(mapBuf: ArrayBuffer, pointsBuf: ArrayBuffer): Promise<SurfaceDecoded> {
  const [m, p] = await Promise.all([open(mapBuf), open(pointsBuf)])
  if (m.head.kind !== 'map' || p.head.kind !== 'points') throw mixed()
  const { light, extra } = levels(m.head, m.raw),
    at = points(p.head, p.raw)
  return { light, extra, pointsLight: at.light, pointsExtra: at.extra, pointsSize: p.head.size }
}
export async function decodeAir(buf: ArrayBuffer): Promise<AirDecoded> {
  const a = await open(buf)
  if (a.head.kind !== 'air') throw mixed()
  const { data, open: sky, fire } = air(a.head, a.raw)
  return { head: a.head, half: toHalfFloats(data), sky, fire }
}

/** How much of the sky can be seen from a place in the landmark's own meters. Outside the block, all that there is in the open. */
export function openAt({ size, low, high }: AirHead, open: Float32Array, x: number, y: number, z: number) {
  const p = [x, y, z],
    at = [0, 0, 0],
    part = [0, 0, 0]
  let edge = 1
  for (let i = 0; i < 3; i++) {
    const from = p[i] - low[i],
      to = high[i] - p[i]
    // Fades out at the sides and the top, and not where it stands on the ground.
    edge = Math.min(edge, i === 1 ? to / 2 : Math.min(from, to) / 2)
    const v = Math.min(size[i] - 1, Math.max(0, (from / (high[i] - low[i])) * size[i] - 0.5))
    at[i] = Math.min(size[i] - 2, Math.floor(v))
    part[i] = v - at[i]
  }
  if (edge <= 0) return 0.5
  let sum = 0
  for (let k = 0; k < 8; k++) {
    const dx = k & 1,
      dy = (k >> 1) & 1,
      dz = k >> 2,
      weight = (dx ? part[0] : 1 - part[0]) * (dy ? part[1] : 1 - part[1]) * (dz ? part[2] : 1 - part[2])
    sum += weight * open[((at[2] + dz) * size[1] + at[1] + dy) * size[0] + at[0] + dx]
  }
  return 0.5 + (sum - 0.5) * edge
}
