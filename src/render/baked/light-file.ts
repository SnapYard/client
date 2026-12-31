/**
 * Reads the `.light` files that blender/lightfile.py writes, which says how each number is kept. Nothing here needs a page,
 * so that a test can read them too.
 */
export interface Head {
  /** Which file of models it belongs to: the CRC-32 of the `.glb`. */
  model: number
  /** The way the landmark was turned in the world when it was lit. */
  turn: number
  /** Brightness v is kept as log2(1 + a * v) * k. */
  a: number
  k: number
  /** Steps to a doubling of red or blue beside the brightness. */
  hue: number
  /** What stands for all of the light being the fires'. */
  parts: number
}
export interface MapHead extends Head {
  kind: 'map'
  size: [width: number, height: number]
  /** How many steps of brightness one step of the fine picture is. */
  fine: number
}
export interface PointsHead extends Head {
  kind: 'points'
  size: [width: number, height: number]
}
export interface AirHead extends Head {
  kind: 'air'
  /** Cells along x, y and z, and the corners of the block they fill, in the landmark's own meters. */
  size: [number, number, number]
  low: [number, number, number]
  high: [number, number, number]
}
/** Whether these bytes begin as a file of light does. Some servers send a page of their own in a file's place. */
export const isLight = (file: ArrayBuffer) => file.byteLength >= 8 && new DataView(file).getUint32(0) === 0x4c495445
/** The header, and the bytes after it. */
export async function open(file: ArrayBuffer): Promise<{ head: MapHead | PointsHead | AirHead; raw: Uint8Array }> {
  const view = new DataView(file)
  if (!isLight(file)) throw new Error('Not a file of light')
  const from = 8 + view.getUint32(4, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, from - 8))) as MapHead | PointsHead | AirHead,
    body = new Blob([new Uint8Array(file, from)]).stream().pipeThrough(new DecompressionStream('deflate'))
  return { head, raw: new Uint8Array(await new Response(body).arrayBuffer()) }
}

/** Reads one picture after another out of the bytes. */
export class Reader {
  private at = 0
  private readonly raw: Uint8Array
  constructor(raw: Uint8Array) {
    this.raw = raw
  }
  /** Which texels are kept, a bit each. */
  mask(n: number) {
    const out = new Uint8Array(n),
      { raw } = this,
      full = n >> 3
    let p = this.at,
      i = 0
    for (let k = 0; k < full; k++, i += 8) {
      const b = raw[p++]
      if (!b) continue
      out[i] = (b >> 7) & 1
      out[i + 1] = (b >> 6) & 1
      out[i + 2] = (b >> 5) & 1
      out[i + 3] = (b >> 4) & 1
      out[i + 4] = (b >> 3) & 1
      out[i + 5] = (b >> 2) & 1
      out[i + 6] = (b >> 1) & 1
      out[i + 7] = b & 1
    }
    if (i < n) {
      const b = raw[p++]
      for (let bit = 7; i < n; i++, bit--) out[i] = (b >> bit) & 1
    }
    this.at = p
    return out
  }
  /** A small number, below 0 or above, for each texel that is kept. */
  bytes(used: Uint8Array) {
    const n = used.length,
      out = new Int8Array(n),
      { raw } = this
    let p = this.at
    for (let i = 0; i < n; i++) if (used[i]) out[i] = raw[p++]
    this.at = p
    if (p > raw.length) throw new Error('A file of light is cut short')
    return out
  }
  /** A picture of whole numbers, each kept as how far it is from what its neighbors to the left and above make one expect. */
  plane(w: number, h: number, used?: Uint8Array) {
    const { raw } = this,
      n = w * h,
      out = new Int16Array(n)
    if (!used) return this.planeFull(w, h, out)
    let all = 0,
      whole = 0
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++)
        if (used[i] === 1) {
          all++
          if (x && y && used[i - 1] === 1 && used[i - w] === 1 && used[i - w - 1] === 1) whole++
        }
    if (this.at + 2 * all > raw.length) throw new Error('A file of light is cut short')
    let good = this.at,
      other = good + whole,
      last = 0
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        if (used[i] !== 1) continue
        const l = x > 0 && used[i - 1] === 1,
          a = y > 0 && used[i - w] === 1,
          left = l ? out[i - 1] : 0,
          above = a ? out[i - w] : 0
        let v: number, from: number
        if (l && a && used[i - w - 1] === 1) {
          const low = left < above ? left : above,
            high = left < above ? above : left
          v = left + above - out[i - w - 1]
          v = v < low ? low : v > high ? high : v
          from = good++
        } else {
          v = l && a ? (left + above) >> 1 : l ? left : a ? above : last
          from = other++
        }
        const fold = raw[from] | (raw[from + all] << 8)
        last = out[i] = v + (fold & 1 ? -((fold + 1) >> 1) : fold >> 1)
      }
    this.at += 2 * all
    return out
  }
  private planeFull(w: number, h: number, out: Int16Array) {
    const { raw } = this,
      all = w * h,
      whole = w > 0 && h > 0 ? (w - 1) * (h - 1) : 0
    if (this.at + 2 * all > raw.length) throw new Error('A file of light is cut short')
    let good = this.at,
      other = good + whole,
      last = 0
    for (let y = 0, i = 0; y < h; y++) {
      if (y === 0) {
        for (let x = 0; x < w; x++, i++) {
          const v = x > 0 ? out[i - 1] : last,
            from = other++,
            fold = raw[from] | (raw[from + all] << 8)
          last = out[i] = v + (fold & 1 ? -((fold + 1) >> 1) : fold >> 1)
        }
      } else {
        let from = other++,
          fold = raw[from] | (raw[from + all] << 8)
        last = out[i] = out[i - w] + (fold & 1 ? -((fold + 1) >> 1) : fold >> 1)
        i++
        for (let x = 1; x < w; x++, i++) {
          const left = out[i - 1],
            above = out[i - w],
            low = left < above ? left : above,
            high = left < above ? above : left
          let v = left + above - out[i - w - 1]
          v = v < low ? low : v > high ? high : v
          from = good++
          fold = raw[from] | (raw[from + all] << 8)
          last = out[i] = v + (fold & 1 ? -((fold + 1) >> 1) : fold >> 1)
        }
      }
    }
    this.at += 2 * all
    return out
  }
}
